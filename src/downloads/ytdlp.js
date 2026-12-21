"use strict";
// Motor de downloads com yt-dlp. Sem shell (spawn com lista de argumentos), sem
// cookies, sem contornar login, bloqueio ou DRM: se a plataforma não libera o
// conteúdo, o usuário recebe o motivo e nada é enviado. O sucesso só é
// declarado depois de existir um arquivo válido, dentro dos limites.
const { spawn } = require("node:child_process");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");

class DownloadError extends Error {
  constructor(code, message) {
    super(message);
    this.name = "DownloadError";
    this.code = code;
  }
}

const DOMAINS = [
  "youtube.com", "youtu.be", "tiktok.com", "instagram.com", "twitter.com",
  "x.com", "soundcloud.com", "facebook.com", "fb.watch",
];
const BASE = [
  "--ignore-config", "--no-cookies", "--no-cookies-from-browser", "--no-cache-dir",
  "--no-warnings", "--no-playlist", "--socket-timeout", "15", "--retries", "2",
];
const PREFIX = "quanxi-dl-";
const defaultState = { noRuntimeFlag: false, swept: false };

// Aceita ID de vídeo (11 caracteres) ou link HTTPS de plataforma conhecida.
function parseUrl(input) {
  const text = typeof input === "string" ? input.trim() : "";
  if (!text || text.length > 500 || /[\u0000-\u001f\u007f\s]/.test(text)) return null;
  if (/^[\w-]{11}$/.test(text)) return `https://www.youtube.com/watch?v=${text}`;
  let url;
  try {
    url = new URL(text);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" || url.username || url.password || url.port) return null;
  const host = url.hostname.toLowerCase();
  if (!DOMAINS.some((d) => host === d || host.endsWith("." + d))) return null;
  url.hash = "";
  return url.href;
}

function limits(env = process.env) {
  const num = (value, fallback, min, max) => {
    const n = Number(value);
    return Number.isFinite(n) && n >= min && n <= max ? n : fallback;
  };
  return {
    maxSeconds: num(env.YTDLP_MAX_SECONDS, 600, 30, 3600),
    maxBytes: num(env.YTDLP_MAX_MB, 30, 1, 200) * 1024 * 1024,
    timeoutMs: num(env.YTDLP_TIMEOUT_SECONDS, 180, 30, 900) * 1000,
  };
}

// Limite de downloads simultâneos, com fila curta.
function createLimiter(maxActive, maxWaiting) {
  let active = 0;
  const waiting = [];
  const release = () => {
    const next = waiting.shift();
    if (next) next();
    else active--;
  };
  return async function limited(task) {
    if (active >= maxActive) {
      if (waiting.length >= maxWaiting)
        throw new DownloadError("BUSY", "Há downloads demais em andamento. Tente de novo em instantes.");
      await new Promise((resolve) => waiting.push(resolve));
    } else active++;
    try {
      return await task();
    } finally {
      release();
    }
  };
}
const shared = createLimiter(2, 6);

function defaultRun(bin, args, { timeoutMs = 60000, cwd } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(bin, args, { cwd, windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
    let out = "";
    let err = "";
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      child.kill("SIGKILL");
    }, timeoutMs);
    child.stdout.on("data", (d) => {
      if (out.length < 2_000_000) out += d;
    });
    child.stderr.on("data", (d) => {
      if (err.length < 65_536) err += d;
    });
    child.on("error", (error) => {
      clearTimeout(timer);
      reject(error);
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      resolve({ code: timedOut ? null : code, stdout: out, stderr: err, timedOut });
    });
  });
}

