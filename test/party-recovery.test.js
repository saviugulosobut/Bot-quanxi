"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"),
  os = require("node:os"),
  path = require("node:path");
const { Store } = require("../src/database/store");
const { buildRegistry } = require("../src/core/build-registry");
const { createRouter } = require("../src/core/router");
const party = require("../src/systems/party");

test("sala de impostor recupera código e resultado sem expor papéis ou votos", () => {
  const s = new Store(":memory:");
  try {
    const code = party.open(s, "g", "a", "impostor", 0);
    party.open(s, "h", "x", "impostor", 0);
    assert.deepEqual(party.status(s, "g", "impostor", 1), {
      phase: "joining",
      players: 1,
      code,
    });
    party.join(s, "g", "b", "impostor", 1);
    party.join(s, "g", "c", "impostor", 2);
    party.start(s, "g", "a", "impostor", 3, () => 0);
    assert.deepEqual(party.status(s, "g", "impostor", 4), {
      phase: "playing",
      players: 3,
      code,
      votes: 0,
    });
    assert.throws(() => party.role(s, "outsider", code, 4), /não participa/);
    party.vote(s, "g", "a", "b", 5);
    assert.equal(party.status(s, "g", "impostor", 6).votes, 1);
    party.vote(s, "g", "b", "a", 7);
    assert.equal(party.vote(s, "g", "c", "a", 8).caught, true);
    const result = party.status(s, "g", "impostor", 9);
    assert.deepEqual(result, {
      phase: "finished",
      caught: true,
      word: "biblioteca",
    });
    const stored = JSON.parse(
      s.get(
        "SELECT state FROM party_sessions WHERE group_id='g' AND kind='impostor'",
      ).state,
    );
    for (const key of ["impostor", "hint", "votes", "players"])
      assert.ok(!(key in stored), key);
    assert.throws(() => party.role(s, "a", code, 10), /não participa/);
    assert.throws(() => party.vote(s, "g", "a", "b", 10), /não há/);
    assert.equal(
      s.get("SELECT SUM(points) AS n FROM game_scores WHERE chat_id='g'").n,
      2,
    );
    party.open(s, "g", "a", "impostor", 11);
    assert.equal(party.status(s, "g", "impostor", 12).phase, "joining");
    assert.equal(party.status(s, "h", "impostor", 12).phase, "joining");
  } finally {
    s.close();
  }
});

test("bingo recupera números sorteados e vencedor sem expor cartelas alheias", () => {
  const s = new Store(":memory:");
  try {
    party.open(s, "g", "a", "bingo", 0);
    party.join(s, "g", "b", "bingo", 1);
    party.start(s, "g", "a", "bingo", 2, (n) => n - 1);
    for (let i = 0; i < 9; i++) party.draw(s, "g", "a", 3 + i, () => 0);
    const active = party.status(s, "g", "bingo", 13);
    assert.deepEqual(active, {
      phase: "playing",
      players: 2,
      drawn: [1, 2, 3, 4, 5, 6, 7, 8, 9],
    });
    party.bingo(s, "g", "a", 14);
    assert.deepEqual(party.status(s, "g", "bingo", 15), {
      phase: "finished",
      winner: "a",
    });
    assert.throws(() => party.bingo(s, "g", "a", 16), /não está/);
    assert.equal(
      s.get("SELECT points FROM game_scores WHERE chat_id='g' AND user_id='a'")
        .points,
      3,
    );
    assert.throws(() => party.close(s, "g", "b", "bingo", 16), /quem abriu/);
    assert.equal(party.close(s, "g", "a", "bingo", 16), true);
    assert.throws(() => party.status(s, "g", "bingo", 17), /não há/);
    party.open(s, "h", "a", "bingo", 0);
    assert.throws(() => party.status(s, "h", "bingo", 1200000), /não há/);
  } finally {
    s.close();
  }
});

