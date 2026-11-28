import { describe, expect, it } from "vitest";
import { csvCell, toCsv } from "./csv";

describe("optimize csv", () => {
  it("keeps finite numbers numeric, including negatives", () => {
    expect(toCsv(["delta"], [[-4.2]])).toBe("delta\n-4.2\n");
  });

  it("still neutralises formula-like strings", () => {
    expect(csvCell("-4.2")).toBe("'-4.2");
    expect(csvCell("=SUM(A1)")).toBe("'=SUM(A1)");
  });
});
