"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { buildRegistry } = require("../src/core/build-registry");

test("baixar e tocar enviam o arquivo do yt-dlp e recusam links de fora", async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "fake-ytdlp-"));
  const fake = path.join(dir, "yt-dlp");
  fs.writeFileSync(fake, `#!${process.execPath}
const a = process.argv, out = a[a.indexOf("-o") + 1];
require("fs").writeFileSync(out.replace("%(ext)s", a.includes("-x") ? "mp3" : "mp4"), "x");
`, { mode: 0o755 });
  const old = process.env.YT_DLP_PATH;
  process.env.YT_DLP_PATH = fake;
  t.after(() => {
    if (old === undefined) delete process.env.YT_DLP_PATH;
    else process.env.YT_DLP_PATH = old;
    fs.rmSync(dir, { recursive: true, force: true });
  });
  const reg = buildRegistry(), sent = [];
  const c = { chatId: "g", client: { sendMessage: async (id, media) => sent.push(media.mimetype) } };
  await reg.get("baixar").run({ ...c, text: "https://www.tiktok.com/@a/video/1" });
  await reg.get("tocar").run({ ...c, text: "kick back" });
  assert.deepEqual(sent, ["video/mp4", "audio/mpeg"]);
  assert.match(await reg.get("baixar").run({ ...c, text: "https://127.0.0.1/x" }), /link https/);
  process.env.YT_DLP_PATH = path.join(dir, "nao-existe");
  assert.match(await reg.get("tocar").run({ ...c, text: "kick back" }), /Falta o yt-dlp/);
});
