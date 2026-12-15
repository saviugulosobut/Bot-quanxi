"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"),
  os = require("node:os"),
  path = require("node:path");
const { Store } = require("../src/database/store");
const { buildRegistry } = require("../src/core/build-registry");
const { createRouter } = require("../src/core/router");
const tribunal = require("../src/systems/tribunal");

test("tribunal recupera decisão após resposta perdida e não mantém falas ou votos individuais", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "quanxi-tribunal-result-")),
    file = path.join(dir, "db.sqlite"),
    group = "g@g.us",
    ids = ["1@c.us", "2@c.us", "3@c.us"];
  let store = new Store(file);
  try {
    store.setSetting("global", "antispam", "off");
    tribunal.open(store, group, ids[0]);
    tribunal.join(store, group, ids[1]);
    tribunal.join(store, group, ids[2]);
    tribunal.start(store, group, ids[0], Date.now(), () => 0);
    for (const id of ids)
      tribunal.speak(store, group, id, "fala privada sintética");
    tribunal.vote(store, group, ids[0], "1");
    tribunal.vote(store, group, ids[1], "2");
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
      author: ids[2],
      body: "!votartribunal 1",
      getChat: async () => ({ isGroup: true, participants }),
      reply: async (text) => {
        if (calls++ === 0) throw Error("network");
        response = text;
      },
    });
    assert.match(response, /Não foi possível confirmar/);
    store.close();
    store = new Store(file);
    const state = tribunal.status(store, group);
    assert.equal(state.done, true);
    assert.deepEqual(state.counts, [2, 1]);
    const stored = store.get(
      "SELECT state FROM party_sessions WHERE group_id=? AND kind='tribunal'",
      group,
    ).state;
    assert.doesNotMatch(stored, /fala privada sintética|votes|players/);
    assert.throws(
      () => tribunal.vote(store, group, ids[2], "1"),
      /não está aberta/,
    );
    const c = {
      store,
      chatId: group,
      actor: ids[0],
      prefix: "!",
      client: {},
      chat: { isGroup: true, participants },
    };
    assert.match(
      await buildRegistry().get("tribunalatual").run(c),
      /Decisão: opção 1/,
    );
    assert.equal(tribunal.close(store, group, ids[0]), true);
  } finally {
    store.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("um novo tribunal substitui o resultado anterior", () => {
  const store = new Store(":memory:"),
    group = "g@g.us";
  try {
    tribunal.open(store, group, "host", 0);
    tribunal.join(store, group, "one", 1);
    tribunal.join(store, group, "two", 1);
    tribunal.start(store, group, "host", 2, () => 0);
    for (const user of ["host", "one", "two"])
      tribunal.speak(store, group, user, "fala", 3);
    tribunal.vote(store, group, "host", 1, 4);
    tribunal.vote(store, group, "one", 1, 4);
    tribunal.finish(store, group, "host", 5);
    tribunal.open(store, group, "another", 6);
    assert.deepEqual(tribunal.status(store, group, 6), {
      joining: true,
      players: 1,
    });
    assert.throws(() => tribunal.close(store, group, "host", 7), /apenas/);
    assert.equal(tribunal.close(store, group, "another", 7), false);
  } finally {
    store.close();
  }
});
