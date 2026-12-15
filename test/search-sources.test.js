"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { buildRegistry } = require("../src/core/build-registry");

test("pesquisas mantêm Unicode íntegro e não exibem URLs inválidas ou com credenciais", async () => {
  const previous = global.fetch;
  global.fetch = async (input) => {
    const url = String(input);
    let data;
    if (url.includes("wikipedia.org")) data = { query: { pages: {
      1: { index: 1, title: "x".repeat(199) + "😀", extract: "resumo", fullurl: "javascript:alert(1)" },
      2: { index: 2, title: "outra", extract: "resumo", fullurl: "https://user:secret@example.org/pagina" },
    } } };
    else if (url.includes("crossref.org")) data = { message: { items: [
      { title: ["Artigo"], URL: "https://doi.org/10.1234/example" },
      { title: ["Outro"], URL: "ftp://example.org/file" },
    ] } };
    else if (url.includes("api.github.com")) data = { full_name: "a/b", description: "descrição", stargazers_count: 1, html_url: "https://user:secret@example.org/" };
    else throw Error("unexpected URL");
    return new Response(JSON.stringify(data), { status: 200, headers: { "content-type": "application/json" } });
  };
  try {
    const registry = buildRegistry();
    const wiki = await registry.get("wiki").run({ text: "tema" });
    assert.doesNotMatch(wiki, /javascript:|secret|[\uD800-\uDFFF]/u);
    assert.equal((wiki.match(/Fonte indisponível\./g) || []).length, 2);
    const search = await registry.get("pesquisa").run({ text: "tema" });
    assert.match(search, /https:\/\/doi\.org\/10\.1234\/example/);
    assert.doesNotMatch(search, /ftp:|secret|javascript:/);
    const github = await registry.get("github").run({ text: "a/b" });
    assert.match(github, /Fonte indisponível\./);
    assert.doesNotMatch(github, /secret/);
  } finally { global.fetch = previous; }
});
