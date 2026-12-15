"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { buildRegistry } = require("../src/core/build-registry");
const { example } = require("../src/core/help");

test("ajuda diferencia instruções de sintaxe de exemplos verificados", async () => {
  const registry = buildRegistry();
  registry.add({ name: "testeajuda", category: "Geral", description: "teste", usage: "argumento específico", run: async () => "ok" });
  const help = registry.get("ajuda");
  const context = (name) => ({ args: [name], prefix: "?", language: "pt" });
  const unknown = await help.run(context("testeajuda"));
  assert.match(unknown, /Sintaxe: \?testeajuda argumento específico/);
  assert.doesNotMatch(unknown, /Exemplo:/);
  const sticker = await help.run(context("sticker"));
  assert.match(sticker, /Exemplo: \?sticker\n/);
  assert.match(sticker, /responda a uma imagem/i);
  assert.doesNotMatch(sticker, /Exemplo: \?sticker responda/i);
  const youtube = await help.run(context("play"));
  assert.match(youtube, /YOUTUBE_API_KEY/);
  assert.match(youtube, /\?ytsearch Giorno Theme/);
  assert.match(await help.run(context("password")), /conversa privada/);
  assert.equal(example(registry.get("medir")), "vilao @pessoa");
  assert.equal(example(registry.get("rankmedidor")), "vilao @pessoa1 @pessoa2");
  assert.equal(example(registry.get("carisma")), "@pessoa");
});

test("exemplo da calculadora mostrado na ajuda executa o cálculo anunciado", async () => {
  const registry = buildRegistry();
  const cmd = registry.get("calculadora"), text = example(cmd);
  const help = await registry.get("ajuda").run({ args: ["calculadora"], prefix: "!", language: "pt" });
  assert.ok(help.includes(`Exemplo: !calculadora ${text}`));
  assert.equal(await cmd.run({ text }), "🧮 20");
});
