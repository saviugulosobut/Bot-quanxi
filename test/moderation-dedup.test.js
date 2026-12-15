"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Store } = require("../src/database/store");
const { createModeration } = require("../src/core/moderation");

function fixture() {
  const store = new Store(":memory:");
  for (const group of ["g@g.us", "h@g.us"]) store.setSetting(group, "antiflood", "on");
  const participants = [
    { id: { _serialized: "1@c.us" } },
    { id: { _serialized: "9@c.us" }, isAdmin: true },
  ];
  let deleted = 0;
  const moderate = createModeration({ store, client: {}, ownerId: "8@c.us", botId: "9@c.us" });
  const message = (id, group = "g@g.us") => ({
    id: { _serialized: id }, from: group, author: "1@c.us", body: "Olá",
    getChat: async () => ({ participants }),
    delete: async () => { deleted++; },
  });
  return { store, moderate, message, deleted: () => deleted };
}

test("eventos duplicados não aumentam o antiflood nem apagam novamente", async () => {
  const f = fixture();
  try {
    assert.equal(await f.moderate(f.message("a")), false);
    for (let i = 0; i < 8; i++) assert.equal(await f.moderate(f.message("a")), true);
    for (const id of ["b", "c", "d", "e"]) assert.equal(await f.moderate(f.message(id)), false);
    assert.equal(f.deleted(), 0);
    assert.equal(await f.moderate(f.message("f")), true);
    assert.equal(await f.moderate(f.message("f")), true);
    assert.equal(f.deleted(), 1);
    assert.equal(f.store.get("SELECT COUNT(*) AS n FROM moderation_history").n, 1);
  } finally { f.store.close(); }
});

test("IDs iguais em grupos distintos são tratados separadamente", async () => {
  const f = fixture();
  try {
    assert.equal(await f.moderate(f.message("same", "g@g.us")), false);
    assert.equal(await f.moderate(f.message("same", "h@g.us")), false);
    assert.equal(await f.moderate(f.message("same", "g@g.us")), true);
    assert.equal(await f.moderate(f.message("same", "h@g.us")), true);
  } finally { f.store.close(); }
});

test("eventos simultâneos são marcados antes de aguardar a conversa", async () => {
  const f = fixture();
  let release;
  const waiting = new Promise((resolve) => { release = resolve; });
  const first = f.message("concurrent");
  first.getChat = async () => { await waiting; return { participants: [
    { id: { _serialized: "1@c.us" } }, { id: { _serialized: "9@c.us" }, isAdmin: true },
  ] }; };
  try {
    const processing = f.moderate(first);
    assert.equal(await f.moderate(f.message("concurrent")), true);
    release();
    assert.equal(await processing, false);
    assert.equal(f.deleted(), 0);
  } finally { release(); f.store.close(); }
});

test("ID volta a ser aceito após o prazo e mensagens sem ID continuam funcionando", async () => {
  const f = fixture();
  const actualNow = Date.now;
  let now = 1_000_000;
  Date.now = () => now;
  try {
    assert.equal(await f.moderate(f.message("old")), false);
    assert.equal(await f.moderate(f.message("old")), true);
    now += 120_000;
    assert.equal(await f.moderate(f.message("old")), false);
    const noId = f.message(undefined);
    delete noId.id;
    assert.equal(await f.moderate(noId), false);
    assert.equal(await f.moderate(noId), false);
  } finally { Date.now = actualNow; f.store.close(); }
});
