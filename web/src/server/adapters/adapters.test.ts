// Every adapter against mocked API responses: success, empty, server error, rate limit and timeout.
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
vi.mock("../safeFetch", () => ({
  safeFetch: async (url: string) => ({ url, contentType: "text/html", body: Buffer.from(`<html><head><title>Page</title></head><body><article><p>${"Full page text about photosynthesis. ".repeat(20)}</p></article></body></html>`) }),
}));

type Adapters = typeof import("./index");
let A: Adapters;

beforeAll(async () => {
  vi.stubEnv("BRAVE_API_KEY", "brave-test");
  vi.stubEnv("JINA_API_KEY", "jina-test");
  vi.stubEnv("GOOGLE_API_KEY", "g-test");
  vi.stubEnv("GOOGLE_CSE_ID", "cx-test");
  vi.stubEnv("UNPAYWALL_EMAIL", "real@uni.edu");
  vi.stubEnv("CORE_API_KEY", "core-test");
  vi.stubEnv("GOOGLE_BOOKS_API_KEY", "books-test");
  vi.stubEnv("TAVILY_API_KEY", "tvly-test");
  vi.stubEnv("SEARXNG_URL", "http://localhost:8080");
  vi.stubEnv("BASE_ENABLED", "on");
  A = await import("./index");
});
afterEach(() => vi.unstubAllGlobals());

const json = (b: unknown, status = 200, headers: Record<string, string> = {}) => new Response(JSON.stringify(b), { status, headers: { "content-type": "application/json", ...headers } });
const text = (b: string) => new Response(b, { status: 200 });

