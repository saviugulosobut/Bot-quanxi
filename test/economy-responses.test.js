"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Store } = require("../src/database/store");
const { buildRegistry } = require("../src/core/build-registry");

test("respostas econômicas apresentam valores reais e raridade dos itens", async () => {
  const s = new Store(":memory:"),
    r = buildRegistry();
  s.user("a");
  s.run("UPDATE users SET wallet=500 WHERE id=?", "a");
  const ctx = {
    store: s,
    actor: "a",
    prefix: "!",
    args: [],
    message: { mentionedIds: ["b"] },
    target: async () => "b",
  };
  ctx.args = ["150"];
  assert.match(
    await r.get("depositar").run(ctx),
    /Carteira: 500 → 350 · Banco: 0 → 150/,
  );
  ctx.args = ["pocao", "2"];
  assert.match(
    await r.get("comprar").run(ctx),
    /2× Poção \[comum\].*120 lâminas[\s\S]*350 → 230/,
  );
  assert.match(await r.get("inventario").run(ctx), /Poção \[comum\]: 2/);
  ctx.args = ["pocao", "1"];
  assert.match(await r.get("vender").run(ctx), /230 → 260/);
  ctx.args = ["@b", "100"];
  assert.match(await r.get("transferir").run(ctx), /260 → 160/);
  assert.equal(s.user("b").wallet, 100);
  ctx.args = ["10"];
  const wager = await r.get("apostar").run(ctx);
  assert.ok(wager.includes(`Carteira: 160 → ${s.user("a").wallet}.`));
  s.close();
});
