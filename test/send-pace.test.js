"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { createPace } = require("../src/core/send-pace");

test("envios saem um por vez e a fila tem limite", async () => {
  const gates = [], typing = [];
  const pace = createPace({
    maxWaiting: 2,
    sleep: () => new Promise((resolve) => gates.push(resolve)),
  });
  const sock = { sendPresenceUpdate: async (s, jid) => typing.push(jid) };
  const a = pace(sock, "a"), b = pace(sock, "b");
  await assert.rejects(pace(sock, "c"), /cheia/);
  await new Promise(setImmediate);
  assert.deepEqual(typing, ["a"]);
  gates.shift()();
  await a;
  await new Promise(setImmediate);
  assert.deepEqual(typing, ["a", "b"]);
  gates.shift()();
  await b;
});
