"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { buildRegistry } = require("../src/core/build-registry");
const menus = require("../src/core/menus.json");

function names(text) {
  return text
    .split("\n")
    .filter((line) => /^(?:┃ )?\?/.test(line))
    .map((line) => line.match(/^(?:┃ )?\?(\S+)/)[1]);
}
function grouped(text, title) {
  const section = text.split(`┣━━ *${title.replace(/^✧ /, "")}*\n`)[1];
  assert.ok(section, `missing section ${title}`);
  return section.split("\n┣━━")[0];
}
test("organized menus keep original commands once and place related actions together", async () => {
  const registry = buildRegistry();
  for (const menu of ["menujogos", "menueco", "menurpg"]) {
    const text = await registry.get(menu).run({ prefix: "?" });
    const displayed = names(text);
    assert.equal(displayed.length, new Set(displayed).size);
    for (const alias of menus[menu] || []) {
      const command = registry.get(alias);
      if (command)
        assert.ok(
          displayed.includes(command.name),
          `${menu} missing ${command.name}`,
        );
    }
    if (menu === "menurpg") {
      for (const command of registry.commands.values())
        if (command.category === "RPG")
          assert.ok(
            displayed.includes(command.name),
            `missing ${command.name}`,
          );
      assert.match(grouped(text, "✧ Ficha e equipamentos"), /\?receitas/);
      assert.match(
        grouped(text, "✧ Guildas e expedições"),
        /\?passarexpedicao/,
      );
    }
    if (menu === "menujogos") {
      assert.match(grouped(text, "✧ Jogos individuais"), /\?resultadojogo/);
      assert.match(grouped(text, "✧ Stop em grupo"), /\?assumirstop/);
      assert.match(
        grouped(text, "✧ Torneios e temporadas"),
        /\?assumirtorneio/,
      );
      assert.doesNotMatch(
        grouped(text, "✧ Bingo e impostor"),
        /\?assumirtorneio/,
      );
    }
    if (menu === "menueco") {
      assert.match(grouped(text, "✧ Carteira e banco"), /\?extrato/);
      assert.match(grouped(text, "✧ Mercado e leilões"), /\?custodiamercado/);
      assert.match(text, /\?custodiamercado.*\[conversa privada\]/);
    }
    const english = await registry
      .get(menu)
      .run({ prefix: "?", language: "en" });
    assert.deepEqual(names(english), displayed);
    assert.match(
      english,
      menu === "menujogos"
        ? /✧ Solo games/
        : menu === "menueco"
          ? /✧ Market and auctions/
          : /✧ Guilds and expeditions/,
    );
  }
});
