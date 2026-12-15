"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Store } = require("../src/database/store");
const reminders = require("../src/systems/reminders");
const groupMessages = require("../src/systems/group-messages");
const tick = () => new Promise((resolve) => setImmediate(resolve));

test("lembrete em envio não bloqueia parada nem toca no banco fechado ao terminar tarde", async () => {
  const s = new Store(":memory:");
  s.run(
    "INSERT INTO reminders(chat_id,user_id,body,due) VALUES(?,?,?,?)",
    "g",
    "a@c.us",
    "hora",
    0,
  );
  let release, notify;
  const started = new Promise((resolve) => {
    notify = resolve;
  });
  const response = new Promise((resolve) => {
    release = resolve;
  });
  const logs = [];
  const client = {
    sendMessage() {
      notify();
      return response;
    },
  };
  const stop = reminders.startDelivery(
    s,
    client,
    { error: (e) => logs.push(e) },
    { intervalMs: 1, stopWaitMs: 10 },
  );
  let guard;
  try {
    await Promise.race([
      started,
      new Promise((_, reject) => {
        guard = setTimeout(() => reject(Error("envio não iniciou")), 1000);
      }),
    ]);
  } finally {
    clearTimeout(guard);
  }
  await stop();
  assert.equal(s.get("SELECT COUNT(*) AS n FROM reminders").n, 1);
  s.close();
  release();
  await tick();
  assert.deepEqual(logs, []);
});

test("mensagem automática pendente não inicia próximos envios depois de parar", async () => {
  const s = new Store(":memory:");
  const date = new Date(Date.UTC(2026, 0, 5, 10, 15));
  const hh = String(date.getUTCHours()).padStart(2, "0");
  const mm = String(date.getUTCMinutes()).padStart(2, "0");
  groupMessages.configure(s, "1@g.us", `${hh}:${mm}`, "primeiro");
  groupMessages.configure(s, "2@g.us", `${hh}:${mm}`, "segundo");
  let release;
  const sent = [];
  const client = {
    sendMessage(id) {
      sent.push(id);
      return new Promise((resolve) => {
        release = resolve;
      });
    },
  };
  const errors = [];
  const stop = groupMessages.start(
    s,
    client,
    { error: (e) => errors.push(e) },
    { intervalMs: 100000, stopWaitMs: 10, now: () => date.getTime() },
  );
  assert.equal(sent.length, 1);
  await stop();
  assert.equal(
    s.get("SELECT COUNT(*) AS n FROM group_automessages WHERE last_day<>''").n,
    1,
  );
  s.close();
  release();
  await tick();
  assert.equal(sent.length, 1);
  assert.deepEqual(errors, []);
});
