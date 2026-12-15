"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { Store } = require("../src/database/store");
const party = require("../src/systems/party");
const { buildRegistry } = require("../src/core/build-registry");
const { createRouter } = require("../src/core/router");

test("bingo can transfer its host after inactivity and resume across a restart", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "bingo-recovery-"));
  const file = path.join(dir, "test.sqlite");
  let store = new Store(file);
  try {
    party.open(store, "g", "a", "bingo", 1000);
    party.join(store, "g", "b", "bingo", 1001);
    party.open(store, "h", "x", "bingo", 1000);
    party.join(store, "h", "y", "bingo", 1001);
    assert.throws(
      () => party.takeBingoHost(store, "g", "stranger", 121001),
      /participantes/,
    );
    assert.throws(
      () => party.takeBingoHost(store, "g", "a", 121001),
      /já é responsável/,
    );
    assert.throws(
      () => party.takeBingoHost(store, "g", "b", 121000),
      /aguarde 1 segundo/,
    );
    assert.equal(party.takeBingoHost(store, "g", "b", 121001), "joining");
    assert.throws(
      () => party.start(store, "g", "a", "bingo", 121002),
      /responsável atual/,
    );
    party.start(store, "g", "b", "bingo", 121002, () => 0);
    const before = party.card(store, "g", "a", 121003);
    assert.equal(
      party.draw(store, "g", "b", 121003, () => 0),
      1,
    );
    assert.throws(
      () => party.takeBingoHost(store, "g", "a", 241002),
      /aguarde 1 segundo/,
    );
    store.close();
    store = new Store(file);
    assert.equal(party.takeBingoHost(store, "g", "a", 241003), "playing");
    assert.deepEqual(party.card(store, "g", "a", 241004), {
      ...before,
      drawn: [1],
    });
    assert.throws(
      () => party.draw(store, "g", "b", 241004),
      /responsável atual/,
    );
    assert.equal(
      party.draw(store, "g", "a", 241004, () => 0),
      2,
    );
    assert.throws(
      () => party.close(store, "g", "b", "bingo", 241005),
      /responsável atual/,
    );
    assert.equal(party.close(store, "g", "a", "bingo", 241005), false);
    assert.equal(store.get("SELECT COUNT(*) AS n FROM game_scores").n, 0);
    assert.equal(
      party.start(store, "h", "x", "bingo", 241005, () => 0).count,
      2,
    );
  } finally {
    store.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("failed transfer rolls back the host and expiry; expired or finished games cannot transfer", () => {
  const store = new Store(":memory:");
  try {
    party.open(store, "g", "a", "bingo", 0);
    party.join(store, "g", "b", "bingo", 1);
    const before = store.get(
      "SELECT state,expires FROM party_sessions WHERE group_id='g' AND kind='bingo'",
    );
    store.db.exec(
      "CREATE TRIGGER fail_transfer BEFORE UPDATE ON party_sessions BEGIN SELECT RAISE(ABORT,'synthetic'); END",
    );
    assert.throws(
      () => party.takeBingoHost(store, "g", "b", 120001),
      /synthetic/,
    );
    assert.deepEqual(
      store.get(
        "SELECT state,expires FROM party_sessions WHERE group_id='g' AND kind='bingo'",
      ),
      before,
    );
    store.db.exec("DROP TRIGGER fail_transfer");
    assert.throws(
      () => party.takeBingoHost(store, "g", "b", before.expires),
      /não há bingo ativo/,
    );
    party.start(store, "g", "a", "bingo", 120002, (n) => n - 1);
    for (let i = 0; i < 9; i++)
      party.draw(store, "g", "a", 120003 + i, () => 0);
    party.bingo(store, "g", "a", 120012);
    assert.throws(
      () => party.takeBingoHost(store, "g", "b", 240012),
      /não há bingo ativo/,
    );
    assert.equal(
      store.get(
        "SELECT points FROM game_scores WHERE chat_id='g' AND user_id='a'",
      ).points,
      3,
    );
  } finally {
    store.close();
  }
});

test("router exposes transfer only to enrolled participants in their group", async () => {
  const store = new Store(":memory:");
  try {
    store.setSetting("global", "antispam", "off");
    const now = Date.now();
    party.open(store, "g@g.us", "1@c.us", "bingo", now - 120001);
    party.join(store, "g@g.us", "2@c.us", "bingo", now - 120000);
    const route = createRouter({
      store,
      registry: buildRegistry(),
      client: {},
      ownerId: "8@c.us",
      botId: "9@c.us",
      logger: { info() {}, error() {} },
    });
    async function send(group, author, body) {
      let response;
      await route({
        from: group,
        author,
        body,
        getChat: async () => ({ isGroup: true, participants: [] }),
        reply: async (text) => {
          response = text;
        },
      });
      return response;
    }
    assert.match(
      await send("g@g.us", "2@c.us", "!assumirbingo extra"),
      /Use !assumirbingo/,
    );
    assert.match(
      await send("g@g.us", "3@c.us", "!assumirbingo"),
      /apenas participantes/,
    );
    assert.match(
      await send("h@g.us", "2@c.us", "!assumirbingo"),
      /não há bingo ativo/,
    );
    assert.match(
      await send("g@g.us", "2@c.us", "!assumirbingo"),
      /Você assumiu a sala/,
    );
    assert.match(
      await send("g@g.us", "1@c.us", "!iniciarjogo bingo"),
      /responsável atual/,
    );
    assert.match(
      await send("g@g.us", "2@c.us", "!iniciarjogo bingo"),
      /Bingo começou/,
    );
  } finally {
    store.close();
  }
});
