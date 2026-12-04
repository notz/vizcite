import "server-only";
import { getSkill, listSkills } from "@/server/api/plugin";

/** Catalog block for the stable system prompt: lets the model pick a skill itself and load it with `get_skill`. */
export function skillsCatalog(): string {
  const skills = listSkills();
  if (!skills.length) return "";
  return [
    "## Skills",
    "Skills are step-by-step playbooks for common jobs. When the user's task matches one, call `get_skill` with its slug and follow it; skip skills that do not fit. If a skill names a tool you do not have, skip that step and tell the user.",
    ...skills.map((s) => `- \`${s.slug}\` — ${s.description}`),
  ].join("\n");
}

/** `/<slug> …` at the start of a user message: the user picked this skill explicitly. */
export function requestedSkill(text: string): { slug: string; body: string } | null {
  const slug = /^\/([a-z0-9-]+)(?=\s|$)/.exec(text.trim())?.[1];
  const skill = slug ? getSkill(slug) : null;
  return skill ? { slug: skill.slug, body: skill.body } : null;
}

export function activeSkillSection(text: string): string {
  const s = requestedSkill(text);
  return s ? `\n\n## Active skill (requested by the user: /${s.slug})\nThe leading /${s.slug} in the user's latest message is not a CLI command: it selects this skill, so never say the command does not exist. Follow the skill for that message; if it needs input the user did not give, ask for it.\n\n${s.body}` : "";
}
