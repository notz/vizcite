import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { db } from "@/server/db/client";
import { aiAnswers, projects, prompts, workspaces } from "@/server/db/schema";
import { newId } from "@/server/db/schema/_helpers";
import { addDays, dayString } from "@/features/ai-tracking/period";
import { loadReportData } from "./data";

/**
 * Integration (dev DB): report KPIs follow the tracker's definitions (active prompts only, tracked
 * position) and counts / funnel cover every active prompt, not just the first listed ones.
 */
describe("report data (integration, dev DB)", () => {
  const workspaceId = newId("wsp");
  const projectId = newId("prj");
  const day = addDays(dayString(new Date()), -1);
  const newest = newId("prm");
  const archived = newId("prm");

  beforeAll(async () => {
    await db.insert(workspaces).values({ id: workspaceId, name: "report data test", slug: `report-data-${workspaceId.slice(-8).toLowerCase()}` });
    await db.insert(projects).values({ id: projectId, workspaceId, name: "Example Brand", domain: "example.test", country: "US", language: "en", engines: ["chatgpt"] });
    const old = Array.from({ length: 405 }, (_, i) => ({
      id: newId("prm"),
      projectId,
      text: `prompt ${i}`,
      country: "US",
      funnelStage: "tofu" as const,
      createdAt: new Date(Date.UTC(2026, 0, 1, 0, 0, i)),
    }));
    await db.insert(prompts).values([
      ...old,
      { id: newest, projectId, text: "newest prompt", country: "US", funnelStage: "bofu" as const, createdAt: new Date(Date.UTC(2026, 6, 1)) },
      { id: archived, projectId, text: "archived prompt", country: "US", status: "archived" as const },
    ]);
    const base = { projectId, engine: "chatgpt", provider: "openai", model: "gpt-5", country: "US", language: "en", answerDate: day, text: "answer", raw: {} };
    await db.insert(aiAnswers).values([
      // Active prompt created after the first 400: named at tracked position 1 (all-brands position 3).
      { ...base, promptId: newest, brandMentioned: true, brandPosition: 3, brandPositionTracked: 1 },
      // Archived prompt: must not count towards any KPI.
      { ...base, promptId: archived, brandMentioned: true, brandPosition: 9, brandPositionTracked: 9 },
    ]);
  });

  afterAll(async () => {
    await db.delete(projects).where(eq(projects.id, projectId));
    await db.delete(workspaces).where(eq(workspaces.id, workspaceId));
  });

  it("ignores archived prompts and uses the tracked position", async () => {
    const { ai } = await loadReportData(projectId, { preset: "7d" });
    expect(ai.answers).toBe(1);
    expect(ai.current.mentionRate).toBe(100);
    expect(ai.current.avgPosition).toBe(1);
    expect(ai.engines).toMatchObject([{ engine: "chatgpt", answers: 1 }]);
  });

  it("counts every active prompt and caps only the listed ones", async () => {
    const { ai } = await loadReportData(projectId, { preset: "7d" });
    expect(ai.counts.trackedPrompts).toBe(406);
    expect(ai.counts).toMatchObject({ promptsWithData: 1, promptsVisible: 1, promptsInvisible: 0 });
    expect(ai.funnel.find((f) => f.stage === "bofu")).toMatchObject({ prompts: 1, visibility: 100 });
    expect(ai.funnel.find((f) => f.stage === "tofu")?.prompts).toBe(405);
    expect(ai.prompts).toHaveLength(400);
    expect(ai.prompts[0]?.text).toBe("newest prompt");
  });
});
