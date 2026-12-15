"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Store } = require("../src/database/store");
const { ITEMS, trade } = require("../src/systems/economy");
const { economySaleActive } = require("../src/systems/events");

test("feira de fim de semana é opcional, isolada e não cria arbitragem simples", () => {
  const s = new Store(":memory:"),
    sat = Date.UTC(2026, 11, 19),
    monday = Date.UTC(2026, 11, 21),
    g = "g@g.us";
  s.user("a");
  s.run("UPDATE users SET wallet=10000 WHERE id=?", "a");
  s.setSetting(g, "event:economy", "on");
  assert.equal(economySaleActive(s, g, sat), true);
  assert.equal(economySaleActive(s, g, monday), false);
  assert.equal(economySaleActive(s, "h@g.us", sat), false);
  assert.equal(economySaleActive(s, "a@c.us", sat), false);
  assert.equal(trade(s, "a", "pocao", 2, false, { group: g, now: sat }), 96);
  assert.equal(trade(s, "a", "pocao", 1, true, { group: g, now: sat }), 30);
  assert.equal(trade(s, "a", "pocao", 1, false, { group: g, now: monday }), 60);
  assert.equal(
    trade(s, "a", "pocao", 1, false, { group: "h@g.us", now: sat }),
    60,
  );
  for (const item of Object.values(ITEMS))
    assert.ok(Math.ceil(item.price * 0.8) > Math.floor(item.price / 2));
  const expectedBoxResale = 0.6 * 30 + 0.25 * 22 + 0.1 * 175 + 0.05 * 600;
  assert.ok(expectedBoxResale < Math.ceil(ITEMS.caixa.price * 0.8));
  s.close();
});

test("loja mostra preço de feira e somente administrador ativa por grupo", async () => {
  const { buildRegistry } = require("../src/core/build-registry");
  const { createRouter } = require("../src/core/router");
  const s = new Store(":memory:"),
    reg = buildRegistry(),
    oldNow = Date.now,
    g = "g@g.us";
  const participants = [
    { id: { _serialized: "1@c.us" }, isAdmin: true },
    { id: { _serialized: "2@c.us" } },
  ];
  s.setSetting("global", "antispam", "off");
  const route = createRouter({
    store: s,
    registry: reg,
    client: {},
    ownerId: "8@c.us",
    botId: "9@c.us",
    logger: { info() {}, error() {} },
  });
  const send = async (actor, body) => {
    let reply;
    await route({
      from: g,
      author: actor,
      body,
      mentionedIds: [],
      getChat: async () => ({ isGroup: true, participants }),
      reply: async (x) => {
        reply = x;
      },
    });
    return reply;
  };
  try {
    Date.now = () => Date.UTC(2026, 11, 19);
    assert.match(await send("2@c.us", "!eventoeco on"), /administradores/);
    assert.match(await send("1@c.us", "!eventoeco on"), /atualizada/);
    const shop = await send("2@c.us", "!loja");
    assert.match(shop, /20% de desconto/);
    assert.match(shop, /pocao: Poção \[comum\] — 48 lâminas/);
    assert.equal(s.setting("h@g.us", "event:economy"), "");
  } finally {
    Date.now = oldNow;
    s.close();
  }
});
