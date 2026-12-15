"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"),
  os = require("node:os"),
  path = require("node:path");
const { Store } = require("../src/database/store");
const { buildRegistry } = require("../src/core/build-registry");
const { createRouter } = require("../src/core/router");

test("duelo recupera convite, tabuleiro e resultado após reinício e resposta perdida", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "quanxi-duel-result-")),
    file = path.join(dir, "db.sqlite");
  const group = "g@g.us",
    ids = ["1@c.us", "2@c.us"];
  let store = new Store(file);
  try {
    store.setSetting("global", "antispam", "off");
    const reg = buildRegistry();
    const ctx = {
      store,
      chatId: group,
      actor: ids[0],
      prefix: "!",
      args: [],
      target: async () => ids[1],
      chat: {
        isGroup: true,
        participants: ids.map((id) => ({ id: { _serialized: id } })),
      },
      message: { mentionedIds: [ids[1]], reply: async () => {} },
    };
    await reg.get("duelo").run(ctx);
    assert.match(await reg.get("dueloatual").run(ctx), /convite/i);
    await reg.get("aceitarduelo").run({ ...ctx, actor: ids[1] });
    for (const [actor, choice] of [
      [ids[0], "1"],
      [ids[1], "4"],
      [ids[0], "2"],
      [ids[1], "5"],
    ])
      await reg.get("jogada").run({ ...ctx, actor, args: [choice] });
    assert.match(await reg.get("dueloatual").run(ctx), /X │ X │ 3/);
    const route = createRouter({
      store,
      registry: reg,
      client: {},
      ownerId: "8@c.us",
      botId: "9@c.us",
      logger: { info() {}, error() {} },
    });
    let response,
      calls = 0;
    await route({
      from: group,
      author: ids[0],
      body: "!jogada 3",
      getChat: async () => ctx.chat,
      reply: async (text) => {
        if (calls++ === 0) throw Error("network");
        response = text;
      },
    });
    assert.match(response, /Não foi possível confirmar/);
    store.close();
    store = new Store(file);
    ctx.store = store;
    assert.match(await reg.get("dueloatual").run(ctx), /X venceu/);
    assert.equal(
      store.get(
        "SELECT points FROM game_scores WHERE chat_id=? AND user_id=?",
        group,
        ids[0],
      ).points,
      2,
    );
    assert.match(
      await reg.get("jogada").run({ ...ctx, args: ["3"] }),
      /não tem/,
    );
    assert.match(
      await reg.get("aceitarduelo").run({ ...ctx, actor: ids[1] }),
      /Não há/,
    );
    assert.match(await reg.get("encerrarduelo").run(ctx), /resultado/i);
    assert.equal(
      store.get(
        "SELECT points FROM game_scores WHERE chat_id=? AND user_id=?",
        group,
        ids[0],
      ).points,
      2,
    );
    assert.match(
      await reg.get("menujogos").run({ prefix: "?" }),
      /\?dueloatual/,
    );
  } finally {
    store.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("empate pode ser recuperado, substituído e expira sem pontuação", async () => {
  const store = new Store(":memory:"),
    reg = buildRegistry();
  const ctx = {
    store,
    chatId: "g@g.us",
    actor: "a",
    prefix: "!",
    target: async () => "b",
    chat: { participants: [{ id: { _serialized: "b" } }] },
    message: { mentionedIds: ["b"], reply: async () => {} },
  };
  try {
    await reg.get("duelo").run(ctx);
    await reg.get("aceitarduelo").run({ ...ctx, actor: "b" });
    for (const [actor, choice] of [
      ["a", "1"],
      ["b", "2"],
      ["a", "3"],
      ["b", "5"],
      ["a", "4"],
      ["b", "6"],
      ["a", "8"],
      ["b", "7"],
      ["a", "9"],
    ])
      await reg.get("jogada").run({ ...ctx, actor, args: [choice] });
    assert.match(await reg.get("dueloatual").run(ctx), /Empate/);
    assert.equal(store.get("SELECT COUNT(*) AS n FROM game_scores").n, 0);
    assert.match(
      await reg.get("encerrarduelo").run({ ...ctx, actor: "outro" }),
      /não participa/,
    );
    assert.match(
      await reg.get("dueloatual").run({ ...ctx, chatId: "outro@g.us" }),
      /Não há/,
    );
    await reg.get("duelo").run(ctx);
    assert.match(await reg.get("dueloatual").run(ctx), /convite/i);
    store.run("UPDATE group_duels SET expires=0 WHERE chat_id=?", ctx.chatId);
    assert.match(await reg.get("dueloatual").run(ctx), /Não há/);
  } finally {
    store.close();
  }
});

test("falha ao conceder pontos reverte a jogada final", async () => {
  const store = new Store(":memory:"),
    reg = buildRegistry();
  const ctx = {
    store,
    chatId: "g@g.us",
    actor: "a",
    prefix: "!",
    target: async () => "b",
    chat: { participants: [{ id: { _serialized: "b" } }] },
    message: { mentionedIds: ["b"], reply: async () => {} },
  };
  try {
    await reg.get("duelo").run(ctx);
    await reg.get("aceitarduelo").run({ ...ctx, actor: "b" });
    for (const [actor, choice] of [
      ["a", "1"],
      ["b", "4"],
      ["a", "2"],
      ["b", "5"],
    ])
      await reg.get("jogada").run({ ...ctx, actor, args: [choice] });
    store.run(
      "CREATE TRIGGER test_score_failure BEFORE INSERT ON game_scores BEGIN SELECT RAISE(ABORT, 'falha sintética'); END",
    );
    await assert.rejects(
      reg.get("jogada").run({ ...ctx, args: ["3"] }),
      /falha sintética/,
    );
    assert.match(await reg.get("dueloatual").run(ctx), /X │ X │ 3/);
    assert.equal(store.get("SELECT COUNT(*) AS n FROM game_scores").n, 0);
    store.run("DROP TRIGGER test_score_failure");
    assert.match(
      await reg.get("jogada").run({ ...ctx, args: ["3"] }),
      /X venceu/,
    );
    assert.equal(
      store.get(
        "SELECT points FROM game_scores WHERE chat_id=? AND user_id=?",
        ctx.chatId,
        "a",
      ).points,
      2,
    );
  } finally {
    store.close();
  }
});
