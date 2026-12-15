import dns from 'node:dns';
import net from 'node:net';

export type SSRFErrorCode =
  | 'INVALID_DOMAIN_INPUT'
  | 'DISALLOWED_SCHEME'
  | 'DIRECT_IP_NOT_ALLOWED'
  | 'RESERVED_HOSTNAME'
  | 'INVALID_HOSTNAME_SYNTAX'
  | 'DNS_RESOLUTION_FAILED'
  | 'BLOCKED_IP_RANGE';

export class SSRFError extends Error {
  public readonly code: SSRFErrorCode;
  public readonly domain?: string;
  public readonly blockedIp?: string;
  public readonly statusCode: number;

  constructor(
    message: string,
    code: SSRFErrorCode,
    options?: { domain?: string; blockedIp?: string; statusCode?: number }
  ) {
    super(message);
    this.name = 'SSRFError';
    this.code = code;
    this.domain = options?.domain;
    this.blockedIp = options?.blockedIp;
    this.statusCode = options?.statusCode ?? 400;
  }
}

export interface ValidatedDomainResult {
  valid: true;
  domain: string;
  resolvedIps: string[];
}

const HOSTNAME_REGEX =
  /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;

const RESERVED_EXACT_HOSTS = new Set([
  'localhost',
  'localhost.localdomain',
  'ip6-localhost',
  'ip6-loopback',
  'metadata',
  'metadata.google.internal',
  'metadata.goog',
  'instance-data',
]);

const RESERVED_SUFFIXES = [
  '.localhost',
  '.local',
  '.internal',
  '.localdomain',
  '.home.arpa',
  '.lan',
  '.corp',
  '.intranet',
];

const DNS_TIMEOUT_MS = 4500;

function ipv4ToUint32(ip: string): number | null {
  const parts = ip.split('.');
  if (parts.length !== 4) return null;
  let result = 0;
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null;
    const num = Number(part);
    if (num < 0 || num > 255) return null;
    result = ((result << 8) | num) >>> 0;
  }
  return result;
}

function isInIpv4Cidr(ipUint: number, baseIp: string, prefixLen: number): boolean {
  const baseUint = ipv4ToUint32(baseIp);
  if (baseUint === null) return false;
  const mask = prefixLen === 0 ? 0 : (0xffffffff << (32 - prefixLen)) >>> 0;
  return (ipUint & mask) === (baseUint & mask);
}

export function classifyBlockedIpv4(ip: string): string | null {
  const ipUint = ipv4ToUint32(ip);
  if (ipUint === null) return 'malformed IPv4 address';

  if (isInIpv4Cidr(ipUint, '0.0.0.0', 8)) return 'unspecified network range (0.0.0.0/8)';
  if (isInIpv4Cidr(ipUint, '127.0.0.0', 8)) return 'loopback address range (127.0.0.0/8)';
  if (isInIpv4Cidr(ipUint, '10.0.0.0', 8)) return 'RFC1918 private network (10.0.0.0/8)';
  if (isInIpv4Cidr(ipUint, '172.16.0.0', 12)) return 'RFC1918 private network (172.16.0.0/12)';
  if (isInIpv4Cidr(ipUint, '192.168.0.0', 16)) return 'RFC1918 private network (192.168.0.0/16)';
  if (isInIpv4Cidr(ipUint, '169.254.0.0', 16)) {
    return 'link-local / cloud metadata range (169.254.0.0/16)';
  }
  if (isInIpv4Cidr(ipUint, '100.64.0.0', 10)) return 'carrier-grade NAT range (100.64.0.0/10)';
  if (isInIpv4Cidr(ipUint, '192.0.0.0', 24)) return 'IETF protocol assignment range (192.0.0.0/24)';
  if (
    isInIpv4Cidr(ipUint, '192.0.2.0', 24) ||
    isInIpv4Cidr(ipUint, '198.51.100.0', 24) ||
    isInIpv4Cidr(ipUint, '203.0.113.0', 24)
  ) {
    return 'documentation / non-routable IPv4 range';
  }
  if (isInIpv4Cidr(ipUint, '198.18.0.0', 15)) return 'network benchmark range (198.18.0.0/15)';
  if (isInIpv4Cidr(ipUint, '224.0.0.0', 4)) return 'multicast address range (224.0.0.0/4)';
  if (isInIpv4Cidr(ipUint, '240.0.0.0', 4)) return 'reserved / broadcast range (240.0.0.0/4)';

  return null;
}

