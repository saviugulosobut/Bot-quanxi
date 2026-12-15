"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { Store } = require("../src/database/store");
const { buildRegistry } = require("../src/core/build-registry");
const { createRouter } = require("../src/core/router");
const market = require("../src/systems/market");

test("private custody query lists only the caller's open listings and held bids, including overdue items", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "market-custody-"));
  const file = path.join(dir, "test.sqlite"),
    actor = "1@c.us",
    seller = "2@c.us",
    stranger = "3@c.us",
    now = Date.now();
  let store = new Store(file);
  try {
    store.setSetting("global", "antispam", "off");
    for (const id of [actor, seller, stranger]) {
      store.user(id);
      store.run("UPDATE users SET wallet=1000 WHERE id=?", id);
      store.run("INSERT INTO inventory VALUES(?,?,?)", id, "pocao", 30);
    }
    const own = [];
    for (const group of ["secret-a@g.us", "secret-b@g.us"]) {
      for (let i = 0; i < 6; i++)
        own.push(
          market.list(store, group, actor, "pocao", 1, "sale", 80, 1, now),
        );
    }
    const expired = market.list(
      store,
      "secret-a@g.us",
      actor,
      "pocao",
      1,
      "sale",
      90,
      1,
      now - 7200000,
    );
    const auction = market.list(
      store,
      "secret-b@g.us",
      seller,
      "pocao",
      2,
      "auction",
      100,
      1,
      now,
    );
    market.bid(store, "secret-b@g.us", actor, auction, 120, now);
    const hidden = market.list(
      store,
      "secret-b@g.us",
      stranger,
      "pocao",
      1,
      "sale",
      70,
      1,
      now,
    );
    const purchased = market.list(
      store,
      "secret-a@g.us",
      actor,
      "pocao",
      1,
      "sale",
      60,
      1,
      now,
    );
    market.buy(store, "secret-a@g.us", stranger, purchased, now);
    const before = store.all("SELECT * FROM market_listings ORDER BY id");
    const registry = buildRegistry();
    const makeRoute = () =>
      createRouter({
        store,
        registry,
        client: {},
        ownerId: "8@c.us",
        botId: "9@c.us",
        logger: { info() {}, error() {} },
      });
    let route = makeRoute();
    async function send(from, author, body) {
      let response;
      await route({
        from,
        author,
        body,
        getChat: async () => ({
          isGroup: from.endsWith("@g.us"),
          participants: [],
        }),
        reply: async (text) => {
          response = text;
        },
      });
      return response;
    }
    assert.match(
      await send("secret-a@g.us", actor, "!custodiamercado"),
      /conversa privada/,
    );
    assert.match(
      await send(actor, undefined, "!custodiamercado 0"),
      /página de 1 a 9999/,
    );
    assert.match(
      await send(actor, undefined, "!custodiamercado 1 extra"),
      /página de 1 a 9999/,
    );
    const first = await send(actor, undefined, "!custodiamercado");
    const second = await send(actor, undefined, "!custodiamercado 2");
    assert.match(first, new RegExp(`#${auction} · seu lance.*120 lâminas`));
    assert.match(
      first,
      new RegExp(`#${expired} · seu anúncio.*vencido, aguardando liquidação`),
    );
    assert.match(first, /custodiamercado 2/);
    assert.match(second, new RegExp(`#${own[0]} · seu anúncio`));
    assert.doesNotMatch(
      first + second,
      new RegExp(`#${hidden}\\b|#${purchased}\\b|secret-|2@c\\.us|3@c\\.us`),
    );
    assert.deepEqual(
      store.all("SELECT * FROM market_listings ORDER BY id"),
      before,
    );
    assert.equal(store.user(actor).wallet, 937);
    store.close();
    store = new Store(file);
    route = makeRoute();
    assert.match(await send(actor, undefined, "!custodiamercado"), /seu lance/);
    market.bid(store, "secret-b@g.us", stranger, auction, 150, now + 1);
    assert.doesNotMatch(
      await send(actor, undefined, "!custodiamercado"),
      new RegExp(`#${auction}\\b`),
    );
    assert.equal(store.user(actor).wallet, 1057);
    market.settleDue(store, now);
    assert.doesNotMatch(
      await send(actor, undefined, "!custodiamercado"),
      new RegExp(`#${expired}\\b`),
    );
  } finally {
    store.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
