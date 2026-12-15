"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Store } = require("../src/database/store");
const { buildRegistry } = require("../src/core/build-registry");
const { createRouter } = require("../src/core/router");

test("ações administrativas recusam múltiplas menções e informam confirmação anterior", async () => {
  const store = new Store(":memory:");
  try {
    store.setSetting("global", "antispam", "off");
    store.protect("9@c.us");
    for (const id of ["2@c.us", "3@c.us"]) store.user(id);
    store.run("INSERT INTO warnings VALUES(?,?,?)", "g@g.us", "2@c.us", 1);
    const calls = [];
    const participants = [
      { id: { _serialized: "1@c.us" }, isAdmin: true },
      { id: { _serialized: "2@c.us" } },
      { id: { _serialized: "3@c.us" } },
      { id: { _serialized: "8@c.us" }, isAdmin: true },
      { id: { _serialized: "9@c.us" }, isAdmin: true },
    ];
    const chat = {
      isGroup: true,
      participants,
      removeParticipants: async (ids) => {
        calls.push(["kick", ids]);
      },
      promoteParticipants: async (ids) => {
        calls.push(["promote", ids]);
      },
      demoteParticipants: async (ids) => {
        calls.push(["demote", ids]);
      },
    };
    const client = {
      getContactById: async () => ({
        block: async () => {
          calls.push(["block"]);
          return true;
        },
        unblock: async () => {
          calls.push(["unblock"]);
          return true;
        },
      }),
    };
    const route = createRouter({
      store,
      registry: buildRegistry(),
      client,
      ownerId: "8@c.us",
      botId: "9@c.us",
      logger: { info() {}, error() {} },
    });
    async function send(actor, body, mentions = []) {
      let response;
      await route({
        from: "g@g.us",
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
    for (const name of ["warn", "resetwarn", "kick", "promote", "demote"])
      assert.match(
        await send("1@c.us", `!${name} @2 @3`, ["2@c.us", "3@c.us"]),
        /uma única pessoa/,
      );
    for (const name of [
      "addvip",
      "delvip",
      "banuser",
      "unbanuser",
      "addowner",
      "delowner",
      "blockuser",
      "unblockuser",
    ])
      assert.match(
        await send("8@c.us", `!${name} @2 @3`, ["2@c.us", "3@c.us"]),
        /uma única pessoa/,
      );
    assert.equal(
      store.get(
        "SELECT count FROM warnings WHERE group_id=? AND user_id=?",
        "g@g.us",
        "2@c.us",
      ).count,
      1,
    );
    assert.equal(store.user("2@c.us").vip, 0);
    assert.equal(store.user("2@c.us").banned, 0);
    assert.equal(store.setting("owners", "2@c.us"), "");
    assert.deepEqual(calls, []);
    assert.match(await send("1@c.us", "!kick @2", ["2@c.us"]), /confirmar/);
    assert.match(
      await send("1@c.us", "!warn @2 @3", ["2@c.us", "3@c.us"]),
      /confirmação anterior continua pendente/,
    );
    assert.match(await send("1@c.us", "!cancelar"), /cancelada/);
    assert.match(
      await send("1@c.us", "!confirmar"),
      /Não há confirmação válida/,
    );
    assert.deepEqual(calls, []);
    assert.match(
      await send("1@c.us", "!warn @2", ["2@c.us"]),
      /Total de avisos neste grupo: 2/,
    );
    assert.match(
      await send("1@c.us", "!resetwarn @2", ["2@c.us"]),
      /Avisos removidos/,
    );
    assert.match(
      await send("8@c.us", "!addvip @2", ["2@c.us"]),
      /Registro atualizado/,
    );
    assert.equal(store.user("2@c.us").vip, 1);
    assert.match(await send("1@c.us", "!kick @2", ["2@c.us"]), /confirmar/);
    assert.match(
      await send("1@c.us", "!confirmar"),
      /Solicitação de remoção enviada/,
    );
    assert.deepEqual(calls, [["kick", ["2@c.us"]]]);
    store.setSetting("g@g.us", "group:language", "en");
    assert.match(await send("1@c.us", "!promote @2", ["2@c.us"]), /Confirme/);
    assert.match(
      await send("1@c.us", "!kick @2 @3", ["2@c.us", "3@c.us"]),
      /earlier confirmation is still pending/,
    );
    assert.match(await send("1@c.us", "!cancelar"), /cancelada/);
  } finally {
    store.close();
  }
});
