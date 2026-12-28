import { describe, expect, it, vi } from "vitest";
import { clientIpFromHeaders, isSameOrigin } from "./request";

vi.mock("@/server/env", () => ({ env: { appUrl: "https://seo.example.com" } }));

const h = (init: Record<string, string>) => new Headers(init);

describe("clientIpFromHeaders", () => {
  it("prefers the proxy-set X-Real-Ip over the X-Forwarded-For chain", () => {
    expect(clientIpFromHeaders(h({ "x-real-ip": "198.51.100.7", "x-forwarded-for": "203.0.113.1, 192.0.2.9" }))).toBe("198.51.100.7");
  });
  it("falls back to the right-most X-Forwarded-For hop, which the proxy appends", () => {
    expect(clientIpFromHeaders(h({ "x-forwarded-for": "203.0.113.1, 192.0.2.9" }))).toBe("192.0.2.9");
  });
  it("ignores CF-Connecting-IP unless the instance is behind Cloudflare", () => {
    const headers = h({ "cf-connecting-ip": "203.0.113.5", "x-real-ip": "198.51.100.7" });
    expect(clientIpFromHeaders(headers)).toBe("198.51.100.7");
    expect(clientIpFromHeaders(headers, { trustCloudflare: true })).toBe("203.0.113.5");
  });
  it("returns null without any proxy header", () => {
    expect(clientIpFromHeaders(h({}))).toBeNull();
  });
});

const post = (headers: Record<string, string>) => new Request("http://app:3000/api/x", { method: "POST", headers });

describe("isSameOrigin", () => {
  it("accepts the app's own origin", () => {
    expect(isSameOrigin(post({ origin: "https://seo.example.com" }))).toBe(true);
    expect(isSameOrigin(post({ origin: "https://alias.example.com", host: "alias.example.com" }))).toBe(true);
  });

  it("rejects the same host over another protocol", () => {
    expect(isSameOrigin(post({ origin: "http://seo.example.com" }))).toBe(false);
    expect(isSameOrigin(post({ origin: "http://alias.example.com", "x-forwarded-host": "alias.example.com" }))).toBe(false);
  });

  it("rejects other hosts", () => {
    expect(isSameOrigin(post({ origin: "https://evil.example", host: "seo.example.com" }))).toBe(false);
  });
});
