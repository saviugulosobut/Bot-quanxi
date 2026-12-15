"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Store } = require("../src/database/store");
const { buildRegistry } = require("../src/core/build-registry");
const { createRouter } = require("../src/core/router");
const quiz = require("../src/systems/group-quiz");

function setup() {
  const store = new Store(":memory:");
  store.setSetting("global", "antispam", "off");
  const replies = [], errors = [];
  const route = createRouter({ store, registry: buildRegistry(), client: {}, ownerId: "8@c.us", botId: "9@c.us", logger: { info() {}, error(e) { errors.push(e); } } });
  const participants = ["1@c.us", "2@c.us", "9@c.us"].map((id) => ({ id: { _serialized: id } }));
  const send = (body, { fail = false, target = null } = {}) => route({
    from: "g@g.us", author: "1@c.us", body, mentionedIds: target ? [target] : [],
    getChat: async () => ({ isGroup: true, participants }),
    reply: async (text) => { if (fail) { fail = false; throw Error("private transport detail"); } replies.push(text); },
  });
  return { store, send, replies, errors };
}

test("quiz iniciado mantém estado recuperável quando a apresentação falha", async () => {
  const f = setup();
  try {
    quiz.open(f.store, "g@g.us", "1@c.us");
    quiz.join(f.store, "g@g.us", "2@c.us");
    await f.send("!iniciarquiz", { fail: true });
    assert.match(f.replies.at(-1), /não foi possível confirmar o resultado/i);
    assert.doesNotMatch(f.replies.at(-1), /private transport detail/);
    const state = quiz.status(f.store, "g@g.us");
    assert.equal(state.number, 1);
    await f.send("!quizatual");
    assert.ok(f.replies.at(-1).includes(state.question));
    assert.equal(f.errors.length, 1);
  } finally { f.store.close(); }
});

test("reconhecimento registrado não é tratado como falha após erro na resposta", async () => {
  const f = setup();
  try {
    await f.send("!reputacao @2", { target: "2@c.us", fail: true });
    assert.equal(f.store.get("SELECT COUNT(*) AS n FROM reputation_votes").n, 1);
    assert.match(f.replies.at(-1), /verifique o estado antes de repetir/i);
    assert.doesNotMatch(f.replies.at(-1), /private transport detail/);
    await f.send("!reputacao @2", { target: "2@c.us" });
    assert.match(f.replies.at(-1), /já reconheceu/);
    assert.equal(f.store.get("SELECT COUNT(*) AS n FROM reputation_votes").n, 1);
  } finally { f.store.close(); }
});
