import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { db } from "@/server/db/client";
import { projects, reportDeliveries, reports, users, workspaces } from "@/server/db/schema";
import { newId } from "@/server/db/schema/_helpers";
import { getReportByShareToken, updateShare } from "./service";
import { mintShareToken } from "./share";

/** Integration (dev DB): switching the public link off also kills the report's emailed delivery links. */
describe("share link controls (integration, dev DB)", () => {
  const workspaceId = newId("wsp");
  const projectId = newId("prj");
  const reportId = newId("rpt");
  const token = mintShareToken();
  let userId = "";

  beforeAll(async () => {
    const [u] = await db.insert(users).values({ email: `share-links.${workspaceId.slice(-8)}@vizcite.test`, name: "Share Tester" }).returning();
    userId = u!.id;
    await db.insert(workspaces).values({ id: workspaceId, name: "share links test", slug: `share-links-${workspaceId.slice(-8).toLowerCase()}` });
    await db.insert(projects).values({ id: projectId, workspaceId, name: "Example Brand", domain: "example.test", country: "US", language: "en" });
    await db.insert(reports).values({ id: reportId, projectId, workspaceId, title: "Weekly report", shareEnabled: true, shareToken: mintShareToken() });
    await db.insert(reportDeliveries).values({
      reportId,
      projectId,
      format: "link",
      token,
      status: "sent",
      expiresAt: new Date(Date.now() + 86_400_000),
      snapshot: { bundle: {} },
    });
  });

  afterAll(async () => {
    await db.delete(projects).where(eq(projects.id, projectId));
    await db.delete(users).where(eq(users.id, userId));
    await db.delete(workspaces).where(eq(workspaces.id, workspaceId));
  });

  it("keeps delivery links alive while the public link stays on", async () => {
    await updateShare(projectId, reportId, { enabled: true }, userId);
    expect(await getReportByShareToken(token)).not.toBeNull();
  });

  it("expires delivery links when the public link is disabled", async () => {
    await updateShare(projectId, reportId, { enabled: false }, userId);
    expect(await getReportByShareToken(token)).toBeNull();
    const [d] = await db.select().from(reportDeliveries).where(eq(reportDeliveries.token, token));
    expect(d?.snapshot).toBeNull();
  });
});
