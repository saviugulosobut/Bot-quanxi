"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const { Store } = require("../src/database/store");
const party = require("../src/systems/party");
const quiz = require("../src/systems/group-quiz");
const memory = require("../src/systems/group-memory");
const hangman = require("../src/systems/group-hangman");
const circuit = require("../src/systems/group-circuit");
const stop = require("../src/systems/group-stop");
const tournament = require("../src/systems/tournament");
const detective = require("../src/systems/detective");
const tribunal = require("../src/systems/tribunal");
const naval = require("../src/systems/group-naval");
const rps = require("../src/systems/group-rps");

const openers = [
  ["bingo", (s, g, a) => party.open(s, g, a, "bingo", 1000)],
  ["impostor", (s, g, a) => party.open(s, g, a, "impostor", 1000)],
  ["quizgrupo", (s, g, a) => quiz.open(s, g, a, 1000)],
  ["memoriagrupo", (s, g, a) => memory.open(s, g, a, 1000)],
  ["forcagrupo", (s, g, a) => hangman.open(s, g, a, 1000)],
  ["circuito", (s, g, a) => circuit.open(s, g, a, 1000)],
  ["stopgrupo", (s, g, a) => stop.open(s, g, a, 1000)],
  ["torneio", (s, g, a) => tournament.open(s, g, a, 1000)],
  ["detetivegrupo", (s, g, a) => detective.open(s, g, a, 1000)],
  ["tribunal", (s, g, a) => tribunal.open(s, g, a, 1000)],
  ["batalhanaval", (s, g, a) => naval.open(s, g, a, 1000)],
  ["jokenpogrupo", (s, g, a) => rps.open(s, g, a, "2@c.us", 1000)],
];

for (const [kind, open] of openers) {
  test(`${kind} retries a duplicate room code without touching the existing room`, () => {
    const s = new Store(":memory:"),
      original = crypto.randomBytes;
    try {
      s.run(
        "INSERT INTO party_sessions VALUES(?,?,?,?,?)",
        "existing@g.us",
        "seed",
        "111111111111",
        '{"phase":"joining"}',
        2000000,
      );
      const previous = s.get(
        "SELECT * FROM party_sessions WHERE group_id='existing@g.us'",
      );
      let calls = 0;
      crypto.randomBytes = (length) => {
        assert.equal(length, 6);
        return Buffer.from(
          ++calls === 1 ? "111111111111" : "222222222222",
          "hex",
        );
      };
      open(s, "new@g.us", "1@c.us");
      assert.equal(calls, 2);
      assert.equal(
        s.get(
          "SELECT code FROM party_sessions WHERE group_id='new@g.us' AND kind=?",
          kind,
        ).code,
        "222222222222",
      );
      assert.deepEqual(
        s.get("SELECT * FROM party_sessions WHERE group_id='existing@g.us'"),
        previous,
      );
    } finally {
      crypto.randomBytes = original;
      s.close();
    }
  });
}

test("exhausting code retries rolls back removal of an earlier finished result", () => {
  const s = new Store(":memory:"),
    original = crypto.randomBytes;
  try {
    s.run(
      "INSERT INTO party_sessions VALUES(?,?,?,?,?)",
      "existing@g.us",
      "seed",
      "111111111111",
      '{"phase":"joining"}',
      2000000,
    );
    s.run(
      "INSERT INTO party_sessions VALUES(?,?,?,?,?)",
      "g@g.us",
      "bingo",
      "999999999999",
      '{"host":"1@c.us","phase":"finished","result":{"winner":"1@c.us"}}',
      2000000,
    );
    const before = s.all("SELECT * FROM party_sessions ORDER BY group_id");
    let calls = 0;
    crypto.randomBytes = () => {
      calls++;
      return Buffer.from("111111111111", "hex");
    };
    assert.throws(
      () => party.open(s, "g@g.us", "1@c.us", "bingo", 1000),
      /não foi possível criar um código/,
    );
    assert.equal(calls, 3);
    assert.deepEqual(
      s.all("SELECT * FROM party_sessions ORDER BY group_id"),
      before,
    );
    assert.equal(s.get("SELECT COUNT(*) AS n FROM game_scores").n, 0);
  } finally {
    crypto.randomBytes = original;
    s.close();
  }
});
