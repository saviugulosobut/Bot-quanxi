"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const prompts = require("../src/content/prompts");
const { buildRegistry } = require("../src/core/build-registry");

test("perguntas, desafios e confissões oferecem variedade sem registrar respostas", async () => {
  const reg = buildRegistry();
  for (const [name, values] of [
    ["verdade", prompts.truth],
    ["desafio", prompts.challenge],
    ["confissao", prompts.confession],
  ]) {
    assert.ok(values.length >= 20, name);
    assert.equal(new Set(values).size, values.length, name);
    assert.ok(
      values.every(
        (value) =>
          typeof value === "string" && value.length > 20 && value.length <= 200,
      ),
      name,
    );
    const output = await reg.get(name).run({
      prefix: "!",
      text: "",
      chat: { isGroup: true },
      store: {
        run() {
          throw Error("não deve gravar resposta");
        },
      },
    });
    assert.ok(
      values.some((value) => output.includes(value)),
      name,
    );
    assert.match(output, /se quiser/);
  }
  assert.match(
    await reg
      .get("confissao")
      .run({ prefix: "?", text: "minha resposta", chat: { isGroup: true } }),
    /sem texto/,
  );
  assert.match(await reg.get("menudiv").run({ prefix: "!" }), /!confissao/);
});
