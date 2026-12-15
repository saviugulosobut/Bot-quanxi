"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { Store } = require("../src/database/store");
const { buildRegistry } = require("../src/core/build-registry");
const { createRouter } = require("../src/core/router");
const contract = require("../src/systems/daily-contract");

const DAY = 86400000;
const jan = Date.UTC(2026, 0, 15, 12);

test("rotação diária tem quatorze desafios distintos e uma resposta por desafio", () => {
  const store = new Store(":memory:");
  try {
    const seen = new Set();
    const correct = [
      "8",
      "3",
      "09:35",
      "curta, longa, longa",
      "5",
      "4",
      "Leste",
      "B",
      "13",
      "3",
      "5",
      "8",
      "00:05 do dia seguinte",
      "B",
    ];
    for (let i = 0; i < 14; i++) {
      const view = contract.today(store, "a", i * DAY);
      assert.equal(view.date, new Date(i * DAY).toISOString().slice(0, 10));
      assert.equal(view.scenario.options.length, 3);
      assert.equal(new Set(view.scenario.options).size, 3);
      assert.ok([1, 2, 3].includes(view.scenario.answer));
      assert.equal(view.scenario.options[view.scenario.answer - 1], correct[i]);
      assert.equal(view.selected, null);
      seen.add(view.scenario.title);
    }
    assert.equal(seen.size, 14);
    assert.equal(store.get("SELECT COUNT(*) AS n FROM mission_claims").n, 0);
    assert.equal(store.get("SELECT COUNT(*) AS n FROM users").n, 0);
    assert.equal(
      contract.today(store, "a", 14 * DAY).scenario.title,
      contract.today(store, "a", 0).scenario.title,
    );
  } finally {
    store.close();
  }
});

test("a virada de ano UTC cria outro contrato sem aceitar data anterior", () => {
  const store = new Store(":memory:");
  try {
    const before = Date.UTC(2026, 11, 31, 23, 59, 59, 999);
    const first = contract.today(store, "a", before);
    contract.answer(
      store,
      "a",
      first.date,
      String(first.scenario.answer),
      before,
    );
    const next = contract.today(store, "a", before + 1);
    assert.equal(next.date, "2027-01-01");
    assert.equal(next.selected, null);
    assert.throws(
      () => contract.answer(store, "a", first.date, "1", before + 1),
      /data/,
    );
    assert.equal(contract.today(store, "a", before + 1).selected, null);
  } finally {
    store.close();
  }
});

test("resposta é única por pessoa e dia UTC, com data exata e prêmio somente no acerto", () => {
  const store = new Store(":memory:");
  try {
    const current = contract.today(store, "1@c.us", jan);
    assert.throws(
      () => contract.answer(store, "1@c.us", "2026-01-14", "1", jan),
      /data/,
    );
    assert.throws(
      () => contract.answer(store, "1@c.us", current.date, "4", jan),
      /escolha/,
    );
    assert.equal(store.get("SELECT COUNT(*) AS n FROM mission_claims").n, 0);
    const result = contract.answer(
      store,
      "1@c.us",
      current.date,
      String(current.scenario.answer),
      jan,
    );
    assert.equal(result.won, true);
    assert.equal(result.reward, 25);
    assert.equal(store.user("1@c.us").wallet, 25);
    assert.throws(
      () =>
        contract.answer(
          store,
          "1@c.us",
          current.date,
          String(current.scenario.answer),
          jan,
        ),
      /já respondeu/,
    );
    assert.equal(store.user("1@c.us").wallet, 25);
    const next = contract.today(store, "1@c.us", jan + DAY);
    const wrong = (next.scenario.answer % 3) + 1;
    assert.equal(
      contract.answer(store, "1@c.us", next.date, String(wrong), jan + DAY).won,
      false,
    );
    assert.equal(contract.today(store, "1@c.us", jan + DAY).selected, wrong);
    assert.equal(contract.today(store, "1@c.us", jan + DAY).won, false);
    assert.equal(store.user("1@c.us").wallet, 25);
    assert.throws(
      () =>
        contract.answer(
          store,
          "1@c.us",
          next.date,
          String(next.scenario.answer),
          jan + DAY,
        ),
      /já respondeu/,
    );
    assert.equal(contract.today(store, "2@c.us", jan + DAY).selected, null);
  } finally {
    store.close();
  }
});

