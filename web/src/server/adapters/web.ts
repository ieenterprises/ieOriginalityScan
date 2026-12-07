// Web search: DuckDuckGo (keyless, on by default), SearXNG (self-hosted or JSON-enabled instance, keyless & uncapped),
// Tavily (free plan without a card), Brave (optional, metered), Jina, and Google Programmable Search.
import "server-only";
import { parseHTML } from "linkedom";
import { config } from "../config";
import { get, getJson, getText, HttpError, stripTags } from "../http";
import { readable } from "../readable";
import { safeFetch } from "../safeFetch";
import type { Adapter, NormalizedResult } from "./types";

const enc = encodeURIComponent;

/** Readable text of a result page, through the SSRF-safe fetcher. Snippets alone rarely contain a whole copied passage. */
async function pageText(url: string) {
  try {
    const r = await safeFetch(url);
    if (!/html|xml/.test(r.contentType)) return undefined;
    return readable(r.body.toString("utf8"), r.url).text.slice(0, 200_000) || undefined;
  } catch { return undefined; }
}

/** Unwrap DuckDuckGo's `//duckduckgo.com/l/?uddg=<encoded>` redirect links into the target http(s) URL. */
export function unwrapDdgUrl(href: string): string | undefined {
  const raw = href.startsWith("//") ? `https:${href}` : href;
  try {
    const u = new URL(raw, "https://html.duckduckgo.com");
    if (u.hostname.endsWith("duckduckgo.com")) {
      if (u.pathname === "/y.js") return undefined; // sponsored link
      const target = u.searchParams.get("uddg");
      if (!target) return undefined;
      const dest = new URL(target);
      return dest.protocol === "http:" || dest.protocol === "https:" ? dest.href : undefined;
    }
    return u.protocol === "http:" || u.protocol === "https:" ? u.href : undefined;
  } catch { return undefined; }
}

/**
 * DuckDuckGo (keyless, enabled by default). Queries the lightweight HTML endpoint politely and fetches readable page
 * text for top matches. If DuckDuckGo responds with HTTP 202 (automated-traffic rate-limit), falls back to the public
 * Instant Answer JSON API rather than attempting to bypass any challenge, and surfaces HTTP 429 when rate-limited.
 */
export const duckduckgo: Adapter = {
  id: "duckduckgo", label: "DuckDuckGo (keyless)", group: "web",
  missing: () => (config.duckduckgo ? null : "turned off in Settings (DUCKDUCKGO_ENABLED)"),
  minIntervalMs: 1500, maxQueries: 4,
  async search(query, { signal }) {
    const res = await get(`https://html.duckduckgo.com/html/?q=${enc(`"${query}"`)}`, {
      signal, headers: { Accept: "text/html,application/xhtml+xml" },
    });
    if (res.status === 202) {
      type Topic = { Text?: string; FirstURL?: string; Topics?: Topic[] };
      type Instant = { Heading?: string; AbstractText?: string; AbstractURL?: string; Results?: Topic[]; RelatedTopics?: Topic[] };
      const ia = await getJson<Instant>(`https://api.duckduckgo.com/?q=${enc(query)}&format=json&no_html=1&skip_disambig=1`, { signal });
      const items: { title: string; url: string; snippet: string }[] = [];
      if (ia.AbstractURL && ia.AbstractText)
        items.push({ title: ia.Heading || ia.AbstractURL, url: ia.AbstractURL, snippet: stripTags(ia.AbstractText) });
      const topics = [...(ia.Results ?? []), ...(ia.RelatedTopics ?? []).flatMap((t) => t.Topics ?? [t])];
      for (const t of topics) {
        if (items.length >= 3) break;
        if (t.FirstURL && t.Text && !t.FirstURL.includes("duckduckgo.com"))
          items.push({ title: stripTags(t.Text).slice(0, 90), url: t.FirstURL, snippet: stripTags(t.Text) });
      }
      if (!items.length) throw new HttpError(429, "DuckDuckGo rate-limited automated requests (HTTP 202)");
      return Promise.all(items.map(async (h, i): Promise<NormalizedResult> => ({
        title: h.title, snippet: h.snippet, url: h.url, authors: [], source: "duckduckgo",
        text: (i === 0 ? await pageText(h.url) : undefined) ?? h.snippet,
      })));
    }
    const html = await res.text();
    const { document } = parseHTML(html);
    const hits: { title: string; url: string; snippet: string }[] = [];
    for (const el of document.querySelectorAll(".result")) {
      if (hits.length >= 3) break;
      if (el.classList?.contains("result--ad")) continue;
      const a = el.querySelector("a.result__a");
      const url = a?.getAttribute("href") ? unwrapDdgUrl(a.getAttribute("href")!) : undefined;
      if (!url) continue;
      const title = (a?.textContent ?? "").replace(/\s+/g, " ").trim() || url;
      const snippet = (el.querySelector(".result__snippet")?.textContent ?? "").replace(/\s+/g, " ").trim();
      hits.push({ title, url, snippet });
    }
    return Promise.all(hits.map(async (h, i): Promise<NormalizedResult> => ({
      title: h.title, snippet: h.snippet, url: h.url, authors: [], source: "duckduckgo",
      text: (i < 2 ? await pageText(h.url) : undefined) ?? (h.snippet || undefined),
    })));
  },
};

