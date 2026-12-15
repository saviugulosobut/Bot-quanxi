"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Store } = require("../src/database/store");
const { buildRegistry } = require("../src/core/build-registry");
const { createRouter } = require("../src/core/router");
const naval = require("../src/systems/group-naval");

test("batalha naval segue o idioma do grupo também na consulta privada autorizada", async () => {
  const store = new Store(":memory:"),
    ids = ["1@c.us", "2@c.us"],
    participants = ids.map((id) => ({ id: { _serialized: id } }));
  try {
    store.setSetting("global", "antispam", "off");
    store.setSetting("en@g.us", "group:language", "en");
    store.setSetting("en@g.us", "group:prefix", "?");
    for (const group of ["en@g.us", "pt@g.us"]) {
      naval.open(store, group, ids[0]);
      naval.join(store, group, ids[1]);
      naval.start(store, group, ids[0], Date.now(), (n) => n - 1);
    }
    const enCode = naval.status(store, "en@g.us").code,
      ptCode = naval.status(store, "pt@g.us").code;
    const route = createRouter({
      store,
      registry: buildRegistry(),
      client: {},
      ownerId: "8@c.us",
      botId: "9@c.us",
      logger: { info() {}, error() {} },
    });
    async function send(from, author, body) {
      let text;
      await route({
        from,
        author,
        body,
        getChat: async () => ({
          isGroup: from.endsWith("@g.us"),
          participants,
        }),
        reply: async (value) => {
          text = value;
        },
      });
      return text;
    }
    assert.match(await send("en@g.us", ids[0], "?navalatual"), /NAVAL BATTLE/);
    assert.match(await send("pt@g.us", ids[0], "!navalatual"), /BATALHA NAVAL/);
    assert.match(
      await send("en@g.us", ids[0], "?atacarnaval F1"),
      /coordinate from A1 to E5/,
    );
    assert.match(
      await send("en@g.us", ids[0], "?batalhanaval"),
      /already open/,
    );
    assert.match(
      await send("en@g.us", ids[1], "?entrarnaval"),
      /registration is not open/,
    );
    assert.match(
      await send("en@g.us", ids[1], "?atacarnaval A1"),
      /wait for your turn/,
    );
    assert.match(
      await send("en@g.us", "3@c.us", "?fecharnaval"),
      /only participants/,
    );
    assert.match(
      await send(ids[0], undefined, `!tabuleironaval ${enCode}`),
      /YOUR PRIVATE BOARD/,
    );
    assert.match(
      await send(ids[0], undefined, `!tabuleironaval ${ptCode}`),
      /SEU TABULEIRO PRIVADO/,
    );
    assert.match(
      await send("3@c.us", undefined, `!tabuleironaval ${enCode}`),
      /não participa/,
    );
    assert.match(
      await send("en@g.us", ids[1], "?fecharnaval"),
      /closed without points/,
    );
    assert.equal(naval.status(store, "pt@g.us").done, false);
  } finally {
    store.close();
  }
});
