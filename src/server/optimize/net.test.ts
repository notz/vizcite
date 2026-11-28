import http from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

// Admin allowlist of internal hosts (Admin → Authentication) — only honoured for purpose "integration".
vi.mock("@/server/settings", () => ({
  getSetting: async () => ({ privateNetworkAllowlist: ["localhost", "127.0.0.1"] }),
}));

import { headersForHop, isBlockedIp, isLocalHostname, parsePublicUrl, safeFetch, UnsafeUrlError } from "./net";

type Seen = { path: string; method: string; headers: http.IncomingHttpHeaders; body: string };
let a: http.Server;
let b: http.Server;
let portA = 0;
let portB = 0;
const seenB: Seen[] = [];
const seenA: Seen[] = [];

function listen(server: http.Server) {
  return new Promise<number>((r) => server.listen(0, "127.0.0.1", () => r((server.address() as AddressInfo).port)));
}

beforeAll(async () => {
  b = http.createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      seenB.push({ path: req.url ?? "", method: req.method ?? "", headers: req.headers, body });
      res.writeHead(200, { "content-type": "text/plain" });
      res.end("B");
    });
  });
  portB = await listen(b);
  a = http.createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      seenA.push({ path: req.url ?? "", method: req.method ?? "", headers: req.headers, body });
      if (req.url === "/cross") {
        res.writeHead(302, { location: `http://127.0.0.1:${portB}/landing` });
        return res.end();
      }
      if (req.url === "/cross307") {
        res.writeHead(307, { location: `http://127.0.0.1:${portB}/landing` });
        return res.end();
      }
      if (req.url === "/same") {
        res.writeHead(302, { location: `/final` });
        return res.end();
      }
      res.writeHead(200, { "content-type": "text/plain" });
      res.end("A");
    });
  });
  portA = await listen(a);
});
afterAll(async () => {
  await new Promise<void>((r) => a.close(() => r()));
  await new Promise<void>((r) => b.close(() => r()));
});

const secretHeaders = { authorization: "Basic c2VjcmV0", cookie: "sid=1", "x-api-key": "k", "x-shopify-access-token": "shpat", accept: "application/json" };

describe("safeFetch redirect credential handling", () => {
  it("strips Authorization/Cookie/API-key headers when a redirect changes origin", async () => {
    seenB.length = 0;
    const res = await safeFetch(`http://localhost:${portA}/cross`, { headers: secretHeaders, purpose: "integration" });
    expect(res.status).toBe(200);
    const hit = seenB.at(-1)!;
    expect(hit.headers.authorization).toBeUndefined();
    expect(hit.headers.cookie).toBeUndefined();
    expect(hit.headers["x-api-key"]).toBeUndefined();
    expect(hit.headers["x-shopify-access-token"]).toBeUndefined();
    expect(hit.headers.accept).toBe("application/json");
    expect(hit.headers["user-agent"]).toMatch(/Vizcite/);
  });

  it("keeps credentials on same-origin redirects", async () => {
    seenA.length = 0;
    await safeFetch(`http://localhost:${portA}/same`, { headers: secretHeaders, purpose: "integration" });
    const final = seenA.find((s) => s.path === "/final")!;
    expect(final.headers.authorization).toBe("Basic c2VjcmV0");
  });

  it("refuses to re-send a request body to another origin (307/308)", async () => {
    seenB.length = 0;
    await expect(
      safeFetch(`http://localhost:${portA}/cross307`, { method: "POST", body: '{"token":"x"}', headers: secretHeaders, purpose: "integration" }),
    ).rejects.toBeInstanceOf(UnsafeUrlError);
    expect(seenB.length).toBe(0);
  });

  it("does not follow redirects when maxRedirects is 0", async () => {
    await expect(safeFetch(`http://localhost:${portA}/cross`, { purpose: "integration", maxRedirects: 0 })).rejects.toThrow(/redirects/);
  });
});

describe("private-network allowlist scope", () => {
  it("applies to integration calls only — content fetches stay public-only", async () => {
    await expect(safeFetch(`http://127.0.0.1:${portA}/`, { purpose: "content" })).rejects.toBeInstanceOf(UnsafeUrlError);
    await expect(safeFetch(`http://localhost:${portA}/`)).rejects.toBeInstanceOf(UnsafeUrlError);
    const ok = await safeFetch(`http://127.0.0.1:${portA}/`, { purpose: "integration" });
    expect(ok.text()).toBe("A");
  });
});