// Minimal fixtures in each API's real response shape (verified against the live APIs).
const FIX: Record<string, { ok: (url: string) => Response; empty: () => Response; expect: Record<string, unknown> }> = {
  wikipedia: {
    ok: (u) => u.includes("list=search")
      ? json({ query: { search: [{ title: "Photosynthesis", snippet: 'light <span class="searchmatch">energy</span>' }] } })
      : json({ query: { pages: [{ title: "Photosynthesis", fullurl: "https://en.wikipedia.org/wiki/Photosynthesis", extract: "Photosynthesis is a process." }] } }),
    empty: () => json({ query: { search: [] } }),
    expect: { title: "Photosynthesis", snippet: "light energy", url: "https://en.wikipedia.org/wiki/Photosynthesis", text: "Photosynthesis is a process." },
  },
  wikibooks: {
    ok: (u) => u.includes("list=search")
      ? json({ query: { search: [{ title: "PostgreSQL", snippet: "open-source <b>RDBMS</b>" }] } })
      : json({ query: { pages: [{ title: "PostgreSQL", fullurl: "https://en.wikibooks.org/wiki/PostgreSQL", extract: "PostgreSQL textbook text." }] } }),
    empty: () => json({ query: { search: [] } }),
    expect: { title: "PostgreSQL", snippet: "open-source RDBMS", url: "https://en.wikibooks.org/wiki/PostgreSQL", text: "PostgreSQL textbook text." },
  },
  wikisource: {
    ok: (u) => u.includes("list=search")
      ? json({ query: { search: [{ title: "The Republic", snippet: "Plato <b>dialogue</b>" }] } })
      : json({ query: { pages: [{ title: "The Republic", fullurl: "https://en.wikisource.org/wiki/The_Republic", extract: "Public domain text." }] } }),
    empty: () => json({ query: { search: [] } }),
    expect: { title: "The Republic", snippet: "Plato dialogue", url: "https://en.wikisource.org/wiki/The_Republic", text: "Public domain text." },
  },
  wikiversity: {
    ok: (u) => u.includes("list=search")
      ? json({ query: { search: [{ title: "Database Systems", snippet: "lecture <b>notes</b>" }] } })
      : json({ query: { pages: [{ title: "Database Systems", fullurl: "https://en.wikiversity.org/wiki/Database_Systems", extract: "University lecture notes." }] } }),
    empty: () => json({ query: { search: [] } }),
    expect: { title: "Database Systems", snippet: "lecture notes", url: "https://en.wikiversity.org/wiki/Database_Systems", text: "University lecture notes." },
  },
  crossref: {
    ok: () => json({ message: { items: [{ DOI: "10.1/x", title: ["A paper"], author: [{ given: "Ada", family: "Lovelace" }], issued: { "date-parts": [[2020, 1]] }, URL: "https://doi.org/10.1/x", abstract: "<jats:p>The abstract.</jats:p>" }] } }),
    empty: () => json({ message: { items: [] } }),
    expect: { title: "A paper", doi: "10.1/x", authors: ["Ada Lovelace"], year: 2020, text: "The abstract." },
  },
  openalex: {
    ok: () => json({ results: [{ display_name: "Work", doi: "https://doi.org/10.2/y", publication_year: 2015, abstract_inverted_index: { light: [0], harvesting: [1] }, authorships: [{ author: { display_name: "N. Nelson" } }], best_oa_location: { pdf_url: "https://oa/x.pdf" } }] }),
    empty: () => json({ results: [] }),
    expect: { title: "Work", doi: "10.2/y", year: 2015, text: "light harvesting", oaUrl: "https://oa/x.pdf", authors: ["N. Nelson"] },
  },
  semanticscholar: {
    ok: () => json({ data: [{ title: "S2 paper", abstract: "Abstract.", authors: [{ name: "B" }], year: 2019, externalIds: { DOI: "10.3/z" }, url: "https://s2/p", openAccessPdf: { url: "https://s2/p.pdf" } }] }),
    empty: () => json({ total: 0 }),
    expect: { title: "S2 paper", doi: "10.3/z", year: 2019, oaUrl: "https://s2/p.pdf" },
  },
  arxiv: {
    ok: () => text(`<?xml version="1.0"?><feed xmlns="http://www.w3.org/2005/Atom"><entry><id>http://arxiv.org/abs/2012.11864v2</id><published>2020-12-22T07:19:19Z</published><title>Coherent light
  harvesting</title><summary> The summary  text. </summary><author><name>S. Tomasi</name></author><author><name>D. Rouse</name></author><link href="http://arxiv.org/pdf/2012.11864v2" title="pdf"/></entry></feed>`),
    empty: () => text(`<?xml version="1.0"?><feed xmlns="http://www.w3.org/2005/Atom"><title>none</title></feed>`),
    expect: { title: "Coherent light harvesting", year: 2020, text: "The summary text.", authors: ["S. Tomasi", "D. Rouse"], oaUrl: "http://arxiv.org/pdf/2012.11864v2" },
  },
  core: {
    ok: () => json({ results: [{ title: "CORE work", abstract: "Abs.", fullText: "Full text body.", authors: [{ name: "C" }], yearPublished: 2000, doi: "10.4/w", downloadUrl: "https://core/dl.pdf", links: [{ type: "display", url: "https://core.ac.uk/works/1" }] }] }),
    empty: () => json({ results: [] }),
    expect: { title: "CORE work", text: "Full text body.", url: "https://core.ac.uk/works/1", year: 2000 },
  },
  datacite: {
    ok: () => json({ data: [{ id: "10.25432/thesis", type: "dois", attributes: { doi: "10.25432/thesis", publicationYear: 2021, titles: [{ title: "A thesis" }],
      descriptions: [{ descriptionType: "Other", description: "Note" }, { descriptionType: "Abstract", description: "Thesis <i>abstract</i>." }], creators: [{ name: "Negretto, Vittore" }] } }] }),
    empty: () => json({ data: [], meta: { total: 0 } }),
    expect: { title: "A thesis", doi: "10.25432/thesis", url: "https://doi.org/10.25432/thesis", year: 2021, text: "Thesis abstract.", authors: ["Negretto, Vittore"] },
  },
  pubmed: {
    ok: (u) => u.includes("esearch") ? json({ esearchresult: { idlist: ["42901363"] } }) : text(`<?xml version="1.0" ?><PubmedArticleSet><PubmedArticle><MedlineCitation Status="Publisher" Owner="NLM">
      <PMID Version="1">42901363</PMID><Article><Journal><JournalIssue><PubDate><Year>2026</Year></PubDate></JournalIssue></Journal>
      <ArticleTitle>CRISPR <i>in</i> plants.</ArticleTitle><ELocationID EIdType="pii">S1</ELocationID><ELocationID EIdType="doi" ValidYN="Y">10.6/crispr</ELocationID>
      <Abstract><AbstractText Label="BACKGROUND">First part.</AbstractText><AbstractText Label="RESULTS">Second part.</AbstractText></Abstract>
      <AuthorList><Author><LastName>Doudna</LastName><ForeName>Jennifer</ForeName></Author><Author><CollectiveName>CRISPR Group</CollectiveName></Author></AuthorList>
      </Article></MedlineCitation></PubmedArticle></PubmedArticleSet>`),
    empty: () => json({ esearchresult: { idlist: [] } }),
    expect: { title: "CRISPR in plants.", doi: "10.6/crispr", year: 2026, text: "First part. Second part.", authors: ["Jennifer Doudna", "CRISPR Group"], url: "https://pubmed.ncbi.nlm.nih.gov/42901363/" },
  },
  osf: {
    ok: () => json({ data: [{ "@id": "https://osf.io/uf3cn", title: [{ "@value": "Ego depletion" }], description: [{ "@value": "Preprint abstract." }],
      creator: [{ name: [{ "@value": "Roy Baumeister" }] }], dateCreated: [{ "@value": "2019-09-04" }], identifier: [{ "@value": "https://doi.org/10.31234/osf.io/uf3cn" }, { "@value": "https://osf.io/uf3cn" }] }] }),
    empty: () => json({ data: [] }),
    expect: { title: "Ego depletion", url: "https://osf.io/uf3cn", doi: "10.31234/osf.io/uf3cn", year: 2019, text: "Preprint abstract.", authors: ["Roy Baumeister"] },
  },
  inspire: {
    ok: () => json({ hits: { hits: [{ metadata: { control_number: 3184278, titles: [{ title: "Dark matter deficient galaxies" }], abstracts: [{ value: "Physics abstract." }],
      authors: [{ full_name: "Doe, J." }], dois: [{ value: "10.7/hep" }], publication_info: [{ year: 2026 }] } }] } }),
    empty: () => json({ hits: { hits: [] } }),
    expect: { title: "Dark matter deficient galaxies", url: "https://inspirehep.net/literature/3184278", doi: "10.7/hep", year: 2026, text: "Physics abstract.", authors: ["Doe, J."] },
  },
  googlebooks: {
    ok: () => json({ items: [{ id: "abc", volumeInfo: { title: "Pride and Prejudice", authors: ["Jane Austen"], publishedDate: "1813", infoLink: "https://books.google.com/books?id=abc" },
      searchInfo: { textSnippet: "It is a <b>truth universally acknowledged</b>, that a single man&#39;s fortune" } }] }),
    empty: () => json({ totalItems: 0 }),
    expect: { title: "Pride and Prejudice", authors: ["Jane Austen"], year: 1813, text: "It is a truth universally acknowledged, that a single man's fortune" },
  },
  poetrydb: {
    ok: () => json([{ title: "Because I could not stop for Death", author: "Emily Dickinson", lines: ["Because I could not stop for Death,", "He kindly stopped for me;"] }]),
    empty: () => json({ status: 404, reason: "Not found" }),
    expect: { title: "Because I could not stop for Death", authors: ["Emily Dickinson"], text: "Because I could not stop for Death,\nHe kindly stopped for me;" },
  },
  europepmc: {
    ok: () => json({ resultList: { result: [{ title: "PMC <i>title</i>", abstractText: "<b>Abs</b> text", doi: "10.5/v", authorString: "Vatkar AJ, Kale S.", pubYear: "2025" }] } }),
    empty: () => json({ resultList: { result: [] } }),
    expect: { title: "PMC title", text: "Abs text", authors: ["Vatkar AJ", "Kale S"], year: 2025, url: "https://doi.org/10.5/v" },
  },
  doaj: {
    ok: () => json({ results: [{ bibjson: { title: "DOAJ <b>Article</b>", abstract: "OA abstract.", year: "2025", author: [{ name: "A. Author" }], identifier: [{ type: "doi", id: "10.8/doaj" }], link: [{ type: "fulltext", url: "https://doaj.org/ft.pdf" }] } }] }),
    empty: () => json({ results: [] }),
    expect: { title: "DOAJ Article", doi: "10.8/doaj", text: "OA abstract.", authors: ["A. Author"], year: 2025, oaUrl: "https://doaj.org/ft.pdf" },
  },
  eric: {
    ok: () => json({ response: { docs: [{ id: "EJ123", title: "ERIC Study", author: ["Smith, J."], description: "Education abstract.", publicationdateyear: 2024 }] } }),
    empty: () => json({ response: { docs: [] } }),
    expect: { title: "ERIC Study", url: "https://eric.ed.gov/?id=EJ123", authors: ["Smith, J."], year: 2024, text: "Education abstract." },
  },
  zenodo: {
    ok: () => json({ hits: { hits: [{ doi: "10.5281/zenodo.1", links: { self_html: "https://zenodo.org/records/1" }, metadata: { title: "Zenodo Record", description: "<p>Record desc.</p>", publication_date: "2024-03-01", creators: [{ name: "Doe, J." }] } }] } }),
    empty: () => json({ hits: { hits: [] } }),
    expect: { title: "Zenodo Record", doi: "10.5281/zenodo.1", url: "https://zenodo.org/records/1", year: 2024, text: "Record desc.", authors: ["Doe, J."] },
  },
  plos: {
    ok: () => json({ response: { docs: [{ id: "10.1371/journal.pone.0001", title_display: "PLOS Paper", abstract: ["Full abstract."], author_display: ["L. Lee"], publication_date: "2023-06-01T00:00:00Z" }] } }),
    empty: () => json({ response: { docs: [] } }),
    expect: { title: "PLOS Paper", doi: "10.1371/journal.pone.0001", year: 2023, text: "Full abstract.", authors: ["L. Lee"] },
  },
  hal: {
    ok: () => json({ response: { docs: [{ title_s: ["HAL Thesis"], abstract_s: ["HAL abstract."], uri_s: "https://hal.science/hal-1", authFullName_s: ["M. Dupont"], producedDateY_i: 2022, doiId_s: "10.9/hal", fileMain_s: "https://hal.science/hal-1/document" }] } }),
    empty: () => json({ response: { docs: [] } }),
    expect: { title: "HAL Thesis", url: "https://hal.science/hal-1", doi: "10.9/hal", year: 2022, text: "HAL abstract.", oaUrl: "https://hal.science/hal-1/document" },
  },
  openaire: {
    ok: () => json({ response: { results: { result: [{ metadata: { "oaf:entity": { "oaf:result": { title: { $: "OpenAIRE Paper" }, description: { $: "EU repo abstract." }, creator: [{ $: "K. Novak" }], dateofacceptance: { $: "2025-01-15" }, pid: { "@classid": "doi", $: "10.10/oa" } } } } }] } } }),
    empty: () => json({ response: { results: null } }),
    expect: { title: "OpenAIRE Paper", doi: "10.10/oa", url: "https://doi.org/10.10/oa", year: 2025, text: "EU repo abstract.", authors: ["K. Novak"] },
  },
  base: {
    ok: () => json({ response: { docs: [{ dctitle: "BASE Thesis", dcdescription: "Thesis summary.", dccreator: ["H. Weber"], dcyear: 2021, dclink: "https://base-search.net/1", dcidentifier: ["10.1234/base"] }] } }),
    empty: () => json({ response: { docs: [] } }),
    expect: { title: "BASE Thesis", doi: "10.1234/base", url: "https://base-search.net/1", year: 2021, text: "Thesis summary.", authors: ["H. Weber"] },
  },
  archiveorg: {
    ok: () => json({ response: { docs: [{ identifier: "pg-book-1", title: "Archive Book", creator: "A. Writer", year: "2020", description: "Digitized book description." }] } }),
    empty: () => json({ response: { docs: [] } }),
    expect: { title: "Archive Book", url: "https://archive.org/details/pg-book-1", year: 2020, authors: ["A. Writer"], text: "Digitized book description." },
  },
  openlibrary: {
    ok: () => json({ hits: { hits: [{ _id: "computertype|abc", fields: { identifier: ["computertype"], meta_title: ["Computer type"], meta_creator: ["Rogondino, Michael"] }, highlight: { text: ["{{{It  was the best}}} of times"] } }] } }),
    empty: () => json({ hits: { hits: [] } }),
    expect: { title: "Computer type", url: "https://archive.org/details/computertype", text: "It was the best of times", authors: ["Rogondino, Michael"] },
  },
  gutendex: { // Project Gutenberg: the official catalogue CSV, then the book's text
    ok: (u) => u.includes("pg_catalog.csv")
      ? text('Text#,Type,Issued,Title,Language,Authors,Subjects,LoCC,Bookshelves\n1228,Text,1999-12-01,"Light, Harvesting\nand Energy",en,"Darwin, Charles",,,\n5,Sound,2000-01-01,Light harvesting energy,en,X,,,\n')
      : text("Book text."),
    empty: () => json({ results: [] }),
    expect: { title: "Light, Harvesting and Energy", url: "https://www.gutenberg.org/ebooks/1228", text: "Book text.", authors: ["Darwin, Charles"] },
  },
  duckduckgo: {
    ok: () => text(`<html><body><div class="result"><a class="result__a" href="//duckduckgo.com/l/?uddg=${encodeURIComponent("https://ddg.example/post")}&amp;rut=abc">DDG <b>Result</b></a><a class="result__snippet">Matched snippet text</a></div></body></html>`),
    empty: () => text(`<html><body><div class="no-results">No results.</div></body></html>`),
    expect: { title: "DDG Result", url: "https://ddg.example/post", snippet: "Matched snippet text" },
  },
  searxng: {
    ok: () => json({ results: [{ title: "SearXNG <b>Hit</b>", url: "https://sx.example/article", content: "SearXNG <i>snippet</i>", author: "Jane Doe", publishedDate: "2024-05-01" }] }),
    empty: () => json({ results: [] }),
    expect: { title: "SearXNG Hit", url: "https://sx.example/article", snippet: "SearXNG snippet", authors: ["Jane Doe"], year: 2024 },
  },
  tavily: {
    ok: () => json({ results: [{ title: "Tavily page", url: "https://t.example/p", content: "snippet text", raw_content: "Full page text from Tavily." }] }),
    empty: () => json({ results: [] }),
    expect: { title: "Tavily page", url: "https://t.example/p", snippet: "snippet text", text: "Full page text from Tavily." },
  },
  jina: {
    ok: () => json({ data: [{ title: "J", url: "https://j/p", content: "Jina page content." }] }),
    empty: () => json({ data: [] }),
    expect: { title: "J", text: "Jina page content." },
  },
  github: {
    ok: (u) => u.includes("api.github.com")
      ? json({ items: [{ full_name: "darold/ora2pg", html_url: "https://github.com/darold/ora2pg", description: "Oracle to PostgreSQL migrator", default_branch: "master", owner: { login: "darold" } }] })
      : text("Ora2Pg README full text."),
    empty: () => json({ items: [] }),
    expect: { title: "darold/ora2pg", url: "https://github.com/darold/ora2pg", authors: ["darold"], text: "Oracle to PostgreSQL migrator\n\nOra2Pg README full text." },
  },
  stackoverflow: {
    ok: () => json({ items: [{ title: "How to <b>migrate</b> Oracle", body: "<p>Use Ora2Pg tool.</p>", link: "https://stackoverflow.com/q/1", creation_date: 1700000000, owner: { display_name: "Dev" } }] }),
    empty: () => json({ items: [] }),
    expect: { title: "How to migrate Oracle", url: "https://stackoverflow.com/q/1", authors: ["Dev"], text: "Use Ora2Pg tool." },
  },
};

