import { describe, expect, it } from "vitest";
import { toCsv } from "./csv";

describe("toCsv", () => {
  it("keeps finite numbers numeric, including negatives", () => {
    expect(toCsv([["Visibility delta", -4.2, 3]])).toBe("Visibility delta,-4.2,3");
  });

  it("still neutralises formula-like strings", () => {
    expect(toCsv([["=SUM(A1)", "-4.2", "+1"]])).toBe("'=SUM(A1),'-4.2,'+1");
  });

  it("does not exempt non-finite numbers", () => {
    expect(toCsv([[-Infinity]])).toBe("'-Infinity");
  });
});
