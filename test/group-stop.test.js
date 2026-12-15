"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Store } = require("../src/database/store");
const stop = require("../src/systems/group-stop");

test("Stop exige inscrição, valida lista, premia palavras únicas e liquida uma vez", () => {
  const s = new Store(":memory:");
  stop.open(s, "g", "a", 0);
  stop.join(s, "g", "b", 1);
  stop.join(s, "g", "c", 1);
  const round = stop.start(s, "g", "a", 2, () => 0);
  assert.equal(round.letter, "a");
  assert.throws(
    () => stop.submit(s, "fora", round.code, ["abelha", "amora", "azul"], 3),
    /não participa/,
  );
  assert.throws(
    () => stop.submit(s, "a", round.code, ["abelha", "banana", "azul"], 3),
    /fora da lista/,
  );
  assert.deepEqual(
    stop.submit(s, "a", round.code, ["Abelha", "AMORA", "AZUL"], 4),
    { remaining: 2 },
  );
  assert.throws(
    () => stop.submit(s, "a", round.code, ["anta", "amora", "azul"], 5),
    /já enviou/,
  );
  stop.submit(s, "b", round.code, ["abelha", "abacate", "amarelo"], 5);
  assert.throws(() => stop.finish(s, "g", "b", 6), /quem abriu/);
  const result = stop.finish(s, "g", "a", 6);
  assert.deepEqual(
    result.results.map((x) => [x.id, x.points]),
    [
      ["a", 5],
      ["b", 5],
    ],
  );
  assert.equal(
    s.get(
      "SELECT points FROM game_scores WHERE chat_id=? AND user_id=?",
      "g",
      "a",
    ).points,
    5,
  );
  assert.equal(
    s.get(
      "SELECT points FROM game_scores WHERE chat_id=? AND user_id=?",
      "g",
      "b",
    ).points,
    5,
  );
  assert.equal(
    s.get(
      "SELECT points FROM game_scores WHERE chat_id=? AND user_id=?",
      "g",
      "c",
    ),
    undefined,
  );
  assert.throws(() => stop.finish(s, "g", "a", 7), /não há/);
  s.close();
});

test("Stop isola grupos, expira e permite participantes finalizarem quando todos responderam", () => {
  const s = new Store(":memory:");
  stop.open(s, "g", "a", 0);
  stop.join(s, "g", "b", 1);
  stop.open(s, "h", "c", 0);
  stop.join(s, "h", "d", 1);
  const a = stop.start(s, "g", "a", 2, () => 0),
    b = stop.start(s, "h", "c", 2, () => 1);
  assert.notEqual(a.code, b.code);
  assert.throws(
    () => stop.submit(s, "a", b.code, ["macaco", "manga", "marrom"], 3),
    /não participa/,
  );
  stop.submit(s, "a", a.code, ["anta", "amora", "azul"], 3);
  stop.submit(s, "b", a.code, ["arara", "acerola", "anil"], 3);
  assert.equal(stop.finish(s, "g", "b", 4).results.length, 2);
  assert.throws(
    () =>
      stop.submit(
        s,
        "c",
        b.code,
        ["macaco", "manga", "marrom"],
        stop.TIMEOUT + 3,
      ),
    /expirada/,
  );
  assert.equal(
    s.get("SELECT COUNT(*) AS n FROM game_scores WHERE chat_id=?", "h").n,
    0,
  );
  s.close();
});

test("Stop e impostor informam o prefixo privado correto e protegem identidades", async () => {
  const { buildRegistry } = require("../src/core/build-registry");
  const { createRouter } = require("../src/core/router");
  const s = new Store(":memory:"),
    reg = buildRegistry(),
    owner = "1@c.us",
    group = "g@g.us";
  s.setSetting(group, "group:prefix", "?");
  s.setSetting("global", "antispam", "off");
  const participants = [owner, "2@c.us", "3@c.us"].map((id) => ({
    id: { _serialized: id },
  }));
  const route = createRouter({
    store: s,
    registry: reg,
    client: {},
    ownerId: owner,
    botId: "9@c.us",
    logger: { info() {}, error() {} },
  });
  const send = async (actor, isGroup, body) => {
    const replies = [];
    await route({
      from: isGroup ? group : actor,
      author: isGroup ? actor : undefined,
      body,
      mentionedIds: [],
      getChat: async () => ({ isGroup, participants }),
      reply: async (...args) => replies.push(args),
    });
    return replies;
  };
  await send(owner, true, "?stopgrupo");
  await send("2@c.us", true, "?entrarstop");
  const notice = (await send(owner, true, "?iniciarstop"))[0][0];
  const parsed = /letra ([A-Z])[\s\S]*!responderstop ([a-f0-9]{12})/.exec(
    notice,
  );
  assert.ok(parsed, "a mensagem deve informar letra e código privado");
  const [, letter, code] = parsed;
  assert.ok(Object.hasOwn(stop.DICTIONARY, letter.toLowerCase()));
  assert.match(notice, /\?stoplista/);
  assert.match(
    (await send(owner, true, `?responderstop ${code} | x | y | z`))[0][0],
    /conversa privada/,
  );
  const list = stop.DICTIONARY[letter.toLowerCase()];
  for (const [i, user] of [owner, "2@c.us"].entries()) {
    const reply = await send(
      user,
      false,
      `!responderstop ${code} | ${list.animal[i]} | ${list.fruta[i]} | ${list.cor[i]}`,
    );
    assert.match(reply[0][0], /registradas/);
  }
  const final = (await send("2@c.us", true, "?finalizarstop"))[0];
  assert.match(final[0], /STOP/);
  assert.ok(!final[0].includes("@1"));
  assert.deepEqual(final[2].mentions, ["2@c.us"]);
  await send(owner, true, "?impostor");
  await send("2@c.us", true, "?entrarjogo impostor");
  await send("3@c.us", true, "?entrarjogo impostor");
  assert.match(
    (await send(owner, true, "?iniciarjogo impostor"))[0][0],
    /!papeljogo/,
  );
  s.close();
});
