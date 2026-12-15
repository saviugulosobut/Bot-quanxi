"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Store } = require("../src/database/store");
const { buildRegistry } = require("../src/core/build-registry");
const { createRouter } = require("../src/core/router");

test("festival e calendário respeitam idioma e configuração de cada grupo", async () => {
  const store = new Store(":memory:"),
    month = new Date().toISOString().slice(0, 7),
    admin = "1@c.us",
    actor = "2@c.us";
  try {
    store.setSetting("global", "antispam", "off");
    store.setSetting("en@g.us", "group:language", "en");
    store.setSetting("en@g.us", "group:prefix", "?");
    store.run(
      "INSERT INTO season_scores VALUES(?,?,?,?)",
      "en@g.us",
      admin,
      month,
      27,
    );
    store.run(
      "INSERT INTO season_scores VALUES(?,?,?,?)",
      "en@g.us",
      actor,
      month,
      3,
    );
    const registry = buildRegistry(),
      participants = [
        { id: { _serialized: admin }, isAdmin: true },
        { id: { _serialized: actor } },
      ];
    const route = createRouter({
      store,
      registry,
      client: {},
      ownerId: "8@c.us",
      botId: "9@c.us",
      logger: { info() {}, error() {} },
    });
    async function send(group, user, body) {
      let text;
      await route({
        from: group,
        author: user,
        body,
        getChat: async () => ({ isGroup: true, participants }),
        reply: async (value) => {
          text = value;
        },
      });
      return text;
    }
    assert.match(
      await send("en@g.us", actor, "?coletarfestival"),
      /not enabled/i,
    );
    assert.match(
      await send("pt@g.us", actor, "!coletarfestival"),
      /não está ativado/,
    );
    assert.match(
      await send("en@g.us", admin, "?eventofestival on"),
      /enabled/i,
    );
    assert.match(
      await send("en@g.us", actor, "?festival"),
      /Group: 30\/30 game points/,
    );
    assert.match(await send("en@g.us", actor, "?eventos"), /Fog Festival/);
    assert.match(await send("pt@g.us", actor, "!eventos"), /QUADRO DA NÉVOA/);
    assert.match(
      await send("en@g.us", actor, "?coletarfestival"),
      /50 fictional blades/,
    );
    assert.match(
      await send("en@g.us", actor, "?coletarfestival"),
      /already claimed/i,
    );
    assert.equal(store.user(actor).wallet, 50);
    assert.equal(store.setting("pt@g.us", "event:festival"), "");
  } finally {
    store.close();
  }
});

test("regras do festival têm mensagens em inglês e erro interno continua propagando", async () => {
  const store = new Store(":memory:"),
    reg = buildRegistry(),
    group = "g@g.us",
    month = new Date().toISOString().slice(0, 7);
  const c = { store, chatId: group, actor: "a", language: "en", prefix: "!" };
  try {
    const run = () => reg.get("coletarfestival").run(c);
    assert.match(await run(), /not enabled/);
    store.setSetting(group, "event:festival", "on");
    assert.match(await run(), /not reached 30 points/);
    store.run(
      "INSERT INTO season_scores VALUES(?,?,?,?)",
      group,
      "a",
      month,
      30,
    );
    assert.match(await run(), /at least two people/);
    store.run(
      "INSERT INTO season_scores VALUES(?,?,?,?)",
      group,
      "b",
      month,
      1,
    );
    c.actor = "c";
    assert.match(await run(), /at least three points/);
    c.actor = "a";
    store.user("a");
    store.db.exec(
      "CREATE TRIGGER fail_festival_language BEFORE UPDATE OF wallet ON users BEGIN SELECT RAISE(ABORT,'synthetic'); END",
    );
    await assert.rejects(run(), /synthetic/);
    store.db.exec("DROP TRIGGER fail_festival_language");
    assert.match(await run(), /50 fictional blades/);
    assert.match(await run(), /already claimed/);
  } finally {
    store.close();
  }
});
