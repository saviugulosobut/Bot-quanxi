"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Readable } = require("node:stream");
const { Store } = require("../src/database/store");
const { buildRegistry } = require("../src/core/build-registry");
const { createRouter } = require("../src/core/router");

test("ferramentas seguem idioma do grupo e preservam formatação e validação", async () => {
  const keys = ["OCR_ENDPOINT", "REMOVEBG_ENDPOINT"];
  const previous = new Map(keys.map((key) => [key, process.env[key]]));
  const store = new Store(":memory:");
  try {
    for (const key of keys) delete process.env[key];
    store.setSetting("global", "antispam", "off");
    store.setSetting("en@g.us", "group:language", "en");
    const route = createRouter({
      store,
      registry: buildRegistry(),
      client: {},
      ownerId: "8@c.us",
      botId: "9@c.us",
      logger: { info() {}, error() {} },
    });
    async function send(group, body) {
      let reply;
      await route({
        from: group,
        author: "1@c.us",
        body,
        hasMedia: false,
        getChat: async () => ({ isGroup: true, participants: [] }),
        reply: async (text) => {
          reply = text;
        },
      });
      return reply;
    }
    assert.match(
      await send("en@g.us", "!resize 5 10"),
      /width and height between 32 and 1920/,
    );
    assert.match(
      await send("pt@g.us", "!resize 5 10"),
      /largura e altura entre 32 e 1920/,
    );
    assert.match(
      await send("en@g.us", "!compress"),
      /Send or reply to an image/,
    );
    assert.match(
      await send("en@g.us", "!ocr"),
      /requires a configured provider/,
    );
    assert.match(
      await send("en@g.us", "!removebg"),
      /requires a configured provider/,
    );
    assert.match(
      await send("en@g.us", "!regex ("),
      /Invalid regular expression/,
    );
    assert.match(
      await send("en@g.us", "!regex a+"),
      /expression was not executed/,
    );
    assert.match(await send("en@g.us", "!decode %"), /Invalid text/);
    assert.match(
      await send("en@g.us", "!js const ="),
      /Could not parse the code/,
    );
    assert.match(await send("en@g.us", "!css .box{color:red}"), /color: red/);
    assert.match(
      await send("pt@g.us", "!js const ="),
      /Não foi possível analisar/,
    );
  } finally {
    for (const [key, value] of previous)
      value === undefined
        ? delete process.env[key]
        : (process.env[key] = value);
    store.close();
  }
});

test("OCR aceita resposta JSON nula sem falha e preserva texto retornado", async () => {
  const previousEndpoint = process.env.OCR_ENDPOINT;
  const previousKey = process.env.IMAGE_API_KEY;
  const previousFetch = global.fetch;
  try {
    process.env.OCR_ENDPOINT = "https://ocr.example.org/";
    delete process.env.IMAGE_API_KEY;
    let body = "null";
    global.fetch = async () =>
      new Response(body, {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    const command = buildRegistry().get("ocr");
    const context = {
      language: "en",
      message: {
        hasMedia: true,
        type: "image",
        downloadMediaStream: async () => ({
          mimetype: "image/png",
          stream: Readable.from([Buffer.from("synthetic")]),
        }),
      },
    };
    assert.equal(await command.run(context), "No text found.");
    body = JSON.stringify({ text: "Conteúdo preservado\nlinha dois" });
    assert.equal(await command.run(context), "Conteúdo preservado\nlinha dois");
  } finally {
    global.fetch = previousFetch;
    if (previousEndpoint === undefined) delete process.env.OCR_ENDPOINT;
    else process.env.OCR_ENDPOINT = previousEndpoint;
    if (previousKey === undefined) delete process.env.IMAGE_API_KEY;
    else process.env.IMAGE_API_KEY = previousKey;
  }
});