test("falha ao creditar reverte resposta e permite nova tentativa", () => {
  const store = new Store(":memory:");
  try {
    store.user("1@c.us");
    const view = contract.today(store, "1@c.us", jan);
    store.db.exec(
      "CREATE TRIGGER fail_contract BEFORE UPDATE OF wallet ON users BEGIN SELECT RAISE(ABORT,'synthetic'); END",
    );
    assert.throws(
      () =>
        contract.answer(
          store,
          "1@c.us",
          view.date,
          String(view.scenario.answer),
          jan,
        ),
      /synthetic/,
    );
    assert.equal(contract.today(store, "1@c.us", jan).selected, null);
    assert.equal(store.user("1@c.us").wallet, 0);
    store.db.exec("DROP TRIGGER fail_contract");
    assert.equal(
      contract.answer(
        store,
        "1@c.us",
        view.date,
        String(view.scenario.answer),
        jan,
      ).reward,
      25,
    );
  } finally {
    store.close();
  }
});

test("resultado da tentativa sobrevive a reinício", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "quanxi-contract-"));
  const file = path.join(dir, "db.sqlite");
  let store = new Store(file);
  try {
    const view = contract.today(store, "a", jan);
    contract.answer(store, "a", view.date, String(view.scenario.answer), jan);
    store.close();
    store = new Store(file);
    const recovered = contract.today(store, "a", jan);
    assert.equal(recovered.selected, view.scenario.answer);
    assert.equal(recovered.won, true);
    assert.equal(store.user("a").wallet, 25);
  } finally {
    store.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("resposta perdida pode ser consultada sem repetir o prêmio", async () => {
  const store = new Store(":memory:");
  const actor = "1@c.us";
  try {
    store.setSetting("global", "antispam", "off");
    const registry = buildRegistry();
    const route = createRouter({
      store,
      registry,
      client: {},
      ownerId: "8@c.us",
      botId: "9@c.us",
      logger: { info() {}, error() {} },
    });
    const view = contract.today(store, actor);
    let calls = 0,
      response;
    await route({
      from: actor,
      body: `!respondercontrato ${view.date} ${view.scenario.answer}`,
      getChat: async () => ({ isGroup: false }),
      reply: async (text) => {
        if (calls++ === 0) throw Error("synthetic delivery uncertainty");
        response = text;
      },
    });
    assert.match(response, /Não foi possível confirmar/);
    assert.equal(store.user(actor).wallet, 25);
    await route({
      from: actor,
      body: "!contrato",
      getChat: async () => ({ isGroup: false }),
      reply: async (text) => {
        response = text;
      },
    });
    assert.match(response, /resposta registrada.*correta/i);
    assert.equal(store.user(actor).wallet, 25);
  } finally {
    store.close();
  }
});

test("roteador, ajuda e calendário respeitam bloqueios e resultado pessoal", async () => {
  const store = new Store(":memory:"),
    registry = buildRegistry();
  store.setSetting("global", "antispam", "off");
  const route = createRouter({
    store,
    registry,
    client: {},
    ownerId: "8@c.us",
    botId: "9@c.us",
    logger: { info() {}, error() {} },
  });
  const send = async (group, body) => {
    let response;
    await route({
      from: group,
      author: "1@c.us",
      body,
      getChat: async () => ({ isGroup: true, participants: [] }),
      reply: async (text) => {
        response = text;
      },
    });
    return response;
  };
  try {
    const first = await send("g@g.us", "!contrato");
    const view = contract.today(store, "1@c.us");
    assert.match(first, /CONTRATO.*UTC/);
    assert.doesNotMatch(first, /Resposta correta/);
    assert.match(
      await send(
        "g@g.us",
        `!respondercontrato ${view.date} ${view.scenario.answer} extra`,
      ),
      /Use !respondercontrato/,
    );
    assert.equal(contract.today(store, "1@c.us").selected, null);
    assert.match(
      await send(
        "g@g.us",
        `!respondercontrato ${view.date} ${view.scenario.answer}`,
      ),
      /25 lâminas/,
    );
    assert.match(await send("h@g.us", "!contrato"), /resposta registrada/i);
    assert.match(
      await send(
        "h@g.us",
        `!respondercontrato ${view.date} ${view.scenario.answer}`,
      ),
      /já respondeu/i,
    );
    assert.match(
      await send("g@g.us", "!ajuda respondercontrato"),
      /uma tentativa/i,
    );
    assert.match(
      await send("g@g.us", "!privacidade"),
      /contrato diário guarda por pessoa a data UTC/i,
    );
    assert.match(await send("g@g.us", "!eventos"), /!contrato/);
    store.setSetting("g@g.us", "command:respondercontrato", "off");
    assert.doesNotMatch(await send("g@g.us", "!eventos"), /!contrato/);
    store.setSetting("g@g.us", "command:respondercontrato", "on");
    store.setSetting("g@g.us", "feature:Economia", "off");
    assert.doesNotMatch(await send("g@g.us", "!eventos"), /!contrato/);
    assert.match(await send("g@g.us", "!contrato"), /desativado/i);
  } finally {
    store.close();
  }
});
