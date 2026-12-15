"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"),
  os = require("node:os"),
  path = require("node:path");
const { Store } = require("../src/database/store");
const { buildRegistry } = require("../src/core/build-registry");
const { createRouter } = require("../src/core/router");
const games = require("../src/systems/games"),
  sessions = require("../src/systems/game-sessions"),
  { playGrid } = require("../src/systems/grid-games");

test("resultado individual sobrevive a resposta perdida e reinício sem repetir pontos", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "quanxi-game-result-")),
    file = path.join(dir, "db.sqlite"),
    actor = "1@c.us";
  let store = new Store(file);
  try {
    store.setSetting("global", "antispam", "off");
    games.start(store, actor, actor, "quiz", () => 0);
    const registry = buildRegistry();
    let route = createRouter({
      store,
      registry,
      client: {},
      ownerId: "8@c.us",
      botId: "9@c.us",
      logger: { info() {}, error() {} },
    });
    let reply,
      calls = 0;
    await route({
      from: actor,
      body: "!responder quiz 56",
      getChat: async () => ({ isGroup: false }),
      reply: async (value) => {
        if (calls++ === 0) throw Error("network");
        reply = value;
      },
    });
    assert.match(reply, /Não foi possível confirmar/);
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
    async function send(from, body) {
      let result;
      await route({
        from,
        body,
        getChat: async () => ({ isGroup: false }),
        reply: async (value) => {
          result = value;
        },
      });
      return result;
    }
    assert.match(await send(actor, "!resultadojogo quiz"), /Acertou.*56/);
    assert.match(
      await send("2@c.us", "!resultadojogo quiz"),
      /não há resultado/i,
    );
    assert.match(await send(actor, "!responder quiz 56"), /não existe sessão/);
    assert.equal(
      store.get(
        "SELECT points FROM game_scores WHERE chat_id=? AND user_id=?",
        actor,
        actor,
      ).points,
      1,
    );
    assert.match(await send(actor, "!resultadojogo quiz apagar"), /removido/i);
    assert.equal(
      store.get(
        "SELECT points FROM game_scores WHERE chat_id=? AND user_id=?",
        actor,
        actor,
      ).points,
      1,
    );
    assert.match(
      await registry.get("menujogos").run({ prefix: "?" }),
      /\?resultadojogo/,
    );
  } finally {
    store.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("resultados são isolados por tipo e conversa, expiram e nova rodada substitui", () => {
  const store = new Store(":memory:"),
    now = 1000;
  try {
    games.start(store, "g", "a", "quiz", () => 0, now);
    assert.match(
      games.answer(store, "g", "a", "quiz", "56", now + 1),
      /Acertou/,
    );
    assert.match(sessions.recentResult(store, "g", "a", "quiz", now + 2), /56/);
    assert.equal(sessions.recentResult(store, "h", "a", "quiz", now + 2), null);
    assert.equal(sessions.recentResult(store, "g", "b", "quiz", now + 2), null);
    assert.equal(
      sessions.recentResult(store, "g", "a", "forca", now + 2),
      null,
    );
    assert.equal(
      sessions.recentResult(
        store,
        "g",
        "a",
        "quiz",
        now + 1 + sessions.TIMEOUT,
      ),
      null,
    );
    games.start(store, "g", "a", "quiz", () => 0, now + 3);
    assert.equal(sessions.recentResult(store, "g", "a", "quiz", now + 4), null);
    assert.equal(games.status(store, "g", "a", "quiz", now + 4).remaining, 2);
  } finally {
    store.close();
  }
});

test("tabuleiros também guardam final e falha ao gravá-lo reverte a pontuação", () => {
  const store = new Store(":memory:"),
    now = 1000;
  try {
    sessions.save(
      store,
      "g",
      "a",
      "velha",
      ["X", "X", null, "O", "O", null, null, null, null],
      now,
    );
    store.db.exec(
      "CREATE TRIGGER fail_game_result BEFORE INSERT ON game_recent_results BEGIN SELECT RAISE(ABORT,'synthetic'); END",
    );
    assert.throws(
      () => playGrid(store, "g", "a", "velha", ["3"], () => 0, now + 1),
      /synthetic/,
    );
    assert.equal(store.get("SELECT COUNT(*) AS n FROM game_scores").n, 0);
    assert.ok(sessions.read(store, "g", "a", "velha", now + 2));
    store.db.exec("DROP TRIGGER fail_game_result");
    assert.match(
      playGrid(store, "g", "a", "velha", ["3"], () => 0, now + 3),
      /Você venceu/,
    );
    assert.match(
      sessions.recentResult(store, "g", "a", "velha", now + 4),
      /Você venceu/,
    );
    assert.equal(
      store.get(
        "SELECT points FROM game_scores WHERE chat_id='g' AND user_id='a'",
      ).points,
      1,
    );
    playGrid(store, "g", "a", "velha", [], () => 0, now + 5);
    assert.equal(
      sessions.recentResult(store, "g", "a", "velha", now + 6),
      null,
    );
  } finally {
    store.close();
  }
});

test("derrota é recuperável sem pontos e falha ao salvar vitória mantém a pergunta", () => {
  const store = new Store(":memory:"),
    now = 1000;
  try {
    games.start(store, "g", "a", "quiz", () => 0, now);
    games.answer(store, "g", "a", "quiz", "errado", now + 1);
    assert.match(
      games.answer(store, "g", "a", "quiz", "errado", now + 2),
      /Fim de jogo/,
    );
    assert.match(sessions.recentResult(store, "g", "a", "quiz", now + 3), /56/);
    assert.equal(store.get("SELECT COUNT(*) AS n FROM game_scores").n, 0);
    games.start(store, "g", "a", "quiz", () => 0, now + 4);
    store.db.exec(
      "CREATE TRIGGER fail_answer_result BEFORE INSERT ON game_recent_results BEGIN SELECT RAISE(ABORT,'synthetic'); END",
    );
    assert.throws(
      () => games.answer(store, "g", "a", "quiz", "56", now + 5),
      /synthetic/,
    );
    assert.equal(games.status(store, "g", "a", "quiz", now + 6).remaining, 2);
    assert.equal(store.get("SELECT COUNT(*) AS n FROM game_scores").n, 0);
    store.db.exec("DROP TRIGGER fail_answer_result");
    assert.match(
      games.answer(store, "g", "a", "quiz", "56", now + 7),
      /Acertou/,
    );
    assert.equal(
      store.get(
        "SELECT points FROM game_scores WHERE chat_id='g' AND user_id='a'",
      ).points,
      1,
    );
  } finally {
    store.close();
  }
});

test("atualização adiciona tabela de resultados sem perder sessão anterior", () => {
  const dir = fs.mkdtempSync(
      path.join(os.tmpdir(), "quanxi-game-result-migration-"),
    ),
    file = path.join(dir, "db.sqlite");
  let store = new Store(file);
  try {
    games.start(store, "g", "a", "quiz", () => 0, 1000);
    store.run("DROP TABLE game_recent_results");
    store.close();
    store = new Store(file);
    assert.match(
      games.status(store, "g", "a", "quiz", 1001).prompt,
      /7 vezes 8/,
    );
    assert.equal(sessions.recentResult(store, "g", "a", "quiz", 1001), null);
    assert.ok(
      store.get(
        "SELECT name FROM sqlite_master WHERE type='index' AND name='game_recent_results_expires'",
      ),
    );
  } finally {
    store.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
