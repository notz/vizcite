import { afterAll, afterEach, beforeAll, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { db } from "@/server/db/client";
import { integrations, projects, workspaces } from "@/server/db/schema";
import { runSourceImport } from "../imports";

const tag = `imports${Date.now().toString(36)}`;
let workspaceId = "";
let sourceId = "";

beforeAll(async () => {
  const [ws] = await db.insert(workspaces).values({ name: tag, slug: tag }).returning({ id: workspaces.id });
  workspaceId = ws!.id;
  const [p] = await db.insert(projects).values({ workspaceId, name: tag, domain: "example.com" }).returning({ id: projects.id });
  const [src] = await db
    .insert(integrations)
    .values({ projectId: p!.id, provider: "zigpoll", status: "connected", config: { accountId: "acc" } })
    .returning({ id: integrations.id });
  sourceId = src!.id;
});
afterEach(() => void vi.unstubAllGlobals());
afterAll(async () => {
  await db.delete(projects).where(eq(projects.workspaceId, workspaceId));
  await db.delete(workspaces).where(eq(workspaces.id, workspaceId));
});

const source = async () => (await db.select().from(integrations).where(eq(integrations.id, sourceId)))[0]!;

it("counts what a stopped import stored and fetches the rest next time", async () => {
  const createdAt = new Date(Date.now() - 86_400_000).toISOString();
  const data = ["a", "b", "c"].map((id) => ({ _id: id, response: "Google", createdAt }));
  vi.stubGlobal("fetch", async () => Response.json({ data }));

  let asked = 0;
  expect(await runSourceImport(sourceId, async () => ++asked > 2)).toMatchObject({ imported: 2 });
  const stopped = await source();
  expect(stopped.config).toMatchObject({ eventCount: 2, lastEventAt: expect.any(String) });
  expect(stopped.config).not.toHaveProperty("importSince");
  expect(stopped.lastSyncAt).toBeNull();

  expect(await runSourceImport(sourceId)).toMatchObject({ imported: 1 });
  const done = await source();
  expect(done.config).toMatchObject({ eventCount: 3, importSince: createdAt });
  expect(done.lastSyncAt).toBeInstanceOf(Date);
});
