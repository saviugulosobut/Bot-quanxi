"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { Store } = require("../src/database/store");
const { buildRegistry } = require("../src/core/build-registry");
const { createRouter } = require("../src/core/router");
const tribunal = require("../src/systems/tribunal");

test("transfer preserves votes and allows the new host to finish after two votes", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "tribunal-host-"));
  const file = path.join(dir, "test.sqlite");
  let store = new Store(file);
  try {
    tribunal.open(store, "g", "a", 0);
    tribunal.join(store, "g", "b", 1);
    tribunal.join(store, "g", "c", 1);
    tribunal.open(store, "h", "x", 0);
    assert.throws(
      () => tribunal.takeHost(store, "g", "b", 120000),
      /aguarde 1 segundo/,
    );
    assert.throws(
      () => tribunal.takeHost(store, "g", "stranger", 120001),
      /participantes/,
    );
    assert.equal(tribunal.takeHost(store, "g", "b", 120001), "joining");
    assert.throws(
      () => tribunal.start(store, "g", "a", 120002),
      /responsável atual/,
    );
    tribunal.start(store, "g", "b", 120002, () => 0);
    tribunal.speak(store, "g", "a", "Fala pública A", 120003);
    tribunal.speak(store, "g", "b", "Fala pública B", 120004);
    tribunal.speak(store, "g", "c", "Fala pública C", 120005);
    tribunal.vote(store, "g", "a", 1, 120006);
    assert.equal(tribunal.takeHost(store, "g", "c", 240006), "voting");
    assert.throws(
      () => tribunal.finish(store, "g", "c", 240006),
      /ao menos dois votos/,
    );
    tribunal.vote(store, "g", "b", 2, 240007);
    assert.throws(
      () => tribunal.takeHost(store, "g", "b", 360006),
      /aguarde 1 segundo/,
    );
    store.close();
    store = new Store(file);
    assert.equal(tribunal.takeHost(store, "g", "b", 360007), "voting");
    assert.equal(tribunal.status(store, "g", 360007).votes, 2);
    assert.throws(
      () => tribunal.finish(store, "g", "c", 360007),
      /responsável atual/,
    );
    const result = tribunal.finish(store, "g", "b", 360007);
    assert.deepEqual(result.counts, [1, 1]);
    assert.equal(result.winner, 0);
    assert.equal(result.voters, 2);
    const saved = store.get(
      "SELECT state FROM party_sessions WHERE group_id='g' AND kind='tribunal'",
    ).state;
    assert.doesNotMatch(saved, /Fala pública|"votes"/);
    assert.throws(
      () => tribunal.takeHost(store, "g", "a", 480007),
      /não há tribunal ativo/,
    );
    assert.equal(tribunal.status(store, "h", 480007).players, 1);
    assert.equal(store.get("SELECT COUNT(*) AS n FROM game_scores").n, 0);
  } finally {
    store.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("legacy speaking turn keeps its wait and failed transfer is atomic", () => {
  const store = new Store(":memory:");
  try {
    tribunal.open(store, "g", "a", 0);
    tribunal.join(store, "g", "b", 1);
    tribunal.join(store, "g", "c", 1);
    tribunal.start(store, "g", "a", 2, () => 0);
    const row = store.get(
      "SELECT state FROM party_sessions WHERE group_id='g' AND kind='tribunal'",
    );
    const game = JSON.parse(row.state);
    delete game.turnStarted;
    store.run(
      "UPDATE party_sessions SET state=? WHERE group_id='g' AND kind='tribunal'",
      JSON.stringify(game),
    );
    const before = store.get(
      "SELECT state,expires FROM party_sessions WHERE group_id='g' AND kind='tribunal'",
    );
    store.db.exec(
      "CREATE TRIGGER fail_tribunal_host BEFORE UPDATE ON party_sessions BEGIN SELECT RAISE(ABORT,'synthetic'); END",
    );
    assert.throws(
      () => tribunal.takeHost(store, "g", "b", 120002),
      /synthetic/,
    );
    assert.deepEqual(
      store.get(
        "SELECT state,expires FROM party_sessions WHERE group_id='g' AND kind='tribunal'",
      ),
      before,
    );
    store.db.exec("DROP TRIGGER fail_tribunal_host");
    assert.equal(tribunal.takeHost(store, "g", "b", 120002), "arguments");
    assert.equal(tribunal.skip(store, "g", "b", 120002).player, "b");
  } finally {
    store.close();
  }
});

test("router restricts transfer to participants of the same tribunal", async () => {
  const store = new Store(":memory:");
  try {
    store.setSetting("global", "antispam", "off");
    const now = Date.now();
    tribunal.open(store, "g@g.us", "1@c.us", now - 120001);
    tribunal.join(store, "g@g.us", "2@c.us", now - 120000);
    tribunal.join(store, "g@g.us", "3@c.us", now - 120000);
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
      await send("g@g.us", "2@c.us", "!assumirtribunal extra"),
      /Use !assumirtribunal/,
    );
    assert.match(
      await send("g@g.us", "4@c.us", "!assumirtribunal"),
      /apenas participantes/,
    );
    assert.match(
      await send("h@g.us", "2@c.us", "!assumirtribunal"),
      /não há tribunal ativo/,
    );
    assert.match(
      await send("g@g.us", "2@c.us", "!assumirtribunal"),
      /assumiu o tribunal/,
    );
    assert.match(
      await send("g@g.us", "1@c.us", "!iniciartribunal"),
      /responsável atual/,
    );
    assert.match(
      await send("g@g.us", "2@c.us", "!iniciartribunal"),
      /TRIBUNAL FICTÍCIO/,
    );
  } finally {
    store.close();
  }
});
