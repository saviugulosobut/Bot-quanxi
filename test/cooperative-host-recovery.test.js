"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { Store } = require("../src/database/store");
const { buildRegistry } = require("../src/core/build-registry");
const { createRouter } = require("../src/core/router");
const memory = require("../src/systems/group-memory");
const hangman = require("../src/systems/group-hangman");

for (const [kind, game] of [
  ["memoriagrupo", memory],
  ["forcagrupo", hangman],
]) {
  test(`${kind} preserves its board and score when a participant takes over`, () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cooperative-host-"));
    const file = path.join(dir, "test.sqlite");
    let store = new Store(file);
    const state = () =>
      JSON.parse(
        store.get(
          "SELECT state FROM party_sessions WHERE group_id='g' AND kind=?",
          kind,
        ).state,
      );
    try {
      game.open(store, "g", "a", 0);
      game.join(store, "g", "b", 1);
      game.open(store, "h", "x", 0);
      game.join(store, "h", "y", 1);
      assert.throws(
        () => game.takeHost(store, "g", "stranger", 120001),
        /participantes/,
      );
      assert.throws(
        () => game.takeHost(store, "g", "b", 120000),
        /aguarde 1 segundo/,
      );
      assert.equal(game.takeHost(store, "g", "b", 120001), "joining");
      assert.throws(
        () => game.start(store, "g", "a", 120002),
        /responsável atual/,
      );
      game.start(store, "g", "b", 120002, (n) => n - 1);
      if (kind === "memoriagrupo") game.move(store, "g", "a", "1", "7", 120003);
      else game.guess(store, "g", "a", "p", 120003);
      const before = state();
      assert.throws(
        () => game.takeHost(store, "g", "a", 240002),
        /aguarde 1 segundo/,
      );
      store.close();
      store = new Store(file);
      assert.equal(game.takeHost(store, "g", "a", 240003), "playing");
      assert.deepEqual(state(), { ...before, host: "a" });
      assert.equal(
        store.get("SELECT COUNT(*) AS n FROM game_scores WHERE chat_id='g'").n,
        0,
      );
      assert.throws(
        () => game.close(store, "g", "b", 240003),
        /responsável atual/,
      );
      game.skip(store, "g", "a", 240003);
      let result;
      for (let now = 240004; ; now++) {
        const current = state();
        if (current.phase === "finished") break;
        const player = current.players[current.turn];
        if (kind === "memoriagrupo") {
          const first = current.matched.findIndex((v) => !v);
          const second = current.cards.findIndex(
            (v, i) =>
              i !== first && !current.matched[i] && v === current.cards[first],
          );
          result = game.move(
            store,
            "g",
            player,
            String(first + 1),
            String(second + 1),
            now,
          );
        } else {
          const letters = [
            ...new Set(
              current.word
                .normalize("NFD")
                .replace(/\p{M}/gu, "")
                .toLowerCase(),
            ),
          ];
          result = game.guess(
            store,
            "g",
            player,
            letters.find((letter) => !current.guesses.includes(letter)),
            now,
          );
        }
      }
      assert.equal(result.done, true);
      const points = store.get(
        "SELECT COALESCE(SUM(points),0) AS n FROM game_scores WHERE chat_id='g'",
      ).n;
      assert.equal(points, kind === "memoriagrupo" ? 6 : 2);
      assert.throws(() => game.takeHost(store, "g", "b", 360100), /não há/);
      assert.equal(
        store.get(
          "SELECT COALESCE(SUM(points),0) AS n FROM game_scores WHERE chat_id='g'",
        ).n,
        points,
      );
      assert.equal(
        game.start(store, "h", "x", 360100, (n) => n - 1).joining,
        undefined,
      );
    } finally {
      store.close();
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
}

test("shared transfer rejects unrelated rooms and rolls back a failed write", () => {
  const store = new Store(":memory:");
  try {
    const host = require("../src/systems/room-host");
    memory.open(store, "g", "a", 0);
    memory.join(store, "g", "b", 1);
    assert.throws(
      () => host.takeHost(store, "g", "b", "__proto__", 120001),
      /sala inválida/,
    );
    const before = store.get(
      "SELECT state,expires FROM party_sessions WHERE group_id='g' AND kind='memoriagrupo'",
    );
    store.db.exec(
      "CREATE TRIGGER fail_host BEFORE UPDATE ON party_sessions BEGIN SELECT RAISE(ABORT,'synthetic'); END",
    );
    assert.throws(() => memory.takeHost(store, "g", "b", 120001), /synthetic/);
    assert.deepEqual(
      store.get(
        "SELECT state,expires FROM party_sessions WHERE group_id='g' AND kind='memoriagrupo'",
      ),
      before,
    );
    store.db.exec("DROP TRIGGER fail_host");
    assert.throws(
      () => memory.takeHost(store, "g", "b", before.expires),
      /não há/,
    );
  } finally {
    store.close();
  }
});

test("router limits takeover to enrolled participants and respects disabled games", async () => {
  const store = new Store(":memory:");
  try {
    store.setSetting("global", "antispam", "off");
    const now = Date.now();
    for (const game of [memory, hangman]) {
      game.open(store, "g@g.us", "1@c.us", now - 120001);
      game.join(store, "g@g.us", "2@c.us", now - 120000);
    }
    const route = createRouter({
      store,
      registry: buildRegistry(),
      client: {},
      ownerId: "8@c.us",
      botId: "9@c.us",
      logger: { info() {}, error() {} },
    });
    async function send(actor, body) {
      let response;
      await route({
        from: "g@g.us",
        author: actor,
        body,
        getChat: async () => ({ isGroup: true, participants: [] }),
        reply: async (text) => {
          response = text;
        },
      });
      return response;
    }
    assert.match(
      await send("2@c.us", "!assumirmemoria extra"),
      /Use !assumirmemoria/,
    );
    assert.match(await send("3@c.us", "!assumirforca"), /apenas participantes/);
    store.setSetting("g@g.us", "feature:Jogos", "off");
    assert.match(await send("2@c.us", "!assumirforca"), /desativad/);
    store.setSetting("g@g.us", "feature:Jogos", "on");
    assert.match(await send("2@c.us", "!assumirforca"), /assumiu a sala/);
    assert.match(await send("2@c.us", "!assumirmemoria"), /assumiu a mesa/);
  } finally {
    store.close();
  }
});
