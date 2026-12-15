"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Readable } = require("node:stream");
const { quotedMedia } = require("../src/systems/media");
test("leitura de mídia respeita limite mesmo quando metadados mentem", async () => {
  let closed = false;
  async function* chunks() {
    try {
      for (let i = 0; i < 40; i++) yield Buffer.alloc(256 * 1024);
    } finally {
      closed = true;
    }
  }
  const message = {
    hasMedia: true,
    type: "image",
    rawData: { size: 42 },
    downloadMediaStream: async () => ({
      mimetype: "image/png",
      stream: Readable.from(chunks()),
    }),
  };
  await assert.rejects(quotedMedia({ message }, ["image"]), /excede 8 MB/);
  assert.equal(closed, true);
});
test("descarta mídia declarada grande antes do download e mantém tipo e bytes válidos", async () => {
  let called = false;
  const large = {
    hasMedia: true,
    type: "image",
    rawData: { size: 9 * 1024 * 1024 },
    downloadMediaStream: async () => {
      called = true;
    },
  };
  await assert.rejects(quotedMedia({ message: large }, ["image"]), /excede/);
  assert.equal(called, false);
  const small = {
    hasMedia: true,
    type: "image",
    rawData: { size: 3 },
    downloadMediaStream: async () => ({
      mimetype: "image/png",
      filename: "x.png",
      stream: Readable.from([Buffer.from("abc")]),
    }),
  };
  const out = await quotedMedia({ message: small }, ["image"]);
  assert.equal(out.buffer.toString(), "abc");
  assert.equal(out.media.mimetype, "image/png");
});
test("sticker valida duração real, mesmo se metadado disser que vídeo é curto", async () => {
  const { spawnSync } = require("node:child_process");
  const { Registry } = require("../src/core/registry");
  const generated = spawnSync("ffmpeg", [
    "-v",
    "error",
    "-f",
    "lavfi",
    "-i",
    "color=black:s=32x32:r=1:d=9",
    "-c:v",
    "libx264",
    "-movflags",
    "frag_keyframe+empty_moov",
    "-f",
    "mp4",
    "pipe:1",
  ]);
  assert.equal(generated.status, 0);
  const reg = new Registry();
  require("../src/commands/stickers")(reg);
  let sent = 0;
  const message = {
    hasMedia: true,
    type: "video",
    duration: 1,
    rawData: { size: generated.stdout.length },
    downloadMediaStream: async () => ({
      mimetype: "video/mp4",
      stream: Readable.from([generated.stdout]),
    }),
  };
  const result = await reg
    .get("sticker")
    .run({ message, prefix: "!", client: { sendMessage: async () => sent++ } });
  assert.match(result, /até 8 segundos/);
  assert.equal(sent, 0);
});

test("download parado termina no prazo, fecha fluxo e solicita reconexão", async () => {
  let restarts = 0;
  const stream = new Readable({ read() {} });
  const message = {
    hasMedia: true,
    type: "image",
    downloadMediaStream: async () => ({ mimetype: "image/png", stream }),
  };
  await assert.rejects(
    quotedMedia(
      {
        message,
        lifecycle: {
          restart() {
            restarts++;
          },
        },
      },
      ["image"],
      { timeoutMs: 10 },
    ),
    { code: "MEDIA_TIMEOUT" },
  );
  assert.equal(stream.destroyed, true);
  assert.equal(restarts, 1);
});

test("download que chega depois do prazo é descartado e não envia mídia", async () => {
  let release,
    restarts = 0;
  const response = new Promise((resolve) => {
    release = resolve;
  });
  const message = {
    hasMedia: true,
    type: "image",
    downloadMediaStream: () => response,
  };
  await assert.rejects(
    quotedMedia(
      {
        message,
        lifecycle: {
          restart() {
            restarts++;
          },
        },
      },
      ["image"],
      { timeoutMs: 10 },
    ),
    { code: "MEDIA_TIMEOUT" },
  );
  const stream = new Readable({ read() {} });
  release({ mimetype: "image/png", stream });
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(stream.destroyed, true);
  assert.equal(restarts, 1);
});

test("referência citada que chega tarde não inicia novo download", async () => {
  let release,
    downloads = 0;
  const quote = new Promise((resolve) => {
    release = resolve;
  });
  await assert.rejects(
    quotedMedia(
      { message: { hasQuotedMsg: true, getQuotedMessage: () => quote } },
      ["image"],
      { timeoutMs: 10 },
    ),
    { code: "MEDIA_TIMEOUT" },
  );
  release({
    hasMedia: true,
    type: "image",
    downloadMediaStream: async () => {
      downloads++;
    },
  });
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(downloads, 0);
});
