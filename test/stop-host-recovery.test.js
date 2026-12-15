"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { Store } = require("../src/database/store");
const { buildRegistry } = require("../src/core/build-registry");
const { createRouter } = require("../src/core/router");
const stop = require("../src/systems/group-stop");

test("Stop transfer preserves private answers across restart and requires the inactivity deadline", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "stop-host-"));
  let store = new Store(path.join(dir, "test.sqlite"));
  try {
    stop.open(store, "g", "a", 0);
    for (const user of ["b", "c", "d"]) stop.join(store, "g", user, 1);
    assert.throws(
      () => stop.takeHost(store, "g", "b", 120000),
      /aguarde 1 segundo/,
    );
    assert.throws(
      () => stop.takeHost(store, "g", "outsider", 120001),
      /participantes/,
    );
    assert.equal(stop.status(store, "g", 120000).phase, "joining");
    assert.equal(stop.takeHost(store, "g", "b", 120001), "joining");
    assert.throws(
      () => stop.start(store, "g", "a", 120002),
      /responsável atual/,
    );
    const round = stop.start(store, "g", "b", 120002, () => 0);
    stop.submit(store, "a", round.code, ["abelha", "amora", "azul"], 120003);
    stop.submit(store, "c", round.code, ["anta", "amora", "anil"], 120004);
    assert.throws(
      () => stop.takeHost(store, "g", "d", 240003),
      /aguarde 1 segundo/,
    );
    assert.equal(stop.status(store, "g", 240003).received, 2);
    const before = store.get(
      "SELECT state,expires FROM party_sessions WHERE group_id='g' AND kind='stopgrupo'",
    );
    store.db.exec(
      "CREATE TRIGGER fail_stop_host BEFORE UPDATE ON party_sessions BEGIN SELECT RAISE(ABORT,'synthetic'); END",
    );
    assert.throws(() => stop.takeHost(store, "g", "d", 240004), /synthetic/);
    assert.deepEqual(
      store.get(
        "SELECT state,expires FROM party_sessions WHERE group_id='g' AND kind='stopgrupo'",
      ),
      before,
    );
    store.db.exec("DROP TRIGGER fail_stop_host");
    store.close();
    store = new Store(path.join(dir, "test.sqlite"));
    assert.equal(stop.takeHost(store, "g", "d", 240004), "playing");
    assert.throws(
      () => stop.finish(store, "g", "b", 240005),
      /responsável atual/,
    );
    const result = stop.finish(store, "g", "d", 240005);
    assert.deepEqual(
      result.results.map(({ id, points }) => [id, points]),
      [
        ["a", 5],
        ["c", 5],
      ],
    );
    assert.equal(
      store.get("SELECT SUM(points) AS n FROM game_scores WHERE chat_id='g'").n,
      10,
    );
    assert.throws(
      () => stop.takeHost(store, "g", "a", 360005),
      /não há Stop ativo/,
    );
    assert.equal(stop.close(store, "g", "d", 360005), true);
    assert.equal(
      store.get("SELECT SUM(points) AS n FROM game_scores WHERE chat_id='g'").n,
      10,
    );
  } finally {
    store.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("Stop transfer never bypasses minimum answers or group and command permissions", async () => {
  const store = new Store(":memory:");
  try {
    store.setSetting("global", "antispam", "off");
    const now = Date.now();
    stop.open(store, "g@g.us", "1@c.us", now - 120001);
    stop.join(store, "g@g.us", "2@c.us", now - 120000);
    const route = createRouter({
      store,
      registry: buildRegistry(),
      client: {},
      ownerId: "8@c.us",
      botId: "9@c.us",
      logger: { info() {}, error() {} },
    });
    async function send(group, actor, body) {
      const responses = [];
      await route({
        from: group,
        author: actor,
        body,
        getChat: async () => ({ isGroup: true, participants: [] }),
        reply: async (text) => responses.push(text),
      });
      assert.equal(responses.length, 1);
      return responses[0];
    }
    assert.match(
      await send("g@g.us", "2@c.us", "!assumirstop extra"),
      /Use !assumirstop/,
    );
    assert.match(
      await send("h@g.us", "2@c.us", "!assumirstop"),
      /não há Stop ativo/,
    );
    assert.match(
      await send("g@g.us", "3@c.us", "!assumirstop"),
      /apenas participantes/,
    );
    store.setSetting("g@g.us", "feature:Jogos", "off");
    assert.match(await send("g@g.us", "2@c.us", "!assumirstop"), /desativad/);
    store.setSetting("g@g.us", "feature:Jogos", "on");
    assert.match(
      await send("g@g.us", "2@c.us", "!assumirstop"),
      /assumiu o Stop/,
    );
    assert.match(
      await send("g@g.us", "1@c.us", "!iniciarstop"),
      /responsável atual/,
    );
    assert.match(await send("g@g.us", "2@c.us", "!iniciarstop"), /STOP/);
    assert.match(
      await send("g@g.us", "2@c.us", "!finalizarstop"),
      /ao menos duas respostas/,
    );
  } finally {
    store.close();
  }
});
