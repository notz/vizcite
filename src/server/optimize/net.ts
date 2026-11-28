import "server-only";
import dns from "node:dns";
import net from "node:net";
import { Agent, fetch as undiciFetch, type RequestInit as UndiciRequestInit } from "undici";

/**
 * SSRF-safe outbound HTTP for user-supplied URLs (page fetches, webhooks, CMS/PM endpoints on
 * custom domains). Blocks loopback/private/link-local/reserved targets — validated at connect
 * time (no DNS-rebinding window) and again for every redirect hop.
 */

export class UnsafeUrlError extends Error {}

function ipv4ToInt(ip: string): number {
  return ip.split(".").reduce((acc, part) => (acc << 8) + Number(part), 0) >>> 0;
}

const V4_BLOCKS: Array<[string, number]> = [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.0.2.0", 24],
  ["192.88.99.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["198.51.100.0", 24],
  ["203.0.113.0", 24],
  ["224.0.0.0", 4],
  ["240.0.0.0", 4],
];

/** Expands a (valid) IPv6 literal into 8 hextets; embedded dotted IPv4 and zone ids are handled. */
function expandIpv6(ip: string): number[] | null {
  let host = ip.split("%", 1)[0]!;
  const tail = host.slice(host.lastIndexOf(":") + 1);
  if (tail.includes(".")) {
    const v4 = tail.split(".").map(Number);
    host = `${host.slice(0, host.lastIndexOf(":") + 1)}${((v4[0]! << 8) | v4[1]!).toString(16)}:${((v4[2]! << 8) | v4[3]!).toString(16)}`;
  }
  const halves = host.split("::");
  if (halves.length > 2) return null;
  const head = halves[0] ? halves[0].split(":") : [];
  const rest = halves.length === 2 && halves[1] ? halves[1].split(":") : [];
  const missing = 8 - head.length - rest.length;
  if (halves.length === 1 ? missing !== 0 : missing < 1) return null;
  const groups = [...head, ...Array.from({ length: halves.length === 2 ? missing : 0 }, () => "0"), ...rest];
  const out = groups.map((g) => (/^[0-9a-f]{1,4}$/.test(g) ? parseInt(g, 16) : NaN));
  return out.some(Number.isNaN) ? null : out;
}

const hextetsToIpv4 = (h: number[], i: number) => `${h[i]! >> 8}.${h[i]! & 255}.${h[i + 1]! >> 8}.${h[i + 1]! & 255}`;

/**
 * True when the address must never be contacted from the server. The ONE blocklist every outbound
 * fetch in the app uses (optimize, knowledge, tracking, audit crawler, integrations, webhooks).
 * Anything that is not a parseable IP literal is blocked (fail closed).
 */
export function isBlockedIp(ip: string): boolean {
  const lower = ip.toLowerCase().replace(/^\[|\]$/g, "");
  if (net.isIPv4(lower)) {
    const n = ipv4ToInt(lower);
    return V4_BLOCKS.some(([base, bits]) => {
      const mask = (~0 << (32 - bits)) >>> 0;
      return (n & mask) === (ipv4ToInt(base) & mask);
    });
  }
  const h = net.isIPv6(lower) ? expandIpv6(lower) : null;
  if (!h) return true;
  const zeroUntil = (n: number) => h.slice(0, n).every((x) => x === 0);
  // IPv4-compatible (::a.b.c.d, incl. :: and ::1), IPv4-mapped (::ffff:a.b.c.d) and IPv4-translated (::ffff:0:a.b.c.d)
  if (zeroUntil(6) || (zeroUntil(5) && h[5] === 0xffff) || (zeroUntil(4) && h[4] === 0xffff && h[5] === 0)) return isBlockedIp(hextetsToIpv4(h, 6));
  const first = h[0]!;
  if (first === 0x64 && h[1] === 0xff9b) return true; // NAT64 64:ff9b::/32 (incl. local-use /48): blocked entirely
  if (first === 0x2002) return isBlockedIp(hextetsToIpv4(h, 1)); // 6to4 embeds the IPv4 in hextets 1-2
  if ((first & 0xfe00) === 0xfc00) return true; // fc00::/7 unique local
  if ((first & 0xffc0) === 0xfe80) return true; // fe80::/10 link local
  if ((first & 0xffc0) === 0xfec0) return true; // fec0::/10 site local (deprecated)
  if ((first & 0xff00) === 0xff00) return true; // multicast
  if (first === 0x2001 && h[1] === 0x0db8) return true; // documentation
  if (first === 0x100 && h[1] === 0) return true; // 100::/64 discard (+ rest of 100::/32)
  return false;
}

/** Names that resolve to the local machine or internal network (checked before any DNS lookup). */
export function isLocalHostname(host: string): boolean {
  const h = host.replace(/^\[|\]$/g, "").replace(/\.$/, "").toLowerCase();
  return !h || h === "localhost" || h.endsWith(".localhost") || h.endsWith(".local") || h.endsWith(".internal");
}

/** Which explicit ports a caller may reach (a URL without a port always uses the scheme default). */
export type PortPolicy = { allows: (port: number) => boolean; hint: string };

/** Default for page fetches, webhooks and integrations: web ports only, unless an admin allowlist entry applies. */
const WEB_PORTS: PortPolicy = { allows: (p) => [80, 443, 8080, 8443].includes(p), hint: "use 80, 443, 8080 or 8443" };

/** Validates scheme/host/port of a user-supplied URL (does not resolve DNS). */
export function parsePublicUrl(raw: string, ports: PortPolicy = WEB_PORTS): URL {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    throw new UnsafeUrlError("Invalid URL.");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") throw new UnsafeUrlError("Only http(s) URLs are allowed.");
  if (url.username || url.password) throw new UnsafeUrlError("URLs with credentials are not allowed.");
  const host = url.hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (isLocalHostname(host)) throw new UnsafeUrlError("Local addresses are not allowed.");
  if (net.isIP(host) && isBlockedIp(host)) throw new UnsafeUrlError("Private network addresses are not allowed.");
  if (url.port && !ports.allows(Number(url.port))) throw new UnsafeUrlError(`Port ${url.port} is not allowed (${ports.hint}).`);
  return url;
}

/** Headers that may be forwarded when a redirect leaves the original origin (everything else — auth, cookies, API keys — is dropped). */
const CROSS_ORIGIN_SAFE_HEADERS = new Set(["user-agent", "accept", "accept-language"]);

export function headersForHop(headers: Record<string, string>, sameOrigin: boolean): Record<string, string> {
  if (sameOrigin) return headers;
  return Object.fromEntries(Object.entries(headers).filter(([k]) => CROSS_ORIGIN_SAFE_HEADERS.has(k.toLowerCase())));
}

type LookupCb = (err: NodeJS.ErrnoException | null, address: string | dns.LookupAddress[], family?: number) => void;

/** DNS lookup for undici's connector: rejects when ANY answer is blocked, so the address validated is the one connected to. */
export function safeLookup(hostname: string, options: dns.LookupOptions, callback: LookupCb) {
  dns.lookup(hostname, { ...options, all: true }, (err, addresses) => {
    if (err) return callback(err, "", 0);
    const list = addresses as dns.LookupAddress[];
    const bad = list.find((a) => isBlockedIp(a.address));
    if (!list.length || bad) {
      const e = new UnsafeUrlError(`Blocked request to a private address (${hostname}).`) as unknown as NodeJS.ErrnoException;
      e.code = "EBLOCKED";
      return callback(e, "", 0);
    }
    if (options.all) return callback(null, list);
    return callback(null, list[0]!.address, list[0]!.family);
  });
}

/** An undici Agent whose every connection goes through `safeLookup` (SSRF-safe, no DNS-rebinding window). */
export function createSafeAgent(opts: { connectTimeout?: number; headersTimeout?: number; bodyTimeout?: number; connections?: number; keepAliveTimeout?: number } = {}): Agent {
  const { connectTimeout = 10_000, ...rest } = opts;
  return new Agent({ ...rest, connect: { lookup: safeLookup as unknown as typeof dns.lookup, timeout: connectTimeout } });
}

let agent: Agent | null = null;
export function getSafeAgent() {
  agent ??= createSafeAgent({ headersTimeout: 30_000, bodyTimeout: 60_000 });
  return agent;
}

export type SafeResponse = {
  ok: boolean;
  status: number;
  url: string;
  headers: Headers;
  body: Buffer;
  text: () => string;
  json: <T = unknown>() => T;
};

export type SafeFetchInit = {
  method?: string;
  headers?: Record<string, string>;
  body?: string | Uint8Array | null;
  timeoutMs?: number;
  maxBytes?: number;
  maxRedirects?: number;
  /**
   * "content" (default): fetches whose response is shown to users (page optimization, reference
   * documents, crawl checks) — always public-internet only.
   * "integration": calls to a connected integration's API — hosts in the admin allowlist
   * (Admin → Authentication → internal hosts) may resolve to private addresses / any port.
   */
  purpose?: "content" | "integration";
};

export const DEFAULT_UA = "Mozilla/5.0 (compatible; Vizcite/1.0; +https://github.com/notz/vizcite)";

let lanAgent: Agent | null = null;

/** Hosts an admin explicitly allowed to resolve to private addresses (Admin → Authentication). */
export async function privateAllowlist(): Promise<string[]> {
  try {
    const { getSetting } = await import("@/server/settings");
    return (await getSetting("security")).privateNetworkAllowlist.map((h) => h.toLowerCase());
  } catch {
    return [];
  }
}

/** Fetch a user-supplied URL with SSRF protection, size and time limits. */
export async function safeFetch(rawUrl: string, init: SafeFetchInit = {}): Promise<SafeResponse> {
  const maxBytes = init.maxBytes ?? 5 * 1024 * 1024;
  const maxRedirects = init.maxRedirects ?? 5;
  const allow = init.purpose === "integration" ? await privateAllowlist() : [];
  const isAllowed = (u: URL) => allow.includes(u.hostname.toLowerCase());
  const parse = (u: string): URL => {
    let url: URL;
    try {
      url = new URL(u);
    } catch {
      throw new UnsafeUrlError("Invalid URL.");
    }
    if (!isAllowed(url)) return parsePublicUrl(u);
    if (url.protocol !== "https:" && url.protocol !== "http:") throw new UnsafeUrlError("Only http(s) URLs are allowed.");
    if (url.username || url.password) throw new UnsafeUrlError("URLs with credentials are not allowed.");
    return url;
  };
  let url = parse(rawUrl);
  const origin = url.origin;
  let method = init.method ?? "GET";
  let body = init.body ?? undefined;
  let reqHeaders: Record<string, string> = { "user-agent": DEFAULT_UA, ...(init.headers ?? {}) };
  for (let hop = 0; hop <= maxRedirects; hop++) {
    const res = await undiciFetch(url.toString(), {
      method,
      headers: reqHeaders,
      body: body as UndiciRequestInit["body"],
      redirect: "manual",
      dispatcher: isAllowed(url) ? (lanAgent ??= new Agent({ headersTimeout: 30_000, bodyTimeout: 60_000 })) : getSafeAgent(),
      signal: AbortSignal.timeout(init.timeoutMs ?? 20_000),
    }).catch((err: unknown) => {
      const cause = (err as { cause?: unknown })?.cause;
      if (cause instanceof UnsafeUrlError) throw cause;
      throw err;
    });
    if (res.status >= 300 && res.status < 400 && res.headers.get("location")) {
      if (hop >= maxRedirects) {
        await res.body?.cancel().catch(() => {});
        throw new Error(maxRedirects === 0 ? `The URL redirects (HTTP ${res.status}) — use the final URL.` : "Too many redirects.");
      }
      const next = parse(new URL(res.headers.get("location")!, url).toString());
      await res.body?.cancel().catch(() => {});
      const sameOrigin = next.origin === origin;
      if (res.status === 303 || ((res.status === 301 || res.status === 302) && method === "POST")) {
        method = "GET";
        body = undefined;
      } else if (body != null && !sameOrigin) {
        // 307/308 would re-send the body — never forward a request body to another origin.
        throw new UnsafeUrlError(`Refusing to re-send the request body to another origin (${next.host}).`);
      }
      // Credentials (Authorization, Cookie, API-key headers) never follow a redirect to another origin.
      reqHeaders = headersForHop(reqHeaders, sameOrigin);
      if (!body) reqHeaders = Object.fromEntries(Object.entries(reqHeaders).filter(([k]) => k.toLowerCase() !== "content-type"));
      url = next;
      continue;
    }
    const chunks: Buffer[] = [];
    let size = 0;
    if (res.body) {
      for await (const chunk of res.body as unknown as AsyncIterable<Uint8Array>) {
        size += chunk.byteLength;
        if (size > maxBytes) {
          await res.body.cancel().catch(() => {});
          throw new Error(`Response larger than ${Math.round(maxBytes / 1024 / 1024)} MB.`);
        }
        chunks.push(Buffer.from(chunk));
      }
    }
    const buf = Buffer.concat(chunks);
    const headers = new Headers();
    res.headers.forEach((v, k) => headers.set(k, v));
    return {
      ok: res.status >= 200 && res.status < 300,
      status: res.status,
      url: url.toString(),
      headers,
      body: buf,
      text: () => buf.toString("utf8"),
      json: <T,>() => JSON.parse(buf.toString("utf8")) as T,
    };
  }
  throw new Error("Too many redirects.");
}

/** JSON request helper for connected integrations' APIs (errors include the provider's message). */
export async function fetchJson<T = unknown>(
  url: string,
  init: SafeFetchInit & { json?: unknown } = {},
): Promise<T> {
  const headers: Record<string, string> = { accept: "application/json", ...(init.headers ?? {}) };
  let body = init.body;
  if (init.json !== undefined) {
    headers["content-type"] = "application/json";
    body = JSON.stringify(init.json);
  }
  const res = await safeFetch(url, { purpose: "integration", ...init, headers, body });
  const text = res.text();
  if (!res.ok) {
    let message = text.slice(0, 400);
    try {
      const parsed = JSON.parse(text) as Record<string, unknown>;
      const m =
        (parsed.message as string) ??
        (typeof parsed.err === "string" ? parsed.err : null) ??
        (parsed.error as { message?: string })?.message ??
        (typeof parsed.error === "string" ? parsed.error : null) ??
        (parsed.errors as Array<{ message?: string }>)?.[0]?.message ??
        (parsed.errorMessages as string[])?.[0];
      if (m) message = m;
    } catch {
      // keep raw text
    }
    throw new HttpError(res.status, `HTTP ${res.status}: ${message || "request failed"}`);
  }
  return (text ? JSON.parse(text) : null) as T;
}

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
