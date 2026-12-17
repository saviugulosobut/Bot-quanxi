"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { paginate } = require("../src/core/pagination");
const { buildRegistry } = require("../src/core/build-registry");

test("páginas preservam texto longo e não dividem pares Unicode", () => {
  const text = "a".repeat(9) + "⚔️" + "\n" + "b".repeat(25);
  const pages = paginate(text, 10);
  assert.ok(pages.every((p) => p.length <= 10));
  assert.ok(
    pages.every(
      (p) => !/^[\uDC00-\uDFFF]/.test(p) && !/[\uD800-\uDBFF]$/.test(p),
    ),
  );
  assert.equal(pages.join("").replace(/\n/g, ""), text.replace(/\n/g, ""));
});

test("títulos de seção acompanham o primeiro comando quando cabem na página", () => {
  assert.deepEqual(paginate("1234567890\n✧ A\n!hello", 15), [
    "1234567890",
    "✧ A\n!hello",
  ]);
});

test("menus longos enviam arte e páginas; falha na imagem preserva texto", async () => {
  const reg = buildRegistry(),
    images = [],
    replies = [];
  const order = [];
  const c = {
    prefix: "!",
    chatId: "g",
    client: {
      sendMessage: async (...args) => {
        order.push("art");
        images.push(args);
      },
    },
    message: {
      reply: async (text) => {
        order.push("text");
        replies.push(text);
      },
    },
  };
  assert.equal(await reg.get("menujogos").run(c), undefined);
  assert.equal(images.length, 1);
  assert.equal(order[0], "art");
  assert.equal(images[0][2].mediaUploadTimeoutMs, 2000);
  assert.ok(replies.length >= 2);
  assert.ok(replies.every((text) => text.length < 3500));
  assert.ok(
    replies.every((text) => !/^✧ [^\n]+$/m.test(text.split("\n").at(-1))),
  );
  assert.match(replies.join("\n"), /!stopgrupo/);
  assert.match(replies.join("\n"), /!quizgrupo/);
  replies.length = 0;
  c.client.sendMessage = async () => {
    throw Error("offline");
  };
  await reg.get("menujogos").run(c);
  assert.match(replies.join("\n"), /!stopgrupo/);
  replies.length = 0;
  const rpgImages = [];
  c.client.sendMessage = async (...args) => rpgImages.push(args);
  const text = await reg.get("menurpg").run(c);
  if (text) replies.push(text);
  assert.ok(replies.length >= 1);
  assert.ok(replies.every((page) => page.length < 3500));
  for (const command of ["!campanha", "!receitas", "!forjar"])
    assert.ok(replies.join("\n").includes(command));
  assert.equal(rpgImages.length, 1);
  assert.equal(rpgImages[0][1].mimetype, "image/png");
  replies.length = 0;
  c.client.sendMessage = async () => {
    throw Error("offline");
  };
  const offline = await reg.get("menurpg").run(c);
  if (offline) replies.push(offline);
  for (const command of ["!campanha", "!receitas", "!forjar"])
    assert.ok(replies.join("\n").includes(command));
});

test("todas as artes usadas pelo bot existem e são PNG", () => {
  for (const name of "amor dono figurinhas goodbye jogos medidores meme menu pelucia perfil rpg vip welcome".split(" ")) {
    const png = fs.readFileSync(
      path.join(__dirname, "../assets/quanxi", name + ".png"),
    );
    assert.equal(png.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
  }
});
