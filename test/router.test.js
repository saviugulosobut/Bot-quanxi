"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Store } = require("../src/database/store");
const { Registry } = require("../src/core/registry");
const { createRouter, phoneId } = require("../src/core/router");
const clock = () => {
  let n = Date.now();
  return () => (n += 2000);
};
test("roteador reconhece caixa, aliases, erros e bloqueia permissões", async () => {
  const store = new Store(":memory:");
  const registry = new Registry();
  registry.add({
    name: "menu",
    aliases: ["inicio"],
    category: "Geral",
    description: "menu",
    run: async () => "ok",
  });
  registry.add({
    name: "admin",
    category: "Grupo",
    description: "admin",
    permission: "admin",
    run: async () => "admin ok",
  });
  registry.add({
    name: "privado",
    category: "Dono",
    description: "dono",
    permission: "dono",
    run: async () => "dono ok",
  });
  const client = {
    getContactLidAndPhone: async ([lid]) => [{ lid, pn: "99@c.us" }],
  };
  const route = createRouter({
    client,
    store,
    registry,
    ownerId: "1@c.us",
    botId: "9@c.us",
    backupDir: "/tmp",
    now: clock(),
    logger: { info() {}, error() {} },
  });
  async function send(body, id, participants = []) {
    const replies = [];
    await route({
      body,
      from: "123@g.us",
      author: id,
      getChat: async () => ({ isGroup: true, participants }),
      reply: async (x) => replies.push(x),
    });
    return replies[0];
  }
  assert.equal(await send("!INICIO", "10@c.us"), "ok");
  assert.match(await send("!men", "11@c.us"), /!menu/);
  assert.match(await send("!admin", "12@c.us"), /administradores/);
  assert.match(await send("!privado", "13@c.us"), /proprietário/);
  assert.equal(
    await send("!admin", "14@c.us", [
      { id: { _serialized: "14@c.us" }, isAdmin: true },
    ]),
    "admin ok",
  );
  assert.equal(await phoneId(client, "123@lid"), "99@c.us");
  assert.equal(
    await phoneId({ getContactLidAndPhone: async () => [] }, "123@lid"),
    null,
  );
  store.close();
});
test("remoção exige confirmação e verifica proteção e permissão novamente", async () => {
  const store = new Store(":memory:"),
    registry = new Registry();
  require("../src/commands/groups")(registry);
  let calls = 0;
  const participants = [
    { id: { _serialized: "1@c.us" }, isAdmin: true },
    { id: { _serialized: "9@c.us" }, isAdmin: true },
    { id: { _serialized: "2@c.us" }, isAdmin: false },
  ];
  const chat = {
    isGroup: true,
    participants,
    removeParticipants: async () => {
      calls++;
    },
  };
  const client = {};
  const route = createRouter({
    client,
    store,
    registry,
    ownerId: "8@c.us",
    botId: "9@c.us",
    backupDir: "/tmp",
    now: clock(),
    logger: { info() {}, error() {} },
  });
  const send = async (body, author, mentionedIds = []) => {
    let response;
    await route({
      body,
      from: "g@g.us",
      author,
      mentionedIds,
      getChat: async () => chat,
      reply: async (x) => {
        response = x;
      },
    });
    return response;
  };
  assert.match(await send("!kick", "1@c.us", ["8@c.us"]), /não podem/);
  store.setSetting("global", "prefix", "?");
  assert.match(await send("?kick", "3@c.us", ["2@c.us"]), /administradores/);
  store.setSetting("global", "prefix", "!");
  assert.match(await send("!kick", "1@c.us", ["2@c.us"]), /confirmar/);
  participants[0].isAdmin = false;
  assert.match(await send("!confirmar", "1@c.us"), /administradores/);
  assert.equal(calls, 0);
  store.close();
});
test("confirmação de dono perde autorização se o acesso for revogado", async () => {
  const store = new Store(":memory:");
  const registry = require("../src/core/build-registry").buildRegistry();
  store.setSetting("owners", "2@c.us", "on");
  let calls = 0;
  const route = createRouter({
    client: {
      setDisplayName: async () => {
        calls++;
        return true;
      },
    },
    store,
    registry,
    ownerId: "1@c.us",
    botId: "9@c.us",
    now: clock(),
    logger: { info() {}, error() {} },
  });
  const send = async (body) => {
    let reply;
    await route({
      body,
      from: "2@c.us",
      getChat: async () => ({ isGroup: false }),
      reply: async (x) => {
        reply = x;
      },
    });
    return reply;
  };
  assert.match(await send("!setname Quanxi"), /Confirme/);
  store.setSetting("owners", "2@c.us", "off");
  assert.match(await send("!confirmar"), /proprietário/);
  assert.equal(calls, 0);
  store.close();
});
test("proprietário adicional está protegido mesmo se for promovido depois do pedido", async () => {
  const store = new Store(":memory:"),
    registry = new Registry();
  require("../src/commands/groups")(registry);
  let removed = 0;
  const participants = [
    { id: { _serialized: "1@c.us" }, isAdmin: true },
    { id: { _serialized: "9@c.us" }, isAdmin: true },
    { id: { _serialized: "2@c.us" } },
  ];
  const route = createRouter({
    client: {},
    store,
    registry,
    ownerId: "1@c.us",
    botId: "9@c.us",
    now: clock(),
    logger: { info() {}, error() {} },
  });
  const send = async (body, ids = []) => {
    let output;
    await route({
      body,
      from: "g@g.us",
      author: "1@c.us",
      mentionedIds: ids,
      getChat: async () => ({
        isGroup: true,
        participants,
        removeParticipants: async () => removed++,
      }),
      reply: async (x) => (output = x),
    });
    return output;
  };
  assert.match(await send("!kick", ["2@c.us"]), /confirmar/);
  store.setSetting("owners", "2@c.us", "on");
  assert.match(await send("!confirmar"), /protegido/);
  assert.equal(removed, 0);
  assert.match(await send("!kick", ["2@c.us"]), /não podem/);
  store.close();
});
test("confirmação de bloqueio revalida se alvo se tornou proprietário", async () => {
  const store = new Store(":memory:"),
    registry = require("../src/core/build-registry").buildRegistry();
  let calls = 0;
  const route = createRouter({
    client: { getContactById: async () => ({ block: async () => calls++ }) },
    store,
    registry,
    ownerId: "1@c.us",
    botId: "9@c.us",
    now: clock(),
    logger: { info() {}, error() {} },
  });
  const send = async (body, mentionedIds = []) => {
    let result;
    await route({
      body,
      from: "1@c.us",
      mentionedIds,
      getChat: async () => ({ isGroup: false }),
      reply: async (value) => (result = value),
    });
    return result;
  };
  assert.match(await send("!blockuser @2", ["2@c.us"]), /Confirme/);
  store.setSetting("owners", "2@c.us", "on");
  assert.match(await send("!confirmar"), /protegido/);
  assert.equal(calls, 0);
  store.close();
});
