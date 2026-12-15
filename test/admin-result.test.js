"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Store } = require("../src/database/store");
const { buildRegistry } = require("../src/core/build-registry");
const { createRouter } = require("../src/core/router");

test("administração distingue confirmação, recusa e resposta ausente", async () => {
  const store = new Store(":memory:"), owner = "1@c.us", bot = "9@c.us";
  store.setSetting("global", "antispam", "off");
  let result;
  const participants = [owner, bot].map((id) => ({ id: { _serialized: id }, isAdmin: true }));
  const client = {
    setDisplayName: async () => result,
    setStatus: async () => result,
    setProfilePicture: async () => result,
    getContactById: async () => ({ block: async () => result }),
  };
  const chat = { isGroup: true, participants, setSubject: async () => result, setMessagesAdminsOnly: async () => result };
  const route = createRouter({ store, registry: buildRegistry(), client, ownerId: owner, botId: bot, logger: { info() {}, error() {} } });
  const send = async (body, group = false, target) => {
    let response;
    await route({ from: group ? "g@g.us" : owner, author: group ? owner : undefined, body, mentionedIds: target ? [target] : [], getChat: async () => group ? chat : { isGroup: false }, reply: async (text) => { response = text; } });
    return response;
  };
  try {
    for (const [value, expected] of [[true, /atualizad/], [false, /recusou/], [undefined, /não confirmou/]]) {
      result = value;
      assert.match(await send("!setnamegroup Nome", true), expected);
      assert.match(await send("!mute", true), expected);
      assert.match(await send("!setname Quanxi"), /Confirme/);
      assert.match(await send("!confirmar"), expected);
      assert.match(await send("!setprofile arte"), /Confirme/);
      assert.match(await send("!confirmar"), expected);
      assert.match(await send("!blockuser @2", false, "2@c.us"), /Confirme/);
      assert.match(await send("!confirmar"), expected);
    }
    result = undefined;
    assert.match(await send("!setbio Nova descrição"), /Confirme/);
    const bio = await send("!confirmar");
    assert.match(bio, /solicitação.*enviada/i);
    assert.match(bio, /confira/i);
    assert.doesNotMatch(bio, /perfil atualizado/i);
  } finally { store.close(); }
});
