"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Store } = require("../src/database/store");
const { buildRegistry } = require("../src/core/build-registry");
const { formatCompatibility } = require("../src/content/compatibility");

test("compatibility bands have distinct fictional responses at their boundaries", () => {
  const samples = [
    [0, 20],
    [21, 41],
    [42, 62],
    [63, 83],
    [84, 100],
  ];
  for (const language of ["pt", "en"]) {
    const titles = new Set();
    for (const [first, last] of samples) {
      const start = formatCompatibility(first, language, () => 0);
      const end = formatCompatibility(last, language, () => 0);
      const title = (text) => text.split("\n")[1].split(" — ")[0];
      assert.equal(title(start), title(end));
      titles.add(title(start));
      const variants = new Set(
        Array.from({ length: 4 }, (_, i) =>
          formatCompatibility(first, language, () => i),
        ),
      );
      assert.equal(variants.size, 4);
      assert.match(
        start,
        language === "en"
          ? /random game; no relationship was created/
          : /brincadeira aleatória; nenhum relacionamento foi criado/,
      );
    }
    assert.equal(titles.size, 5);
  }
  assert.throws(() => formatCompatibility(101), RangeError);
});

test("compatibility protects bot identities and never creates a relationship", async () => {
  const store = new Store(":memory:");
  try {
    store.protect("9@c.us");
    const registry = buildRegistry();
    const context = {
      store,
      actor: "1@c.us",
      client: {},
      message: { mentionedIds: ["2@c.us"] },
      language: "pt",
    };
    const output = await registry.get("ship").run(context);
    assert.match(output, /Compatibilidade fictícia: \d+%/);
    assert.match(output, /nenhum relacionamento foi criado/);
    assert.doesNotMatch(output, /1@c\.us|2@c\.us|@1|@2/);
    assert.equal(store.get("SELECT COUNT(*) AS n FROM relationships").n, 0);
    assert.match(
      await registry
        .get("shipar")
        .run({ ...context, message: { mentionedIds: ["9@c.us"] } }),
      /NÃO ESTÁ DISPONÍVEL/,
    );
    assert.match(
      await registry.get("compatibilidade").run({ ...context, language: "en" }),
      /Fictional compatibility: \d+%/,
    );
    assert.equal(store.get("SELECT COUNT(*) AS n FROM relationships").n, 0);
  } finally {
    store.close();
  }
});
