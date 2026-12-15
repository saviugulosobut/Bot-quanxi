"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"),
  os = require("node:os"),
  path = require("node:path");
const { Store } = require("../src/database/store");
const quiz = require("../src/systems/group-quiz");
const hangman = require("../src/systems/group-hangman");
const expectedAnswers = [
  "144",
  "90",
  "100",
  "50",
  "5",
  "32",
  "6",
  "7",
  "6",
  "13",
  "18",
  "3/8",
  "Octógono",
  "Mercúrio",
  "Morcego",
  "Borboleta",
  "Coração",
  "Dióxido de carbono",
  "Tóquio",
  "Uruguai",
  "Ilha",
  "Termômetro",
  "Hertz",
  "Vermelho, verde e azul",
  "Piano",
  "Papéis",
  "Rápido",
  "Barulhento",
  "Janeiro",
  "Binário",
];

test("new group quiz questions retain their intended answers and score once after restart", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "group-content-"));
  let store = new Store(path.join(dir, "test.sqlite"));
  try {
    const questions = new Set();
    for (let i = 0; i < expectedAnswers.length; i++) {
      const index = 20 + i,
        group = `quiz-${i}`;
      quiz.open(store, group, "a", 100);
      quiz.join(store, group, "b", 101);
      const turn = quiz.start(store, group, "a", 102, (n) =>
        n - 1 === index ? 0 : n - 1,
      );
      questions.add(turn.question);
      assert.equal(turn.options[quiz.QUESTIONS[index][2]], expectedAnswers[i]);
      assert.equal(new Set(turn.options).size, 3);
    }
    assert.equal(questions.size, expectedAnswers.length);
    store.close();
    store = new Store(path.join(dir, "test.sqlite"));
    for (let i = 0; i < expectedAnswers.length; i++) {
      const group = `quiz-${i}`;
      let turn = quiz.status(store, group, 103);
      assert.equal(turn.options[quiz.QUESTIONS[20 + i][2]], expectedAnswers[i]);
      for (let j = 0; j < 4; j++) {
        const item = quiz.QUESTIONS.find((q) => q[0] === turn.question);
        const answer = quiz.answer(
          store,
          group,
          turn.player,
          String(item[2] + 1),
          104 + j,
        );
        assert.equal(answer.correct, true);
        if (j < 3) turn = answer.next;
        else
          assert.deepEqual(
            answer.rankings.map((x) => x.points),
            [2, 2],
          );
      }
      assert.throws(() => quiz.answer(store, group, "a", "1", 109), /não há/);
      assert.equal(
        store.get(
          "SELECT SUM(points) AS n FROM game_scores WHERE chat_id=?",
          group,
        ).n,
        4,
      );
    }
  } finally {
    store.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("new group hangman words remain solvable and reward actual contributors after restart", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "hangman-content-"));
  let store = new Store(path.join(dir, "test.sqlite"));
  try {
    const entries = hangman.WORDS.slice(20);
    assert.equal(entries.length, 20);
    assert.equal(new Set(entries.map(([word]) => word)).size, entries.length);
    for (const [i, [word]] of entries.entries()) {
      assert.match(word, /^\p{L}+$/u);
      const group = `hangman-${i}`;
      hangman.open(store, group, "a", 100);
      hangman.join(store, group, "b", 101);
      const state = hangman.start(store, group, "a", 102, () => 20 + i);
      assert.ok(state.word.includes("_"));
      assert.ok(!state.done);
    }
    store.close();
    store = new Store(path.join(dir, "test.sqlite"));
    for (const [i, [word]] of entries.entries()) {
      const group = `hangman-${i}`;
      const letters = [
        ...new Set(word.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase()),
      ];
      let state = hangman.status(store, group, 103);
      for (const letter of letters)
        state = hangman.guess(store, group, state.player, letter, 104);
      assert.equal(state.done, true);
      assert.equal(state.won, true);
      assert.equal(state.word.replace(/ /g, ""), word);
      assert.equal(
        store.get(
          "SELECT SUM(points) AS n FROM game_scores WHERE chat_id=?",
          group,
        ).n,
        2,
      );
      assert.throws(() => hangman.guess(store, group, "a", "a", 105), /não há/);
    }
  } finally {
    store.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
