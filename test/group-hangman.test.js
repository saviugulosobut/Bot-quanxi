"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"),
  os = require("node:os"),
  path = require("node:path");
const { Store } = require("../src/database/store");
const { buildRegistry } = require("../src/core/build-registry");
const { createRouter } = require("../src/core/router");
const game = require("../src/systems/group-hangman");

test("forca protege palavra, alterna turnos e registra vitória uma vez após reinício", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "quanxi-hangman-")),
    file = path.join(dir, "game.sqlite");
  let s;
  try {
    s = new Store(file);
    game.open(s, "g", "a", 0);
    game.open(s, "h", "x", 0);
    game.join(s, "g", "b", 1);
    assert.throws(() => game.join(s, "g", "a", 1), /inscrito/);
    assert.throws(() => game.start(s, "g", "b", 2), /quem abriu/);
    let state = game.start(s, "g", "a", 3, () => 0);
    assert.equal(state.word, "_ _ _ _ _ _");
    assert.equal(state.player, "a");
    assert.throws(() => game.guess(s, "g", "a", "ab", 4), /uma única letra/);
    assert.throws(() => game.guess(s, "g", "b", "l", 4), /turno/);
    state = game.guess(s, "g", "a", "l", 4);
    assert.equal(state.word, "l _ _ _ _ _");
    assert.equal(state.player, "b");
    state = game.guess(s, "g", "b", "á", 5);
    assert.equal(state.word, "l â _ _ _ a");
    assert.throws(() => game.guess(s, "g", "a", "a", 6), /já foi usada/);
    assert.equal(game.status(s, "g", 6).player, "a");
    s.close();
    s = new Store(file);
    assert.deepEqual(game.status(s, "g", 6), state);
    assert.equal(game.status(s, "h", 6).count, 1);
    game.guess(s, "g", "a", "m", 7);
    game.guess(s, "g", "b", "i", 8);
    const before = game.status(s, "g", 9);
    s.db.exec(
      "CREATE TRIGGER fail_hangman BEFORE INSERT ON game_scores WHEN NEW.user_id='b' BEGIN SELECT RAISE(ABORT,'synthetic'); END",
    );
    assert.throws(() => game.guess(s, "g", "a", "n", 10), /synthetic/);
    assert.equal(s.get("SELECT COUNT(*) AS n FROM game_scores").n, 0);
    assert.deepEqual(game.status(s, "g", 10), before);
    s.db.exec("DROP TRIGGER fail_hangman");
    state = game.guess(s, "g", "a", "n", 11);
    assert.equal(state.done, true);
    assert.equal(state.won, true);
    assert.equal(state.word, "l â m i n a");
    assert.deepEqual(state.winners, ["a", "b"]);
    assert.equal(
      s.get("SELECT SUM(points) AS n FROM game_scores WHERE chat_id='g'").n,
      2,
    );
    assert.throws(() => game.guess(s, "g", "a", "n", 12), /não há/);
    s.close();
    s = new Store(file);
    assert.deepEqual(game.status(s, "g", 13), state);
    game.open(s, "g", "a", 14);
    assert.equal(
      s.get("SELECT SUM(points) AS n FROM game_scores WHERE chat_id='g'").n,
      2,
    );
  } finally {
    if (s) s.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("forca perde após seis erros, limita sala e permite passar turno inativo", () => {
  const s = new Store(":memory:");
  try {
    game.open(s, "g", "a", 0);
    for (let i = 0; i < 7; i++) game.join(s, "g", String(i), 1);
    assert.throws(() => game.join(s, "g", "extra", 1), /cheia/);
    game.start(s, "g", "a", 2, () => 0);
    assert.throws(
      () => game.skip(s, "g", "0", game.TURN_WAIT + 2),
      /quem abriu/,
    );
    assert.throws(
      () => game.skip(s, "g", "a", game.TURN_WAIT + 1),
      /dois minutos/,
    );
    assert.equal(game.skip(s, "g", "a", game.TURN_WAIT + 2).player, "0");
    game.close(s, "g", "a", game.TURN_WAIT + 3);
    game.open(s, "g", "a", 0);
    game.join(s, "g", "b", 1);
    game.start(s, "g", "a", 2, () => 0);
    let state;
    for (const [i, letter] of ["b", "c", "d", "e", "f", "g"].entries())
      state = game.guess(s, "g", i % 2 ? "b" : "a", letter, 3 + i);
    assert.equal(state.done, true);
    assert.equal(state.won, false);
    assert.equal(state.word, "l â m i n a");
    assert.deepEqual(state.winners, []);
    assert.equal(s.get("SELECT COUNT(*) AS n FROM game_scores").n, 0);
    assert.equal(game.close(s, "g", "a", 10), true);
    game.open(s, "g", "a", 0);
    assert.throws(() => game.status(s, "g", game.TIMEOUT), /não há/);
  } finally {
    s.close();
  }
});

test("roteador recupera estado após envio incerto sem expor palavra ou dono", async () => {
  const s = new Store(":memory:"),
    owner = "111@c.us",
    other = "222@c.us";
  s.setSetting("global", "antispam", "off");
  const participants = [owner, other].map((id) => ({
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
    let response,
      calls = 0;
    await route({
      from: "g@g.us",
      author: actor,
      body,
      getChat: async () => ({ isGroup: true, participants }),
      reply: async (...args) => {
        if (failFirst && calls++ === 0) throw Error("network");
        response = args;
      },
    });
    return response;
  };
  try {
    assert.match((await send(owner, "!forcagrupo"))[0], /entrarforca/);
    assert.match((await send(other, "!entrarforca"))[0], /2\/8/);
    assert.match(
      (await send(owner, "!iniciarforca", true))[0],
      /Não foi possível confirmar/,
    );
    const response = await send(other, "!forcaatual");
    assert.match(response[0], /Pessoa da vez/);
    assert.doesNotMatch(response[0], /111/);
    assert.deepEqual(response[2].mentions, []);
    assert.match((await send(other, "!letraforca a"))[0], /aguarde seu turno/);
    assert.match(
      await registry.get("menujogos").run({ prefix: "!" }),
      /!forcagrupo/,
    );
  } finally {
    s.close();
  }
});

test("resultado recuperável premia somente quem acertou, mesmo se a resposta final falhar", async () => {
  const s = new Store(":memory:");
  const owner = "111@c.us",
    other = "222@c.us",
    group = "g@g.us";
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
  const send = async (actor, body, failFirst = false) => {
    let response,
      calls = 0;
    await route({
      from: group,
      author: actor,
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
    game.open(s, group, owner);
    game.join(s, group, other);
    game.start(s, group, owner, Date.now(), () => 0);
    for (const [wrong, correct] of [
      ["b", "l"],
      ["c", "a"],
      ["d", "m"],
      ["e", "i"],
    ]) {
      game.guess(s, group, owner, wrong);
      game.guess(s, group, other, correct);
    }
    game.guess(s, group, owner, "f");
    assert.match(
      await send(other, "!letraforca n", true),
      /Não foi possível confirmar/,
    );
    const result = await send(other, "!forcaatual");
    assert.match(result, /Palavra descoberta/);
    assert.match(result, /@222/);
    assert.doesNotMatch(result, /111/);
    assert.equal(
      s.get(
        "SELECT points FROM game_scores WHERE chat_id=? AND user_id=?",
        group,
        other,
      ).points,
      1,
    );
    assert.equal(
      s.get(
        "SELECT 1 FROM game_scores WHERE chat_id=? AND user_id=?",
        group,
        owner,
      ),
      undefined,
    );
    assert.match(
      await send(other, "!letraforca n"),
      /não há forca em andamento/,
    );
  } finally {
    s.close();
  }
});
