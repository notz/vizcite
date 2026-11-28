import { describe, expect, it } from "vitest";
import { csvToResponses, parseCsv } from "../csv";

describe("csvToResponses dedupe keys", () => {
  const csv = "How did you hear about us?\nChatGPT\nChatGPT\nChatGPT\nGoogle\n";

  it("keeps identical rows in one file distinct", () => {
    const keys = csvToResponses(parseCsv(csv)).inputs.map((i) => i.dedupeKey);
    expect(keys).toHaveLength(4);
    expect(new Set(keys).size).toBe(4);
  });

  it("is stable when the same file is imported again", () => {
    const a = csvToResponses(parseCsv(csv)).inputs.map((i) => i.dedupeKey);
    const b = csvToResponses(parseCsv(csv)).inputs.map((i) => i.dedupeKey);
    expect(b).toEqual(a);
  });
});
