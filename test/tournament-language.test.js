"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Store } = require("../src/database/store");
const { buildRegistry } = require("../src/core/build-registry");
const { createRouter } = require("../src/core/router");
const tournament = require("../src/systems/tournament");

test("tournament messages follow each group's language, preserve privacy and explain consequences", async () => {
  const store = new Store(":memory:");
  const ids = ["1@c.us", "2@c.us", "3@c.us", "4@c.us"];
  const participants = ids.map((id) => ({ id: { _serialized: id } }));
  try {
    store.setSetting("global", "antispam", "off");
    store.setSetting("en@g.us", "group:language", "en");
    store.setSetting("en@g.us", "group:prefix", "?");
    const now = Date.now();
    tournament.open(store, "en@g.us", ids[0], now - 120001);
    for (const id of ids.slice(1))
      tournament.join(store, "en@g.us", id, now - 120000);
    tournament.open(store, "pt@g.us", ids[0]);
    const route = createRouter({
      store,
      registry: buildRegistry(),
      client: {},
      ownerId: ids[0],
      botId: "9@c.us",
      logger: { info() {}, error() {} },
    });
    async function send(group, actor, body) {
      const replies = [];
      await route({
        from: group,
        author: actor,
        body,
        getChat: async () => ({ isGroup: true, participants }),
        reply: async (text) => replies.push(text),
      });
      assert.equal(replies.length, 1);
      return replies[0];
    }
    assert.match(
      await send("en@g.us", ids[0], "?torneioatual"),
      /Registration open.*\?assumirtorneio/,
    );
    assert.match(
      await send("pt@g.us", ids[0], "!torneioatual"),
      /Inscrições abertas/,
    );
    assert.match(
      await send("en@g.us", "5@c.us", "?assumirtorneio"),
      /only registered players/,
    );
    assert.match(
      await send("en@g.us", ids[1], "?assumirtorneio"),
      /now the host/,
    );
    assert.match(
      await send("en@g.us", ids[0], "?iniciartorneio"),
      /only the current host/,
    );
    const board = await send("en@g.us", ids[1], "?iniciartorneio");
    assert.match(board, /Round 1/);
    assert.match(board, /\?jogartorneio/);
    assert.match(board, /awarded to the opponent/);
    assert.doesNotMatch(board, /@1\b/);
    const current = tournament.status(store, "en@g.us");
    const wrong = current.match.players[1 - current.match.next];
    assert.match(
      await send("en@g.us", wrong, "?jogartorneio 1"),
      /wait for your turn/,
    );
    assert.match(
      await send("en@g.us", ids[1], "?passartorneio"),
      /wait two minutes/,
    );
    for (let i = 0; i < 3; i++) {
      const state = tournament.status(store, "en@g.us");
      await send(
        "en@g.us",
        state.match.players.find((id) => id !== ids[0]) ||
          state.match.players[0],
        "?desistirtorneio",
      );
    }
    const result = await send("en@g.us", ids[0], "?torneioatual");
    assert.match(result, /Tournament complete.*earned 5 points/);
    assert.doesNotMatch(result, /@1\b/);
    assert.match(
      await send("en@g.us", ids[1], "?fechartorneio"),
      /result removed.*Points remain/,
    );
    assert.equal(tournament.status(store, "pt@g.us").joining, true);
  } finally {
    store.close();
  }
});
