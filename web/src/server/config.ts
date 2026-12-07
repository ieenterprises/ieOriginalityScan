// Server-only configuration. Keys are read from the environment and never sent to the browser.
// Getters, so values saved from the Settings page apply without a restart.
import "server-only";
import { copyleaks } from "./paid/copyleaks";

const env = (k: string) => process.env[k]?.trim() || undefined;
const withHttp = (u?: string) => (u && !/^https?:\/\//i.test(u) ? `http://${u}` : u)?.replace(/\/$/, "");

export const config = {
  get userAgent() { return env("HTTP_USER_AGENT") ?? `ieOriginalityScan/1.0 (+https://github.com/ieenterprises/ieOriginalityScan; contact: ${env("CONTACT_EMAIL") ?? "unknown"})`; },
  get contactEmail() { return env("CONTACT_EMAIL"); },
  get crossrefMailto() { return env("CROSSREF_MAILTO") ?? env("CONTACT_EMAIL"); },
  get openalexMailto() { return env("OPENALEX_MAILTO") ?? env("CONTACT_EMAIL"); },
  get unpaywallEmail() { return env("UNPAYWALL_EMAIL"); },
  get duckduckgo() { const v = env("DUCKDUCKGO_ENABLED")?.toLowerCase(); return v !== "false" && v !== "off"; },
  get searxngUrl() { return withHttp(env("SEARXNG_URL")); },
  get tavilyKey() { return env("TAVILY_API_KEY"); },
  get braveKey() { return env("BRAVE_API_KEY"); },
  get jinaKey() { return env("JINA_API_KEY"); },
  get coreKey() { return env("CORE_API_KEY"); },
  get semanticScholarKey() { return env("SEMANTIC_SCHOLAR_API_KEY"); },
  get baseEnabled() { const v = env("BASE_ENABLED")?.toLowerCase(); return v === "true" || v === "on"; },
  get googleKey() { return env("GOOGLE_API_KEY"); },
  get googleCx() { return env("GOOGLE_CSE_ID"); },
  get googleBooksKey() { return env("GOOGLE_BOOKS_API_KEY") ?? env("GOOGLE_API_KEY"); },
  get libreTranslateUrl() { return withHttp(env("LIBRETRANSLATE_URL")); },
  get libreTranslateKey() { return env("LIBRETRANSLATE_API_KEY"); },
  get aiProvider() { return (env("AI_PROVIDER") ?? "ollama") as "anthropic" | "ollama" | "gateway"; }, // free local model unless switched
  /** An OpenAI-compatible free-model gateway (FreeLLMAPI, OmniRoute, or an https:// cloud free tier). */
  get gatewayUrl() { return withHttp(env("GATEWAY_BASE_URL")); },
  get gatewayKey() { return env("GATEWAY_API_KEY"); },
  get gatewayModel() { return env("GATEWAY_MODEL") ?? "auto"; },
  /** Your Zotero library (personal key): import references and the full text Zotero indexed from your PDFs. */
  get zoteroUserId() { return env("ZOTERO_USER_ID"); },
  get zoteroKey() { return env("ZOTERO_API_KEY"); },
  get anthropicKey() { return env("ANTHROPIC_API_KEY"); },
  get anthropicModel() { return env("ANTHROPIC_MODEL") ?? "claude-opus-5-5"; },
  get ollamaUrl() { return withHttp(env("OLLAMA_BASE_URL")) ?? "http://localhost:11434"; },
  get ollamaModel() { return env("OLLAMA_MODEL") ?? "qwen2.5:7b"; }, // Qwen2.5 7B Instruct, Apache-2.0 (kept facts best in tests)
  get aiLikelihood() { return env("ENABLE_AI_LIKELIHOOD") === "true"; },
  get languageTool() { return env("ENABLE_LANGUAGETOOL") === "true"; },
  get languageToolUrl() { return env("LANGUAGETOOL_URL") ?? "http://localhost:8010"; },
  get copyleaksEmail() { return env("COPYLEAKS_EMAIL"); },
  get copyleaksKey() { return env("COPYLEAKS_KEY"); },
  get copyleaksSandbox() { return env("COPYLEAKS_SANDBOX") === "true"; },
  /** Public address Copyleaks can reach for its webhook (an ngrok tunnel locally); Vercel's production URL by default. */
  get publicBaseUrl() {
    const v = env("PUBLIC_BASE_URL") ?? (env("VERCEL_PROJECT_PRODUCTION_URL") ? `https://${env("VERCEL_PROJECT_PRODUCTION_URL")}` : undefined);
    return v?.replace(/\/$/, "");
  },
  /** Monthly caps for metered APIs; calls stop when reached (see usage.ts). */
  get caps() {
    const n = (k: string, d: number) => { const v = Number(env(k)); return Number.isFinite(v) && v >= 0 ? v : d; };
    return { tavily: n("TAVILY_MONTHLY_CREDIT_CAP", 900), brave: n("BRAVE_MONTHLY_QUERY_CAP", 800),
      anthropic: n("ANTHROPIC_MONTHLY_REQUEST_CAP", 500), copyleaks: n("COPYLEAKS_MONTHLY_SCAN_CAP", 20), gateway: n("GATEWAY_MONTHLY_REQUEST_CAP", 1000) };
  },
  get maxQueries() { return Math.max(1, Math.min(40, Number(env("SEARCH_MAX_QUERIES") ?? 8) || 8)); },
};

/** What the browser may know: which features are available, never the keys themselves. */
export function publicConfig() {
  return {
    aiLikelihood: config.aiLikelihood,
    languageTool: config.languageTool,
    maxQueries: config.maxQueries,
    paid: { label: copyleaks.label, missing: copyleaks.missing(), sandbox: config.copyleaksSandbox },
    translate: !!config.libreTranslateUrl,
  };
}

/** Strip anything that looks like a secret before it reaches a log line. */
export function redact(s: string) {
  let out = s;
  for (const v of [config.tavilyKey, config.braveKey, config.jinaKey, config.coreKey, config.semanticScholarKey, config.googleKey, config.anthropicKey, config.copyleaksKey, config.googleBooksKey, config.libreTranslateKey, config.gatewayKey, config.zoteroKey])
    if (v) out = out.split(v).join("[redacted]");
  return out.replace(/(api[_-]?key|token|key|authorization)=([^&\s]+)/gi, "$1=[redacted]");
}
