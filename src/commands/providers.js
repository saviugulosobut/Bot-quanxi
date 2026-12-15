"use strict";
const { json } = require("../systems/http");
const { clipText, link } = require("../core/external-format");
const query = (base, params) => base + "?" + new URLSearchParams(params);
const first = (value, limit = 3) =>
  Array.isArray(value)
    ? value.slice(0, limit).filter((x) => x && typeof x === "object")
    : [];
const clip = (value, max, fallback = "") => clipText(value, max, fallback);
const fmt = (items) =>
  items.length
    ? items.slice(0, 3).join("\n\n")
    : "Nenhum resultado encontrado.";
const score = (value) =>
  typeof value === "number" && Number.isFinite(value)
    ? String(value)
    : "sem nota";
module.exports = (reg) => {
  const add = (category, name, description, run, opts = {}) =>
    reg.add({
      category,
      name,
      description,
      usage: "consulta",
      required: true,
      run,
      ...opts,
    });
  for (const name of ["anime", "manga"])
    add(
      "Pesquisa",
      name,
      "Pesquisa títulos no AniList com alternativa Jikan",
      async (c) => {
        const r = await json("https://graphql.anilist.co", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            query:
              "query($q:String!,$type:MediaType!){Page(perPage:3){media(search:$q,type:$type,isAdult:false){title{romaji}siteUrl averageScore}}}",
            variables: { q: c.text, type: name.toUpperCase() },
          }),
        }).catch(() => null);
        const primary = first(r?.data?.Page?.media);
        if (primary.length)
          return fmt(
            primary.map(
              (x) =>
                `${clip(x.title?.romaji, 180, "Sem título")} · ${x.averageScore == null ? "sem nota" : score(x.averageScore) + "/100"}\n${link(x.siteUrl)}`,
            ),
          );
        const alternate = await json(
          query("https://api.jikan.moe/v4/" + name, {
            q: c.text,
            limit: 3,
            sfw: true,
          }),
        ).catch(() => null);
        if (!alternate && !r?.data?.Page)
          throw Error("Fontes de anime ou mangá indisponíveis");
        return fmt(
          first(alternate?.data).map(
            (x) =>
              `${clip(x.title, 180, "Sem título")} · ${score(x.score)}\n${link(x.url)}`,
          ),
        );
      },
    );
  for (const [name, media, entity] of [
    ["filme", "movie", "movie"],
    ["musica", "music", "song"],
  ])
    add(
      "Pesquisa",
      name,
      "Pesquisa no catálogo da Apple, com referência na Wikipédia para filmes",
      async (c) => {
        const r = await json(
          query("https://itunes.apple.com/search", {
            term: c.text,
            media,
            entity,
            limit: 3,
            country: "BR",
          }),
        ).catch((e) => {
          if (name === "filme") return null;
          throw e;
        });
        const results = first(r?.results);
        if (name === "filme" && !results.length) {
          const wiki = await json(
            query("https://pt.wikipedia.org/w/api.php", {
              action: "query",
              generator: "search",
              gsrsearch: c.text + " filme",
              gsrlimit: 3,
              prop: "info|extracts",
              inprop: "url",
              exintro: 1,
              exchars: 250,
              explaintext: 1,
              format: "json",
            }),
            { headers: { "User-Agent": "QuanxiBot/1.0 (WhatsApp bot)" } },
          ).catch(() => null);
          if (!wiki && !r) throw Error("Fontes de filmes indisponíveis");
          if (!wiki)
            return "Nenhum resultado encontrado no catálogo da Apple. ⚠️ Wikipédia indisponível.";
          const pages = wiki?.query?.pages;
          const entries = [];
          if (pages && typeof pages === "object" && !Array.isArray(pages))
            for (const x of Object.values(pages)) {
              if (!x || typeof x !== "object") continue;
              entries.push(x);
              entries.sort((a, b) => (a.index || 0) - (b.index || 0));
              if (entries.length > 3) entries.pop();
            }
          return fmt(
            entries.map(
              (x) =>
                `📖 ${clip(x.title, 180, "Sem título")}\n${clip(x.extract, 500)}\n${link(x.fullurl)}`,
            ),
          );
        }
        return fmt(
          results.map(
            (x) =>
              `${clip(x.trackName, 180, "Sem título")} — ${clip(x.artistName, 160, "artista indisponível")}\n${link(x.trackViewUrl)}`,
          ),
        );
      },
    );
  add("Pesquisa", "serie", "Pesquisa séries no TVmaze", async (c) => {
    const r = await json(
      query("https://api.tvmaze.com/search/shows", { q: c.text }),
    );
    return fmt(
      first(r)
        .filter((x) => x.show && typeof x.show === "object")
        .map(
          ({ show: s }) =>
            `${clip(s.name, 180, "Sem título")} · ${typeof s.premiered === "string" && /^\d{4}/.test(s.premiered) ? s.premiered.slice(0, 4) : "ano indisponível"}\n${link(s.url)}`,
        ),
    );
  });
  add(
    "Pesquisa",
    "imagem",
    "Busca imagens com licença informada no Openverse",
    async (c) => {
      const r = await json(
        query("https://api.openverse.org/v1/images/", {
          q: c.text,
          page_size: 3,
          mature: false,
        }),
      );
      return fmt(
        first(r?.results).map(
          (x) =>
            `${clip(x.title, 180, "Sem título")} · ${clip(x.creator, 120, "autor não informado")} · ${clip(x.license, 40, "licença não informada")} ${clip(x.license_version, 20)}\n${link(x.foreign_landing_url)}`,
        ),
      );
    },
  );
  add("Pesquisa", "define", "Consulta uma definição em inglês", async (c) => {
    if (!/^[a-z-]{1,50}$/i.test(c.text))
      return "Informe uma palavra em inglês.";
    const r = await json(
      "https://api.dictionaryapi.dev/api/v2/entries/en/" +
        encodeURIComponent(c.text),
    ).catch(() => null);
    const definitions = first(r).flatMap((x) =>
      first(x.meanings).flatMap((y) => {
        const text = first(y.definitions, 1)[0]?.definition;
        return typeof text === "string" && text.trim()
          ? [
              `${clip(x.word, 80, c.text)} (${clip(y.partOfSpeech, 50, "classe indisponível")}): ${clip(text, 500)}`,
            ]
          : [];
      }),
    );
    if (definitions.length)
      return fmt(definitions) + "\nFonte: https://dictionaryapi.dev/";
    const alternative = await json(
      query("https://api.datamuse.com/words", {
        sp: c.text,
        qe: "sp",
        md: "d",
        max: 1,
      }),
    ).catch(() => null);
    if (!Array.isArray(alternative) && !Array.isArray(r))
      throw Error("Fontes de definição indisponíveis");
    const entry = first(alternative, 1)[0];
    const exact =
      typeof entry?.word === "string" &&
      entry.word.toLowerCase() === c.text.toLowerCase();
    const fallback =
      exact && Array.isArray(entry.defs)
        ? entry.defs
            .slice(0, 3)
            .filter((value) => typeof value === "string" && value.trim())
            .map((value) => {
              const [kind, ...definition] = value.split("\t");
              return definition.length
                ? `${clip(entry.word, 80)} (${clip(kind, 30)}): ${clip(definition.join(" "), 500)}`
                : `${clip(entry.word, 80)}: ${clip(kind, 500)}`;
            })
        : [];
    return fallback.length
      ? fmt(fallback) +
          "\nFonte: Datamuse (Wiktionary e WordNet) · https://www.datamuse.com/api/"
      : "Nenhuma definição encontrada.";
  });
  add(
    "Pesquisa",
    "traduzir",
    "Traduz texto pelo LibreTranslate configurado",
    async (c) => {
      const [target, ...words] = c.args;
      if (!/^[a-z]{2,3}$/i.test(target) || !words.length)
        return "Informe idioma de destino e texto. Exemplo: en bom dia.";
      const endpoint = process.env.LIBRETRANSLATE_URL;
      if (!endpoint)
        return "⚠️ Tradução indisponível: o administrador deve configurar LibreTranslate.";
      const r = await json(new URL("/translate", endpoint), {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          q: words.join(" "),
          source: "auto",
          target,
          format: "text",
          api_key: process.env.LIBRETRANSLATE_KEY,
        }),
      });
      return clipText(
        r?.translatedText,
        3000,
        "O serviço não retornou tradução.",
        false,
      );
    },
    { usage: "idioma texto" },
  );
  add("Pesquisa", "noticias", "Busca notícias pelo GDELT", async (c) => {
    const r = await json(
      query("https://api.gdeltproject.org/api/v2/doc/doc", {
        query: c.text,
        mode: "ArtList",
        maxrecords: 5,
        format: "json",
      }),
    );
    return fmt(
      first(r?.articles).map(
        (x) =>
          `${clip(x.title, 180, "Sem título")} · ${clip(x.domain, 120, "fonte não informada")}\n${link(x.url)}`,
      ),
    );
  });
  add(
    "Pesquisa",
    "google",
    "Pesquisa na Web via Google Programmable Search",
    async (c) => {
      if (!process.env.GOOGLE_SEARCH_KEY || !process.env.GOOGLE_SEARCH_CX)
        return "⚠️ A pesquisa do Google requer uma chave e um mecanismo configurados.";
      const r = await json(
        query("https://www.googleapis.com/customsearch/v1", {
          q: c.text,
          key: process.env.GOOGLE_SEARCH_KEY,
          cx: process.env.GOOGLE_SEARCH_CX,
          num: 3,
        }),
      );
      return fmt(
        first(r?.items).map(
          (x) =>
            `${clip(x.title, 180, "Sem título")}\n${clip(x.snippet, 450)}\n${link(x.link)}`,
        ),
      );
    },
  );
  add(
    "YouTube",
    "letra",
    "Consulta letra sincronizada ou comum via LRCLIB",
    async (c) => {
      const r = await json(
        query("https://lrclib.net/api/search", { q: c.text }),
        { headers: { "User-Agent": "QuanxiBot/1.0" } },
      );
      return fmt(
        first(r, 1).map(
          (x) =>
            `${clip(x.trackName, 180, "Sem título")} — ${clip(x.artistName, 160, "artista indisponível")}\n${clipText(x.plainLyrics, 80, "Letra indisponível.", false)}\nhttps://lrclib.net/`,
        ),
      );
    },
    { aliases: ["lyrics"] },
  );
  add(
    "Internet",
    "stackoverflow",
    "Pesquisa perguntas no Stack Overflow",
    async (c) => {
      const r = await json(
        query("https://api.stackexchange.com/2.3/search/advanced", {
          site: "stackoverflow",
          q: c.text,
          pagesize: 3,
        }),
      );
      return fmt(
        first(r?.items).map(
          (x) => `${clip(x.title, 180, "Sem título")}\n${link(x.link)}`,
        ),
      );
    },
  );
  add(
    "Internet",
    "reddit",
    "Pesquisa comunidades e tópicos via API OAuth do Reddit",
    async (c) => {
      if (!process.env.REDDIT_ACCESS_TOKEN)
        return "⚠️ Reddit indisponível: a API exige token OAuth.";
      const r = await json(
        query("https://oauth.reddit.com/search", {
          q: c.text,
          limit: 3,
          raw_json: 1,
        }),
        {
          headers: {
            "User-Agent": "QuanxiBot/1.0",
            authorization: "Bearer " + process.env.REDDIT_ACCESS_TOKEN,
          },
        },
      );
      return fmt(
        first(r?.data?.children)
          .filter((x) => x.data && typeof x.data === "object")
          .map(
            ({ data: x }) =>
              `${clip(x.title, 180, "Sem título")}\n${typeof x.permalink === "string" && x.permalink.startsWith("/") && !x.permalink.startsWith("//") && x.permalink.length <= 450 ? link("https://www.reddit.com" + x.permalink) : "Fonte indisponível."}`,
          ),
      );
    },
  );
};