describe("parsePublicUrl", () => {
  it("allows only 80/443/8080/8443 for public URLs", () => {
    expect(parsePublicUrl("https://example.com/").port).toBe("");
    expect(parsePublicUrl("https://example.com:8443/x").port).toBe("8443");
    expect(parsePublicUrl("http://example.com:8080/x").port).toBe("8080");
    expect(() => parsePublicUrl("http://example.com:22/")).toThrow(UnsafeUrlError);
    expect(() => parsePublicUrl("http://example.com:6379/")).toThrow(UnsafeUrlError);
  });
  it("blocks private/loopback hosts and non-http schemes", () => {
    for (const u of ["http://127.0.0.1/", "http://10.0.0.5/", "http://169.254.169.254/latest", "http://[::1]/", "http://localhost/", "file:///etc/passwd", "http://user:pw@example.com/"])
      expect(() => parsePublicUrl(u)).toThrow(UnsafeUrlError);
  });
  it("headersForHop keeps only safe headers across origins", () => {
    expect(headersForHop({ Authorization: "x", Accept: "a", "User-Agent": "u", Cookie: "c" }, false)).toEqual({ Accept: "a", "User-Agent": "u" });
    expect(headersForHop({ Authorization: "x" }, true)).toEqual({ Authorization: "x" });
  });
});

describe("isBlockedIp (shared by every outbound fetch)", () => {
  it.each([
    // [address, blocked]
    ["127.0.0.1", true],
    ["0.0.0.0", true],
    ["169.254.169.254", true], // cloud metadata
    ["10.1.2.3", true],
    ["172.16.0.1", true],
    ["172.31.255.255", true],
    ["172.32.0.1", false],
    ["192.168.1.1", true],
    ["100.64.0.1", true], // CGNAT
    ["100.127.255.255", true],
    ["100.128.0.1", false],
    ["198.18.0.1", true],
    ["192.88.99.1", true],
    ["224.0.0.1", true],
    ["255.255.255.255", true],
    ["8.8.8.8", false],
    ["93.184.216.34", false],
    ["::", true],
    ["::1", true],
    ["[::1]", true],
    ["fe80::1", true],
    ["fe80::1%eth0", true],
    ["fec0::1", true],
    ["fd00::1", true],
    ["ff02::1", true],
    ["2001:db8::1", true],
    ["100::1", true],
    ["::ffff:127.0.0.1", true], // IPv4-mapped, dotted and hex form
    ["::ffff:7f00:1", true],
    ["::ffff:169.254.169.254", true],
    ["::ffff:8.8.8.8", false],
    ["::127.0.0.1", true], // IPv4-compatible
    ["::ffff:0:10.0.0.1", true], // IPv4-translated
    ["64:ff9b::a00:1", true], // NAT64: blocked entirely, even with a public embedded IPv4
    ["64:ff9b::808:808", true],
    ["64:ff9b:1::1", true],
    ["2002:c0a8:101::1", true], // 6to4 embedding 192.168.1.1
    ["2002:808:808::1", false], // 6to4 embedding 8.8.8.8
    ["2606:4700:4700::1111", false],
    ["2a00:1450:4001::1", false],
    ["not-an-ip", true], // fails closed
    ["12:34:zz::1", true],
  ])("%s -> blocked=%s", (ip, blocked) => {
    expect(isBlockedIp(ip)).toBe(blocked);
  });

  it("isLocalHostname covers localhost, .localhost, .local and .internal (also with a trailing dot)", () => {
    for (const h of ["localhost", "LOCALHOST.", "a.localhost", "printer.local", "db.internal"]) expect(isLocalHostname(h), h).toBe(true);
    for (const h of ["example.com", "localhost.example.com"]) expect(isLocalHostname(h), h).toBe(false);
  });

  it("parsePublicUrl applies the caller's port policy", () => {
    const only443 = { allows: (p: number) => p === 443, hint: "443 only" };
    expect(parsePublicUrl("https://example.com:443/", only443).hostname).toBe("example.com");
    expect(() => parsePublicUrl("http://example.com:8080/", only443)).toThrow(/443 only/);
    expect(() => parsePublicUrl("http://localhost./")).toThrow(UnsafeUrlError);
  });
});
