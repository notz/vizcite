import "server-only";
import type { McpTool } from "../types";
import { accountTools } from "./account";
import { contextTools } from "./context";
import { aiVisibilityTools } from "./ai-visibility";
import { aiInsightTools } from "./ai-insights";
import { taskTools } from "./tasks";
import { seoResearchTools } from "./seo-research";
import { seoTrackingTools } from "./seo-tracking";
import { auditTools } from "./audit";
import { analyticsTools } from "./analytics";
import { researchTools } from "./research";
import { optimizeTools } from "./optimize";
import { reportsTools } from "./reports";
import { reportScheduleTools } from "./report-schedules";
import { portfolioTools } from "./portfolio";
import { cmsTools } from "./cms";
import { trafficTools } from "./traffic";
import { alertTools } from "./alerts";
import { knowledgeTools } from "./knowledge";
import { skillsTools } from "./skills";

/**
 * MCP tool registry. Each domain lives in its own file (`tools/<domain>.ts`) exporting an array
 * of `defineTool(...)` entries — add a domain by importing it and adding a group here.
 */
export const MCP_TOOL_GROUPS: { id: string; label: string; tools: McpTool[] }[] = (
  [
    { id: "account", label: "Account & projects", tools: accountTools },
    { id: "context", label: "Project context", tools: contextTools },
    { id: "ai-visibility", label: "AI visibility", tools: aiVisibilityTools },
    { id: "ai-insights", label: "AI insights (sentiment, shopping, ads)", tools: aiInsightTools },
    { id: "tasks", label: "Optimization tasks", tools: taskTools },
    { id: "seo-research", label: "Keywords, SERP, domains & backlinks", tools: seoResearchTools },
    { id: "seo-tracking", label: "Rank tracking & local SEO", tools: seoTrackingTools },
    { id: "audit", label: "Site audit & crawlability", tools: auditTools },
    { id: "analytics", label: "Search Console & Google Analytics", tools: analyticsTools },
    { id: "research", label: "AI research", tools: researchTools },
    { id: "optimize", label: "Content, fact check & attribution", tools: optimizeTools },
    { id: "reports", label: "Reports", tools: [...reportsTools, ...reportScheduleTools] },
    { id: "portfolio", label: "Agency portfolio", tools: portfolioTools },
    { id: "cms", label: "CMS site edits", tools: cmsTools },
    { id: "traffic", label: "AI traffic & AI bots", tools: trafficTools },
    { id: "alerts", label: "Alerts", tools: alertTools },
    { id: "knowledge", label: "Brand knowledge & schema markup", tools: knowledgeTools },
    { id: "skills", label: "Skills", tools: skillsTools },
  ] as unknown as { id: string; label: string; tools: McpTool[] }[]
).filter((g) => g.tools.length > 0);

export const MCP_TOOLS: McpTool[] = MCP_TOOL_GROUPS.flatMap((g) => g.tools);

/**
 * Tools the in-app chat must never offer or run, in-process and over its short-lived session key
 * (local agent): the model reads untrusted page / audit text, so tools that send data out
 * (schedule, share) or destroy / overwrite shared records need a human click in the UI instead.
 */
const CHAT_BLOCKED_TOOLS = new Set(["schedule_report", "share_report", "save_report_template"]);
export const isChatBlockedTool = (name: string): boolean => name.startsWith("delete_") || CHAT_BLOCKED_TOOLS.has(name);

/**
 * Tools that can incur cost — DataForSEO calls, AI generation (LLM API fallback) or AI tracking
 * runs. They additionally require the credential's "spend" scope (on top of `scope` and the role
 * permission). Kept as one explicit, auditable list; a unit test checks every name exists.
 */
export const SPEND_TOOL_NAMES = [
  // Project / prompt setup that starts AI tracking runs or LLM bootstrap
  "create_project",
  "add_prompts",
  "add_research_prompts_to_tracker",
  // DataForSEO keyword, SERP, domain and backlink research
  "research_keywords",
  "get_keyword_metrics",
  "get_serp_results",
  "get_domain_overview",
  "get_domain_keyword_suggestions",
  "get_ranked_keywords",
  "get_domain_top_pages",
  "find_serp_competitors",
  "get_backlinks_overview",
  "get_backlinks_profile",
  "get_referring_domains",
  "get_backlinks_top_pages",
  // Rank tracking (scheduled trackers and added keywords create recurring checks)
  "create_rank_tracker",
  "add_rank_tracking_keywords",
  "run_rank_tracker",
  // Local SEO (DataForSEO business data / Maps SERP)
  "search_local_businesses",
  "get_local_serp_results",
  "get_google_business_questions",
  "get_business_profile",
  "get_business_reviews",
  "get_business_updates",
  "get_local_rank_grid",
  // Audits (Lighthouse via DataForSEO). The AI crawlability check is free (plain HTTP fetches of the own site).
  "run_site_audit",
  // AI research and generation
  "run_brand_lookup",
  "run_prompt_explorer",
  "generate_prompt_research",
  "generate_content",
  "optimize_page_content",
  "run_fact_check",
  "generate_report",
  // JSON-LD generation (fetches the page and the homepage)
  "generate_schema_markup",
] as const;

const SPEND = new Set<string>(SPEND_TOOL_NAMES);
for (const t of MCP_TOOLS) if (SPEND.has(t.name)) t.spend = true;

const byName = new Map(MCP_TOOLS.map((t) => [t.name, t]));

export function getTool(name: string): McpTool | undefined {
  return byName.get(name);
}
