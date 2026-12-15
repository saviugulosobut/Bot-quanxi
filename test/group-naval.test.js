"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"),
  os = require("node:os"),
  path = require("node:path");
const { Store } = require("../src/database/store");
const { buildRegistry } = require("../src/core/build-registry");
const { createRouter } = require("../src/core/router");
const naval = require("../src/systems/group-naval");

test("batalha naval protege navios, alterna turnos, persiste e pontua uma vez", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "quanxi-naval-")),
    file = path.join(dir, "db.sqlite");
  let store = new Store(file);
  try {
    naval.open(store, "g", "a", 0);
    naval.open(store, "h", "x", 0);
    assert.throws(() => naval.start(store, "g", "a", 1), /duas/);
    naval.join(store, "g", "b", 1);
    assert.throws(() => naval.join(store, "g", "b", 1), /inscrito/);
    assert.throws(() => naval.join(store, "g", "c", 1), /cheia/);
    assert.throws(() => naval.start(store, "g", "b", 2), /quem abriu/);
    let game = naval.start(store, "g", "a", 2, (n) => n - 1);
    const code = game.code;
    assert.deepEqual(naval.privateBoard(store, "a", code, 3).ships, [0, 1, 2]);
    assert.throws(
      () => naval.privateBoard(store, "outsider", code, 3),
      /não participa/,
    );
    assert.throws(() => naval.privateBoard(store, "a", "bad", 3), /código/);
    assert.doesNotMatch(JSON.stringify(game), /ships/);
    assert.throws(() => naval.attack(store, "g", "a", "F1", 3), /coordenada/);
    assert.throws(() => naval.attack(store, "g", "b", "A1", 3), /turno/);
    game = naval.attack(store, "g", "a", "a1", 3);
    assert.equal(game.last.hit, true);
    assert.equal(game.player, "b");
    assert.equal(naval.privateBoard(store, "b", code, 4).incoming[0], "hit");
    naval.attack(store, "g", "b", "B1", 4);
    assert.throws(() => naval.attack(store, "g", "a", "A1", 5), /já foi/);
    naval.attack(store, "g", "a", "A2", 5);
    naval.attack(store, "g", "b", "B2", 6);
    const before = naval.status(store, "g", 7);
    store.close();
    store = new Store(file);
    assert.deepEqual(naval.status(store, "g", 7), before);
    assert.equal(naval.status(store, "h", 7).count, 1);
    store.db.exec(
      "CREATE TRIGGER fail_naval_score BEFORE INSERT ON game_scores BEGIN SELECT RAISE(ABORT,'synthetic'); END",
    );
    assert.throws(() => naval.attack(store, "g", "a", "A3", 7), /synthetic/);
    assert.deepEqual(naval.status(store, "g", 7), before);
    store.db.exec("DROP TRIGGER fail_naval_score");
    game = naval.attack(store, "g", "a", "A3", 7);
    assert.equal(game.done, true);
    assert.equal(game.winner, "a");
    assert.equal(
      store.get(
        "SELECT points FROM game_scores WHERE chat_id='g' AND user_id='a'",
      ).points,
      3,
    );
    assert.throws(() => naval.attack(store, "g", "a", "A3", 8), /não há/);
    assert.throws(() => naval.privateBoard(store, "a", code, 8), /não está/);
    const stored = store.get(
      "SELECT state FROM party_sessions WHERE group_id='g' AND kind='batalhanaval'",
    ).state;
    assert.doesNotMatch(stored, /ships/);
    store.close();
    store = new Store(file);
    assert.deepEqual(naval.status(store, "g", 8), game);
    naval.open(store, "g", "new", 9);
    assert.equal(naval.status(store, "g", 9).count, 1);
    assert.equal(
      store.get(
        "SELECT points FROM game_scores WHERE chat_id='g' AND user_id='a'",
      ).points,
      3,
    );
  } finally {
    store.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("expiração, cancelamento e isolamento não concedem pontos", () => {
  const store = new Store(":memory:");
  try {
    naval.open(store, "g", "a", 0);
    naval.join(store, "g", "b", 1);
    naval.start(store, "g", "a", 2, (n) => n - 1);
    assert.throws(() => naval.close(store, "g", "c", 3), /participantes/);
    assert.throws(() => naval.status(store, "h", 3), /não há/);
    assert.throws(() => naval.status(store, "g", 2 + naval.TIMEOUT), /não há/);
    assert.equal(naval.close(store, "g", "b", 3), false);
    assert.equal(store.get("SELECT COUNT(*) AS n FROM game_scores").n, 0);
  } finally {
    store.close();
  }
});

test("roteador impede consulta privada no grupo e não revela navios de outra pessoa", async () => {
  const store = new Store(":memory:"),
    group = "10@g.us",
    ids = ["1@c.us", "2@c.us"];
  try {
    store.setSetting("global", "antispam", "off");
    naval.open(store, group, ids[0]);
    naval.join(store, group, ids[1]);
    const game = naval.start(store, group, ids[0], Date.now(), (n) => n - 1);
    const registry = buildRegistry(),
      replies = [],
      participants = ids.map((id) => ({ id: { _serialized: id } }));
    const route = createRouter({
      store,
      registry,
      client: {},
      ownerId: "8@c.us",
      botId: "9@c.us",
      logger: { info() {}, error() {} },
    });
    async function send(from, author, body) {
      await route({
        from,
        author,
        body,
        getChat: async () => ({
          isGroup: from.endsWith("@g.us"),
          participants,
        }),
        reply: async (text) => {
          replies.push(text);
        },
      });
      return replies.pop();
    }
    assert.match(
      await send(group, ids[0], `!tabuleironaval ${game.code}`),
      /privad/,
    );
    assert.match(
      await send(ids[0], undefined, `!tabuleironaval ${game.code}`),
      /Navios: A1, A2, A3/,
    );
    assert.match(
      await send("3@c.us", undefined, `!tabuleironaval ${game.code}`),
      /não participa/,
    );
    const publicBoard = await send(group, ids[0], "!navalatual");
    assert.doesNotMatch(publicBoard, /Navios:|A1, A2, A3/);
    assert.match(publicBoard, /Ataques de/);
    assert.match(
      await registry.get("menujogos").run({ prefix: "?" }),
      /\?batalhanaval/,
    );
  } finally {
    store.close();
  }
});

test("vitória com resposta perdida é recuperável sem repetir pontos", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "quanxi-naval-recover-"));
  const file = path.join(dir, "db.sqlite"),
    group = "10@g.us",
    ids = ["1@c.us", "2@c.us"];
  let store = new Store(file);
  try {
    store.setSetting("global", "antispam", "off");
    naval.open(store, group, ids[0]);
    naval.join(store, group, ids[1]);
    naval.start(store, group, ids[0], Date.now(), (n) => n - 1);
    for (const [actor, coord] of [
      [ids[0], "A1"],
      [ids[1], "B1"],
      [ids[0], "A2"],
      [ids[1], "B2"],
    ])
      naval.attack(store, group, actor, coord);
    const participants = ids.map((id) => ({ id: { _serialized: id } }));
    const registry = buildRegistry();
    const route = createRouter({
      store,
      registry,
      client: {},
      ownerId: ids[0],
      botId: "9@c.us",
      logger: { info() {}, error() {} },
    });
    let result,
      replies = 0;
    await route({
      from: group,
      author: ids[0],
      body: "!atacarnaval A3",
      getChat: async () => ({ isGroup: true, participants }),
      reply: async (text) => {
        if (replies++ === 0) throw Error("network");
        result = text;
      },
    });
    assert.match(result, /Não foi possível confirmar/);
    store.close();
    store = new Store(file);
    assert.equal(naval.status(store, group).winner, ids[0]);
    assert.equal(
      store.get(
        "SELECT points FROM game_scores WHERE chat_id=? AND user_id=?",
        group,
        ids[0],
      ).points,
      3,
    );
    let visible;
    await registry.get("navalatual").run({
      store,
      chatId: group,
      actor: ids[1],
      ownerId: ids[0],
      prefix: "!",
      client: {},
      chat: { isGroup: true, participants },
      message: {
        reply: async (text) => {
          visible = text;
        },
      },
    });
    assert.match(visible, /Jogador 1 encontrou os três navios/);
    assert.doesNotMatch(visible, /@1/);
    assert.equal(naval.close(store, group, ids[1]), true);
    assert.equal(
      store.get(
        "SELECT points FROM game_scores WHERE chat_id=? AND user_id=?",
        group,
        ids[0],
      ).points,
      3,
    );
  } finally {
    store.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
