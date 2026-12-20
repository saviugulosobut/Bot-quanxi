"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { callName } = require("../src/core/conversation");
const { mainMenu } = require("../src/core/menu-style");
const gemini = require("../src/systems/gemini");

test("chamada pelo nome aceita saudação e vocativo no fim", () => {
  assert.equal(callName("ola quanxi").text, "ola");
  assert.equal(callName("Quanxi, fecha o grupo").order, "fecha o grupo");
  assert.equal(callName("me explica pix, quanxi?").text, "me explica pix");
  assert.equal(callName("oi quanxi, fecha o grupo").order, "fecha o grupo");
  assert.equal(callName("a quanxi é legal"), null);
  assert.equal(callName("oi gente"), null);
});

test("menu principal cabe na legenda e lista os menus", () => {
  const info = require("../src/core/build-registry").menuInfo;
  const text = mainMenu({ prefix: "!", info, commandCount: 400 });
  assert.ok(text.length <= 1024);
  assert.match(text, /!menujogos/);
  assert.match(text, /!menueco/);
});

function fakeFetch(statuses) {
  const calls = [];
  const fn = async (url, init) => {
    calls.push({ url, body: JSON.parse(init.body) });
    const status = statuses.shift() ?? 200;
    const ok = status === 200;
    return {
      ok,
      status,
      text: async () =>
        JSON.stringify(
          ok ? { candidates: [{ content: { parts: [{ text: "oi" }] } }] } : {},
        ),
    };
  };
  return { fn, calls };
}

test("gemini usa modelo atual, thinkingLevel e passa ao próximo em 404", async () => {
  const f = fakeFetch([404, 200]);
  const env = { GEMINI_API_KEY: "k" };
  const out = await gemini.generateText({
    system: "s",
    turns: [{ role: "user", text: "oi" }],
    env,
    fetchImpl: f.fn,
  });
  assert.equal(out, "oi");
  assert.equal(f.calls.length, 2);
  assert.doesNotMatch(f.calls[0].url, /2\.5/);
  assert.notEqual(f.calls[0].url, f.calls[1].url);
  assert.ok(f.calls[0].body.generationConfig.thinkingConfig.thinkingLevel);
});

test("gemini repete sem temperatura e raciocínio quando recebe 400", async () => {
  const f = fakeFetch([400, 200]);
  await gemini.generateText({
    system: "s",
    turns: [{ role: "user", text: "oi" }],
    env: { GEMINI_API_KEY: "k", GEMINI_MODEL: "gemini-teste" },
    fetchImpl: f.fn,
  });
  assert.equal(f.calls.length, 2);
  assert.equal(f.calls[1].body.generationConfig.thinkingConfig, undefined);
  assert.equal(f.calls[1].body.generationConfig.temperature, undefined);
});
