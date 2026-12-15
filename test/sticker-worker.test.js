"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Resvg } = require("@resvg/resvg-js");
const { convert, stickerConvert, textSvg } = require("../src/systems/media");
const { createFrameSource } = require("../src/systems/frame-source");

test("quadros animados são lidos sob demanda e recurso é encerrado", async () => {
  const png = new Resvg(textSvg("QUANXI")).render().asPng();
  const source = await convert(png, "webp", {
    filter: "loop=loop=8:size=1:start=0",
    animated: true,
  });
  assert.ok(source.includes(Buffer.from("ANIM")));
  const reader = createFrameSource(source, "gif");
  try {
    const info = await reader.ready;
    assert.equal(info.static, undefined);
    const first = await reader.frames().next();
    assert.equal(first.done, false);
    assert.equal(first.value.length, info.width * info.height * 4);
    let ticks = 0;
    const clock = setInterval(() => ticks++, 5);
    let output;
    try {
      output = await stickerConvert(source, "gif");
    } finally {
      clearInterval(clock);
    }
    assert.ok(ticks > 2, "o laço principal continua atendendo temporizadores");
    assert.equal(output.subarray(0, 6).toString(), "GIF89a");
  } finally {
    await reader.close();
  }
  await assert.rejects(reader.frames().next(), /encerrado/);
});

test("figurinha malformada e dimensões excessivas são rejeitadas", async () => {
  const bad = Buffer.from("RIFFxxxxxxxxWEBP", "ascii");
  await assert.rejects(stickerConvert(bad, "png"));
  const png = new Resvg(
    '<svg xmlns="http://www.w3.org/2000/svg" width="1025" height="16"><rect width="1025" height="16" fill="red"/></svg>',
  )
    .render()
    .asPng();
  const webp = await convert(png, "webp");
  await assert.rejects(stickerConvert(webp, "png"), /dimensões/);
});

test("encerrar durante preparação libera a espera do chamador", async () => {
  const source = createFrameSource(Buffer.alloc(0), "png");
  const rejected = assert.rejects(source.ready, /encerrado/);
  await source.close();
  await rejected;
});
