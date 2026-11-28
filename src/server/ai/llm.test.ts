import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";

const state = vi.hoisted(() => ({ ai: {} as Record<string, unknown>, usage: [] as Record<string, unknown>[] }));

vi.mock("@/server/settings", () => ({ getSetting: async () => state.ai }));
vi.mock("@/server/usage", () => ({
  recordUsage: async (u: Record<string, unknown>) => void state.usage.push(u),
  assertBudget: async () => {},
}));
vi.mock("@/server/agents/dispatch", () => ({ dispatchAgentLlm: async () => null }));

import { runLlm } from "./llm";

let fetched: string[] = [];
let replies: { status: number; json: unknown }[] = [];

const anthropicReply = (text: string) => ({
  status: 200,
  json: {
    id: "msg_1",
    type: "message",
    role: "assistant",
    model: "claude-opus-5",
    content: [{ type: "text", text }],
    stop_reason: "end_turn",
    usage: { input_tokens: 1000, output_tokens: 200 },
  },
});
const openaiReply = (text: string) => ({
  status: 200,
  json: {
    id: "c1",
    object: "chat.completion",
    model: "gpt-5",
    choices: [{ index: 0, finish_reason: "stop", message: { role: "assistant", content: text } }],
    usage: { prompt_tokens: 10, completion_tokens: 5 },
  },
});

beforeEach(() => {
  state.ai = {
    preferLocalAgent: false,
    fallbackOrder: ["anthropic", "openai"],
    anthropicApiKey: "key-a",
    anthropicModel: "claude-opus-5",
    openaiApiKey: "key-o",
    openaiModel: "gpt-5",
    openrouterApiKey: "",
  };
  state.usage = [];
  fetched = [];
  replies = [];
  vi.stubGlobal("fetch", async (url: string) => {
    fetched.push(String(url));
    const r = replies.shift() ?? { status: 500, json: {} };
    return new Response(JSON.stringify(r.json), { status: r.status, headers: { "content-type": "application/json" } });
  });
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const schema = z.object({ title: z.string() });

describe("runLlm billing", () => {
  it("records the cost of an answer that fails the schema and does not pay a second provider", async () => {
    replies = [anthropicReply("not json at all"), openaiReply('{"title":"x"}')];
    await expect(runLlm({ purpose: "test", prompt: "hi", schema, route: "api" })).rejects.toThrow();
    expect(fetched).toHaveLength(1);
    expect(state.usage).toHaveLength(1);
    expect(state.usage[0]).toMatchObject({ provider: "anthropic", feature: "test" });
    expect(Number(state.usage[0]!.costUsd)).toBeGreaterThan(0);
  });

  it("fails over to the next provider on an HTTP error", async () => {
    replies = [
      { status: 400, json: { type: "error", error: { type: "invalid_request_error", message: "bad" } } },
      openaiReply('{"title":"x"}'),
    ];
    const res = await runLlm({ purpose: "test", prompt: "hi", schema, route: "api" });
    expect(res.provider).toBe("openai");
    expect(res.data).toEqual({ title: "x" });
    expect(state.usage.map((u) => u.provider)).toEqual(["openai"]);
  });
});
