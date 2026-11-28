import { describe, expect, it } from "vitest";
import type { ApiPrincipal } from "@/server/api/auth";
import { chatToolSpecs, executeChatTool } from "./tools";

const everything = { has: () => true } as unknown as Set<never>;
const principal = {
  credentialId: "chat:usr_test",
  kind: "api",
  name: "Agent chat",
  clientId: null,
  user: { id: "usr_test", email: "user@example.com", name: null },
  workspace: { id: "wsp_test", name: "Test", slug: "test" },
  roleKey: "owner",
  permissions: everything,
  workspacePermissions: everything,
  scopes: new Set(["read", "write", "spend", "export"]),
  restrictedProjectIds: ["prj_test"],
  allProjectsRole: false,
  rateKey: "chat:usr_test",
} as unknown as ApiPrincipal;

describe("chat tools", () => {
  it("never offers or runs tools that send data out or delete records", async () => {
    const names = chatToolSpecs(principal).map((t) => t.name);
    expect(names).toContain("get_project_context");
    expect(names.filter((n) => n.startsWith("delete_"))).toEqual([]);
    for (const n of ["schedule_report", "share_report", "save_report_template", "list_projects", "create_project"]) expect(names).not.toContain(n);
    const res = await executeChatTool(principal, "prj_test", "share_report", { reportId: "rep_1" });
    expect(res.isError).toBe(true);
    expect(res.output).toMatch(/Unknown tool/);
  });
});
