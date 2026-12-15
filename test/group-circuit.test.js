"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { Store } = require("../src/database/store");
const { buildRegistry } = require("../src/core/build-registry");
const { createRouter } = require("../src/core/router");
const circuit = require("../src/systems/group-circuit");

function start(store, group, now = 0) {
  circuit.open(store, group, "a", now);
  circuit.join(store, group, "b", now + 1);
  return circuit.start(store, group, "a", now + 2, (n) => n - 1);
}

test("all randomized starting configurations are nonempty and solvable within three moves", () => {
  const store = new Store(":memory:");
  try {
    let room = 0;
    for (let a = 0; a < 5; a++)
      for (let b = 0; b < 4; b++)
        for (let c = 0; c < 3; c++)
          for (let d = 0; d < 2; d++) {
            const group = `g${room++}`;
            circuit.open(store, group, "a", 0);
            circuit.join(store, group, "b", 1);
            const random = [a, b, c, d];
            const board = circuit.start(store, group, "a", 2, () =>
              random.shift(),
            ).lights;
            assert.ok(board.some(Boolean));
            let solvable = false;
            for (let mask = 0; mask < 32; mask++) {
              if (mask.toString(2).replace(/0/g, "").length > 3) continue;
              const final = board.map((lit, index) => {
                const presses = [
                  index,
                  (index + 4) % 5,
                  (index + 1) % 5,
                ].filter((p) => mask & (1 << p)).length;
                return Boolean(Number(lit) ^ (presses % 2));
              });
              if (final.every((lit) => !lit)) {
                solvable = true;
                break;
              }
            }
            assert.equal(solvable, true, `room ${group}`);
          }
    assert.equal(room, 120);
  } finally {
    store.close();
  }
});

