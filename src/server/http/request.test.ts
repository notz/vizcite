import { describe, expect, it } from "vitest";
import { clientIpFromHeaders } from "./request";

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
