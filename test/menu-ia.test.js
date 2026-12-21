"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { buildRegistry, menuInfo } = require("../src/core/build-registry");
const { mainMenu, categoryMenu, CAPTION_LIMIT } = require("../src/core/menu-style");
const { Store } = require("../src/database/store");

const FICTION = /fict[ií]c|fictional/i;

test("o menu de IA documenta as frases em linguagem natural e os comandos", async () => {
  const registry = buildRegistry();
  const out = await registry.get("menuia").run({ prefix: "!", language: "pt", chatId: "1@g.us" });
  assert.match(out, /INTELIGÊNCIA ARTIFICIAL/);
  assert.match(out, /quanxi, salve meu nome como Denji/);
  assert.match(out, /confirmar/);
  for (const name of ["meunome", "memorias", "esquecer"]) assert.match(out, new RegExp(`!${name}`));
  assert.doesNotMatch(out, FICTION);
});

test("inglês do menu de IA também não menciona ficção", async () => {
  const out = await buildRegistry().get("menuia").run({ prefix: "!", language: "en", chatId: "1@g.us" });
  assert.match(out, /quanxi, save my name as Denji/);
  assert.doesNotMatch(out, FICTION);
});

test("nenhuma abertura de menu fala em ficção, em português ou inglês", () => {
  for (const [name, [category]] of Object.entries(menuInfo))
    for (const language of ["pt", "en"]) {
      const menu = categoryMenu({ name, category, language, prefix: "!", blocks: new Map(), count: 0 });
      assert.doesNotMatch(menu.head, FICTION, `${name} ${language}`);
    }
});

test("menu principal lista a IA e cabe na legenda", () => {
  const info = Object.fromEntries(Object.entries(menuInfo).map(([k, v]) => [k, v]));
  for (const language of ["pt", "en"]) {
    const text = mainMenu({ prefix: "!", language, info, commandCount: 400, talk: true, now: new Date("2026-01-01T15:00:00Z"), seconds: 90 });
    assert.match(text, /menuia/);
    assert.ok(text.length <= CAPTION_LIMIT, `${language}: ${text.length}`);
  }
});

test("memorias, esquecer e meunome usam as regras do backend", async () => {
  const store = new Store(":memory:");
  const registry = buildRegistry();
  const base = { store, prefix: "!", actor: "5511999999999@c.us", chatId: "5511999999999@c.us", ownerId: "5511000000001@c.us", botId: "5511000000099@c.us", language: "pt" };
  const run = (name, text) => registry.get(name).run({ ...base, text, args: text ? text.split(" ") : [] });
  assert.match(await run("meunome", "Denji"), /Vou te chamar de Denji/);
  assert.match(await run("meunome", "Quanxi"), /reservado/);
  assert.match(await run("meunome", "apagar"), /apagado/);
  assert.match(await run("memorias", ""), /não tem memórias/);
  require("../src/ai/memory").remember(store, { actor: base.actor, chatId: base.chatId, isGroup: false }, { content: "Gosto de café" });
  assert.match(await run("memorias", ""), /Gosto de café/);
  assert.match(await run("esquecer", "tudo"), /1 memória/);
  assert.match(await run("esquecer", "999"), /não encontrada/);
  store.close();
});
