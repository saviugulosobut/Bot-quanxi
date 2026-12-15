"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Store } = require("../src/database/store");
const { deliverDue } = require("../src/systems/reminders");

test("consultas travadas de grupo e LID não crescem a cada lembrete", async () => {
  for (const mode of ["group", "lid"]) {
    const store = new Store(":memory:");
    let calls = 0;
    const sent = [];
    try {
      for (let i = 0; i < 6; i++)
        store.run(
          "INSERT INTO reminders(chat_id,user_id,body,due) VALUES(?,?,?,0)",
          "g@g.us",
          "123@c.us",
          `aviso ${i}`,
        );
      const client = {
        getChatById: (id) =>
          mode === "group"
            ? (calls++, new Promise(() => {}))
            : Promise.resolve({
                id: { _serialized: id },
                isGroup: true,
                participants: [{ id: { _serialized: "123@lid" } }],
              }),
        getContactLidAndPhone: () => (calls++, new Promise(() => {})),
        sendMessage: async (...args) => sent.push(args),
      };
      await deliverDue(store, client, { error() {} }, () => false, {
        lookupTimeoutMs: 15,
      });
      assert.equal(calls, 4, mode);
      assert.equal(sent.length, 6);
      assert.ok(
        sent.every((entry) => /Lembrete para uma pessoa/.test(entry[1])),
      );
      assert.ok(sent.every((entry) => entry[2].mentions.length === 0));
      assert.equal(store.get("SELECT COUNT(*) AS n FROM reminders").n, 0);
    } finally {
      store.close();
    }
  }
});
