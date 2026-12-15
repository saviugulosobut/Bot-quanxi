"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Store } = require("../src/database/store");
const reminders = require("../src/systems/reminders");
const logger = { error() {} };

function add(store, group, user, body = "aviso") {
  store.run(
    "INSERT INTO reminders(chat_id,user_id,body,due) VALUES(?,?,?,0)",
    group,
    user,
    body,
  );
  return store.get("SELECT last_insert_rowid() AS id").id;
}

test("lembrete menciona somente pessoa confirmada no grupo, inclusive por LID", async () => {
  const store = new Store(":memory:");
  try {
    store.setSetting("en@g.us", "group:language", "en");
    add(store, "en@g.us", "333@c.us", "direto");
    add(store, "en@g.us", "444@c.us", "lid");
    add(store, "en@g.us", "555@c.us", "saiu");
    add(store, "en@g.us", "111@c.us", "dono");
    const sent = [];
    await reminders.deliverDue(
      store,
      {
        getChatById: async (id) => ({
          id: { _serialized: id },
          isGroup: true,
          participants: ["333@c.us", "444@lid"].map((member) => ({
            id: { _serialized: member },
          })),
        }),
        getContactLidAndPhone: async () => [{ lid: "444@lid", pn: "444@c.us" }],
        sendMessage: async (...args) => sent.push(args),
      },
      logger,
      () => false,
      { ownerId: "111@c.us" },
    );
    assert.match(sent[0][1], /Reminder for @333: direto/);
    assert.deepEqual(sent[0][2].mentions, ["333@c.us"]);
    assert.match(sent[1][1], /Reminder for @444: lid/);
    assert.deepEqual(sent[1][2].mentions, ["444@lid"]);
    assert.match(sent[2][1], /Reminder for a participant: saiu/);
    assert.doesNotMatch(sent[2][1], /555/);
    assert.deepEqual(sent[2][2].mentions, []);
    assert.match(sent[3][1], /Reminder for the owner: dono/);
    assert.deepEqual(sent[3][2].mentions, []);
  } finally {
    store.close();
  }
});

test("consulta indisponível, grupo divergente ou prazo esgotado não divulga identidade", async () => {
  for (const lookup of [
    async () => {
      throw Error("unavailable");
    },
    async () => ({
      id: { _serialized: "other@g.us" },
      isGroup: true,
      participants: [{ id: { _serialized: "333@c.us" } }],
    }),
    async () => new Promise(() => {}),
  ]) {
    const store = new Store(":memory:");
    try {
      add(store, "g@g.us", "333@c.us");
      const sent = [];
      await reminders.deliverDue(
        store,
        {
          getChatById: lookup,
          sendMessage: async (...args) => sent.push(args),
        },
        logger,
        () => false,
        { lookupTimeoutMs: 15 },
      );
      assert.equal(sent.length, 1);
      assert.match(sent[0][1], /Lembrete para uma pessoa/);
      assert.doesNotMatch(sent[0][1], /333/);
      assert.deepEqual(sent[0][2].mentions, []);
    } finally {
      store.close();
    }
  }
});

test("cancelamento e reagendamento durante consulta não iniciam o envio antigo", async () => {
  for (const operation of ["cancel", "reschedule"]) {
    const store = new Store(":memory:");
    try {
      const id = add(store, "g@g.us", "333@c.us");
      let started,
        release,
        calls = 0;
      const lookupStarted = new Promise((resolve) => {
        started = resolve;
      });
      const lookup = new Promise((resolve) => {
        release = resolve;
      });
      const delivery = reminders.deliverDue(
        store,
        {
          getChatById: () => {
            started();
            return lookup;
          },
          sendMessage: async () => {
            calls++;
          },
        },
        logger,
      );
      await lookupStarted;
      if (operation === "cancel")
        reminders.cancel(store, "g@g.us", "333@c.us", String(id));
      else reminders.reschedule(store, "g@g.us", "333@c.us", String(id), "1m");
      release({
        id: { _serialized: "g@g.us" },
        isGroup: true,
        participants: [{ id: { _serialized: "333@c.us" } }],
      });
      await delivery;
      assert.equal(calls, 0, operation);
      assert.equal(
        store.get("SELECT COUNT(*) AS n FROM reminders").n,
        operation === "cancel" ? 0 : 1,
      );
    } finally {
      store.close();
    }
  }
});

test("consulta pendente ao encerrar não acessa o banco depois do fechamento", async () => {
  const store = new Store(":memory:");
  add(store, "g@g.us", "333@c.us");
  let started,
    release,
    sends = 0;
  const errors = [];
  const lookupStarted = new Promise((resolve) => {
    started = resolve;
  });
  const lookup = new Promise((resolve) => {
    release = resolve;
  });
  const stop = reminders.startDelivery(
    store,
    {
      getChatById: () => {
        started();
        return lookup;
      },
      sendMessage: async () => {
        sends++;
      },
    },
    { error: (message) => errors.push(message) },
    { intervalMs: 1, stopWaitMs: 10 },
  );
  await lookupStarted;
  await stop();
  store.close();
  release({
    id: { _serialized: "g@g.us" },
    isGroup: true,
    participants: [{ id: { _serialized: "333@c.us" } }],
  });
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(sends, 0);
  assert.deepEqual(errors, []);
});
