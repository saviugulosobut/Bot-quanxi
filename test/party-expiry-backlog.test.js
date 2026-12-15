"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Store } = require("../src/database/store");
const quiz = require("../src/systems/group-quiz");
const stop = require("../src/systems/group-stop");
const party = require("../src/systems/party");
const tournament = require("../src/systems/tournament");
const naval = require("../src/systems/group-naval");

for (const [kind, open] of [
  ["quizgrupo", (s) => quiz.open(s, "target@g.us", "owner", 1000)],
  ["stopgrupo", (s) => stop.open(s, "target@g.us", "owner", 1000)],
  ["bingo", (s) => party.open(s, "target@g.us", "owner", "bingo", 1000)],
  ["torneio", (s) => tournament.open(s, "target@g.us", "owner", 1000)],
  ["batalhanaval", (s) => naval.open(s, "target@g.us", "owner", 1000)],
]) {
  test(`${kind}: uma sala expirada pode reabrir mesmo com fila grande de limpeza`, () => {
    const s = new Store(":memory:");
    for (let i = 0; i < 150; i++)
      s.run(
        "INSERT INTO party_sessions VALUES(?,?,?,?,?)",
        `${i}@g.us`,
        kind,
        `old-${kind}-${i}`,
        "{}",
        1,
      );
    s.run(
      "INSERT INTO party_sessions VALUES(?,?,?,?,?)",
      "target@g.us",
      kind,
      `target-${kind}`,
      "{}",
      999,
    );
    s.run(
      "INSERT INTO party_sessions VALUES(?,?,?,?,?)",
      "active@g.us",
      kind,
      `active-${kind}`,
      '{"phase":"joining"}',
      2000,
    );
    assert.doesNotThrow(() => open(s));
    assert.ok(
      s.get(
        "SELECT expires FROM party_sessions WHERE group_id=? AND kind=?",
        "target@g.us",
        kind,
      ).expires > 1000,
    );
    assert.equal(
      s.get(
        "SELECT expires FROM party_sessions WHERE group_id=? AND kind=?",
        "active@g.us",
        kind,
      ).expires,
      2000,
    );
    assert.ok(
      s.get("SELECT COUNT(*) AS n FROM party_sessions WHERE expires<=?", 1000)
        .n >= 50,
    );
    assert.throws(() => open(s), /aberto|aberta|sala/);
    s.close();
  });
}
