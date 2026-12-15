"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"),
  os = require("node:os"),
  path = require("node:path");
const { Store } = require("../src/database/store");
const tribunal = require("../src/systems/tribunal");
const { createRouter } = require("../src/core/router");
const { buildRegistry } = require("../src/core/build-registry");

test("tribunal persiste falas por turno sem armazenar texto e conclui votação pública uma vez", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "quanxi-tribunal-")),
    file = path.join(dir, "db.sqlite");
  try {
    let s = new Store(file);
    tribunal.open(s, "g", "a", 0);
    tribunal.open(s, "h", "x", 0);
    tribunal.join(s, "g", "b", 1);
    assert.throws(() => tribunal.start(s, "g", "a", 2), /três/);
    tribunal.join(s, "g", "c", 2);
    assert.throws(() => tribunal.join(s, "g", "c", 2), /inscrito/);
    assert.throws(() => tribunal.start(s, "g", "b", 3), /quem abriu/);
    let state = tribunal.start(s, "g", "a", 3, () => 0);
    assert.equal(state.player, "a");
    assert.ok(!Object.hasOwn(state, "endings"));
    assert.throws(() => tribunal.speak(s, "g", "b", "fala", 4), /turno/);
    assert.throws(() => tribunal.speak(s, "g", "a", "x".repeat(201), 4), /200/);
    state = tribunal.speak(
      s,
      "g",
      "a",
      "frase sintética que não deve persistir",
      4,
    );
    assert.equal(state.player, "b");
    assert.doesNotMatch(
      s.get(
        "SELECT state FROM party_sessions WHERE group_id='g' AND kind='tribunal'",
      ).state,
      /frase sintética/,
    );
    s.close();
    s = new Store(file);
    assert.deepEqual(tribunal.status(s, "g", 5), state);
    tribunal.speak(s, "g", "b", "segunda fala", 5);
    state = tribunal.speak(s, "g", "c", "terceira fala", 6);
    assert.equal(state.phase, "voting");
    assert.throws(
      () => tribunal.vote(s, "g", "outsider", 1, 7),
      /participantes/,
    );
    assert.throws(() => tribunal.finish(s, "g", "a", 7), /dois votos/);
    tribunal.vote(s, "g", "a", 1, 7);
    assert.throws(() => tribunal.vote(s, "g", "a", 2, 8), /já votou/);
    tribunal.vote(s, "g", "b", 2, 8);
    assert.throws(() => tribunal.finish(s, "g", "b", 9), /quem abriu/);
    const result = tribunal.finish(s, "g", "a", 9);
    assert.deepEqual(result.counts, [1, 1]);
    assert.equal(result.winner, 0);
    assert.equal(result.voters, 2);
    assert.equal(s.get("SELECT COUNT(*) AS n FROM game_scores").n, 0);
    assert.throws(() => tribunal.vote(s, "g", "c", 2, 10), /não está aberta/);
    assert.equal(tribunal.status(s, "h", 10).players, 1);
    s.close();
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("turno parado pode ser passado depois de dois minutos e todos os votos encerram a partida", () => {
  const s = new Store(":memory:");
  tribunal.open(s, "g", "a", 0);
  tribunal.join(s, "g", "b", 0);
  tribunal.join(s, "g", "c", 0);
  tribunal.start(s, "g", "a", 0, () => 1);
  tribunal.speak(s, "g", "a", "fala", 1);
  assert.throws(
    () => tribunal.skip(s, "g", "a", tribunal.TURN_WAIT),
    /dois minutos/,
  );
  assert.throws(
    () => tribunal.skip(s, "g", "b", tribunal.TURN_WAIT + 1),
    /quem abriu/,
  );
  assert.equal(tribunal.skip(s, "g", "a", tribunal.TURN_WAIT + 1).player, "c");
  assert.equal(
    tribunal.speak(s, "g", "c", "outra fala", tribunal.TURN_WAIT + 2).phase,
    "voting",
  );
  tribunal.vote(s, "g", "a", "2", tribunal.TURN_WAIT + 3);
  tribunal.vote(s, "g", "b", "2", tribunal.TURN_WAIT + 4);
  const result = tribunal.vote(s, "g", "c", "1", tribunal.TURN_WAIT + 5);
  assert.deepEqual(result.counts, [1, 2]);
  assert.equal(result.winner, 2);
  assert.equal(result.done, true);
  s.close();
});

test("tribunal antigo sem horário conserva a espera do turno", () => {
  const s = new Store(":memory:"), now = Date.UTC(2026, 0, 5);
  try {
    tribunal.open(s, "g", "a", now);
    tribunal.join(s, "g", "b", now);
    tribunal.join(s, "g", "c", now);
    tribunal.start(s, "g", "a", now, () => 0);
    const row = s.get("SELECT state FROM party_sessions WHERE group_id='g' AND kind='tribunal'");
    const state = JSON.parse(row.state);
    delete state.turnStarted;
    s.run("UPDATE party_sessions SET state=? WHERE group_id='g' AND kind='tribunal'", JSON.stringify(state));
    assert.throws(() => tribunal.skip(s, "g", "a", now + tribunal.TURN_WAIT - 1), /dois minutos/);
    assert.equal(tribunal.skip(s, "g", "a", now + tribunal.TURN_WAIT).player, "b");
  } finally { s.close(); }
});

test("tribunal expira, protege nomes e informa que falas e votos são públicos", async () => {
  const store = new Store(":memory:"),
    reg = buildRegistry(),
    replies = [];
  store.setSetting("global", "antispam", "off");
  const participants = ["1@c.us", "2@c.us", "3@c.us"].map((id) => ({
    id: { _serialized: id },
  }));
  const route = createRouter({
    store,
    registry: reg,
    client: {},
    ownerId: "1@c.us",
    botId: "9@c.us",
    logger: { info() {}, error() {} },
  });
  async function send(actor, body) {
    const output = [];
    await route({
      from: "g@g.us",
      author: actor,
      body,
      getChat: async () => ({ isGroup: true, participants }),
      reply: async (...args) => {
        output.push(args);
        replies.push(args);
      },
    });
    return output;
  }
  await send("1@c.us", "!tribunal");
  await send("2@c.us", "!entrartribunal");
  await send("3@c.us", "!entrartribunal");
  const opened = await send("1@c.us", "!iniciartribunal");
  assert.match(opened[0][0], /TRIBUNAL FICTÍCIO/);
  assert.match(opened[0][0], /visível no grupo/);
  assert.doesNotMatch(opened[0][0], /@1\b/);
  assert.deepEqual(opened[0][2].mentions, []);
  await send("1@c.us", "!falatribunal afirmação sintética");
  assert.doesNotMatch(
    store.get(
      "SELECT state FROM party_sessions WHERE group_id='g@g.us' AND kind='tribunal'",
    ).state,
    /afirmação sintética/,
  );
  assert.equal(
    store.get(
      "SELECT COUNT(*) AS n FROM command_history WHERE command LIKE '%afirmação%'",
    ).n,
    0,
  );
  await send("2@c.us", "!falatribunal fala");
  const voting = await send("3@c.us", "!falatribunal fala");
  assert.match(voting[0][0], /Votação pública/);
  assert.match(
    (await send("1@c.us", "!votartribunal 1"))[0][0],
    /Voto público/,
  );
  store.close();
  const s = new Store(":memory:");
  tribunal.open(s, "g", "a", 0);
  assert.throws(() => tribunal.status(s, "g", tribunal.TIMEOUT), /não há/);
  tribunal.open(s, "g", "b", tribunal.TIMEOUT);
  assert.equal(tribunal.status(s, "g", tribunal.TIMEOUT).players, 1);
  s.close();
});
