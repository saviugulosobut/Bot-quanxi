"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Store } = require("../src/database/store");
const { buildRegistry } = require("../src/core/build-registry");
const { createRouter } = require("../src/core/router");
const missions = require("../src/systems/missions");
const investment = require("../src/systems/investment");
const market = require("../src/systems/market");

function fixture() {
  const store = new Store(":memory:");
  store.setSetting("global", "antispam", "off");
  const actor = "1@c.us";
  store.user(actor);
  const answers = [];
  const route = createRouter({
    store,
    registry: buildRegistry(),
    client: {},
    ownerId: "8@c.us",
    botId: "9@c.us",
    logger: { info() {}, error() {} },
  });
  const send = async (body) => {
    answers.length = 0;
    await route({
      from: actor,
      body,
      getChat: async () => ({ isGroup: false }),
      reply: async (text) => answers.push(text),
    });
    return answers.at(-1);
  };
  return { store, actor, send };
}

test("resgates e título rejeitam argumentos extras sem alterar o progresso", async () => {
  const { store, actor, send } = fixture();
  try {
    missions.record(store, actor, "work");
    store.run("UPDATE users SET bank=500 WHERE id=?", actor);
    assert.match(await send("!coletarmissao patrulha não"), /Use !coletarmissao nome/);
    assert.match(await send("!resgatarconquista guardiao não"), /Use !resgatarconquista nome/);
    assert.equal(store.user(actor).wallet, 0);
    assert.equal(store.get("SELECT COUNT(*) AS n FROM mission_claims").n, 0);
    assert.equal(store.get("SELECT COUNT(*) AS n FROM achievements").n, 0);
    assert.match(await send("!coletarmissao patrulha"), /25 lâminas/);
    assert.match(await send("!resgatarconquista guardiao"), /30 lâminas/);
    assert.match(await send("!coletarmissao patrulha"), /já resgatada/);
    assert.match(await send("!resgatarconquista guardiao"), /já foi resgatada/);
    assert.equal(store.user(actor).wallet, 55);
    assert.match(await send("!titulo guardiao não"), /Use !titulo nome\|nenhum/);
    assert.notEqual(store.setting(actor, "title"), "guardiao");
    assert.match(await send("!titulo guardiao"), /Guardião do Cofre/);
    assert.match(await send("!titulo nenhum não"), /Use !titulo nome\|nenhum/);
    assert.equal(store.setting(actor, "title"), "guardiao");
    assert.match(await send("!titulo nenhum"), /Título removido/);
    assert.notEqual(store.setting(actor, "title"), "guardiao");
  } finally {
    store.close();
  }
});

test("falhas internas de recompensa não vazam detalhes e revertem missão e conquista", async () => {
  const { store, actor, send } = fixture();
  try {
    assert.match(
      await send("!coletarmissao patrulha"),
      /ainda não foi concluída/,
    );
    assert.match(
      await send("!resgatarconquista guardiao"),
      /ainda não foi alcançada/,
    );
    missions.record(store, actor, "work");
    store.run("UPDATE users SET bank=500 WHERE id=?", actor);
    store.db.exec(
      "CREATE TRIGGER fail_reward BEFORE UPDATE OF wallet ON users BEGIN SELECT RAISE(ABORT,'private database detail'); END",
    );
    for (const command of [
      "!coletarmissao patrulha",
      "!resgatarconquista guardiao",
    ]) {
      const response = await send(command);
      assert.match(response, /Não foi possível confirmar o resultado/);
      assert.doesNotMatch(response, /private database detail/);
    }
    assert.equal(store.user(actor).wallet, 0);
    assert.equal(store.get("SELECT COUNT(*) AS n FROM mission_claims").n, 0);
    assert.equal(store.get("SELECT COUNT(*) AS n FROM achievements").n, 0);
    store.db.exec("DROP TRIGGER fail_reward");
    assert.match(await send("!coletarmissao patrulha"), /25 lâminas/);
    assert.match(await send("!resgatarconquista guardiao"), /30 lâminas/);
    assert.equal(store.user(actor).wallet, 55);
  } finally {
    store.close();
  }
});

