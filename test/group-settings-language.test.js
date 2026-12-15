"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Store } = require("../src/database/store");
const { buildRegistry } = require("../src/core/build-registry");
const { createRouter } = require("../src/core/router");

test("configuração e histórico em inglês preservam permissões e isolamento por grupo", async () => {
  const store = new Store(":memory:");
  try {
    store.setSetting("global", "antispam", "off");
    store.setSetting("en@g.us", "group:language", "en");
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
      { id: { _serialized: "9@c.us" }, isAdmin: true },
    ];
    async function send(group, body, actor = "1@c.us") {
      let response;
      await route({
        from: group,
        author: actor,
        body,
        getChat: async () => ({ isGroup: true, participants }),
        reply: async (text) => {
          response = text;
        },
      });
      return response;
    }
    assert.match(
      await send("en@g.us", "!configgrupo"),
      /THIS GROUP[\s\S]*Language: en[\s\S]*meters: on[\s\S]*games: on/,
    );
    assert.match(
      await send("pt@g.us", "!configgrupo"),
      /NESTE GRUPO[\s\S]*Idioma: pt/,
    );
    assert.match(
      await send("en@g.us", "!configgrupo intervalo 1"),
      /100 to 30000/,
    );
    assert.match(
      await send("en@g.us", "!configgrupo intervalo 300"),
      /Group preference saved/,
    );
    assert.equal(store.setting("en@g.us", "group:cooldown"), "300");
    assert.equal(store.setting("pt@g.us", "group:cooldown", "100"), "100");
    assert.match(
      await send("en@g.us", "!configgrupo sistema jogos off", "2@c.us"),
      /Only group administrators/,
    );
    assert.match(
      await send("en@g.us", "!configgrupo sistema jogos off"),
      /Group preference saved/,
    );
    assert.equal(store.setting("pt@g.us", "feature:Jogos", "on"), "on");
    assert.match(
      await send("en@g.us", "!configgrupo comando configgrupo off"),
      /Choose a regular command/,
    );
    assert.match(
      await send("en@g.us", "!configgrupo idioma es"),
      /translation is partial/,
    );
    assert.match(
      await send("en@g.us", "!configgrupo prefixo abc"),
      /one to three symbols/,
    );
    assert.match(
      await send("en@g.us", "!configgrupo prefixo ?"),
      /Group preference saved/,
    );
    assert.match(
      await send("en@g.us", "?configgrupo prefixo padrao"),
      /Default prefix restored/,
    );

    assert.match(
      await send("en@g.us", "!respostagrupo exemplo | hello"),
      /Response registered: !exemplo/,
    );
    assert.equal(await send("en@g.us", "!exemplo", "2@c.us"), "hello");
    assert.match(
      await send("pt@g.us", "!exemplo", "2@c.us"),
      /COMANDO NÃO ENCONTRADO/,
    );
    assert.match(
      await send("en@g.us", "!respostagrupo exemplo | off"),
      /Response removed/,
    );
    assert.match(await send("en@g.us", "!eventoeco invalid"), /Use on or off/);
    assert.match(
      await send("en@g.us", "!eventoeco on"),
      /Weekend market preference updated/,
    );
    assert.match(
      await send("en@g.us", "!eventoxp on"),
      /Weekend event updated/,
    );
    assert.equal(store.setting("pt@g.us", "event:dxp"), "");
    assert.match(
      await send("en@g.us", "!historicogrupo"),
      /No actions recorded/,
    );
    store.run(
      "INSERT INTO moderation_history(chat_id,actor_id,action,at) VALUES(?,?,?,?)",
      "en@g.us",
      "1@c.us",
      "mensagem removida por filtro",
      0,
    );
    store.run(
      "INSERT INTO moderation_history(chat_id,actor_id,action,at) VALUES(?,?,?,?)",
      "en@g.us",
      "1@c.us",
      "solicitação de exclusão por filtro (resultado para todos não confirmado)",
      1,
    );
    store.run(
      "INSERT INTO moderation_history(chat_id,actor_id,action,at) VALUES(?,?,?,?)",
      "en@g.us",
      "1@c.us",
      "tentativa: warn",
      2,
    );
    const history = await send("en@g.us", "!historicogrupo");
    assert.match(history, /Local record \(UTC\)/);
    assert.match(
      history,
      /older record: message removed by filter \(deletion for everyone not confirmed\)/,
    );
    assert.match(
      history,
      /filter deletion requested \(result for everyone not confirmed\)/,
    );
    assert.match(history, /attempt: warn/);
  } finally {
    store.close();
  }
});
