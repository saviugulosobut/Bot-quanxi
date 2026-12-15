"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { buildRegistry } = require("../src/core/build-registry");
const { example } = require("../src/core/help");
const { platformUrl } = require("../src/commands/downloads");
const { idFrom } = require("../src/commands/youtube");

test("todo comando com sintaxe tem exemplo e os exemplos de plataformas usam seus domínios", () => {
  const registry = buildRegistry();
  const missing = [...registry.commands.values()]
    .filter((cmd) => cmd.usage && example(cmd) === null)
    .map((cmd) => cmd.name);
  assert.deepEqual(missing, []);
  const sites = {
    tiktok: "tiktok.com",
    instagram: "instagram.com",
    facebook: "facebook.com",
    twitter: "x.com",
    pinterest: "pinterest.com",
    mediafire: "mediafire.com",
    gdrive: "drive.google.com",
    spotify: "open.spotify.com",
    soundcloud: "soundcloud.com",
  };
  for (const [name, domain] of Object.entries(sites))
    assert.ok(
      platformUrl(example(registry.get(name)).split(" ")[0], [domain]),
      name,
    );
  for (const name of ["ytinfo", "ytmp3", "ytmp4"])
    assert.equal(idFrom(example(registry.get(name))), "abcdefghijk");
});

test("ajuda explica prazo da história, código privado e sintaxe real das figurinhas", async () => {
  const registry = buildRegistry();
  const c = { prefix: "?", args: ["historia"] };
  const story = await registry.get("ajuda").run(c);
  assert.match(story, /30 minutos sem nova escolha/);
  assert.match(story, /\?historias/);
  const naval = await registry
    .get("ajuda")
    .run({ ...c, args: ["tabuleironaval"] });
  assert.match(naval, /conversa privada/);
  assert.match(naval, /ilustrativo/);
  const specialPrefix = await registry
    .get("ajuda")
    .run({ prefix: "$&", args: ["historia"] });
  assert.ok(specialPrefix.includes("$&historias"));
  assert.equal(registry.get("figquanxi").usage, undefined);
  assert.equal(registry.get("figaleatoria").usage, undefined);
  assert.equal(registry.get("figanime").usage, undefined);
  assert.equal(registry.get("figpack").usage, "[1-9]");
});
