"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Registry } = require("../src/core/registry");

function register() {
  const reg = new Registry();
  require("../src/commands/providers")(reg);
  return reg;
}
test("pesquisas limitam conteúdo e conservam as fontes, mesmo com respostas extensas", async () => {
  const original = global.fetch,
    big = "Texto😀".repeat(4000);
  global.fetch = async (input, options) => {
    const url = new URL(input);
    assert.equal(options.redirect, "error");
    let body;
    if (url.hostname === "graphql.anilist.co")
      body = { data: { Page: { media: [] } } };
    else if (url.hostname === "api.jikan.moe")
      body = {
        data: Array.from({ length: 10 }, () => ({
          title: big,
          score: 7,
          url: "https://example.org/anime",
        })),
      };
    else if (url.hostname === "itunes.apple.com") body = { results: [] };
    else if (url.hostname === "pt.wikipedia.org") {
      assert.equal(
        options.headers["User-Agent"],
        "QuanxiBot/1.0 (WhatsApp bot)",
      );
      body = {
        query: {
          pages: {
            a: {
              index: 2,
              title: big,
              extract: big,
              fullurl: "https://example.org/filme2",
            },
            b: {
              index: 1,
              title: "Filme A",
              extract: big,
              fullurl: "https://example.org/filme1",
            },
          },
        },
      };
    } else if (url.hostname === "api.tvmaze.com")
      body = [
        {
          show: {
            name: big,
            premiered: "2020-01-01",
            url: "https://example.org/serie",
          },
        },
      ];
    else if (url.hostname === "api.openverse.org")
      body = {
        results: [
          {
            title: big,
            creator: big,
            license: "cc0",
            foreign_landing_url: "https://example.org/imagem",
          },
        ],
      };
    else if (url.hostname === "api.dictionaryapi.dev")
      body = [
        {
          word: "test",
          meanings: [
            { partOfSpeech: "noun", definitions: [{ definition: big }] },
          ],
        },
      ];
    else if (url.hostname === "api.gdeltproject.org")
      body = {
        articles: [
          { title: big, domain: "exemplo", url: "https://example.org/noticia" },
        ],
      };
    else if (url.hostname === "api.stackexchange.com")
      body = { items: [{ title: big, link: "https://example.org/pergunta" }] };
    else throw Error("host inesperado: " + url.hostname);
    return new Response(JSON.stringify(body), {
      headers: { "content-type": "application/json" },
    });
  };
  try {
    const reg = register();
    for (const [name, source] of [
      ["anime", "https://example.org/anime"],
      ["filme", "https://example.org/filme1"],
      ["serie", "https://example.org/serie"],
      ["imagem", "https://example.org/imagem"],
      ["define", "https://dictionaryapi.dev/"],
      ["noticias", "https://example.org/noticia"],
      ["stackoverflow", "https://example.org/pergunta"],
    ]) {
      const result = await reg.get(name).run({ text: "test" });
      assert.ok(result.length < 3500, name);
      assert.ok(result.includes(source), name);
      assert.doesNotMatch(result, /[\uD800-\uDBFF]…/, name);
      if (name === "serie") assert.match(result, /2020/);
      if (name === "filme")
        assert.ok(result.indexOf("filme1") < result.indexOf("filme2"));
    }
  } finally {
    global.fetch = original;
  }
});

test("tradução preserva linhas e limita o retorno do serviço configurado", async () => {
  const oldFetch = global.fetch,
    oldEndpoint = process.env.LIBRETRANSLATE_URL;
  process.env.LIBRETRANSLATE_URL = "https://translator.example";
  let large = false;
  global.fetch = async (input) => {
    assert.equal(new URL(input).pathname, "/translate");
    return new Response(
      JSON.stringify({
        translatedText: large ? "字".repeat(10000) : "Linha um\nLinha dois",
      }),
      { headers: { "content-type": "application/json" } },
    );
  };
  try {
    const reg = register(),
      c = { args: ["en", "oi"] };
    assert.equal(await reg.get("traduzir").run(c), "Linha um\nLinha dois");
    large = true;
    assert.equal((await reg.get("traduzir").run(c)).length, 3000);
  } finally {
    global.fetch = oldFetch;
    if (oldEndpoint === undefined) delete process.env.LIBRETRANSLATE_URL;
    else process.env.LIBRETRANSLATE_URL = oldEndpoint;
  }
});

test("links inválidos não são apresentados como fontes confiáveis", async () => {
  const original = global.fetch;
  global.fetch = async () =>
    new Response(
      JSON.stringify([
        {
          show: {
            name: "Série",
            premiered: "2021-01-01",
            url: "javascript:alert(1)",
          },
        },
      ]),
      { headers: { "content-type": "application/json" } },
    );
  try {
    const result = await register().get("serie").run({ text: "teste" });
    assert.match(result, /Fonte indisponível/);
    assert.doesNotMatch(result, /javascript:/);
  } finally {
    global.fetch = original;
  }
});

test("definição usa alternativa quando a fonte principal falha e exige correspondência exata", async () => {
  const original = global.fetch;
  let mismatch = false,
    fallbackCalls = 0;
  global.fetch = async (input) => {
    const url = new URL(input);
    if (url.hostname === "api.dictionaryapi.dev")
      return new Response("bloqueado", { status: 403 });
    assert.equal(url.hostname, "api.datamuse.com");
    assert.equal(url.searchParams.get("qe"), "sp");
    assert.equal(url.searchParams.get("md"), "d");
    fallbackCalls++;
    return new Response(
      JSON.stringify([
        { word: mismatch ? "outro" : "water", defs: ["n\tágua", "v\tirrigar"] },
      ]),
      { headers: { "content-type": "application/json" } },
    );
  };
  try {
    const reg = register();
    const result = await reg.get("define").run({ text: "water" });
    assert.match(result, /água/);
    assert.match(result, /Datamuse \(Wiktionary e WordNet\)/);
    mismatch = true;
    assert.match(
      await reg.get("define").run({ text: "water" }),
      /Nenhuma definição/,
    );
    assert.equal(fallbackCalls, 2);
  } finally {
    global.fetch = original;
  }
});

test("filmes indicam quando a referência alternativa está indisponível", async () => {
  const original = global.fetch;
  let apple = "empty";
  let wikiCalls = 0;
  global.fetch = async (input) => {
    const host = new URL(input).hostname;
    if (host === "pt.wikipedia.org") {
      wikiCalls++;
      return new Response("", { status: 429 });
    }
    assert.equal(host, "itunes.apple.com");
    if (apple === "unavailable") return new Response("", { status: 503 });
    const results =
      apple === "found"
        ? [
            {
              trackName: "Filme",
              artistName: "Autor",
              trackViewUrl: "https://tv.apple.com/filme",
            },
          ]
        : [];
    return new Response(JSON.stringify({ results }));
  };
  try {
    const command = register().get("filme");
    const partial = await command.run({ text: "Filme" });
    assert.match(partial, /Wikipédia indisponível/i);
    apple = "unavailable";
    await assert.rejects(
      command.run({ text: "Filme" }),
      /Fontes de filmes indisponíveis/,
    );
    const calls = wikiCalls;
    apple = "found";
    assert.match(await command.run({ text: "Filme" }), /tv\.apple\.com/);
    assert.equal(wikiCalls, calls);
  } finally {
    global.fetch = original;
  }
});
