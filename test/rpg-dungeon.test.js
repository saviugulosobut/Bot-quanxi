"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"),
  os = require("node:os"),
  path = require("node:path");
const { Store } = require("../src/database/store");
const { buildRegistry } = require("../src/core/build-registry");
const { createRouter } = require("../src/core/router");
const rpg = require("../src/systems/rpg"),
  dungeon = require("../src/systems/dungeon");
const saturday = Date.parse("2026-12-19T12:00:00Z");
function setNearWin(store, id) {
  const state = JSON.parse(
    store.get("SELECT state FROM rpg_dungeons WHERE user_id=?", id).state,
  );
  state.enemyHp = 1;
  store.run(
    "UPDATE rpg_dungeons SET state=? WHERE user_id=?",
    JSON.stringify(state),
    id,
  );
}
function setup() {
  const store = new Store(":memory:");
  rpg.join(store, "a", "cacador");
  store.run("UPDATE rpg_players SET level=2 WHERE user_id='a'");
  return store;
}

test("origem escolhida durante masmorra altera atributos sem restaurar vida atual", async () => {
  const store = setup();
  try {
    const before = dungeon.start(store, "a", saturday);
    const response = await buildRegistry()
      .get("origem")
      .run({ store, actor: "a", args: ["guardiao"], prefix: "!" });
    assert.match(
      response,
      /masmorra em andamento, a vida atual não aumenta automaticamente/,
    );
    const after = dungeon.status(store, "a", saturday + 1);
    assert.equal(after.maxHp, before.maxHp + 12);
    assert.equal(after.playerHp, before.playerHp);
    rpg.join(store, "b", "cacador");
    rpg.begin(store, "b", false, () => 0);
    assert.throws(
      () => rpg.chooseOrigin(store, "b", "guardiao"),
      /fora de combate/,
    );
    assert.equal(
      store.get("SELECT origin FROM rpg_traits WHERE user_id=?", "b"),
      undefined,
    );
  } finally {
    store.close();
  }
});

test("masmorra tem três salas e uma recompensa transacional por dia UTC", () => {
  const store = setup(),
    group = "g@g.us";
  try {
    store.setSetting(group, "event:dxp", "on");
    assert.equal(dungeon.start(store, "a", saturday, group).stage, 1);
    assert.throws(
      () => dungeon.start(store, "a", saturday + 1, group),
      /andamento/,
    );
    for (let stage = 1; stage <= 2; stage++) {
      setNearWin(store, "a");
      const current = dungeon.act(
        store,
        "a",
        "atacar",
        saturday + stage,
        (min) => min,
      );
      assert.equal(current.stage, stage + 1);
    }
    setNearWin(store, "a");
    store.user("a");
    store.db.exec(
      "CREATE TRIGGER fail_dungeon_wallet BEFORE UPDATE OF wallet ON users BEGIN SELECT RAISE(ABORT,'synthetic'); END",
    );
    assert.throws(
      () => dungeon.act(store, "a", "atacar", saturday + 3, (min) => min),
      /synthetic/,
    );
    assert.equal(dungeon.status(store, "a", saturday + 4).stage, 3);
    assert.equal(store.user("a").wallet, 0);
    assert.equal(
      store.get("SELECT wins FROM rpg_players WHERE user_id='a'").wins,
      0,
    );
    store.db.exec("DROP TRIGGER fail_dungeon_wallet");
    const result = dungeon.act(
      store,
      "a",
      "atacar",
      saturday + 5,
      (min) => min,
    );
    assert.equal(result.outcome, "vitoria");
    assert.equal(result.reward, 180);
    assert.equal(result.xp, 180);
    assert.equal(store.user("a").wallet, 180);
    assert.equal(
      store.get("SELECT wins FROM rpg_players WHERE user_id='a'").wins,
      1,
    );
    assert.throws(
      () => dungeon.act(store, "a", "atacar", saturday + 6, (min) => min),
      /andamento/,
    );
    assert.throws(
      () => dungeon.start(store, "a", saturday + 6, group),
      /já concluiu/,
    );
    assert.equal(
      dungeon.start(store, "a", saturday + 86400000, group).stage,
      1,
    );
    assert.equal(store.user("a").wallet, 180);
  } finally {
    store.close();
  }
});

