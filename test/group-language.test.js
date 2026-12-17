"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Store } = require("../src/database/store");
const { buildRegistry } = require("../src/core/build-registry");
const { createRouter } = require("../src/core/router");

test("idioma de menus e avisos é isolado por grupo e limitado a administradores", async () => {
  const store = new Store(":memory:"),
    registry = buildRegistry();
  store.setSetting("global", "antispam", "off");
  store.setSetting("1@g.us", "group:prefix", "?");
  const sent = [];
  const client = { sendMessage: async (...args) => sent.push(args) };
  const route = createRouter({
    store,
    registry,
    client,
    ownerId: "8@c.us",
    botId: "9@c.us",
    logger: { info() {}, error() {} },
  });
  const participants = [
    { id: { _serialized: "1@c.us" }, isAdmin: true },
    { id: { _serialized: "2@c.us" } },
    { id: { _serialized: "9@c.us" }, isAdmin: true },
  ];
  const send = async (group, actor, body) => {
    const replies = [];
    sent.length = 0;
    await route({
      from: group,
      author: actor,
      body,
      mentionedIds: [],
      getChat: async () => ({ isGroup: true, participants }),
      reply: async (...args) => replies.push(args[0]),
    });
    return { replies, sent: [...sent] };
  };
  assert.match(
    (await send("1@g.us", "1@c.us", "?configgrupo idioma en")).replies[0],
    /remain in Portuguese/,
  );
  assert.equal(store.setting("1@g.us", "group:language"), "en");
  assert.equal(store.setting("2@g.us", "group:language", "pt"), "pt");
  const menu = await send("1@g.us", "2@c.us", "?menu");
  assert.match(menu.sent[0][2].caption, /Games/);
  assert.match(menu.sent[0][2].caption, /some descriptions remain in Portuguese/);
  const games = (await send("1@g.us", "2@c.us", "?menujogos")).replies[0];
  assert.match(games, /GAMES/);
  assert.match(games, /Some descriptions and replies remain in Portuguese/);
  const economyEn = (await send("1@g.us", "2@c.us", "?menueco")).replies.join("\n");
  assert.match(economyEn, /\?saldo — Shows your virtual wallet and bank balance/);
  const economyPt = (await send("2@g.us", "2@c.us", "!menueco")).replies.join("\n");
  assert.match(economyPt, /!saldo — Mostra carteira e banco virtuais/);
  assert.match((await send("1@g.us", "2@c.us", "?ajuda saldo")).replies[0], /Shows your virtual wallet and bank balance/);
  assert.match((await send("1@g.us", "2@c.us", "?buscarcmd virtual wallet")).replies[0], /\?saldo/);
  assert.match(
    (await send("1@g.us", "2@c.us", "?buscarcmd games")).replies[0],
    /In the catalog/,
  );
  assert.match(
    (await send("1@g.us", "2@c.us", "?categoria games")).replies[0],
    /GAMES/,
  );
  assert.match(
    (await send("1@g.us", "2@c.us", "?ajuda ban")).replies[0],
    /bot administrator/,
  );
  assert.match(
    (await send("1@g.us", "2@c.us", "?ajuda viptema")).replies[0],
    /Permission: VIP/,
  );
  assert.match(
    (await send("1@g.us", "2@c.us", "?viptema sombra")).replies[0],
    /requires VIP/,
  );
  store.run("UPDATE users SET vip=1 WHERE id=?", "2@c.us");
  assert.match(
    (await send("1@g.us", "2@c.us", "?viptema sombra")).replies[0],
    /Tema salvo/,
  );
  assert.match(
    (await send("1@g.us", "2@c.us", "?leiloar")).replies[0],
    /Missing arguments/,
  );
  // Sem sugestão de comando parecido, o bot fica quieto no grupo.
  assert.deepEqual(
    (await send("1@g.us", "2@c.us", "?unknowncommand")).replies,
    [],
  );
  assert.match(
    (await send("1@g.us", "2@c.us", "?configgrupo idioma pt")).replies[0],
    /group administrators/,
  );
  assert.equal(store.setting("1@g.us", "group:language"), "en");
  assert.match(
    (await send("2@g.us", "2@c.us", "!menujogos")).replies[0],
    /JOGOS/,
  );
  assert.match(
    (await send("1@g.us", "1@c.us", "?configgrupo idioma pt")).replies[0],
    /português/,
  );
  assert.match(
    (await send("1@g.us", "2@c.us", "?menujogos")).replies[0],
    /JOGOS/,
  );
  store.close();
});
