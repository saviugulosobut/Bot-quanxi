"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { Store } = require("../src/database/store");
const { buildRegistry } = require("../src/core/build-registry");
const { createRouter } = require("../src/core/router");
const tournament = require("../src/systems/tournament");

test("tournament takeover preserves board, brackets and one-time champion reward after restart", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "tournament-host-"));
  let store = new Store(path.join(dir, "test.sqlite"));
  try {
    tournament.open(store, "g", "a", 0);
    for (const user of ["b", "c", "d"]) tournament.join(store, "g", user, 1);
    assert.throws(
      () => tournament.takeHost(store, "g", "b", 120000),
      /aguarde 1 segundo/,
    );
    assert.throws(
      () => tournament.takeHost(store, "g", "x", 120001),
      /participantes/,
    );
    assert.equal(tournament.takeHost(store, "g", "b", 120001), "joining");
    assert.throws(
      () => tournament.start(store, "g", "a", 120002),
      /responsável atual/,
    );
    tournament.start(store, "g", "b", 120002, (n) => n - 1);
    tournament.play(store, "g", "a", 1, 120003);
    const board = tournament.status(store, "g", 240002);
    assert.throws(
      () => tournament.takeHost(store, "g", "c", 240002),
      /aguarde 1 segundo/,
    );
    store.close();
    store = new Store(path.join(dir, "test.sqlite"));
    assert.equal(tournament.takeHost(store, "g", "c", 240003), "playing");
    assert.deepEqual(tournament.status(store, "g", 240003), board);
    assert.throws(
      () => tournament.skip(store, "g", "b", 240003),
      /responsável atual/,
    );
    assert.equal(tournament.skip(store, "g", "c", 240003).winner, "a");
    assert.equal(tournament.forfeit(store, "g", "c", 240004).winner, "d");
    assert.equal(tournament.forfeit(store, "g", "d", 240005).champion, "a");
    assert.equal(
      store.get(
        "SELECT points FROM game_scores WHERE chat_id='g' AND user_id='a'",
      ).points,
      5,
    );
    assert.throws(
      () => tournament.takeHost(store, "g", "d", 360005),
      /não há torneio ativo/,
    );
    assert.equal(tournament.close(store, "g", "c", 360005), true);
    assert.equal(
      store.get(
        "SELECT points FROM game_scores WHERE chat_id='g' AND user_id='a'",
      ).points,
      5,
    );
  } finally {
    store.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("legacy tournament keeps the idle turn deadline and a failed takeover rolls back", () => {
  const store = new Store(":memory:");
  try {
    tournament.open(store, "g", "a", 0);
    for (const user of ["b", "c", "d"]) tournament.join(store, "g", user, 1);
    tournament.start(store, "g", "a", 2, (n) => n - 1);
    const state = JSON.parse(
      store.get(
        "SELECT state FROM party_sessions WHERE group_id='g' AND kind='torneio'",
      ).state,
    );
    delete state.match.turnStarted;
    store.run(
      "UPDATE party_sessions SET state=? WHERE group_id='g' AND kind='torneio'",
      JSON.stringify(state),
    );
    const before = store.get(
      "SELECT state,expires FROM party_sessions WHERE group_id='g' AND kind='torneio'",
    );
    store.db.exec(
      "CREATE TRIGGER fail_tournament_host BEFORE UPDATE ON party_sessions BEGIN SELECT RAISE(ABORT,'synthetic'); END",
    );
    assert.throws(
      () => tournament.takeHost(store, "g", "c", 120002),
      /synthetic/,
    );
    assert.deepEqual(
      store.get(
        "SELECT state,expires FROM party_sessions WHERE group_id='g' AND kind='torneio'",
      ),
      before,
    );
    store.db.exec("DROP TRIGGER fail_tournament_host");
    assert.equal(tournament.takeHost(store, "g", "c", 120002), "playing");
    assert.equal(tournament.skip(store, "g", "c", 120002).winner, "b");
  } finally {
    store.close();
  }
});

test("tournament takeover respects group, registration and disabled games in the router", async () => {
  const store = new Store(":memory:");
  try {
    store.setSetting("global", "antispam", "off");
    const now = Date.now();
    tournament.open(store, "g@g.us", "1@c.us", now - 120001);
    tournament.join(store, "g@g.us", "2@c.us", now - 120000);
    const route = createRouter({
      store,
      registry: buildRegistry(),
      client: {},
      ownerId: "8@c.us",
      botId: "9@c.us",
      logger: { info() {}, error() {} },
    });
    async function send(group, actor, body) {
      const replies = [];
      await route({
        from: group,
        author: actor,
        body,
        getChat: async () => ({ isGroup: true, participants: [] }),
        reply: async (text) => replies.push(text),
      });
      assert.equal(replies.length, 1);
      return replies[0];
    }
    assert.match(
      await send("g@g.us", "2@c.us", "!assumirtorneio extra"),
      /Use !assumirtorneio/,
    );
    assert.match(
      await send("h@g.us", "2@c.us", "!assumirtorneio"),
      /não há torneio ativo/,
    );
    assert.match(
      await send("g@g.us", "3@c.us", "!assumirtorneio"),
      /participantes/,
    );
    store.setSetting("g@g.us", "feature:Jogos", "off");
    assert.match(
      await send("g@g.us", "2@c.us", "!assumirtorneio"),
      /desativad/,
    );
    store.setSetting("g@g.us", "feature:Jogos", "on");
    assert.match(
      await send("g@g.us", "2@c.us", "!assumirtorneio"),
      /assumiu o torneio/,
    );
    assert.match(
      await send("g@g.us", "2@c.us", "!iniciartorneio"),
      /pelo menos quatro/,
    );
  } finally {
    store.close();
  }
});
