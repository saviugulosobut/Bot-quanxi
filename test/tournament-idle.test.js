"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Store } = require("../src/database/store");
const tournament = require("../src/systems/tournament");
const { buildRegistry } = require("../src/core/build-registry");

function started(store) {
  tournament.open(store, "g", "a", 0);
  for (const id of ["b", "c", "d"]) tournament.join(store, "g", id, 1);
  return tournament.start(store, "g", "a", 2, (n) => n - 1);
}
test("apenas anfitrião passa turno parado e tempo reinicia após jogada", () => {
  const store = new Store(":memory:");
  try {
    let game = started(store);
    assert.throws(() => tournament.skip(store, "g", "b", 120002), /apenas/);
    assert.throws(
      () => tournament.skip(store, "g", "a", 120001),
      /dois minutos/,
    );
    tournament.play(store, "g", game.match.players[0], 1, 100000);
    assert.throws(
      () => tournament.skip(store, "g", "a", 220000 - 1),
      /dois minutos/,
    );
    game = tournament.skip(store, "g", "a", 220000);
    assert.equal(game.winner, "a");
    assert.throws(
      () => tournament.skip(store, "g", "a", 220001),
      /dois minutos/,
    );
    assert.throws(() => tournament.skip(store, "other", "a", 400000), /não há/);
  } finally {
    store.close();
  }
});

test("comando informa a concessão e usa o prefixo configurado", async () => {
  const store = new Store(":memory:"),
    reg = buildRegistry(),
    group = "g@g.us";
  try {
    tournament.open(store, group, "a");
    for (const id of ["b", "c", "d"]) tournament.join(store, group, id);
    tournament.start(store, group, "a", Date.now(), (n) => n - 1);
    const row = store.get(
      "SELECT state FROM party_sessions WHERE group_id=? AND kind='torneio'",
      group,
    );
    const game = JSON.parse(row.state);
    game.match.turnStarted = Date.now() - 120000;
    store.run(
      "UPDATE party_sessions SET state=? WHERE group_id=? AND kind='torneio'",
      JSON.stringify(game),
      group,
    );
    let response = "";
    const ctx = {
      store,
      chatId: group,
      actor: "a",
      prefix: "?",
      chat: {
        isGroup: true,
        participants: ["a", "b", "c", "d"].map((id) => ({
          id: { _serialized: id },
        })),
      },
      client: {},
      message: {
        reply: async (text) => {
          response = text;
        },
      },
    };
    await reg.get("passartorneio").run(ctx);
    assert.match(response, /partida foi concedida ao adversário/);
    assert.match(response, /\?passartorneio/);
    assert.match(
      await reg.get("menujogos").run({ prefix: "?" }),
      /\?passartorneio/,
    );
  } finally {
    store.close();
  }
});
test("sessão antiga respeita prazo e passagem final premia campeão uma vez", () => {
  const store = new Store(":memory:");
  try {
    started(store);
    const row = store.get(
      "SELECT state FROM party_sessions WHERE group_id='g' AND kind='torneio'",
    );
    const state = JSON.parse(row.state);
    delete state.match.turnStarted;
    store.run(
      "UPDATE party_sessions SET state=?,expires=? WHERE group_id='g' AND kind='torneio'",
      JSON.stringify(state),
      20 * 60000 + 2,
    );
    assert.throws(
      () => tournament.skip(store, "g", "a", 120001),
      /dois minutos/,
    );
    let game = tournament.skip(store, "g", "a", 120002);
    game = tournament.skip(store, "g", "a", 240002);
    const expected = game.match.players[1];
    store.db.exec(
      "CREATE TRIGGER fail_tournament_score BEFORE INSERT ON game_scores BEGIN SELECT RAISE(ABORT,'synthetic'); END",
    );
    assert.throws(() => tournament.skip(store, "g", "a", 360002), /synthetic/);
    assert.deepEqual(
      tournament.status(store, "g", 360002).match.players,
      game.match.players,
    );
    store.db.exec("DROP TRIGGER fail_tournament_score");
    game = tournament.skip(store, "g", "a", 360002);
    assert.equal(game.champion, expected);
    assert.equal(
      store.get(
        "SELECT points FROM game_scores WHERE chat_id=? AND user_id=?",
        "g",
        expected,
      ).points,
      5,
    );
    assert.throws(() => tournament.skip(store, "g", "a", 360003), /não há/);
    assert.equal(tournament.status(store, "g", 360003).champion, expected);
  } finally {
    store.close();
  }
});
