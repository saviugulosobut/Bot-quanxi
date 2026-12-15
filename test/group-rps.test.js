"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"),
  os = require("node:os"),
  path = require("node:path");
const { Store } = require("../src/database/store");
const game = require("../src/systems/group-rps");
const { buildRegistry } = require("../src/core/build-registry");
const { createRouter } = require("../src/core/router");
const a = "1@c.us",
  b = "2@c.us",
  outsider = "3@c.us",
  group = "g@g.us";

test("jokenpô exige aceite e escolhas privadas, isola partidas e pontua uma vez", () => {
  const s = new Store(":memory:"),
    now = 100000;
  try {
    s.protect("9@c.us");
    assert.throws(() => game.open(s, group, a, a, now), /outra pessoa/);
    assert.throws(() => game.open(s, group, a, "9@c.us", now), /não participa/);
    game.open(s, group, a, b, now);
    game.open(s, "h@g.us", a, outsider, now);
    assert.throws(() => game.open(s, group, a, outsider, now), /já há/);
    assert.throws(() => game.accept(s, group, outsider, now), /convidada/);
    const code = game.accept(s, group, b, now);
    assert.match(code, /^[0-9a-f]{12}$/);
    assert.throws(
      () => game.submit(s, outsider, code, "pedra", now),
      /não participa/,
    );
    assert.throws(() => game.submit(s, a, code, "lagarto", now), /escolha/);
    assert.equal(game.submit(s, a, code, "pedra", now).complete, false);
    const pending = game.status(s, group, now);
    assert.equal(pending.submitted, 1);
    assert.equal(Object.hasOwn(pending, "choices"), false);
    assert.throws(
      () => game.submit(s, a, code, "papel", now),
      /já foi registrada/,
    );
    assert.throws(() => game.close(s, group, outsider, now), /participantes/);
    assert.equal(game.submit(s, b, code, "tesoura", now).complete, true);
    const finished = game.status(s, group, now);
    assert.deepEqual(finished.choices, ["pedra", "tesoura"]);
    assert.equal(finished.winner, a);
    assert.equal(
      s.get(
        "SELECT points FROM game_scores WHERE chat_id=? AND user_id=?",
        group,
        a,
      ).points,
      1,
    );
    assert.throws(
      () => game.submit(s, b, code, "tesoura", now),
      /não está recebendo/,
    );
    assert.equal(
      s.get(
        "SELECT points FROM game_scores WHERE chat_id=? AND user_id=?",
        group,
        a,
      ).points,
      1,
    );
    assert.equal(game.status(s, "h@g.us", now).phase, "invited");
    assert.equal(game.close(s, group, b, now), "finished");
    assert.equal(
      s.get(
        "SELECT points FROM game_scores WHERE chat_id=? AND user_id=?",
        group,
        a,
      ).points,
      1,
    );
  } finally {
    s.close();
  }
});

