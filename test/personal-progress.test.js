"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Store } = require("../src/database/store");
const { buildRegistry } = require("../src/core/build-registry");
const { createRouter } = require("../src/core/router");
const rpg = require("../src/systems/rpg"),
  investment = require("../src/systems/investment"),
  market = require("../src/systems/market"),
  achievements = require("../src/systems/achievements");

test("progresso reúne somente dados próprios sem criar dados ao consultar", async () => {
  const store = new Store(":memory:"),
    registry = buildRegistry(),
    actor = "a";
  try {
    const empty = await registry
      .get("meuprogresso")
      .run({ store, actor, args: [], prefix: "!" });
    assert.match(empty, /0 lâminas/);
    assert.equal(store.get("SELECT COUNT(*) AS n FROM users").n, 0);
    store.user(actor);
    store.user("seller");
    store.user("other");
    store.run("UPDATE users SET wallet=1000,bank=1000 WHERE id=?", actor);
    store.run("UPDATE users SET wallet=999999 WHERE id='other'");
    investment.invest(store, actor, 500, 0);
    store.run("INSERT INTO inventory VALUES('seller','pocao',1)");
    const listing = market.list(
      store,
      "g@g.us",
      "seller",
      "pocao",
      1,
      "auction",
      100,
      1,
      0,
    );
    market.bid(store, "g@g.us", actor, listing, 100, 1);
    rpg.join(store, actor, "cacador");
    store.run(
      "UPDATE rpg_players SET level=4,xp=80,wins=1 WHERE user_id=?",
      actor,
    );
    achievements.claim(store, actor, "vigia");
    store.run(
      "INSERT INTO achievements VALUES(?,?,?)",
      actor,
      "conquista_antiga",
      1,
    );
    store.run("INSERT INTO game_scores VALUES('g@g.us',?,3)", actor);
    store.run("INSERT INTO game_scores VALUES('h@g.us',?,4)", actor);
    store.run("INSERT INTO game_scores VALUES('other@g.us','other',999)");
    store.run(
      "INSERT INTO command_history VALUES(?,?,?,?)",
      actor,
      "g@g.us",
      "ping",
      1,
    );
    store.run(
      "INSERT INTO command_history VALUES(?,?,?,?)",
      "other",
      "g@g.us",
      "ping",
      1,
    );
    const output = await registry
      .get("meuprogresso")
      .run({ store, actor, args: [], prefix: "!" });
    assert.match(output, /Carteira: 935.*Banco: 500/);
    assert.match(output, /Investido: 500.*custódia: 100.*Total: 2035/);
    assert.match(output, /7 pontos.*2 conversas/);
    assert.match(output, /Nível 4.*80\/400 XP.*1 vitória/);
    assert.match(output, /Conquistas resgatadas: 1/);
    assert.match(output, /Registros de comandos disponíveis: 1/);
    assert.doesNotMatch(output, /999999|999 pontos|other@g\.us/);
    assert.match(
      await registry
        .get("meuprogresso")
        .run({ store, actor, args: ["other"], prefix: "!" }),
      /sem argumentos/,
    );
  } finally {
    store.close();
  }
});

test("contagem de histórico é limitada e usa o índice do usuário", async () => {
  const store = new Store(":memory:"),
    registry = buildRegistry();
  try {
    store.run(
      "WITH RECURSIVE n(x) AS (VALUES(1) UNION ALL SELECT x+1 FROM n WHERE x<10002) INSERT INTO command_history SELECT 'a','g','ping',x FROM n",
    );
    const output = await registry
      .get("meuprogresso")
      .run({ store, actor: "a", args: [], prefix: "!" });
    assert.match(output, /Registros de comandos disponíveis: 10000\+/);
    const plan = store
      .all(
        "EXPLAIN QUERY PLAN SELECT 1 FROM command_history WHERE user_id=? LIMIT 10001",
        "a",
      )
      .map((row) => row.detail)
      .join(" ");
    assert.match(plan, /history_user_at/);
  } finally {
    store.close();
  }
});

test("roteador permite consulta apenas no privado e mostra o comando no menu", async () => {
  const store = new Store(":memory:"),
    registry = buildRegistry(),
    actor = "1@c.us";
  try {
    store.setSetting("global", "antispam", "off");
    const route = createRouter({
      store,
      registry,
      client: {},
      ownerId: "8@c.us",
      botId: "9@c.us",
      logger: { info() {}, error() {} },
    });
    async function send(from, author) {
      let text;
      await route({
        from,
        author,
        body: "!meuprogresso",
        getChat: async () => ({
          isGroup: from.endsWith("@g.us"),
          participants: [{ id: { _serialized: actor } }],
        }),
        reply: async (value) => {
          text = value;
        },
      });
      return text;
    }
    assert.match(await send("g@g.us", actor), /conversa privada/);
    assert.match(await send(actor, undefined), /SEU ARQUIVO DE PROGRESSO/);
    assert.match(
      await registry.get("menuutil").run({ prefix: "?" }),
      /\?meuprogresso/,
    );
  } finally {
    store.close();
  }
});
