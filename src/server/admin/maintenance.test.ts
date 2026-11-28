import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq, inArray } from "drizzle-orm";
import { db } from "@/server/db/client";
import { notifications, projects, siteAuditPages, siteAudits, usageEvents, users, workspaces } from "@/server/db/schema";
import { pruneNotifications, pruneSiteAudits, pruneUsageEvents } from "./maintenance";

// Runs against the dev/CI Postgres; everything is created under a throwaway workspace.
describe("retention tasks", () => {
  const suffix = Date.now().toString(36);
  const DAY = 86_400_000;
  let wsId: string;
  let projectId: string;
  let userId: string;

  beforeAll(async () => {
    const [ws] = await db.insert(workspaces).values({ name: `Retention test ${suffix}`, slug: `retention-test-${suffix}` }).returning();
    wsId = ws!.id;
    const [p] = await db.insert(projects).values({ workspaceId: wsId, name: "Retention project", domain: `retention-${suffix}.example` }).returning();
    projectId = p!.id;
    const [u] = await db.insert(users).values({ email: `retention-${suffix}@example.com`, name: "Retention user" }).returning();
    userId = u!.id;
  });

  afterAll(async () => {
    await db.delete(workspaces).where(eq(workspaces.id, wsId));
    await db.delete(users).where(eq(users.id, userId));
  });

  it("keeps the newest audits per project, never deletes running ones, and cascades to pages", async () => {
    const config = { maxPages: 10, lighthouseStrategy: "none" as const, lighthouseProvider: "psi" as const, concurrency: 1 };
    const mk = async (daysAgo: number, status: "completed" | "running") =>
      (await db.insert(siteAudits).values({ projectId, startUrl: "https://retention.example", config, status, startedAt: new Date(Date.now() - daysAgo * DAY) }).returning())[0]!;
    const [oldest, oldRunning, middle, newest] = [await mk(40, "completed"), await mk(30, "running"), await mk(20, "completed"), await mk(10, "completed")];
    await db.insert(siteAuditPages).values({ id: `page-${suffix}`, auditId: oldest.id, url: "https://retention.example/a" });

    expect(await pruneSiteAudits(2, projectId)).toBe(1);
    const left = await db.select({ id: siteAudits.id }).from(siteAudits).where(eq(siteAudits.projectId, projectId));
    expect(left.map((r) => r.id).sort()).toEqual([oldRunning.id, middle.id, newest.id].sort());
    expect(await db.select().from(siteAuditPages).where(eq(siteAuditPages.auditId, oldest.id))).toHaveLength(0);
  });

  it("deletes usage events older than ~13 months and read notifications older than 90 days", async () => {
    const old = new Date(Date.now() - 400 * DAY);
    const [oldEvent, newEvent] = await db
      .insert(usageEvents)
      .values([
        { workspaceId: wsId, provider: "test", feature: "retention", createdAt: old },
        { workspaceId: wsId, provider: "test", feature: "retention" },
      ])
      .returning();
    const [oldRead, oldUnread, newRead] = await db
      .insert(notifications)
      .values([
        { userId, kind: "test", title: "old read", readAt: new Date(), createdAt: new Date(Date.now() - 100 * DAY) },
        { userId, kind: "test", title: "old unread", createdAt: new Date(Date.now() - 100 * DAY) },
        { userId, kind: "test", title: "new read", readAt: new Date() },
      ])
      .returning();

    await pruneUsageEvents();
    await pruneNotifications();

    const events = await db.select({ id: usageEvents.id }).from(usageEvents).where(inArray(usageEvents.id, [oldEvent!.id, newEvent!.id]));
    expect(events.map((r) => r.id)).toEqual([newEvent!.id]);
    const notes = await db.select({ id: notifications.id }).from(notifications).where(eq(notifications.userId, userId));
    expect(notes.map((r) => r.id).sort()).toEqual([oldUnread!.id, newRead!.id].sort());
    expect(notes.map((r) => r.id)).not.toContain(oldRead!.id);
  });
});
