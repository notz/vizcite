import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { activeSkillSection, requestedSkill, skillsCatalog } from "./skills";
import { MCP_TOOLS } from "@/server/mcp/tools";

describe("chat skills", () => {
  it("lists every skill in the catalog and points to get_skill", () => {
    const c = skillsCatalog();
    expect(c).toContain("get_skill");
    expect(c).toContain("`seo-audit`");
    expect(MCP_TOOLS.map((t) => t.name)).toContain("get_skill");
  });

  it("loads a skill only for a leading /slug", () => {
    expect(requestedSkill("/seo-audit example.com")?.slug).toBe("seo-audit");
    expect(requestedSkill("  /seo-audit")?.slug).toBe("seo-audit");
    expect(requestedSkill("please run /seo-audit")).toBeNull();
    expect(requestedSkill("/unknown-skill x")).toBeNull();
    expect(requestedSkill("/seo-auditx")).toBeNull();
    expect(activeSkillSection("hello")).toBe("");
    expect(activeSkillSection("/seo-audit a.com")).toContain("Active skill");
  });

  it("get_skill returns the body, or the valid slugs for an unknown one", async () => {
    const tool = MCP_TOOLS.find((t) => t.name === "get_skill")!;
    const ok = await tool.handler({ slug: "seo-audit" } as never, {} as never);
    expect(ok.text).toMatch(/^---\nname: seo-audit/);
    const bad = await tool.handler({ slug: "nope" } as never, {} as never);
    expect(bad.isError).toBe(true);
    expect(bad.text).toContain("seo-audit");
  });
});
