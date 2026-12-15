"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Store } = require("../src/database/store");
const { buildRegistry } = require("../src/core/build-registry");
const { createRouter } = require("../src/core/router");

function setup() {
  const store = new Store(":memory:");
  store.setSetting("global", "antispam", "off");
  store.protect("9@c.us");
  const replies = [], errors = [];
  const route = createRouter({ store, registry: buildRegistry(), client: {}, ownerId: "8@c.us", botId: "9@c.us", logger: { info() {}, error(e) { errors.push(e); } } });
  const participants = ["1@c.us", "2@c.us", "8@c.us", "9@c.us"].map((id) => ({ id: { _serialized: id } }));
  const send = (name, { actor = "1@c.us", target = "2@c.us", fail = false } = {}) => route({
    from: "g@g.us", author: actor, body: `!${name} @alvo`, mentionedIds: [target],
    getChat: async () => ({ isGroup: true, participants }),
    reply: async (text, _quoted, options) => { if (fail) { fail = false; throw Error("transport"); } replies.push({ text, options }); },
  });
  return { store, send, replies, errors };
}

test("pedidos identificam participantes e preservam privacidade do proprietário", async () => {
  const f = setup();
  try {
    await f.send("casar");
    assert.match(f.replies.at(-1).text, /De: @1\nPara: @2/);
    assert.deepEqual(f.replies.at(-1).options.mentions, ["1@c.us", "2@c.us"]);
    await f.send("convidaramizade", { actor: "8@c.us" });
    assert.match(f.replies.at(-1).text, /De: Participante\nPara: @2/);
    assert.doesNotMatch(f.replies.at(-1).text, /@8/);
    assert.deepEqual(f.replies.at(-1).options.mentions, ["2@c.us"]);
    assert.equal(f.store.get("SELECT COUNT(*) AS n FROM proposals").n, 1);
    assert.equal(f.store.get("SELECT COUNT(*) AS n FROM social_requests").n, 1);
  } finally { f.store.close(); }
});

test("falha ao avisar não afirma que pedido já registrado falhou", async () => {
  const f = setup();
  try {
    await f.send("casar", { fail: true });
    assert.equal(f.store.get("SELECT COUNT(*) AS n FROM proposals").n, 1);
    assert.match(f.replies.at(-1).text, /não foi possível confirmar o resultado/i);
    await f.send("convidaramizade", { fail: true });
    assert.equal(f.store.get("SELECT COUNT(*) AS n FROM social_requests").n, 1);
    assert.match(f.replies.at(-1).text, /verifique o estado antes de repetir/i);
    assert.equal(f.errors.length, 2);
  } finally { f.store.close(); }
});
