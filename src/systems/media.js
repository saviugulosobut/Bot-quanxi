"use strict";
const { spawn } = require("node:child_process");
const path = require("node:path");
const fs = require("node:fs");
const os = require("node:os");
const { Readable } = require("node:stream");
const { createFrameSource } = require("./frame-source");
const { MessageMedia } = require("../core/whatsapp-values");
const MAX_INPUT = 8 * 1024 * 1024;
function convert(
  buffer,
  output,
  { filter, inputFormat, max = 8 * 1024 * 1024, animated = false, raw } = {},
) {
  return new Promise((resolve, reject) => {
    if (
      !raw &&
      (!Buffer.isBuffer(buffer) || !buffer.length || buffer.length > MAX_INPUT)
    )
      return reject(new Error("mídia vazia ou muito grande"));
    const formats = {
      png: ["-f", "image2pipe", "-vcodec", "png"],
      webp: ["-f", "webp", "-vcodec", "libwebp"],
      gif: ["-f", "gif"],
      mp4: [
        "-f",
        "mp4",
        "-movflags",
        "frag_keyframe+empty_moov",
        "-c:v",
        "libx264",
        "-pix_fmt",
        "yuv420p",
      ],
    };
    if (!formats[output]) return reject(new Error("formato inválido"));
    const format = raw
      ? [
          "-f",
          "rawvideo",
          "-pixel_format",
          "rgba",
          "-video_size",
          `${raw.width}x${raw.height}`,
          "-framerate",
          "10",
        ]
      : inputFormat === "webp"
        ? ["-f", "webp_pipe"]
        : [];
    // O cabeçalho do WebP animado é corrigido no fim, então não pode sair por pipe.
    const tempDir =
      output === "webp" && animated
        ? fs.mkdtempSync(path.join(os.tmpdir(), "quanxi-webp-"))
        : null;
    const temp = tempDir && path.join(tempDir, "saida.webp");
    const child = spawn(
      "ffmpeg",
      [
        "-v",
        "error",
        "-max_alloc",
        "67108864",
        "-threads",
        "1",
        "-protocol_whitelist",
        "pipe",
        ...format,
        "-i",
        "pipe:0",
        "-an",
        ...(animated ? ["-t", "8"] : ["-frames:v", "1"]),
        ...(filter ? ["-vf", filter] : []),
        ...formats[output],
        ...(temp ? ["-loop", "0", "-y", temp] : ["pipe:1"]),
      ],
      { stdio: ["pipe", "pipe", "ignore"] },
    );
    let size = 0,
      finished = false;
    const parts = [];
    const timer = setTimeout(() => {
      child.kill("SIGKILL");
      done(new Error("tempo de conversão excedido"));
    }, 12000);
    function done(err, value) {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      if (tempDir) fs.rmSync(tempDir, { recursive: true, force: true });
      if (err) reject(err);
      else resolve(value);
    }
    child.on("error", done);
    child.stdout.on("data", (chunk) => {
      size += chunk.length;
      if (size > max) {
        child.kill("SIGKILL");
        done(new Error("resultado muito grande"));
      } else parts.push(chunk);
    });
    child.on("close", (code) => {
      if (finished) return;
      if (code === 0 && temp) {
        try {
          if (fs.statSync(temp).size > max)
            return done(new Error("resultado muito grande"));
          const data = fs.readFileSync(temp);
          return data.length
            ? done(null, data)
            : done(new Error("conversão falhou"));
        } catch {
          return done(new Error("conversão falhou"));
        }
      }
      if (code === 0 && size) done(null, Buffer.concat(parts));
      else done(new Error("conversão falhou"));
    });
    child.stdin.on("error", () => {});
    if (raw) {
      const stream = Readable.from(buffer);
      stream.on("error", (err) => {
        child.kill("SIGKILL");
        done(err);
      });
      child.on("close", () => stream.destroy());
      stream.pipe(child.stdin);
    } else child.stdin.end(buffer);
  });
}
async function stickerConvert(buffer, format) {
  if (
    !Buffer.isBuffer(buffer) ||
    buffer.length > MAX_INPUT ||
    buffer.subarray(0, 4).toString() !== "RIFF" ||
    buffer.subarray(8, 12).toString() !== "WEBP"
  )
    throw new Error("conversão falhou: figurinha WebP inválida");
  const source = createFrameSource(buffer, format);
  const filter =
    format === "png"
      ? "scale=512:512:force_original_aspect_ratio=decrease"
      : "scale=512:512:force_original_aspect_ratio=decrease,pad=512:512:(ow-iw)/2:(oh-ih)/2";
  try {
    const info = await source.ready;
    if (info.static)
      return await convert(buffer, format, { inputFormat: "webp", filter });
    return await convert(source.frames(), format, {
      raw: { width: info.width, height: info.height },
      filter,
      animated: format !== "png",
    });
  } finally {
    await source.close();
  }
}
function stickerToPng(buffer) {
  return stickerConvert(buffer, "png");
}
async function quotedMedia(c, types, { timeoutMs = 45000, validate } = {}) {
  let stream,
    timedOut = false,
    timer;
  const timeoutError = () =>
    Object.assign(new Error("tempo de download excedido"), {
      code: "MEDIA_TIMEOUT",
    });
  function destroyStream(value) {
    try {
      value?.destroy?.();
    } catch {
      /* The browser will release it on reconnect. */
    }
  }
  async function read() {
    const message = c.message.hasQuotedMsg
      ? await c.message.getQuotedMessage()
      : c.message;
    if (timedOut) throw timeoutError();
    if (!message?.hasMedia || !types.includes(message.type)) return null;
    validate?.(message);
    if (Number(message.rawData?.size || 0) > MAX_INPUT)
      throw new Error("mídia excede 8 MB");
    if (typeof message.downloadMediaStream !== "function")
      throw new Error("download de mídia seguro indisponível");
    const media = await message.downloadMediaStream({ chunkSize: 256 * 1024 });
    if (timedOut) {
      destroyStream(media?.stream);
      throw timeoutError();
    }
    if (!media?.stream || !media.mimetype) throw new Error("mídia ausente");
    stream = media.stream;
    const parts = [];
    let size = 0;
    for await (const chunk of stream) {
      size += chunk.length;
      if (size > MAX_INPUT) throw new Error("mídia excede 8 MB");
      parts.push(chunk);
    }
    const buffer = Buffer.concat(parts, size);
    return {
      buffer,
      media: new MessageMedia(
        media.mimetype,
        buffer.toString("base64"),
        media.filename,
      ),
      message,
    };
  }
  try {
    return await Promise.race([
      read(),
      new Promise((_, reject) => {
        timer = setTimeout(() => {
          timedOut = true;
          destroyStream(stream);
          try {
            Promise.resolve(c.lifecycle?.restart?.()).catch(() => {});
          } catch {
            /* best effort */
          }
          reject(timeoutError());
        }, timeoutMs);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}
function textSvg(text, animated = false) {
  const esc = (s) =>
    s.replace(/[&<>]/g, (x) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[x]);
  const rows = (text.match(/.{1,13}/gu) || []).slice(0, 4);
  return Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512"><rect width="512" height="512" rx="52" fill="${animated ? "#322034" : "#1b131d"}"/><circle cx="256" cy="256" r="223" fill="none" stroke="#a74054" stroke-width="10"/><text x="256" y="${255 - (rows.length - 1) * 28}" text-anchor="middle" dominant-baseline="middle" font-family="sans-serif" fill="#fff" font-size="40">${rows.map((s, i) => `<tspan x="256" dy="${i ? 56 : 0}">${esc(s)}</tspan>`).join("")}</text></svg>`,
  );
}
const assets = new Map();
function asset(name) {
  if (!assets.has(name))
    assets.set(
      name,
      MessageMedia.fromFilePath(
        path.join(__dirname, "../../assets/quanxi", name + ".png"),
      ),
    );
  return assets.get(name);
}
module.exports = {
  convert,
  stickerConvert,
  stickerToPng,
  quotedMedia,
  textSvg,
  asset,
};