const signal = () => AbortSignal.timeout(2000);

describe.each(Object.keys(FIX))("%s adapter", (id) => {
  const adapter = () => A.ADAPTERS.find((a) => a.id === id)!;
  const f = FIX[id];
  it("parses a successful response into the normalized shape", async () => {
    const calls: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (u: string, init?: RequestInit) => { calls.push(u); expect(new Headers(init?.headers).get("user-agent")).toMatch(/ieOriginalityScan/i); return f.ok(u); }));
    const [r] = await adapter().search("light harvesting energy", { signal: signal() });
    expect(r).toMatchObject({ ...f.expect, source: id });
    expect(calls.length).toBeGreaterThan(0);
  });
  it("returns [] when nothing matches", async () => { // (Gutenberg also returns [] without a request when the query has no distinctive words)
    vi.stubGlobal("fetch", vi.fn(async () => f.empty()));
    expect(await adapter().search("zzqx", { signal: signal() })).toEqual([]);
  });
  it("throws an HttpError on a server error", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => json({ error: "x" }, 500)));
    await expect(adapter().search("light harvesting energy", { signal: signal() })).rejects.toMatchObject({ status: 500 });
  });
  it("surfaces 429 with Retry-After", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => json({}, 429, { "retry-after": "2" })));
    await expect(adapter().search("light harvesting energy", { signal: signal() })).rejects.toMatchObject({ status: 429, retryAfterMs: 2000 });
  });
  it("aborts on timeout", async () => {
    vi.stubGlobal("fetch", vi.fn((_u: string, init: RequestInit) => new Promise((_, reject) => init.signal!.addEventListener("abort", () => reject(init.signal!.reason)))));
    await expect(adapter().search("light harvesting energy", { signal: AbortSignal.timeout(30) })).rejects.toMatchObject({ name: "TimeoutError" });
  });
});

