import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { inArray } from "drizzle-orm";
import { db } from "@/server/db/client";
import { loginTokens, users } from "@/server/db/schema";
import { requestLogin, verifyLoginCode } from "./login";

const state = vi.hoisted(() => ({ transport: "smtp" as "smtp" | "log" }));
vi.mock("@/server/email", async (orig) => ({
  ...(await orig<typeof import("@/server/email")>()),
  mailTransport: async () => state.transport,
  sendMail: async () => ({ delivered: state.transport === "smtp", transport: state.transport }),
}));
vi.mock("@/server/settings", async (orig) => {
  const actual = await orig<typeof import("@/server/settings")>();
  return {
    ...actual,
    getSetting: async (key: Parameters<typeof actual.getSetting>[0]) => {
      const value = await actual.getSetting(key);
      return key === "auth" ? { ...value, genericLoginResponse: true, requireInvitation: true, allowDomainSignup: false, allowedDomains: [] } : value;
    },
  };
});
vi.mock("./session", () => ({ getRequestMeta: async () => ({ ip: null, userAgent: null }), createSession: async () => "" }));
vi.mock("@/server/audit", () => ({ logAudit: async () => {} }));

const tag = Date.now().toString(36);
const known = `known-${tag}@example.com`;
const unknown = `unknown-${tag}@example.com`;

beforeAll(async () => {
  await db.insert(users).values({ email: known, name: "Known" });
});
afterAll(async () => {
  await db.delete(loginTokens).where(inArray(loginTokens.email, [known, unknown]));
  await db.delete(users).where(inArray(users.email, [known, unknown]));
});

describe("login answers don't reveal whether an account exists", () => {
  it.each(["smtp", "log"] as const)("same transport when mail goes out via %s", async (transport) => {
    state.transport = transport;
    expect(await requestLogin(known)).toMatchObject({ ok: true, transport });
    expect(await requestLogin(unknown)).toMatchObject({ ok: true, transport });
  });

  it("same answers to wrong codes, up to and including the limit", async () => {
    // More than the 5 attempts per code and the 10 per email.
    for (let i = 0; i < 12; i++) {
      const res = await verifyLoginCode(known, "x");
      expect(res.ok).toBe(false);
      expect(await verifyLoginCode(unknown, "x")).toEqual(res);
    }
  });
});
