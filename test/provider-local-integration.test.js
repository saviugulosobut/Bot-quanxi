"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const { Readable } = require("node:stream");
const { once } = require("node:events");
const { Registry } = require("../src/core/registry");

async function fixture() {
  const png = fs.readFileSync(
    path.join(__dirname, "../assets/quanxi/menu.png"),
  );
  const requests = [];
  const server = http.createServer(async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const body = Buffer.concat(chunks);
    requests.push({
      path: req.url,
      method: req.method,
      authorization: req.headers.authorization,
      type: req.headers["content-type"],
      body,
    });
    if (req.url === "/translate") {
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ translatedText: "Hello\nfriend" }));
    } else if (req.url === "/ocr") {
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ text: "Texto sintético" }));
    } else if (req.url === "/removebg" || req.url === "/screenshot") {
      res.writeHead(200, { "content-type": "image/png" });
      res.end(png);
    } else {
      res.writeHead(404);
      res.end();
    }
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  return {
    server,
    png,
    requests,
    url: `http://127.0.0.1:${server.address().port}`,
  };
}

test("tradução, OCR, remoção de fundo e captura seguem os contratos HTTP configurados", async () => {
  const f = await fixture();
  const keys = [
    "LIBRETRANSLATE_URL",
    "LIBRETRANSLATE_KEY",
    "OCR_ENDPOINT",
    "REMOVEBG_ENDPOINT",
    "IMAGE_API_KEY",
    "SCREENSHOT_ENDPOINT",
    "SCREENSHOT_KEY",
  ];
  const previous = new Map(keys.map((key) => [key, process.env[key]]));
  try {
    Object.assign(process.env, {
      LIBRETRANSLATE_URL: f.url,
      LIBRETRANSLATE_KEY: "fixture-translate",
      OCR_ENDPOINT: f.url + "/ocr",
      REMOVEBG_ENDPOINT: f.url + "/removebg",
      IMAGE_API_KEY: "fixture-image",
      SCREENSHOT_ENDPOINT: f.url + "/screenshot",
      SCREENSHOT_KEY: "fixture-screen",
    });
    const reg = new Registry();
    require("../src/commands/providers")(reg);
    require("../src/commands/image-tools")(reg);
    require("../src/commands/internet")(reg);
    const sent = [];
    const context = {
      args: [],
      chatId: "1@c.us",
      text: "",
      client: {
        sendMessage: async (...args) => {
          sent.push(args);
        },
      },
      message: {
        hasMedia: true,
        type: "image",
        rawData: { size: f.png.length },
        downloadMediaStream: async () => ({
          mimetype: "image/png",
          stream: Readable.from([f.png]),
        }),
      },
    };
    assert.equal(
      await reg.get("traduzir").run({ ...context, args: ["en", "olá"] }),
      "Hello\nfriend",
    );
    assert.equal(await reg.get("ocr").run(context), "Texto sintético");
    await reg.get("removebg").run(context);
    await reg
      .get("browser")
      .run({ ...context, text: "https://example.org/pagina" });
    assert.equal(sent.length, 2);
    for (const [, media] of sent) {
      assert.equal(media.mimetype, "image/png");
      assert.deepEqual(Buffer.from(media.data, "base64"), f.png);
    }
    const translate = f.requests.find((x) => x.path === "/translate");
    assert.equal(translate.method, "POST");
    assert.deepEqual(JSON.parse(translate.body), {
      q: "olá",
      source: "auto",
      target: "en",
      format: "text",
      api_key: "fixture-translate",
    });
    for (const route of ["/ocr", "/removebg"]) {
      const request = f.requests.find((x) => x.path === route);
      assert.equal(request.authorization, "Bearer fixture-image");
      assert.equal(request.type, "image/png");
      assert.deepEqual(request.body, f.png);
    }
    const screen = f.requests.find((x) => x.path === "/screenshot");
    assert.equal(screen.authorization, "Bearer fixture-screen");
    assert.equal(JSON.parse(screen.body).url, "https://example.org/pagina");
    const count = f.requests.length;
    await assert.rejects(
      reg.get("browser").run({ ...context, text: "http://127.0.0.1/admin" }),
      /domínio público/,
    );
    assert.equal(f.requests.length, count);
  } finally {
    for (const [key, value] of previous)
      value === undefined
        ? delete process.env[key]
        : (process.env[key] = value);
    await new Promise((resolve, reject) =>
      f.server.close((error) => (error ? reject(error) : resolve())),
    );
  }
});
