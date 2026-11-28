import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { db } from "@/server/db/client";
import { projects, reportDeliveries, reports, reportSchedules, workspaces } from "@/server/db/schema";
import { newId } from "@/server/db/schema/_helpers";
import { recoverStuckDeliveries } from "./schedules";

/** Integration (dev DB): a delivery stuck in "sending" is failed and its schedule slot is re-armed. */
describe("stuck report deliveries (integration, dev DB)", () => {
  const workspaceId = newId("wsp");
  const projectId = newId("prj");
  const reportId = newId("rpt");
  const scheduleId = newId("rsc");
  const minutesAgo = (m: number) => new Date(Date.now() - m * 60_000);
  const slot = minutesAgo(45);
  const nextSlot = new Date(Date.now() + 6 * 86_400_000);
  const stuckId = newId("rdl");
  const freshId = newId("rdl");

  beforeAll(async () => {
    await db.insert(workspaces).values({ id: workspaceId, name: "stuck deliveries test", slug: `stuck-${workspaceId.slice(-8).toLowerCase()}` });
    await db.insert(projects).values({ id: projectId, workspaceId, name: "Example Brand", domain: "example.test", country: "US", language: "en" });
    await db.insert(reports).values({ id: reportId, projectId, workspaceId, title: "Weekly report" });
    await db.insert(reportSchedules).values({ id: scheduleId, reportId, projectId, recipients: ["client@example.com"], nextRunAt: nextSlot, lastStatus: "sent" });
    await db.insert(reportDeliveries).values([
      { id: stuckId, scheduleId, reportId, projectId, format: "link", dueAt: slot, createdAt: slot },
      { id: freshId, reportId, projectId, format: "link", trigger: "manual", createdAt: minutesAgo(5) },
    ]);
  });

  afterAll(async () => {
    await db.delete(projects).where(eq(projects.id, projectId));
    await db.delete(workspaces).where(eq(workspaces.id, workspaceId));
  });

  it("fails old sending deliveries, frees their slot and re-arms the schedule", async () => {
    expect(await recoverStuckDeliveries()).toBeGreaterThanOrEqual(1);
    const [stuck] = await db.select().from(reportDeliveries).where(eq(reportDeliveries.id, stuckId));
    expect(stuck).toMatchObject({ status: "failed", dueAt: null });
    expect(stuck?.finishedAt).not.toBeNull();
    const [sched] = await db.select().from(reportSchedules).where(eq(reportSchedules.id, scheduleId));
    expect(sched?.lastStatus).toBe("failed");
    expect(sched?.nextRunAt?.getTime()).toBe(slot.getTime());
  });

  it("leaves recent deliveries alone", async () => {
    const [fresh] = await db.select().from(reportDeliveries).where(eq(reportDeliveries.id, freshId));
    expect(fresh?.status).toBe("sending");
  });
});
