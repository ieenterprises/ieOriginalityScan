// MediaWiki Action API adapters (Wikipedia, Wikibooks, Wikisource, Wikiversity).
// Content is CC BY-SA: results keep their page URL for attribution.
import "server-only";
import { getJson, stripTags } from "../http";
import type { Adapter, NormalizedResult, SourceId } from "./types";

type Search = { query?: { search?: { title: string; snippet: string }[] } };
type Pages = { query?: { pages?: { title: string; fullurl?: string; extract?: string; missing?: boolean }[] } };

function mediawiki(id: SourceId, label: string, host: string, authors: string[]): Adapter {
  const api = `https://${host}/w/api.php`;
  return {
    id,
    label,
    group: "web",
    missing: () => null,
    minIntervalMs: 200,
    async search(query, { signal }) {
      const s = await getJson<Search>(`${api}?action=query&list=search&srsearch=${encodeURIComponent(`"${query}"`)}&srlimit=2&format=json&formatversion=2`, { signal });
      const hits = s.query?.search ?? [];
      const out: NormalizedResult[] = [];
      for (const h of hits) { // full article text for matching (one page per request, as the API requires for full extracts)
        const p = await getJson<Pages>(`${api}?action=query&prop=extracts|info&inprop=url&explaintext=1&titles=${encodeURIComponent(h.title)}&format=json&formatversion=2`, { signal });
        const page = p.query?.pages?.[0];
        if (!page || page.missing) continue;
        out.push({ title: page.title, snippet: stripTags(h.snippet), url: page.fullurl, authors, source: id, text: page.extract?.slice(0, 200_000) });
      }
      return out;
    },
  };
}

export function wikipedia(lang: "en" | "ko"): Adapter {
  return mediawiki(
    lang === "en" ? "wikipedia" : "wikipedia-ko",
    lang === "en" ? "Wikipedia" : "Wikipedia (Korean)",
    `${lang}.wikipedia.org`,
    ["Wikipedia contributors"],
  );
}

export const wikibooks = mediawiki("wikibooks", "Wikibooks", "en.wikibooks.org", ["Wikibooks contributors"]);
export const wikisource = mediawiki("wikisource", "Wikisource", "en.wikisource.org", ["Wikisource contributors"]);
export const wikiversity = mediawiki("wikiversity", "Wikiversity", "en.wikiversity.org", ["Wikiversity contributors"]);
