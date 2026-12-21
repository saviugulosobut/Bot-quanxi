"use strict";
// Pesquisa na web com provedor configurável: brave, tavily ou searxng.
// Sem provedor configurado, a pesquisa simplesmente não existe: nada é
// simulado e a IA é avisada de que não pode pesquisar.
const defaultHttp = require("../systems/http");
const { publicUrl } = require("../systems/public-network");
const { ResearchError } = require("./fetch-page");

const CONTROL = /[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g;
const CACHE_MS = 10 * 60 * 1000;

const PROVIDERS = {
  brave: {
    configured: (env) => !!env.BRAVE_API_KEY,
    run: async (q, n, env, http) => {
      const url = new URL("https://api.search.brave.com/res/v1/web/search");
      url.searchParams.set("q", q);
      url.searchParams.set("count", String(n));
      url.searchParams.set("search_lang", "pt");
      const data = await http.json(url, {
        headers: { "x-subscription-token": env.BRAVE_API_KEY, accept: "application/json" },
      });
      return (data?.web?.results || []).map((r) => ({ title: r.title, url: r.url, snippet: r.description }));
    },
  },
  tavily: {
    configured: (env) => !!env.TAVILY_API_KEY,
    run: async (q, n, env, http) => {
      const data = await http.json(new URL("https://api.tavily.com/search"), {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${env.TAVILY_API_KEY}` },
        body: JSON.stringify({ query: q, max_results: n, search_depth: "basic" }),
      });
      return (data?.results || []).map((r) => ({ title: r.title, url: r.url, snippet: r.content }));
    },
  },
  searxng: {
    configured: (env) => /^https?:\/\//.test(env.SEARXNG_URL || ""),
    run: async (q, n, env, http) => {
      const url = new URL("/search", env.SEARXNG_URL);
      url.searchParams.set("q", q);
      url.searchParams.set("format", "json");
      url.searchParams.set("language", "pt-BR");
      const data = await http.json(url, { headers: { accept: "application/json" } });
      return (data?.results || []).slice(0, n).map((r) => ({ title: r.title, url: r.url, snippet: r.content }));
    },
  },
};

function providerName(env = process.env) {
  const name = String(env.SEARCH_PROVIDER || "").toLowerCase();
  return Object.hasOwn(PROVIDERS, name) && PROVIDERS[name].configured(env) ? name : null;
}
const configured = (env = process.env) => providerName(env) !== null;

function createRateLimiter({ perActor = { max: 5, windowMs: 600_000 }, global = { max: 60, windowMs: 3_600_000 } } = {}) {
  const hits = new Map();
  let globalHits = [];
  const fresh = (list, windowMs, now) => list.filter((t) => now - t < windowMs);
  return {
    check(actor, now = Date.now()) {
      globalHits = fresh(globalHits, global.windowMs, now);
      const mine = fresh(hits.get(actor) || [], perActor.windowMs, now);
      if (globalHits.length >= global.max || mine.length >= perActor.max)
        throw new ResearchError("RATE_LIMITED", "Muitas pesquisas em pouco tempo. Tente de novo mais tarde.");
      mine.push(now);
      globalHits.push(now);
      hits.set(actor, mine);
      while (hits.size > 500) hits.delete(hits.keys().next().value);
    },
  };
}
const sharedLimiter = createRateLimiter();
const cache = new Map();

const clean = (value, max) => String(value ?? "").replace(CONTROL, " ").replace(/\s+/g, " ").trim().slice(0, max);

function cleanQuery(query) {
  const q = clean(query, 300);
  if (q.length < 3 || q.length > 200)
    throw new ResearchError("INVALID_QUERY", "A busca precisa ter de 3 a 200 caracteres.");
  return q;
}

// Devolve até `count` resultados limpos: { title, site, url, snippet }.
async function search(query, { env = process.env, http = defaultHttp, limiter = sharedLimiter, actor = "anon", now = Date.now(), count = 5 } = {}) {
  const provider = providerName(env);
  if (!provider)
    throw new ResearchError("NOT_CONFIGURED", "A pesquisa na web não está configurada neste servidor.");
  const q = cleanQuery(query);
  const key = `${provider}|${q.toLowerCase()}`;
  const hit = cache.get(key);
  if (hit && now - hit.at < CACHE_MS) return hit.results;
  limiter.check(actor, now);
  let raw;
  try {
    raw = await PROVIDERS[provider].run(q, Math.min(Math.max(count, 1), 8), env, http);
  } catch {
    throw new ResearchError("SEARCH_FAILED", "A busca falhou ou excedeu o prazo.");
  }
  const results = [];
  for (const r of Array.isArray(raw) ? raw : []) {
    let url;
    try {
      url = publicUrl(String(r?.url));
    } catch {
      continue;
    }
    if (url.protocol !== "https:") continue;
    results.push({
      title: clean(r.title, 120),
      site: url.hostname,
      url: new URL(url.href.split("#")[0]).href,
      snippet: clean(r.snippet, 300),
    });
    if (results.length >= count) break;
  }
  cache.set(key, { at: now, results });
  while (cache.size > 100) cache.delete(cache.keys().next().value);
  return results;
}

module.exports = { providerName, configured, createRateLimiter, search, cleanQuery, clearCache: () => cache.clear() };
