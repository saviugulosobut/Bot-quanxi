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
  const registry = buildRegistry();
  const route = createRouter({
    store,
    registry,
    client: {},
    ownerId: "8@c.us",
    botId: "9@c.us",
    logger: { info() {}, error() {} },
  });
  const participants = ["1@c.us", "2@c.us", "3@c.us", "8@c.us", "9@c.us"].map(
    (id) => ({ id: { _serialized: id } }),
  );
  async function send(chat, actor, body, mentions = []) {
    const group = chat.endsWith("@g.us"),
      replies = [];
    await route({
      from: chat,
      author: group ? actor : undefined,
      body,
      mentionedIds: mentions,
      getChat: async () => ({ isGroup: group, participants }),
      reply: async (...args) => replies.push(args),
    });
    return replies;
  }
  return { store, registry, send };
}

test("reconhecimento valida integrantes, evita votos duplicados e oculta identidades protegidas", async () => {
  const { store, send } = fixture();
  try {
    assert.match(
      (await send("g@g.us", "1@c.us", "!reputacao"))[0][0],
      /reconhecimento neste grupo: 0/,
    );
    assert.match(
      (await send("g@g.us", "1@c.us", "!reputacao @4", ["4@c.us"]))[0][0],
      /deste grupo/,
    );
    assert.match(
      (await send("g@g.us", "1@c.us", "!reputacao @9", ["9@c.us"]))[0][0],
      /não recebe reputação/,
    );
    assert.match(
      (await send("g@g.us", "1@c.us", "!reputacao @1", ["1@c.us"]))[0][0],
      /outra pessoa/,
    );
    const concurrent = await Promise.all([
      send("g@g.us", "1@c.us", "!reputacao @2", ["2@c.us"]),
      send("g@g.us", "1@c.us", "!reputacao @3", ["3@c.us"]),
    ]);
    const bodies = concurrent.map((result) => result[0][0]);
    assert.equal(
      bodies.filter((body) => body.includes("recebeu reconhecimento")).length,
      1,
    );
    assert.equal(
      bodies.filter((body) => body.includes("já reconheceu")).length,
      1,
    );
    assert.equal(
      store.get(
        "SELECT COUNT(*) AS n FROM reputation_votes WHERE group_id=?",
        "g@g.us",
      ).n,
      1,
    );
    const owner = (
      await send("g@g.us", "2@c.us", "!reputacao @8", ["8@c.us"])
    )[0];
    assert.doesNotMatch(owner[0], /@8/);
    assert.deepEqual(owner[2].mentions, []);
    const otherGroup = await send("h@g.us", "1@c.us", "!reputacao @2", [
      "2@c.us",
    ]);
    assert.match(otherGroup[0][0], /recebeu reconhecimento/);
    const ranking = (await send("g@g.us", "3@c.us", "!rankreputacao"))[0];
    assert.match(ranking[0], /RECONHECIMENTO DO GRUPO/);
    assert.doesNotMatch(ranking[0], /@8/);
    assert.ok(!ranking[2].mentions.includes("8@c.us"));
  } finally {
    store.close();
  }
});

test("temporada valida data, isola grupo e oculta proprietários e ex-integrantes", async () => {
  const { store, send } = fixture();
  try {
    const month = new Date().toISOString().slice(0, 7);
    for (const [group, user, points] of [
      ["g@g.us", "2@c.us", 7],
      ["g@g.us", "8@c.us", 6],
      ["g@g.us", "4@c.us", 5],
      ["h@g.us", "3@c.us", 99],
    ])
      store.run(
        "INSERT INTO season_scores(group_id,user_id,month,points) VALUES(?,?,?,?)",
        group,
        user,
        month,
        points,
      );
    assert.match(
      (await send("g@g.us", "2@c.us", "!temporada"))[0][0],
      /Seus pontos de jogo: 7/,
    );
    for (const suffix of ["2026-13", "2026-12 extra"])
      assert.match(
        (await send("g@g.us", "2@c.us", `!ranktemporada ${suffix}`))[0][0],
        /Use uma temporada/,
      );
    assert.match(
      (await send("g@g.us", "2@c.us", "!ranktemporada 2001-01"))[0][0],
      /Nenhum ponto registrado/,
    );
    const ranking = (await send("g@g.us", "2@c.us", "!ranktemporada"))[0];
    assert.match(ranking[0], /@2 — 7 pontos/);
    assert.doesNotMatch(ranking[0], /@8|@4|99 pontos/);
    assert.deepEqual(ranking[2].mentions, ["2@c.us"]);
  } finally {
    store.close();
  }
});

test("favoritos validam sintaxe, normalizam alias e respeitam limite pessoal", async () => {
  const { store, registry, send } = fixture();
  try {
    store.setSetting("g@g.us", "group:prefix", "?");
    assert.match(
      (await send("g@g.us", "1@c.us", "?favoritar ?rps"))[0][0],
      /\?jokenpo/,
    );
    assert.match(
      (await send("1@c.us", undefined, "!favoritos"))[0][0],
      /!jokenpo/,
    );
    assert.match(
      (await send("2@c.us", undefined, "!favoritos"))[0][0],
      /lista está vazia/,
    );
    assert.match(
      (await send("1@c.us", undefined, "!favoritar jo!kenpo"))[0][0],
      /comando existente/,
    );
    assert.match(
      (
        await send("1@c.us", undefined, "!favoritar remover jokenpo extra")
      )[0][0],
      /Use !favoritar/,
    );
    assert.equal(
      store.get("SELECT COUNT(*) AS n FROM favorites WHERE user_id=?", "1@c.us")
        .n,
      1,
    );
    const candidates = [...registry.commands.keys()]
      .filter((name) => name !== "jokenpo")
      .slice(0, 20);
    for (const name of candidates.slice(0, 19))
      assert.match(
        (await send("1@c.us", undefined, `!favoritar ${name}`))[0][0],
        /guardado/,
      );
    assert.match(
      (await send("1@c.us", undefined, `!favoritar ${candidates[19]}`))[0][0],
      /20 favoritos/,
    );
    assert.match(
      (await send("1@c.us", undefined, "!favoritar jokenpo"))[0][0],
      /guardado/,
    );
    assert.match(
      (await send("1@c.us", undefined, "!favoritar remover !jokenpo"))[0][0],
      /Removido/,
    );
    assert.equal(
      store.get("SELECT COUNT(*) AS n FROM favorites WHERE user_id=?", "1@c.us")
        .n,
      19,
    );
  } finally {
    store.close();
  }
});
