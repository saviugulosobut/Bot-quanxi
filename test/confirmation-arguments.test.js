"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Store } = require("../src/database/store");
const { buildRegistry } = require("../src/core/build-registry");
const { createRouter } = require("../src/core/router");

test("ambiguous confirmation cannot remove a member or discard the pending request", async () => {
  const store = new Store(":memory:"),
    group = "g@g.us",
    admin = "1@c.us",
    target = "2@c.us",
    bot = "9@c.us",
    calls = [];
  try {
    store.setSetting("global", "antispam", "off");
    store.setSetting(group, "group:prefix", "?");
    const participants = [
      { id: { _serialized: admin }, isAdmin: true },
      { id: { _serialized: target } },
      { id: { _serialized: bot }, isAdmin: true },
    ];
    const chat = {
      isGroup: true,
      participants,
      removeParticipants: async (ids) => {
        calls.push(ids);
      },
    };
    const route = createRouter({
      store,
      registry: buildRegistry(),
      client: {},
      ownerId: "8@c.us",
      botId: bot,
      logger: { info() {}, error() {} },
    });
    async function send(actor, body, mentions = []) {
      let response;
      await route({
        from: group,
        author: actor,
        body,
        mentionedIds: mentions,
        getChat: async () => chat,
        reply: async (text) => {
          response = text;
        },
      });
      return response;
    }
    assert.match(await send(admin, "?kick @2", [target]), /confirmar/);
    assert.match(
      await send(admin, "?confirmar não"),
      /sem texto adicional.*continua pendente/,
    );
    assert.match(
      await send(admin, "?cancelar não"),
      /sem texto adicional.*continua pendente/,
    );
    assert.deepEqual(calls, []);
    assert.match(await send(target, "?confirmar"), /administradores/);
    assert.match(
      await send(admin, "?confirmar"),
      /Solicitação de remoção enviada/,
    );
    assert.deepEqual(calls, [[target]]);
    assert.match(await send(admin, "?confirmar"), /Não há confirmação válida/);
    store.setSetting(group, "group:language", "en");
    assert.match(await send(admin, "?kick @2", [target]), /confirmar/);
    assert.match(
      await send(admin, "?confirmar no"),
      /without extra text.*remains pending/,
    );
    assert.match(
      await send(admin, "?cancelar no"),
      /without extra text.*remains pending/,
    );
    assert.match(await send(admin, "?cancelar"), /cancelada/);
    assert.equal(calls.length, 1);
  } finally {
    store.close();
  }
});

test("ambiguous confirmation cannot execute or cancel owner history cleanup", async () => {
  const store = new Store(":memory:"),
    owner = "8@c.us";
  try {
    store.setSetting("global", "antispam", "off");
    store.run(
      "INSERT INTO command_history VALUES(?,?,?,?)",
      "1@c.us",
      "g@g.us",
      "old",
      0,
    );
    const route = createRouter({
      store,
      registry: buildRegistry(),
      client: {},
      ownerId: owner,
      botId: "9@c.us",
      logger: { info() {}, error() {} },
    });
    async function send(body) {
      let response;
      await route({
        from: owner,
        body,
        getChat: async () => ({ isGroup: false, participants: [] }),
        reply: async (text) => {
          response = text;
        },
      });
      return response;
    }
    assert.match(await send("!limparhistorico comandos 90"), /Confirme/);
    assert.match(await send("!confirmar não"), /continua pendente/);
    assert.match(await send("!cancelar não"), /continua pendente/);
    assert.equal(
      store.get("SELECT COUNT(*) AS n FROM command_history WHERE command='old'")
        .n,
      1,
    );
    assert.match(await send("!confirmar"), /1 registro/);
    assert.equal(
      store.get("SELECT COUNT(*) AS n FROM command_history WHERE command='old'")
        .n,
      0,
    );
    assert.match(await send("!confirmar"), /Não há confirmação válida/);
  } finally {
    store.close();
  }
});

test("group settings and invite revocation reject extra text without replacing a pending action", async () => {
  const store = new Store(":memory:"),
    group = "g@g.us",
    admin = "1@c.us",
    target = "2@c.us",
    bot = "9@c.us",
    calls = [];
  try {
    store.setSetting("global", "antispam", "off");
    store.setSetting(group, "group:prefix", "?");
    const participants = [
      { id: { _serialized: admin }, isAdmin: true },
      { id: { _serialized: target } },
      { id: { _serialized: bot }, isAdmin: true },
    ];
    const chat = {
      isGroup: true,
      participants,
      setMessagesAdminsOnly: async (value) => {
        calls.push(["mute", value]);
        return true;
      },
      removeParticipants: async (ids) => {
        calls.push(["kick", ids]);
      },
      revokeInvite: async () => {
        calls.push(["revoke"]);
        return "synthetic-code";
      },
    };
    const route = createRouter({
      store,
      registry: buildRegistry(),
      client: {},
      ownerId: "8@c.us",
      botId: bot,
      logger: { info() {}, error() {} },
    });
    async function send(body, mentions = []) {
      let response;
      await route({
        from: group,
        author: admin,
        body,
        mentionedIds: mentions,
        getChat: async () => chat,
        reply: async (text) => {
          response = text;
        },
      });
      return response;
    }
    assert.match(await send("?mute não"), /Use \?mute sem texto/);
    assert.match(await send("?unmute não"), /Use \?unmute sem texto/);
    assert.deepEqual(calls, []);
    assert.match(await send("?mute"), /Configuração atualizada/);
    assert.match(await send("?unmute"), /Configuração atualizada/);
    assert.deepEqual(calls, [
      ["mute", true],
      ["mute", false],
    ]);
    assert.match(await send("?kick @2", [target]), /confirmar/);
    assert.match(await send("?resetlink não"), /continua pendente/);
    assert.match(await send("?confirmar"), /Solicitação de remoção enviada/);
    assert.deepEqual(calls.at(-1), ["kick", [target]]);
    assert.match(await send("?resetlink"), /confirmar/);
    assert.match(await send("?confirmar"), /Convite revogado/);
    assert.deepEqual(calls.at(-1), ["revoke"]);
  } finally {
    store.close();
  }
});
