import crypto from 'node:crypto';
import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import path from 'node:path';
import { logStructured } from '../middleware/logger.ts';
import { SSRFError } from '../security/ssrfGuard.ts';
import { domainCacheService } from './domainCache.ts';
import { extractResearchDossier } from './dossierExtractor.ts';
import { draftEmailVariants, type EmailTone } from './emailDrafter.ts';
import { GeminiConfigError } from './geminiClient.ts';
import { leadsStoreService } from './leadsStore.ts';
import { verifyAndRepairDraft } from './qualityGate.ts';
import { crawlCompanyDomain } from './scraper.ts';

export type PipelineJobStatus = 'queued' | 'running' | 'ready' | 'failed';

export type PipelineStepName =
  | 'queued'
  | 'cache'
  | 'scrape'
  | 'dossier'
  | 'drafting'
  | 'qa'
  | 'ready'
  | 'failed';

export interface JobProgressLogEntry {
  step: PipelineStepName;
  message: string;
  timestamp: string;
}

export interface JobStreamEvent {
  jobId: string;
  leadId: string;
  correlationId: string;
  status: PipelineJobStatus;
  attempt: number;
  maxAttempts: number;
  step: PipelineStepName;
  message: string;
  timestamp: string;
  latencyMs?: number;
  error?: string;
}

export interface ResearchJobPayload {
  fullName: string;
  role: string;
  companyName: string;
  companyDomain: string;
  senderValueProp: string;
  senderCta: string;
  tone: EmailTone;
  focusSignal?: string;
  forceRefresh?: boolean;
}

export interface JobRecord {
  jobId: string;
  leadId: string;
  correlationId: string;
  status: PipelineJobStatus;
  attempt: number;
  maxAttempts: number;
  currentStep: PipelineStepName;
  progressLog: JobProgressLogEntry[];
  startedAt: string | null;
  completedAt: string | null;
  latencyMs: number | null;
  error: string | null;
  payload: ResearchJobPayload;
}

export interface DlqEntry {
  jobId: string;
  leadId: string;
  correlationId: string;
  attempts: number;
  payload: ResearchJobPayload;
  errorMessage: string;
  errorStackSummary: string;
  failedAt: string;
}

interface PersistedDlqFile {
  version: 1;
  entries: DlqEntry[];
}

export interface LatencyMetrics {
  totalCompletedJobs: number;
  avgLatencySec: number;
  p95LatencySec: number;
  dlqCount: number;
}

const RETRY_BACKOFF_MS = [1000, 3000];
const MAX_CONCURRENCY = 3;
const MAX_ATTEMPTS = 3;

class NonTransientPipelineError extends Error {
  public readonly code: string;
  constructor(message: string, code: string) {
    super(message);
    this.name = 'NonTransientPipelineError';
    this.code = code;
  }
}

function isTransientPipelineError(error: unknown): boolean {
  if (error instanceof SSRFError || error instanceof GeminiConfigError) {
    return false;
  }
  if (error instanceof NonTransientPipelineError) {
    return false;
  }
  const msg = error instanceof Error ? error.message : String(error);
  if (msg.includes('API_KEY_INVALID') || msg.includes('PERMISSION_DENIED')) {
    return false;
  }
  return (
    msg.includes('429') ||
    msg.includes('500') ||
    msg.includes('502') ||
    msg.includes('503') ||
    msg.includes('504') ||
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('UNAVAILABLE') ||
    msg.includes('INTERNAL') ||
    msg.includes('ETIMEDOUT') ||
    msg.includes('ECONNRESET') ||
    msg.includes('EAI_AGAIN') ||
    msg.includes('AbortError') ||
    msg.includes('timeout') ||
    msg.includes('fetch failed')
  );
}

function summarizeStack(error: unknown): string {
  if (!(error instanceof Error)) {
    return String(error).slice(0, 400);
  }
  const lines = (error.stack ?? error.message)
    .split('\n')
    .slice(0, 5)
    .map((line) => line.trim());
  return lines.join(' | ').slice(0, 600);
}

