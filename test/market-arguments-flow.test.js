"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Store } = require("../src/database/store");
const { buildRegistry } = require("../src/core/build-registry");
const { createRouter } = require("../src/core/router");
const market = require("../src/systems/market");

test("mercado recusa argumentos extras antes de comprar ou cancelar", async () => {
  const store = new Store(":memory:");
  try {
    store.setSetting("global", "antispam", "off");
    store.user("1@c.us");
    store.user("2@c.us");
    store.run("UPDATE users SET wallet=100 WHERE id=?", "2@c.us");
    store.run("INSERT INTO inventory VALUES(?,?,?)", "1@c.us", "pocao", 2);
    const sale = market.list(
      store,
      "g@g.us",
      "1@c.us",
      "pocao",
      1,
      "sale",
      50,
      1,
    );
    const cancel = market.list(
      store,
      "g@g.us",
      "1@c.us",
      "pocao",
      1,
      "sale",
      40,
      1,
    );
    const route = createRouter({
      store,
      registry: buildRegistry(),
      client: {},
      ownerId: "8@c.us",
      botId: "9@c.us",
      logger: { info() {}, error() {} },
    });
    async function send(actor, body) {
      let response;
      await route({
        from: "g@g.us",
        author: actor,
        body,
        getChat: async () => ({ isGroup: true, participants: [] }),
        reply: async (text) => {
          response = text;
        },
      });
      return response;
    }
    assert.match(
      await send("2@c.us", `!comprarmercado ${sale} extra`),
      /Use !comprarmercado id/,
    );
    assert.equal(store.user("2@c.us").wallet, 100);
    assert.equal(
      store.get("SELECT state FROM market_listings WHERE id=?", sale).state,
      "open",
    );
    assert.match(
      await send("1@c.us", `!cancelaranuncio ${cancel} extra`),
      /Use !cancelaranuncio id/,
    );
    assert.equal(
      store.get("SELECT state FROM market_listings WHERE id=?", cancel).state,
      "open",
    );
    assert.match(
      await send("2@c.us", `!comprarmercado ${sale}`),
      /Compra concluída/,
    );
    assert.equal(store.user("2@c.us").wallet, 50);
    assert.equal(
      store.get(
        "SELECT quantity FROM inventory WHERE user_id=? AND item='pocao'",
        "2@c.us",
      ).quantity,
      1,
    );
    assert.match(
      await send("1@c.us", `!cancelaranuncio ${cancel}`),
      /itens voltaram/,
    );
    assert.equal(
      store.get(
        "SELECT quantity FROM inventory WHERE user_id=? AND item='pocao'",
        "1@c.us",
      ).quantity,
      1,
    );
  } finally {
    store.close();
  }
});
