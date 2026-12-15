import type {
  CacheMetrics,
  CrawlData,
  CrawlPageSummary,
  DossierRunResult,
  DraftsRunResult,
  EmailLengthMode,
  EmailTone,
  LatencyMetricsSummary,
  LeadHistorySummary,
  PersistedLeadResponse,
  PipelineJobStatus,
  QaMetricsSummary,
  Stage1Dossier,
  Stage1TokenUsage,
  Stage2EmailDraft,
  Stage2TokenUsage,
  UsageMetricsSummary,
} from '../types/signalreach';

export interface HealthReadyResponse {
  status: 'ready' | 'not_ready';
  uptimeSec: number;
  checks: {
    api: string;
    ssrfGuard: string;
  };
}

export interface DomainValidationSuccess {
  valid: true;
  domain: string;
  resolvedIps: string[];
  correlationId?: string;
  idempotentReplay?: boolean;
}

export interface DomainValidationFailure {
  valid: false;
  error: string;
  code?: string;
  domain?: string;
  blockedIp?: string;
  correlationId?: string;
  retryAfterSec?: number;
}

export type DomainValidationResult = DomainValidationSuccess | DomainValidationFailure;

export type CrawlApiResult =
  | { ok: true; data: CrawlData }
  | { ok: false; failure: DomainValidationFailure };

export type DossierApiResult =
  | { ok: true; data: DossierRunResult }
  | { ok: false; failure: DomainValidationFailure };

export type DraftsApiResult =
  | { ok: true; data: DraftsRunResult }
  | { ok: false; failure: DomainValidationFailure };

export interface EnqueueResearchResponse {
  jobId: string;
  leadId: string;
  domain: string;
  status: PipelineJobStatus;
  correlationId?: string;
}

export type EnqueueResearchApiResult =
  | { ok: true; data: EnqueueResearchResponse }
  | { ok: false; failure: DomainValidationFailure };

