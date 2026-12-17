"use strict";
const { execFile } = require("node:child_process");
const { promisify } = require("node:util");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const { MessageMedia } = require("../core/whatsapp-values");
const { sendMedia } = require("../systems/media-send");
const { platformUrl } = require("./downloads");
const execute = promisify(execFile);
const MAX = 15 * 1024 * 1024;
const domains = [
  "youtube.com", "youtu.be", "tiktok.com", "instagram.com", "x.com",
  "twitter.com", "pinterest.com", "pin.it", "facebook.com", "fb.watch",
  "soundcloud.com",
];
async function download(target, audio) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "quanxi-dl-"));
  try {
    await execute(
      process.env.YT_DLP_PATH || "yt-dlp",
      [
        "--ignore-config", "--no-cache-dir", "--no-playlist", "--playlist-items", "1",
        "--max-filesize", "15M", "--match-filter", "!is_live & duration <=? 600",
        "-o", path.join(dir, "arquivo.%(ext)s"),
        ...(audio
          ? ["-f", "bestaudio/best", "-x", "--audio-format", "mp3", "--audio-quality", "5"]
          : ["-S", "res:480,vcodec:h264,acodec:aac", "--merge-output-format", "mp4", "--remux-video", "mp4"]),
        "--", target,
      ],
      { timeout: 120000, maxBuffer: 1024 * 1024, windowsHide: true },
    );
    const name = "arquivo." + (audio ? "mp3" : "mp4");
    const stat = await fs.stat(path.join(dir, name)).catch(() => null);
    if (!stat || stat.size > MAX) return null;
    const data = await fs.readFile(path.join(dir, name));
    return new MessageMedia(audio ? "audio/mpeg" : "video/mp4", data.toString("base64"), name);
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
}
async function run(c, target, audio) {
  let media;
  try {
    media = await download(target, audio);
  } catch (error) {
    if (error.code === "ENOENT")
      return "🔧 Falta o yt-dlp. Meu dono precisa rodar: pkg install python && pip install -U yt-dlp";
    return "📥 Não consegui pegar esse. Pode ser privado, bloqueado ou o yt-dlp tá velho.";
  }
  if (!media) return "📥 Grande demais. Vai até 10 minutos e 15 MB.";
  if (c.isActive && !c.isActive()) return;
  await sendMedia(c, media, {}, { timeoutMs: 60000 });
}
module.exports = (reg) => {
  reg.add({
    name: "baixar",
    aliases: ["dl"],
    category: "Downloads",
    usage: "link",
    description: "Baixa vídeo do TikTok, Instagram, YouTube, X ou Pinterest",
    required: true,
    run: async (c) => {
      const url = platformUrl(c.text.trim(), domains);
      if (!url) return "📥 Me manda um link https do TikTok, Instagram, YouTube, X, Facebook ou Pinterest.";
      return run(c, url.href, false);
    },
  });
  reg.add({
    name: "tocar",
    category: "Downloads",
    usage: "nome ou link",
    description: "Manda a música em áudio",
    required: true,
    run: async (c) => {
      const text = c.text.trim();
      const url = platformUrl(text, domains);
      if (!url && (/^[a-z]+:\/\//i.test(text) || text.length > 200))
        return "📥 Me manda o nome da música ou um link https do YouTube, SoundCloud ou TikTok.";
      return run(c, url ? url.href : "ytsearch1:" + text, true);
    },
  });
};
