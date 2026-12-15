import * as cheerio from 'cheerio';
import { sanitizeAndValidateDomain, SSRFError } from '../security/ssrfGuard.ts';

export const TARGET_CRAWL_PATHS = ['/', '/about', '/careers', '/blog', '/pricing'] as const;

const CONCURRENCY_LIMIT = 3;
const FETCH_TIMEOUT_MS = 8_000;
const MAX_REDIRECT_HOPS = 4;
const MAX_HTML_BYTES = 1_500_000; // 1.5 MB safety cap
const MAX_PAGE_CHARS = 4_500;
const MIN_MEANINGFUL_CHARS = 150;
const USER_AGENT = 'SignalReachBot/1.0';

export interface CrawlResult {
  domain: string;
  cacheHit: boolean;
  cachedAt: string;
  sourceUrls: string[];
  pages: Record<string, string>;
  durationMs: number;
}

interface SinglePageOutcome {
  url: string;
  text: string;
}

function getFirecrawlApiKey(): string | null {
  const raw = process.env.FIRECRAWL_API_KEY?.trim();
  if (!raw || raw === 'MY_FIRECRAWL_API_KEY') {
    return null;
  }
  return raw;
}

function cleanAndCapText(raw: string): string {
  return raw.replace(/\s+/g, ' ').trim().slice(0, MAX_PAGE_CHARS);
}

function extractCleanTextFromHtml(html: string): string {
  const $ = cheerio.load(html);

  $('script, style, noscript, svg, nav, footer, iframe, template').remove();

  const title = $('title').first().text().replace(/\s+/g, ' ').trim();
  const metaDesc = $('meta[name="description"]').attr('content')?.replace(/\s+/g, ' ').trim() ?? '';
  const bodyText = $('body').text().replace(/\s+/g, ' ').trim();

  const combinedParts = [
    title ? `Title: ${title}` : '',
    metaDesc ? `Summary: ${metaDesc}` : '',
    bodyText,
  ].filter(Boolean);

  return cleanAndCapText(combinedParts.join(' '));
}

async function readResponseTextWithCap(response: Response, maxBytes: number): Promise<string> {
  if (!response.body) {
    const text = await response.text();
    return text.slice(0, maxBytes);
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8', { fatal: false });
  let totalBytes = 0;
  let accumulated = '';

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;

      const remaining = maxBytes - totalBytes;
      if (remaining <= 0) {
        await reader.cancel();
        break;
      }

      if (value.byteLength > remaining) {
        accumulated += decoder.decode(value.subarray(0, remaining), { stream: false });
        await reader.cancel();
        break;
      }

      totalBytes += value.byteLength;
      accumulated += decoder.decode(value, { stream: true });
    }
    accumulated += decoder.decode();
  } finally {
    reader.releaseLock();
  }

  return accumulated;
}

async function fetchWithRedirectSsrfGuard(
  initialUrl: string,
  initialValidatedHost: string
): Promise<{ finalUrl: string; html: string } | null> {
  let currentUrl = initialUrl;
  let lastValidatedHost = initialValidatedHost;

  for (let hop = 0; hop <= MAX_REDIRECT_HOPS; hop++) {
    const parsed = new URL(currentUrl);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }

    const currentHost = parsed.hostname.toLowerCase();
    if (currentHost !== lastValidatedHost) {
      // Re-validate redirect target hostname against SSRF guard
      await sanitizeAndValidateDomain(currentHost);
      lastValidatedHost = currentHost;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

    let response: Response;
    try {
      response = await fetch(currentUrl, {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'User-Agent': USER_AGENT,
          Accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.8',
          'Accept-Language': 'en-US,en;q=0.9',
        },
      });
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }

    // Handle HTTP redirects manually so every redirect target passes SSRF validation
    if (
      response.status === 301 ||
      response.status === 302 ||
      response.status === 303 ||
      response.status === 307 ||
      response.status === 308
    ) {
      const location = response.headers.get('location');
      if (!location || hop === MAX_REDIRECT_HOPS) {
        return null;
      }
      let nextUrl: URL;
      try {
        nextUrl = new URL(location, currentUrl);
      } catch {
        return null;
      }
      if (nextUrl.protocol !== 'http:' && nextUrl.protocol !== 'https:') {
        return null;
      }
      // Explicitly validate cross-host redirect before issuing next fetch
      const nextHost = nextUrl.hostname.toLowerCase();
      if (nextHost !== lastValidatedHost) {
        await sanitizeAndValidateDomain(nextHost);
        lastValidatedHost = nextHost;
      }
      currentUrl = nextUrl.toString();
      continue;
    }

    if (response.status !== 200) {
      return null;
    }

    const contentType = (response.headers.get('content-type') || '').toLowerCase();
    if (
      !contentType.includes('text/html') &&
      !contentType.includes('application/xhtml+xml')
    ) {
      return null;
    }

    const html = await readResponseTextWithCap(response, MAX_HTML_BYTES);
    return { finalUrl: currentUrl, html };
  }

  return null;
}

