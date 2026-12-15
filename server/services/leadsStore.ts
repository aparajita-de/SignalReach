import fs from 'node:fs';
import path from 'node:path';
import type { ExtractedDossier, Stage1TokenUsage } from './dossierExtractor.ts';
import type { PersistedEmailDraft, Stage2TokenUsage } from './emailDrafter.ts';

export interface StoredLeadRecord {
  leadId: string;
  fullName: string;
  role: string;
  companyName: string;
  companyDomain: string;
  cacheHit: boolean;
  cachedAt: string;
  crawlDurationMs: number;
  llmDurationMs: number;
  sourceUrls: string[];
  pages: Record<string, string>;
  dossier: ExtractedDossier;
  tokenUsage: Stage1TokenUsage;
  senderValueProp?: string;
  senderCta?: string;
  drafts?: PersistedEmailDraft[];
  draftTokenUsage?: Stage2TokenUsage;
  draftDurationMs?: number;
  qaSummary?: {
    passedCount: number;
    repairedCount: number;
    qaCostUsd: number;
    qaDurationMs: number;
  };
  latencyMs?: number;
  createdAt: string;
  updatedAt: string;
}

export interface LeadHistorySummary {
  id: string;
  fullName: string;
  role: string;
  companyName: string;
  companyDomain: string;
  status: 'ready' | 'dossier_only';
  cacheHit: boolean;
  latencyMs: number;
  confidenceScore: number;
  avgQualityScore: number | null;
  createdAt: string;
}

interface PersistedLeadsFile {
  version: 1;
  leads: Record<string, StoredLeadRecord>;
}

export class LeadsStoreService {
  private readonly storeFilePath: string;
  private readonly memoryStore = new Map<string, StoredLeadRecord>();
  private writeChain: Promise<void> = Promise.resolve();

  constructor(storeFilePath?: string) {
    this.storeFilePath =
      storeFilePath ?? path.resolve(process.cwd(), 'data', 'leads_store.json');
    this.ensureInitialized();
    this.loadFromDisk();
  }

