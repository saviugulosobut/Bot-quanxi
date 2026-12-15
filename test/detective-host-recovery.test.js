"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { Store } = require("../src/database/store");
const { buildRegistry } = require("../src/core/build-registry");
const { createRouter } = require("../src/core/router");
const detective = require("../src/systems/detective");

test("host transfer preserves clues and does not count as action for points", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "detective-host-"));
  const file = path.join(dir, "test.sqlite");
  let store = new Store(file);
  try {
    detective.open(store, "g", "a", 0);
    for (const id of ["b", "c", "d"]) detective.join(store, "g", id, 1);
    detective.start(store, "g", "a", 2, () => 0);
    const afterClue = detective.clue(store, "g", "a", 3).next;
    assert.throws(
      () => detective.takeHost(store, "g", "d", 120002),
      /aguarde 1 segundo/,
    );
    assert.throws(
      () => detective.takeHost(store, "g", "stranger", 120003),
      /participantes/,
    );
    store.close();
    store = new Store(file);
    assert.equal(detective.takeHost(store, "g", "d", 120003), "playing");
    assert.deepEqual(detective.status(store, "g", 120003), afterClue);
    assert.throws(
      () => detective.skip(store, "g", "a", 120003),
      /responsável atual/,
    );
    assert.equal(detective.skip(store, "g", "d", 120003).player, "c");
    const result = detective.accuse(store, "g", "c", "Mara", 120004);
    assert.equal(result.won, true);
    assert.equal(result.rewarded, 2);
    assert.equal(
      store.get("SELECT SUM(points) AS n FROM game_scores WHERE chat_id='g'").n,
      2,
    );
    assert.equal(
      store.get(
        "SELECT points FROM game_scores WHERE chat_id='g' AND user_id='d'",
      ),
      undefined,
    );
    assert.throws(
      () => detective.takeHost(store, "g", "b", 240004),
      /não há investigação ativa/,
    );
    assert.equal(detective.close(store, "g", "d", 240004), true);
    assert.equal(
      store.get("SELECT SUM(points) AS n FROM game_scores WHERE chat_id='g'").n,
      2,
    );
  } finally {
    store.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("legacy turn timing and failed updates remain consistent during transfer", () => {
  const store = new Store(":memory:");
  try {
    detective.open(store, "g", "a", 0);
    detective.join(store, "g", "b", 1);
    detective.start(store, "g", "a", 2, () => 0);
    const row = store.get(
      "SELECT state FROM party_sessions WHERE group_id='g' AND kind='detetivegrupo'",
    );
    const state = JSON.parse(row.state);
    delete state.turnStarted;
    store.run(
      "UPDATE party_sessions SET state=? WHERE group_id='g' AND kind='detetivegrupo'",
      JSON.stringify(state),
    );
    const before = store.get(
      "SELECT state,expires FROM party_sessions WHERE group_id='g' AND kind='detetivegrupo'",
    );
    store.db.exec(
      "CREATE TRIGGER fail_detective_host BEFORE UPDATE ON party_sessions BEGIN SELECT RAISE(ABORT,'synthetic'); END",
    );
    assert.throws(
      () => detective.takeHost(store, "g", "b", 120002),
      /synthetic/,
    );
    assert.deepEqual(
      store.get(
        "SELECT state,expires FROM party_sessions WHERE group_id='g' AND kind='detetivegrupo'",
      ),
      before,
    );
    store.db.exec("DROP TRIGGER fail_detective_host");
    assert.equal(detective.takeHost(store, "g", "b", 120002), "playing");
    assert.equal(detective.skip(store, "g", "b", 120002).player, "b");
  } finally {
    store.close();
  }
});

test("router restricts transfer to an enrolled participant in the correct group", async () => {
  const store = new Store(":memory:");
  try {
    store.setSetting("global", "antispam", "off");
    const now = Date.now();
    detective.open(store, "g@g.us", "1@c.us", now - 120001);
    detective.join(store, "g@g.us", "2@c.us", now - 120000);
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
      await send("g@g.us", "2@c.us", "!assumirdetetive extra"),
      /Use !assumirdetetive/,
    );
    assert.match(
      await send("g@g.us", "3@c.us", "!assumirdetetive"),
      /apenas participantes/,
    );
    assert.match(
      await send("h@g.us", "2@c.us", "!assumirdetetive"),
      /não há investigação ativa/,
    );
    assert.match(
      await send("g@g.us", "2@c.us", "!assumirdetetive"),
      /assumiu a investigação/,
    );
    assert.match(
      await send("g@g.us", "1@c.us", "!iniciardetetive"),
      /responsável atual/,
    );
    assert.match(await send("g@g.us", "2@c.us", "!iniciardetetive"), /ficção/);
  } finally {
    store.close();
  }
});
