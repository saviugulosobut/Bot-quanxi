"use strict";
// Comandos de download com yt-dlp: !ytaudio, !ytvideo, !ytinfo e !ytdoctor.
const { MessageMedia } = require("../core/whatsapp-values");
const engine = require("../downloads/ytdlp");
const { search } = require("../systems/ytdlp-search");

const active = new Set();
const cooldown = new Map();
const COOLDOWN_MS = 20_000;
const DOCUMENT_ABOVE = 16 * 1024 * 1024;
const HEIGHTS = new Set(["240", "360", "480", "720"]);
const SEARCH_ERRORS = /^(Consulta inválida|yt-dlp não encontrado|A consulta ao YouTube)/;

// Link ou ID → URL; outro texto vira busca no YouTube (primeiro resultado).
async function resolve(text) {
  const url = engine.parseUrl(text);
  if (url) return { url };
  if (/^[a-z][a-z0-9+.-]*:/i.test(text.trim()))
    return { error: "Informe um link HTTPS de uma plataforma suportada." };
  const results = await search(text);
  const first = results[0];
  if (!first) return { error: "Nada encontrado para essa busca." };
  return { url: `https://www.youtube.com/watch?v=${first.id}`, picked: first.snippet?.title };
}

function explain(error) {
  if (error instanceof engine.DownloadError) return `⚠️ ${error.message}`;
  if (error instanceof Error && SEARCH_ERRORS.test(error.message)) return `⚠️ ${error.message}`;
  return "⚠️ O pedido falhou por um erro inesperado. Nada foi enviado.";
}

async function deliver(c, kind, raw) {
  let text = String(raw || "").trim();
  let height = 480;
  if (kind === "video") {
    const parts = text.split(/\s+/);
    if (parts.length > 1 && HEIGHTS.has(parts.at(-1))) {
      height = Number(parts.pop());
      text = parts.join(" ");
    }
  }
  if (!text) return `Use ${c.prefix}${kind === "audio" ? "ytaudio" : "ytvideo"} link ou busca.`;
  if (active.has(c.actor)) return "⏳ Você já tem um download em andamento. Aguarde terminar.";
  const wait = (cooldown.get(c.actor) || 0) - Date.now();
  if (wait > 0) return `⏳ Aguarde ${Math.ceil(wait / 1000)}s para baixar de novo.`;
  active.add(c.actor);
  try {
    const target = await resolve(text);
    if (target.error) return `⚠️ ${target.error}`;
    if (c.message)
      await c.message.reply(`⏬ Baixando${target.picked ? `: ${target.picked}` : ""}… pode levar cerca de um minuto.`);
    const out = await engine.download(target.url, { kind, height });
    if (c.isActive && !c.isActive()) return;
    const media = new MessageMedia(out.mime, out.buffer.toString("base64"), out.filename);
    try {
      await require("../systems/media-send").sendMedia(c, media, {
        caption: out.meta.title,
        sendMediaAsDocument: out.size > DOCUMENT_ABOVE,
      });
    } catch {
      return "⚠️ Não consegui confirmar o envio do arquivo. Veja a conversa antes de repetir.";
    }
  } catch (error) {
    return explain(error);
  } finally {
    active.delete(c.actor);
    cooldown.set(c.actor, Date.now() + COOLDOWN_MS);
    while (cooldown.size > 500) cooldown.delete(cooldown.keys().next().value);
  }
}

module.exports = (reg) => {
  const add = (d) => reg.add({ category: "Downloads", ...d });
  add({
    name: "ytaudio",
    usage: "link ou busca",
    required: true,
    description: "Baixa o áudio (MP3) de um vídeo com o yt-dlp",
    run: (c) => deliver(c, "audio", c.text),
  });
  add({
    name: "ytvideo",
    usage: "link ou busca [240|360|480|720]",
    required: true,
    description: "Baixa o vídeo (MP4, 480p por padrão) com o yt-dlp",
    run: (c) => deliver(c, "video", c.text),
  });
  add({
    name: "ytinfo",
    usage: "link ou busca",
    required: true,
    description: "Mostra título, canal e duração sem baixar nada",
    run: async (c) => {
      try {
        const target = await resolve(String(c.text || "").trim());
        if (target.error) return `⚠️ ${target.error}`;
        const meta = await engine.info(target.url);
        const minutes = meta.duration === null ? "?" : `${Math.floor(meta.duration / 60)}:${String(Math.floor(meta.duration % 60)).padStart(2, "0")}`;
        return `🎬 ${meta.title}\nCanal: ${meta.uploader || "desconhecido"}\nDuração: ${minutes}`;
      } catch (error) {
        return explain(error);
      }
    },
  });
  add({
    name: "ytdoctor",
    permission: "dono",
    description: "Verifica yt-dlp, FFmpeg e o runtime JavaScript",
    run: async () => {
      const d = await engine.doctor();
      const mark = (v) => (v ? `✅ ${v}` : "❌ não encontrado");
      return `🛠️ DIAGNÓSTICO DE DOWNLOADS\nyt-dlp: ${mark(d.ytdlp)}\nFFmpeg: ${mark(d.ffmpeg)}\nNode: ${d.node}\nDeno: ${mark(d.deno)}\nSem yt-dlp ou FFmpeg os downloads falham; o YouTube exige um runtime JavaScript (Node serve).`;
    },
  });
};
