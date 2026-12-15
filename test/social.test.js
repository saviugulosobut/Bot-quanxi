"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Store } = require("../src/database/store");
const social = require("../src/systems/social");
test("vínculos exigem consentimento, expiram, e ficam isolados por grupo", () => {
  const s = new Store(":memory:");
  social.request(s, "g", "a", "b", "amizade", 0);
  assert.throws(
    () => social.respond(s, "g", "c", "amizade", true, 1),
    /não há/,
  );
  assert.throws(
    () => social.respond(s, "h", "b", "amizade", true, 1),
    /não há/,
  );
  assert.throws(
    () => social.request(s, "g", "c", "b", "amizade", 1),
    /pendente/,
  );
  assert.equal(social.respond(s, "g", "b", "amizade", true, 1), "a");
  assert.throws(
    () => social.request(s, "g", "b", "a", "amizade", 2),
    /já possuem/,
  );
  social.request(s, "g", "a", "c", "rivalidade", 0);
  assert.throws(
    () => social.respond(s, "g", "c", "rivalidade", true, 86400000),
    /não há/,
  );
  social.remove(s, "g", "a", "b", "amizade");
  assert.throws(
    () => social.remove(s, "g", "a", "b", "amizade"),
    /não encontrado/,
  );
  s.close();
});
test("proteção do bot é aplicada por triggers e remove vínculos anteriores", () => {
  const s = new Store(":memory:");
  social.request(s, "g", "a", "bot", "amizade", 0);
  social.respond(s, "g", "bot", "amizade", true, 1);
  s.protect("bot");
  assert.equal(s.all("SELECT * FROM social_links").length, 0);
  assert.throws(
    () => social.request(s, "g", "a", "bot", "amizade", 3),
    /não está disponível/,
  );
  assert.throws(
    () =>
      s.run(
        "INSERT INTO social_links VALUES(?,?,?,?,?)",
        "g",
        "amizade",
        "a",
        "bot",
        4,
      ),
    /protected/,
  );
  assert.throws(
    () =>
      s.run(
        "INSERT INTO social_requests VALUES(?,?,?,?,?)",
        "g",
        "amizade",
        "a",
        "bot",
        4,
      ),
    /protected/,
  );
  s.close();
});

test("histórico social registra aceite e encerramento somente após operações válidas", () => {
  const s = new Store(":memory:");
  social.request(s, "g", "a", "b", "amizade", 10);
  social.respond(s, "g", "b", "amizade", true, 11);
  assert.throws(
    () => social.remove(s, "h", "a", "b", "amizade", 12),
    /não encontrado/,
  );
  social.remove(s, "g", "a", "b", "amizade", 13);
  assert.deepEqual(
    s
      .all("SELECT event,at FROM social_history ORDER BY id")
      .map((x) => [x.event, x.at]),
    [
      ["aceito", 11],
      ["encerrado", 13],
    ],
  );
  social.request(s, "g", "a", "c", "rivalidade", 14);
  social.respond(s, "g", "c", "rivalidade", false, 15);
  assert.equal(s.get("SELECT COUNT(*) AS n FROM social_history").n, 2);
  s.protect("b");
  assert.equal(s.get("SELECT COUNT(*) AS n FROM social_history").n, 0);
  s.close();
});

test("listagem social é pessoal, limitada ao grupo e mascara proprietário e contatos indisponíveis", async () => {
  const { buildRegistry } = require("../src/core/build-registry");
  const s = new Store(":memory:"),
    reg = buildRegistry(),
    g = "g@g.us",
    actor = "222@c.us",
    owner = "111@c.us",
    normal = "333@c.us",
    missing = "444@c.us",
    rawOwner = "999@lid";
  for (const [target, kind] of [
    [owner, "amizade"],
    [normal, "amizade"],
    [missing, "rivalidade"],
  ]) {
    social.request(s, g, actor, target, kind, 10);
    social.respond(s, g, target, kind, true, 11);
  }
  social.request(s, "h@g.us", actor, "555@c.us", "amizade", 10);
  social.respond(s, "h@g.us", "555@c.us", "amizade", true, 11);
  const replies = [];
  const c = {
    store: s,
    actor,
    ownerId: owner,
    chatId: g,
    prefix: "!",
    args: [],
    client: {
      getContactLidAndPhone: async (ids) =>
        ids.map((lid) => ({ lid, pn: owner })),
    },
    chat: {
      participants: [actor, normal, rawOwner].map((id) => ({
        id: { _serialized: id },
      })),
    },
    message: { reply: async (...args) => replies.push(args) },
  };
  await reg.get("vinculos").run(c);
  const [text, , options] = replies[0];
  assert.match(text, /@333/);
  assert.ok(
    !text.includes("111") &&
      !text.includes("999") &&
      !text.includes("444") &&
      !text.includes("555"),
  );
  assert.deepEqual(options.mentions, [normal]);
  const history = await reg.get("historicosocial").run(c);
  assert.equal((history.match(/1970-01-01/g) || []).length, 3);
  assert.ok(
    !history.includes("111") &&
      !history.includes("333") &&
      !history.includes("555"),
  );
  assert.match(
    await reg.get("historicosocial").run({ ...c, actor: "666@c.us" }),
    /Nenhum registro/,
  );
  s.close();
});
