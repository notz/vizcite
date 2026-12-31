import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, afterEach, describe, expect, it, vi } from "vitest";
import { GET } from "./route";

const dataDir = vi.hoisted(() => ({ value: "" }));
vi.mock("@/server/env", () => ({ env: { get dataDir() { return dataDir.value; } } }));
vi.mock("@/server/http/request", () => ({ clientIpSync: () => null }));
dataDir.value = fs.mkdtempSync(path.join(os.tmpdir(), "favicon-"));

const get = (domain: string) => GET(new Request("http://x"), { params: Promise.resolve({ domain }) });

afterEach(() => void vi.unstubAllGlobals());
afterAll(() => fs.rmSync(dataDir.value, { recursive: true, force: true }));

describe("favicon proxy", () => {
  it("answers 400 to a malformed escape sequence", async () => {
    expect((await get("%E0%A4%A")).status).toBe(400);
  });

  it("stops downloading an icon above the size cap", async () => {
    let sent = 0;
    const body = new ReadableStream<Uint8Array>({
      pull(c) {
        sent += 64 * 1024;
        c.enqueue(new Uint8Array(64 * 1024));
        if (sent >= 4 * 1024 * 1024) c.close();
      },
    });
    vi.stubGlobal("fetch", async () => new Response(body));
    expect((await get("big.example.com")).status).toBe(404);
    expect(sent).toBeLessThan(1024 * 1024);
  });

  it("returns and caches a normal icon", async () => {
    vi.stubGlobal("fetch", async () => new Response(new Uint8Array(500), { headers: { "content-type": "image/png" } }));
    const res = await get("www.ok.example.com");
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("image/png");
    expect(fs.statSync(path.join(dataDir.value, "favicons", "ok.example.com.bin")).size).toBe(500);
  });
});