test("ações consomem turnos, preservam poções em erro e derrota não premia", () => {
  const store = setup();
  try {
    rpg.join(store, "b", "hibrido");
    assert.throws(() => dungeon.start(store, "b", saturday), /nível 2/);
    let game = dungeon.start(store, "a", saturday);
    const full = game.playerHp;
    assert.throws(
      () => dungeon.act(store, "a", "curar", saturday + 1, (min) => min),
      /cheia/,
    );
    assert.equal(dungeon.status(store, "a", saturday + 1).playerHp, full);
    game = dungeon.act(store, "a", "foco", saturday + 2, (min) => min);
    assert.equal(game.focused, true);
    assert.ok(game.playerHp < full);
    assert.throws(
      () => dungeon.act(store, "a", "curar", saturday + 3, (min) => min),
      /poção/,
    );
    store.run("INSERT INTO inventory VALUES('a','pocao',1)");
    game = dungeon.act(store, "a", "curar", saturday + 4, (min) => min);
    assert.equal(
      store.get(
        "SELECT quantity FROM inventory WHERE user_id='a' AND item='pocao'",
      ).quantity,
      0,
    );
    assert.ok(game.playerHp < full);
    game = dungeon.act(store, "a", "habilidade", saturday + 5, (min) => min);
    assert.equal(game.focused, false);
    assert.ok(game.last.damage > 6);
    const state = JSON.parse(
      store.get("SELECT state FROM rpg_dungeons WHERE user_id='a'").state,
    );
    state.playerHp = 1;
    store.run(
      "UPDATE rpg_dungeons SET state=? WHERE user_id='a'",
      JSON.stringify(state),
    );
    game = dungeon.act(store, "a", "foco", saturday + 6, (min) => min);
    assert.equal(game.outcome, "derrota");
    assert.equal(store.user("a").wallet, 0);
    assert.equal(dungeon.start(store, "a", saturday + 7).stage, 1);
    assert.equal(dungeon.close(store, "a", saturday + 8), false);
    assert.equal(dungeon.status(store, "a", saturday + 9), null);
  } finally {
    store.close();
  }
});

