"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Store } = require("../src/database/store");
const games = require("../src/systems/games");
const { TIMEOUT } = require("../src/systems/game-sessions");
const { buildRegistry } = require("../src/core/build-registry");
const { createRouter } = require("../src/core/router");
const fixed = (min, max) => (max === undefined ? 0 : min);

test("perguntas e dicas são recuperadas sem revelar a resposta e consulta renova prazo", () => {
  const s = new Store(":memory:"),
    now = 1_000_000;
  try {
    for (const kind of [
      "quiz",
      "palavra",
      "detetive",
      "stop",
      "matematica",
      "anagrama",
    ]) {
      const prompt = games.start(s, "g", "a", kind, fixed, now);
      assert.equal(games.status(s, "g", "a", kind, now).prompt, prompt, kind);
    }
    games.start(s, "g", "a", "forca", fixed, now);
    games.answer(s, "g", "a", "forca", "e", now);
    const hangman = games.status(s, "g", "a", "forca", now);
    assert.match(hangman.prompt, /Letras usadas: e/);
    assert.doesNotMatch(hangman.prompt, /espada/);
    games.start(s, "g", "a", "adivinhar", fixed, now);
    games.answer(s, "g", "a", "adivinhar", "2", now);
    assert.equal(
      games.status(s, "g", "a", "adivinhar", now).lastHint,
      "Menor.",
    );
    const state = games.status(s, "g", "a", "quiz", now + TIMEOUT - 1);
    assert.equal(state.prompt, "Quanto é 7 vezes 8?");
    assert.doesNotMatch(state.prompt, /56/);
    assert.match(
      games.answer(s, "g", "a", "quiz", "56", now + TIMEOUT + 1),
      /Acertou/,
    );
    assert.throws(
      () => games.status(s, "g", "b", "palavra", now),
      /não existe sessão/,
    );
    assert.throws(
      () => games.status(s, "h", "a", "palavra", now),
      /não existe sessão/,
    );
  } finally {
    s.close();
  }
});

test("sessões antigas recuperáveis mantêm pergunta e matemática antiga não perde resposta", () => {
  const s = new Store(":memory:"),
    now = 1_000_000;
  try {
    for (const [kind, state] of [
      ["quiz", { answer: "marte", remaining: 2 }],
      ["palavra", { answer: "espada", remaining: 3 }],
      ["detetive", { answer: "eva", remaining: 2 }],
      [
        "stop",
        {
          answer: "gato, girafa, ganso, golfinho, gorila",
          valid: ["gato", "girafa", "ganso", "golfinho", "gorila"],
          remaining: 2,
        },
      ],
      ["matematica", { answer: "17", remaining: 2 }],
    ])
      s.run(
        "INSERT INTO game_sessions VALUES(?,?,?,?)",
        "g",
        "a",
        kind,
        JSON.stringify(state),
      );
    assert.match(
      games.status(s, "g", "a", "quiz", now).prompt,
      /planeta vermelho/,
    );
    assert.match(
      games.status(s, "g", "a", "palavra", now).prompt,
      /arma de metal/,
    );
    assert.match(
      games.status(s, "g", "a", "detetive", now).prompt,
      /chave de Lia/,
    );
    assert.match(games.status(s, "g", "a", "stop", now).prompt, /animal.*G/);
    assert.equal(games.status(s, "g", "a", "matematica", now).prompt, null);
    assert.match(games.answer(s, "g", "a", "matematica", "17", now), /Acertou/);
  } finally {
    s.close();
  }
});

test("comando recupera a pergunta na conversa sem revelar resultado ou permitir acesso de outra pessoa", async () => {
  const s = new Store(":memory:"),
    registry = buildRegistry(),
    replies = [];
  s.setSetting("global", "antispam", "off");
  games.start(s, "g@g.us", "1@c.us", "quiz", fixed);
  const route = createRouter({
    store: s,
    registry,
    client: {},
    ownerId: "8@c.us",
    botId: "9@c.us",
    logger: { info() {}, error() {} },
  });
  const send = (actor, body) =>
    route({
      from: "g@g.us",
      author: actor,
      body,
      getChat: async () => ({ isGroup: true, participants: [] }),
      reply: async (text) => replies.push(text),
    });
  try {
    await send("1@c.us", "!jogoatual quiz");
    assert.match(replies.at(-1), /Quanto é 7 vezes 8/);
    assert.doesNotMatch(replies.at(-1), /56/);
    await send("2@c.us", "!jogoatual quiz");
    assert.match(replies.at(-1), /não existe sessão/);
    assert.match(
      await registry.get("menujogos").run({ prefix: "!" }),
      /!jogoatual/,
    );
  } finally {
    s.close();
  }
});