/**
 * SearXNG (keyless, no monthly caps). Queries a self-hosted or JSON-enabled SearXNG instance (`/search?format=json`)
 * and extracts full readable text from the top result pages via the SSRF-safe fetcher.
 */
export const searxng: Adapter = {
  id: "searxng", label: "SearXNG (web search)", group: "web",
  missing: () => (config.searxngUrl ? null : "needs SEARXNG_URL (self-hosted or JSON-enabled SearXNG instance)"),
  minIntervalMs: 300,
  async search(query, { signal }) {
    type Hit = { title?: string; url?: string; content?: string; author?: string; publishedDate?: string };
    let j: { results?: Hit[] };
    try {
      j = await getJson<{ results?: Hit[] }>(`${config.searxngUrl}/search?q=${enc(`"${query}"`)}&format=json`, { signal, timeoutMs: 12_000 });
    } catch (e) {
      if (e instanceof HttpError && e.status === 403)
        throw new HttpError(403, "SearXNG refused JSON format (HTTP 403) — enable 'json' under search.formats in SearXNG settings.yml");
      throw e;
    }
    const hits = (j.results ?? []).filter((h): h is Hit & { url: string } => typeof h.url === "string" && /^https?:\/\//i.test(h.url)).slice(0, 3);
    return Promise.all(hits.map(async (h, i): Promise<NormalizedResult> => {
      const snippet = stripTags(h.content);
      const year = Number(h.publishedDate?.slice(0, 4)) || undefined;
      return {
        title: stripTags(h.title) || h.url, snippet, url: h.url,
        authors: h.author ? [h.author.trim()].filter(Boolean) : [],
        year, source: "searxng",
        text: (i < 2 ? await pageText(h.url) : undefined) ?? (snippet || undefined),
      };
    }));
  },
};

/**
 * Tavily: the default web search. Works out of the box via `X-Tavily-Access-Mode: keyless` (rate-limited, un-metered),
 * and automatically upgrades to authenticated mode (`Authorization: Bearer ...`, 1,000 free credits/month, no card)
 * whenever `TAVILY_API_KEY` is set. `include_raw_content` returns cleaned page text directly.
 */
export const tavily: Adapter = {
  id: "tavily", label: "Tavily (web search)", group: "web",
  missing: () => null,
  minIntervalMs: 300, metered: "tavily", isMetered: () => Boolean(config.tavilyKey), cost: 1,
  async search(query, { signal }) {
    type R = { results?: { title: string; url: string; content?: string; raw_content?: string | null }[] };
    const authHeaders: Record<string, string> = config.tavilyKey
      ? { Authorization: `Bearer ${config.tavilyKey}` }
      : { "X-Tavily-Access-Mode": "keyless" };
    const j = await getJson<R>("https://api.tavily.com/search", {
      signal, headers: { ...authHeaders, "Content-Type": "application/json" },
      init: { method: "POST", body: JSON.stringify({ query: `"${query}"`, search_depth: "basic", max_results: 3, include_raw_content: "text" }) },
    });
    const hits = j.results ?? [];
    return Promise.all(hits.map(async (h, i): Promise<NormalizedResult> => ({
      title: h.title || h.url, snippet: h.content ?? "", url: h.url, authors: [], source: "tavily",
      text: h.raw_content?.slice(0, 200_000) || (i === 0 ? await pageText(h.url) : undefined) || h.content || undefined,
    })));
  },
};

/**
 * Brave Search. Off unless BRAVE_API_KEY is set: a card is required and use beyond the monthly free credit is billed,
 * so every call spends from BRAVE_MONTHLY_QUERY_CAP first. Brave's terms forbid storing Search Results beyond transient
 * use, so its results are never cached.
 */
export const brave: Adapter = {
  id: "brave", label: "Brave Search", group: "web",
  missing: () => (config.braveKey ? null : "needs BRAVE_API_KEY"),
  minIntervalMs: 1100, // stays inside the lowest plan's per-second limit
  metered: "brave", cost: 1, noCache: true,
  async search(query, { signal }) {
    type R = { web?: { results?: { title: string; url: string; description?: string; extra_snippets?: string[]; age?: string }[] } };
    const j = await getJson<R>(`https://api.search.brave.com/res/v1/web/search?q=${enc(`"${query}"`)}&count=3&extra_snippets=true`,
      { signal, headers: { "X-Subscription-Token": config.braveKey! } });
    const hits = j.web?.results ?? [];
    return Promise.all(hits.map(async (h, i): Promise<NormalizedResult> => {
      const snippet = [h.description, ...(h.extra_snippets ?? [])].filter(Boolean).join(" … ").replace(/<[^>]+>/g, "");
      return { title: h.title.replace(/<[^>]+>/g, ""), snippet, url: h.url, authors: [], source: "brave",
        text: (i === 0 ? await pageText(h.url) : undefined) ?? snippet };
    }));
  },
};

export const jina: Adapter = {
  id: "jina", label: "Jina Search", group: "web",
  missing: () => (config.jinaKey ? null : "needs JINA_API_KEY"),
  minIntervalMs: 700,
  async search(query, { signal }) {
    type R = { data?: { title?: string; url?: string; description?: string; content?: string }[] };
    const j = await getJson<R>(`https://s.jina.ai/?q=${enc(`"${query}"`)}`, { signal, timeoutMs: 20_000, headers: { Authorization: `Bearer ${config.jinaKey}` } });
    return (j.data ?? []).slice(0, 3).map((d) => ({
      title: d.title ?? d.url ?? "Untitled", snippet: d.description ?? (d.content ?? "").slice(0, 300), url: d.url, authors: [],
      source: "jina" as const, text: d.content?.slice(0, 200_000) || undefined,
    }));
  },
};

export const google: Adapter = {
  id: "google", label: "Google Programmable Search", group: "web",
  missing: () => (config.googleKey && config.googleCx ? null : "needs GOOGLE_API_KEY and GOOGLE_CSE_ID (closed to new customers; ends 2027-01-01)"),
  minIntervalMs: 200,
  async search(query, { signal }) {
    type R = { items?: { title: string; link: string; snippet?: string }[] };
    const j = await getJson<R>(`https://www.googleapis.com/customsearch/v1?key=${enc(config.googleKey!)}&cx=${enc(config.googleCx!)}&num=3&q=${enc(`"${query}"`)}`, { signal });
    return Promise.all((j.items ?? []).map(async (h, i): Promise<NormalizedResult> => ({
      title: h.title, snippet: h.snippet ?? "", url: h.link, authors: [], source: "google",
      text: (i === 0 ? await pageText(h.link) : undefined) ?? h.snippet,
    })));
  },
};

/** GitHub: public repositories and their README documentation (keyless, 10 req/min). */
export const github: Adapter = {
  id: "github", label: "GitHub (repos & docs)", group: "web", missing: () => null, minIntervalMs: 1200, maxQueries: 4,
  async search(query, { signal }) {
    type Repo = { full_name: string; html_url: string; description?: string; default_branch?: string; owner?: { login?: string } };
    const j = await getJson<{ items?: Repo[] }>(
      `https://api.github.com/search/repositories?q=${enc(query)}&per_page=3`,
      { signal, headers: { Accept: "application/vnd.github+json" } },
    );
    const hits = j.items ?? [];
    return Promise.all(hits.map(async (r, i): Promise<NormalizedResult> => {
      const desc = stripTags(r.description ?? "");
      let readme: string | undefined;
      if (i < 2) {
        const branch = r.default_branch || "HEAD";
        try { readme = (await getText(`https://raw.githubusercontent.com/${r.full_name}/${enc(branch)}/README.md`, { signal, timeoutMs: 6000 })).slice(0, 120_000) || undefined; }
        catch { /* no README.md */ }
      }
      return {
        title: r.full_name, snippet: desc || r.html_url, url: r.html_url,
        authors: r.owner?.login ? [r.owner.login] : [], source: "github",
        text: readme ? `${desc}\n\n${readme}`.trim() : desc || undefined,
      };
    }));
  },
};

/** Stack Overflow: public Q&A, technical explanations and code examples (keyless). */
export const stackoverflow: Adapter = {
  id: "stackoverflow", label: "Stack Overflow", group: "web", missing: () => null, minIntervalMs: 500, maxQueries: 4,
  async search(query, { signal }) {
    type Item = { title?: string; body?: string; link?: string; creation_date?: number; owner?: { display_name?: string } };
    const j = await getJson<{ items?: Item[] }>(
      `https://api.stackexchange.com/2.3/search/advanced?order=desc&sort=relevance&q=${enc(query)}&site=stackoverflow&pagesize=3&filter=withbody`,
      { signal },
    );
    return (j.items ?? []).map((x): NormalizedResult => {
      const body = stripTags(x.body);
      return {
        title: stripTags(x.title) || x.link || "Stack Overflow", snippet: body.slice(0, 300),
        url: x.link, authors: x.owner?.display_name ? [stripTags(x.owner.display_name)] : [],
        year: x.creation_date ? new Date(x.creation_date * 1000).getUTCFullYear() : undefined,
        source: "stackoverflow", text: body || undefined,
      };
    });
  },
};
