import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import { db } from "@/server/db/client";
import { alertEvents, notifications, projects, users, workspaceMembers, workspaces } from "@/server/db/schema";
import { ensureBuiltinRoles } from "@/server/auth/membership";
import { createRule } from "./rules";
import { redeliverStaleEvents } from "./deliver";

/** Integration (dev DB): events committed without a delivery record are re-delivered once, within the window. */
describe("alert event re-delivery (integration, dev DB)", () => {
  const suffix = Math.random().toString(36).slice(2, 8);
  let wsId = "";
  let userId = "";
  let projectId = "";
  const ids: Record<"stale" | "recent" | "old", string> = { stale: "", recent: "", old: "" };
  const minutesAgo = (m: number) => new Date(Date.now() - m * 60_000);

  beforeAll(async () => {
    await ensureBuiltinRoles();
    const [ws] = await db.insert(workspaces).values({ name: `Redeliver test ${suffix}`, slug: `redeliver-test-${suffix}` }).returning();
    wsId = ws!.id;
    const [u] = await db.insert(users).values({ email: `redeliver.${suffix}@vizcite.test`, name: "Alert Tester" }).returning();
    userId = u!.id;
    await db.insert(workspaceMembers).values({ workspaceId: wsId, userId, roleKey: "owner" });
    const [p] = await db.insert(projects).values({ workspaceId: wsId, name: "Redeliver project", domain: `redeliver-${suffix}.example` }).returning();
    projectId = p!.id;
    const rule = await createRule(projectId, { name: "Runs", kind: "run_failed", params: { windowDays: 2, threshold: 50 }, channels: { inApp: true, emails: [], slack: false, webhook: false }, cooldownHours: 1 }, userId);
    const event = (title: string, firedAt: Date) =>
      db.insert(alertEvents).values({ projectId, ruleId: rule.id, kind: "run_failed", title, dedupeKey: title, firedAt }).returning({ id: alertEvents.id });
    ids.stale = (await event("stale", minutesAgo(20)))[0]!.id;
    ids.recent = (await event("recent", minutesAgo(2)))[0]!.id;
    ids.old = (await event("old", minutesAgo(180)))[0]!.id;
  });

  afterAll(async () => {
    await db.delete(workspaces).where(eq(workspaces.id, wsId));
    await db.delete(users).where(eq(users.id, userId));
  });

  it("delivers the stale event once and leaves recent and old ones alone", async () => {
    expect(await redeliverStaleEvents()).toBeGreaterThanOrEqual(1);
    const rows = await db.select().from(alertEvents).where(eq(alertEvents.projectId, projectId));
    const delivery = (id: string) => rows.find((r) => r.id === id)!.delivery;
    expect(delivery(ids.stale)).toEqual({ inApp: 1 });
    expect(delivery(ids.recent)).toEqual({});
    expect(delivery(ids.old)).toEqual({});
    const notes = await db.select().from(notifications).where(and(eq(notifications.userId, userId), eq(notifications.projectId, projectId)));
    expect(notes).toHaveLength(1);

    // A second sweep finds nothing new for the stale event.
    await redeliverStaleEvents();
    const again = await db.select().from(notifications).where(and(eq(notifications.userId, userId), eq(notifications.projectId, projectId)));
    expect(again).toHaveLength(1);
  });
});
