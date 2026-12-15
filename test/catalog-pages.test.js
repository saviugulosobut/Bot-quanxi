"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { buildRegistry } = require("../src/core/build-registry");

test("categoria extensa é paginada sem cortar comandos; categorias aceitam nome sem acento", async () => {
  const reg = buildRegistry();
  const pages = [];
  const context = {
    text: "medidores",
    prefix: "!",
    message: {
      reply: async (page) => {
        pages.push(page);
      },
    },
  };
  await reg.get("categoria").run(context);
  assert.ok(pages.length > 1);
  assert.ok(pages.every((page) => page.length < 3500));
  for (const line of reg.menu("Medidores", "!").split("\n"))
    assert.ok(
      pages.some((page) => page.includes(line)),
      line,
    );
  const result = await reg
    .get("categoria")
    .run({ text: "diversao", prefix: "!" });
  assert.match(result, /DIVERSÃO/);
});

test("busca longa não executa correspondência aproximada sobre todo o catálogo", () => {
  const reg = buildRegistry();
  assert.deepEqual(reg.search("a".repeat(4000)), []);
  assert.ok(reg.search("diversao").length > 0);
  assert.ok(reg.search("pesqusa").some((x) => x.name === "pesquisa"));
});
