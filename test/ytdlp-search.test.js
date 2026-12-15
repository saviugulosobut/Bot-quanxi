"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { buildRegistry } = require("../src/core/build-registry");

async function withTool(fn) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "quanxi-ytdlp-"));
  const executable = path.join(dir, "yt-dlp");
  const old = {
    key: process.env.YOUTUBE_API_KEY,
    tool: process.env.YT_DLP_PATH,
    mode: process.env.QUANXI_FAKE_MODE,
  };
  fs.writeFileSync(
    executable,
    `#!/usr/bin/env node
const args=process.argv.slice(2);
if (!args.includes('--ignore-config') || !args.includes('--no-cookies') || !args.includes('--no-cookies-from-browser') || !args.includes('--skip-download') || args.at(-2) !== '--' || !args.at(-1).startsWith('ytsearch3:')) process.exit(9);
if(process.env.QUANXI_FAKE_MODE==='bad') {console.log('{broken'); process.exit(0)}
if(process.env.QUANXI_FAKE_MODE==='big') {process.stdout.write('x'.repeat(600000), () => process.exit(0))}
if(process.env.QUANXI_FAKE_MODE==='mismatch') {console.log(JSON.stringify({id:'zzzzzzzzzzz',title:'Outro'})); process.exit(0)}
const entries=[{id:'abcdefghijk',title:'Video A',channel:'Canal',duration:80,thumbnail:'https://evil.example/a'}, {id:'bad\\n@all',title:'Inválido'}, {id:'abcdefghij1',title:'Video B',uploader:'Outro canal',duration:42}, {id:'abcdefghij2',title:'Video C',duration:null}, {id:'abcdefghij3',title:'Extra'}];
for(const item of entries) console.log(JSON.stringify(item));
`,
    { mode: 0o700 },
  );
  delete process.env.YOUTUBE_API_KEY;
  process.env.YT_DLP_PATH = executable;
  try {
    await fn(buildRegistry());
  } finally {
    for (const [name, value] of [
      ["YOUTUBE_API_KEY", old.key],
      ["YT_DLP_PATH", old.tool],
      ["QUANXI_FAKE_MODE", old.mode],
    ])
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

test("busca e detalhes funcionam sem chave, limitam resultados e filtram fontes", async () => {
  await withTool(async (registry) => {
    const search = await registry
      .get("play")
      .run({ text: "--exec touch /tmp/sem-execucao" });
    assert.match(search, /Video A/);
    assert.match(search, /Canal · 80s/);
    assert.equal((search.match(/youtube\.com\/watch\?v=/g) || []).length, 3);
    assert.doesNotMatch(search, /@all|Extra|evil\.example/);
    assert.match(search, /indisponível/);
    const info = await registry
      .get("ytinfo")
      .run({ text: "https://youtu.be/abcdefghijk" });
    assert.match(info, /Video A/);
    assert.doesNotMatch(info, /Video B/);
    assert.match(
      await registry.get("playlist").run({ text: "x" }),
      /YOUTUBE_API_KEY/,
    );
    process.env.QUANXI_FAKE_MODE = "mismatch";
    assert.match(
      await registry.get("ytinfo").run({ text: "abcdefghijk" }),
      /não encontrado/,
    );
  });
});

test("falhas, saída extensa, comandos ausentes e argumentos inválidos são tratados", async () => {
  await withTool(async (registry) => {
    process.env.QUANXI_FAKE_MODE = "bad";
    assert.match(
      await registry.get("ytsearch").run({ text: "tema" }),
      /Resposta inválida/,
    );
    process.env.QUANXI_FAKE_MODE = "big";
    assert.match(
      await registry.get("ytsearch").run({ text: "tema" }),
      /falhou ou excedeu/,
    );
    assert.match(
      await registry.get("ytsearch").run({ text: "x".repeat(201) }),
      /até 200/,
    );
    assert.match(
      await registry.get("ytinfo").run({ text: "https://invalid.example" }),
      /válido/,
    );
    process.env.YT_DLP_PATH = "/definitely-missing-yt-dlp";
    assert.match(
      await registry.get("ytsearch").run({ text: "tema" }),
      /yt-dlp não encontrado/,
    );
  });
});