test("prêmio incerto é recuperado após reinício sem duplicação", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "quanxi-dungeon-")),
    file = path.join(dir, "db.sqlite"),
    actor = "1@c.us";
  let store = new Store(file);
  try {
    store.setSetting("global", "antispam", "off");
    rpg.join(store, actor, "cacador");
    store.run("UPDATE rpg_players SET level=2 WHERE user_id=?", actor);
    dungeon.start(store, actor);
    for (let i = 0; i < 2; i++) {
      setNearWin(store, actor);
      dungeon.act(store, actor, "atacar");
    }
    setNearWin(store, actor);
    const registry = buildRegistry();
    let route = createRouter({
      store,
      registry,
      client: {},
      ownerId: "8@c.us",
      botId: "9@c.us",
      logger: { info() {}, error() {} },
    });
    let text,
      calls = 0;
    await route({
      from: actor,
      body: "!masmorraacao atacar",
      getChat: async () => ({ isGroup: false }),
      reply: async (value) => {
        if (calls++ === 0) throw Error("network");
        text = value;
      },
    });
    assert.match(text, /Não foi possível confirmar/);
    store.close();
    store = new Store(file);
    route = createRouter({
      store,
      registry,
      client: {},
      ownerId: "8@c.us",
      botId: "9@c.us",
      logger: { info() {}, error() {} },
    });
    let result;
    await route({
      from: actor,
      body: "!masmorra",
      getChat: async () => ({ isGroup: false }),
      reply: async (value) => {
        result = value;
      },
    });
    assert.match(result, /180 lâminas/);
    assert.equal(store.user(actor).wallet, 180);
    assert.equal(
      store.get("SELECT wins FROM rpg_players WHERE user_id=?", actor).wins,
      1,
    );
    assert.match(
      await registry.get("menurpg").run({ prefix: "?" }),
      /\?masmorraacao/,
    );
  } finally {
    store.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("jogada completa sem alterar estado manualmente e usa os atributos reais", () => {
  const store = setup();
  try {
    store.user("a");
    store.run("UPDATE users SET wallet=1000 WHERE id='a'");
    require("../src/systems/economy").trade(store, "a", "pocao", 2);
    let state = dungeon.start(store, "a", saturday),
      turns = 0;
    while (state.phase === "playing" && turns++ < 50) {
      const potion = store.get(
        "SELECT quantity FROM inventory WHERE user_id='a' AND item='pocao'",
      ).quantity;
      const action = state.playerHp <= 35 && potion ? "curar" : "atacar";
      state = dungeon.act(
        store,
        "a",
        action,
        saturday + turns,
        (min, max) => max - 1,
      );
    }
    assert.equal(state.outcome, "vitoria");
    assert.ok(turns < 50);
    assert.equal(
      store.get("SELECT wins FROM rpg_players WHERE user_id='a'").wins,
      1,
    );
    assert.equal(
      require("../src/systems/missions").progress(
        store,
        "a",
        "caca",
        saturday + turns,
      ).count,
      1,
    );
    assert.equal(dungeon.close(store, "a", saturday + turns + 1), true);
    assert.equal(
      store.get("SELECT wins FROM rpg_players WHERE user_id='a'").wins,
      1,
    );
  } finally {
    store.close();
  }
});

test("prazo, identidade e XP do grupo são isolados", () => {
  const store = setup(),
    other = "b";
  try {
    rpg.join(store, other, "hibrido");
    store.run("UPDATE rpg_players SET level=2 WHERE user_id=?", other);
    store.setSetting("active@g.us", "event:dxp", "on");
    const a = dungeon.start(store, "a", saturday, "active@g.us");
    const b = dungeon.start(store, other, saturday, "inactive@g.us");
    assert.equal(a.multiplier, 2);
    assert.equal(b.multiplier, 1);
    assert.equal(dungeon.status(store, other, saturday + 1).stage, 1);
    assert.equal(dungeon.status(store, "a", saturday + dungeon.DURATION), null);
    assert.equal(
      dungeon.start(store, "a", saturday + dungeon.DURATION, "inactive@g.us")
        .multiplier,
      1,
    );
    dungeon.start(store, other, saturday + dungeon.DURATION + 1);
    assert.equal(
      dungeon.close(store, other, saturday + dungeon.DURATION + 2),
      false,
    );
    assert.equal(
      dungeon.status(store, "a", saturday + dungeon.DURATION + 2).stage,
      1,
    );
  } finally {
    store.close();
  }
});

test("banco anterior recebe tabela da masmorra sem afetar combate existente", () => {
  const dir = fs.mkdtempSync(
      path.join(os.tmpdir(), "quanxi-dungeon-migration-"),
    ),
    file = path.join(dir, "db.sqlite");
  let store = new Store(file);
  try {
    rpg.join(store, "a", "cacador");
    rpg.begin(store, "a", false, () => 0);
    store.run("DROP TABLE rpg_dungeons");
    store.close();
    store = new Store(file);
    assert.equal(rpg.battleStatus(store, "a").enemy, "Demônio da Névoa");
    assert.equal(dungeon.status(store, "a"), null);
    assert.ok(
      store.get(
        "SELECT name FROM sqlite_master WHERE type='index' AND name='rpg_dungeons_expires'",
      ),
    );
  } finally {
    store.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("conclusão próxima da meia-noite conta para o dia UTC da vitória", () => {
  const store = setup(),
    before = Date.parse("2026-12-19T23:59:59Z"),
    after = Date.parse("2026-12-20T00:00:00Z");
  try {
    dungeon.start(store, "a", before);
    for (let i = 0; i < 2; i++) {
      setNearWin(store, "a");
      dungeon.act(store, "a", "atacar", before, (min) => min);
    }
    setNearWin(store, "a");
    assert.equal(
      dungeon.act(store, "a", "atacar", after, (min) => min).outcome,
      "vitoria",
    );
    assert.ok(
      store.get(
        "SELECT 1 FROM mission_claims WHERE user_id='a' AND period='2026-12-20' AND mission='masmorra_lanternas'",
      ),
    );
    assert.throws(() => dungeon.start(store, "a", after + 1), /já concluiu/);
    assert.equal(
      dungeon.start(store, "a", Date.parse("2026-12-21T00:00:00Z")).stage,
      1,
    );
  } finally {
    store.close();
  }
});

test("evento de XP é fixado ao iniciar mesmo se a preferência mudar depois", () => {
  const store = setup(),
    group = "g@g.us";
  try {
    store.setSetting(group, "event:dxp", "on");
    dungeon.start(store, "a", saturday, group);
    store.setSetting(group, "event:dxp", "off");
    let state;
    for (let i = 0; i < 3; i++) {
      setNearWin(store, "a");
      state = dungeon.act(store, "a", "atacar", saturday + i + 1, (min) => min);
    }
    assert.equal(state.xp, 180);
    assert.equal(state.multiplier, 2);
  } finally {
    store.close();
  }
});

test("limpeza de masmorras vencidas é limitada e transacional", () => {
  const store = setup();
  try {
    store.tx(() => {
      for (let i = 0; i < 250; i++) {
        const id = `old-${i}`;
        rpg.join(store, id, "cacador");
        store.run(
          "INSERT INTO rpg_dungeons VALUES(?,?,?)",
          id,
          '{"phase":"finished","outcome":"derrota"}',
          1000 + i,
        );
      }
      rpg.join(store, "valid", "cacador");
      store.run(
        "INSERT INTO rpg_dungeons VALUES(?,?,?)",
        "valid",
        '{"phase":"finished","outcome":"derrota"}',
        5000,
      );
    });
    store.db.exec(
      "CREATE TRIGGER fail_dungeon_open BEFORE INSERT ON rpg_dungeons BEGIN SELECT RAISE(ABORT,'synthetic'); END",
    );
    assert.throws(() => dungeon.start(store, "a", 2000), /synthetic/);
    assert.equal(
      store.get("SELECT COUNT(*) AS n FROM rpg_dungeons WHERE expires<=2000").n,
      250,
    );
    store.db.exec("DROP TRIGGER fail_dungeon_open");
    dungeon.start(store, "a", 2000);
    assert.equal(
      store.get("SELECT COUNT(*) AS n FROM rpg_dungeons WHERE expires<=2000").n,
      150,
    );
    assert.ok(store.get("SELECT 1 FROM rpg_dungeons WHERE user_id='valid'"));
    const plan = store
      .all(
        "EXPLAIN QUERY PLAN SELECT rowid FROM rpg_dungeons WHERE expires<=? ORDER BY expires LIMIT 100",
        2000,
      )
      .map((row) => row.detail)
      .join(" ");
    assert.match(plan, /rpg_dungeons_expires/);
  } finally {
    store.close();
  }
});

test("cada sala informa sua fraqueza e aplica bônus somente à ação correspondente", () => {
  const store = setup();
  try {
    let game = dungeon.start(store, "a", saturday);
    assert.equal(game.weakness, "habilidade");
    game = dungeon.act(store, "a", "atacar", saturday + 1, (min) => min);
    assert.equal(game.last.damage, 15);
    assert.equal(game.last.weakness, false);
    game = dungeon.act(store, "a", "habilidade", saturday + 2, (min) => min);
    assert.equal(game.last.damage, 16);
    assert.equal(game.last.weakness, true);
    setNearWin(store, "a");
    game = dungeon.act(store, "a", "atacar", saturday + 3, (min) => min);
    assert.equal(game.weakness, "atacar");
    game = dungeon.act(store, "a", "atacar", saturday + 4, (min) => min);
    assert.equal(game.last.damage, 18);
    assert.equal(game.last.weakness, true);
    setNearWin(store, "a");
    game = dungeon.act(store, "a", "atacar", saturday + 5, (min) => min);
    assert.equal(game.weakness, "habilidade");
  } finally {
    store.close();
  }
});

test("consulta da masmorra mostra pista, fraqueza e prefixo configurado", async () => {
  const store = setup(),
    registry = buildRegistry();
  try {
    dungeon.start(store, "a");
    const text = await registry
      .get("masmorra")
      .run({ store, actor: "a", prefix: "?" });
    assert.match(text, /Vigia de Vidro/);
    assert.match(text, /Fraqueza: habilidade \(\+3 de dano\)/);
    assert.match(text, /\?masmorraacao/);
  } finally {
    store.close();
  }
});
