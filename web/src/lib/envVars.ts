// The server settings shown on the Settings page. Names and help text only: values stay on the server.
export interface EnvVar {
  key: string;
  label: string;
  group: string;
  help: string;
  secret?: boolean; // never sent back to the browser, only "set" / "not set"
  kind?: "text" | "bool" | "select" | "number";
  options?: string[];
  placeholder?: string;
  link?: string;
}

export const ENV_VARS: EnvVar[] = [
  { key: "CONTACT_EMAIL", group: "Contact", label: "Contact email", placeholder: "you@university.edu",
    help: "Sent to Wikipedia, Crossref and OpenAlex as polite-use contact. Without it they rate-limit sooner." },
  { key: "UNPAYWALL_EMAIL", group: "Contact", label: "Unpaywall email", placeholder: "you@university.edu",
    help: "Needed for open-access links by DOI. Must be a real address." },

  { key: "DUCKDUCKGO_ENABLED", group: "Web search", label: "DuckDuckGo web search (keyless, free)", kind: "select", options: ["on", "off"],
    help: "On by default: keyless web search with no API key or monthly cap. Falls back to DuckDuckGo Instant Answers if rate-limited." },
  { key: "SEARXNG_URL", group: "Web search", label: "SearXNG server (keyless, unlimited)", placeholder: "http://localhost:8080", link: "https://docs.searxng.org/",
    help: "Free, uncapped metasearch across Google, Bing, DuckDuckGo and more. Run locally with Docker (enable json under search.formats in settings.yml) or enter a JSON-enabled SearXNG URL." },
  { key: "TAVILY_API_KEY", group: "Web search", label: "Tavily API key (optional — works keyless by default)", secret: true, link: "https://www.tavily.com/",
    help: "Active out of the box in keyless mode (rate-limited). Add a free Tavily key (1,000 credits/month, no card) for higher limits; searches stop at the cap." },
  { key: "TAVILY_MONTHLY_CREDIT_CAP", group: "Web search", label: "Tavily monthly cap (credits)", kind: "number", placeholder: "900",
    help: "ieOriginalityScan stops calling Tavily at this many keyed credits per month." },
  { key: "JINA_API_KEY", group: "Web search", label: "Jina API key (free starter tokens, no card)", secret: true, link: "https://jina.ai/reader/",
    help: "Optional free fallback web search (10M free starter tokens on jina.ai without creating an account)." },
  { key: "GOOGLE_BOOKS_API_KEY", group: "Web search", label: "Google Books API key (free daily quota)", secret: true, link: "https://console.cloud.google.com/apis/library/books.googleapis.com",
    help: "Free. Searches inside millions of books for your phrases." },

  { key: "SEMANTIC_SCHOLAR_API_KEY", group: "Publications", label: "Semantic Scholar API key (free)", secret: true, link: "https://www.semanticscholar.org/product/api",
    help: "Free academic key. Without a key, Semantic Scholar shares a smaller rate limit." },
  { key: "CORE_API_KEY", group: "Publications", label: "CORE API key (free)", secret: true, link: "https://core.ac.uk/services/api",
    help: "Free. Needed to search CORE's open-access papers: without it CORE refuses requests." },
  { key: "BASE_ENABLED", group: "Publications", label: "BASE academic search (free IP approval)", kind: "select", options: ["off", "on"], link: "https://www.base-search.net/about/en/about_develop.php",
    help: "350M+ academic documents. Free, but requires registering your server IP with Bielefeld University before turning on." },

  { key: "AI_PROVIDER", group: "Rewrite (AI suggestions — free)", label: "Provider", kind: "select", options: ["ollama", "gateway"],
    help: "ollama (default): a free model on your own computer, text stays here. gateway: a free-model gateway (FreeLLMAPI, OmniRoute, Groq free tier, or Gemini free tier)." },
  { key: "OLLAMA_BASE_URL", group: "Rewrite (AI suggestions — free)", label: "Ollama server", placeholder: "http://localhost:11434",
    help: "Free, runs on your own computer." },
  { key: "OLLAMA_MODEL", group: "Rewrite (AI suggestions — free)", label: "Ollama model", placeholder: "qwen2.5:7b",
    help: "Default qwen2.5:7b (Alibaba Qwen, Apache-2.0, ~4.7 GB): it kept facts best in our tests. Install Ollama, then run: ollama pull qwen2.5:7b. Smaller models such as phi4-mini are faster." },
  { key: "GATEWAY_BASE_URL", group: "Rewrite (AI suggestions — free)", label: "Gateway address", placeholder: "http://localhost:3001/v1", link: "https://github.com/tashfeenahmed/freellmapi",
    help: "Only used when Provider is gateway. FreeLLMAPI: http://localhost:3001/v1, OmniRoute: http://localhost:20128/v1, or Groq/Gemini OpenAI-compatible /v1 endpoint." },
  { key: "GATEWAY_API_KEY", group: "Rewrite (AI suggestions — free)", label: "Gateway key (free provider)", secret: true,
    help: "Your FreeLLMAPI, OmniRoute, or free-tier OpenAI-compatible key." },
  { key: "GATEWAY_MODEL", group: "Rewrite (AI suggestions — free)", label: "Gateway model", placeholder: "auto",
    help: "Default auto (the gateway picks), or pin a model such as llama-3.3-70b-versatile or gemini-2.5-flash." },
  { key: "GATEWAY_MONTHLY_REQUEST_CAP", group: "Rewrite (AI suggestions — free)", label: "Gateway monthly cap (requests)", kind: "number", placeholder: "1000",
    help: "ieOriginalityScan stops calling the gateway at this many Rewrite requests per month." },

  { key: "ZOTERO_USER_ID", group: "My library (Zotero)", label: "Zotero user ID", placeholder: "1234567", link: "https://www.zotero.org/settings/keys",
    help: "Shown as \"Your user ID for use in API calls\" on zotero.org/settings/keys. Only works when ieOriginalityScan runs on your own computer." },
  { key: "ZOTERO_API_KEY", group: "My library (Zotero)", label: "Zotero API key", secret: true, link: "https://www.zotero.org/settings/keys/new",
    help: "Create a free private key with \"Allow library access\" (read-only is enough). Used to import your references and the full text Zotero indexed from your PDFs." },

  { key: "LIBRETRANSLATE_URL", group: "Translation (documents not in English)", label: "Self-hosted LibreTranslate server (free)", placeholder: "http://localhost:5000",
    help: "Translates your search phrases into English so a document in another language is also checked against English sources. Run LibreTranslate locally for free.",
    link: "https://github.com/LibreTranslate/LibreTranslate" },

  { key: "ENABLE_AI_LIKELIHOOD", group: "Optional checks", label: "AI indicator", kind: "bool",
    help: "Shows an AI-likelihood estimate (runs locally in your browser). Unreliable by nature: a signal, never proof." },
  { key: "ENABLE_LANGUAGETOOL", group: "Optional checks", label: "LanguageTool second opinion", kind: "bool",
    help: "Needs your own local LanguageTool server." },
  { key: "LANGUAGETOOL_URL", group: "Optional checks", label: "LanguageTool server", placeholder: "http://localhost:8010", help: "" },
  { key: "SEARCH_MAX_QUERIES", group: "Optional checks", label: "Passages searched per run", kind: "number", placeholder: "8",
    help: "More finds more sources in long documents but takes longer (1–40)." },
];
