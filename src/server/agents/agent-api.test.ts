import { describe, expect, it } from "vitest";
import { ownerMayServe } from "./agent-api";

describe("ownerMayServe", () => {
  it("needs an active user who still belongs to the agent's workspace", () => {
    expect(ownerMayServe({ status: "active", isInstanceAdmin: false, roleKey: "member" })).toBe(true);
    expect(ownerMayServe({ status: "active", isInstanceAdmin: false, roleKey: null })).toBe(false);
    expect(ownerMayServe({ status: "disabled", isInstanceAdmin: false, roleKey: "member" })).toBe(false);
    expect(ownerMayServe(undefined)).toBe(false);
  });
  it("lets instance admins own agents in workspaces they are not members of", () => {
    expect(ownerMayServe({ status: "active", isInstanceAdmin: true, roleKey: null })).toBe(true);
    expect(ownerMayServe({ status: "disabled", isInstanceAdmin: true, roleKey: null })).toBe(false);
  });
});