function createRequestId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `req_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

export async function checkApiReadiness(signal?: AbortSignal): Promise<HealthReadyResponse> {
  const response = await fetch('/api/health/ready', {
    method: 'GET',
    headers: { Accept: 'application/json' },
    signal,
  });

  if (!response.ok) {
    throw new Error(`Readiness probe returned ${response.status}`);
  }

  return (await response.json()) as HealthReadyResponse;
}

export async function fetchCacheMetrics(signal?: AbortSignal): Promise<CacheMetrics> {
  const response = await fetch('/api/metrics/cache', {
    method: 'GET',
    headers: { Accept: 'application/json' },
    signal,
  });

  if (!response.ok) {
    throw new Error(`Cache metrics probe returned ${response.status}`);
  }

  return (await response.json()) as CacheMetrics;
}

export async function fetchUsageMetrics(signal?: AbortSignal): Promise<UsageMetricsSummary> {
  const response = await fetch('/api/metrics/usage', {
    method: 'GET',
    headers: { Accept: 'application/json' },
    signal,
  });

  if (!response.ok) {
    throw new Error(`Usage metrics probe returned ${response.status}`);
  }

  return (await response.json()) as UsageMetricsSummary;
}

export async function fetchQaMetrics(signal?: AbortSignal): Promise<QaMetricsSummary> {
  const response = await fetch('/api/metrics/qa', {
    method: 'GET',
    headers: { Accept: 'application/json' },
    signal,
  });

  if (!response.ok) {
    throw new Error(`QA metrics probe returned ${response.status}`);
  }

  return (await response.json()) as QaMetricsSummary;
}

export async function fetchLatencyMetrics(signal?: AbortSignal): Promise<LatencyMetricsSummary> {
  const response = await fetch('/api/metrics/latency', {
    method: 'GET',
    headers: { Accept: 'application/json' },
    signal,
  });

  if (!response.ok) {
    throw new Error(`Latency metrics probe returned ${response.status}`);
  }

  return (await response.json()) as LatencyMetricsSummary;
}

export async function validateCompanyDomain(
  rawDomain: string,
  idempotencyKey?: string
): Promise<DomainValidationResult> {
  const requestId = createRequestId();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
    'X-Request-ID': requestId,
  };

  if (idempotencyKey) {
    headers['Idempotency-Key'] = idempotencyKey;
  }

  try {
    const response = await fetch('/api/security/validate-domain', {
      method: 'POST',
      headers,
      body: JSON.stringify({ domain: rawDomain }),
    });

    const correlationId = response.headers.get('X-Request-ID') || requestId;
    const idempotentReplay = response.headers.get('X-Idempotent-Replay') === 'true';

    let payload: Record<string, unknown> = {};
    try {
      payload = (await response.json()) as Record<string, unknown>;
    } catch {
      payload = {};
    }

    if (response.ok && payload.valid === true && typeof payload.domain === 'string') {
      return {
        valid: true,
        domain: payload.domain,
        resolvedIps: Array.isArray(payload.resolvedIps)
          ? payload.resolvedIps.map(String)
          : [],
        correlationId,
        idempotentReplay,
      };
    }

    return {
      valid: false,
      error:
        typeof payload.error === 'string'
          ? payload.error
          : typeof payload.message === 'string'
          ? payload.message
          : `Domain validation rejected (HTTP ${response.status}).`,
      code: typeof payload.code === 'string' ? payload.code : undefined,
      domain: typeof payload.domain === 'string' ? payload.domain : undefined,
      blockedIp: typeof payload.blockedIp === 'string' ? payload.blockedIp : undefined,
      correlationId:
        typeof payload.correlationId === 'string' ? payload.correlationId : correlationId,
      retryAfterSec:
        typeof payload.retryAfterSec === 'number' ? payload.retryAfterSec : undefined,
    };
  } catch {
    return {
      valid: false,
      error: 'Unable to reach the backend validation API. Verify the server is running.',
      code: 'API_UNREACHABLE',
      correlationId: requestId,
    };
  }
}

export async function crawlCompanyDomainApi(
  companyDomain: string,
  options: { forceRefresh?: boolean; idempotencyKey?: string } = {}
): Promise<CrawlApiResult> {
  const requestId = createRequestId();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
    'X-Request-ID': requestId,
  };

  if (options.idempotencyKey) {
    headers['Idempotency-Key'] = options.idempotencyKey;
  }

  try {
    const response = await fetch('/api/research/crawl', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        companyDomain,
        forceRefresh: Boolean(options.forceRefresh),
      }),
    });

    const correlationId = response.headers.get('X-Request-ID') || requestId;
    const idempotentReplay = response.headers.get('X-Idempotent-Replay') === 'true';

    let payload: Record<string, unknown> = {};
    try {
      payload = (await response.json()) as Record<string, unknown>;
    } catch {
      payload = {};
    }

    if (response.ok && typeof payload.domain === 'string') {
      const summaries = Array.isArray(payload.pageSummaries)
        ? (payload.pageSummaries as CrawlPageSummary[])
        : [];
      const sourceUrls = Array.isArray(payload.sourceUrls)
        ? payload.sourceUrls.map(String)
        : [];

      return {
        ok: true,
        data: {
          domain: payload.domain,
          cacheHit: Boolean(payload.cacheHit),
          cachedAt:
            typeof payload.cachedAt === 'string'
              ? payload.cachedAt
              : new Date().toISOString(),
          sourceUrls,
          pageSummaries: summaries,
          durationMs: typeof payload.durationMs === 'number' ? payload.durationMs : 0,
          correlationId,
          idempotentReplay,
        },
      };
    }

    return {
      ok: false,
      failure: {
        valid: false,
        error:
          typeof payload.error === 'string'
            ? payload.error
            : typeof payload.message === 'string'
            ? payload.message
            : `Crawl request rejected (HTTP ${response.status}).`,
        code: typeof payload.code === 'string' ? payload.code : undefined,
        domain: typeof payload.domain === 'string' ? payload.domain : undefined,
        blockedIp: typeof payload.blockedIp === 'string' ? payload.blockedIp : undefined,
        correlationId:
          typeof payload.correlationId === 'string' ? payload.correlationId : correlationId,
        retryAfterSec:
          typeof payload.retryAfterSec === 'number' ? payload.retryAfterSec : undefined,
      },
    };
  } catch {
    return {
      ok: false,
      failure: {
        valid: false,
        error: 'Unable to reach the research crawler API. Verify the server is running.',
        code: 'API_UNREACHABLE',
        correlationId: requestId,
      },
    };
  }
}

export async function runResearchDossierApi(
  input: {
    fullName: string;
    role: string;
    companyName: string;
    companyDomain: string;
    forceRefresh?: boolean;
  },
  idempotencyKey?: string
): Promise<DossierApiResult> {
  const requestId = createRequestId();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
    'X-Request-ID': requestId,
  };

  if (idempotencyKey) {
    headers['Idempotency-Key'] = idempotencyKey;
  }

  try {
    const response = await fetch('/api/research/dossier', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        fullName: input.fullName,
        role: input.role,
        companyName: input.companyName,
        companyDomain: input.companyDomain,
        forceRefresh: Boolean(input.forceRefresh),
      }),
    });

    const correlationId = response.headers.get('X-Request-ID') || requestId;

    let payload: Record<string, unknown> = {};
    try {
      payload = (await response.json()) as Record<string, unknown>;
    } catch {
      payload = {};
    }

    if (
      response.ok &&
      typeof payload.leadId === 'string' &&
      payload.dossier &&
      typeof payload.dossier === 'object'
    ) {
      return {
        ok: true,
        data: {
          leadId: payload.leadId,
          domain: String(payload.domain ?? input.companyDomain),
          cacheHit: Boolean(payload.cacheHit),
          cachedAt:
            typeof payload.cachedAt === 'string'
              ? payload.cachedAt
              : new Date().toISOString(),
          crawlDurationMs:
            typeof payload.crawlDurationMs === 'number' ? payload.crawlDurationMs : 0,
          llmDurationMs: typeof payload.llmDurationMs === 'number' ? payload.llmDurationMs : 0,
          tokenUsage: payload.tokenUsage as Stage1TokenUsage,
          dossier: payload.dossier as Stage1Dossier,
          sourceUrls: Array.isArray(payload.sourceUrls) ? payload.sourceUrls.map(String) : [],
          pageSummaries: Array.isArray(payload.pageSummaries)
            ? (payload.pageSummaries as CrawlPageSummary[])
            : [],
          droppedUngroundedSignals:
            typeof payload.droppedUngroundedSignals === 'number'
              ? payload.droppedUngroundedSignals
              : 0,
          correlationId,
        },
      };
    }

    return {
      ok: false,
      failure: {
        valid: false,
        error:
          typeof payload.error === 'string'
            ? payload.error
            : typeof payload.message === 'string'
            ? payload.message
            : `Dossier extraction failed (HTTP ${response.status}).`,
        code: typeof payload.code === 'string' ? payload.code : undefined,
        domain: typeof payload.domain === 'string' ? payload.domain : undefined,
        blockedIp: typeof payload.blockedIp === 'string' ? payload.blockedIp : undefined,
        correlationId:
          typeof payload.correlationId === 'string' ? payload.correlationId : correlationId,
        retryAfterSec:
          typeof payload.retryAfterSec === 'number' ? payload.retryAfterSec : undefined,
      },
    };
  } catch {
    return {
      ok: false,
      failure: {
        valid: false,
        error: 'Unable to reach the research dossier API. Verify the server is running.',
        code: 'API_UNREACHABLE',
        correlationId: requestId,
      },
    };
  }
}

export async function generateEmailDraftsApi(
  input: {
    leadId: string;
    senderValueProp: string;
    senderCta: string;
    tone?: EmailTone;
    focusSignal?: string;
  },
  idempotencyKey?: string
): Promise<DraftsApiResult> {
  const requestId = createRequestId();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
    'X-Request-ID': requestId,
  };

  if (idempotencyKey) {
    headers['Idempotency-Key'] = idempotencyKey;
  }

  try {
    const response = await fetch('/api/research/drafts', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        leadId: input.leadId,
        senderValueProp: input.senderValueProp,
        senderCta: input.senderCta,
        tone: input.tone ?? 'Direct',
        ...(input.focusSignal ? { focusSignal: input.focusSignal } : {}),
      }),
    });

    const correlationId = response.headers.get('X-Request-ID') || requestId;

    let payload: Record<string, unknown> = {};
    try {
      payload = (await response.json()) as Record<string, unknown>;
    } catch {
      payload = {};
    }

    if (
      response.ok &&
      typeof payload.leadId === 'string' &&
      Array.isArray(payload.drafts)
    ) {
      return {
        ok: true,
        data: {
          leadId: payload.leadId,
          drafts: payload.drafts as Stage2EmailDraft[],
          tokenUsage: payload.tokenUsage as Stage2TokenUsage,
          qaSummary:
            payload.qaSummary && typeof payload.qaSummary === 'object'
              ? (payload.qaSummary as DraftsRunResult['qaSummary'])
              : undefined,
          durationMs: typeof payload.durationMs === 'number' ? payload.durationMs : 0,
          correlationId,
        },
      };
    }

    return {
      ok: false,
      failure: {
        valid: false,
        error:
          typeof payload.error === 'string'
            ? payload.error
            : typeof payload.message === 'string'
            ? payload.message
            : `Email drafting failed (HTTP ${response.status}).`,
        code: typeof payload.code === 'string' ? payload.code : undefined,
        correlationId:
          typeof payload.correlationId === 'string' ? payload.correlationId : correlationId,
        retryAfterSec:
          typeof payload.retryAfterSec === 'number' ? payload.retryAfterSec : undefined,
      },
    };
  } catch {
    return {
      ok: false,
      failure: {
        valid: false,
        error: 'Unable to reach the email drafting API. Verify the server is running.',
        code: 'API_UNREACHABLE',
        correlationId: requestId,
      },
    };
  }
}

export async function enqueueResearchPipelineApi(
  input: {
    fullName: string;
    role: string;
    companyName: string;
    companyDomain: string;
    senderValueProp: string;
    senderCta: string;
    tone?: EmailTone;
    focusSignal?: string;
    forceRefresh?: boolean;
  },
  idempotencyKey: string
): Promise<EnqueueResearchApiResult> {
  const requestId = createRequestId();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
    'X-Request-ID': requestId,
    'Idempotency-Key': idempotencyKey,
  };

  try {
    const response = await fetch('/api/leads/research', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        fullName: input.fullName,
        role: input.role,
        companyName: input.companyName,
        companyDomain: input.companyDomain,
        senderValueProp: input.senderValueProp,
        senderCta: input.senderCta,
        tone: input.tone ?? 'Direct',
        ...(input.focusSignal ? { focusSignal: input.focusSignal } : {}),
        forceRefresh: Boolean(input.forceRefresh),
      }),
    });

    const correlationId = response.headers.get('X-Request-ID') || requestId;

    let payload: Record<string, unknown> = {};
    try {
      payload = (await response.json()) as Record<string, unknown>;
    } catch {
      payload = {};
    }

    if (
      (response.status === 202 || response.ok) &&
      typeof payload.jobId === 'string' &&
      typeof payload.leadId === 'string'
    ) {
      return {
        ok: true,
        data: {
          jobId: payload.jobId,
          leadId: payload.leadId,
          domain: typeof payload.domain === 'string' ? payload.domain : input.companyDomain,
          status: (payload.status as PipelineJobStatus) ?? 'queued',
          correlationId,
        },
      };
    }

    return {
      ok: false,
      failure: {
        valid: false,
        error:
          typeof payload.error === 'string'
            ? payload.error
            : typeof payload.message === 'string'
            ? payload.message
            : `Pipeline enqueue rejected (HTTP ${response.status}).`,
        code: typeof payload.code === 'string' ? payload.code : undefined,
        domain: typeof payload.domain === 'string' ? payload.domain : undefined,
        blockedIp: typeof payload.blockedIp === 'string' ? payload.blockedIp : undefined,
        correlationId:
          typeof payload.correlationId === 'string' ? payload.correlationId : correlationId,
        retryAfterSec:
          typeof payload.retryAfterSec === 'number' ? payload.retryAfterSec : undefined,
      },
    };
  } catch {
    return {
      ok: false,
      failure: {
        valid: false,
        error: 'Unable to reach the research pipeline API. Verify the server is running.',
        code: 'API_UNREACHABLE',
        correlationId: requestId,
      },
    };
  }
}

export async function fetchLeadRecordApi(leadId: string): Promise<PersistedLeadResponse> {
  const response = await fetch(`/api/leads/${encodeURIComponent(leadId)}`, {
    method: 'GET',
    headers: { Accept: 'application/json' },
  });

  if (!response.ok) {
    throw new Error(`Failed to fetch lead record (${response.status})`);
  }

  return (await response.json()) as PersistedLeadResponse;
}

export async function fetchRecentLeadsApi(
  signal?: AbortSignal
): Promise<{ leads: LeadHistorySummary[]; total: number }> {
  const response = await fetch('/api/leads', {
    method: 'GET',
    headers: { Accept: 'application/json' },
    signal,
  });

  if (!response.ok) {
    throw new Error(`Failed to fetch recent leads (${response.status})`);
  }

  return (await response.json()) as { leads: LeadHistorySummary[]; total: number };
}

export async function regenerateLeadDraftsApi(
  leadId: string,
  input: {
    tone: EmailTone;
    focusSignal?: string | null;
    lengthMode?: EmailLengthMode;
    senderValueProp?: string;
    senderCta?: string;
  },
  idempotencyKey?: string
): Promise<DraftsApiResult> {
  const requestId = createRequestId();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
    'X-Request-ID': requestId,
  };

  if (idempotencyKey) {
    headers['Idempotency-Key'] = idempotencyKey;
  }

  try {
    const response = await fetch(`/api/leads/${encodeURIComponent(leadId)}/regenerate`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        tone: input.tone,
        focusSignal: input.focusSignal ?? null,
        lengthMode: input.lengthMode ?? 'standard',
        ...(input.senderValueProp ? { senderValueProp: input.senderValueProp } : {}),
        ...(input.senderCta ? { senderCta: input.senderCta } : {}),
      }),
    });

    const correlationId = response.headers.get('X-Request-ID') || requestId;

    let payload: Record<string, unknown> = {};
    try {
      payload = (await response.json()) as Record<string, unknown>;
    } catch {
      payload = {};
    }

    if (
      response.ok &&
      typeof payload.leadId === 'string' &&
      Array.isArray(payload.drafts)
    ) {
      return {
        ok: true,
        data: {
          leadId: payload.leadId,
          drafts: payload.drafts as Stage2EmailDraft[],
          tokenUsage: payload.tokenUsage as Stage2TokenUsage,
          qaSummary:
            payload.qaSummary && typeof payload.qaSummary === 'object'
              ? (payload.qaSummary as DraftsRunResult['qaSummary'])
              : undefined,
          durationMs: typeof payload.durationMs === 'number' ? payload.durationMs : 0,
          regeneratedFromCache: payload.regeneratedFromCache === true,
          correlationId,
        },
      };
    }

    return {
      ok: false,
      failure: {
        valid: false,
        error:
          typeof payload.error === 'string'
            ? payload.error
            : typeof payload.message === 'string'
            ? payload.message
            : `Zero-scrape regeneration failed (HTTP ${response.status}).`,
        code: typeof payload.code === 'string' ? payload.code : undefined,
        correlationId:
          typeof payload.correlationId === 'string' ? payload.correlationId : correlationId,
        retryAfterSec:
          typeof payload.retryAfterSec === 'number' ? payload.retryAfterSec : undefined,
      },
    };
  } catch {
    return {
      ok: false,
      failure: {
        valid: false,
        error: 'Unable to reach the regeneration API. Verify the server is running.',
        code: 'API_UNREACHABLE',
        correlationId: requestId,
      },
    };
  }
}
