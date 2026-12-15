"use strict";
const { execFile } = require("node:child_process");
const { promisify } = require("node:util");
const execute = promisify(execFile);
const validId = (id) => typeof id === "string" && /^[\w-]{11}$/.test(id);

async function search(input, { videoId } = {}) {
  const term = typeof input === "string" ? input.trim() : "";
  if (
    videoId
      ? !validId(videoId)
      : !term || term.length > 200 || /[\u0000-\u001f\u007f]/.test(term)
  )
    throw new Error("Consulta inválida: use até 200 caracteres em uma linha.");
  // Searching by ID works for indexed public videos without retrieving the
  // media page; only accept an exact ID from the results below.
  const target = `ytsearch3:${videoId || term}`;
  let stdout;
  try {
    ({ stdout } = await execute(
      process.env.YT_DLP_PATH || "yt-dlp",
      [
        "--ignore-config",
        "--no-cookies",
        "--no-cookies-from-browser",
        "--no-cache-dir",
        "--flat-playlist",
        "--playlist-end",
        "3",
        "--skip-download",
        "--dump-json",
        "--",
        target,
      ],
      { timeout: 25000, maxBuffer: 512 * 1024, windowsHide: true },
    ));
  } catch (error) {
    if (error.code === "ENOENT")
      throw new Error(
        "yt-dlp não encontrado. Instale-o ou configure YT_DLP_PATH.",
      );
    throw new Error("A consulta ao YouTube falhou ou excedeu o prazo.");
  }
  const entries = [];
  for (const line of stdout.split("\n")) {
    if (!line.trim()) continue;
    let item;
    try {
      item = JSON.parse(line);
    } catch {
      throw new Error("Resposta inválida do yt-dlp.");
    }
    if (!validId(item?.id) || (videoId && item.id !== videoId)) continue;
    const seconds = item.duration;
    entries.push({
      id: item.id,
      snippet: {
        title: item.title,
        channelTitle: item.channel || item.uploader,
        thumbnails: {
          medium: { url: item.thumbnail },
        },
      },
      contentDetails: {
        duration:
          Number.isFinite(seconds) && seconds >= 0 && seconds <= 8640000
            ? `PT${Math.floor(seconds)}S`
            : null,
      },
    });
    if (entries.length === 3) break;
  }
  return entries;
}
module.exports = { search };
