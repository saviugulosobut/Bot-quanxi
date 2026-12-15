"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Store } = require("../src/database/store");
const { buildRegistry } = require("../src/core/build-registry");
const { createRouter } = require("../src/core/router");

test("erro na aceitação e na retirada não vaza dados e preserva o pedido", async () => {
  const s = new Store(":memory:"),
    sender = "1@c.us",
    recipient = "2@c.us",
    group = "g@g.us";
  s.setSetting("global", "antispam", "off");
  const route = createRouter({
    store: s,
    registry: buildRegistry(),
    client: {},
    ownerId: "8@c.us",
    botId: "9@c.us",
    logger: { info() {}, error() {} },
  });
  const send = async (actor, body) => {
    let response;
    await route({
      from: group,
      author: actor,
      body,
      getChat: async () => ({ isGroup: true, participants: [] }),
      reply: async (text) => {
        response = text;
      },
    });
    return response;
  };
  try {
    assert.match(await send(recipient, "!aceitar"), /não tem pedido pendente/);
    assert.match(
      await send(sender, "!retirarpedido tipoerrado"),
      /escolha casamento/,
    );
    s.propose(group, sender, recipient);
    s.db.exec(
      "CREATE TRIGGER fail_marriage BEFORE INSERT ON relationship_history BEGIN SELECT RAISE(ABORT,'private relation detail'); END",
    );
    const acceptance = await send(recipient, "!aceitar");
    assert.match(acceptance, /Não foi possível confirmar o resultado/);
    assert.doesNotMatch(acceptance, /private relation detail/);
    assert.equal(s.get("SELECT COUNT(*) AS n FROM relationships").n, 0);
    assert.equal(s.get("SELECT COUNT(*) AS n FROM proposals").n, 1);
    s.db.exec("DROP TRIGGER fail_marriage");
    s.db.exec(
      "CREATE TRIGGER fail_withdraw BEFORE DELETE ON proposals BEGIN SELECT RAISE(ABORT,'private relation detail'); END",
    );
    const withdrawal = await send(sender, "!retirarpedido casamento");
    assert.match(withdrawal, /Não foi possível confirmar o resultado/);
    assert.doesNotMatch(withdrawal, /private relation detail/);
    assert.equal(s.get("SELECT COUNT(*) AS n FROM proposals").n, 1);
    s.db.exec("DROP TRIGGER fail_withdraw");
    assert.match(
      await send(recipient, "!aceitar"),
      /Casamento fictício registrado/,
    );
    assert.equal(s.get("SELECT COUNT(*) AS n FROM relationships").n, 1);
  } finally {
    s.close();
  }
});
