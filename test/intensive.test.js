"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { buildRegistry } = require("../src/core/build-registry");
const { createRouter } = require("../src/core/router");
const { Store } = require("../src/database/store");
const { meters } = require("../src/commands/meters");
const { invest, redeem } = require("../src/systems/investment");
const rpg = require("../src/systems/rpg");
const registry = buildRegistry();
const run = (name, c) =>
  registry.get(name).run({ prefix: "!", args: [], text: "", ...c });
test("150 medidores distintos, menção validada e navegação por assunto", async () => {
  assert.equal(meters.size, 150);
  assert.equal(new Set([...meters.values()].map((m) => m.scene)).size, 150);
  for (const m of meters.values())
    assert.match(await run("medir", { args: [m.name] }), /Sorteio fictício/);
  const target = "2@lid";
  const store = new Store(":memory:");
  let reply;
  await run("vilao", {
    store,
    ownerId: "1@c.us",
    client: { getContactLidAndPhone: async ([lid]) => [{ lid, pn: "2@c.us" }] },
    chat: { participants: [{ id: { _serialized: target } }] },
    message: {
      mentionedIds: [target],
      reply: async (...args) => {
        reply = args;
      },
    },
  });
  assert.deepEqual(reply[2].mentions, [target]);
  store.close();
  assert.match(
    await run("vilao", { message: { mentionedIds: [target] } }),
    /deste grupo/,
  );
  assert.deepEqual(registry.suggest("youtubee"), [
    "play",
    "yt",
    "ytsearch",
    "ytinfo",
    "menuyt",
  ]);
  assert.match(await run("ajuda", { args: ["ban"] }), /bot administrador/);
});
test("prefixo e bloqueios por grupo nunca afetam outro grupo ou usuários sem permissão", async () => {
  const store = new Store(":memory:");
  let time = 100000;
  const route = createRouter({
    store,
    registry,
    client: {},
    ownerId: "100@c.us",
    botId: "500@c.us",
    now: () => (time += 2000),
    logger: { info() {}, error() {} },
  });
  const send = async (group, actor, body) => {
    const replies = [];
    await route({
      from: group,
      author: actor,
      body,
      getChat: async () => ({
        isGroup: true,
        participants: [
          { id: { _serialized: "100@c.us" }, isAdmin: true },
          { id: { _serialized: "200@c.us" }, isAdmin: false },
        ],
      }),
      reply: async (x) => replies.push(x),
    });
    return replies;
  };
  assert.match(
    (await send("1@g.us", "200@c.us", "!configgrupo prefixo ?"))[0],
    /administradores/,
  );
  assert.match(
    (await send("1@g.us", "100@c.us", "!configgrupo prefixo ?"))[0],
    /salva/,
  );
  assert.deepEqual(await send("1@g.us", "100@c.us", "!ping"), []);
  await send("1@g.us", "100@c.us", "?configgrupo sistema medidores off");
  assert.match((await send("1@g.us", "200@c.us", "?vilao"))[0], /desativado/);
  assert.match(
    (await send("2@g.us", "200@c.us", "!vilao"))[0],
    /Sorteio fictício/,
  );
  assert.match(
    (await send("1@g.us", "100@c.us", "?configgrupo comando jokenpo off"))[0],
    /salva/,
  );
  assert.match((await send("1@g.us", "200@c.us", "?rps"))[0], /desativado/);
  store.close();
});
test("investimento não duplica capital, nem permite resgate antecipado", () => {
  const store = new Store(":memory:");
  store.user("a");
  store.run("UPDATE users SET bank=1000 WHERE id=?", "a");
  invest(store, "a", "500", 0);
  assert.equal(store.user("a").bank, 500);
  assert.throws(() => invest(store, "a", "500", 0), /ativo/);
  assert.throws(() => redeem(store, "a", 10), /vendeu|venceu/);
  assert.equal(redeem(store, "a", 86400000).interest, 10);
  assert.equal(store.user("a").bank, 1010);
  assert.throws(() => redeem(store, "a", 86400000), /não tem/);
  store.close();
});
test("duelo exige consentimento, alterna os turnos, isola grupos e pontua uma vez", async () => {
  const store = new Store(":memory:");
  const c = {
    store,
    chatId: "g",
    actor: "a",
    target: async () => "b",
    chat: { participants: [{ id: { _serialized: "2@lid" } }] },
    message: { mentionedIds: ["2@lid"], reply: async () => {} },
  };
  await run("duelo", c);
  assert.match(await run("jogada", { ...c, args: ["1"] }), /não tem/);
  assert.match(await run("aceitarduelo", { ...c, actor: "x" }), /Não há/);
  await run("aceitarduelo", { ...c, actor: "b" });
  assert.match(
    await run("jogada", { ...c, chatId: "outro", args: ["1"] }),
    /não tem/,
  );
  assert.match(
    await run("jogada", { ...c, actor: "b", args: ["1"] }),
    /turno da outra/,
  );
  for (const [actor, pos] of [
    ["a", "1"],
    ["b", "4"],
    ["a", "2"],
    ["b", "5"],
    ["a", "3"],
  ])
    await run("jogada", { ...c, actor, args: [pos] });
  assert.equal(
    store.get(
      "SELECT points FROM game_scores WHERE chat_id=? AND user_id=?",
      "g",
      "a",
    ).points,
    2,
  );
  assert.match(await run("jogada", { ...c, args: ["3"] }), /não tem/);
  store.close();
});
test("campanha exige nível e vitória anterior; somente vitória desbloqueia", () => {
  const store = new Store(":memory:");
  assert.throws(() => rpg.join(store, "a", "__proto__"), /inválida/);
  rpg.join(store, "a", "espadachim");
  assert.throws(
    () => rpg.begin(store, "a", false, undefined, "docas"),
    /bloqueada/,
  );
  store.run("UPDATE rpg_players SET level=4 WHERE user_id=?", "a");
  assert.throws(
    () => rpg.begin(store, "a", false, undefined, "cisterna"),
    /bloqueada/,
  );
  rpg.begin(store, "a", false, undefined, "docas");
  assert.equal(store.setting("a", "campaign:docas"), "");
  let state;
  for (let i = 0; i < 10; i++) {
    state = rpg.turn(store, "a", "atacar", (min, max) => max - 1);
    if (state.result !== "continua") break;
  }
  assert.equal(state.result, "vitoria");
  assert.equal(store.setting("a", "campaign:docas"), "on");
  assert.match(
    rpg.begin(store, "a", false, undefined, "cisterna").name,
    /Cinzas/,
  );
  store.close();
});
test("fila de mídia aplica limite, libera vaga após falha e mantém a ordem", async () => {
  const { createWorkQueue } = require("../src/core/work-queue");
  const queue = createWorkQueue(1, 1);
  let release;
  const first = queue(
    () =>
      new Promise((resolve) => {
        release = resolve;
      }),
  );
  const second = queue(() => {
    throw Error("conversão falhou");
  });
  await assert.rejects(
    queue(() => 0),
    { code: "MEDIA_QUEUE_FULL" },
  );
  release(42);
  assert.equal(await first, 42);
  await assert.rejects(second, /conversão falhou/);
  assert.equal(await queue(() => 7), 7);
});
