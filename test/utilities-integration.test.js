"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const webp = require("node-webpmux");
const { Registry } = require("../src/core/registry");

function setup() {
  const registry = new Registry();
  require("../src/commands/tools")(registry);
  require("../src/commands/image-tools")(registry);
  require("../src/commands/sticker-extras")(registry);
  const sent = [];
  const context = {
    text: "",
    args: [],
    prefix: "!",
    chatId: "1@c.us",
    chat: { isGroup: false },
    client: {
      sendMessage: async (...args) => {
        sent.push(args);
      },
    },
  };
  return { registry, context, sent };
}
test("QR local produz PNG e informa limite de caracteres multibyte", async () => {
  const { registry, context, sent } = setup();
  await registry.get("qrcode").run({ ...context, text: "Olá, Quanxi!" });
  assert.equal(sent.length, 1);
  assert.equal(sent[0][1].mimetype, "image/png");
  assert.equal(
    Buffer.from(sent[0][1].data, "base64").subarray(0, 8).toString("hex"),
    "89504e470d0a1a0a",
  );
  assert.match(
    await registry.get("qrcode").run({ ...context, text: "字".repeat(1000) }),
    /multibyte/,
  );
  assert.equal(sent.length, 1);
});

test("figurinha de texto animada produz quadros diferentes com FFmpeg", async () => {
  const { registry, context, sent } = setup();
  await registry.get("ttp").run({ ...context, text: "<oi> & amigos" });
  assert.equal(sent[0][1].mimetype, "image/png");
  assert.equal(sent[0][2].sendMediaAsSticker, true);
  await registry.get("attp").run({ ...context, text: "QUANXI" });
  assert.equal(sent[1][1].mimetype, "image/webp");
  const animation = new webp.Image();
  await animation.load(Buffer.from(sent[1][1].data, "base64"));
  assert.ok(animation.frames.length > 1);
  const frames = new Set(
    animation.frames.map((f) =>
      crypto.createHash("sha256").update(f.raw).digest("hex"),
    ),
  );
  assert.ok(frames.size > 1, "o brilho deve variar entre quadros");
  const list = await registry.get("figpack").run(context);
  assert.match(list, /8\. rpg/);
  assert.match(list, /9\. medidores/);
  await registry.get("figpack").run({ ...context, args: ["9"] });
  assert.equal(sent[2][1].mimetype, "image/jpeg");
  assert.equal(sent[2][2].sendMediaAsSticker, true);
});

test("utilitários formatam dados sem execução e senhas só são entregues no privado", async () => {
  const { registry, context } = setup();
  assert.equal(
    await registry.get("calculadora").run({ ...context, text: "(2+3)*4" }),
    "🧮 20",
  );
  assert.equal(
    await registry.get("html").run({ ...context, text: "<b>&" }),
    "&lt;b&gt;&amp;",
  );
  assert.equal(
    await registry.get("decode").run({ ...context, text: "ol%C3%A1" }),
    "olá",
  );
  assert.match(
    await registry.get("regex").run({ ...context, text: "(a+)+$" }),
    /não foi executada/,
  );
  assert.match(
    await registry
      .get("password")
      .run({ ...context, args: ["16"], chat: { isGroup: true } }),
    /privada/,
  );
  const password = await registry
    .get("password")
    .run({ ...context, args: ["16"] });
  assert.equal(password.length, 16);
  const longJson = JSON.stringify(Array(650).fill("😀"));
  assert.ok(longJson.length < 4000);
  const result = await registry.get("json").run({ ...context, text: longJson });
  assert.match(result, /Saída truncada; o JSON original é válido/);
  assert.doesNotMatch(result, /[\uD800-\uDBFF]\n…/);
});
