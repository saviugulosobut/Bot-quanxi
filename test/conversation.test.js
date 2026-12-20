"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Store } = require("../src/database/store");
const { createConversation, sanitize } = require("../src/core/conversation");

const GROUP = "10@g.us";
const BOT = "98@c.us";
const commands = {
  menu: { name: "menu", permission: "livre" },
  tribunal: { name: "tribunal", permission: "grupo" },
  kick: { name: "kick", permission: "admin" },
  restart: { name: "restart", permission: "dono", primary: true },
  caso: { name: "caso", permission: "grupo" },
};
const registry = { get: (n) => commands[n] || null };

function setup(over = {}) {
  const store = new Store(":memory:");
  const replies = [];
  const prompts = [];
  let clock = 1_000_000;
  const talk = createConversation({
    client: {},
    store,
    registry,
    ownerId: "99@c.us",
    botId: BOT,
    botRawId: "98@lid",
    logger: { error() {} },
    now: () => clock,
    available: () => true,
    generate: async (request) => {
      prompts.push(request);
      return over.answer ?? "Talvez. Não faça disso um hábito.";
    },
    ...over.deps,
  });
  const msg = (body, extra = {}) => ({
    body,
    from: GROUP,
    author: "1@c.us",
    id: { _serialized: "m" + Math.random() },
    mentionedIds: [],
    reply: async (t) => replies.push(t),
    ...extra,
  });
  return {
    store,
    replies,
    prompts,
    talk,
    msg,
    tick: (ms) => (clock += ms),
  };
}

test("comando sem prefixo vira !comando; moderação, dono e palavras comuns não", async () => {
  const t = setup();
  try {
    const a = t.msg("menu");
    assert.equal(await t.talk(a), false);
    assert.equal(a.body, "!menu");
    const b = t.msg("tribunal roubou a pizza @3");
    assert.equal(await t.talk(b), false);
    assert.equal(b.body, "!tribunal roubou a pizza @3");
    for (const body of ["kick @3", "restart", "caso", "bom dia pessoal"]) {
      const m = t.msg(body);
      assert.equal(await t.talk(m), false, body);
      assert.equal(m.body, body, body);
    }
    const withPrefix = t.msg("!menu");
    assert.equal(await t.talk(withPrefix), false);
    assert.equal(withPrefix.body, "!menu");
    assert.equal(t.replies.length, 0);
    assert.equal(t.prompts.length, 0);
  } finally {
    t.store.close();
  }
});

test("semprefixo desligado no grupo mantém o prefixo obrigatório", async () => {
  const t = setup();
  try {
    t.store.setSetting(GROUP, "group:noprefix", "off");
    const m = t.msg("menu");
    assert.equal(await t.talk(m), false);
    assert.equal(m.body, "menu");
  } finally {
    t.store.close();
  }
});

test("a Quanxi responde quando chamada pelo nome, marcada ou respondida", async () => {
  const t = setup();
  try {
    assert.equal(await t.talk(t.msg("quanxi, qual a capital da França?")), true);
    assert.equal(t.replies.length, 1);
    assert.match(t.prompts[0].system, /não confiável/i);
    assert.equal(
      t.prompts[0].turns.at(-1).text,
      "Participante: qual a capital da França?",
    );
    t.tick(9000);
    assert.equal(
      await t.talk(t.msg("@98 me ajuda aqui", { mentionedIds: [BOT] })),
      true,
    );
    t.tick(9000);
    assert.equal(
      await t.talk(
        t.msg("e agora?", {
          hasQuotedMsg: true,
          getQuotedMessage: async () => ({ fromMe: true }),
        }),
      ),
      true,
    );
    assert.equal(t.replies.length, 3);
    // memória: o terceiro pedido já carrega as trocas anteriores, alternando papéis
    const roles = t.prompts[2].turns.map((x) => x.role);
    assert.deepEqual(roles, ["user", "model", "user", "model", "user"]);
    // conversa comum no grupo é ignorada
    t.tick(9000);
    assert.equal(await t.talk(t.msg("alguém viu o jogo ontem?")), false);
    assert.equal(t.replies.length, 3);
  } finally {
    t.store.close();
  }
});

test("conversa privada responde sem o nome; limites, desligar e saída sanitizada", async () => {
  const t = setup({
    answer: "Veja https://golpe.example e fale com @5511999999999\n\n\n\nfim",
  });
  try {
    const dm = (body) => t.msg(body, { from: "1@c.us", author: undefined });
    assert.equal(await t.talk(dm("oi, tudo bem?")), true);
    assert.doesNotMatch(t.replies[0], /http|@/);
    assert.doesNotMatch(t.replies[0], /\n{3,}/);
    // limite por pessoa: segunda mensagem em 8s é descartada em silêncio
    assert.equal(await t.talk(dm("e então?")), true);
    assert.equal(t.replies.length, 1);
    t.tick(9000);
    t.store.setSetting("global", "talk", "off");
    assert.equal(await t.talk(dm("voltou?")), false);
    t.store.setSetting("global", "talk", "on");
    t.store.setSetting(GROUP, "group:talk", "off");
    assert.equal(await t.talk(t.msg("quanxi oi")), false);
    assert.equal(t.replies.length, 1);
  } finally {
    t.store.close();
  }
});

test("usuário banido, falta de chave e falha da IA não derrubam o roteamento", async () => {
  const banned = setup();
  try {
    banned.store.user("1@c.us");
    banned.store.run("UPDATE users SET banned=1 WHERE id=?", "1@c.us");
    assert.equal(await banned.talk(banned.msg("quanxi oi")), false);
  } finally {
    banned.store.close();
  }
  const nokey = setup({ deps: { available: () => false } });
  try {
    assert.equal(await nokey.talk(nokey.msg("quanxi oi")), false);
  } finally {
    nokey.store.close();
  }
  const failing = setup({
    deps: {
      generate: async () => {
        throw Object.assign(new Error("x"), { code: "TIMEOUT" });
      },
    },
  });
  try {
    assert.equal(await failing.talk(failing.msg("quanxi oi")), true);
    assert.equal(failing.replies.length, 1);
    failing.tick(9000);
    assert.equal(await failing.talk(failing.msg("quanxi oi de novo")), true);
    assert.equal(failing.replies.length, 1); // aviso limitado a 1 a cada 10 min
  } finally {
    failing.store.close();
  }
  assert.equal(sanitize("a\u202eb https://x.y @z"), "ab z");
});
