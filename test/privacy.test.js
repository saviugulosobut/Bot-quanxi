"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Store } = require("../src/database/store");
const { buildRegistry } = require("../src/core/build-registry");
test("rankings e lista de administradores não expõem identificadores dos proprietários", async () => {
  const store = new Store(":memory:"),
    reg = buildRegistry(),
    owner = "111@c.us",
    extra = "222@c.us";
  store.setSetting("owners", extra, "on");
  const chatId = "1@g.us";
  for (const id of [owner, extra, "333@c.us"]) {
    store.run("INSERT INTO game_scores VALUES(?,?,?)", chatId, id, 1);
    store.run(
      "INSERT INTO command_history VALUES(?,?,?,?)",
      id,
      chatId,
      "ping",
      Date.now(),
    );
  }
  const replies = [];
  const c = {
    store,
    ownerId: owner,
    actor: "333@c.us",
    client: { getContactLidAndPhone: async ([lid]) => [{ lid, pn: owner }] },
    chatId,
    chat: {
      isGroup: true,
      participants: [
        { id: { _serialized: "999@lid" }, isAdmin: true },
        { id: { _serialized: extra }, isAdmin: true },
        { id: { _serialized: "333@c.us" }, isAdmin: true },
      ],
    },
    message: { reply: async (...a) => replies.push(a) },
  };
  for (const name of ["rank", "rankgrupo", "listadmin"])
    await reg.get(name).run(c);
  for (const [text, _unused, options] of replies) {
    assert.ok(
      !text.includes("111") && !text.includes("222") && !text.includes("999"),
    );
    assert.ok(
      !options.mentions.includes(owner) &&
        !options.mentions.includes(extra) &&
        !options.mentions.includes("999@lid"),
    );
  }
  store.close();
});
test("lista de administradores resolve identidades em lotes e oculta quem não pôde ser verificado", async () => {
  const store = new Store(":memory:"), reg = buildRegistry(), owner = "111@c.us";
  const participants = Array.from({ length: 121 }, (_, i) => ({ id: { _serialized: `${1000 + i}@lid` }, isAdmin: true }));
  const batches = [], replies = [];
  try {
    await reg.get("listadmin").run({
      store, ownerId: owner, actor: "333@c.us", chat: { isGroup: true, participants },
      client: { getContactLidAndPhone: async (ids) => {
        batches.push(ids.length);
        return ids.map((lid) => ({ lid, pn: lid === "1000@lid" ? owner : lid === "1001@lid" ? "inválido" : lid.replace("@lid", "@c.us") }));
      } },
      message: { reply: async (...args) => replies.push(args) },
    });
    assert.deepEqual(batches, [50, 50, 21]);
    assert.doesNotMatch(replies[0][0], /1000|1001/);
    assert.match(replies[0][0], /@1002/);
    assert.ok(!replies[0][2].mentions.includes("1000@lid"));
    assert.ok(!replies[0][2].mentions.includes("1001@lid"));
  } finally { store.close(); }
});

test("totag aceita apenas membros e não replica identificadores protegidos", async () => {
  const store = new Store(":memory:"), reg = buildRegistry(), owner = "111@c.us";
  const members = ["9000@lid", "333@c.us"], sent = [];
  const context = {
    store, ownerId: owner, chatId: "g@g.us", text: "Olá @111 e @9000 e @333",
    chat: { participants: members.map((id) => ({ id: { _serialized: id } })) },
    message: { mentionedIds: ["9000@lid", "333@c.us"] },
    client: {
      getContactLidAndPhone: async (ids) => ids.map((lid) => ({ lid, pn: owner })),
      sendMessage: async (...args) => sent.push(args),
    },
  };
  try {
    await reg.get("totag").run(context);
    assert.doesNotMatch(sent[0][1], /@111|@9000/);
    assert.match(sent[0][1], /@333/);
    assert.deepEqual(sent[0][2].mentions, members);
    context.message.mentionedIds = ["444@c.us"];
    assert.match(await reg.get("totag").run(context), /participantes deste grupo/);
    assert.equal(sent.length, 1);
  } finally { store.close(); }
});
test("casal, cofre e lista VIP preservam o número do dono", async () => {
  const store = new Store(":memory:"),
    reg = buildRegistry(),
    owner = "111@c.us",
    actor = "333@c.us";
  store.propose("g@g.us", owner, actor);
  store.respond("g@g.us", actor, true);
  store.user(owner);
  store.run("UPDATE users SET vip=1 WHERE id=?", owner);
  const replies = [];
  const ctx = {
    store,
    ownerId: owner,
    actor,
    client: {},
    chatId: "g@g.us",
    message: { reply: async (...args) => replies.push(args) },
  };
  await reg.get("casal").run(ctx);
  assert.ok(!replies[0][0].includes("111"));
  assert.ok(!replies[0][2].mentions.includes(owner));
  assert.ok(!(await reg.get("listvip").run(ctx)).includes("111"));
  store.close();
});

