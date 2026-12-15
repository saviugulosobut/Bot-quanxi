"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const { Store } = require("../src/database/store");
const { buildRegistry } = require("../src/core/build-registry");
const { createRouter } = require("../src/core/router");
const detective = require("../src/systems/detective");

test("investigação recupera resultado após falha e reinício sem pagar duas vezes", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "quanxi-detective-")), file = path.join(dir, "db.sqlite"), group = "g@g.us", a = "1@c.us", b = "2@c.us";
  let store = new Store(file);
  try {
    store.setSetting("global", "antispam", "off");
    detective.open(store, group, a);
    detective.join(store, group, b);
    detective.start(store, group, a, Date.now(), () => 0);
    detective.clue(store, group, a);
    const participants = [a, b].map((id) => ({ id: { _serialized: id } }));
    const route = createRouter({ store, registry: buildRegistry(), client: {}, ownerId: "8@c.us", botId: "9@c.us", logger: { info() {}, error() {} } });
    let response, calls = 0;
    await route({ from: group, author: b, body: `!acusardetetive ${detective.CASES[0].solution}`, getChat: async () => ({ isGroup: true, participants }), reply: async (text) => { if (calls++ === 0) throw Error("network"); response = text; } });
    assert.match(response, /Não foi possível confirmar/);
    store.close();
    store = new Store(file);
    const state = detective.status(store, group);
    assert.equal(state.done, true);
    assert.equal(state.won, true);
    assert.equal(state.answer, detective.CASES[0].solution);
    assert.equal(state.rewarded, 2);
    assert.equal(store.get("SELECT SUM(points) AS n FROM game_scores WHERE chat_id=?", group).n, 2);
    assert.throws(() => detective.accuse(store, group, b, state.answer), /não há investigação/);
    const c = { store, chatId: group, actor: b, prefix: "!", client: {}, chat: { isGroup: true, participants } };
    assert.match(await buildRegistry().get("casoatual").run(c), /Caso resolvido/);
    assert.equal(detective.close(store, group, a), true);
    assert.equal(store.get("SELECT SUM(points) AS n FROM game_scores WHERE chat_id=?", group).n, 2);
  } finally { store.close(); fs.rmSync(dir, { recursive: true, force: true }); }
});

test("investigação perdida pode ser consultada e substituída por nova rodada", () => {
  const s = new Store(":memory:");
  try {
    detective.open(s, "g", "a", 0);
    detective.join(s, "g", "b", 1);
    detective.start(s, "g", "a", 2, () => 0);
    detective.clue(s, "g", "a", 3);
    const wrong = detective.CASES[0].suspects.find((x) => x !== detective.CASES[0].solution);
    detective.accuse(s, "g", "b", wrong, 4);
    detective.accuse(s, "g", "a", wrong, 5);
    detective.accuse(s, "g", "b", wrong, 6);
    const result = detective.status(s, "g", 7);
    assert.equal(result.done, true);
    assert.equal(result.lost, true);
    assert.equal(s.get("SELECT COUNT(*) AS n FROM game_scores").n, 0);
    detective.open(s, "g", "a", 8);
    assert.equal(detective.status(s, "g", 9).joining, true);
  } finally { s.close(); }
});