test("roteador recupera sala após resposta perdida sem revelar segredo", async () => {
  const store = new Store(":memory:"),
    owner = "1@c.us";
  store.setSetting("global", "antispam", "off");
  const participants = [owner, "2@c.us", "3@c.us"].map((id) => ({
    id: { _serialized: id },
  }));
  const route = createRouter({
    store,
    registry: buildRegistry(),
    client: {},
    ownerId: "8@c.us",
    botId: "9@c.us",
    logger: { info() {}, error() {} },
  });
  const send = async (body, failFirst = false) => {
    let response,
      calls = 0;
    await route({
      from: "g@g.us",
      author: owner,
      body,
      getChat: async () => ({ isGroup: true, participants }),
      reply: async (text) => {
        if (failFirst && calls++ === 0) throw Error("network");
        response = text;
      },
    });
    return response;
  };
  try {
    assert.match(await send("!impostor", true), /Não foi possível confirmar/);
    const state = await send("!salajogo impostor");
    assert.match(state, /código.*[a-f0-9]{12}/i);
    assert.doesNotMatch(state, /biblioteca|livraria/);
    assert.match(await send("!salajogo desconhecido"), /bingo ou impostor/);
  } finally {
    store.close();
  }
});

test("resultado do bingo pode ser consultado após confirmação perdida sem duplicar pontos", async () => {
  const store = new Store(":memory:"),
    owner = "1@c.us",
    group = "g@g.us";
  store.setSetting("global", "antispam", "off");
  party.open(store, group, owner, "bingo");
  party.join(store, group, "2@c.us", "bingo");
  party.start(store, group, owner, "bingo", Date.now(), (n) => n - 1);
  for (let i = 0; i < 9; i++)
    party.draw(store, group, owner, Date.now(), () => 0);
  const participants = [owner, "2@c.us"].map((id) => ({
    id: { _serialized: id },
  }));
  const route = createRouter({
    store,
    registry: buildRegistry(),
    client: {},
    ownerId: owner,
    botId: "9@c.us",
    logger: { info() {}, error() {} },
  });
  const send = async (body, failFirst = false) => {
    let response,
      calls = 0;
    await route({
      from: group,
      author: owner,
      body,
      getChat: async () => ({ isGroup: true, participants }),
      reply: async (text) => {
        if (failFirst && calls++ === 0) throw Error("network");
        response = text;
      },
    });
    return response;
  };
  try {
    assert.match(await send("!bingar", true), /Não foi possível confirmar/);
    const recovered = await send("!salajogo bingo");
    assert.match(recovered, /Bingo encerrado.*Participante recebeu 3 pontos/);
    assert.doesNotMatch(recovered, /@1\b/);
    assert.match(await send("!bingar"), /não está no bingo/);
    assert.equal(
      store.get(
        "SELECT points FROM game_scores WHERE chat_id=? AND user_id=?",
        group,
        owner,
      ).points,
      3,
    );
  } finally {
    store.close();
  }
});

test("resultado do impostor sobrevive ao reinício após resposta final perdida", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "quanxi-party-")),
    file = path.join(dir, "db.sqlite"),
    group = "g@g.us";
  let store = new Store(file);
  try {
    store.setSetting("global", "antispam", "off");
    const ids = ["1@c.us", "2@c.us", "3@c.us"];
    const code = party.open(store, group, ids[0], "impostor");
    party.join(store, group, ids[1], "impostor");
    party.join(store, group, ids[2], "impostor");
    party.start(store, group, ids[0], "impostor", Date.now(), () => 0);
    party.vote(store, group, ids[0], ids[1]);
    party.vote(store, group, ids[1], ids[0]);
    const route = createRouter({
      store,
      registry: buildRegistry(),
      client: {},
      ownerId: "8@c.us",
      botId: "9@c.us",
      logger: { info() {}, error() {} },
    });
    let response,
      calls = 0;
    await route({
      from: group,
      author: ids[2],
      body: "!votar @1",
      mentionedIds: [ids[0]],
      getChat: async () => ({
        isGroup: true,
        participants: ids.map((id) => ({ id: { _serialized: id } })),
      }),
      reply: async (text) => {
        if (calls++ === 0) throw Error("network");
        response = text;
      },
    });
    assert.match(response, /Não foi possível confirmar/);
    store.close();
    store = new Store(file);
    assert.deepEqual(party.status(store, group, "impostor"), {
      phase: "finished",
      caught: true,
      word: "biblioteca",
    });
    assert.throws(() => party.role(store, ids[0], code), /não participa/);
    assert.equal(
      store.get(
        "SELECT SUM(points) AS n FROM game_scores WHERE chat_id=?",
        group,
      ).n,
      2,
    );
  } finally {
    store.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
