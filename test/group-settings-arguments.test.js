"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Store } = require("../src/database/store");
const { buildRegistry } = require("../src/core/build-registry");
const { createRouter } = require("../src/core/router");

test("administração não aplica configurações com argumentos extras", async () => {
  const store = new Store(":memory:");
  try {
    store.setSetting("global", "antispam", "off");
    const route = createRouter({
      store,
      registry: buildRegistry(),
      client: {},
      ownerId: "8@c.us",
      botId: "9@c.us",
      logger: { info() {}, error() {} },
    });
    const participants = [
      { id: { _serialized: "1@c.us" }, isAdmin: true },
      { id: { _serialized: "2@c.us" } },
      { id: { _serialized: "8@c.us" }, isAdmin: true },
    ];
    async function send(body, actor = "1@c.us") {
      let response;
      await route({
        from: "g@g.us",
        author: actor,
        body,
        getChat: async () => ({ isGroup: true, participants }),
        reply: async (text) => {
          response = text;
        },
      });
      return response;
    }
    const cases = [
      ["configgrupo prefixo ?", "group:prefix", "?"],
      ["configgrupo idioma en", "group:language", "en"],
      ["configgrupo intervalo 500", "group:cooldown", "500"],
      ["configgrupo sistema jogos off", "feature:Jogos", "off"],
      ["configgrupo comando dado off", "command:dado", "off"],
      ["welcome on", "welcome", "on"],
      ["goodbye on", "goodbye", "on"],
      ["antilink on", "antilink", "on"],
      ["antiflood on", "antiflood", "on"],
      ["antipalavrao on", "antipalavrao", "on"],
      ["comunicados on", "broadcast", "on"],
      ["antifake 55", "country_filter", "55"],
      ["antispamgrupo on", "repeat_filter", "on"],
      ["eventoeco on", "event:economy", "on"],
      ["eventoxp on", "event:dxp", "on"],
    ];
    for (const [command, key, value] of cases) {
      assert.ok(await send(`!${command} extra`), command);
      assert.equal(store.setting("g@g.us", key), "", command);
      // Check the accepted syntax in a fresh group so changing prefix and
      // language does not affect the rest of the cases.
      let response;
      await route({
        from: "other@g.us",
        author: "1@c.us",
        body: `!${command}`,
        getChat: async () => ({ isGroup: true, participants }),
        reply: async (text) => {
          response = text;
        },
      });
      assert.ok(response, command);
      assert.equal(store.setting("other@g.us", key), value, command);
      store.run(
        "DELETE FROM settings WHERE scope=? AND key=?",
        "other@g.us",
        key,
      );
    }
    assert.match(
      await send("!configgrupo prefixo ?", "2@c.us"),
      /administradores/,
    );
    assert.equal(store.setting("g@g.us", "group:prefix"), "");
    assert.match(await send("!setprefix ? extra", "8@c.us"), /prefixo/);
    assert.equal(store.setting("global", "prefix", "!"), "!");
    assert.match(await send("!setprefix ?", "8@c.us"), /Prefixo alterado/);
    assert.equal(store.setting("global", "prefix"), "?");
  } finally {
    store.close();
  }
});
