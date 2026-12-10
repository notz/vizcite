import { describe, expect, it } from "vitest";
import { isRetryDue } from "./runs";

const now = new Date("2026-09-26T10:00:00Z");
const run = (h: number, failedTasks: number, status = "partial") => ({ createdAt: new Date(now.getTime() - h * 3600_000), failedTasks, status });

describe("isRetryDue", () => {
  it("retries failed answers after 2h", () => expect(isRetryDue([run(3, 4)], now)).toBe(true));
  it("waits less than 2h", () => expect(isRetryDue([run(1, 4)], now)).toBe(false));
  it("ignores fully ok runs and no runs", () => {
    expect(isRetryDue([run(5, 0, "completed")], now)).toBe(false);
    expect(isRetryDue([], now)).toBe(false);
  });
  it("skips running runs and stops after 3 retries", () => {
    expect(isRetryDue([run(5, 2, "running")], now)).toBe(false);
    expect(isRetryDue([run(9, 1), run(7, 1), run(5, 1), run(3, 1)], now)).toBe(false);
  });
});
