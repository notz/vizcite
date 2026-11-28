import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { db } from "@/server/db/client";
import { aiRuns, projects, workspaces } from "@/server/db/schema";
import { finishTask, setRunTotal } from "./runs";

// Runs against the dev/CI Postgres.
describe("tracking run task counting", () => {
  const suffix = Date.now().toString(36);
  let wsId: string;
  let projectId: string;

  beforeAll(async () => {
    const [w] = await db.insert(workspaces).values({ name: `Runs test ${suffix}`, slug: `runs-test-${suffix}` }).returning();
    wsId = w!.id;
    const [p] = await db.insert(projects).values({ workspaceId: wsId, name: "Runs project", domain: `runs-${suffix}.example` }).returning();
    projectId = p!.id;
  });

  afterAll(async () => {
    await db.delete(workspaces).where(eq(workspaces.id, wsId));
  });

  const newRun = async () => (await db.insert(aiRuns).values({ projectId, status: "queued" }).returning())[0]!;
  const reload = async (id: string) => (await db.select().from(aiRuns).where(eq(aiRuns.id, id)))[0]!;

  it("does not finish a run while the task count is unknown, and finalizes once it is set", async () => {
    const run = await newRun();
    // Workers finish tasks while the enqueue loop is still running (total_tasks is 0 until it ends).
    await finishTask(run.id, true, 0.01);
    await finishTask(run.id, true, 0.01);
    expect(await reload(run.id)).toMatchObject({ status: "running", finishedAt: null, doneTasks: 2 });

    expect(await setRunTotal(run.id, 3)).toBe("running");
    expect(await reload(run.id)).toMatchObject({ status: "running", totalTasks: 3, finishedAt: null });
    await finishTask(run.id, false, 0, "boom");
    expect(await reload(run.id)).toMatchObject({ status: "partial" });

    const quick = await newRun();
    await finishTask(quick.id, true, 0);
    expect(await setRunTotal(quick.id, 1)).toBe("completed");
    expect((await reload(quick.id)).finishedAt).not.toBeNull();
  });
});
