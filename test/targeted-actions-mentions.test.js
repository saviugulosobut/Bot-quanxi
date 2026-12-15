"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Store } = require("../src/database/store");
const { buildRegistry } = require("../src/core/build-registry");
const { createRouter } = require("../src/core/router");
const party = require("../src/systems/party");

test("adicionar, votar e interagir exigem uma pessoa sem efeitos ambíguos", async () => {
  const store = new Store(":memory:");
  try {
    store.setSetting("global", "antispam", "off");
    party.open(store, "g@g.us", "1@c.us", "impostor");
    party.join(store, "g@g.us", "2@c.us", "impostor");
    party.join(store, "g@g.us", "3@c.us", "impostor");
    party.start(store, "g@g.us", "1@c.us", "impostor");
    const participants = [
      { id: { _serialized: "1@c.us" }, isAdmin: true },
      { id: { _serialized: "2@c.us" } },
      { id: { _serialized: "3@c.us" } },
      { id: { _serialized: "9@c.us" }, isAdmin: true },
    ];
    const calls = [];
    const chat = {
      isGroup: true,
      participants,
      addParticipants: async (ids) => {
        calls.push(ids);
        return { [ids[0]]: { code: 200 } };
      },
    };
    const route = createRouter({
      store,
      registry: buildRegistry(),
      client: {},
      ownerId: "8@c.us",
      botId: "9@c.us",
      logger: { info() {}, error() {} },
    });
    async function send(body, mentions) {
      let response;
      await route({
        from: "g@g.us",
        author: "1@c.us",
        body,
        mentionedIds: mentions,
        getChat: async () => chat,
        reply: async (text) => {
          response = text;
        },
      });
      return response;
    }
    const before = store.get(
      "SELECT state FROM party_sessions WHERE kind='impostor'",
    ).state;
    for (const command of ["add", "votar", "beijar"])
      assert.match(
        await send(`!${command} @2 @3`, ["2@c.us", "3@c.us"]),
        /uma única pessoa/,
      );
    assert.deepEqual(calls, []);
    assert.equal(
      store.get("SELECT state FROM party_sessions WHERE kind='impostor'").state,
      before,
    );
    assert.match(await send("!add @2", ["2@c.us"]), /foi adicionada/);
    assert.deepEqual(calls, [["2@c.us"]]);
    assert.match(await send("!votar @2", ["2@c.us"]), /Voto registrado/);
    assert.notEqual(
      store.get("SELECT state FROM party_sessions WHERE kind='impostor'").state,
      before,
    );
    assert.match(await send("!beijar @2", ["2@c.us"]), /mandou um beijo/);
  } finally {
    store.close();
  }
});
