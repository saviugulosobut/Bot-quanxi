"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Readable } = require("node:stream");
const { Registry } = require("../src/core/registry");

function registry() {
  const reg = new Registry();
  require("../src/commands/stickers")(reg);
  return reg;
}
for (const name of ["sticker", "toimg"]) {
  test(`${name} limita o tempo de leitura da mensagem citada`, async (t) => {
    t.mock.timers.enable({ apis: ["setTimeout"] });
    let calls = 0,
      restarts = 0,
      downloads = 0,
      release;
    const quote = new Promise((resolve) => {
      release = resolve;
    });
    const context = {
      prefix: "!",
      message: {
        hasQuotedMsg: true,
        getQuotedMessage: () => {
          calls++;
          return quote;
        },
      },
      lifecycle: {
        restart: () => {
          restarts++;
        },
      },
      client: {
        sendMessage: async () =>
          assert.fail("mídia atrasada não deve ser enviada"),
      },
    };
    const expected = assert.rejects(registry().get(name).run(context), {
      code: "MEDIA_TIMEOUT",
    });
    t.mock.timers.tick(45000);
    await expected;
    assert.equal(calls, 1);
    assert.equal(restarts, 1);
    release({
      hasMedia: true,
      type: name === "sticker" ? "image" : "sticker",
      downloadMediaStream: async () => {
        downloads++;
        return {
          mimetype: "image/png",
          stream: Readable.from([Buffer.from("x")]),
        };
      },
    });
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(downloads, 0);
  });
}
test("sticker lê a referência uma vez e rejeita vídeo longo antes do download", async () => {
  let calls = 0,
    downloads = 0;
  const quote = {
    hasMedia: true,
    type: "video",
    duration: 9,
    downloadMediaStream: async () => {
      downloads++;
    },
  };
  const result = await registry()
    .get("sticker")
    .run({
      prefix: "!",
      message: {
        hasQuotedMsg: true,
        getQuotedMessage: async () => {
          calls++;
          return quote;
        },
      },
    });
  assert.match(result, /até 8 segundos/);
  assert.equal(calls, 1);
  assert.equal(downloads, 0);
});
test("mensagem citada ausente retorna orientação sem falha", async () => {
  const reg = registry();
  const c = {
    prefix: "!",
    message: { hasQuotedMsg: true, getQuotedMessage: async () => null },
  };
  assert.match(await reg.get("sticker").run(c), /imagem ou vídeo/);
  assert.match(await reg.get("toimg").run(c), /figurinha/);
});
