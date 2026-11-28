/**
 * SSRF policy (port of open-seo `url-policy.ts`, hardened for a self-hosted Node server).
 * Pure / synchronous parts only — DNS-level enforcement lives in `safe-fetch.ts`, which validates
 * every resolved address of every connection (so every redirect hop is covered, and DNS rebinding
 * between check and connect is impossible).
 */

import { isBlockedIp } from "@/server/optimize/net";

const BLOCKED_HOSTS = new Set([
  "localhost",
  "metadata.google.internal",
  "metadata",
  "metadata.azure.com",
  "169.254.169.254",
  "169.254.170.2",
  "100.100.100.200",
  "fd00:ec2::254",
  "instance-data",
  "instance-data.ec2.internal",
]);

const BLOCKED_HOST_SUFFIXES = [".localhost", ".local", ".localdomain", ".internal", ".home.arpa", ".lan", ".intranet", ".corp"];

export class CrawlTargetBlockedError extends Error {
  code = "CRAWL_TARGET_BLOCKED" as const;
  constructor(message = "This URL points to a private or internal address and cannot be crawled.") {
    super(message);
  }
}

export class InvalidUrlError extends Error {
  code = "VALIDATION_ERROR" as const;
  constructor(message = "Please enter a valid http(s) URL.") {
    super(message);
  }
}

export function normalizeHost(hostname: string): string {
  let host = hostname.toLowerCase().trim();
  if (host.startsWith("[") && host.endsWith("]")) host = host.slice(1, -1);
  if (host.includes("%")) host = host.split("%", 1)[0]!;
  if (host.endsWith(".")) host = host.slice(0, -1);
  return host;
}

/** Parses dotted IPv4 (strict 4-part decimal). */
function parseIpv4(host: string): number[] | null {
  const parts = host.split(".");
  if (parts.length !== 4) return null;
  const nums = parts.map((x) => (/^\d{1,3}$/.test(x) ? Number(x) : NaN));
  if (nums.some((x) => !Number.isInteger(x) || x < 0 || x > 255)) return null;
  return nums;
}

export function isIpLiteral(host: string): boolean {
  const normalized = normalizeHost(host);
  return parseIpv4(normalized) !== null || normalized.includes(":");
}

/** The address lists live in the shared `isBlockedIp` (optimize/net); these only pick the IP family. */
export const isPrivateIpv4 = (host: string): boolean => parseIpv4(normalizeHost(host)) !== null && isBlockedIp(normalizeHost(host));
export const isPrivateIpv6 = (host: string): boolean => normalizeHost(host).includes(":") && isBlockedIp(normalizeHost(host));

/** True for IP literals (not hostnames) we must never connect to; unparseable IPv6 fails closed. */
export const isPrivateAddress = (address: string): boolean => isIpLiteral(address) && isBlockedIp(normalizeHost(address));

/**
 * Hostname-level block list: internal names, metadata endpoints, private IP literals, and
 * numeric hostname tricks (decimal/hex/octal IPv4 like `2130706433` or `0x7f.1`).
 */
export function isBlockedHost(hostname: string): boolean {
  const host = normalizeHost(hostname);
  if (!host) return true;
  if (BLOCKED_HOSTS.has(host)) return true;
  if (BLOCKED_HOST_SUFFIXES.some((suffix) => host.endsWith(suffix))) return true;
  if (!host.includes(".") && !host.includes(":")) return true; // single-label names resolve via local search domains
  if (isIpLiteral(host)) return isPrivateAddress(host);
  // Non-canonical numeric forms (WHATWG URL parsing canonicalizes most, but be defensive)
  if (/^(0x[0-9a-f]+|\d+)(\.(0x[0-9a-f]+|\d+)){0,3}$/i.test(host)) return true;
  return false;
}

/** Synchronous check for discovered URLs (links, sitemap entries, redirect targets). */
export function isCrawlableUrl(url: string): boolean {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return false;
  if (parsed.username || parsed.password) return false;
  if (parsed.port && !["80", "443", "8080", "8443"].includes(parsed.port)) return false;
  return !isBlockedHost(parsed.hostname);
}

/**
 * Normalizes user input into an absolute URL (adds https://, strips the hash) and applies the
 * synchronous host policy. DNS-level validation happens on connect (safe-fetch).
 */
export function normalizeStartUrlInput(input: string): string {
  let raw = input.trim();
  if (!raw) throw new InvalidUrlError("Please enter a URL.");
  if (!/^https?:\/\//i.test(raw)) {
    if (/^[a-z][a-z0-9+.-]*:/i.test(raw) && !/^[^:]+:\d+/.test(raw)) throw new InvalidUrlError();
    raw = `https://${raw}`;
  }
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    throw new InvalidUrlError();
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") throw new InvalidUrlError();
  if (!isCrawlableUrl(parsed.toString())) throw new CrawlTargetBlockedError();
  parsed.hash = "";
  return parsed.toString();
}
