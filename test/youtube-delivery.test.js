"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { buildRegistry } = require("../src/core/build-registry");

test("envio incerto da miniatura não repete o resultado em texto", async () => {
  const oldFetch = global.fetch, oldKey = process.env.YOUTUBE_API_KEY;
  process.env.YOUTUBE_API_KEY = "synthetic-key";
  global.fetch = async (input) => {
    const url = String(input);
    if (url.startsWith("https://www.googleapis.com/")) return new Response(JSON.stringify({ items: [{
      id: "abcdefghijk", snippet: { title: "Vídeo", channelTitle: "Canal", thumbnails: { medium: { url: "https://i.ytimg.com/vi/abcdefghijk/mqdefault.jpg" } } }, contentDetails: { duration: "PT1M" },
    }] }), { headers: { "content-type": "application/json" } });
    if (url.startsWith("https://i.ytimg.com/")) return new Response(Buffer.from("ffd8ff00", "hex"), { headers: { "content-type": "image/jpeg" } });
    throw Error("URL inesperada");
  };
  let calls = 0;
  try {
    const command = buildRegistry().get("ytinfo");
    await assert.rejects(command.run({ text: "abcdefghijk", chatId: "g@g.us", client: { sendMessage: async () => { calls++; throw Error("resultado desconhecido"); } } }), /resultado desconhecido/);
    assert.equal(calls, 1);
  } finally {
    global.fetch = oldFetch;
    if (oldKey === undefined) delete process.env.YOUTUBE_API_KEY;
    else process.env.YOUTUBE_API_KEY = oldKey;
  }
});