// Traduz a saída de erro do yt-dlp para um motivo claro (sem ecoar URLs).
function classify(stderr = "") {
  const text = String(stderr);
  const rules = [
    [/private video|members[- ]only|join this channel/i, "PRIVATE", "Esse conteúdo é privado ou restrito a membros."],
    [/sign in to confirm|not a bot|login required|log in|cookies/i, "LOGIN_REQUIRED", "A plataforma exigiu login ou verificação. Não dá para baixar isso."],
    [/drm/i, "DRM", "Esse conteúdo é protegido por DRM e não pode ser baixado."],
    [/not available in your country|geo[- ]?restrict|blocked it|copyright/i, "BLOCKED", "Esse conteúdo está bloqueado nesta região ou por direitos autorais."],
    [/video unavailable|is not available|has been removed|no longer available|does not exist|deleted/i, "UNAVAILABLE", "Esse conteúdo não está disponível."],
    [/http error 429|too many requests/i, "RATE_LIMITED", "A plataforma limitou as requisições. Tente de novo mais tarde."],
    [/unsupported url/i, "UNSUPPORTED", "Esse link não é suportado."],
    [/requested format is not available/i, "NO_FORMAT", "Não há um formato disponível nessa qualidade. Tente outra."],
    [/ffmpeg|ffprobe/i, "NO_FFMPEG", "O FFmpeg não está instalado ou configurado no servidor."],
    [/larger than max-filesize|file is larger/i, "TOO_BIG", "O arquivo passa do tamanho máximo permitido."],
  ];
  for (const [pattern, code, message] of rules)
    if (pattern.test(text)) return new DownloadError(code, message);
  return new DownloadError("DOWNLOAD_FAILED", "Não consegui baixar esse conteúdo.");
}

// Executa o yt-dlp. Usa o runtime JavaScript exigido pelo YouTube (node, por
// padrão) e, se a versão instalada não conhece a opção, tenta de novo sem ela.
async function ytdlp(args, opts, deps = {}) {
  const env = deps.env || process.env;
  const run = deps.run || defaultRun;
  const bin = deps.bin || env.YT_DLP_PATH || "yt-dlp";
  const state = deps.state || defaultState;
  const runtimeEnv = env.YTDLP_JS_RUNTIME;
  const runtime = /^[a-z]+(?::[\w./\\:-]+)?$/i.test(runtimeEnv || "") ? runtimeEnv : "node";
  const wantsRuntime = runtimeEnv !== "off" && !state.noRuntimeFlag;
  const ffmpeg = env.FFMPEG_PATH && !env.FFMPEG_PATH.startsWith("-") ? ["--ffmpeg-location", env.FFMPEG_PATH] : [];
  const build = (withRuntime) => [
    ...BASE, ...ffmpeg, ...(withRuntime ? ["--js-runtimes", runtime] : []), ...args,
  ];
  const call = async (list) => {
    let result;
    try {
      result = await run(bin, list, opts);
    } catch (error) {
      if (error?.code === "ENOENT")
        throw new DownloadError("NO_YTDLP", "yt-dlp não encontrado. Instale-o ou configure YT_DLP_PATH.");
      throw error;
    }
    if (result.timedOut)
      throw new DownloadError("TIMEOUT", "O download demorou demais e foi cancelado.");
    return result;
  };
  let result = await call(build(wantsRuntime));
  if (
    wantsRuntime && result.code !== 0 &&
    /js-runtimes/.test(result.stderr) && /no such option|unrecognized/i.test(result.stderr)
  ) {
    state.noRuntimeFlag = true;
    result = await call(build(false));
  }
  return result;
}

const clean = (value, max) =>
  String(value ?? "").replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);

// Metadados sem baixar a mídia. Recusa lives, playlists e vídeos longos.
async function info(url, deps = {}) {
  const lim = deps.limits || limits(deps.env);
  const result = await ytdlp(["--skip-download", "--dump-single-json", "--", url], { timeoutMs: 40_000 }, deps);
  if (result.code !== 0) throw classify(result.stderr);
  let data;
  try {
    data = JSON.parse(result.stdout);
  } catch {
    throw new DownloadError("BAD_RESPONSE", "Resposta inválida do yt-dlp.");
  }
  if (data?._type === "playlist")
    throw new DownloadError("UNSUPPORTED", "Playlists não são suportadas. Envie o link de um único vídeo.");
  const meta = {
    id: clean(data?.id, 64),
    title: clean(data?.title, 150),
    uploader: clean(data?.channel || data?.uploader, 80),
    duration: Number.isFinite(data?.duration) ? data.duration : null,
    live: data?.is_live === true || ["is_live", "is_upcoming"].includes(data?.live_status),
  };
  if (meta.live)
    throw new DownloadError("LIVE", "Transmissões ao vivo não podem ser baixadas.");
  if (meta.duration !== null && meta.duration > lim.maxSeconds)
    throw new DownloadError("TOO_LONG", `O conteúdo passa de ${Math.floor(lim.maxSeconds / 60)} minutos, o limite permitido.`);
  return meta;
}

function looksValid(buffer, ext) {
  if (ext === "mp3")
    return buffer.subarray(0, 3).toString() === "ID3" || (buffer[0] === 255 && (buffer[1] & 224) === 224);
  return buffer.subarray(4, 8).toString() === "ftyp";
}
const slug = (text) => String(text).toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);