test("turns, recovery and awards remain isolated and are applied once", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "circuit-"));
  const file = path.join(dir, "test.sqlite");
  let store = new Store(file);
  try {
    const initial = start(store, "g", 0);
    start(store, "h", 0);
    assert.equal(initial.player, "a");
    assert.throws(() => circuit.press(store, "g", "b", "1", 3), /turno/);
    assert.throws(() => circuit.press(store, "g", "a", "6", 3), /1 a 5/);
    assert.deepEqual(circuit.status(store, "g", 3).lights, initial.lights);
    const first = circuit.press(store, "g", "a", "1", 3);
    assert.equal(first.player, "b");
    store.close();
    store = new Store(file);
    assert.deepEqual(circuit.status(store, "g", 4), first);
    assert.equal(circuit.press(store, "g", "b", "2", 4).player, "a");
    const finished = circuit.press(store, "g", "a", "3", 5);
    assert.deepEqual(finished, {
      phase: "finished",
      won: true,
      moves: 3,
      contributors: 2,
    });
    assert.deepEqual(circuit.status(store, "g", 6), finished);
    assert.equal(
      store.get("SELECT SUM(points) AS n FROM game_scores WHERE chat_id='g'").n,
      2,
    );
    assert.equal(
      store.get("SELECT SUM(points) AS n FROM season_scores WHERE group_id='g'")
        .n,
      2,
    );
    assert.throws(
      () => circuit.press(store, "g", "b", "1", 6),
      /não há circuito em andamento/,
    );
    assert.equal(circuit.status(store, "h", 6).moves, 0);
    assert.equal(circuit.close(store, "g", "a", 7), true);
    assert.equal(
      store.get("SELECT SUM(points) AS n FROM game_scores WHERE chat_id='g'").n,
      2,
    );
  } finally {
    store.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("loss, timeout, inactive turn and host transfer do not grant points", () => {
  const store = new Store(":memory:");
  try {
    start(store, "g", 0);
    assert.throws(() => circuit.skip(store, "g", "a", 120001), /dois minutos/);
    assert.throws(() => circuit.takeHost(store, "g", "b", 120001), /aguarde/);
    assert.equal(circuit.takeHost(store, "g", "b", 120002), "playing");
    assert.throws(
      () => circuit.skip(store, "g", "a", 120002),
      /responsável atual/,
    );
    assert.equal(circuit.skip(store, "g", "b", 120002).player, "b");
    let result;
    for (let i = 0; i < 20; i++)
      result = circuit.press(store, "g", i % 2 ? "a" : "b", "1", 120003 + i);
    assert.deepEqual(result, {
      phase: "finished",
      won: false,
      moves: 20,
      contributors: 0,
    });
    assert.equal(store.get("SELECT COUNT(*) AS n FROM game_scores").n, 0);
    assert.throws(() => circuit.takeHost(store, "g", "a", 240100), /não há/);
    start(store, "h", 0);
    assert.throws(
      () => circuit.status(store, "h", 2 + circuit.TIMEOUT),
      /não há/,
    );
  } finally {
    store.close();
  }
});

test("failed award rolls back the last move, scores and the recoverable room", () => {
  const store = new Store(":memory:");
  try {
    start(store, "g", 0);
    circuit.press(store, "g", "a", "1", 3);
    circuit.press(store, "g", "b", "2", 4);
    const before = circuit.status(store, "g", 5);
    store.db.exec(
      "CREATE TRIGGER fail_circuit BEFORE INSERT ON game_scores BEGIN SELECT RAISE(ABORT,'synthetic'); END",
    );
    assert.throws(() => circuit.press(store, "g", "a", "3", 5), /synthetic/);
    assert.deepEqual(circuit.status(store, "g", 5), before);
    assert.equal(store.get("SELECT COUNT(*) AS n FROM game_scores").n, 0);
    store.db.exec("DROP TRIGGER fail_circuit");
    assert.equal(circuit.press(store, "g", "a", "3", 5).won, true);
    assert.equal(
      store.get("SELECT SUM(points) AS n FROM game_scores WHERE chat_id='g'").n,
      2,
    );
  } finally {
    store.close();
  }
});

test("room capacity, game preferences and group identities are enforced", async () => {
  const store = new Store(":memory:");
  try {
    store.setSetting("global", "antispam", "off");
    const group = "g@g.us",
      owner = "8@c.us",
      actor = "2@c.us";
    circuit.open(store, group, owner);
    for (let i = 1; i <= 7; i++) circuit.join(store, group, `${i}@c.us`);
    assert.throws(
      () => circuit.join(store, group, "9@c.us"),
      /sala está cheia/,
    );
    assert.throws(() => circuit.join(store, group, actor), /já está inscrito/);
    circuit.start(store, group, owner, Date.now(), (n) => n - 1);
    const board = circuit.status(store, group).lights;
    const participants = [owner, actor].map((id) => ({
      id: { _serialized: id },
    }));
    const route = createRouter({
      store,
      registry: buildRegistry(),
      client: {},
      ownerId: owner,
      botId: "99@c.us",
      logger: { info() {}, error() {} },
    });
    async function send(body) {
      const replies = [];
      await route({
        from: group,
        author: actor,
        body,
        getChat: async () => ({ isGroup: true, participants }),
        reply: async (...args) => replies.push(args),
      });
      assert.equal(replies.length, 1);
      return replies[0];
    }
    const status = await send("!circuitoatual");
    assert.match(status[0], /Pessoa da vez/);
    assert.doesNotMatch(status[0], /@8/);
    assert.deepEqual(status[2].mentions, []);
    store.setSetting(group, "feature:Jogos", "off");
    assert.match((await send("!acionarcircuito 1"))[0], /desativad/);
    assert.deepEqual(circuit.status(store, group).lights, board);
    store.setSetting(group, "feature:Jogos", "on");
    assert.match(
      (await send("!acionarcircuito 1 extra"))[0],
      /Use !acionarcircuito/,
    );
    assert.deepEqual(circuit.status(store, group).lights, board);
  } finally {
    store.close();
  }
});

test("lost final response can be recovered after restart without duplicate awards", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "circuit-reply-"));
  const file = path.join(dir, "test.sqlite");
  let store = new Store(file);
  try {
    store.setSetting("global", "antispam", "off");
    const group = "g@g.us",
      a = "1@c.us",
      b = "2@c.us";
    circuit.open(store, group, a);
    circuit.join(store, group, b);
    circuit.start(store, group, a, Date.now(), (n) => n - 1);
    circuit.press(store, group, a, "1");
    circuit.press(store, group, b, "2");
    const participants = [a, b].map((id) => ({ id: { _serialized: id } }));
    const router = () =>
      createRouter({
        store,
        registry: buildRegistry(),
        client: {},
        ownerId: "8@c.us",
        botId: "9@c.us",
        logger: { info() {}, error() {} },
      });
    const replies = [];
    const message = {
      id: { _serialized: "circuit-final" },
      from: group,
      author: a,
      body: "!acionarcircuito 3",
      getChat: async () => ({ isGroup: true, participants }),
      reply: async (text) => {
        replies.push(text);
        if (replies.length === 1) throw new Error("unconfirmed");
      },
    };
    await router()(message);
    assert.match(replies[1], /Não foi possível confirmar/);
    store.close();
    store = new Store(file);
    await router()(message);
    assert.equal(replies.length, 2);
    let recovered;
    await router()({
      ...message,
      id: { _serialized: "circuit-status" },
      body: "!circuitoatual",
      reply: async (text) => {
        recovered = text;
      },
    });
    assert.match(recovered, /apagou em 3 jogada/);
    assert.equal(
      store.get(
        "SELECT SUM(points) AS n FROM game_scores WHERE chat_id=?",
        group,
      ).n,
      2,
    );
  } finally {
    store.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
