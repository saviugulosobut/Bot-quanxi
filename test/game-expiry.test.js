"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Store } = require("../src/database/store");
const games = require("../src/systems/games");
const { playGrid } = require("../src/systems/grid-games");
const { TIMEOUT } = require("../src/systems/game-sessions");

test("jogo vencido aceita número com zeros e valida palpites sem gastar tentativa", () => {
  const s = new Store(":memory:");
  games.start(s, "g", "a", "adivinhar", () => 1, 100);
  assert.throws(
    () => games.answer(s, "g", "a", "adivinhar", "abc", 101),
    /número/,
  );
  assert.equal(
    JSON.parse(s.get("SELECT state FROM game_sessions").state).remaining,
    7,
  );
  assert.match(games.answer(s, "g", "a", "adivinhar", "0001", 102), /Acertou/);
  assert.equal(
    s.get(
      "SELECT points FROM game_scores WHERE chat_id=? AND user_id=?",
      "g",
      "a",
    ).points,
    1,
  );
  assert.equal(s.get("SELECT COUNT(*) AS n FROM game_session_expiry").n, 0);
  s.close();
});

test("jogos individuais expiram por inatividade e não afetam outros grupos", () => {
  const s = new Store(":memory:");
  games.start(s, "g", "a", "adivinhar", () => 1, 100);
  games.start(s, "h", "a", "adivinhar", () => 2, 200);
  assert.throws(
    () => games.answer(s, "g", "a", "adivinhar", "1", 100 + TIMEOUT),
    /não existe/,
  );
  assert.match(
    games.answer(s, "h", "a", "adivinhar", "2", 100 + TIMEOUT),
    /Acertou/,
  );
  games.start(s, "g", "a", "adivinhar", () => 3, 100 + TIMEOUT);
  assert.equal(
    JSON.parse(
      s.get("SELECT state FROM game_sessions WHERE chat_id=?", "g").state,
    ).answer,
    "3",
  );
  assert.equal(
    s.get("SELECT COUNT(*) AS n FROM game_scores WHERE chat_id=?", "g").n,
    0,
  );
  s.close();
});

test("tabuleiro renova prazo após jogada e reinicia depois do vencimento", () => {
  const s = new Store(":memory:");
  playGrid(s, "g", "a", "velha", [], () => 0, 100);
  playGrid(s, "g", "a", "velha", ["1"], () => 0, 100 + TIMEOUT - 1);
  assert.equal(
    JSON.parse(s.get("SELECT state FROM game_sessions").state)[0],
    "X",
  );
  playGrid(s, "g", "a", "velha", [], () => 0, 100 + 2 * TIMEOUT - 1);
  assert.deepEqual(
    JSON.parse(s.get("SELECT state FROM game_sessions").state),
    Array(9).fill(null),
  );
  assert.equal(s.get("SELECT COUNT(*) AS n FROM game_scores").n, 0);
  s.close();
});

test("sessão antiga sem prazo permanece jogável após migração", () => {
  const s = new Store(":memory:");
  s.run(
    "INSERT INTO game_sessions VALUES(?,?,?,?)",
    "g",
    "a",
    "quiz",
    JSON.stringify({ answer: "marte", remaining: 2 }),
  );
  assert.match(
    games.answer(s, "g", "a", "quiz", "marte", 9999999999),
    /Acertou/,
  );
  assert.equal(s.get("SELECT points FROM game_scores").points, 1);
  s.close();
});

test("limpeza é limitada e preserva sessões antigas sem prazo", () => {
  const s = new Store(":memory:");
  for (let i = 0; i < 105; i++) {
    s.run(
      "INSERT INTO game_sessions VALUES(?,?,?,?)",
      "g",
      String(i),
      "quiz",
      "{}",
    );
    s.run(
      "INSERT INTO game_session_expiry VALUES(?,?,?,?)",
      "g",
      String(i),
      "quiz",
      10,
    );
  }
  s.run(
    "INSERT INTO game_sessions VALUES(?,?,?,?)",
    "g",
    "legado",
    "quiz",
    "{}",
  );
  require("../src/systems/game-sessions").cleanup(s, 10);
  assert.equal(s.get("SELECT COUNT(*) AS n FROM game_session_expiry").n, 5);
  assert.equal(s.get("SELECT COUNT(*) AS n FROM game_sessions").n, 6);
  assert.ok(s.get("SELECT 1 FROM game_sessions WHERE user_id=?", "legado"));
  s.close();
});
