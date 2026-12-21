"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const engine = require("../src/downloads/ytdlp");

const OK_URL = "https://www.youtube.com/watch?v=dQw4w9WgXcQ";
const META = { id: "dQw4w9WgXcQ", title: "Música de teste", channel: "Canal", duration: 120 };
const infoOk = (meta = META) => ({ code: 0, stdout: JSON.stringify(meta), stderr: "" });
const MP3 = Buffer.concat([Buffer.from("ID3"), Buffer.alloc(2000, 1)]);
const MP4 = Buffer.concat([Buffer.alloc(4), Buffer.from("ftyp"), Buffer.alloc(2000, 1)]);
const LIMITS = { maxSeconds: 600, maxBytes: 1024 * 1024, timeoutMs: 5000 };

// run falso: responde info e, no download, escreve o arquivo na pasta do -o.
function fakeRun({ file = MP3, name = "dQw4w9WgXcQ.mp3", download } = {}) {
  const calls = [];
  const run = async (_bin, args) => {
    calls.push(args);
    if (args.includes("--dump-single-json")) return infoOk();
    const dir = path.dirname(args[args.indexOf("-o") + 1]);
    calls.dir = dir;
    if (download) return download(args, dir);
    fs.writeFileSync(path.join(dir, name), file);
    return { code: 0, stdout: "", stderr: "" };
  };
  run.calls = calls;
  return run;
}
const deps = (run, over = {}) => ({ run, limits: LIMITS, state: { swept: true }, env: {}, ...over });

test("parseUrl aceita plataformas conhecidas e recusa o resto", () => {
  assert.equal(engine.parseUrl(OK_URL + "#t=1"), OK_URL);
  assert.equal(engine.parseUrl("https://youtu.be/dQw4w9WgXcQ"), "https://youtu.be/dQw4w9WgXcQ");
  assert.equal(engine.parseUrl("dQw4w9WgXcQ"), OK_URL);
  for (const bad of [
    "http://youtube.com/watch?v=x", "https://user:pw@youtube.com/x", "https://youtube.com:8443/x",
    "https://youtube.com.evil.com/x", "https://evil.com/youtube.com", "https://127.0.0.1/x",
    "javascript:alert(1)", "file:///etc/passwd", "", "duas palavras",
  ])
    assert.equal(engine.parseUrl(bad), null, bad);
});

test("info devolve metadados limpos", async () => {
  const meta = await engine.info(OK_URL, deps(fakeRun()));
  assert.deepEqual([meta.id, meta.title, meta.uploader, meta.duration, meta.live], ["dQw4w9WgXcQ", "Música de teste", "Canal", 120, false]);
});

test("info recusa live, vídeo longo e playlist", async () => {
  const make = (m) => deps(async () => infoOk(m));
  await assert.rejects(engine.info(OK_URL, make({ ...META, is_live: true })), { code: "LIVE" });
  await assert.rejects(engine.info(OK_URL, make({ ...META, duration: 9999 })), { code: "TOO_LONG" });
  await assert.rejects(engine.info(OK_URL, make({ _type: "playlist" })), { code: "UNSUPPORTED" });
});

test("erros do yt-dlp viram motivos claros", async () => {
  const failing = (stderr) => deps(async () => ({ code: 1, stdout: "", stderr }));
  const cases = [
    ["ERROR: Private video. Sign in if you've been granted access", "PRIVATE"],
    ["ERROR: Sign in to confirm you’re not a bot", "LOGIN_REQUIRED"],
    ["ERROR: Video unavailable", "UNAVAILABLE"],
    ["ERROR: HTTP Error 429: Too Many Requests", "RATE_LIMITED"],
    ["ERROR: Unsupported URL: x", "UNSUPPORTED"],
    ["ERROR: ffprobe and ffmpeg not found", "NO_FFMPEG"],
    ["algo desconhecido", "DOWNLOAD_FAILED"],
  ];
  for (const [stderr, code] of cases)
    await assert.rejects(engine.info(OK_URL, failing(stderr)), { code }, stderr);
});

test("yt-dlp ausente e timeout têm mensagens próprias", async () => {
  const missing = deps(async () => { throw Object.assign(new Error("x"), { code: "ENOENT" }); });
  await assert.rejects(engine.info(OK_URL, missing), { code: "NO_YTDLP" });
  const slow = deps(async () => ({ code: null, stdout: "", stderr: "", timedOut: true }));
  await assert.rejects(engine.info(OK_URL, slow), { code: "TIMEOUT" });
});

