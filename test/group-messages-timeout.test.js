"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Store } = require("../src/database/store");
const messages = require("../src/systems/group-messages");

test("envio automático preso solicita reconexão e não é repetido como se tivesse falhado", async () => {
  const s = new Store(":memory:");
  messages.configure(s, "a@g.us", "12:00", "A");
  messages.configure(s, "b@g.us", "12:00", "B");
  const now = Date.parse("2026-12-15T12:00:00Z");
  let active = true,
    calls = 0,
    first,
    release,
    restarts = 0;
  const stuck = new Promise((resolve) => {
    release = resolve;
  });
  const keeper = setTimeout(() => {}, 1000);
  try {
    await messages.deliver(
      s,
      {
        sendMessage: async (id) => {
          calls++;
          first = id;
          await stuck;
        },
      },
      now,
      { error() {} },
      () => !active,
      {
        timeoutMs: 20,
        onStall: () => {
          active = false;
          restarts++;
        },
      },
    );
  } finally {
    clearTimeout(keeper);
  }
  assert.equal(calls, 1);
  assert.equal(restarts, 1);
  assert.equal(
    s.get("SELECT last_day FROM group_automessages WHERE group_id=?", first)
      .last_day,
    "2026-12-15",
  );
  const resumed = [];
  await messages.deliver(
    s,
    {
      sendMessage: async (id) => {
        resumed.push(id);
      },
    },
    now + 1000,
    { error() {} },
  );
  assert.equal(resumed.length, 1);
  assert.ok(!resumed.includes(first));
  release();
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(calls, 1);
  s.close();
});
