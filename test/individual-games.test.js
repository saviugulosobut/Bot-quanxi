"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Store } = require("../src/database/store");
const games = require("../src/systems/games");
const { TIMEOUT } = require("../src/systems/game-sessions");
const fixed = (min, max) => (max === undefined ? 0 : min);

test("resposta sem nome de jogo é rejeitada antes de consultar o banco", () => {
  const s = new Store(":memory:");
  try {
    assert.throws(() => games.answer(s, "g", "a", undefined, ""), /informe um jogo e um palpite/);
  } finally { s.close(); }
});

test("modalidades individuais aceitam palpites corretos e pontuam uma única vez", () => {
  const s = new Store(":memory:"),
    chat = "g@g.us",
    user = "1@c.us",
    now = 1_000_000;
  try {
    for (const [kind, guess] of [
      ["quiz", "56"],
      ["palavra", "espada"],
      ["detetive", "eva"],
      ["stop", "gató"],
      ["matematica", "4"],
      ["anagrama", "espada"],
    ]) {
      const prompt = games.start(s, chat, user, kind, fixed, now);
      assert.ok(prompt.length > 5, kind);
      assert.match(
        games.answer(s, chat, user, kind, guess, now),
        /Acertou/,
        kind,
      );
      assert.throws(
        () => games.answer(s, chat, user, kind, guess, now),
        /não existe sessão/,
        kind,
      );
    }
    assert.equal(
      s.get(
        "SELECT points FROM game_scores WHERE chat_id=? AND user_id=?",
        chat,
        user,
      ).points,
      6,
    );
  } finally {
    s.close();
  }
});

test("adivinhação valida limites, dá dicas e não consome tentativa inválida", () => {
  const s = new Store(":memory:"),
    now = 1_000_000;
  try {
    games.start(s, "g", "a", "adivinhar", fixed, now);
    assert.throws(
      () => games.answer(s, "g", "a", "adivinhar", "101", now),
      /1 a 100/,
    );
    assert.match(
      games.answer(s, "g", "a", "adivinhar", "2", now),
      /Menor\.[\s\S]*6/,
    );
    assert.match(games.answer(s, "g", "a", "adivinhar", "1", now), /Acertou/);
    assert.equal(
      s.get("SELECT points FROM game_scores WHERE chat_id='g' AND user_id='a'")
        .points,
      1,
    );
  } finally {
    s.close();
  }
});

test("forca rejeita letras repetidas, preserva tentativas e revela acentos", () => {
  const s = new Store(":memory:"),
    now = 1_000_000;
  try {
    games.start(s, "g", "a", "forca", () => 1, now); // caçador
    assert.throws(
      () => games.answer(s, "g", "a", "forca", "ab", now),
      /uma letra/,
    );
    assert.match(
      games.answer(s, "g", "a", "forca", "ç", now),
      /c _ ç _ _ _ _/i,
    );
    assert.throws(
      () => games.answer(s, "g", "a", "forca", "c", now),
      /já usada/,
    );
    for (const letter of ["a", "d", "o", "r"]) {
      const result = games.answer(s, "g", "a", "forca", letter, now);
      if (letter === "r") assert.match(result, /Acertou.*caçador/);
    }
    assert.equal(
      s.get("SELECT points FROM game_scores WHERE chat_id='g' AND user_id='a'")
        .points,
      1,
    );
  } finally {
    s.close();
  }
});

test("derrotas, isolamento e expiração não concedem pontos", () => {
  const s = new Store(":memory:"),
    now = 1_000_000;
  try {
    games.start(s, "g", "a", "quiz", fixed, now);
    games.start(s, "h", "a", "quiz", fixed, now);
    assert.match(
      games.answer(s, "g", "a", "quiz", "0", now),
      /Tentativas restantes: 1/,
    );
    assert.match(games.answer(s, "g", "a", "quiz", "0", now), /Fim de jogo/);
    assert.equal(s.get("SELECT COUNT(*) AS n FROM game_scores").n, 0);
    assert.match(games.answer(s, "h", "a", "quiz", "56", now), /Acertou/);
    games.start(s, "g", "a", "quiz", fixed, now);
    assert.throws(
      () => games.answer(s, "g", "a", "quiz", "56", now + TIMEOUT),
      /não existe sessão/,
    );
    assert.equal(
      s.get("SELECT COUNT(*) AS n FROM game_scores WHERE chat_id='g'").n,
      0,
    );
  } finally {
    s.close();
  }
});