test("download de áudio devolve arquivo válido e apaga a pasta temporária", async () => {
  const run = fakeRun();
  const out = await engine.download(OK_URL, { kind: "audio" }, deps(run));
  assert.equal(out.mime, "audio/mpeg");
  assert.equal(out.ext, "mp3");
  assert.equal(out.filename, "musica-de-teste.mp3");
  assert.equal(out.buffer.length, MP3.length);
  assert.equal(fs.existsSync(run.calls.dir), false);
  const args = run.calls.find((a) => a.includes("-o"));
  assert.ok(args.indexOf("--") < args.indexOf(OK_URL), "URL depois de --");
  for (const flag of ["--no-cookies", "--ignore-config", "--no-playlist", "--js-runtimes"])
    assert.ok(args.includes(flag), flag);
  assert.ok(!args.includes("--cookies"));
});

test("download de vídeo escolhe a qualidade pedida", async () => {
  const run = fakeRun({ file: MP4, name: "dQw4w9WgXcQ.mp4" });
  const out = await engine.download(OK_URL, { kind: "video", height: 720 }, deps(run));
  assert.equal(out.mime, "video/mp4");
  assert.match(run.calls.find((a) => a.includes("-o")).join(" "), /height<=720/);
});

test("falha do yt-dlp não simula sucesso e limpa a pasta", async () => {
  const run = fakeRun({ download: () => ({ code: 1, stdout: "", stderr: "Sign in to confirm you’re not a bot" }) });
  await assert.rejects(engine.download(OK_URL, { kind: "audio" }, deps(run)), { code: "LOGIN_REQUIRED" });
  assert.equal(fs.existsSync(run.calls.dir), false);
});

test("arquivo inválido, vazio, grande demais ou ausente nunca vira sucesso", async () => {
  const bad = (over) => engine.download(OK_URL, { kind: "audio" }, deps(fakeRun(over)));
  await assert.rejects(bad({ file: Buffer.from("<html>erro</html>") }), { code: "BAD_FILE" });
  await assert.rejects(bad({ file: Buffer.alloc(0) }), { code: "BAD_FILE" });
  await assert.rejects(bad({ file: Buffer.concat([Buffer.from("ID3"), Buffer.alloc(2 * 1024 * 1024)]) }), { code: "TOO_BIG" });
  await assert.rejects(bad({ download: () => ({ code: 0, stdout: "", stderr: "" }) }), { code: "DOWNLOAD_FAILED" });
});

test("se o yt-dlp não conhece --js-runtimes, tenta de novo sem a opção", async () => {
  const state = { swept: true };
  const seen = [];
  const run = async (_bin, args) => {
    seen.push(args);
    if (args.includes("--js-runtimes")) return { code: 2, stdout: "", stderr: "yt-dlp: error: no such option: --js-runtimes" };
    return infoOk();
  };
  await engine.info(OK_URL, { run, limits: LIMITS, state, env: {} });
  assert.equal(seen.length, 2);
  assert.equal(state.noRuntimeFlag, true);
  assert.ok(!seen[1].includes("--js-runtimes"));
});

test("limitador: respeita o máximo e recusa quando a fila enche", async () => {
  const limiter = engine.createLimiter(1, 1);
  const order = [];
  let release;
  const gate = new Promise((r) => (release = r));
  const first = limiter(async () => { order.push("a-in"); await gate; order.push("a-out"); });
  const second = limiter(async () => { order.push("b"); });
  await assert.rejects(limiter(async () => {}), { code: "BUSY" });
  assert.deepEqual(order, ["a-in"]);
  release();
  await Promise.all([first, second]);
  assert.deepEqual(order, ["a-in", "a-out", "b"]);
});

test("limits lê o ambiente com valores seguros", () => {
  assert.equal(engine.limits({}).maxSeconds, 600);
  assert.equal(engine.limits({ YTDLP_MAX_SECONDS: "abc" }).maxSeconds, 600);
  assert.equal(engine.limits({ YTDLP_MAX_MB: "10" }).maxBytes, 10 * 1024 * 1024);
  assert.equal(engine.limits({ YTDLP_MAX_MB: "99999" }).maxBytes, 30 * 1024 * 1024);
});

test("doctor reporta o que não está instalado", async () => {
  const run = async (bin) => {
    if (bin === "yt-dlp") return { code: 0, stdout: "2026.01.01\n", stderr: "" };
    throw Object.assign(new Error("x"), { code: "ENOENT" });
  };
  const d = await engine.doctor({ run, env: {} });
  assert.deepEqual([d.ytdlp, d.ffmpeg, d.deno], ["2026.01.01", null, null]);
});
