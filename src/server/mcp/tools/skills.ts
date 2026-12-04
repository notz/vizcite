import "server-only";
import { z } from "zod";
import { getSkill, listSkills } from "@/server/api/plugin";
import { defineTool } from "../types";

/** The Vizcite skills (step-by-step playbooks), readable by the chat agent. */
export const skillsTools = [
  defineTool({
    name: "get_skill",
    title: "Load a skill",
    description:
      "Returns the full instructions of a Vizcite skill (a playbook for a job such as an SEO audit, keyword research or an AI visibility report). Call it when the user's task matches a skill, then follow the returned steps.",
    input: z.object({ slug: z.string().trim().min(1).max(64).describe("Skill slug, e.g. seo-audit.") }),
    scope: "read",
    annotations: { readOnlyHint: true, openWorldHint: false },
    async handler({ slug }) {
      const skill = getSkill(slug);
      if (!skill) {
        const slugs = listSkills().map((s) => s.slug);
        return { text: `Unknown skill "${slug}". Available: ${slugs.join(", ")}.`, data: { slugs }, isError: true };
      }
      return { text: skill.body, data: { slug: skill.slug, name: skill.name } };
    },
  }),
];
