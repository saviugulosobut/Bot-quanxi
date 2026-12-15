"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { buildRegistry } = require("../src/core/build-registry");

test("catálogo informa conversa privada, função do bot e proprietário principal", async () => {
  const registry = buildRegistry();
  assert.match(registry.format(registry.get("apagarrelato"), "!"), /\[conversa privada\]/);
  assert.match(registry.format(registry.get("apagarrelato"), "!", "en"), /\[private chat\]/);
  assert.match(registry.format(registry.get("kick"), "!"), /\[admin\].*\[bot administrador\]/);
  assert.match(registry.format(registry.get("restore"), "!"), /\[dono\].*\[conversa privada\].*\[dono principal\]/);
  const menu = await registry.get("menuutil").run({ prefix: "!" });
  assert.match(menu, /!apagarrelato ID[^\n]*\[conversa privada\]/);
});
