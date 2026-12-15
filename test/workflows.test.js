"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Store } = require("../src/database/store");
const { createRouter } = require("../src/core/router");
const { buildRegistry } = require("../src/core/build-registry");
function harness() {
  const store = new Store(":memory:"),
    registry = buildRegistry();
  let clock = Date.now(),
    serial = 0;
  const participants = ["1@c.us", "2@c.us", "3@c.us", "4@c.us"].map(
    (id, i) => ({ id: { _serialized: id }, isAdmin: i === 0 }),
  );
  const chat = { isGroup: true, participants };
  const route = createRouter({
    store,
    registry,
    client: {},
    ownerId: "1@c.us",
    botId: "9@c.us",
    now: () => (clock += 10000),
    logger: { info() {}, error() {} },
  });
  async function send(actor, body, { group = "g@g.us", mentions = [] } = {}) {
    const replies = [];
    await route({
      id: { _serialized: "m" + ++serial },
      from: group,
      author: group.endsWith("@g.us") ? actor : undefined,
      body,
      mentionedIds: mentions,
      getChat: async () =>
        group.endsWith("@g.us") ? chat : { isGroup: false },
      reply: async (...args) => replies.push(args[0]),
    });
    return replies;
  }
  return { store, send };
}
test("fluxo de mercado via roteador respeita permissão e desativação do grupo", async () => {
  const { store, send } = harness();
  store.user("2@c.us");
  store.run("INSERT INTO inventory VALUES(?,?,?)", "2@c.us", "pocao", 2);
  store.user("3@c.us");
  store.run("UPDATE users SET wallet=100 WHERE id=?", "3@c.us");
  assert.match(
    (await send("2@c.us", "!anunciar pocao 2 100 1"))[0],
    /Anúncio #1/,
  );
  assert.match(
    (await send("3@c.us", "!comprarmercado 1"))[0],
    /Compra concluída/,
  );
  assert.equal(store.user("2@c.us").wallet, 95);
  assert.equal(store.user("3@c.us").wallet, 0);
  assert.match(
    (await send("1@c.us", "!configgrupo sistema economia off"))[0],
    /salva/,
  );
  assert.match((await send("2@c.us", "!saldo"))[0], /desativado/);
  assert.match(
    (await send("2@c.us", "!saldo", { group: "outro@g.us" }))[0],
    /Carteira/,
  );
  store.close();
});
test("partida de impostor só revela papel por privado ao participante", async () => {
  const { store, send } = harness();
  const text = (await send("1@c.us", "!impostor"))[0];
  const code = /Código para consulta privada do papel: ([a-f0-9]{12})/.exec(
    text,
  )[1];
  await send("2@c.us", "!entrarjogo impostor");
  await send("3@c.us", "!entrarjogo impostor");
  assert.match(
    (await send("1@c.us", "!iniciarjogo impostor"))[0],
    /Partida iniciada/,
  );
  assert.match(
    (await send("2@c.us", "!papeljogo " + code))[0],
    /conversa privada/,
  );
  assert.match(
    (await send("4@c.us", "!papeljogo " + code, { group: "4@c.us" }))[0],
    /não participa/,
  );
  assert.match(
    (await send("2@c.us", "!papeljogo " + code, { group: "2@c.us" }))[0],
    /Seu papel/,
  );
  assert.match(
    (await send("2@c.us", "!votar @3", { mentions: ["3@c.us"] }))[0],
    /escolha é visível no grupo/,
  );
  store.close();
});
