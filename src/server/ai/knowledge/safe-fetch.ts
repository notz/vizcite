import "server-only";
import net from "node:net";
import zlib from "node:zlib";
import { fetch as undiciFetch, type Dispatcher } from "undici";
import { createSafeAgent, isBlockedIp, parsePublicUrl, UnsafeUrlError } from "@/server/optimize/net";

export { isBlockedIp, UnsafeUrlError };

/**
 * SSRF-safe HTTP(S) fetch for user-supplied URLs (sitemaps, robots.txt, product feeds).
 *
 * The shared guard in `optimize/net` does the work (IP blocklist, connect-time DNS check on every
 * redirect hop, no credentials in URLs). This wrapper sets the policy:
 * - default ports (80/443) or explicit ports ≥ 1024 except well-known internal services
 * - fully qualified domain names only
 * - manual redirect handling (max 5 hops, each hop re-validated)
 * - hard timeout and response size cap (streamed), optional gzip decompression with a cap
 */

export class FetchLimitError extends Error {}

const BLOCKED_PORTS = new Set([22, 23, 25, 110, 143, 465, 587, 993, 995, 3306, 5432, 6379, 11211, 27017, 9200, 2375, 2376]);

/** Validates the URL shape (scheme, credentials, port, host). Throws UnsafeUrlError. */
export function assertSafeUrl(input: string | URL): URL {
  const url = parsePublicUrl(String(input), {
    allows: (port) => !BLOCKED_PORTS.has(port) && (port >= 1024 || port === 80 || port === 443),
    hint: "not a well-known service port",
  });
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (!net.isIP(host) && !host.includes(".")) throw new UnsafeUrlError("Please use a fully qualified domain name.");
  return url;
}

let agent: Dispatcher | null = null;
function safeAgent(): Dispatcher {
  agent ??= createSafeAgent({ headersTimeout: 20_000, bodyTimeout: 30_000 });
  return agent;
}

export type SafeFetchOptions = {
  timeoutMs?: number;
  maxBytes?: number;
  maxRedirects?: number;
  accept?: string;
  method?: "GET" | "HEAD";
  /** Decompress gzip payloads (e.g. sitemap.xml.gz) up to maxBytes. */
  gunzip?: boolean;
  userAgent?: string;
};

export type SafeFetchResult = {
  url: string;
  status: number;
  ok: boolean;
  contentType: string;
  body: Buffer;
  truncated: boolean;
};

export const DEFAULT_UA = "Mozilla/5.0 (compatible; Vizcite-Knowledge/1.0; +https://github.com/notz/vizcite)";

/** Fetches a user-supplied URL with SSRF protection and limits. Never throws for HTTP status codes. */
export async function safeFetch(input: string, opts: SafeFetchOptions = {}): Promise<SafeFetchResult> {
  const timeoutMs = opts.timeoutMs ?? 20_000;
  const maxBytes = opts.maxBytes ?? 10 * 1024 * 1024;
  const maxRedirects = opts.maxRedirects ?? 5;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    let url = assertSafeUrl(input);
    for (let hop = 0; hop <= maxRedirects; hop++) {
      const res = await undiciFetch(url, {
        method: opts.method ?? "GET",
        redirect: "manual",
        dispatcher: safeAgent(),
        signal: controller.signal,
        headers: {
          "User-Agent": opts.userAgent ?? DEFAULT_UA,
          Accept: opts.accept ?? "*/*",
          "Accept-Encoding": "gzip, deflate, br",
        },
      });
      if (res.status >= 300 && res.status < 400 && res.headers.get("location")) {
        await res.body?.cancel().catch(() => {});
        if (hop === maxRedirects) throw new FetchLimitError("Too many redirects.");
        url = assertSafeUrl(new URL(res.headers.get("location")!, url));
        continue;
      }
      const contentType = res.headers.get("content-type") ?? "";
      const declared = Number(res.headers.get("content-length") ?? 0);
      if (declared && declared > maxBytes * 4) {
        await res.body?.cancel().catch(() => {});
        throw new FetchLimitError(`Response too large (${Math.round(declared / 1024 / 1024)} MB).`);
      }
      const chunks: Buffer[] = [];
      let size = 0;
      let truncated = false;
      if (res.body && opts.method !== "HEAD") {
        const reader = res.body.getReader();
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          size += value.byteLength;
          if (size > maxBytes) {
            truncated = true;
            chunks.push(Buffer.from(value.subarray(0, value.byteLength - (size - maxBytes))));
            await reader.cancel().catch(() => {});
            break;
          }
          chunks.push(Buffer.from(value));
        }
      }
      let body = Buffer.concat(chunks);
      const isGzip = body.length > 2 && body[0] === 0x1f && body[1] === 0x8b;
      if (isGzip && opts.gunzip !== false && !truncated) {
        try {
          body = zlib.gunzipSync(body, { maxOutputLength: maxBytes });
        } catch (err) {
          if (err instanceof RangeError || (err as NodeJS.ErrnoException).code === "ERR_BUFFER_TOO_LARGE") {
            throw new FetchLimitError("Decompressed response exceeds the size limit.");
          }
          throw new Error("Could not decompress gzip response.");
        }
      }
      return { url: url.toString(), status: res.status, ok: res.ok, contentType, body, truncated };
    }
    throw new FetchLimitError("Too many redirects.");
  } catch (err) {
    if (controller.signal.aborted) throw new FetchLimitError(`Timed out after ${Math.round(timeoutMs / 1000)}s.`);
    if (err instanceof UnsafeUrlError || err instanceof FetchLimitError) throw err;
    const cause = (err as { cause?: unknown }).cause;
    if (cause instanceof UnsafeUrlError) throw cause;
    throw new Error(`Fetch failed: ${err instanceof Error ? (cause instanceof Error ? cause.message : err.message) : String(err)}`);
  } finally {
    clearTimeout(timer);
  }
}
