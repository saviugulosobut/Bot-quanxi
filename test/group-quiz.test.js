"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"),
  os = require("node:os"),
  path = require("node:path");
const { Store } = require("../src/database/store");
const quiz = require("../src/systems/group-quiz");

test("quiz em grupo persiste turnos, isola salas e pontua somente no fim", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "quanxi-quiz-")),
    file = path.join(dir, "db.sqlite");
  try {
    let s = new Store(file);
    quiz.open(s, "g", "a", 0);
    quiz.open(s, "outro", "x", 0);
    quiz.join(s, "g", "b", 1);
    quiz.join(s, "outro", "y", 1);
    assert.throws(() => quiz.join(s, "g", "a", 1), /inscrito/);
    assert.throws(() => quiz.start(s, "g", "b", 2), /quem abriu/);
    let turn = quiz.start(s, "g", "a", 3, (n) => n - 1);
    assert.equal(turn.player, "a");
    assert.equal(turn.total, 4);
    assert.ok(!("correct" in turn));
    assert.throws(() => quiz.answer(s, "g", "b", "1", 4), /turno/);
    assert.throws(() => quiz.answer(s, "g", "a", "9", 4), /escolha/);
    s.close();
    s = new Store(file);
    assert.deepEqual(quiz.status(s, "g", 4), turn);
    for (let i = 0; i < 4; i++) {
      const q = quiz.QUESTIONS.find((x) => x[0] === turn.question);
      const choice = i === 1 ? ((q[2] + 1) % 3) + 1 : q[2] + 1;
      const result = quiz.answer(s, "g", turn.player, String(choice), 5 + i);
      if (i < 3) {
        assert.ok(!result.done);
        assert.equal(s.get("SELECT COUNT(*) AS n FROM game_scores").n, 0);
        turn = result.next;
      } else {
        assert.equal(result.done, true);
        assert.deepEqual(result.rankings, [
          { id: "a", points: 2 },
          { id: "b", points: 1 },
        ]);
      }
    }
    assert.equal(
      s.get(
        "SELECT points FROM game_scores WHERE chat_id=? AND user_id=?",
        "g",
        "a",
      ).points,
      2,
    );
    assert.equal(
      s.get(
        "SELECT points FROM game_scores WHERE chat_id=? AND user_id=?",
        "g",
        "b",
      ).points,
      1,
    );
    assert.throws(() => quiz.answer(s, "g", "a", "1", 10), /não há/);
    assert.equal(quiz.status(s, "outro", 10).players, 2);
    assert.throws(() => quiz.status(s, "outro", quiz.TIMEOUT + 2), /não há/);
    s.close();
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("quiz oferece cancelamento sem pontuação e limita a equipe", () => {
  const s = new Store(":memory:");
  quiz.open(s, "g", "a", 0);
  for (let i = 0; i < 7; i++) quiz.join(s, "g", String(i), 1);
  assert.throws(() => quiz.join(s, "g", "extra", 1), /cheio/);
  assert.throws(() => quiz.close(s, "g", "extra", 2), /quem abriu/);
  quiz.start(s, "g", "a", 2, (n) => n - 1);
  quiz.close(s, "g", "a", 3);
  assert.equal(s.get("SELECT COUNT(*) AS n FROM game_scores").n, 0);
  s.close();
});

test("comandos exibem pergunta sem resposta e ocultam dono no turno", async () => {
  const { buildRegistry } = require("../src/core/build-registry");
  const s = new Store(":memory:"),
    r = buildRegistry(),
    replies = [];
  const c = {
    store: s,
    chatId: "g@g.us",
    actor: "111@c.us",
    ownerId: "111@c.us",
    client: {},
    prefix: "?",
    args: [],
    message: { reply: async (...args) => replies.push(args) },
  };
  assert.match(await r.get("quizgrupo").run(c), /entrarquiz/);
  c.actor = "222@c.us";
  await r.get("entrarquiz").run(c);
  c.actor = "111@c.us";
  await r.get("iniciarquiz").run(c);
  assert.match(replies[0][0], /Jogador da vez/);
  assert.match(replies[0][0], /\?responderquiz/);
  assert.ok(!replies[0][0].includes("111"));
  assert.deepEqual(replies[0][2].mentions, []);
  assert.match(await r.get("menujogos").run({ prefix: "?" }), /\?quizgrupo/);
  s.close();
});

test("quem abriu pode passar turno parado depois de dois minutos sem dar ponto ao ausente", () => {
  const s = new Store(":memory:");
  quiz.open(s, "g", "a", 0);
  quiz.join(s, "g", "b", 0);
  quiz.start(s, "g", "a", 0, (n) => n - 1);
  assert.throws(() => quiz.skip(s, "g", "b", quiz.TURN_WAIT), /quem abriu/);
  assert.throws(
    () => quiz.skip(s, "g", "a", quiz.TURN_WAIT - 1),
    /dois minutos/,
  );
  let result = quiz.skip(s, "g", "a", quiz.TURN_WAIT);
  assert.equal(result.skipped, true);
  assert.equal(result.next.player, "b");
  let q = quiz.QUESTIONS.find((item) => item[0] === result.next.question);
  result = quiz.answer(s, "g", "b", String(q[2] + 1), quiz.TURN_WAIT + 1);
  assert.equal(result.next.player, "a");
  result = quiz.skip(s, "g", "a", 2 * quiz.TURN_WAIT + 1);
  assert.equal(result.next.player, "b");
  q = quiz.QUESTIONS.find((item) => item[0] === result.next.question);
  result = quiz.answer(s, "g", "b", String(q[2] + 1), 2 * quiz.TURN_WAIT + 2);
  assert.equal(result.done, true);
  assert.deepEqual(result.rankings, [
    { id: "b", points: 2 },
    { id: "a", points: 0 },
  ]);
  assert.equal(
    s.get("SELECT points FROM game_scores WHERE chat_id='g' AND user_id='b'")
      .points,
    2,
  );
  assert.equal(
    s.get("SELECT 1 FROM game_scores WHERE chat_id='g' AND user_id='a'"),
    undefined,
  );
  assert.throws(() => quiz.skip(s, "g", "a", 2 * quiz.TURN_WAIT + 3), /não há/);
  s.close();
});

test("turno de sessão antiga sem horário mantém espera antes de passar", () => {
  const s = new Store(":memory:");
  quiz.open(s, "g", "a", 0);
  quiz.join(s, "g", "b", 0);
  quiz.start(s, "g", "a", 100, (n) => n - 1);
  const row = s.get(
    "SELECT state FROM party_sessions WHERE group_id='g' AND kind='quizgrupo'",
  );
  const game = JSON.parse(row.state);
  delete game.turnStarted;
  s.run(
    "UPDATE party_sessions SET state=? WHERE group_id='g' AND kind='quizgrupo'",
    JSON.stringify(game),
  );
  assert.throws(
    () => quiz.skip(s, "g", "a", 100 + quiz.TURN_WAIT - 1),
    /dois minutos/,
  );
  assert.equal(quiz.skip(s, "g", "a", 100 + quiz.TURN_WAIT).next.player, "b");
  s.close();
});