test("jogadas sobrevivem ao reinício, empate não pontua e sessão expira", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "quanxi-rps-")),
    file = path.join(dir, "db.sqlite"),
    now = 100000;
  try {
    let s = new Store(file);
    game.open(s, group, a, b, now);
    const code = game.accept(s, group, b, now);
    game.submit(s, a, code, "papel", now);
    s.close();
    s = new Store(file);
    assert.equal(game.status(s, group, now).submitted, 1);
    game.submit(s, b, code, "papel", now);
    assert.equal(game.status(s, group, now).winner, null);
    assert.equal(s.get("SELECT COUNT(*) AS n FROM game_scores").n, 0);
    assert.throws(() => game.status(s, group, now + game.TIMEOUT), /não há/);
    game.open(s, group, a, b, now + game.TIMEOUT);
    assert.equal(game.status(s, group, now + game.TIMEOUT).phase, "invited");
    s.close();
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("identidade protegida depois do convite não pode ingressar nem pontuar", () => {
  const s = new Store(":memory:"),
    now = 100000;
  try {
    game.open(s, group, a, b, now);
    s.protect(b);
    assert.throws(() => game.accept(s, group, b, now), /não participa/);
    assert.equal(s.get("SELECT COUNT(*) AS n FROM game_scores").n, 0);
    game.close(s, group, a, now);
  } finally {
    s.close();
  }
});

test("fluxo do grupo e privado usa prefixos corretos e mostra resultado só após as duas escolhas", async () => {
  const s = new Store(":memory:");
  s.setSetting("global", "antispam", "off");
  s.setSetting(group, "group:prefix", "?");
  s.protect("9@c.us");
  const replies = [];
  const registry = buildRegistry();
  const route = createRouter({
    store: s,
    registry,
    client: {},
    ownerId: "8@c.us",
    botId: "9@c.us",
    logger: { info() {}, error() {} },
  });
  const participants = [a, b, outsider, "9@c.us"].map((id) => ({
    id: { _serialized: id },
  }));
  const send = async (actor, inGroup, body, mentionedIds = []) => {
    await route({
      from: inGroup ? group : actor,
      author: inGroup ? actor : undefined,
      body,
      mentionedIds,
      getChat: async () => ({ isGroup: inGroup, participants }),
      reply: async (...args) => replies.push(args),
    });
    return replies.at(-1)[0];
  };
  try {
    assert.match(
      await send(a, true, "?desafiarpedra @2", [b]),
      /convite de jokenpô/,
    );
    assert.match(
      await send(outsider, true, "?aceitarpedra"),
      /pessoa convidada/,
    );
    const accepted = await send(b, true, "?aceitarpedra");
    const code = accepted.match(/!jogarpedra ([a-f0-9]{12})/)[1];
    assert.match(accepted, /\?pedraatual/);
    assert.match(
      await send(a, true, `?jogarpedra ${code} pedra`),
      /conversa privada/,
    );
    assert.match(
      await send(outsider, false, `!jogarpedra ${code} pedra`),
      /não participa/,
    );
    assert.match(
      await send(a, false, `!jogarpedra ${code} pedra`),
      /continua privada/,
    );
    const pending = await send(a, true, "?pedraatual");
    assert.match(pending, /1\/2/);
    assert.doesNotMatch(pending, /@1: pedra/);
    assert.match(
      await send(b, false, `!jogarpedra ${code} tesoura`),
      /\?pedraatual/,
    );
    const result = await send(a, true, "?pedraatual");
    assert.match(result, /@1: pedra/);
    assert.match(result, /@2: tesoura/);
    assert.match(result, /@1 venceu e recebeu 1 ponto/);
    assert.match(
      await registry.get("menujogos").run({ prefix: "!" }),
      /!desafiarpedra/,
    );
  } finally {
    s.close();
  }
});

test("resultado oculta o proprietário e menciona somente participante confirmado", async () => {
  const s = new Store(":memory:"),
    owner = "8@c.us";
  s.setSetting("global", "antispam", "off");
  const now = Date.now();
  try {
    game.open(s, group, owner, b, now);
    const code = game.accept(s, group, b, now);
    game.submit(s, owner, code, "papel", now);
    game.submit(s, b, code, "pedra", now);
    const replies = [];
    const route = createRouter({
      store: s,
      registry: buildRegistry(),
      client: {},
      ownerId: owner,
      botId: "9@c.us",
      logger: { info() {}, error() {} },
    });
    await route({
      from: group,
      author: b,
      body: "!pedraatual",
      getChat: async () => ({
        isGroup: true,
        participants: [owner, b].map((id) => ({ id: { _serialized: id } })),
      }),
      reply: async (...args) => replies.push(args),
    });
    assert.doesNotMatch(replies[0][0], /@8/);
    assert.match(replies[0][0], /@2: pedra/);
    assert.equal(replies[0][2], undefined);
  } finally {
    s.close();
  }
});

test("partida vencida pode reabrir mesmo com grande fila de sessões expiradas", () => {
  const s = new Store(":memory:"),
    now = 2_000_000;
  try {
    for (let i = 0; i < 140; i++)
      s.run(
        "INSERT INTO party_sessions VALUES(?,?,?,?,?)",
        `old${i}@g.us`,
        "jokenpogrupo",
        i.toString(16).padStart(12, "0"),
        "{}",
        now - 1,
      );
    s.run(
      "INSERT INTO party_sessions VALUES(?,?,?,?,?)",
      group,
      "jokenpogrupo",
      "ffffffffffff",
      "{}",
      now - 1,
    );
    game.open(s, group, a, b, now);
    assert.equal(game.status(s, group, now).phase, "invited");
    assert.equal(
      s.get("SELECT COUNT(*) AS n FROM party_sessions WHERE expires<=?", now).n,
      40,
    );
  } finally {
    s.close();
  }
});

test("convite permanece consultável quando o aviso não é confirmado", async () => {
  const s = new Store(":memory:");
  s.setSetting("global", "antispam", "off");
  const responses = [],
    errors = [];
  const route = createRouter({
    store: s,
    registry: buildRegistry(),
    client: {},
    ownerId: "8@c.us",
    botId: "9@c.us",
    logger: {
      info() {},
      error(e) {
        errors.push(e);
      },
    },
  });
  let fail = true;
  const send = (body, mentionedIds = []) =>
    route({
      from: group,
      author: a,
      body,
      mentionedIds,
      getChat: async () => ({
        isGroup: true,
        participants: [a, b].map((id) => ({ id: { _serialized: id } })),
      }),
      reply: async (text) => {
        if (fail) {
          fail = false;
          throw Error("transport");
        }
        responses.push(text);
      },
    });
  try {
    await send("!desafiarpedra @2", [b]);
    assert.match(responses.at(-1), /não foi possível confirmar o resultado/i);
    await send("!pedraatual");
    assert.match(responses.at(-1), /Convite aguardando @2/);
    assert.equal(game.status(s, group).phase, "invited");
    assert.equal(errors.length, 1);
  } finally {
    s.close();
  }
});
