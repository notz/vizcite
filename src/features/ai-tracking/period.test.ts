import { describe, expect, it } from "vitest";
import { bucketStart, eachBucket } from "./period";

describe("buckets", () => {
  it("snaps to Monday / first of month", () => {
    expect(bucketStart("2026-12-10", "week")).toBe("2026-12-07");
    expect(bucketStart("2026-12-13", "week")).toBe("2026-12-07");
    expect(bucketStart("2026-12-10", "month")).toBe("2026-12-01");
  });
  it("lists bucket starts covering the range", () => {
    expect(eachBucket({ from: "2026-12-01", to: "2026-12-16", days: 16 }, "week")).toEqual(["2026-11-30", "2026-12-07", "2026-12-14"]);
    expect(eachBucket({ from: "2026-10-15", to: "2026-12-16", days: 63 }, "month")).toEqual(["2026-10-01", "2026-11-01", "2026-12-01"]);
  });
});
