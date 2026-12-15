"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Store } = require("../src/database/store");
const { buildRegistry } = require("../src/core/build-registry");
const { createRouter } = require("../src/core/router");

test("economia recusa argumentos ou menções ambíguos antes de movimentar saldo e itens", async () => {
  const store = new Store(":memory:");
  try {
    store.setSetting("global", "antispam", "off");
    for (const id of ["1@c.us", "2@c.us", "3@c.us"]) store.user(id);
    store.run("UPDATE users SET wallet=200 WHERE id=?", "1@c.us");
    const participants = ["1@c.us", "2@c.us", "3@c.us"].map((id) => ({
      id: { _serialized: id },
    }));
    const route = createRouter({
      store,
      registry: buildRegistry(),
      client: {},
      ownerId: "8@c.us",
      botId: "9@c.us",
      logger: { info() {}, error() {} },
    });
    async function send(body, mentions = []) {
      let response;
      await route({
        from: "g@g.us",
        author: "1@c.us",
        body,
        mentionedIds: mentions,
        getChat: async () => ({ isGroup: true, participants }),
        reply: async (text) => {
          response = text;
        },
      });
      return response;
    }
    assert.match(await send("!depositar 20 extra"), /Use !depositar valor/);
    assert.equal(store.user("1@c.us").wallet, 200);
    assert.match(await send("!depositar 20"), /Carteira: 200 → 180/);
    assert.match(await send("!sacar 10 extra"), /Use !sacar valor/);
    assert.equal(store.user("1@c.us").bank, 20);
    assert.match(await send("!sacar 10"), /Banco: 20 → 10/);
    assert.match(await send("!comprar pocao 1 extra"), /Use !comprar/);
    assert.equal(store.user("1@c.us").wallet, 190);
    assert.match(await send("!comprar pocao 2"), /Compra concluída/);
    assert.match(await send("!vender pocao 1 extra"), /Use !vender/);
    assert.equal(
      store.get(
        "SELECT quantity FROM inventory WHERE user_id=? AND item='pocao'",
        "1@c.us",
      ).quantity,
      2,
    );
    assert.match(await send("!vender pocao 1"), /Venda concluída/);
    assert.match(await send("!apostar 10 extra"), /Use !apostar valor/);
    assert.equal(store.user("1@c.us").wallet, 100);
    assert.match(
      await send("!transferir @2 @3 10", ["2@c.us", "3@c.us"]),
      /apenas uma pessoa/,
    );
    assert.match(
      await send("!transferir @2 10 extra 20", ["2@c.us"]),
      /apenas uma pessoa/,
    );
    assert.equal(store.user("2@c.us").wallet, 0);
    assert.match(
      await send("!transferir @2 10", ["2@c.us"]),
      /Entrega concluída/,
    );
    assert.equal(store.user("2@c.us").wallet, 10);
    assert.match(
      await send("!presentear @2 @3 pocao", ["2@c.us", "3@c.us"]),
      /pessoa verificável/,
    );
    assert.match(
      await send("!presentear @2 pocao 1 extra", ["2@c.us"]),
      /Use !presentear/,
    );
    assert.equal(
      store.get(
        "SELECT quantity FROM inventory WHERE user_id=? AND item='pocao'",
        "1@c.us",
      ).quantity,
      1,
    );
    assert.match(
      await send("!presentear @2 pocao", ["2@c.us"]),
      /recebeu 1× Poção/,
    );
    assert.equal(
      store.get(
        "SELECT quantity FROM inventory WHERE user_id=? AND item='pocao'",
        "2@c.us",
      ).quantity,
      1,
    );
    assert.match(
      await send("!roubar @2 @3", ["2@c.us", "3@c.us"]),
      /pessoa verificável/,
    );
    assert.equal(
      store.get(
        "SELECT COUNT(*) AS n FROM cooldowns WHERE user_id=? AND action='roubar'",
        "1@c.us",
      ).n,
      0,
    );
  } finally {
    store.close();
  }
});

test("emprego, investimento e resgate não executam com argumentos extras", async () => {
  const store = new Store(":memory:"),
    actor = "1@c.us",
    group = "g@g.us";
  try {
    store.setSetting("global", "antispam", "off");
    store.setSetting(group, "group:prefix", "?");
    store.user(actor);
    store.run("UPDATE users SET bank=500 WHERE id=?", actor);
    const route = createRouter({
      store,
      registry: buildRegistry(),
      client: {},
      ownerId: "8@c.us",
      botId: "9@c.us",
      logger: { info() {}, error() {} },
    });
    async function send(body) {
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
    }
    assert.match(await send("?emprego oficina arquivo"), /Use \?emprego/);
    assert.equal(store.setting(actor, "job"), "");
    assert.match(await send("?emprego oficina"), /Função assumida/);
    assert.equal(store.setting(actor, "job"), "oficina");
    assert.match(await send("?investir 200 300"), /Use \?investir 100/);
    assert.equal(store.user(actor).bank, 500);
    assert.equal(store.get("SELECT COUNT(*) AS n FROM investments").n, 0);
    assert.match(await send("?investir 200"), /200 lâminas/);
    assert.equal(store.user(actor).bank, 300);
    store.run(
      "UPDATE investments SET maturity=? WHERE user_id=?",
      Date.now() - 1,
      actor,
    );
    assert.match(await send("?resgatar tudo"), /Use \?resgatar/);
    assert.equal(store.user(actor).bank, 300);
    assert.equal(store.get("SELECT COUNT(*) AS n FROM investments").n, 1);
    assert.match(await send("?resgatar"), /rendimento: \+4/);
    assert.equal(store.user(actor).bank, 504);
  } finally {
    store.close();
  }
});
