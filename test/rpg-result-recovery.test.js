"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"),
  os = require("node:os"),
  path = require("node:path");
const { Store } = require("../src/database/store");
const { buildRegistry } = require("../src/core/build-registry");
const { createRouter } = require("../src/core/router");
const rpg = require("../src/systems/rpg");

test("vitória com resposta perdida pode ser consultada depois de reiniciar sem repetir prêmio", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "quanxi-rpg-result-")),
    file = path.join(dir, "db.sqlite"),
    actor = "1@c.us";
  let store = new Store(file);
  try {
    store.setSetting("global", "antispam", "off");
    rpg.join(store, actor, "cacador");
    rpg.begin(store, actor, false, () => 0);
    store.run("UPDATE rpg_battles SET enemy_hp=1 WHERE user_id=?", actor);
    const registry = buildRegistry();
    let route = createRouter({
      store,
      registry,
      client: {},
      ownerId: "8@c.us",
      botId: "9@c.us",
      logger: { info() {}, error() {} },
    });
    let response,
      calls = 0;
    await route({
      from: actor,
      body: "!atacar",
      getChat: async () => ({ isGroup: false }),
      reply: async (text) => {
        if (calls++ === 0) throw Error("network");
        response = text;
      },
    });
    assert.match(response, /Não foi possível confirmar/);
    store.close();
    store = new Store(file);
    assert.equal(rpg.recentResult(store, actor).result, "vitoria");
    assert.equal(store.user(actor).wallet, 50);
    route = createRouter({
      store,
      registry,
      client: {},
      ownerId: "8@c.us",
      botId: "9@c.us",
      logger: { info() {}, error() {} },
    });
    async function send(from, body) {
      let reply;
      await route({
        from,
        body,
        getChat: async () => ({ isGroup: false }),
        reply: async (text) => {
          reply = text;
        },
      });
      return reply;
    }
    assert.match(await send(actor, "!ultimocombate"), /\+50 lâminas/);
    assert.match(await send("2@c.us", "!ultimocombate"), /não há resultado/i);
    assert.match(await send(actor, "!ultimocombate apagar"), /removido/i);
    assert.equal(store.user(actor).wallet, 50);
    assert.match(await send(actor, "!atacar"), /não há combate/);
    assert.match(
      await registry.get("menurpg").run({ prefix: "?" }),
      /\?ultimocombate/,
    );
  } finally {
    store.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("resultado de derrota expira, nova batalha o substitui e falha de gravação reverte vitória", () => {
  const store = new Store(":memory:");
  try {
    rpg.join(store, "a", "cacador");
    rpg.begin(store, "a", false, () => 0);
    store.run("UPDATE rpg_battles SET player_hp=1 WHERE user_id='a'");
    store.run("UPDATE rpg_combat_state SET bleed=1 WHERE user_id='a'");
    assert.equal(
      rpg.turn(store, "a", "atacar", (min) => min, 1000).result,
      "derrota",
    );
    assert.equal(rpg.recentResult(store, "a", 1001).result, "derrota");
    assert.equal(rpg.recentResult(store, "a", 1000 + rpg.RESULT_TTL), null);
    rpg.begin(store, "a", false, () => 0, undefined, { now: 2000 });
    assert.equal(rpg.recentResult(store, "a", 2001), null);
    store.run("UPDATE rpg_battles SET enemy_hp=1 WHERE user_id='a'");
    store.db.exec(
      "CREATE TRIGGER fail_rpg_result BEFORE INSERT ON rpg_recent_results BEGIN SELECT RAISE(ABORT,'synthetic'); END",
    );
    assert.throws(
      () => rpg.turn(store, "a", "atacar", (min) => min, 2002),
      /synthetic/,
    );
    assert.equal(
      store.get("SELECT enemy_hp FROM rpg_battles WHERE user_id='a'").enemy_hp,
      1,
    );
    assert.equal(store.user("a").wallet, 0);
    assert.equal(
      store.get("SELECT wins FROM rpg_players WHERE user_id='a'").wins,
      0,
    );
    store.db.exec("DROP TRIGGER fail_rpg_result");
    assert.equal(
      rpg.turn(store, "a", "atacar", (min) => min, 2003).result,
      "vitoria",
    );
    assert.equal(rpg.recentResult(store, "a", 2004).reward, 50);
    assert.equal(store.user("a").wallet, 50);
  } finally {
    store.close();
  }
});

test("abertura limpa resultados vencidos em lotes, preserva válidos e reverte limpeza em falha", () => {
  const store = new Store(":memory:");
  try {
    rpg.join(store, "target", "cacador");
    store.tx(() => {
      for (let i = 0; i < 250; i++) {
        const id = `old-${i}`;
        rpg.join(store, id, "cacador");
        store.run(
          "INSERT INTO rpg_recent_results VALUES(?,?,?)",
          id,
          '{"result":"derrota"}',
          1000 + i,
        );
      }
      store.run(
        "INSERT INTO rpg_recent_results VALUES(?,?,?)",
        "target",
        '{"result":"derrota"}',
        1999,
      );
      rpg.join(store, "valid", "cacador");
      store.run(
        "INSERT INTO rpg_recent_results VALUES(?,?,?)",
        "valid",
        '{"result":"derrota"}',
        5000,
      );
    });
    store.db.exec(
      "CREATE TRIGGER fail_rpg_begin BEFORE INSERT ON rpg_battles BEGIN SELECT RAISE(ABORT,'synthetic'); END",
    );
    assert.throws(
      () =>
        rpg.begin(store, "target", false, () => 0, undefined, { now: 2000 }),
      /synthetic/,
    );
    assert.equal(
      store.get(
        "SELECT COUNT(*) AS n FROM rpg_recent_results WHERE expires<=2000",
      ).n,
      251,
    );
    store.db.exec("DROP TRIGGER fail_rpg_begin");
    rpg.begin(store, "target", false, () => 0, undefined, { now: 2000 });
    assert.equal(
      store.get(
        "SELECT COUNT(*) AS n FROM rpg_recent_results WHERE expires<=2000",
      ).n,
      150,
    );
    assert.ok(
      store.get("SELECT 1 FROM rpg_recent_results WHERE user_id='valid'"),
    );
    const plan = store
      .all(
        "EXPLAIN QUERY PLAN SELECT rowid FROM rpg_recent_results WHERE expires<=? ORDER BY expires LIMIT 100",
        2000,
      )
      .map((row) => row.detail)
      .join(" ");
    assert.match(plan, /rpg_recent_results_expires/);
  } finally {
    store.close();
  }
});

test("banco antigo recebe tabela de resultados sem perder combate em andamento", () => {
  const dir = fs.mkdtempSync(
      path.join(os.tmpdir(), "quanxi-rpg-result-migration-"),
    ),
    file = path.join(dir, "db.sqlite");
  let store = new Store(file);
  try {
    rpg.join(store, "a", "cacador");
    rpg.begin(store, "a", false, () => 0);
    store.run("DROP TABLE rpg_recent_results");
    store.close();
    store = new Store(file);
    assert.equal(rpg.battleStatus(store, "a").enemy, "Demônio da Névoa");
    assert.equal(rpg.recentResult(store, "a"), null);
    assert.ok(
      store.get(
        "SELECT name FROM sqlite_master WHERE type='index' AND name='rpg_recent_results_expires'",
      ),
    );
  } finally {
    store.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
