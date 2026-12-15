"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"),
  os = require("node:os"),
  path = require("node:path");
const { Store } = require("../src/database/store");
const { buildRegistry } = require("../src/core/build-registry");
const { createRouter } = require("../src/core/router");
const memory = require("../src/systems/group-memory");

test("memória isola grupos, protege cartas, persiste e pontua uma única vez", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "quanxi-memory-"));
  const file = path.join(dir, "game.sqlite");
  let s;
  try {
    s = new Store(file);
    memory.open(s, "g", "a", 0);
    memory.open(s, "h", "x", 0);
    memory.join(s, "g", "b", 1);
    assert.throws(() => memory.join(s, "g", "a", 1), /inscrito/);
    assert.throws(() => memory.start(s, "g", "b", 2), /quem abriu/);
    let state = memory.start(s, "g", "a", 3, (n) => n - 1);
    assert.deepEqual(
      state.board,
      Array.from({ length: 12 }, (_, i) => String(i + 1)),
    );
    assert.equal(state.player, "a");
    assert.throws(() => memory.move(s, "g", "b", "1", "2", 4), /turno/);
    assert.throws(() => memory.move(s, "g", "a", "1", "1", 4), /diferentes/);
    state = memory.move(s, "g", "a", "1", "2", 4);
    assert.equal(state.lastMove.match, false);
    assert.equal(state.player, "b");
    assert.deepEqual(
      state.board,
      Array.from({ length: 12 }, (_, i) => String(i + 1)),
    );
    state = memory.move(s, "g", "b", "1", "7", 5);
    assert.equal(state.lastMove.match, true);
    assert.equal(state.player, "b");
    assert.throws(() => memory.move(s, "g", "b", "1", "3", 6), /fechadas/);
    state = memory.move(s, "g", "b", "2", "3", 6);
    assert.equal(state.player, "a");
    s.close();
    s = new Store(file);
    assert.deepEqual(memory.status(s, "g", 7), state);
    assert.equal(memory.status(s, "h", 7).count, 1);
    for (const n of [2, 3, 4, 5])
      memory.move(s, "g", "a", String(n), String(n + 6), n + 6);
    const before = memory.status(s, "g", 12);
    s.db.exec(
      "CREATE TRIGGER fail_score BEFORE INSERT ON game_scores WHEN NEW.user_id='b' BEGIN SELECT RAISE(ABORT,'synthetic'); END",
    );
    assert.throws(() => memory.move(s, "g", "a", "6", "12", 13), /synthetic/);
    assert.equal(s.get("SELECT COUNT(*) AS n FROM game_scores").n, 0);
    assert.deepEqual(memory.status(s, "g", 13), before);
    s.db.exec("DROP TRIGGER fail_score");
    state = memory.move(s, "g", "a", "6", "12", 14);
    assert.equal(state.done, true);
    assert.deepEqual(state.rankings, [
      { id: "a", points: 5 },
      { id: "b", points: 1 },
    ]);
    assert.throws(() => memory.move(s, "g", "a", "6", "12", 15), /não há/);
    assert.equal(
      s.get("SELECT SUM(points) AS n FROM game_scores WHERE chat_id='g'").n,
      6,
    );
    s.close();
    s = new Store(file);
    assert.deepEqual(memory.status(s, "g", 16), state);
    memory.open(s, "g", "a", 17);
    assert.equal(memory.status(s, "g", 18).joining, true);
    assert.equal(
      s.get("SELECT SUM(points) AS n FROM game_scores WHERE chat_id='g'").n,
      6,
    );
  } finally {
    if (s) s.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("sala tem limite, prazo, passagem de turno e cancelamento sem pontos", () => {
  const s = new Store(":memory:");
  try {
    memory.open(s, "g", "a", 0);
    for (let i = 0; i < 7; i++) memory.join(s, "g", String(i), 1);
    assert.throws(() => memory.join(s, "g", "extra", 1), /cheia/);
    memory.start(s, "g", "a", 2, (n) => n - 1);
    assert.throws(
      () => memory.skip(s, "g", "0", memory.TURN_WAIT + 2),
      /quem abriu/,
    );
    assert.throws(
      () => memory.skip(s, "g", "a", memory.TURN_WAIT + 1),
      /dois minutos/,
    );
    assert.equal(memory.skip(s, "g", "a", memory.TURN_WAIT + 2).player, "0");
    assert.throws(
      () => memory.close(s, "g", "0", memory.TURN_WAIT + 3),
      /quem abriu/,
    );
    assert.equal(memory.close(s, "g", "a", memory.TURN_WAIT + 3), false);
    assert.equal(s.get("SELECT COUNT(*) AS n FROM game_scores").n, 0);
    memory.open(s, "g", "a", 0);
    assert.throws(() => memory.status(s, "g", memory.TIMEOUT), /não há/);
  } finally {
    s.close();
  }
});

test("roteador recupera mesa após resposta incerta e protege identidade do proprietário", async () => {
  const s = new Store(":memory:"),
    responses = [];
  s.setSetting("global", "antispam", "off");
  const owner = "111@c.us",
    player = "222@c.us";
  const participants = [owner, player].map((id) => ({
    id: { _serialized: id },
  }));
  const registry = buildRegistry();
  const route = createRouter({
    store: s,
    registry,
    client: {},
    ownerId: owner,
    botId: "999@c.us",
    logger: { info() {}, error() {} },
  });
  const send = async (actor, body, failFirst = false) => {
    responses.length = 0;
    let calls = 0;
    await route({
      from: "g@g.us",
      author: actor,
      body,
      getChat: async () => ({ isGroup: true, participants }),
      reply: async (...args) => {
        if (failFirst && calls++ === 0) throw Error("network");
        responses.push(args);
      },
    });
    return responses.at(-1);
  };
  try {
    assert.match((await send(owner, "!memoriagrupo"))[0], /entrarmemoria/);
    assert.match((await send(player, "!entrarmemoria"))[0], /2\/8/);
    assert.match(
      (await send(owner, "!iniciarmemoria", true))[0],
      /Não foi possível confirmar/,
    );
    const recovered = await send(player, "!memoriaatual");
    assert.match(recovered[0], /1 │ 2 │ 3 │ 4/);
    assert.match(recovered[0], /Pessoa da vez/);
    assert.doesNotMatch(recovered[0], /111/);
    assert.deepEqual(recovered[2].mentions, []);
    assert.match(
      (await send(player, "!virarcartas 1 2"))[0],
      /aguarde seu turno/,
    );
    assert.match(
      await registry.get("menujogos").run({ prefix: "!" }),
      /!memoriagrupo/,
    );
  } finally {
    s.close();
  }
});

test("resultado recupera pontos após falha na resposta final sem pontuar novamente", async () => {
  const s = new Store(":memory:"),
    owner = "111@c.us",
    other = "222@c.us";
  s.setSetting("global", "antispam", "off");
  const participants = [owner, other].map((id) => ({
    id: { _serialized: id },
  }));
  const route = createRouter({
    store: s,
    registry: buildRegistry(),
    client: {},
    ownerId: owner,
    botId: "999@c.us",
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
    memory.open(s, "g@g.us", owner);
    memory.join(s, "g@g.us", other);
    memory.start(s, "g@g.us", owner, Date.now(), (n) => n - 1);
    for (let n = 1; n <= 5; n++)
      memory.move(s, "g@g.us", owner, String(n), String(n + 6));
    assert.match(
      await send("!virarcartas 6 12", true),
      /Não foi possível confirmar/,
    );
    const result = await send("!memoriaatual");
    assert.match(result, /MEMÓRIA ENCERRADA/);
    assert.match(result, /6 par\(es\)/);
    assert.doesNotMatch(result, /111/);
    assert.match(
      await send("!virarcartas 6 12"),
      /não há memória em andamento/,
    );
    assert.equal(
      s.get(
        "SELECT points FROM game_scores WHERE chat_id=? AND user_id=?",
        "g@g.us",
        owner,
      ).points,
      6,
    );
  } finally {
    s.close();
  }
});
