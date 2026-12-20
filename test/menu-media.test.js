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
  assert.equal(text, undefined);
  assert.ok(replies.length >= 2);
  assert.ok(replies.every((page) => page.length < 3500));
  for (const command of ["!campanha", "!receitas", "!forjar"])
    assert.ok(replies.join("\n").includes(command));
  assert.equal(rpgImages.length, 1);
  assert.equal(rpgImages[0][1].mimetype, "image/jpeg");
  replies.length = 0;
  c.client.sendMessage = async () => {
    throw Error("offline");
  };
  await reg.get("menurpg").run(c);
  for (const command of ["!campanha", "!receitas", "!forjar"])
    assert.ok(replies.join("\n").includes(command));
});

test("as seis imagens da coleção são exatamente os arquivos fornecidos", () => {
  const crypto = require("node:crypto");
  const expected = {
    "aventura.jpg":
      "c9820968f444d42f019bfa7e1235056cd28a2e61d3a41245a1fbc6f23bd4d7ce",
    "boa-noite.jpg":
      "c46e4109dee82ec6495b0cff70df4c3f9700ad45cdcd6ee11b79a5021a33958d",
    "capa.jpg":
      "73a6768f41ad3f16f308a193c902723abdbae3a57506863c5b6dadddd38d4334",
    "grupo.jpg":
      "c947004c4f6df4adb5f9fa952a0b0e629bcd7e2089b75da2a4c29931cb234ab9",
    "humor.jpg":
      "b528c3981feba9df4feccb3bf88a1399bda00df92e80d8876c998bc11566333a",
    "perfil.jpg":
      "3645973f17492831e368f3f1942b1f77ddba637753d4ea0b46f6d1001c542f35",
  };
  const directory = path.join(__dirname, "../assets/quanxi");
  assert.deepEqual(
    fs.readdirSync(directory).sort(),
    Object.keys(expected).sort(),
  );
  for (const [file, hash] of Object.entries(expected)) {
    const image = fs.readFileSync(path.join(directory, file));
    assert.equal(image.subarray(0, 3).toString("hex"), "ffd8ff");
    assert.equal(crypto.createHash("sha256").update(image).digest("hex"), hash);
  }
});

test("todos os menus enviam uma das novas imagens antes das páginas", async () => {
  const { menuInfo } = require("../src/core/build-registry");
  const registry = buildRegistry();
  for (const name of Object.keys(menuInfo)) {
    const sent = [];
    const result = await registry.get(name).run({
      prefix: "!",
      chatId: "1@g.us",
      client: { sendMessage: async (...args) => sent.push(["art", ...args]) },
      message: { reply: async (text) => sent.push(["text", text]) },
    });
    assert.equal(sent[0][0], "art", name);
    assert.equal(sent[0][2].mimetype, "image/jpeg", name);
    const contents = [
      sent[0][3].caption,
      ...sent.slice(1).map((entry) => entry[1]),
      result,
    ]
      .filter(Boolean)
      .join("\n");
    const first = require("../src/core/menus.json")[name]?.[0];
    if (first)
      assert.ok(contents.includes("!" + registry.get(first).name), name);
  }
});
