"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Store } = require("../src/database/store");
const { buildRegistry } = require("../src/core/build-registry");
const { createRouter } = require("../src/core/router");

test("recompensas e trabalho sem argumentos não executam com texto adicional", async () => {
  const originalNow = Date.now;
  const fixed = Date.UTC(2026, 11, 15, 12);
  Date.now = () => fixed;
  const store = new Store(":memory:");
  try {
    store.setSetting("global", "antispam", "off");
    store.setSetting("g@g.us", "event:festival", "on");
    store.run(
      "INSERT INTO season_scores VALUES(?,?,?,?)",
      "g@g.us",
      "1@c.us",
      "2026-12",
      3,
    );
    store.run(
      "INSERT INTO season_scores VALUES(?,?,?,?)",
      "g@g.us",
      "2@c.us",
      "2026-12",
      27,
    );
    const route = createRouter({
      store,
      registry: buildRegistry(),
      client: {},
      ownerId: "8@c.us",
      botId: "9@c.us",
      logger: { info() {}, error() {} },
    });
    const send = async (body) => {
      let response;
      await route({
        from: "g@g.us",
        author: "1@c.us",
        body,
        getChat: async () => ({ isGroup: true, participants: [] }),
        reply: async (text) => {
          response = text;
        },
      });
      return response;
    };
    for (const name of [
      "daily",
      "weekly",
      "work",
      "presentequanxi",
      "coletarfestival",
    ])
      assert.match(await send(`!${name} não`), new RegExp(`Use !${name}`));
    assert.equal(store.user("1@c.us").wallet, 0);
    assert.equal(store.get("SELECT COUNT(*) AS n FROM cooldowns").n, 0);
    assert.equal(store.get("SELECT COUNT(*) AS n FROM mission_claims").n, 0);
    assert.equal(store.get("SELECT COUNT(*) AS n FROM mission_progress").n, 0);
    store.setSetting("g@g.us", "group:language", "en");
    assert.match(await send("!work não"), /Use !work without additional text/);
    store.setSetting("g@g.us", "group:language", "pt");
    assert.match(await send("!daily"), /100 lâminas/);
    assert.match(await send("!weekly"), /800 lâminas/);
    assert.match(await send("!work"), /40 lâminas/);
    assert.match(await send("!presentequanxi"), /75 lâminas/);
    assert.match(await send("!coletarfestival"), /50 lâminas/);
    assert.equal(store.user("1@c.us").wallet, 1065);
    assert.match(await send("!daily"), /Volte em/);
    assert.match(await send("!presentequanxi"), /já abriu/);
    assert.match(await send("!coletarfestival"), /já resgatou/);
    assert.equal(store.user("1@c.us").wallet, 1065);
  } finally {
    Date.now = originalNow;
    store.close();
  }
});
