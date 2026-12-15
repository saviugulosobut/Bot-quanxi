"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Registry } = require("../src/core/registry");

test("pesquisa limita bytes recebidos e continua com a outra fonte", async () => {
  const registry = new Registry();
  require("../src/commands/search")(registry);
  const original = global.fetch;
  let canceled = 0;
  global.fetch = async (url, options) => {
    assert.equal(options.redirect, "error");
    if (url.includes("wikipedia")) {
      let chunks = 0;
      const stream = new ReadableStream({
        pull(controller) {
          if (chunks++ < 10) controller.enqueue(new Uint8Array(256 * 1024));
          else controller.close();
        },
        cancel() {
          canceled++;
        },
      });
      return new Response(stream, {
        headers: { "content-length": "5", "content-type": "application/json" },
      });
    }
    return new Response(
      JSON.stringify({
        message: {
          items: [{ title: ["Artigo"], URL: "https://doi.org/10.1/example" }],
        },
      }),
      { headers: { "content-type": "application/json" } },
    );
  };
  try {
    const result = await registry.get("pesquisa").run({ text: "tema" });
    assert.match(result, /Artigo/);
    assert.match(result, /1 fonte\(s\) indisponível/);
    assert.equal(canceled, 1);
    await assert.rejects(registry.get("wiki").run({ text: "tema" }), /excede/);
    assert.equal(canceled, 2);
  } finally {
    global.fetch = original;
  }
});

test("resultados grandes são abreviados e coordenadas inválidas não iniciam previsão", async () => {
  const registry = new Registry();
  require("../src/commands/search")(registry);
  const original = global.fetch;
  let forecasts = 0;
  global.fetch = async (url) => {
    let body;
    if (url.includes("wikipedia"))
      body = {
        query: {
          pages: Object.fromEntries(
            Array.from({ length: 8 }, (_, i) => [
              i,
              {
                index: i,
                title: "T".repeat(1000),
                extract: "E".repeat(10000),
                fullurl: "https://example.org/source",
              },
            ]),
          ),
        },
      };
    else if (url.includes("crossref"))
      body = {
        message: {
          items: Array.from({ length: 10 }, () => ({
            title: ["A".repeat(1000)],
            URL: "https://doi.org/example",
          })),
        },
      };
    else if (url.includes("geocoding"))
      body = { results: [{ name: "Local", latitude: 999, longitude: 0 }] };
    else {
      forecasts++;
      body = {};
    }
    return new Response(JSON.stringify(body), {
      headers: { "content-type": "application/json" },
    });
  };
  try {
    const result = await registry.get("pesquisa").run({ text: "tema" });
    assert.ok(result.length < 3000);
    assert.equal(
      (result.match(/https:\/\/example.org\/source/g) || []).length,
      2,
    );
    assert.equal((result.match(/https:\/\/doi.org\/example/g) || []).length, 2);
    assert.match(
      await registry.get("clima").run({ text: "cidade" }),
      /Coordenadas/,
    );
    assert.equal(forecasts, 0);
  } finally {
    global.fetch = original;
  }
});