test("medidores e rankings de brincadeira ocultam identificadores de donos e verificam participantes", async () => {
  const store = new Store(":memory:"),
    reg = buildRegistry();
  const owner = "111@c.us",
    extra = "222@c.us",
    normal = "333@c.us",
    lid = "999@lid";
  store.setSetting("owners", extra, "on");
  const replies = [];
  const context = {
    store,
    ownerId: owner,
    actor: normal,
    client: { getContactLidAndPhone: async ([lid]) => [{ lid, pn: owner }] },
    chat: {
      isGroup: true,
      participants: [lid, extra, normal].map((id) => ({
        id: { _serialized: id },
      })),
    },
    args: ["vilao"],
    prefix: "!",
    message: {
      mentionedIds: [lid],
      reply: async (...args) => replies.push(args),
    },
  };
  await reg.get("vilao").run(context);
  assert.match(replies[0][0], /Participante/);
  assert.ok(!replies[0][0].includes("999"));
  assert.deepEqual(replies[0][2].mentions, []);
  context.message.mentionedIds = [lid, extra, normal];
  for (const name of ["rankmedidor", "rankgado", "rankfofoqueiro"])
    await reg.get(name).run(context);
  for (const [text, , options] of replies.slice(1)) {
    assert.ok(!text.includes("999") && !text.includes("222"));
    assert.deepEqual(options.mentions, [normal]);
  }
  context.message.mentionedIds = [normal, "444@c.us"];
  assert.match(
    await reg.get("rankgado").run(context),
    /participantes deste grupo/,
  );
  store.close();
});

test("torneio e sorteio preservam o número do proprietário nas respostas", async () => {
  const store = new Store(":memory:"),
    reg = buildRegistry();
  const owner = "111@c.us",
    normal = "333@c.us",
    group = "g@g.us";
  const replies = [];
  const c = {
    store,
    ownerId: owner,
    actor: owner,
    chatId: group,
    prefix: "!",
    args: ["1"],
    client: {
      sendMessage: async (...args) =>
        replies.push([args[1], undefined, args[2]]),
    },
    chat: {
      isGroup: true,
      participants: [owner, normal].map((id) => ({ id: { _serialized: id } })),
    },
    message: {
      mentionedIds: [owner, normal],
      reply: async (...args) => replies.push(args),
    },
  };
  const state = {
    host: owner,
    phase: "playing",
    players: [owner, normal],
    queue: [],
    winners: [],
    round: 1,
    match: { players: [owner, normal], board: Array(9).fill(null), next: 0 },
  };
  store.run(
    "INSERT INTO party_sessions VALUES(?,?,?,?,?)",
    group,
    "torneio",
    "abcdefabcdef",
    JSON.stringify(state),
    Date.now() + 10000,
  );
  await reg.get("jogartorneio").run(c);
  assert.match(replies[0][0], /Jogador X/);
  assert.ok(!replies[0][0].includes("111"));
  assert.deepEqual(replies[0][2].mentions, [normal]);
  state.match.board = ["X", "X", null, "O", "O", null, null, null, null];
  store.run(
    "UPDATE party_sessions SET state=? WHERE group_id=? AND kind=?",
    JSON.stringify(state),
    group,
    "torneio",
  );
  c.args = ["3"];
  await reg.get("jogartorneio").run(c);
  assert.match(replies[1][0], /Campeão conquistou/);
  assert.ok(!replies[1][0].includes("111"));
  assert.deepEqual(replies[1][2].mentions, []);
  for (let i = 0; i < 10; i++) await reg.get("sorteio").run(c);
  for (const [text, , options] of replies.slice(2)) {
    assert.ok(!text.includes("111"));
    assert.ok(!options.mentions.includes(owner));
  }
  c.message.mentionedIds = [normal, "444@c.us"];
  assert.match(await reg.get("sorteio").run(c), /participantes deste grupo/);
  store.close();
});

test("tagall mantém menções explícitas sem mostrar telefones de proprietários e limita consultas de LID", async () => {
  const store = new Store(":memory:"),
    reg = buildRegistry(),
    owner = "111@c.us",
    extra = "222@c.us";
  store.setSetting("owners", extra, "on");
  const lids = Array.from({ length: 101 }, (_, i) => `${9000 + i}@lid`);
  const ids = [owner, extra, "333@c.us", ...lids];
  const calls = [],
    messages = [];
  const c = {
    store,
    ownerId: owner,
    chatId: "g@g.us",
    text: "Atenção",
    chat: { participants: ids.map((id) => ({ id: { _serialized: id } })) },
    client: {
      getContactLidAndPhone: async (batch) => {
        calls.push(batch);
        return batch.map((lid, i) => ({
          lid,
          pn:
            lid === lids[0]
              ? owner
              : `${50000 + Number(lid.split("@")[0]) + i}@c.us`,
        }));
      },
      sendMessage: async (...args) => messages.push(args),
    },
  };
  await reg.get("tagall").run(c);
  const [, text, options] = messages[0];
  assert.ok(
    !text.includes("111") && !text.includes("222") && !text.includes("9000"),
  );
  assert.match(text, /@333/);
  assert.deepEqual(options.mentions, ids);
  assert.deepEqual(
    calls.map((x) => x.length),
    [50, 50, 1],
  );
  calls.length = 0;
  await reg.get("hidetag").run(c);
  assert.equal(calls.length, 0);
  assert.deepEqual(messages[1][2].mentions, ids);
  store.close();
});
