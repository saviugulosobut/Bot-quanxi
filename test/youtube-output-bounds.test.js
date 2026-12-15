"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { buildRegistry } = require("../src/core/build-registry");

async function withApi(handler, run) {
  const oldFetch = global.fetch,
    oldKey = process.env.YOUTUBE_API_KEY;
  process.env.YOUTUBE_API_KEY = "synthetic-key";
  global.fetch = async (input) =>
    new Response(JSON.stringify(handler(new URL(String(input)))), {
      headers: { "content-type": "application/json" },
    });
  try {
    await run(buildRegistry());
  } finally {
    global.fetch = oldFetch;
    if (oldKey === undefined) delete process.env.YOUTUBE_API_KEY;
    else process.env.YOUTUBE_API_KEY = oldKey;
  }
}

test("detalhes limitam texto e não divulgam miniatura de domínio não confiável", async () => {
  await withApi(
    () => ({
      items: [
        {
          id: "abcdefghijk",
          snippet: {
            title: "T".repeat(5000) + "\n@everyone",
            channelTitle: "C".repeat(4000),
            thumbnails: { medium: { url: "https://evil.example/path" } },
          },
          contentDetails: { duration: "PT10M" },
        },
      ],
    }),
    async (reg) => {
      const result = await reg.get("ytinfo").run({
        text: "abcdefghijk",
        chatId: "g@g.us",
        client: {
          sendMessage: async () => {
            throw Error("não deveria enviar");
          },
        },
      });
      assert.ok(result.length < 700);
      assert.match(result, /youtube\.com\/watch\?v=abcdefghijk/);
      assert.doesNotMatch(result, /evil\.example|@everyone/);
    },
  );
});

test("resultado de vídeo com ID diferente não é apresentado como o solicitado", async () => {
  await withApi(
    () => ({
      items: [
        { id: "malicioso", snippet: { title: "Outro", channelTitle: "Canal" } },
      ],
    }),
    async (reg) => {
      const result = await reg
        .get("ytinfo")
        .run({ text: "abcdefghijk", chatId: "g@g.us", client: {} });
      assert.match(result, /não encontrado/i);
      assert.doesNotMatch(result, /malicioso/);
    },
  );
});

test("busca e playlists limitam itens e descartam identificadores inválidos", async () => {
  await withApi(
    (url) => {
      if (url.searchParams.get("type") === "playlist")
        return {
          items: [
            {
              id: { playlistId: "PLboa" },
              snippet: { title: "P".repeat(4000), channelTitle: "Canal" },
            },
            {
              id: { playlistId: "bad\n@everyone" },
              snippet: { title: "Ruim", channelTitle: "Canal" },
            },
            {
              id: { playlistId: "PLoutra" },
              snippet: { title: "Outra", channelTitle: "Canal" },
            },
            {
              id: { playlistId: "PLextra" },
              snippet: { title: "Extra", channelTitle: "Canal" },
            },
          ],
        };
      if (url.pathname.endsWith("/search"))
        return {
          items: Array.from({ length: 10 }, (_, i) => ({
            id: { videoId: `abcdefghij${i}` },
          })),
        };
      return {
        items: Array.from({ length: 10 }, (_, i) => ({
          id: `abcdefghij${i}`,
          snippet: { title: "V".repeat(2000), channelTitle: "C".repeat(1000) },
        })),
      };
    },
    async (reg) => {
      const search = await reg
        .get("ytsearch")
        .run({ text: "música", chatId: "g@g.us", client: {} });
      assert.equal((search.match(/youtube\.com\/watch\?v=/g) || []).length, 3);
      assert.ok(search.length < 1800);
      const playlist = await reg.get("playlist").run({ text: "música" });
      assert.ok(playlist.length < 800);
      assert.doesNotMatch(playlist, /@everyone|PLextra/);
      assert.match(playlist, /PLboa/);
    },
  );
});

test("lista longa usa texto sem tentar enviar legenda de imagem grande", async () => {
  let imageRequests = 0,
    sent = 0;
  await withApi(
    (url) => {
      if (url.hostname === "i.ytimg.com") {
        imageRequests++;
        throw Error("miniatura não deveria ser baixada");
      }
      if (url.pathname.endsWith("/search"))
        return {
          items: Array.from({ length: 3 }, (_, i) => ({
            id: { videoId: `abcdefghij${i}` },
          })),
        };
      return {
        items: Array.from({ length: 3 }, (_, i) => ({
          id: `abcdefghij${i}`,
          snippet: {
            title: "V".repeat(180),
            channelTitle: "C".repeat(160),
            thumbnails: {
              medium: {
                url: `https://i.ytimg.com/vi/abcdefghij${i}/mqdefault.jpg`,
              },
            },
          },
          contentDetails: { duration: "P2DT3H4M5S" },
        })),
      };
    },
    async (reg) => {
      const text = await reg.get("ytsearch").run({
        text: "música",
        chatId: "g@g.us",
        client: {
          sendMessage: async () => {
            sent++;
          },
        },
      });
      assert.ok(text.length > 1024);
      assert.equal((text.match(/youtube\.com\/watch\?v=/g) || []).length, 3);
      assert.match(text, /2d 3h 4m 5s/);
      assert.equal(imageRequests, 0);
      assert.equal(sent, 0);
    },
  );
});