test("investimento informa regras esperadas e reverte débito em falha interna", async () => {
  const { store, actor, send } = fixture();
  try {
    assert.match(await send("!investir 5"), /entre 100 e 5\.000/);
    assert.match(await send("!investir 100"), /banco não cobre/);
    store.run("UPDATE users SET bank=1000 WHERE id=?", actor);
    store.db.exec(
      "CREATE TRIGGER fail_invest BEFORE INSERT ON investments BEGIN SELECT RAISE(ABORT,'private database detail'); END",
    );
    const response = await send("!investir 200");
    assert.match(response, /Não foi possível confirmar o resultado/);
    assert.doesNotMatch(response, /private database detail/);
    assert.equal(store.user(actor).bank, 1000);
    assert.equal(store.get("SELECT COUNT(*) AS n FROM investments").n, 0);
    store.db.exec("DROP TRIGGER fail_invest");
    assert.match(await send("!investir 200"), /200 lâminas/);
    assert.equal(store.user(actor).bank, 800);
  } finally {
    store.close();
  }
});

test("falha ao consultar saldo depois do resgate não afirma que o resgate falhou", async () => {
  const { store, actor, send } = fixture();
  try {
    store.run("UPDATE users SET bank=1000 WHERE id=?", actor);
    investment.invest(store, actor, "200", 0);
    const originalUser = store.user.bind(store);
    let calls = 0;
    store.user = (id) => {
      calls++;
      if (calls === 2) throw Error("private read failure");
      return originalUser(id);
    };
    const response = await send("!resgatar");
    store.user = originalUser;
    assert.match(response, /Não foi possível confirmar o resultado/);
    assert.doesNotMatch(response, /private read failure/);
    assert.equal(store.user(actor).bank, 1004);
    assert.equal(store.get("SELECT COUNT(*) AS n FROM investments").n, 0);
    assert.match(await send("!resgatar"), /não tem um investimento ativo/);
    assert.equal(store.user(actor).bank, 1004);
  } finally {
    store.close();
  }
});

test("falha na leitura após depósito não sugere repetir uma transferência concluída", async () => {
  const { store, actor, send } = fixture();
  try {
    store.run("UPDATE users SET wallet=200 WHERE id=?", actor);
    assert.match(await send("!depositar 0"), /valor inteiro positivo/);
    assert.match(await send("!depositar 300"), /Saldo insuficiente/);
    const originalUser = store.user.bind(store);
    let calls = 0;
    store.user = (id) => {
      calls++;
      // Router, pre-action read, and two reads inside transfer run first.
      if (calls === 5) throw Error("private read failure");
      return originalUser(id);
    };
    const response = await send("!depositar 100");
    store.user = originalUser;
    assert.match(response, /Não foi possível confirmar o resultado/);
    assert.doesNotMatch(
      response,
      /valor inteiro positivo|private read failure/,
    );
    assert.equal(store.user(actor).wallet, 100);
    assert.equal(store.user(actor).bank, 100);
  } finally {
    store.close();
  }
});

test("falha no mercado não expõe erro interno e mantém o anúncio e os saldos", async () => {
  const { store, actor } = fixture();
  try {
    store.user("2@c.us");
    store.run("UPDATE users SET wallet=500 WHERE id=?", actor);
    store.run("INSERT INTO inventory VALUES(?,?,?)", "2@c.us", "pocao", 1);
    const id = market.list(
      store,
      "g@g.us",
      "2@c.us",
      "pocao",
      1,
      "sale",
      100,
      1,
    );
    store.db.exec(
      "CREATE TRIGGER fail_market BEFORE INSERT ON market_transactions BEGIN SELECT RAISE(ABORT,'private market detail'); END",
    );
    let response;
    const route = createRouter({
      store,
      registry: buildRegistry(),
      client: {},
      ownerId: "8@c.us",
      botId: "9@c.us",
      logger: { info() {}, error() {} },
    });
    await route({
      from: "g@g.us",
      author: actor,
      body: `!comprarmercado ${id}`,
      getChat: async () => ({ isGroup: true, participants: [] }),
      reply: async (text) => {
        response = text;
      },
    });
    assert.match(response, /Não foi possível confirmar o resultado/);
    assert.doesNotMatch(response, /private market detail/);
    assert.equal(store.user(actor).wallet, 500);
    assert.equal(store.user("2@c.us").wallet, 0);
    assert.equal(
      store.get("SELECT state FROM market_listings WHERE id=?", id).state,
      "open",
    );
  } finally {
    store.close();
  }
});
