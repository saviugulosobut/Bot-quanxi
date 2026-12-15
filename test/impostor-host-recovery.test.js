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

test("impostor transfer preserves private roles, votes and scoring across restart", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "impostor-host-"));
  let store = new Store(path.join(dir, "test.sqlite"));
  try {
    const code = party.open(store, "g", "a", "impostor", 0);
    party.join(store, "g", "b", "impostor", 1);
    party.join(store, "g", "c", "impostor", 1);
    party.open(store, "h", "x", "impostor", 0);
    assert.throws(
      () => party.takeImpostorHost(store, "g", "b", 120000),
      /aguarde 1 segundo/,
    );
    assert.throws(
      () => party.takeImpostorHost(store, "g", "x", 120001),
      /participantes/,
    );
    assert.equal(party.takeImpostorHost(store, "g", "b", 120001), "joining");
    assert.throws(
      () => party.start(store, "g", "a", "impostor", 120002),
      /responsável atual/,
    );
    party.start(store, "g", "b", "impostor", 120002, () => 0);
    const role = party.role(store, "a", code, 120003);
    party.vote(store, "g", "a", "b", 120003);
    const before = store.get(
      "SELECT state,expires FROM party_sessions WHERE group_id='g' AND kind='impostor'",
    );
    assert.throws(
      () => party.takeImpostorHost(store, "g", "c", 240002),
      /aguarde 1 segundo/,
    );
    store.db.exec(
      "CREATE TRIGGER fail_impostor_host BEFORE UPDATE ON party_sessions BEGIN SELECT RAISE(ABORT,'synthetic'); END",
    );
    assert.throws(
      () => party.takeImpostorHost(store, "g", "c", 240003),
      /synthetic/,
    );
    assert.deepEqual(
      store.get(
        "SELECT state,expires FROM party_sessions WHERE group_id='g' AND kind='impostor'",
      ),
      before,
    );
    store.db.exec("DROP TRIGGER fail_impostor_host");
    store.close();
    store = new Store(path.join(dir, "test.sqlite"));
    assert.equal(party.takeImpostorHost(store, "g", "c", 240003), "playing");
    assert.deepEqual(party.role(store, "a", code, 240003), role);
    assert.equal(party.status(store, "g", "impostor", 240003).votes, 1);
    assert.throws(() => party.role(store, "x", code, 240003), /não participa/);
    assert.throws(
      () => party.close(store, "g", "b", "impostor", 240003),
      /responsável atual/,
    );
    party.vote(store, "g", "b", "a", 240004);
    assert.equal(party.vote(store, "g", "c", "a", 240005).caught, true);
    assert.equal(
      store.get("SELECT SUM(points) AS n FROM game_scores WHERE chat_id='g'").n,
      2,
    );
    assert.throws(
      () => party.takeImpostorHost(store, "g", "a", 360005),
      /não há impostor ativo/,
    );
    assert.equal(party.close(store, "g", "c", "impostor", 360005), true);
    assert.equal(party.status(store, "h", "impostor", 360005).phase, "joining");
  } finally {
    store.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("router restricts impostor transfer and cancellation does not award points or reveal roles", async () => {
  const store = new Store(":memory:");
  try {
    store.setSetting("global", "antispam", "off");
    const now = Date.now(),
      group = "g@g.us",
      players = ["1@c.us", "2@c.us", "3@c.us"];
    party.open(store, group, players[0], "impostor", now - 120001);
    for (const id of players.slice(1))
      party.join(store, group, id, "impostor", now - 120000);
    const route = createRouter({
      store,
      registry: buildRegistry(),
      client: {},
      ownerId: "8@c.us",
      botId: "9@c.us",
      logger: { info() {}, error() {} },
    });
    async function send(from, actor, body) {
      let response;
      await route({
        from,
        author: actor,
        body,
        getChat: async () => ({ isGroup: true, participants: [] }),
        reply: async (text) => {
          response = text;
        },
      });
      return response;
    }
    assert.match(
      await send(group, players[1], "!assumirimpostor extra"),
      /Use !assumirimpostor/,
    );
    assert.match(
      await send("h@g.us", players[1], "!assumirimpostor"),
      /não há impostor ativo/,
    );
    assert.match(
      await send(group, "4@c.us", "!assumirimpostor"),
      /participantes/,
    );
    store.setSetting(group, "feature:Jogos", "off");
    assert.match(
      await send(group, players[1], "!assumirimpostor"),
      /desativad/,
    );
    store.setSetting(group, "feature:Jogos", "on");
    assert.match(
      await send(group, players[1], "!assumirimpostor"),
      /assumiu a sala/,
    );
    assert.match(
      await send(group, players[0], "!iniciarjogo impostor"),
      /responsável atual/,
    );
    assert.match(
      await send(group, players[1], "!iniciarjogo impostor"),
      /Partida iniciada/,
    );
    const state = await send(group, players[2], "!salajogo impostor");
    assert.doesNotMatch(state, /biblioteca|livraria|equipe|Seu papel/);
    assert.match(state, /assumirimpostor/);
    assert.match(
      await send(group, players[1], "!fecharjogo impostor"),
      /sem pontuação/,
    );
    assert.equal(store.get("SELECT COUNT(*) AS n FROM game_scores").n, 0);
  } finally {
    store.close();
  }
});
