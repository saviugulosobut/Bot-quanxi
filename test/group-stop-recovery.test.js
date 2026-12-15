"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"),
  os = require("node:os"),
  path = require("node:path");
const { Store } = require("../src/database/store");
const { buildRegistry } = require("../src/core/build-registry");
const { createRouter } = require("../src/core/router");
const stop = require("../src/systems/group-stop");

test("Stop recupera inscrições, código e resultado após falha sem revelar respostas antes do fim", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "quanxi-stop-result-")),
    file = path.join(dir, "db.sqlite"),
    group = "g@g.us",
    owner = "1@c.us",
    other = "2@c.us";
  let store = new Store(file);
  try {
    store.setSetting("global", "antispam", "off");
    stop.open(store, group, owner);
    assert.deepEqual(stop.status(store, group), {
      phase: "joining",
      players: 1,
    });
    stop.join(store, group, other);
    const started = stop.start(store, group, owner, Date.now(), () => 0);
    stop.submit(store, owner, started.code, ["abelha", "abacate", "amarelo"]);
    assert.deepEqual(stop.status(store, group), {
      phase: "playing",
      code: started.code,
      letter: "a",
      players: 2,
      received: 1,
    });
    const pendingContext = {
      store,
      chatId: group,
      actor: other,
      prefix: "!",
      args: [],
      client: {},
      chat: { isGroup: true, participants: [] },
    };
    const pending = await buildRegistry().get("stopatual").run(pendingContext);
    assert.match(pending, new RegExp(started.code));
    assert.match(pending, /respostas: 1\/2/);
    assert.doesNotMatch(pending, /abelha|abacate|amarelo/);
    stop.submit(store, other, started.code, ["anta", "amora", "azul"]);
    const participants = [owner, other].map((id) => ({
      id: { _serialized: id },
    }));
    const route = createRouter({
      store,
      registry: buildRegistry(),
      client: {},
      ownerId: owner,
      botId: "9@c.us",
      logger: { info() {}, error() {} },
    });
    let response,
      calls = 0;
    await route({
      from: group,
      author: owner,
      body: "!finalizarstop",
      getChat: async () => ({ isGroup: true, participants }),
      reply: async (text) => {
        if (calls++ === 0) throw Error("network");
        response = text;
      },
    });
    assert.match(response, /Não foi possível confirmar/);
    store.close();
    store = new Store(file);
    const result = stop.status(store, group);
    assert.equal(result.phase, "finished");
    assert.equal(result.letter, "a");
    assert.equal(result.results.length, 2);
    assert.throws(() => stop.finish(store, group, owner), /não há rodada/);
    assert.equal(
      store.get(
        "SELECT SUM(points) AS n FROM game_scores WHERE chat_id=?",
        group,
      ).n,
      12,
    );
    const sent = [];
    const c = {
      store,
      chatId: group,
      actor: other,
      ownerId: owner,
      prefix: "!",
      client: {},
      chat: { isGroup: true, participants },
      message: { reply: async (...args) => sent.push(args) },
    };
    await buildRegistry().get("stopatual").run(c);
    assert.match(sent[0][0], /STOP · A/);
    assert.match(sent[0][0], /abelha/);
    assert.doesNotMatch(sent[0][0], /@1\b/);
    assert.deepEqual(sent[0][2].mentions, [other]);
    assert.equal(stop.close(store, group, owner), true);
    assert.equal(
      store.get(
        "SELECT SUM(points) AS n FROM game_scores WHERE chat_id=?",
        group,
      ).n,
      12,
    );
  } finally {
    store.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("nova rodada de Stop substitui resultado concluído sem pontuar novamente", () => {
  const store = new Store(":memory:");
  try {
    stop.open(store, "g", "a", 0);
    stop.join(store, "g", "b", 1);
    const start = stop.start(store, "g", "a", 2, () => 0);
    stop.submit(store, "a", start.code, ["abelha", "abacate", "amarelo"], 3);
    stop.submit(store, "b", start.code, ["anta", "amora", "azul"], 4);
    stop.finish(store, "g", "a", 5);
    stop.open(store, "g", "b", 6);
    assert.deepEqual(stop.status(store, "g", 7), {
      phase: "joining",
      players: 1,
    });
    assert.equal(
      store.get("SELECT SUM(points) AS n FROM game_scores WHERE chat_id='g'").n,
      12,
    );
  } finally {
    store.close();
  }
});
