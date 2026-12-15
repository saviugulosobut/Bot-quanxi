"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Store } = require("../src/database/store");
const { buildRegistry } = require("../src/core/build-registry");
const { createRouter } = require("../src/core/router");
const party = require("../src/systems/party");
const tournament = require("../src/systems/tournament");

test("ambiguous game commands do not change sessions or reveal private roles", async () => {
  const store = new Store(":memory:");
  const group = "g@g.us",
    ids = ["1@c.us", "2@c.us", "3@c.us", "4@c.us"];
  try {
    store.setSetting("global", "antispam", "off");
    store.setSetting(group, "group:prefix", "?");
    const code = party.open(store, group, ids[0], "impostor");
    party.open(store, group, ids[0], "bingo");
    const route = createRouter({
      store,
      registry: buildRegistry(),
      client: {},
      ownerId: "8@c.us",
      botId: "9@c.us",
      logger: { info() {}, error() {} },
    });
    async function send(from, actor, body) {
      const replies = [];
      const isGroup = from.endsWith("@g.us");
      await route({
        from,
        author: isGroup ? actor : undefined,
        body,
        getChat: async () => ({
          isGroup,
          participants: ids.map((id) => ({ id: { _serialized: id } })),
        }),
        reply: async (text) => replies.push(text),
      });
      assert.equal(replies.length, 1);
      return replies[0];
    }
    const sessions = () =>
      store.all(
        "SELECT kind,state,expires FROM party_sessions WHERE group_id=? ORDER BY kind",
        group,
      );
    let before = sessions();
    assert.match(
      await send(group, ids[1], "?entrarjogo bingo impostor"),
      /Use \?entrarjogo/,
    );
    assert.match(
      await send(group, ids[0], "?iniciarjogo bingo impostor"),
      /Use \?iniciarjogo/,
    );
    assert.match(
      await send(group, ids[0], "?fecharjogo bingo impostor"),
      /Use \?fecharjogo/,
    );
    assert.deepEqual(sessions(), before);
    assert.match(
      await send(group, ids[1], "?entrarjogo impostor"),
      /Entrada confirmada/,
    );
    assert.match(
      await send(group, ids[2], "?entrarjogo impostor"),
      /Entrada confirmada/,
    );
    assert.match(
      await send(group, ids[0], "?iniciarjogo impostor"),
      /Partida iniciada/,
    );
    before = sessions();
    const invalid = await send(ids[1], ids[1], `!papeljogo ${code} extra`);
    assert.match(invalid, /Use !papeljogo/);
    assert.doesNotMatch(invalid, /Seu papel/);
    assert.deepEqual(sessions(), before);
    assert.match(await send(ids[1], ids[1], `!papeljogo ${code}`), /Seu papel/);
    assert.match(
      await send(group, ids[0], "?fecharjogo bingo"),
      /Sala encerrada/,
    );
    assert.equal(party.status(store, group, "impostor").phase, "playing");
  } finally {
    store.close();
  }
});

test("ambiguous tournament move is rejected without changing board or score", async () => {
  const store = new Store(":memory:");
  const group = "g@g.us",
    ids = ["1@c.us", "2@c.us", "3@c.us", "4@c.us"];
  try {
    store.setSetting("global", "antispam", "off");
    store.setSetting(group, "group:language", "en");
    tournament.open(store, group, ids[0]);
    for (const id of ids.slice(1)) tournament.join(store, group, id);
    tournament.start(store, group, ids[0], Date.now(), (n) => n - 1);
    const route = createRouter({
      store,
      registry: buildRegistry(),
      client: {},
      ownerId: "8@c.us",
      botId: "9@c.us",
      logger: { info() {}, error() {} },
    });
    const send = async (body) => {
      let reply;
      await route({
        from: group,
        author: ids[0],
        body,
        getChat: async () => ({
          isGroup: true,
          participants: ids.map((id) => ({ id: { _serialized: id } })),
        }),
        reply: async (text) => {
          reply = text;
        },
      });
      return reply;
    };
    const before = tournament.status(store, group);
    assert.match(await send("!jogartorneio 1 2"), /Use !jogartorneio/);
    assert.deepEqual(tournament.status(store, group), before);
    assert.equal(store.get("SELECT COUNT(*) AS n FROM game_scores").n, 0);
    assert.match(await send("!jogartorneio 1"), /Round 1/);
    assert.equal(tournament.status(store, group).match.board[0], "X");
  } finally {
    store.close();
  }
});