async function scrapeViaFirecrawl(
  targetUrl: string,
  apiKey: string
): Promise<SinglePageOutcome | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    const response = await fetch('https://api.firecrawl.dev/v1/scrape', {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
        'User-Agent': USER_AGENT,
      },
      body: JSON.stringify({
        url: targetUrl,
        formats: ['markdown'],
        onlyMainContent: true,
      }),
    });

    if (!response.ok) {
      return null;
    }

    const json = (await response.json()) as {
      success?: boolean;
      data?: {
        markdown?: string;
        metadata?: { sourceURL?: string };
      };
    };

    const markdown = json?.data?.markdown;
    if (!json?.success || typeof markdown !== 'string') {
      return null;
    }

    const cleaned = cleanAndCapText(markdown);
    if (cleaned.length < MIN_MEANINGFUL_CHARS) {
      return null;
    }

    const resolvedUrl = json.data?.metadata?.sourceURL || targetUrl;
    return { url: resolvedUrl, text: cleaned };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function scrapeSinglePath(
  domain: string,
  targetPath: string,
  firecrawlKey: string | null
): Promise<SinglePageOutcome | null> {
  const targetUrl = `https://${domain}${targetPath === '/' ? '/' : targetPath}`;

  if (firecrawlKey) {
    const fcResult = await scrapeViaFirecrawl(targetUrl, firecrawlKey);
    if (fcResult) {
      return fcResult;
    }
  }

  try {
    const fetched = await fetchWithRedirectSsrfGuard(targetUrl, domain);
    if (!fetched) {
      return null;
    }

    const text = extractCleanTextFromHtml(fetched.html);
    if (text.length < MIN_MEANINGFUL_CHARS) {
      return null;
    }

    return {
      url: fetched.finalUrl,
      text,
    };
  } catch (error) {
    // Re-throw SSRF redirect blocks only if the root path itself attempted an SSRF redirect;
    // otherwise skip the blocked subpage safely without leaking internal data.
    if (error instanceof SSRFError && targetPath === '/') {
      throw error;
    }
    return null;
  }
}

async function runWithConcurrency<T, R>(
  items: readonly T[],
  limit: number,
  worker: (item: T) => Promise<R>
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let nextIndex = 0;

  async function runWorker(): Promise<void> {
    while (true) {
      const currentIndex = nextIndex;
      nextIndex += 1;
      if (currentIndex >= items.length) {
        return;
      }
      results[currentIndex] = await worker(items[currentIndex]);
    }
  }

  const workerCount = Math.min(limit, items.length);
  await Promise.all(Array.from({ length: workerCount }, () => runWorker()));
  return results;
}

export async function crawlCompanyDomain(rawDomain: string): Promise<CrawlResult> {
  const startedAt = Date.now();
  const validated = await sanitizeAndValidateDomain(rawDomain);
  const domain = validated.domain;
  const firecrawlKey = getFirecrawlApiKey();

  const outcomes = await runWithConcurrency(
    TARGET_CRAWL_PATHS,
    CONCURRENCY_LIMIT,
    (targetPath) => scrapeSinglePath(domain, targetPath, firecrawlKey)
  );

  const pages: Record<string, string> = {};
  const sourceUrls: string[] = [];

  for (const outcome of outcomes) {
    if (!outcome) continue;
    // Deduplicate pages that redirected to the exact same canonical URL
    if (!pages[outcome.url]) {
      pages[outcome.url] = outcome.text;
      sourceUrls.push(outcome.url);
    }
  }

  const durationMs = Date.now() - startedAt;

  return {
    domain,
    cacheHit: false,
    cachedAt: new Date().toISOString(),
    sourceUrls,
    pages,
    durationMs,
  };
}
