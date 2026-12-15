"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Store } = require("../src/database/store");
const { buildRegistry } = require("../src/core/build-registry");
const { createRouter } = require("../src/core/router");
const rps = require("../src/systems/group-rps");

test("ambiguous duel and rock-paper-scissors replies do not accept, move or close", async () => {
  const store = new Store(":memory:"),
    group = "g@g.us",
    a = "1@c.us",
    b = "2@c.us";
  try {
    store.setSetting("global", "antispam", "off");
    store.setSetting(group, "group:prefix", "?");
    const participants = [a, b].map((id) => ({ id: { _serialized: id } }));
    const route = createRouter({
      store,
      registry: buildRegistry(),
      client: {},
      ownerId: "8@c.us",
      botId: "9@c.us",
      logger: { info() {}, error() {} },
    });
    async function send(actor, body, mentions = []) {
      let response;
      await route({
        from: group,
        author: actor,
        body,
        mentionedIds: mentions,
        getChat: async () => ({ isGroup: true, participants }),
        reply: async (text) => {
          response = text;
        },
      });
      return response;
    }
    assert.match(await send(a, "?duelo @2", [b]), /desafiado/);
    const duel = () =>
      store.get("SELECT state,expires FROM group_duels WHERE chat_id=?", group);
    let before = duel();
    assert.match(await send(b, "?aceitarduelo não"), /Use \?aceitarduelo/);
    assert.deepEqual(duel(), before);
    assert.match(await send(b, "?aceitarduelo"), /Arena aberta/);
    before = duel();
    assert.match(await send(a, "?jogada 1 2"), /Use \?jogada/);
    assert.match(await send(a, "?encerrarduelo não"), /Use \?encerrarduelo/);
    assert.deepEqual(duel(), before);
    assert.match(await send(a, "?jogada 1"), /Turno de O/);
    assert.match(await send(b, "?encerrarduelo"), /Nenhum ponto/);
    rps.open(store, group, a, b);
    const state = () =>
      store.get(
        "SELECT state,expires FROM party_sessions WHERE group_id=? AND kind='jokenpogrupo'",
        group,
      );
    before = state();
    assert.match(await send(b, "?aceitarpedra não"), /Use \?aceitarpedra/);
    assert.deepEqual(state(), before);
    assert.match(await send(b, "?aceitarpedra"), /Convite aceito/);
    before = state();
    assert.match(await send(b, "?fecharpedra não"), /Use \?fecharpedra/);
    assert.deepEqual(state(), before);
    assert.match(await send(b, "?fecharpedra"), /sem pontuação/);
    assert.equal(store.get("SELECT COUNT(*) AS n FROM game_scores").n, 0);
  } finally {
    store.close();
  }
});

test("no-argument command handlers remain callable without an args field", async () => {
  const store = new Store(":memory:"),
    registry = buildRegistry();
  try {
    const c = { store, actor: "1@c.us", chatId: "g@g.us", prefix: "!" };
    assert.match(await registry.get("aceitar").run(c), /não tem pedido/i);
    assert.match(
      await registry.get("resgatar").run(c),
      /não tem um investimento/i,
    );
    assert.match(
      await registry.get("aceitarduelo").run(c),
      /não há um convite/i,
    );
    assert.match(await registry.get("encerrarduelo").run(c), /não participa/i);
  } finally {
    store.close();
  }
});
