import "server-only";
import { Agent, fetch as undiciFetch } from "undici";
import { createSafeAgent, parsePublicUrl, UnsafeUrlError } from "@/server/optimize/net";

export { UnsafeUrlError };

/**
 * SSRF-safe HTTP GET for user-supplied URLs (e.g. a project's homepage). The shared guard in
 * `optimize/net` does the work (blocklist, connect-time DNS check, no credentials in the URL); this
 * wrapper only sets the policy: default ports (80/443) only, small size and time caps, redirects
 * re-validated (max 5).
 */

let agent: Agent | null = null;
function getAgent(): Agent {
  agent ??= createSafeAgent({ connectTimeout: 8_000, headersTimeout: 10_000, bodyTimeout: 10_000 });
  return agent;
}

const assertSafeUrl = (raw: string) => parsePublicUrl(raw, { allows: (p) => p === 80 || p === 443, hint: "only default ports are allowed" });

export async function safeFetchText(
  rawUrl: string,
  opts: { maxBytes?: number; timeoutMs?: number; accept?: string } = {},
): Promise<{ url: string; status: number; contentType: string; body: string }> {
  const maxBytes = opts.maxBytes ?? 1_500_000;
  const deadline = AbortSignal.timeout(opts.timeoutMs ?? 15_000);
  let url = assertSafeUrl(rawUrl);
  for (let hop = 0; hop < 6; hop++) {
    const res = await undiciFetch(url, {
      dispatcher: getAgent(),
      redirect: "manual",
      signal: deadline,
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; Vizcite/1.0; +https://github.com/notz/vizcite)",
        Accept: opts.accept ?? "text/html,application/xhtml+xml;q=0.9,*/*;q=0.5",
        "Accept-Language": "en;q=0.8,*;q=0.5",
      },
    });
    if (res.status >= 300 && res.status < 400 && res.headers.get("location")) {
      await res.body?.cancel().catch(() => {});
      url = assertSafeUrl(new URL(res.headers.get("location")!, url).toString());
      continue;
    }
    const reader = res.body?.getReader();
    const chunks: Uint8Array[] = [];
    let size = 0;
    if (reader) {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > maxBytes) {
          await reader.cancel().catch(() => {});
          break;
        }
        chunks.push(value);
      }
    }
    const body = Buffer.concat(chunks).toString("utf8");
    return { url: url.toString(), status: res.status, contentType: res.headers.get("content-type") ?? "", body };
  }
  throw new UnsafeUrlError("Too many redirects.");
}