  private ensureInitialized(): void {
    const dir = path.dirname(this.storeFilePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    if (!fs.existsSync(this.storeFilePath)) {
      const initial: PersistedLeadsFile = { version: 1, leads: {} };
      fs.writeFileSync(this.storeFilePath, JSON.stringify(initial, null, 2), 'utf8');
    }
  }

  private loadFromDisk(): void {
    try {
      const raw = fs.readFileSync(this.storeFilePath, 'utf8');
      const parsed = JSON.parse(raw) as Partial<PersistedLeadsFile>;
      if (parsed?.leads && typeof parsed.leads === 'object') {
        for (const [id, record] of Object.entries(parsed.leads)) {
          if (record && typeof record.leadId === 'string') {
            this.memoryStore.set(id, record);
          }
        }
      }
    } catch {
      this.memoryStore.clear();
    }
  }

  private schedulePersist(): void {
    const leadsObj: Record<string, StoredLeadRecord> = {};
    for (const [id, record] of this.memoryStore.entries()) {
      leadsObj[id] = record;
    }

    const payload: PersistedLeadsFile = { version: 1, leads: leadsObj };
    const serialized = JSON.stringify(payload, null, 2);
    const tmpPath = `${this.storeFilePath}.tmp`;

    this.writeChain = this.writeChain
      .then(async () => {
        await fs.promises.mkdir(path.dirname(this.storeFilePath), { recursive: true });
        await fs.promises.writeFile(tmpPath, serialized, 'utf8');
        await fs.promises.rename(tmpPath, this.storeFilePath);
      })
      .catch(() => {
        // Keep in-memory store authoritative on transient write failure
      });
  }

  public saveLead(record: StoredLeadRecord): StoredLeadRecord {
    this.memoryStore.set(record.leadId, record);

    // Keep bounded store size (latest 500 leads)
    if (this.memoryStore.size > 500) {
      const oldestKey = this.memoryStore.keys().next().value;
      if (oldestKey) {
        this.memoryStore.delete(oldestKey);
      }
    }

    this.schedulePersist();
    return record;
  }

  public getLead(leadId: string): StoredLeadRecord | null {
    return this.memoryStore.get(leadId) ?? null;
  }

  public updateLeadDrafts(
    leadId: string,
    payload: {
      drafts: PersistedEmailDraft[];
      draftTokenUsage: Stage2TokenUsage;
      draftDurationMs: number;
      senderValueProp: string;
      senderCta: string;
      qaSummary?: {
        passedCount: number;
        repairedCount: number;
        qaCostUsd: number;
        qaDurationMs: number;
      };
      latencyMs?: number;
    }
  ): StoredLeadRecord | null {
    const existing = this.memoryStore.get(leadId);
    if (!existing) {
      return null;
    }

    const updated: StoredLeadRecord = {
      ...existing,
      senderValueProp: payload.senderValueProp,
      senderCta: payload.senderCta,
      drafts: payload.drafts,
      draftTokenUsage: payload.draftTokenUsage,
      draftDurationMs: payload.draftDurationMs,
      ...(payload.qaSummary ? { qaSummary: payload.qaSummary } : {}),
      ...(typeof payload.latencyMs === 'number' ? { latencyMs: payload.latencyMs } : {}),
      updatedAt: new Date().toISOString(),
    };

    this.memoryStore.set(leadId, updated);
    this.schedulePersist();
    return updated;
  }

  public listLeads(): StoredLeadRecord[] {
    return Array.from(this.memoryStore.values()).sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }

  public listLeadSummaries(): LeadHistorySummary[] {
    return this.listLeads().map((lead) => {
      const drafts = Array.isArray(lead.drafts) ? lead.drafts : [];
      const scoredDrafts = drafts.filter((d) => typeof d.qualityScore === 'number');
      const avgQualityScore =
        scoredDrafts.length > 0
          ? Math.round(
              scoredDrafts.reduce((sum, d) => sum + (d.qualityScore ?? 0), 0) / scoredDrafts.length
            )
          : null;

      return {
        id: lead.leadId,
        fullName: lead.fullName,
        role: lead.role,
        companyName: lead.companyName,
        companyDomain: lead.companyDomain,
        status: drafts.length > 0 ? 'ready' : 'dossier_only',
        cacheHit: lead.cacheHit,
        latencyMs:
          lead.latencyMs ??
          lead.crawlDurationMs + lead.llmDurationMs + (lead.draftDurationMs ?? 0),
        confidenceScore: lead.dossier.confidenceScore,
        avgQualityScore,
        createdAt: lead.createdAt,
      };
    });
  }

  public getQaMetrics(): {
    totalDrafts: number;
    firstPassRatePct: number;
    finalPassRatePct: number;
    repairedCount: number;
    avgQualityScore: number;
  } {
    let totalDrafts = 0;
    let firstPassCount = 0;
    let finalPassCount = 0;
    let repairedCount = 0;
    let totalScore = 0;

    for (const lead of this.memoryStore.values()) {
      if (!Array.isArray(lead.drafts)) continue;
      for (const draft of lead.drafts) {
        if (typeof draft.qualityScore !== 'number' || typeof draft.qualityPassed !== 'boolean') {
          continue;
        }
        totalDrafts += 1;
        totalScore += draft.qualityScore;
        if (draft.wasRepaired === true) {
          repairedCount += 1;
        } else if (draft.qualityPassed) {
          firstPassCount += 1;
        }
        if (draft.qualityPassed) {
          finalPassCount += 1;
        }
      }
    }

    if (totalDrafts === 0) {
      return {
        totalDrafts: 0,
        firstPassRatePct: 0,
        finalPassRatePct: 0,
        repairedCount: 0,
        avgQualityScore: 0,
      };
    }

    return {
      totalDrafts,
      firstPassRatePct: Math.round((firstPassCount / totalDrafts) * 100),
      finalPassRatePct: Math.round((finalPassCount / totalDrafts) * 100),
      repairedCount,
      avgQualityScore: Math.round(totalScore / totalDrafts),
    };
  }
}

export const leadsStoreService = new LeadsStoreService();
