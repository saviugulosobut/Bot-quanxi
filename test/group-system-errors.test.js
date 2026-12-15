"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Store } = require("../src/database/store");
const { buildRegistry } = require("../src/core/build-registry");
const { createRouter } = require("../src/core/router");
const rpg = require("../src/systems/rpg");

const cases = [
  { body: "!quizgrupo", table: "party_sessions", duplicate: /já há um quiz/ },
  {
    body: "!stopgrupo",
    table: "party_sessions",
    duplicate: /já há uma rodada/,
  },
  {
    body: "!detetivegrupo",
    table: "party_sessions",
    duplicate: /já há uma investigação/,
  },
  {
    body: "!tribunal",
    table: "party_sessions",
    duplicate: /já há um tribunal/,
  },
  { body: "!torneio", table: "party_sessions", duplicate: /já há um torneio/ },
  {
    body: "!desafiarpedra @2",
    table: "party_sessions",
    target: true,
    duplicate: /já há uma partida/,
  },
  {
    body: "!criarcla Aurora",
    table: "guild_members",
    duplicate: /já participa/,
  },
  {
    body: "!convidaramizade @2",
    table: "social_requests",
    target: true,
    duplicate: /convite pendente/,
  },
];
for (const item of cases) {
  test(`${item.body}: falha interna não vaza detalhes e a transação pode ser retomada`, async () => {
    const store = new Store(":memory:");
    store.setSetting("global", "antispam", "off");
    const actor = "1@c.us",
      target = "2@c.us";
    if (item.table === "guild_members") rpg.join(store, actor, "cacador");
    const participants = [actor, target].map((id) => ({
      id: { _serialized: id },
    }));
    const route = createRouter({
      store,
      registry: buildRegistry(),
      client: {},
      ownerId: "8@c.us",
      botId: "9@c.us",
      logger: { info() {}, error() {} },
    });
    const send = async () => {
      const responses = [];
      await route({
        from: "g@g.us",
        author: actor,
        body: item.body,
        mentionedIds: item.target ? [target] : [],
        getChat: async () => ({ isGroup: true, participants }),
        reply: async (text) => {
          responses.push(text);
        },
      });
      return responses.at(-1);
    };
    try {
      store.db.exec(
        `CREATE TRIGGER fail_group BEFORE INSERT ON ${item.table} BEGIN SELECT RAISE(ABORT,'private group detail'); END`,
      );
      const failure = await send();
      assert.match(failure, /Não foi possível confirmar o resultado/);
      assert.doesNotMatch(failure, /private group detail/);
      assert.equal(store.get(`SELECT COUNT(*) AS n FROM ${item.table}`).n, 0);
      if (item.table === "guild_members")
        assert.equal(store.get("SELECT COUNT(*) AS n FROM guilds").n, 0);
      store.db.exec("DROP TRIGGER fail_group");
      assert.doesNotMatch(
        await send(),
        /Não foi possível confirmar o resultado/,
      );
      assert.equal(store.get(`SELECT COUNT(*) AS n FROM ${item.table}`).n, 1);
      assert.match(await send(), item.duplicate);
    } finally {
      store.close();
    }
  });
}
