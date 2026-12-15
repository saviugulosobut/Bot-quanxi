"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"),
  os = require("node:os"),
  path = require("node:path");
const { Store } = require("../src/database/store");
const { buildRegistry } = require("../src/core/build-registry");
const { createRouter } = require("../src/core/router");
const party = require("../src/systems/party");

function start(store, group, players, now = 0) {
  const code = party.open(store, group, players[0], "impostor", now);
  for (const player of players.slice(1))
    party.join(store, group, player, "impostor", now + 1);
  party.start(store, group, players[0], "impostor", now + 2, () => 0);
  return code;
}

test("partial impostor finish requires host, quorum and idle time and rewards only winners who voted", () => {
  const s = new Store(":memory:");
  try {
    start(s, "g", ["a", "b", "c", "d"]);
    party.vote(s, "g", "a", "b", 3);
    party.vote(s, "g", "b", "a", 4);
    assert.throws(
      () => party.finishImpostor(s, "g", "a", 120004),
      /pelo menos 3 votos/,
    );
    party.vote(s, "g", "c", "a", 5);
    assert.throws(
      () => party.finishImpostor(s, "g", "d", 120005),
      /responsável atual/,
    );
    assert.throws(
      () => party.finishImpostor(s, "g", "a", 120004),
      /dois minutos/,
    );
    const before = s.get(
      "SELECT state,expires FROM party_sessions WHERE group_id='g' AND kind='impostor'",
    );
    s.db.exec(
      "CREATE TRIGGER fail_impostor_score BEFORE INSERT ON game_scores BEGIN SELECT RAISE(ABORT,'synthetic'); END",
    );
    assert.throws(() => party.finishImpostor(s, "g", "a", 120005), /synthetic/);
    assert.deepEqual(
      s.get(
        "SELECT state,expires FROM party_sessions WHERE group_id='g' AND kind='impostor'",
      ),
      before,
    );
    assert.equal(s.get("SELECT COUNT(*) AS n FROM game_scores").n, 0);
    s.db.exec("DROP TRIGGER fail_impostor_score");
    const result = party.finishImpostor(s, "g", "a", 120005);
    assert.deepEqual(result, {
      done: true,
      caught: true,
      word: "biblioteca",
      partial: true,
      voters: 3,
      total: 4,
      rewarded: 2,
    });
    assert.deepEqual(
      s
        .all(
          "SELECT user_id,points FROM game_scores WHERE chat_id='g' ORDER BY user_id",
        )
        .map((row) => [row.user_id, row.points]),
      [
        ["b", 1],
        ["c", 1],
      ],
    );
    const saved = JSON.parse(
      s.get(
        "SELECT state FROM party_sessions WHERE group_id='g' AND kind='impostor'",
      ).state,
    );
    for (const key of ["players", "votes", "impostor", "hint"])
      assert.equal(Object.hasOwn(saved, key), false);
    assert.throws(
      () => party.finishImpostor(s, "g", "a", 120006),
      /não há votação/,
    );
    assert.equal(s.get("SELECT SUM(points) AS n FROM game_scores").n, 2);
  } finally {
    s.close();
  }
});

test("two thirds are required; an absent impostor wins a tied vote without earning points", () => {
  const s = new Store(":memory:");
  try {
    start(s, "g", ["a", "b", "c", "d", "e"]);
    for (const [user, target] of [
      ["b", "c"],
      ["c", "b"],
      ["d", "b"],
    ])
      party.vote(s, "g", user, target, 3);
    assert.throws(
      () => party.finishImpostor(s, "g", "a", 120003),
      /pelo menos 4 votos/,
    );
    party.vote(s, "g", "e", "c", 4);
    const result = party.finishImpostor(s, "g", "a", 120004);
    assert.equal(result.caught, false);
    assert.equal(result.rewarded, 0);
    assert.equal(s.get("SELECT COUNT(*) AS n FROM game_scores").n, 0);
  } finally {
    s.close();
  }
});

test("legacy rooms preserve last vote timing through host transfer", () => {
  const s = new Store(":memory:");
  try {
    start(s, "g", ["a", "b", "c", "d"]);
    for (const [user, target] of [
      ["a", "b"],
      ["b", "a"],
      ["c", "a"],
    ])
      party.vote(s, "g", user, target, 3);
    const row = s.get(
        "SELECT state FROM party_sessions WHERE group_id='g' AND kind='impostor'",
      ),
      state = JSON.parse(row.state);
    delete state.lastVoteAt;
    s.run(
      "UPDATE party_sessions SET state=? WHERE group_id='g' AND kind='impostor'",
      JSON.stringify(state),
    );
    assert.equal(party.takeImpostorHost(s, "g", "b", 120003), "playing");
    assert.equal(party.finishImpostor(s, "g", "b", 120003).rewarded, 2);
  } finally {
    s.close();
  }
});

test("partial result survives an uncertain reply and duplicate message after restart", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "impostor-partial-")),
    file = path.join(dir, "db.sqlite"),
    group = "g@g.us",
    ids = ["1@c.us", "2@c.us", "3@c.us", "4@c.us"],
    now = Date.now();
  let store = new Store(file);
  try {
    store.setSetting("global", "antispam", "off");
    start(store, group, ids, now - 120005);
    for (const [user, target] of [
      [ids[0], ids[1]],
      [ids[1], ids[0]],
      [ids[2], ids[0]],
    ])
      party.vote(store, group, user, target, now - 120000);
    const registry = buildRegistry(),
      makeRoute = () =>
        createRouter({
          store,
          registry,
          client: {},
          ownerId: "8@c.us",
          botId: "9@c.us",
          logger: { info() {}, error() {} },
        });
    let route = makeRoute();
    async function send(body, messageId, failFirst = false) {
      let result,
        calls = 0;
      await route({
        from: group,
        author: ids[0],
        body,
        id: messageId ? { _serialized: messageId } : undefined,
        getChat: async () => ({ isGroup: true, participants: [] }),
        reply: async (text) => {
          if (failFirst && calls++ === 0) throw Error("network");
          result = text;
        },
      });
      return result;
    }
    assert.match(
      await send("!finalizarimpostor extra"),
      /Use !finalizarimpostor/,
    );
    assert.match(
      await send("!finalizarimpostor", "partial-message", true),
      /Não foi possível confirmar/,
    );
    assert.equal(
      store.get(
        "SELECT SUM(points) AS n FROM game_scores WHERE chat_id=?",
        group,
      ).n,
      2,
    );
    store.close();
    store = new Store(file);
    route = makeRoute();
    const result = await send("!salajogo impostor");
    assert.match(result, /Encerramento antecipado: 3\/4 votos.*2 vencedor/);
    assert.doesNotMatch(result, /1@c\.us|2@c\.us|3@c\.us|4@c\.us/);
    assert.equal(
      await send("!finalizarimpostor", "partial-message"),
      undefined,
    );
    assert.equal(
      store.get(
        "SELECT SUM(points) AS n FROM game_scores WHERE chat_id=?",
        group,
      ).n,
      2,
    );
  } finally {
    store.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
