"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Store } = require("../src/database/store");
const { buildRegistry } = require("../src/core/build-registry");
const contract = require("../src/systems/daily-contract");
const { createRouter } = require("../src/core/router");

test("desafio e explicação seguem inglês sem alterar a resposta ou o português", async () => {
  const store = new Store(":memory:");
  try {
    const reg = buildRegistry();
    const en = {
      store,
      actor: "1@c.us",
      prefix: "?",
      args: [],
      language: "en",
    };
    const pt = { ...en, actor: "2@c.us", language: "pt" };
    const english = await reg.get("contrato").run(en);
    assert.doesNotMatch(english, /Scenario in Portuguese/);
    assert.match(english, /QUANXI CONTRACT/);
    const translations = require("../src/content/daily-contract-en");
    const view = contract.today(store, en.actor);
    assert.ok(english.includes(translations[view.index].text));
    assert.ok((await reg.get("contrato").run(pt)).includes(view.scenario.text));
    const result = await reg
      .get("respondercontrato")
      .run({ ...en, args: [view.date, String(view.scenario.answer)] });
    assert.match(result, /Correct: 25 fictional blades/);
    assert.ok(result.includes(translations[view.index].explanation));
    assert.equal(store.user(en.actor).wallet, 25);
    assert.match(await reg.get("contrato").run(en), /Your answer.*recorded/i);
    assert.doesNotMatch(
      await reg.get("contrato").run(pt),
      /resposta registrada/i,
    );
  } finally {
    store.close();
  }
});

test("idioma é escolhido por grupo e a tentativa continua compartilhada", async () => {
  const store = new Store(":memory:");
  try {
    store.setSetting("global", "antispam", "off");
    store.setSetting("en@g.us", "group:language", "en");
    const registry = buildRegistry();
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
    const view = contract.today(store, "1@c.us");
    const translation = require("../src/content/daily-contract-en")[view.index];
    assert.ok((await send("en@g.us", "!contrato")).includes(translation.text));
    assert.ok(
      (await send("pt@g.us", "!contrato")).includes(view.scenario.text),
    );
    assert.match(
      await send("en@g.us", "!ajuda respondercontrato"),
      /one attempt per person/i,
    );
    assert.match(
      await send(
        "en@g.us",
        `!respondercontrato ${view.date} ${view.scenario.answer}`,
      ),
      /Correct: 25 fictional blades/,
    );
    assert.match(
      await send("pt@g.us", "!contrato"),
      /resposta registrada.*correta/i,
    );
    assert.equal(store.user("1@c.us").wallet, 25);
  } finally {
    store.close();
  }
});

test("as quatorze traduções preservam as alternativas corretas", () => {
  const translations = require("../src/content/daily-contract-en");
  const expected = [
    "8",
    "3",
    "09:35",
    "short, long, long",
    "5",
    "4",
    "East",
    "B",
    "13",
    "3",
    "5",
    "8",
    "00:05 the next day",
    "B",
  ];
  assert.equal(translations.length, 14);
  for (let i = 0; i < translations.length; i++) {
    const item = translations[i];
    assert.ok(item.title && item.text && item.explanation);
    assert.equal(item.options.length, 3);
    assert.equal(item.options[contract.SCENARIOS[i].answer - 1], expected[i]);
  }
});
