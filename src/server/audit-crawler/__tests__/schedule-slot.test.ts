import { describe, expect, it } from "vitest";
import { nextSlot } from "../schedule-slot";

const d = (s: string) => new Date(s);

describe("nextSlot", () => {
  it("weekly: next matching weekday at the hour", () => {
    // 2026-12-04 is a Friday; next Tuesday 05:00 is 12-08
    expect(nextSlot("weekly", 2, 5, d("2026-12-04T10:00:00Z")).toISOString()).toBe("2026-12-08T05:00:00.000Z");
  });
  it("weekly: same day if the hour is still ahead, else a week later", () => {
    expect(nextSlot("weekly", 5, 12, d("2026-12-04T10:00:00Z")).toISOString()).toBe("2026-12-04T12:00:00.000Z");
    expect(nextSlot("weekly", 5, 9, d("2026-12-04T10:00:00Z")).toISOString()).toBe("2026-12-11T09:00:00.000Z");
  });
  it("monthly: first Wednesday of the month", () => {
    expect(nextSlot("monthly", 3, 3, d("2026-12-04T10:00:00Z")).toISOString()).toBe("2027-01-06T03:00:00.000Z");
    expect(nextSlot("monthly", 3, 3, d("2026-11-20T00:00:00Z")).toISOString()).toBe("2026-12-02T03:00:00.000Z");
  });
  it("monthly: first-weekday today, hour passed, rolls to next month", () => {
    expect(nextSlot("monthly", 3, 3, d("2026-12-02T04:00:00Z")).toISOString()).toBe("2027-01-06T03:00:00.000Z");
  });
});