async function sweepStale(now = Date.now(), dir = os.tmpdir()) {
  for (const name of await fs.readdir(dir).catch(() => [])) {
    if (!name.startsWith(PREFIX)) continue;
    const full = path.join(dir, name);
    const stat = await fs.stat(full).catch(() => null);
    if (stat && now - stat.mtimeMs > 3_600_000)
      await fs.rm(full, { recursive: true, force: true }).catch(() => {});
  }
}

// kind: "audio" (MP3) ou "video" (MP4, até `height`p). A pasta temporária é
// sempre apagada, dê certo ou não. Devolve o arquivo em memória.
async function download(url, { kind = "audio", height = 480 } = {}, deps = {}) {
  const lim = deps.limits || limits(deps.env);
  const limiter = deps.limiter || shared;
  const state = deps.state || defaultState;
  if (!["audio", "video"].includes(kind)) throw new DownloadError("BAD_REQUEST", "Tipo de download inválido.");
  const h = [144, 240, 360, 480, 720, 1080].includes(Number(height)) ? Number(height) : 480;
  return limiter(async () => {
    if (!state.swept) {
      state.swept = true;
      await sweepStale();
    }
    const meta = await info(url, deps);
    const dir = await fs.mkdtemp(path.join(deps.tmpdir || os.tmpdir(), PREFIX));
    try {
      const format =
        kind === "audio"
          ? ["-f", "bestaudio/best", "-x", "--audio-format", "mp3", "--audio-quality", "5"]
          : ["-f", `bv*[height<=${h}][ext=mp4]+ba[ext=m4a]/b[height<=${h}][ext=mp4]/b[height<=${h}]/b`, "--merge-output-format", "mp4"];
      const result = await ytdlp(
        [
          ...format,
          "--max-filesize", `${Math.floor(lim.maxBytes / 1024 / 1024)}M`,
          "--no-part", "--restrict-filenames", "--no-mtime",
          "-o", path.join(dir, "%(id)s.%(ext)s"), "--", url,
        ],
        { timeoutMs: lim.timeoutMs, cwd: dir },
        deps,
      );
      if (result.code !== 0) throw classify(result.stderr);
      const files = (await fs.readdir(dir)).filter((f) => !f.startsWith(".") && !/\.(part|ytdl|temp)$/i.test(f));
      if (files.length !== 1)
        throw new DownloadError("DOWNLOAD_FAILED", "Não consegui baixar esse conteúdo.");
      const file = path.join(dir, files[0]);
      const { size } = await fs.stat(file);
      if (size === 0) throw new DownloadError("BAD_FILE", "O arquivo baixado veio vazio.");
      if (size > lim.maxBytes)
        throw new DownloadError("TOO_BIG", `O arquivo passa de ${Math.floor(lim.maxBytes / 1024 / 1024)} MB, o limite permitido.`);
      const ext = kind === "audio" ? "mp3" : "mp4";
      const buffer = await fs.readFile(file);
      if (!looksValid(buffer, ext))
        throw new DownloadError("BAD_FILE", "O arquivo baixado não é um " + ext.toUpperCase() + " válido.");
      return {
        meta, buffer, size, ext,
        mime: ext === "mp3" ? "audio/mpeg" : "video/mp4",
        filename: `${slug(meta.title) || slug(meta.id) || "arquivo"}.${ext}`,
      };
    } finally {
      await fs.rm(dir, { recursive: true, force: true }).catch(() => {});
    }
  });
}

// Diagnóstico para o proprietário: o que está instalado e funcionando.
async function doctor(deps = {}) {
  const env = deps.env || process.env;
  const run = deps.run || defaultRun;
  const first = async (bin, args) => {
    try {
      const result = await run(bin, args, { timeoutMs: 8000 });
      return result.code === 0 ? String(result.stdout).split("\n")[0].trim().slice(0, 80) : null;
    } catch {
      return null;
    }
  };
  return {
    ytdlp: await first(deps.bin || env.YT_DLP_PATH || "yt-dlp", ["--version"]),
    ffmpeg: await first(env.FFMPEG_PATH || "ffmpeg", ["-version"]),
    node: process.version,
    deno: await first("deno", ["--version"]),
  };
}

module.exports = {
  DownloadError, parseUrl, limits, createLimiter, classify, info, download, doctor, sweepStale,
};
