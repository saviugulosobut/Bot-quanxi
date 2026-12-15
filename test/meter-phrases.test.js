"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { meters, result } = require("../src/commands/meters");

test("cada medidor mantém identidade e 24 respostas distintas em cada faixa", () => {
  assert.ok(meters.size >= 150);
  for (const metric of meters.values()) {
    for (const points of [0, 21, 42, 63, 84, 100]) {
      const variants = new Set();
      for (let i = 0; i < 24; i++) {
        const output = result(metric, points, (length) =>
          length === 4 ? 0 : i,
        );
        assert.ok(output.includes(metric.label));
        assert.ok(output.includes(metric.scene));
        assert.ok(output.includes(`${points}%`));
        variants.add(output);
      }
      assert.equal(variants.size, 24, `${metric.name}: faixa ${points}`);
    }
  }
});

test("os limites dos intervalos mantêm a mesma classificação dentro da faixa", () => {
  const metric = meters.get("vilao");
  const classification = (value) =>
    result(metric, value, () => 0)
      .split("\n")[0]
      .split(" — ")[1];
  for (const [first, last] of [
    [0, 20],
    [21, 41],
    [42, 62],
    [63, 83],
    [84, 100],
  ])
    assert.equal(classification(first), classification(last));
  assert.equal(new Set([0, 21, 42, 63, 84].map(classification)).size, 5);
});

test("medidor de força pelo comando de jogo usa apresentação completa e aceita menção", async () => {
  const { buildRegistry } = require("../src/core/build-registry");
  const { Store } = require("../src/database/store");
  const store = new Store(":memory:");
  const reg = buildRegistry();
  const outputs = [];
  const ctx = {
    store,
    client: {},
    ownerId: "1@c.us",
    args: ["medidor"],
    prefix: "!",
    message: {
      mentionedIds: ["12@c.us"],
      reply: async (text, _quoted, options) => outputs.push({ text, options }),
    },
    chat: { participants: [{ id: { _serialized: "12@c.us" } }] },
  };
  await reg.get("forca").run(ctx);
  assert.equal(outputs.length, 1);
  assert.match(outputs[0].text, /QUANXI ANALYSIS/);
  assert.match(outputs[0].text, /Sorteio fictício/);
  assert.deepEqual(outputs[0].options.mentions, ["12@c.us"]);
  store.close();
});

test("cada medidor tem duas falas próprias incorporadas à cena em todas as faixas", () => {
  const all = new Set();
  for (const metric of meters.values()) {
    assert.equal(metric.dialogue?.length, 2, metric.name);
    for (const line of metric.dialogue) {
      assert.ok(line.length >= 20 && line.length <= 120, metric.name);
      assert.ok(!all.has(line), metric.name);
      all.add(line);
    }
    for (const points of [0, 21, 42, 63, 84, 100]) {
      for (let index = 0; index < 2; index++) {
        const output = result(metric, points, (length) =>
          length === 4 ? index : 0,
        );
        assert.ok(
          output.includes(metric.dialogue[index]),
          `${metric.name}: ${points}/${index}`,
        );
        assert.ok(output.includes(metric.scene));
        assert.ok(output.length < 1200);
      }
    }
  }
  assert.equal(all.size, meters.size * 2);
});
