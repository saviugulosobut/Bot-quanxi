"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Store } = require("../src/database/store");
const { buildRegistry } = require("../src/core/build-registry");
const { createRouter } = require("../src/core/router");

for (const item of [
  { body: "!quiz", table: "game_sessions" },
  { body: "!velha", table: "game_sessions" },
  { body: "!historia", table: "story_sessions" },
  { body: "!remind 1m teste", table: "reminders" },
  { body: "!bingo", table: "party_sessions" },
  { body: "!mensagemauto 12:30 | teste", table: "group_automessages" },
  { body: "!reputacao @2", table: "reputation_votes", target: true },
]) {
  test(`${item.body}: erro interno não expõe detalhes nem grava operação parcial`, async () => {
    const store = new Store(":memory:");
    store.setSetting("global", "antispam", "off");
    const actor = "1@c.us",
      target = "2@c.us";
    const participants = [
      { id: { _serialized: actor }, isAdmin: true },
      { id: { _serialized: target } },
    ];
    const route = createRouter({
      store,
      registry: buildRegistry(),
      client: {},
      ownerId: "8@c.us",
      botId: "9@c.us",
      logger: { info() {}, error() {} },
    });
    const send = async () => {
      let response;
      await route({
        from: "g@g.us",
        author: actor,
        body: item.body,
        mentionedIds: item.target ? [target] : [],
        getChat: async () => ({ isGroup: true, participants }),
        reply: async (text) => {
          response = text;
        },
      });
      return response;
    };
    try {
      store.db.exec(
        `CREATE TRIGGER fail_utility BEFORE INSERT ON ${item.table} BEGIN SELECT RAISE(ABORT,'private utility detail'); END`,
      );
      const failure = await send();
      assert.match(failure, /Não foi possível confirmar o resultado/);
      assert.doesNotMatch(failure, /private utility detail/);
      assert.equal(store.get(`SELECT COUNT(*) AS n FROM ${item.table}`).n, 0);
      store.db.exec("DROP TRIGGER fail_utility");
      assert.doesNotMatch(
        await send(),
        /Não foi possível confirmar o resultado/,
      );
      assert.equal(store.get(`SELECT COUNT(*) AS n FROM ${item.table}`).n, 1);
    } finally {
      store.close();
    }
  });
}
