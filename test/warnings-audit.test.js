"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Store } = require("../src/database/store");
const { buildRegistry } = require("../src/core/build-registry");
const { createRouter } = require("../src/core/router");

test("avisos aceitam apenas membros, registram alterações e ocultam proprietários", async () => {
  const store = new Store(":memory:");
  const registry = buildRegistry();
  let tick = Date.now();
  const route = createRouter({
    client: {},
    store,
    registry,
    ownerId: "1@c.us",
    botId: "9@c.us",
    now: () => (tick += 3000),
    logger: { info() {}, error() {} },
  });
  const participants = [
    { id: { _serialized: "1@c.us" }, isAdmin: true },
    { id: { _serialized: "2@c.us" } },
    { id: { _serialized: "9@c.us" }, isAdmin: true },
  ];
  async function send(body, mentionedIds = [], group = "1@g.us") {
    const replies = [];
    await route({
      from: group,
      author: "1@c.us",
      body,
      mentionedIds,
      getChat: async () => ({ isGroup: true, participants }),
      reply: async (...args) => replies.push(args),
    });
    return replies;
  }
  let replies = await send("!warn @3", ["3@c.us"]);
  assert.match(replies[0][0], /pessoa deste grupo/);
  assert.equal(store.get("SELECT COUNT(*) AS n FROM warnings").n, 0);
  assert.equal(
    store.get(
      "SELECT COUNT(*) AS n FROM moderation_history WHERE action='aviso registrado'",
    ).n,
    0,
  );
  replies = await send("!warn @2", ["2@c.us"]);
  assert.match(replies[0][0], /Total de avisos neste grupo: 1/);
  assert.doesNotMatch(replies[0][0], /@1\b/);
  assert.deepEqual(replies[0][2].mentions, ["2@c.us"]);
  assert.equal(
    store.get(
      "SELECT COUNT(*) AS n FROM moderation_history WHERE action='aviso registrado'",
    ).n,
    1,
  );
  replies = await send("!resetwarn @2", ["2@c.us"], "2@g.us");
  assert.match(replies[0][0], /não tinha avisos/);
  assert.equal(
    store.get(
      "SELECT count FROM warnings WHERE group_id='1@g.us' AND user_id='2@c.us'",
    ).count,
    1,
  );
  replies = await send("!resetwarn @2", ["2@c.us"]);
  assert.match(replies[0][0], /Avisos removidos/);
  assert.equal(
    store.get(
      "SELECT COUNT(*) AS n FROM moderation_history WHERE action='avisos removidos'",
    ).n,
    1,
  );
  assert.equal(
    store.get(
      "SELECT COUNT(*) AS n FROM moderation_history WHERE action='tentativa: warn'",
    ).n,
    2,
  );
  store.run(
    "INSERT INTO moderation_history(chat_id,actor_id,action,at) VALUES(?,?,?,?)",
    "1@g.us",
    "1@c.us",
    "kick",
    Date.now(),
  );
  store.run(
    "INSERT INTO moderation_history(chat_id,actor_id,action,at) VALUES(?,?,?,?)",
    "1@g.us", "1@c.us", "mensagem removida por filtro", Date.now(),
  );
  replies = await send("!historicogrupo");
  assert.match(
    replies[0][0],
    /registro anterior \(resultado não informado\): kick/,
  );
  assert.match(replies[0][0], /aviso registrado/);
  assert.match(replies[0][0], /registro anterior \(exclusão para todos não confirmada\): mensagem removida por filtro/);
  store.close();
});

test("proprietário principal, adicional e bot estão protegidos de advertências", async () => {
  const store = new Store(":memory:");
  store.setSetting("owners", "3@c.us", "on");
  store.protect("9@c.us");
  let now = Date.now();
  const route = createRouter({
    client: {},
    store,
    registry: buildRegistry(),
    ownerId: "1@c.us",
    botId: "9@c.us",
    now: () => (now += 3000),
    logger: { info() {}, error() {} },
  });
  const participants = ["1@c.us", "2@c.us", "3@c.us", "9@c.us"].map((id) => ({
    id: { _serialized: id },
    isAdmin: id === "2@c.us",
  }));
  for (const id of ["1@c.us", "3@c.us", "9@c.us"]) {
    let reply;
    await route({
      body: "!warn @alvo",
      from: "g@g.us",
      author: "2@c.us",
      mentionedIds: [id],
      getChat: async () => ({ isGroup: true, participants }),
      reply: async (text) => {
        reply = text;
      },
    });
    assert.match(reply, /protegidos/);
  }
  assert.equal(store.get("SELECT COUNT(*) AS n FROM warnings").n, 0);
  assert.equal(
    store.get(
      "SELECT COUNT(*) AS n FROM moderation_history WHERE action='aviso registrado'",
    ).n,
    0,
  );
  store.close();
});

test("consulta de avisos aceita apenas o próprio usuário ou um membro verificável", async () => {
  const store = new Store(":memory:");
  store.setSetting("global", "antispam", "off");
  store.run("INSERT INTO warnings VALUES(?,?,?)", "g@g.us", "1@c.us", 2);
  store.run("INSERT INTO warnings VALUES(?,?,?)", "g@g.us", "2@c.us", 3);
  store.run("INSERT INTO warnings VALUES(?,?,?)", "g@g.us", "4@c.us", 9);
  const participants = ["1@c.us", "2@c.us"].map((id) => ({ id: { _serialized: id } }));
  const route = createRouter({ store, registry: buildRegistry(), client: {}, ownerId: "8@c.us", botId: "9@c.us", logger: { info() {}, error() {} } });
  const send = async (ids) => {
    let response;
    await route({ from: "g@g.us", author: "1@c.us", body: "!warnings" + (ids.length ? " @alvo" : ""), mentionedIds: ids, getChat: async () => ({ isGroup: true, participants }), reply: async (text) => { response = text; } });
    return response;
  };
  try {
    assert.match(await send([]), /Avisos: 2/);
    assert.match(await send(["2@c.us"]), /Avisos: 3/);
    const outsider = await send(["4@c.us"]);
    assert.match(outsider, /pessoa verificável deste grupo/);
    assert.doesNotMatch(outsider, /9/);
    assert.match(await send(["2@c.us", "4@c.us"]), /apenas uma pessoa/);
  } finally { store.close(); }
});
