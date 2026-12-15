"use strict";
const { json, request } = require("../systems/http");
const { MessageMedia } = require("../core/whatsapp-values");
const { clipText } = require("../core/external-format");
const validVideoId = (id) => typeof id === "string" && /^[\w-]{11}$/.test(id);
const idFrom = (input) => {
  if (/^[\w-]{11}$/.test(input)) return input;
  try {
    const u = new URL(input);
    if (u.protocol !== "https:") return null;
    const value =
      u.hostname === "youtu.be"
        ? u.pathname.slice(1)
        : ["www.youtube.com", "youtube.com", "m.youtube.com"].includes(
              u.hostname,
            )
          ? u.searchParams.get("v")
          : null;
    return /^[\w-]{11}$/.test(value || "") ? value : null;
  } catch {
    return null;
  }
};
const duration = (iso) => {
  if (typeof iso !== "string" || iso.length > 40) return "indisponível";
  const m =
    /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:\.\d+)?)S)?)?$/.exec(iso);
  if (!m || !m.slice(1).some(Boolean)) return "indisponível";
  return m
    .slice(1)
    .map((value, i) => (value ? value + ["d", "h", "m", "s"][i] : ""))
    .filter(Boolean)
    .join(" ");
};
async function youtube(resource, params) {
  return json(
    `https://www.googleapis.com/youtube/v3/${resource}?${new URLSearchParams({ ...params, key: process.env.YOUTUBE_API_KEY })}`,
  );
}
function thumbnailUrl(item) {
  for (const value of [
    item?.snippet?.thumbnails?.medium?.url,
    item?.snippet?.thumbnails?.default?.url,
  ]) {
    if (typeof value !== "string" || value.length > 500) continue;
    try {
      const url = new URL(value);
      if (
        url.protocol === "https:" &&
        url.hostname === "i.ytimg.com" &&
        !url.username &&
        !url.password &&
        !url.port
      )
        return url.href;
    } catch {
      /* An invalid thumbnail is omitted. */
    }
  }
  return null;
}
function summary(item) {
  const s = item?.snippet || {};
  const thumb = thumbnailUrl(item);
  return `🎬 ${clipText(s.title, 180, "Sem título")}\n${clipText(s.channelTitle, 160, "Canal indisponível")} · ${duration(item?.contentDetails?.duration)}\nhttps://www.youtube.com/watch?v=${item.id}${thumb ? "\nMiniatura: " + thumb : ""}`;
}
async function resultWithThumb(c, text, item) {
  const thumb = thumbnailUrl(item);
  if (!thumb || !c.client?.sendMessage || text.length > 1024) return text;
  let image;
  try {
    const url = new URL(thumb);
    if (
      url.protocol !== "https:" ||
      url.hostname !== "i.ytimg.com" ||
      url.username ||
      url.password ||
      url.port
    )
      return text;
    image = await request(url, { max: 512 * 1024 });
    if (
      image.type.split(";")[0] !== "image/jpeg" ||
      image.data.subarray(0, 3).toString("hex") !== "ffd8ff"
    )
      return text;
  } catch {
    return text;
  }
  // A failed send can already have reached WhatsApp; do not send the text a
  // second time when its outcome is unknown.
  await c.client.sendMessage(
    c.chatId,
    new MessageMedia(
      "image/jpeg",
      image.data.toString("base64"),
      "youtube.jpg",
    ),
    { caption: text },
  );
  return undefined;
}
module.exports = (reg) => {
  const add = (def) =>
    reg.add({
      category: "YouTube",
      required: true,
      ...def,
      run: async (c) => {
        if (process.env.YOUTUBE_API_KEY) return def.run(c);
        if (def.name === "playlist")
          return "⚠️ A busca de playlists precisa de YOUTUBE_API_KEY.";
        const videoId = def.name === "ytinfo" ? idFrom(c.text) : undefined;
        if (def.name === "ytinfo" && !videoId)
          return "Informe um link ou ID de vídeo válido.";
        try {
          const results = await require("../systems/ytdlp-search").search(
            c.text,
            { videoId },
          );
          return results.length
            ? resultWithThumb(c, results.map(summary).join("\n\n"), results[0])
            : def.name === "ytinfo"
              ? "Vídeo não encontrado na busca pública."
              : "Nenhum vídeo encontrado.";
        } catch (error) {
          return `⚠️ ${error.message}`;
        }
      },
    });
  add({
    name: "ytsearch",
    aliases: ["yt", "play", "video"],
    usage: "nome do vídeo",
    example: "Giorno Theme",
    description: "Pesquisa vídeos reais com duração e miniatura",
    run: async (c) => {
      const d = await youtube("search", {
        part: "snippet",
        type: "video",
        maxResults: "3",
        q: c.text,
      });
      if (!Array.isArray(d?.items)) throw Error("Resposta de busca inválida");
      const ids = [
        ...new Set(
          d.items
            .slice(0, 3)
            .map((i) => i?.id?.videoId)
            .filter(validVideoId),
        ),
      ];
      if (!ids.length) return "Nenhum vídeo encontrado.";
      const details = await youtube("videos", {
        part: "snippet,contentDetails",
        id: ids.join(","),
      });
      if (!Array.isArray(details?.items))
        throw Error("Resposta de vídeos inválida");
      const wanted = new Set(ids);
      const byId = new Map(
        details.items
          .slice(0, 100)
          .filter((x) => wanted.has(x?.id))
          .map((x) => [x.id, x]),
      );
      const results = ids
        .filter((id) => byId.has(id))
        .map((id) => byId.get(id));
      return results.length
        ? resultWithThumb(c, results.map(summary).join("\n\n"), results[0])
        : "Nenhum vídeo disponível.";
    },
  });
  add({
    name: "ytinfo",
    usage: "link ou ID",
    description: "Consulta detalhes de um vídeo",
    run: async (c) => {
      const id = idFrom(c.text);
      if (!id) return "Informe um link ou ID de vídeo válido.";
      const result = await youtube("videos", {
        part: "snippet,contentDetails",
        id,
      });
      if (!Array.isArray(result?.items))
        throw Error("Resposta de vídeos inválida");
      const item = result.items.slice(0, 100).find((entry) => entry?.id === id);
      return item
        ? resultWithThumb(c, summary(item), item)
        : "Vídeo não encontrado.";
    },
  });
  add({
    name: "playlist",
    usage: "termo de busca",
    description: "Pesquisa playlists do YouTube",
    run: async (c) => {
      const d = await youtube("search", {
        part: "snippet",
        type: "playlist",
        maxResults: "3",
        q: c.text,
      });
      if (!Array.isArray(d?.items))
        throw Error("Resposta de playlists inválida");
      return (
        d.items
          .slice(0, 3)
          .filter(
            (x) =>
              typeof x?.id?.playlistId === "string" &&
              /^[\w-]{1,128}$/.test(x.id.playlistId),
          )
          .map(
            (x) =>
              `📺 ${clipText(x.snippet?.title, 180, "Sem título")}\n${clipText(x.snippet?.channelTitle, 160, "Canal indisponível")}\nhttps://www.youtube.com/playlist?list=${x.id.playlistId}`,
          )
          .join("\n\n") || "Nenhuma playlist encontrada."
      );
    },
  });
};
module.exports.idFrom = idFrom;
