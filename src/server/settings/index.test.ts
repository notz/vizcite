import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ row: undefined as undefined | { value: object; secret: string | null }, writes: 0 }));

vi.mock("@/server/db/client", () => ({
  db: {
    select: () => ({ from: () => ({ where: () => ({ limit: async () => (state.row ? [state.row] : []) }) }) }),
    insert: () => ({
      values: () => ({
        onConflictDoUpdate: async () => {
          state.writes++;
        },
      }),
    }),
  },
}));
vi.mock("@/server/crypto", () => ({
  decryptJson: (s: string) => {
    if (s === "unreadable") throw new Error("bad decrypt");
    return JSON.parse(s);
  },
  encryptJson: (v: unknown) => JSON.stringify(v),
}));

import { invalidateSettingsCache, updateSetting } from "./index";

beforeEach(() => {
  state.writes = 0;
  state.row = { value: {}, secret: "unreadable" };
  invalidateSettingsCache();
});

describe("updateSetting with unreadable stored secrets", () => {
  it("refuses to overwrite them when the patch leaves a secret out", async () => {
    await expect(updateSetting("smtp", { fromName: "Example" })).rejects.toThrow(/APP_SECRET/);
    await expect(updateSetting("smtp", { password: "__keep__" })).rejects.toThrow(/APP_SECRET/);
    expect(state.writes).toBe(0);
  });

  it("allows the save when the patch supplies every secret", async () => {
    await updateSetting("smtp", { password: "new-password" });
    expect(state.writes).toBe(1);
  });

  it("still saves on first use (no stored secret) and with readable secrets", async () => {
    state.row = undefined;
    await updateSetting("smtp", { fromName: "Example" });
    state.row = { value: {}, secret: JSON.stringify({ password: "old" }) };
    invalidateSettingsCache();
    await updateSetting("smtp", { fromName: "Example" });
    expect(state.writes).toBe(2);
  });
});
