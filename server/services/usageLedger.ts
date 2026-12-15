import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export interface ModelPricing {
  inputUsdPer1M: number;
  outputUsdPer1M: number;
}

/**
 * Configurable per-1M-token pricing table (USD).
 */
export const MODEL_PRICING_TABLE: Record<string, ModelPricing> = {
  'gemini-3.5-flash-lite': { inputUsdPer1M: 0.15, outputUsdPer1M: 0.6 },
  'gemini-2.5-flash': { inputUsdPer1M: 0.15, outputUsdPer1M: 0.6 },
  'gemini-2.5-pro': { inputUsdPer1M: 1.25, outputUsdPer1M: 10.0 },
  'gemini-4-hydrogen': { inputUsdPer1M: 0.15, outputUsdPer1M: 0.6 },
};

const DEFAULT_PRICING: ModelPricing = {
  inputUsdPer1M: 0.15,
  outputUsdPer1M: 0.6,
};

export interface UsageLedgerEntry {
  id: string;
  leadId: string;
  stage: string;
  model: string;
  promptVersion: string;
  promptTokens: number;
  completionTokens: number;
  estimatedCostUsd: number;
  durationMs: number;
  createdAt: string;
}

interface PersistedUsageLedger {
  version: 1;
  entries: UsageLedgerEntry[];
}

export interface UsageSummary {
  totalCalls: number;
  totalPromptTokens: number;
  totalCompletionTokens: number;
  totalTokens: number;
  totalCostUsd: number;
  uniqueLeads: number;
  avgCostPerLeadUsd: number;
  avgDurationMs: number;
  byStage: Record<
    string,
    {
      calls: number;
      tokens: number;
      costUsd: number;
    }
  >;
}

export function calculateEstimatedCostUsd(
  model: string,
  promptTokens: number,
  completionTokens: number
): number {
  const pricing = MODEL_PRICING_TABLE[model] ?? DEFAULT_PRICING;
  const inputCost = (Math.max(0, promptTokens) / 1_000_000) * pricing.inputUsdPer1M;
  const outputCost = (Math.max(0, completionTokens) / 1_000_000) * pricing.outputUsdPer1M;
  return Number((inputCost + outputCost).toFixed(6));
}

export class UsageLedgerService {
  private readonly ledgerFilePath: string;
  private entries: UsageLedgerEntry[] = [];
  private writeChain: Promise<void> = Promise.resolve();

  constructor(ledgerFilePath?: string) {
    this.ledgerFilePath =
      ledgerFilePath ?? path.resolve(process.cwd(), 'data', 'usage_ledger.json');
    this.ensureInitialized();
    this.loadFromDisk();
  }

  private ensureInitialized(): void {
    const dir = path.dirname(this.ledgerFilePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    if (!fs.existsSync(this.ledgerFilePath)) {
      const initial: PersistedUsageLedger = { version: 1, entries: [] };
      fs.writeFileSync(this.ledgerFilePath, JSON.stringify(initial, null, 2), 'utf8');
    }
  }

  private loadFromDisk(): void {
    try {
      const raw = fs.readFileSync(this.ledgerFilePath, 'utf8');
      const parsed = JSON.parse(raw) as Partial<PersistedUsageLedger>;
      if (Array.isArray(parsed?.entries)) {
        this.entries = parsed.entries.filter(
          (item): item is UsageLedgerEntry =>
            Boolean(item && typeof item.id === 'string' && typeof item.model === 'string')
        );
      }
    } catch {
      this.entries = [];
    }
  }

  private schedulePersist(): void {
    const payload: PersistedUsageLedger = {
      version: 1,
      entries: [...this.entries],
    };
    const serialized = JSON.stringify(payload, null, 2);
    const tmpPath = `${this.ledgerFilePath}.tmp`;

    this.writeChain = this.writeChain
      .then(async () => {
        await fs.promises.mkdir(path.dirname(this.ledgerFilePath), { recursive: true });
        await fs.promises.writeFile(tmpPath, serialized, 'utf8');
        await fs.promises.rename(tmpPath, this.ledgerFilePath);
      })
      .catch(() => {
        // Keep in-memory ledger intact on transient write errors
      });
  }

  public recordUsage(params: {
    leadId: string;
    stage: string;
    model: string;
    promptVersion: string;
    promptTokens: number;
    completionTokens: number;
    durationMs: number;
  }): UsageLedgerEntry {
    const promptTokens = Math.max(0, Math.round(params.promptTokens));
    const completionTokens = Math.max(0, Math.round(params.completionTokens));
    const estimatedCostUsd = calculateEstimatedCostUsd(
      params.model,
      promptTokens,
      completionTokens
    );

    const entry: UsageLedgerEntry = {
      id: `usg_${crypto.randomUUID().slice(0, 12)}`,
      leadId: params.leadId,
      stage: params.stage,
      model: params.model,
      promptVersion: params.promptVersion,
      promptTokens,
      completionTokens,
      estimatedCostUsd,
      durationMs: Math.max(0, Math.round(params.durationMs)),
      createdAt: new Date().toISOString(),
    };

    this.entries.push(entry);
    // Keep bounded history in file (last 5,000 calls)
    if (this.entries.length > 5000) {
      this.entries = this.entries.slice(-5000);
    }

    this.schedulePersist();
    return entry;
  }

  public getUsageSummary(): UsageSummary {
    let totalPromptTokens = 0;
    let totalCompletionTokens = 0;
    let totalCostUsd = 0;
    let totalDurationMs = 0;
    const leadIds = new Set<string>();
    const byStage: UsageSummary['byStage'] = {};

    for (const entry of this.entries) {
      totalPromptTokens += entry.promptTokens;
      totalCompletionTokens += entry.completionTokens;
      totalCostUsd += entry.estimatedCostUsd;
      totalDurationMs += entry.durationMs;
      if (entry.leadId) {
        leadIds.add(entry.leadId);
      }

      if (!byStage[entry.stage]) {
        byStage[entry.stage] = { calls: 0, tokens: 0, costUsd: 0 };
      }
      byStage[entry.stage].calls += 1;
      byStage[entry.stage].tokens += entry.promptTokens + entry.completionTokens;
      byStage[entry.stage].costUsd = Number(
        (byStage[entry.stage].costUsd + entry.estimatedCostUsd).toFixed(6)
      );
    }

    const totalCalls = this.entries.length;
    const totalTokens = totalPromptTokens + totalCompletionTokens;
    const uniqueLeads = leadIds.size;
    const avgCostPerLeadUsd =
      uniqueLeads === 0 ? 0 : Number((totalCostUsd / uniqueLeads).toFixed(6));
    const avgDurationMs = totalCalls === 0 ? 0 : Math.round(totalDurationMs / totalCalls);

    return {
      totalCalls,
      totalPromptTokens,
      totalCompletionTokens,
      totalTokens,
      totalCostUsd: Number(totalCostUsd.toFixed(6)),
      uniqueLeads,
      avgCostPerLeadUsd,
      avgDurationMs,
      byStage,
    };
  }
}

export const usageLedgerService = new UsageLedgerService();
