"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Store } = require("../src/database/store");
const { buildRegistry } = require("../src/core/build-registry");
const { publicGroupMembers } = require("../src/core/privacy");

test("listas do grupo identificam membros confirmados e ocultam quem saiu ou não pôde ser resolvido", async () => {
  const store = new Store(":memory:"),
    reg = buildRegistry(),
    replies = [];
  const owner = "111@c.us",
    member = "333@c.us",
    former = "444@c.us";
  const c = {
    store,
    chatId: "g@g.us",
    actor: member,
    ownerId: owner,
    prefix: "!",
    args: [],
    text: "",
    client: {
      getContactLidAndPhone: async (ids) =>
        ids.map((id) => (id === "999@lid" ? { lid: id, pn: owner } : {})),
    },
    chat: {
      isGroup: true,
      participants: ["999@lid", member, "888@lid"].map((id) => ({
        id: { _serialized: id },
      })),
    },
    message: {
      reply: async (...args) => {
        replies.push(args);
      },
    },
  };
  const people = await publicGroupMembers(c, [
    owner,
    member,
    former,
    "888@lid",
  ]);
  assert.deepEqual(
    people.map((x) => x.mention),
    [null, member, null, null],
  );
  for (const id of [owner, member, former]) {
    store.run("INSERT INTO game_scores VALUES(?,?,?)", c.chatId, id, 3);
    store.run(
      "INSERT INTO command_history VALUES(?,?,?,?)",
      id,
      c.chatId,
      "ping",
      Date.now(),
    );
  }
  for (const name of ["rank", "rankgrupo"]) {
    await reg.get(name).run(c);
    const [text, , options] = replies.at(-1);
    assert.match(text, /@333/);
    assert.doesNotMatch(text, /111|999|444|888/);
    assert.ok(text.includes("Participante indisponível"));
    assert.deepEqual(options.mentions, [member]);
  }
  store.propose(c.chatId, former, member);
  store.respond(c.chatId, member, true);
  await reg.get("casal").run(c);
  assert.match(replies.at(-1)[0], /@333/);
  assert.doesNotMatch(replies.at(-1)[0], /444/);
  assert.deepEqual(replies.at(-1)[2].mentions, [member]);
  store.close();
});

test("sem lista de participantes a apresentação do grupo oculta identidades", async () => {
  const store = new Store(":memory:");
  const out = await publicGroupMembers(
    {
      store,
      ownerId: "1@c.us",
      chatId: "g@g.us",
      client: {},
      chat: { isGroup: true },
    },
    ["2@c.us"],
  );
  assert.deepEqual(out, [
    { label: "Participante indisponível", mention: null },
  ]);
  store.close();
});

test("não consulta LIDs irrelevantes quando todos os nomes estão confirmados por telefone", async () => {
  const store = new Store(":memory:");
  let calls = 0;
  const members = [
    "333@c.us",
    ...Array.from({ length: 250 }, (_, i) => `${1000 + i}@lid`),
  ];
  const c = {
    store,
    ownerId: "1@c.us",
    chatId: "g@g.us",
    client: {
      getContactLidAndPhone: async () => {
        calls++;
        throw Error("não deveria consultar");
      },
    },
    chat: {
      isGroup: true,
      participants: members.map((id) => ({ id: { _serialized: id } })),
    },
  };
  const identities = await publicGroupMembers(c, ["333@c.us"]);
  assert.equal(identities[0].mention, "333@c.us");
  assert.equal(calls, 0);
  store.close();
});