function expandIpv6ToGroups(rawIp: string): number[] | null {
  const withoutZone = rawIp.split('%')[0].toLowerCase();
  if (!withoutZone) return null;

  // Handle trailing dotted IPv4 segment (e.g., ::ffff:127.0.0.1)
  let normalized = withoutZone;
  const lastColon = normalized.lastIndexOf(':');
  if (lastColon !== -1 && normalized.slice(lastColon + 1).includes('.')) {
    const ipv4Part = normalized.slice(lastColon + 1);
    const v4Uint = ipv4ToUint32(ipv4Part);
    if (v4Uint === null) return null;
    const hi = ((v4Uint >>> 16) & 0xffff).toString(16);
    const lo = (v4Uint & 0xffff).toString(16);
    normalized = `${normalized.slice(0, lastColon)}:${hi}:${lo}`;
  }

  const halves = normalized.split('::');
  if (halves.length > 2) return null;

  const left = halves[0] ? halves[0].split(':') : [];
  const right = halves.length === 2 && halves[1] ? halves[1].split(':') : [];

  if (halves.length === 1 && left.length !== 8) return null;
  const missing = 8 - (left.length + right.length);
  if (missing < 0) return null;

  const fullStrings = [...left, ...Array<string>(missing).fill('0'), ...right];
  if (fullStrings.length !== 8) return null;

  const groups: number[] = [];
  for (const part of fullStrings) {
    if (!/^[0-9a-f]{1,4}$/.test(part)) return null;
    groups.push(parseInt(part, 16));
  }
  return groups;
}

export function classifyBlockedIpv6(ip: string): string | null {
  const groups = expandIpv6ToGroups(ip);
  if (!groups) return 'malformed IPv6 address';

  const isAllZero = groups.every((g) => g === 0);
  if (isAllZero) return 'unspecified IPv6 address (::)';

  const isLoopback = groups.slice(0, 7).every((g) => g === 0) && groups[7] === 1;
  if (isLoopback) return 'IPv6 loopback address (::1)';

  // IPv4-mapped IPv6 (::ffff:0:0/96)
  const isIpv4Mapped =
    groups.slice(0, 5).every((g) => g === 0) && groups[5] === 0xffff;
  if (isIpv4Mapped) {
    const mappedV4 = `${(groups[6] >>> 8) & 0xff}.${groups[6] & 0xff}.${
      (groups[7] >>> 8) & 0xff
    }.${groups[7] & 0xff}`;
    const v4Reason = classifyBlockedIpv4(mappedV4);
    if (v4Reason) {
      return `IPv4-mapped ${v4Reason}`;
    }
  }

  // NAT64 well-known prefix (64:ff9b::/96)
  const isNat64 =
    groups[0] === 0x0064 &&
    groups[1] === 0xff9b &&
    groups.slice(2, 6).every((g) => g === 0);
  if (isNat64) {
    const embeddedV4 = `${(groups[6] >>> 8) & 0xff}.${groups[6] & 0xff}.${
      (groups[7] >>> 8) & 0xff
    }.${groups[7] & 0xff}`;
    const v4Reason = classifyBlockedIpv4(embeddedV4);
    if (v4Reason) {
      return `NAT64-mapped ${v4Reason}`;
    }
  }

  // Unique Local Addresses fc00::/7
  if ((groups[0] & 0xfe00) === 0xfc00) {
    return 'IPv6 unique local private range (fc00::/7)';
  }

  // Link-Local fe80::/10
  if ((groups[0] & 0xffc0) === 0xfe80) {
    return 'IPv6 link-local range (fe80::/10)';
  }

  // Multicast ff00::/8
  if ((groups[0] & 0xff00) === 0xff00) {
    return 'IPv6 multicast range (ff00::/8)';
  }

  // Documentation 2001:db8::/32
  if (groups[0] === 0x2001 && groups[1] === 0x0db8) {
    return 'IPv6 documentation range (2001:db8::/32)';
  }

  return null;
}

