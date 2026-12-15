"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"),
  os = require("node:os"),
  path = require("node:path");
const { Store } = require("../src/database/store");
const { buildRegistry } = require("../src/core/build-registry");
const { createRouter } = require("../src/core/router");
const tournament = require("../src/systems/tournament");

test("torneio recupera tabuleiro e campeão após perda de resposta e reinício", async () => {
  const dir = fs.mkdtempSync(
    path.join(os.tmpdir(), "quanxi-tournament-result-"),
  );
  const file = path.join(dir, "db.sqlite"),
    group = "g@g.us",
    ids = ["1@c.us", "2@c.us", "3@c.us", "4@c.us"];
  let store = new Store(file);
  try {
    store.setSetting("global", "antispam", "off");
    tournament.open(store, group, ids[0]);
    assert.equal(tournament.status(store, group).players, 1);
    for (const id of ids.slice(1)) tournament.join(store, group, id);
    let state = tournament.start(
      store,
      group,
      ids[0],
      Date.now(),
      (n) => n - 1,
    );
    state = tournament.forfeit(store, group, state.match.players[0]);
    state = tournament.forfeit(store, group, state.match.players[0]);
    const [winner, opponent] = state.match.players;
    for (const [id, pos] of [
      [winner, 1],
      [opponent, 4],
      [winner, 2],
      [opponent, 5],
    ])
      tournament.play(store, group, id, pos);
    assert.deepEqual(tournament.status(store, group).match.board.slice(0, 5), [
      "X",
      "X",
      null,
      "O",
      "O",
    ]);
    const participants = ids.map((id) => ({ id: { _serialized: id } }));
    const route = createRouter({
      store,
      registry: buildRegistry(),
      client: {},
      ownerId: "8@c.us",
      botId: "9@c.us",
      logger: { info() {}, error() {} },
    });
    let response,
      calls = 0;
    await route({
      from: group,
      author: winner,
      body: "!jogartorneio 3",
      getChat: async () => ({ isGroup: true, participants }),
      reply: async (text) => {
        if (calls++ === 0) throw Error("network");
        response = text;
      },
    });
    assert.match(response, /Não foi possível confirmar/);
    store.close();
    store = new Store(file);
    assert.equal(tournament.status(store, group).champion, winner);
    assert.equal(
      store.get(
        "SELECT points FROM game_scores WHERE chat_id=? AND user_id=?",
        group,
        winner,
      ).points,
      5,
    );
    assert.throws(() => tournament.play(store, group, winner, 3), /não há/);
    let result;
    const c = {
      store,
      chatId: group,
      actor: ids[0],
      prefix: "!",
      client: {},
      chat: { isGroup: true, participants },
      message: {
        reply: async (text) => {
          result = text;
        },
      },
    };
    await buildRegistry().get("torneioatual").run(c);
    assert.match(result, /conquistou 5 pontos/);
    assert.match(
      await buildRegistry().get("menujogos").run({ prefix: "?" }),
      /\?torneioatual/,
    );
    assert.equal(tournament.close(store, group, ids[0]), true);
    assert.equal(
      store.get(
        "SELECT points FROM game_scores WHERE chat_id=? AND user_id=?",
        group,
        winner,
      ).points,
      5,
    );
    tournament.open(store, group, ids[2]);
    assert.equal(tournament.status(store, group).players, 1);
  } finally {
    store.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("resultado de torneio é isolado, expira e pode ser substituído por nova rodada", () => {
  const store = new Store(":memory:"),
    group = "g@g.us";
  try {
    tournament.open(store, group, "host", 0);
    for (const id of ["one", "two", "three"])
      tournament.join(store, group, id, 1);
    let state = tournament.start(store, group, "host", 2, (n) => n - 1);
    while (!state.champion)
      state = tournament.forfeit(store, group, state.match.players[0], 3);
    assert.throws(() => tournament.status(store, "other@g.us", 4), /não há/);
    assert.throws(() => tournament.close(store, group, "one", 4), /apenas/);
    assert.throws(
      () => tournament.status(store, group, 3 + 20 * 60000),
      /não há/,
    );
    tournament.open(store, group, "new-host", 4);
    assert.deepEqual(tournament.status(store, group, 4), {
      joining: true,
      players: 1,
    });
    assert.equal(tournament.close(store, group, "new-host", 5), false);
    assert.equal(
      store.get(
        "SELECT points FROM game_scores WHERE chat_id=? AND user_id=?",
        group,
        state.champion,
      ).points,
      5,
    );
  } finally {
    store.close();
  }
});
