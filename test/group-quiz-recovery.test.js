"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"),
  os = require("node:os"),
  path = require("node:path");
const { Store } = require("../src/database/store");
const { buildRegistry } = require("../src/core/build-registry");
const { createRouter } = require("../src/core/router");
const quiz = require("../src/systems/group-quiz");

test("resultado do quiz sobrevive à resposta perdida e ao reinício sem repetir pontos", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "quanxi-quiz-result-")),
    file = path.join(dir, "db.sqlite"),
    group = "g@g.us",
    owner = "1@c.us",
    other = "2@c.us";
  let store = new Store(file);
  try {
    store.setSetting("global", "antispam", "off");
    quiz.open(store, group, owner);
    quiz.join(store, group, other);
    let turn = quiz.start(store, group, owner, Date.now(), (n) => n - 1);
    for (let i = 0; i < 3; i++) {
      const question = quiz.QUESTIONS.find((x) => x[0] === turn.question);
      turn = quiz.answer(
        store,
        group,
        turn.player,
        String(question[2] + 1),
      ).next;
    }
    const last = quiz.QUESTIONS.find((x) => x[0] === turn.question);
    const participants = [owner, other].map((id) => ({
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
    let response,
      calls = 0;
    await route({
      from: group,
      author: other,
      body: `!responderquiz ${last[2] + 1}`,
      getChat: async () => ({ isGroup: true, participants }),
      reply: async (text) => {
        if (calls++ === 0) throw Error("network");
        response = text;
      },
    });
    assert.match(response, /Não foi possível confirmar/);
    store.close();
    store = new Store(file);
    const result = quiz.status(store, group);
    assert.equal(result.done, true);
    assert.deepEqual(result.rankings, [
      { id: owner, points: 2 },
      { id: other, points: 2 },
    ]);
    const stored = JSON.parse(
      store.get(
        "SELECT state FROM party_sessions WHERE group_id=? AND kind='quizgrupo'",
        group,
      ).state,
    );
    assert.ok(!("questions" in stored) && !("scores" in stored));
    assert.throws(() => quiz.answer(store, group, other, "1"), /não há quiz/);
    assert.equal(
      store.get(
        "SELECT SUM(points) AS n FROM game_scores WHERE chat_id=?",
        group,
      ).n,
      4,
    );
    const messages = [];
    const c = {
      store,
      chatId: group,
      actor: other,
      ownerId: owner,
      prefix: "!",
      client: {},
      chat: { isGroup: true, participants },
      message: { reply: async (...args) => messages.push(args) },
    };
    await buildRegistry().get("quizatual").run(c);
    assert.match(messages[0][0], /QUIZ ENCERRADO/);
    assert.doesNotMatch(messages[0][0], /@1\b/);
    assert.deepEqual(messages[0][2].mentions, [other]);
    assert.throws(() => quiz.close(store, group, other), /quem abriu/);
    assert.equal(quiz.close(store, group, owner), true);
    assert.equal(
      store.get(
        "SELECT SUM(points) AS n FROM game_scores WHERE chat_id=?",
        group,
      ).n,
      4,
    );
  } finally {
    store.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("nova rodada substitui resultado recente sem alterar pontuação anterior", () => {
  const store = new Store(":memory:");
  try {
    quiz.open(store, "g", "a", 0);
    quiz.join(store, "g", "b", 1);
    let turn = quiz.start(store, "g", "a", 2, (n) => n - 1);
    for (let i = 0; i < 4; i++) {
      const question = quiz.QUESTIONS.find((x) => x[0] === turn.question);
      const result = quiz.answer(
        store,
        "g",
        turn.player,
        String(question[2] + 1),
        3 + i,
      );
      if (!result.done) turn = result.next;
    }
    assert.equal(quiz.status(store, "g", 7).done, true);
    quiz.open(store, "g", "a", 8);
    assert.equal(quiz.status(store, "g", 9).joining, true);
    assert.equal(
      store.get("SELECT SUM(points) AS n FROM game_scores WHERE chat_id='g'").n,
      4,
    );
  } finally {
    store.close();
  }
});