export function classifyBlockedIp(ip: string): string | null {
  const family = net.isIP(ip);
  if (family === 4) {
    return classifyBlockedIpv4(ip);
  }
  if (family === 6) {
    return classifyBlockedIpv6(ip);
  }
  return 'unrecognized IP address format';
}

function isNumericOrObfuscatedIpHost(host: string): boolean {
  // Matches decimal integer IPs (e.g. 2130706433), hex IPs (0x7f000001),
  // or dotted octal/hex/numeric forms (0177.0.0.1, 127.1).
  if (/^\d+$/.test(host) || /^0x[0-9a-f]+$/i.test(host)) {
    return true;
  }
  const segments = host.split('.');
  if (segments.length >= 2 && segments.length <= 4) {
    const allNumericLike = segments.every(
      (seg) => /^\d+$/.test(seg) || /^0x[0-9a-f]+$/i.test(seg)
    );
    if (allNumericLike) return true;
  }
  return false;
}

function extractSanitizedHost(rawDomain: string): string {
  if (typeof rawDomain !== 'string') {
    throw new SSRFError('Domain must be provided as a string.', 'INVALID_DOMAIN_INPUT');
  }

  const trimmed = rawDomain.trim();
  if (!trimmed || trimmed.length > 512) {
    throw new SSRFError('Enter a valid public company domain.', 'INVALID_DOMAIN_INPUT');
  }

  if (/[\s\u0000-\u001f\u007f]/.test(trimmed)) {
    throw new SSRFError(
      'Domain contains whitespace or control characters and was rejected.',
      'INVALID_DOMAIN_INPUT'
    );
  }

  // Reject explicit non-http(s) schemes (e.g. file://, ftp://, gopher://, javascript:)
  const schemeMatch = trimmed.match(/^([a-zA-Z][a-zA-Z0-9+.-]*):\/\//);
  if (schemeMatch) {
    const scheme = schemeMatch[1].toLowerCase();
    if (scheme !== 'http' && scheme !== 'https') {
      throw new SSRFError(
        `Unsupported protocol "${scheme}://". Only public HTTP/HTTPS domains are allowed.`,
        'DISALLOWED_SCHEME'
      );
    }
  } else if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed) && !trimmed.startsWith('[')) {
    // Could be host:port OR a scheme like javascript:alert(1)
    const beforeColon = trimmed.split(':')[0].toLowerCase();
    const afterColon = trimmed.slice(beforeColon.length + 1);
    if (!/^\d{1,5}(?:\/.*)?$/.test(afterColon)) {
      throw new SSRFError(
        `Unsupported scheme or malformed domain "${trimmed}".`,
        'DISALLOWED_SCHEME'
      );
    }
  }

  const urlCandidate = schemeMatch ? trimmed : `https://${trimmed}`;

  let parsed: URL;
  try {
    parsed = new URL(urlCandidate);
  } catch {
    throw new SSRFError(
      `Malformed domain "${trimmed}". Provide a valid public hostname such as linear.app.`,
      'INVALID_HOSTNAME_SYNTAX'
    );
  }

  if (parsed.username || parsed.password) {
    throw new SSRFError(
      'Embedded credentials in domain URLs are not permitted.',
      'INVALID_HOSTNAME_SYNTAX'
    );
  }

  // Remove brackets around IPv6 literals and trailing FQDN dot
  let hostname = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '').replace(/\.+$/, '');

  if (!hostname) {
    throw new SSRFError('Domain hostname cannot be empty.', 'INVALID_HOSTNAME_SYNTAX');
  }

  // Check raw IP literals immediately with clear security rationale
  const ipFamily = net.isIP(hostname);
  if (ipFamily !== 0) {
    const blockedReason = classifyBlockedIp(hostname);
    if (blockedReason) {
      throw new SSRFError(
        `Blocked target "${hostname}": resolves to ${blockedReason}.`,
        'BLOCKED_IP_RANGE',
        { domain: hostname, blockedIp: hostname }
      );
    }
    throw new SSRFError(
      `Direct IP addresses ("${hostname}") are not allowed. Enter a public company domain name.`,
      'DIRECT_IP_NOT_ALLOWED',
      { domain: hostname, blockedIp: hostname }
    );
  }

  if (isNumericOrObfuscatedIpHost(hostname)) {
    throw new SSRFError(
      `Obfuscated or numeric IP target "${hostname}" is not allowed.`,
      'DIRECT_IP_NOT_ALLOWED',
      { domain: hostname }
    );
  }

  if (
    RESERVED_EXACT_HOSTS.has(hostname) ||
    RESERVED_SUFFIXES.some((suffix) => hostname.endsWith(suffix))
  ) {
    throw new SSRFError(
      `Blocked internal or reserved hostname "${hostname}". Only public internet domains are permitted.`,
      'RESERVED_HOSTNAME',
      { domain: hostname }
    );
  }

  if (!HOSTNAME_REGEX.test(hostname)) {
    throw new SSRFError(
      `Invalid public hostname "${hostname}". Enter a valid domain such as linear.app.`,
      'INVALID_HOSTNAME_SYNTAX',
      { domain: hostname }
    );
  }

  return hostname;
}

