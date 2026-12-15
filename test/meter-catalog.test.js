"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { buildRegistry } = require("../src/core/build-registry");
const { meters } = require("../src/commands/meters");

test("catálogo permite percorrer todos os 150 medidores sem perder páginas", async () => {
  const command = buildRegistry().get("medidores");
  const pages = [];
  for (let n = 1; n <= 9; n++)
    pages.push(await command.run({ prefix: "?", text: `pagina ${n}` }));
  assert.match(pages[0], /página 1\/9/);
  assert.match(pages[0], /\?medidores pagina 2/);
  assert.match(pages[8], /página 9\/9/);
  for (const metric of meters.values())
    assert.ok(
      pages.some((text) =>
        text.includes(`?medir ${metric.name} — ${metric.label}`),
      ),
      metric.name,
    );
  assert.match(
    await command.run({ prefix: "?", text: "pagina 10" }),
    /Escolha de 1 a 9/,
  );
  assert.match(
    await command.run({ prefix: "?", text: "pagina 0" }),
    /página positiva/,
  );
  assert.match(await command.run({ prefix: "?", text: "vilania" }), /vilao/);
});
