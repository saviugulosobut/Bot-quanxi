"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { Store } = require("../src/database/store");
const { buildRegistry } = require("../src/core/build-registry");
const { createRouter } = require("../src/core/router");
const quiz = require("../src/systems/group-quiz");

test("quiz host transfer resumes an idle turn after restart without losing points", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "quiz-host-"));
  const file = path.join(dir, "test.sqlite");
  let store = new Store(file);
  try {
    quiz.open(store, "g", "a", 0);
    quiz.join(store, "g", "b", 1);
    quiz.open(store, "h", "x", 0);
    quiz.join(store, "h", "y", 1);
    assert.throws(
      () => quiz.takeHost(store, "g", "stranger", 120001),
      /participantes/,
    );
    assert.throws(
      () => quiz.takeHost(store, "g", "a", 120001),
      /já é responsável/,
    );
    assert.throws(
      () => quiz.takeHost(store, "g", "b", 120000),
      /aguarde 1 segundo/,
    );
    assert.equal(quiz.takeHost(store, "g", "b", 120001), "joining");
    assert.throws(
      () => quiz.start(store, "g", "a", 120002),
      /responsável atual/,
    );
    quiz.start(store, "g", "b", 120002, (n) => n - 1);
    assert.equal(quiz.answer(store, "g", "a", "2", 120003).correct, true);
    assert.throws(
      () => quiz.takeHost(store, "g", "a", 240002),
      /aguarde 1 segundo/,
    );
    store.close();
    store = new Store(file);
    assert.equal(quiz.takeHost(store, "g", "a", 240003), "playing");
    assert.throws(
      () => quiz.close(store, "g", "b", 240003),
      /responsável atual/,
    );
    assert.equal(quiz.skip(store, "g", "a", 240003).skipped, true);
    let result;
    for (let now = 240004; ; now++) {
      const game = JSON.parse(
        store.get(
          "SELECT state FROM party_sessions WHERE group_id='g' AND kind='quizgrupo'",
        ).state,
      );
      if (game.phase === "finished") break;
      const player = game.players[game.cursor % game.players.length];
      const answer = String(quiz.QUESTIONS[game.questions[game.cursor]][2] + 1);
      result = quiz.answer(store, "g", player, answer, now);
    }
    assert.equal(result.done, true);
    assert.equal(
      store.get(
        "SELECT points FROM game_scores WHERE chat_id='g' AND user_id='a'",
      ).points,
      2,
    );
    assert.equal(
      store.get(
        "SELECT points FROM game_scores WHERE chat_id='g' AND user_id='b'",
      ).points,
      1,
    );
    assert.throws(
      () => quiz.takeHost(store, "g", "b", 360010),
      /não há quiz ativo/,
    );
    assert.equal(quiz.start(store, "h", "x", 360010, (n) => n - 1).number, 1);
  } finally {
    store.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("legacy turn timing survives transfer, and a failed transfer rolls back", () => {
  const store = new Store(":memory:");
  try {
    quiz.open(store, "g", "a", 0);
    quiz.join(store, "g", "b", 1);
    quiz.start(store, "g", "a", 2, (n) => n - 1);
    const row = store.get(
      "SELECT state,expires FROM party_sessions WHERE group_id='g' AND kind='quizgrupo'",
    );
    const old = JSON.parse(row.state);
    delete old.turnStarted;
    store.run(
      "UPDATE party_sessions SET state=? WHERE group_id='g' AND kind='quizgrupo'",
      JSON.stringify(old),
    );
    const before = store.get(
      "SELECT state,expires FROM party_sessions WHERE group_id='g' AND kind='quizgrupo'",
    );
    store.db.exec(
      "CREATE TRIGGER fail_quiz_transfer BEFORE UPDATE ON party_sessions BEGIN SELECT RAISE(ABORT,'synthetic'); END",
    );
    assert.throws(() => quiz.takeHost(store, "g", "b", 120002), /synthetic/);
    assert.deepEqual(
      store.get(
        "SELECT state,expires FROM party_sessions WHERE group_id='g' AND kind='quizgrupo'",
      ),
      before,
    );
    store.db.exec("DROP TRIGGER fail_quiz_transfer");
    assert.equal(quiz.takeHost(store, "g", "b", 120002), "playing");
    assert.equal(quiz.skip(store, "g", "b", 120002).skipped, true);
  } finally {
    store.close();
  }
});

test("router only allows an enrolled participant to take over their group's quiz", async () => {
  const store = new Store(":memory:");
  try {
    store.setSetting("global", "antispam", "off");
    const now = Date.now();
    quiz.open(store, "g@g.us", "1@c.us", now - 120001);
    quiz.join(store, "g@g.us", "2@c.us", now - 120000);
    const route = createRouter({
      store,
      registry: buildRegistry(),
      client: {},
      ownerId: "8@c.us",
      botId: "9@c.us",
      logger: { info() {}, error() {} },
    });
    async function send(group, actor, body) {
      const replies = [];
      await route({
        from: group,
        author: actor,
        body,
        getChat: async () => ({ isGroup: true, participants: [] }),
        reply: async (text) => replies.push(text),
      });
      assert.equal(replies.length, 1);
      return replies[0];
    }
    assert.match(
      await send("g@g.us", "2@c.us", "!assumirquiz extra"),
      /Use !assumirquiz/,
    );
    assert.match(
      await send("g@g.us", "3@c.us", "!assumirquiz"),
      /apenas participantes/,
    );
    assert.match(
      await send("h@g.us", "2@c.us", "!assumirquiz"),
      /não há quiz ativo/,
    );
    assert.match(
      await send("g@g.us", "2@c.us", "!assumirquiz"),
      /Você assumiu o quiz/,
    );
    assert.match(
      await send("g@g.us", "1@c.us", "!iniciarquiz"),
      /responsável atual/,
    );
    assert.match(await send("g@g.us", "2@c.us", "!iniciarquiz"), /pergunta 1/);
  } finally {
    store.close();
  }
});
