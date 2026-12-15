"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"),
  os = require("node:os"),
  path = require("node:path");
const { Store } = require("../src/database/store");
const { buildRegistry } = require("../src/core/build-registry");
const detective = require("../src/systems/detective");
const day = Date.parse("2026-12-15T10:00:00Z");

test("investigação coopera por turnos, persiste, isola grupos e não revela solução antes do fim", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "quanxi-detective-"));
  const file = path.join(dir, "data.sqlite");
  try {
    let s = new Store(file);
    detective.open(s, "g@g.us", "a", day);
    detective.open(s, "other@g.us", "x", day);
    assert.throws(() => detective.start(s, "g@g.us", "a", day), /duas/);
    detective.join(s, "g@g.us", "b", day);
    assert.throws(() => detective.join(s, "g@g.us", "b", day), /já está/);
    assert.throws(() => detective.start(s, "g@g.us", "b", day), /quem abriu/);
    const initial = detective.start(s, "g@g.us", "a", day, () => 0);
    assert.equal(initial.player, "a");
    assert.equal(initial.clues.length, 0);
    assert.ok(!Object.hasOwn(initial, "solution"));
    assert.throws(
      () => detective.accuse(s, "g@g.us", "a", "Mara", day),
      /pista/,
    );
    assert.throws(() => detective.clue(s, "g@g.us", "b", day), /turno/);
    const first = detective.clue(s, "g@g.us", "a", day + 1);
    assert.equal(first.next.player, "b");
    assert.equal(first.next.clues.length, 1);
    assert.throws(
      () => detective.accuse(s, "g@g.us", "b", "fora", day + 2),
      /personagens/,
    );
    s.close();
    s = new Store(file);
    assert.deepEqual(detective.status(s, "g@g.us", day + 2), first.next);
    const wrong = detective.accuse(s, "g@g.us", "b", "Lia", day + 2);
    assert.equal(wrong.next.failures, 1);
    assert.equal(wrong.next.player, "a");
    detective.clue(s, "g@g.us", "a", day + 3);
    const won = detective.accuse(s, "g@g.us", "b", "mára", day + 4);
    assert.equal(won.answer, "Mara");
    assert.equal(won.rewarded, 2);
    assert.equal(
      s.get(
        "SELECT points FROM game_scores WHERE chat_id=? AND user_id=?",
        "g@g.us",
        "a",
      ).points,
      1,
    );
    assert.equal(
      s.get(
        "SELECT points FROM game_scores WHERE chat_id=? AND user_id=?",
        "g@g.us",
        "b",
      ).points,
      1,
    );
    assert.throws(
      () => detective.accuse(s, "g@g.us", "b", "Mara", day + 5),
      /não há/,
    );
    assert.equal(detective.status(s, "other@g.us", day + 5).players, 1);
    s.close();
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("prêmio diário é por pessoa e grupo, e reinicia no dia UTC seguinte", () => {
  const s = new Store(":memory:");
  function win(group, a, b, when) {
    detective.open(s, group, a, when);
    detective.join(s, group, b, when);
    detective.start(s, group, a, when, () => 0);
    detective.clue(s, group, a, when);
    return detective.accuse(s, group, b, "Mara", when);
  }
  assert.equal(win("g", "a", "b", day).rewarded, 2);
  assert.equal(win("g", "a", "c", day + 100).rewarded, 1);
  assert.equal(win("other", "a", "b", day + 200).rewarded, 2);
  assert.equal(win("g", "a", "b", day + 86400000).rewarded, 2);
  assert.equal(
    s.get("SELECT points FROM game_scores WHERE chat_id='g' AND user_id='a'")
      .points,
    2,
  );
  assert.equal(
    s.get("SELECT points FROM game_scores WHERE chat_id='g' AND user_id='c'")
      .points,
    1,
  );
  s.close();
});

test("casos são ficção, terminam após três erros e sessões expiram ou podem ser encerradas", () => {
  const s = new Store(":memory:");
  assert.ok(detective.CASES.length >= 6);
  for (const item of detective.CASES) {
    assert.equal(item.suspects.length, 3);
    assert.ok(item.suspects.includes(item.solution));
    assert.equal(item.clues.length, 3);
    assert.match(item.clues[2], new RegExp(item.solution, "i"));
  }
  detective.open(s, "g", "a", day);
  detective.join(s, "g", "b", day);
  detective.start(s, "g", "a", day, () => 0);
  detective.clue(s, "g", "a", day);
  detective.accuse(s, "g", "b", "Lia", day);
  detective.accuse(s, "g", "a", "Teo", day);
  const lost = detective.accuse(s, "g", "b", "Lia", day);
  assert.equal(lost.lost, true);
  assert.equal(lost.answer, "Mara");
  assert.equal(s.get("SELECT COUNT(*) AS n FROM game_scores").n, 0);
  detective.open(s, "g", "a", day);
  assert.throws(() => detective.close(s, "g", "b", day), /quem abriu/);
  detective.close(s, "g", "a", day);
  detective.open(s, "g", "a", day);
  assert.throws(
    () => detective.status(s, "g", day + detective.TIMEOUT),
    /não há/,
  );
  detective.open(s, "g", "b", day + detective.TIMEOUT);
  assert.equal(detective.status(s, "g", day + detective.TIMEOUT).players, 1);
  s.close();
});

test("comandos mostram caso e turno sem expor número do proprietário", async () => {
  const s = new Store(":memory:"),
    reg = buildRegistry();
  const replies = [];
  const c = {
    store: s,
    chatId: "g@g.us",
    actor: "333@c.us",
    ownerId: "111@c.us",
    prefix: "!",
    args: [],
    text: "",
    client: {},
    message: {
      reply: async (...args) => {
        replies.push(args);
      },
    },
  };
  assert.match(await reg.get("detetivegrupo").run(c), /20 minutos/);
  assert.match(
    await reg.get("entrardetetive").run({ ...c, actor: "111@c.us" }),
    /2\/8/,
  );
  await reg.get("iniciardetetive").run(c);
  await reg.get("pistadetetive").run(c);
  assert.match(replies.at(-1)[0], /ficção/);
  assert.match(replies.at(-1)[0], /Pessoa da vez/);
  assert.doesNotMatch(replies.at(-1)[0], /111/);
  assert.deepEqual(replies.at(-1)[2].mentions, []);
  s.close();
});

test("quem abriu passa turno parado após dois minutos e participante inativo não pontua", () => {
  const s = new Store(":memory:");
  detective.open(s, "g", "a", day);
  detective.join(s, "g", "b", day);
  detective.join(s, "g", "c", day);
  detective.start(s, "g", "a", day, () => 0);
  detective.clue(s, "g", "a", day + 1);
  assert.throws(() => detective.skip(s, "g", "a", day + 1000), /dois minutos/);
  assert.throws(
    () => detective.skip(s, "g", "b", day + detective.TURN_WAIT + 1),
    /quem abriu/,
  );
  const next = detective.skip(s, "g", "a", day + detective.TURN_WAIT + 1);
  assert.equal(next.player, "c");
  const result = detective.accuse(
    s,
    "g",
    "c",
    "Mara",
    day + detective.TURN_WAIT + 2,
  );
  assert.equal(result.rewarded, 2);
  assert.equal(result.players, 3);
  assert.equal(
    s.get("SELECT points FROM game_scores WHERE chat_id='g' AND user_id='b'"),
    undefined,
  );
  s.close();
});

test("investigação antiga sem horário conserva a espera do turno", () => {
  const s = new Store(":memory:");
  try {
    detective.open(s, "g", "a", day);
    detective.join(s, "g", "b", day);
    detective.start(s, "g", "a", day, () => 0);
    const row = s.get("SELECT state FROM party_sessions WHERE group_id='g' AND kind='detetivegrupo'");
    const state = JSON.parse(row.state);
    delete state.turnStarted;
    s.run("UPDATE party_sessions SET state=? WHERE group_id='g' AND kind='detetivegrupo'", JSON.stringify(state));
    assert.throws(() => detective.skip(s, "g", "a", day + detective.TURN_WAIT - 1), /dois minutos/);
    assert.equal(detective.skip(s, "g", "a", day + detective.TURN_WAIT).player, "b");
  } finally { s.close(); }
});
