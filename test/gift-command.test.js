"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Store } = require("../src/database/store");
const { buildRegistry } = require("../src/core/build-registry");
const { createRouter } = require("../src/core/router");

function fixture() {
  const store = new Store(":memory:");
  store.setSetting("global", "antispam", "off");
  store.protect("9@c.us");
  store.user("1@c.us");
  store.run("INSERT INTO inventory VALUES(?,?,?)", "1@c.us", "pocao", 3);
  const responses = [], errors = [];
  let failReply = false;
  const chat = { isGroup: true, participants: ["1@c.us", "2@c.us", "9@c.us"].map((id) => ({ id: { _serialized: id } })) };
  const route = createRouter({ store, registry: buildRegistry(), client: {}, ownerId: "8@c.us", botId: "9@c.us", logger: { info() {}, error(e) { errors.push(e); } } });
  const send = (id, text, target = "2@c.us") => route({
    id: { _serialized: id }, from: "g@g.us", author: "1@c.us", body: text,
    mentionedIds: target ? [target] : [], getChat: async () => chat,
    reply: async (text, _quoted, options) => {
      if (failReply) { failReply = false; throw Error("simulated transport failure"); }
      responses.push({ text, options });
    },
  });
  const quantity = (id) => store.get("SELECT quantity FROM inventory WHERE user_id=? AND item='pocao'", id)?.quantity || 0;
  return { store, responses, errors, send, quantity, failNextReply: () => { failReply = true; } };
}

test("presentear transfere itens pelo roteador uma vez e anuncia o destinatário", async () => {
  const f = fixture();
  try {
    await f.send("gift-1", "!presentear @2 pocao 2");
    assert.equal(f.quantity("1@c.us"), 1);
    assert.equal(f.quantity("2@c.us"), 2);
    assert.match(f.responses.at(-1).text, /recebeu 2× Poção/);
    assert.deepEqual(f.responses.at(-1).options.mentions, ["2@c.us"]);
    await f.send("gift-1", "!presentear @2 pocao 2");
    assert.equal(f.quantity("1@c.us"), 1);
    assert.equal(f.quantity("2@c.us"), 2);
    assert.deepEqual(f.errors, []);
  } finally { f.store.close(); }
});

test("falha ao enviar confirmação de presente alerta resultado incerto sem repetir transferência", async () => {
  const f = fixture();
  try {
    f.failNextReply();
    await f.send("gift-uncertain", "!presentear @2 pocao 2");
    assert.equal(f.quantity("1@c.us"), 1);
    assert.equal(f.quantity("2@c.us"), 2);
    assert.match(f.responses.at(-1).text, /não foi possível confirmar o resultado/i);
    assert.match(f.responses.at(-1).text, /verifique o estado antes de repetir/i);
    await f.send("gift-uncertain", "!presentear @2 pocao 2");
    assert.equal(f.quantity("1@c.us"), 1);
    assert.equal(f.quantity("2@c.us"), 2);
    assert.equal(f.errors.length, 1);
  } finally { f.store.close(); }
});

test("presente inválido, externo ou para o bot conserva inventário", async () => {
  const f = fixture();
  try {
    await f.send("gift-2", "!presentear @2 pocao 4");
    assert.match(f.responses.at(-1).text, /insuficientes/);
    await f.send("gift-3", "!presentear @7 pocao 1", "7@c.us");
    assert.match(f.responses.at(-1).text, /grupo/);
    await f.send("gift-4", "!presentear @9 pocao 1", "9@c.us");
    assert.match(f.responses.at(-1).text, /indisponível/);
    assert.equal(f.quantity("1@c.us"), 3);
    assert.equal(f.quantity("2@c.us"), 0);
    assert.equal(f.quantity("9@c.us"), 0);
    assert.deepEqual(f.errors, []);
  } finally { f.store.close(); }
});
