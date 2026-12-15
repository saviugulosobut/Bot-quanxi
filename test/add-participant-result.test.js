"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Store } = require("../src/database/store");
const { buildRegistry } = require("../src/core/build-registry");
const { createRouter } = require("../src/core/router");

test("adição relata códigos conhecidos e não inventa resultado para retorno ambíguo", async () => {
  const store = new Store(":memory:"), target = "2@c.us";
  store.setSetting("global", "antispam", "off");
  let remoteResult, calls = 0;
  const chat = {
    isGroup: true,
    participants: ["1@c.us", "9@c.us"].map((id) => ({ id: { _serialized: id }, isAdmin: true })),
    addParticipants: async (ids, options) => {
      calls++;
      assert.deepEqual(ids, [target]);
      assert.equal(options.autoSendInviteV4, false);
      return remoteResult;
    },
  };
  const route = createRouter({ store, registry: buildRegistry(), client: {}, ownerId: "8@c.us", botId: "9@c.us", logger: { info() {}, error() {} } });
  const send = async () => {
    let response;
    await route({ from: "g@g.us", author: "1@c.us", body: "!add @2", mentionedIds: [target], getChat: async () => chat, reply: async (text) => { response = text; } });
    return response;
  };
  try {
    for (const [code, expected] of [[200, /adicionad/], [403, /convite/], [404, /não está registrado/], [408, /saiu recentemente/], [409, /já participa/], [417, /comunidade/], [419, /grupo está cheio/]]) {
      remoteResult = { [target]: { code } };
      assert.match(await send(), expected);
    }
    for (const result of [undefined, "erro", {}, { [target]: {} }, { "3@c.us": { code: 200 } }, { [target]: { code: 500 } }]) {
      remoteResult = result;
      assert.match(await send(), /não confirmou.*confira/i);
    }
    assert.equal(calls, 13);
  } finally { store.close(); }
});
