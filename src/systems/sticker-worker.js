"use strict";
const { parentPort, workerData } = require("node:worker_threads");
const { Image } = require("node-webpmux");
function paint(canvas, width, frame, pixels, bg) {
  for (let y = 0; y < frame.height; y++)
    for (let x = 0; x < frame.width; x++) {
      const to = ((frame.y + y) * width + frame.x + x) * 4,
        from = (y * frame.width + x) * 4;
      if (!pixels) {
        canvas.set(bg, to);
        continue;
      }
      const alpha = pixels[from + 3];
      if (!frame.blend || alpha === 255) {
        canvas.set(pixels.subarray(from, from + 4), to);
        continue;
      }
      if (!alpha) continue;
      const oldAlpha = (canvas[to + 3] * (255 - alpha)) / 255,
        sum = alpha + oldAlpha;
      for (let c = 0; c < 3; c++)
        canvas[to + c] = Math.round(
          (pixels[from + c] * alpha + canvas[to + c] * oldAlpha) / sum,
        );
      canvas[to + 3] = Math.round(sum);
    }
}
async function main() {
  const image = new Image();
  await image.load(Buffer.from(workerData.buffer));
  if (
    !image.width ||
    !image.height ||
    image.width > 1024 ||
    image.height > 1024
  )
    throw Error("dimensões de figurinha não suportadas");
  if (!image.frames?.length) {
    parentPort.postMessage({ type: "ready", static: true });
    return;
  }
  if (image.frames.length > 180) throw Error("figurinha tem quadros demais");
  const background = Buffer.from(image.anim.bgColor || [0, 0, 0, 0]);
  const canvas = Buffer.alloc(image.width * image.height * 4).fill(background);
  await Image.initLib();
  async function* frames() {
    let elapsed = 0,
      emitted = 0;
    for (let i = 0; i < image.frames.length && elapsed < 8000; i++) {
      const frame = image.frames[i];
      if (
        !frame.width ||
        !frame.height ||
        frame.x + frame.width > image.width ||
        frame.y + frame.height > image.height
      )
        throw Error("quadro fora dos limites");
      const decoded = await image.getFrameData(i);
      if (decoded.length !== frame.width * frame.height * 4)
        throw Error("quadro inválido");
      paint(canvas, image.width, frame, decoded, background);
      if (workerData.format === "png") {
        yield canvas;
        return;
      }
      elapsed += Math.max(20, frame.delay);
      const count = Math.min(80, Math.max(1, Math.ceil(elapsed / 100)));
      if (emitted < count) {
        while (emitted < count) {
          yield canvas;
          emitted++;
        }
      }
      if (frame.dispose) paint(canvas, image.width, frame, null, background);
    }
  }
  const stream = frames();
  parentPort.on("message", async (msg) => {
    if (msg !== "next") return;
    try {
      const { value, done } = await stream.next();
      if (done) return parentPort.postMessage({ type: "done" });
      const bytes = Uint8Array.from(value);
      parentPort.postMessage({ type: "frame", bytes }, [bytes.buffer]);
    } catch (e) {
      parentPort.postMessage({
        type: "error",
        message: e.message || "quadro inválido",
      });
    }
  });
  parentPort.postMessage({
    type: "ready",
    width: image.width,
    height: image.height,
  });
}
main().catch((e) =>
  parentPort.postMessage({
    type: "error",
    message: e.message || "conversão falhou",
  }),
);