describe("keys and selection", () => {
  it("sends keys only in headers or the documented parameter", async () => {
    const seen: { url: string; headers: Headers }[] = [];
    vi.stubGlobal("fetch", vi.fn(async (u: string, init?: RequestInit) => { seen.push({ url: u, headers: new Headers(init?.headers) }); return FIX.jina.ok(u); }));
    await A.ADAPTERS.find((a) => a.id === "jina")!.search("q", { signal: signal() });
    expect(seen[0].headers.get("authorization")).toBe("Bearer jina-test");
    expect(seen[0].url).not.toContain("jina-test");
    seen.length = 0;
    vi.stubGlobal("fetch", vi.fn(async (u: string, init?: RequestInit) => { seen.push({ url: u, headers: new Headers(init?.headers) }); return FIX.tavily.ok(u); }));
    await A.ADAPTERS.find((a) => a.id === "tavily")!.search("q", { signal: signal() });
    expect(seen[0].headers.get("authorization")).toBe("Bearer tvly-test");
    expect(seen[0].url).toBe("https://api.tavily.com/search");
  });
  it("excludes paid search adapters and keeps metered quota guard on keyed Tavily", () => {
    const ids = A.ADAPTERS.map((a) => a.id);
    expect(ids).not.toContain("brave");
    expect(ids).not.toContain("google");
    const by = (id: string) => A.ADAPTERS.find((a) => a.id === id)!;
    expect(by("tavily")).toMatchObject({ metered: "tavily", cost: 1 });
  });
  it("treats CORE as not configured without its (free) key", () => {
    const core = A.ADAPTERS.find((a) => a.id === "core")!;
    expect(core.missing()).toBeNull();
    vi.stubEnv("CORE_API_KEY", "");
    expect(core.missing()).toMatch(/CORE_API_KEY/);
    vi.stubEnv("CORE_API_KEY", "core-test");
  });
  it("adds Korean Wikipedia only for Hangul text", () => {
    expect(A.pick(["web"], false).map((a) => a.id)).not.toContain("wikipedia-ko");
    expect(A.pick(["web"], true).map((a) => a.id)).toEqual(expect.arrayContaining(["wikipedia", "wikipedia-ko"]));
    expect(A.pick(["books"], false).map((a) => a.id)).toEqual(["openlibrary", "archiveorg", "googlebooks"]);
  });
  it("Unpaywall adds open-access links by DOI only", async () => {
    const urls: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (u: string) => { urls.push(u); return json({ best_oa_location: { url_for_pdf: "https://oa.pdf" } }); }));
    const rs = [{ title: "a", snippet: "", authors: [], source: "crossref" as const, doi: "10.1/x" }, { title: "b", snippet: "", authors: [], source: "brave" as const }];
    await A.addOpenAccess(rs, signal());
    expect(rs[0]).toMatchObject({ oaUrl: "https://oa.pdf" });
    expect(urls).toEqual(["https://api.unpaywall.org/v2/10.1%2Fx?email=real%40uni.edu"]);
  });
  it("DuckDuckGo is keyless by default, skips ad links, and falls back to Instant Answers on HTTP 202", async () => {
    const ddg = A.ADAPTERS.find((a) => a.id === "duckduckgo")!;
    expect(ddg.missing()).toBeNull();
    vi.stubEnv("DUCKDUCKGO_ENABLED", "off");
    expect(ddg.missing()).toMatch(/DUCKDUCKGO_ENABLED/);
    vi.stubEnv("DUCKDUCKGO_ENABLED", "on");

    vi.stubGlobal("fetch", vi.fn(async (u: string) => u.includes("html.duckduckgo.com")
      ? new Response("<html></html>", { status: 202 })
      : json({ Heading: "PostgreSQL", AbstractText: "Open-source relational database.", AbstractURL: "https://postgresql.org/about" })));
    const hits = await ddg.search("PostgreSQL", { signal: signal() });
    expect(hits[0]).toMatchObject({ title: "PostgreSQL", url: "https://postgresql.org/about", source: "duckduckgo" });

    vi.stubGlobal("fetch", vi.fn(async (u: string) => u.includes("html.duckduckgo.com")
      ? new Response("<html></html>", { status: 202 })
      : json({ Heading: "", AbstractText: "", RelatedTopics: [] })));
    await expect(ddg.search("PostgreSQL", { signal: signal() })).rejects.toMatchObject({ status: 429 });
  });
  it("SearXNG requires SEARXNG_URL and explains HTTP 403 when JSON format is disabled", async () => {
    const sx = A.ADAPTERS.find((a) => a.id === "searxng")!;
    expect(sx.missing()).toBeNull();
    vi.stubEnv("SEARXNG_URL", "");
    expect(sx.missing()).toMatch(/SEARXNG_URL/);
    vi.stubEnv("SEARXNG_URL", "http://localhost:8080");

    vi.stubGlobal("fetch", vi.fn(async () => new Response("Forbidden", { status: 403 })));
    await expect(sx.search("test", { signal: signal() })).rejects.toThrow(/search\.formats/);
  });
  it("Tavily runs keyless with X-Tavily-Access-Mode when TAVILY_API_KEY is unset", async () => {
    const tv = A.ADAPTERS.find((a) => a.id === "tavily")!;
    vi.stubEnv("TAVILY_API_KEY", "");
    expect(tv.missing()).toBeNull();
    expect(tv.isMetered?.()).toBe(false);
    const seen: Headers[] = [];
    vi.stubGlobal("fetch", vi.fn(async (u: string, init?: RequestInit) => { seen.push(new Headers(init?.headers)); return FIX.tavily.ok(u); }));
    const [r] = await tv.search("q", { signal: signal() });
    expect(seen[0].get("x-tavily-access-mode")).toBe("keyless");
    expect(seen[0].get("authorization")).toBeNull();
    expect(r).toMatchObject({ title: "Tavily page", source: "tavily" });
    vi.stubEnv("TAVILY_API_KEY", "tvly-test");
    expect(tv.isMetered?.()).toBe(true);
  });
});