async function sleep(ms: number): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

export class JobOrchestrator extends EventEmitter {
  private readonly maxConcurrency: number;
  private readonly dlqFilePath: string;
  private readonly jobs = new Map<string, JobRecord>();
  private readonly pendingQueue: string[] = [];
  private activeWorkers = 0;
  private dlqEntries: DlqEntry[] = [];
  private completedLatenciesMs: number[] = [];
  private dlqWriteChain: Promise<void> = Promise.resolve();

  constructor(options?: { maxConcurrency?: number; dlqFilePath?: string }) {
    super();
    this.setMaxListeners(200);
    this.maxConcurrency = options?.maxConcurrency ?? MAX_CONCURRENCY;
    this.dlqFilePath =
      options?.dlqFilePath ?? path.resolve(process.cwd(), 'data', 'dlq.json');
    this.ensureDlqInitialized();
    this.loadDlqFromDisk();
    this.seedCompletedLatenciesFromStore();
  }

  private ensureDlqInitialized(): void {
    const dir = path.dirname(this.dlqFilePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    if (!fs.existsSync(this.dlqFilePath)) {
      const initial: PersistedDlqFile = { version: 1, entries: [] };
      fs.writeFileSync(this.dlqFilePath, JSON.stringify(initial, null, 2), 'utf8');
    }
  }

  private loadDlqFromDisk(): void {
    try {
      const raw = fs.readFileSync(this.dlqFilePath, 'utf8');
      const parsed = JSON.parse(raw) as Partial<PersistedDlqFile>;
      if (Array.isArray(parsed?.entries)) {
        this.dlqEntries = parsed.entries.filter(
          (item): item is DlqEntry => Boolean(item && typeof item.jobId === 'string')
        );
      }
    } catch {
      this.dlqEntries = [];
    }
  }

  private seedCompletedLatenciesFromStore(): void {
    const leads = leadsStoreService.listLeads();
    for (const lead of leads) {
      if (typeof lead.latencyMs === 'number' && lead.latencyMs > 0) {
        this.completedLatenciesMs.push(lead.latencyMs);
      }
    }
  }

  private persistDlq(): void {
    const payload: PersistedDlqFile = {
      version: 1,
      entries: [...this.dlqEntries],
    };
    const serialized = JSON.stringify(payload, null, 2);
    const tmpPath = `${this.dlqFilePath}.tmp`;

    this.dlqWriteChain = this.dlqWriteChain
      .then(async () => {
        await fs.promises.mkdir(path.dirname(this.dlqFilePath), { recursive: true });
        await fs.promises.writeFile(tmpPath, serialized, 'utf8');
        await fs.promises.rename(tmpPath, this.dlqFilePath);
      })
      .catch(() => {
        // Retain in-memory DLQ entries on transient disk errors
      });
  }

  private recordDlqFailure(job: JobRecord, error: unknown): void {
    const entry: DlqEntry = {
      jobId: job.jobId,
      leadId: job.leadId,
      correlationId: job.correlationId,
      attempts: job.attempt,
      payload: job.payload,
      errorMessage: error instanceof Error ? error.message : String(error),
      errorStackSummary: summarizeStack(error),
      failedAt: new Date().toISOString(),
    };

    this.dlqEntries.push(entry);
    if (this.dlqEntries.length > 500) {
      this.dlqEntries = this.dlqEntries.slice(-500);
    }
    this.persistDlq();
  }

  private emitProgress(
    job: JobRecord,
    step: PipelineStepName,
    message: string,
    extra?: { error?: string }
  ): void {
    const timestamp = new Date().toISOString();
    job.currentStep = step;
    job.progressLog.push({ step, message, timestamp });

    const event: JobStreamEvent = {
      jobId: job.jobId,
      leadId: job.leadId,
      correlationId: job.correlationId,
      status: job.status,
      attempt: job.attempt,
      maxAttempts: job.maxAttempts,
      step,
      message,
      timestamp,
      ...(job.latencyMs !== null ? { latencyMs: job.latencyMs } : {}),
      ...(extra?.error ? { error: extra.error } : {}),
    };

    this.emit(`job:${job.jobId}`, event);
  }

  public enqueueResearchJob(
    payload: ResearchJobPayload,
    correlationId: string
  ): { jobId: string; leadId: string; status: PipelineJobStatus } {
    const jobId = `job_${crypto.randomUUID().slice(0, 12)}`;
    const leadId = `lead_${crypto.randomUUID().slice(0, 12)}`;
    const nowIso = new Date().toISOString();

    const record: JobRecord = {
      jobId,
      leadId,
      correlationId,
      status: 'queued',
      attempt: 0,
      maxAttempts: MAX_ATTEMPTS,
      currentStep: 'queued',
      progressLog: [
        {
          step: 'queued',
          message: `Job queued for ${payload.companyName} (${payload.companyDomain}).`,
          timestamp: nowIso,
        },
      ],
      startedAt: null,
      completedAt: null,
      latencyMs: null,
      error: null,
      payload,
    };

    this.jobs.set(jobId, record);

    // Keep bounded in-memory job history
    if (this.jobs.size > 500) {
      const oldestKey = this.jobs.keys().next().value;
      if (oldestKey) {
        this.jobs.delete(oldestKey);
      }
    }

    this.pendingQueue.push(jobId);
    this.drainQueue();

    return { jobId, leadId, status: 'queued' };
  }

  public getJob(jobId: string): JobRecord | null {
    return this.jobs.get(jobId) ?? null;
  }

  public subscribeToJob(
    jobId: string,
    listener: (event: JobStreamEvent) => void
  ): () => void {
    const channel = `job:${jobId}`;
    this.on(channel, listener);
    return () => {
      this.off(channel, listener);
    };
  }

  private drainQueue(): void {
    while (this.activeWorkers < this.maxConcurrency && this.pendingQueue.length > 0) {
      const nextJobId = this.pendingQueue.shift();
      if (!nextJobId) break;
      const job = this.jobs.get(nextJobId);
      if (!job) continue;

      this.activeWorkers += 1;
      void this.runJobWithRetries(job).finally(() => {
        this.activeWorkers -= 1;
        this.drainQueue();
      });
    }
  }

  private async runJobWithRetries(job: JobRecord): Promise<void> {
    const overallStartedAtMs = Date.now();
    job.startedAt = new Date(overallStartedAtMs).toISOString();
    job.status = 'running';

    let lastError: unknown = null;

    for (let attempt = 1; attempt <= job.maxAttempts; attempt++) {
      job.attempt = attempt;

      try {
        await this.executePipelineStages(job, overallStartedAtMs);
        return;
      } catch (error) {
        lastError = error;
        const transient = isTransientPipelineError(error);
        const errMsg = error instanceof Error ? error.message : String(error);

        logStructured({
          timestamp: new Date().toISOString(),
          level: 'warn',
          correlationId: job.correlationId,
          event: 'pipeline_job_attempt_failed',
          jobId: job.jobId,
          leadId: job.leadId,
          attempt,
          maxAttempts: job.maxAttempts,
          transient,
          error: errMsg,
        });

        if (transient && attempt < job.maxAttempts) {
          const delayMs = RETRY_BACKOFF_MS[attempt - 1] ?? 3000;
          this.emitProgress(
            job,
            job.currentStep,
            `Transient error on attempt ${attempt}/${job.maxAttempts} — retrying in ${(
              delayMs / 1000
            ).toFixed(0)}s...`
          );
          await sleep(delayMs);
          continue;
        }

        break;
      }
    }

    // All attempts exhausted or non-transient failure -> persist to DLQ and emit failed
    const finalMsg =
      lastError instanceof Error
        ? lastError.message
        : 'Research pipeline failed unexpectedly.';
    job.status = 'failed';
    job.completedAt = new Date().toISOString();
    job.latencyMs = Date.now() - overallStartedAtMs;
    job.error = finalMsg;

    this.recordDlqFailure(job, lastError);
    this.emitProgress(job, 'failed', finalMsg, { error: finalMsg });

    logStructured({
      timestamp: new Date().toISOString(),
      level: 'error',
      correlationId: job.correlationId,
      event: 'pipeline_job_moved_to_dlq',
      jobId: job.jobId,
      leadId: job.leadId,
      attempts: job.attempt,
      latencyMs: job.latencyMs,
      error: finalMsg,
    });
  }

  private async executePipelineStages(
    job: JobRecord,
    overallStartedAtMs: number
  ): Promise<void> {
    const {
      fullName,
      role,
      companyName,
      companyDomain,
      senderValueProp,
      senderCta,
      tone,
      focusSignal,
      forceRefresh,
    } = job.payload;

    // Step 1: 14-Day Domain Cache Check
    this.emitProgress(
      job,
      'cache',
      forceRefresh
        ? `Bypassing 14-day cache for ${companyDomain} (Force Refresh)...`
        : `Checking 14-day domain cache for ${companyDomain}...`
    );

    // Step 2: SSRF-Safe Multi-Page Crawl (or instant cache reuse with stampede lock)
    this.emitProgress(
      job,
      'scrape',
      `Resolving public web pages for ${companyDomain} via SSRF-safe crawler...`
    );

    const crawlResult = await domainCacheService.getOrCrawl(
      companyDomain,
      () => crawlCompanyDomain(companyDomain),
      { forceRefresh: Boolean(forceRefresh) }
    );

    if (crawlResult.sourceUrls.length === 0) {
      throw new NonTransientPipelineError(
        `No readable public HTML content could be extracted from ${companyDomain}.`,
        'NO_CRAWLABLE_PAGES'
      );
    }

    this.emitProgress(
      job,
      'scrape',
      crawlResult.cacheHit
        ? `14-day cache hit: loaded ${crawlResult.sourceUrls.length} verified pages for ${crawlResult.domain}.`
        : `Crawled ${crawlResult.sourceUrls.length} public pages for ${crawlResult.domain} in ${(
            crawlResult.durationMs / 1000
          ).toFixed(1)}s.`
    );

    // Step 3: Stage 1 LLM — Structured Dossier Extraction
    this.emitProgress(
      job,
      'dossier',
      `Extracting grounded buying signals & pain points for ${companyName}...`
    );

    const extraction = await extractResearchDossier({
      leadId: job.leadId,
      leadName: fullName,
      role,
      companyName,
      scrapedPages: crawlResult.pages,
      validSourceUrls: crawlResult.sourceUrls,
    });

    const nowIso = new Date().toISOString();
    leadsStoreService.saveLead({
      leadId: job.leadId,
      fullName,
      role,
      companyName,
      companyDomain: crawlResult.domain,
      cacheHit: crawlResult.cacheHit,
      cachedAt: crawlResult.cachedAt,
      crawlDurationMs: crawlResult.durationMs,
      llmDurationMs: extraction.llmDurationMs,
      sourceUrls: crawlResult.sourceUrls,
      pages: crawlResult.pages,
      dossier: extraction.dossier,
      tokenUsage: extraction.tokenUsage,
      senderValueProp,
      senderCta,
      createdAt: nowIso,
      updatedAt: nowIso,
    });

    const confidencePct = Math.round(extraction.dossier.confidenceScore * 100);
    this.emitProgress(
      job,
      'dossier',
      `Dossier verified: ${extraction.dossier.signals.length} cited signals (${confidencePct}% confidence).`
    );

    // Step 4: Stage 2 LLM — Multi-Variant Personalized Email Drafting
    this.emitProgress(
      job,
      'drafting',
      `Drafting 3 personalized variants (${tone} tone) grounded in verified URLs...`
    );

    const draftResult = await draftEmailVariants({
      leadId: job.leadId,
      fullName,
      role,
      companyName,
      senderValueProp,
      senderCta,
      dossier: extraction.dossier,
      validSourceUrls: crawlResult.sourceUrls,
      tone,
      focusSignal,
    });

    // Step 5: Stage 3 LLM-as-a-Judge Quality Gate & Self-Healing Repair Loop
    this.emitProgress(
      job,
      'qa',
      `Auditing all ${draftResult.drafts.length} variants via Stage 3 Quality Gate & self-healing loop...`
    );

    const qaStartedAt = Date.now();
    const verifiedResults = await Promise.all(
      draftResult.drafts.map((draft) =>
        verifyAndRepairDraft({
          leadId: job.leadId,
          draft,
          dossier: extraction.dossier,
          senderValueProp,
          senderCta,
          validSourceUrls: crawlResult.sourceUrls,
        })
      )
    );
    const qaDurationMs = Date.now() - qaStartedAt;

    const finalDrafts = verifiedResults.map((r) => r.draft);
    const passedCount = verifiedResults.filter((r) => r.passed).length;
    const repairedCount = verifiedResults.filter((r) => r.wasRepaired).length;
    const qaCostUsd = Number(
      verifiedResults.reduce((acc, r) => acc + r.totalQaCostUsd, 0).toFixed(6)
    );

    const totalLatencyMs = Date.now() - overallStartedAtMs;

    leadsStoreService.updateLeadDrafts(job.leadId, {
      drafts: finalDrafts,
      draftTokenUsage: draftResult.tokenUsage,
      draftDurationMs: draftResult.durationMs + qaDurationMs,
      senderValueProp,
      senderCta,
      qaSummary: {
        passedCount,
        repairedCount,
        qaCostUsd,
        qaDurationMs,
      },
      latencyMs: totalLatencyMs,
    });

    this.emitProgress(
      job,
      'qa',
      `QA Gate complete: ${passedCount}/${finalDrafts.length} passed${
        repairedCount > 0 ? ` (${repairedCount} auto-repaired)` : ''
      }.`
    );

    // Step 6: Ready
    job.status = 'ready';
    job.completedAt = new Date().toISOString();
    job.latencyMs = totalLatencyMs;
    this.completedLatenciesMs.push(totalLatencyMs);
    if (this.completedLatenciesMs.length > 2000) {
      this.completedLatenciesMs = this.completedLatenciesMs.slice(-2000);
    }

    this.emitProgress(
      job,
      'ready',
      `Pipeline complete in ${(totalLatencyMs / 1000).toFixed(1)}s — dossier & ${
        finalDrafts.length
      } verified drafts ready.`
    );
  }

  public getLatencyMetrics(): LatencyMetrics {
    const totalCompletedJobs = this.completedLatenciesMs.length;
    const dlqCount = this.dlqEntries.length;

    if (totalCompletedJobs === 0) {
      return {
        totalCompletedJobs: 0,
        avgLatencySec: 0,
        p95LatencySec: 0,
        dlqCount,
      };
    }

    const sumMs = this.completedLatenciesMs.reduce((acc, v) => acc + v, 0);
    const avgLatencySec = Number((sumMs / totalCompletedJobs / 1000).toFixed(1));

    const sorted = [...this.completedLatenciesMs].sort((a, b) => a - b);
    const p95Index = Math.min(
      sorted.length - 1,
      Math.max(0, Math.ceil(sorted.length * 0.95) - 1)
    );
    const p95LatencySec = Number((sorted[p95Index] / 1000).toFixed(1));

    return {
      totalCompletedJobs,
      avgLatencySec,
      p95LatencySec,
      dlqCount,
    };
  }
}

export const jobOrchestrator = new JobOrchestrator();
