import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AnswerRequest } from "./types";

const state = vi.hoisted(() => ({ assertBudget: vi.fn(), viaApi: vi.fn(), viaAgent: vi.fn() }));

vi.mock("@/server/usage", () => ({ assertBudget: state.assertBudget }));
vi.mock("./api", () => ({ answerViaApi: state.viaApi }));
vi.mock("./agent", () => ({ answerViaAgent: state.viaAgent }));
vi.mock("./dataforseo", () => ({ answerViaDataForSeo: vi.fn() }));
vi.mock("./simulated", () => ({ answerViaSimulation: vi.fn() }));
vi.mock("./availability", () => ({ getEngineAvailabilityFor: vi.fn(), getEngineModelOverride: async () => "" }));

import { answerPrompt } from "./index";

const req = (provider: AnswerRequest["provider"]): AnswerRequest => ({
  engine: "chatgpt",
  prompt: "Which balcony solar kit is the best?",
  country: "DE",
  language: "de",
  provider,
  project: { id: "prj_1", workspaceId: "ws_1", name: "Example", domain: "example.com" },
});

beforeEach(() => {
  vi.clearAllMocks();
  state.assertBudget.mockResolvedValue(undefined);
  state.viaApi.mockResolvedValue({ text: "ok" });
  state.viaAgent.mockResolvedValue({ text: "ok" });
});

describe("answerPrompt budget", () => {
  it("refuses a direct API call once the budget is exhausted", async () => {
    state.assertBudget.mockRejectedValue(new Error("Daily budget reached"));
    await expect(answerPrompt(req("api"))).rejects.toThrow(/budget/);
    expect(state.viaApi).not.toHaveBeenCalled();
  });

  it("checks the budget before calling the API, and not for local agents", async () => {
    await answerPrompt(req("api"));
    expect(state.assertBudget).toHaveBeenCalledTimes(1);
    expect(state.viaApi).toHaveBeenCalledTimes(1);
    await answerPrompt(req("agent"));
    expect(state.assertBudget).toHaveBeenCalledTimes(1);
  });
});