async function lookupWithTimeout(hostname: string): Promise<dns.LookupAddress[]> {
  let timeoutHandle: NodeJS.Timeout | undefined;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timeoutHandle = setTimeout(() => {
      reject(
        new SSRFError(
          `DNS lookup timed out for "${hostname}". Verify the domain is reachable.`,
          'DNS_RESOLUTION_FAILED',
          { domain: hostname }
        )
      );
    }, DNS_TIMEOUT_MS);
  });

  try {
    const results = await Promise.race([
      dns.promises.lookup(hostname, { all: true, verbatim: true }),
      timeoutPromise,
    ]);
    return results;
  } catch (error) {
    if (error instanceof SSRFError) {
      throw error;
    }
    throw new SSRFError(
      `DNS lookup failed for "${hostname}". The domain does not resolve to a public host.`,
      'DNS_RESOLUTION_FAILED',
      { domain: hostname }
    );
  } finally {
    if (timeoutHandle) {
      clearTimeout(timeoutHandle);
    }
  }
}

export async function sanitizeAndValidateDomain(rawDomain: string): Promise<ValidatedDomainResult> {
  const domain = extractSanitizedHost(rawDomain);
  const records = await lookupWithTimeout(domain);

  if (!records || records.length === 0) {
    throw new SSRFError(
      `No DNS records found for "${domain}".`,
      'DNS_RESOLUTION_FAILED',
      { domain }
    );
  }

  const resolvedIps: string[] = [];

  for (const record of records) {
    const ip = record.address;
    const blockedReason = classifyBlockedIp(ip);
    if (blockedReason) {
      throw new SSRFError(
        `Blocked domain "${domain}": resolved IP ${ip} belongs to ${blockedReason}.`,
        'BLOCKED_IP_RANGE',
        { domain, blockedIp: ip }
      );
    }
    if (!resolvedIps.includes(ip)) {
      resolvedIps.push(ip);
    }
  }

  return {
    valid: true,
    domain,
    resolvedIps,
  };
}
