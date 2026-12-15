"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const { once } = require("node:events");
const { Registry } = require("../src/core/registry");
const { Store } = require("../src/database/store");
const { createRouter } = require("../src/core/router");

async function fixture(run) {
  const oldEndpoint = process.env.AUTHORIZED_MEDIA_ENDPOINT;
  const oldKey = process.env.AUTHORIZED_MEDIA_KEY;
  const requests = [];
  let responseMode = "pdf",
    release;
  const server = http.createServer(async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    requests.push({
      body: JSON.parse(Buffer.concat(chunks).toString()),
      auth: req.headers.authorization,
    });
    if (responseMode === "wait")
      await new Promise((resolve) => {
        release = resolve;
      });
    if (responseMode === "error") {
      res.writeHead(503);
      res.end();
      return;
    }
    res.writeHead(200, { "content-type": "application/pdf" });
    res.end("%PDF-1.7\nfixture");
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  process.env.AUTHORIZED_MEDIA_ENDPOINT = `http://127.0.0.1:${server.address().port}/`;
  process.env.AUTHORIZED_MEDIA_KEY = "synthetic";
  const registry = new Registry();
  require("../src/commands/downloads")(registry);
  try {
    await run({
      command: registry.get("tiktok"),
      requests,
      setMode: (x) => {
        responseMode = x;
      },
      release: () => release?.(),
    });
  } finally {
    if (oldEndpoint === undefined) delete process.env.AUTHORIZED_MEDIA_ENDPOINT;
    else process.env.AUTHORIZED_MEDIA_ENDPOINT = oldEndpoint;
    if (oldKey === undefined) delete process.env.AUTHORIZED_MEDIA_KEY;
    else process.env.AUTHORIZED_MEDIA_KEY = oldKey;
    await new Promise((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    );
  }
}
const url = "https://www.tiktok.com/@synthetic/video/123";

test("envio sem confirmação não afirma que o provedor falhou", async () => {
  await fixture(async ({ command, requests }) => {
    let sends = 0;
    await assert.rejects(
      command.run({
        args: [url, "autorizado"],
        chatId: "1@c.us",
        client: {
          sendMessage: async () => {
            sends++;
            throw Error("unknown delivery");
          },
        },
      }),
      /unknown delivery/,
    );
    assert.equal(sends, 1);
    assert.deepEqual(requests[0].body, { platform: "tiktok", url });
    assert.equal(requests[0].auth, "Bearer synthetic");
  });
});

test("roteador informa envio incerto sem repetir o arquivo ou alegar falha do provedor", async () => {
  await fixture(async () => {
    const store = new Store(":memory:");
    const registry = new Registry();
    require("../src/commands/downloads")(registry);
    let sends = 0,
      response;
    const route = createRouter({
      store,
      registry,
      ownerId: "8@c.us",
      botId: "9@c.us",
      client: {
        sendMessage: async () => {
          sends++;
          throw Error("private transport detail");
        },
      },
      logger: { info() {}, error() {} },
    });
    try {
      await route({
        from: "1@c.us",
        body: `!tiktok ${url} autorizado`,
        getChat: async () => ({ isGroup: false }),
        reply: async (text) => {
          response = text;
        },
      });
      assert.equal(sends, 1);
      assert.match(response, /Não foi possível confirmar o resultado/);
      assert.doesNotMatch(
        response,
        /Arquivo não disponibilizado|private transport detail/,
      );
    } finally {
      store.close();
    }
  });
});

test("texto extra não inicia download autorizado", async () => {
  await fixture(async ({ command, requests }) => {
    let sends = 0;
    const result = await command.run({
      prefix: "!",
      args: [url, "autorizado", "não"],
      chatId: "1@c.us",
      client: {
        sendMessage: async () => {
          sends++;
        },
      },
    });
    assert.match(result, /Use !tiktok/);
    assert.equal(requests.length, 0);
    assert.equal(sends, 0);
  });
});

test("resultado tardio do provedor não inicia envio depois de parar", async () => {
  await fixture(async ({ command, requests, setMode, release }) => {
    setMode("wait");
    let active = true,
      sends = 0;
    const job = command.run({
      args: [url, "autorizado"],
      chatId: "1@c.us",
      isActive: () => active,
      client: {
        sendMessage: async () => {
          sends++;
        },
      },
    });
    while (!requests.length)
      await new Promise((resolve) => setImmediate(resolve));
    active = false;
    release();
    await job;
    assert.equal(sends, 0);
  });
});

test("provedor indisponível oferece link e mídia válida é enviada uma vez", async () => {
  await fixture(async ({ command, requests, setMode }) => {
    let sends = 0;
    const context = {
      args: [url, "autorizado"],
      chatId: "1@c.us",
      client: {
        sendMessage: async (_chat, media) => {
          sends++;
          assert.equal(media.mimetype, "application/pdf");
          assert.equal(
            Buffer.from(media.data, "base64").toString(),
            "%PDF-1.7\nfixture",
          );
        },
      },
    };
    setMode("error");
    assert.match(await command.run(context), /Arquivo não disponibilizado/);
    assert.equal(sends, 0);
    setMode("pdf");
    assert.equal(await command.run(context), undefined);
    assert.equal(sends, 1);
    assert.equal(requests.length, 2);
  });
});
