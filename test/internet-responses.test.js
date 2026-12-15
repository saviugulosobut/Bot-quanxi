"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Store } = require("../src/database/store");
const { buildRegistry } = require("../src/core/build-registry");
const { createRouter } = require("../src/core/router");

test("erros de entrada de internet são claros e falhas externas continuam genéricas", async () => {
  const originalFetch = global.fetch;
  const store = new Store(":memory:");
  try {
    global.fetch = async () => {
      throw Error("provider secret detail");
    };
    store.setSetting("global", "antispam", "off");
    store.setSetting("en@g.us", "group:language", "en");
    const route = createRouter({
      store,
      registry: buildRegistry(),
      client: {},
      ownerId: "8@c.us",
      botId: "9@c.us",
      logger: { info() {}, error() {} },
    });
    async function send(group, body) {
      let text;
      await route({
        from: group,
        author: "1@c.us",
        body,
        getChat: async () => ({ isGroup: true, participants: [] }),
        reply: async (value) => {
          text = value;
        },
      });
      return text;
    }
    for (const body of [
      "!whois localhost",
      "!dns localhost",
      "!browser http://127.0.0.1",
      "!encurtar http://127.0.0.1",
      "!site http://127.0.0.1",
    ])
      assert.match(await send("pt@g.us", body), /domínio público válido/);
    assert.match(
      await send("en@g.us", "!whois localhost"),
      /valid public domain/,
    );
    assert.match(
      await send("en@g.us", "!browser ftp://example.org"),
      /standard HTTP or HTTPS/,
    );
    const failure = await send("pt@g.us", "!whois example.org");
    assert.match(failure, /Não foi possível confirmar o resultado/);
    assert.doesNotMatch(failure, /secret detail/);
  } finally {
    global.fetch = originalFetch;
    store.close();
  }
});

test("RDAP limita campos externos e tolera formatos inesperados", async () => {
  const originalFetch = global.fetch;
  const registry = buildRegistry();
  let payload;
  const requests = [];
  try {
    global.fetch = async (input) => {
      const url = String(input);
      requests.push(url);
      const data =
        url === "https://data.iana.org/rdap/dns.json"
          ? { services: [[["org"], ["https://registry.example.org/"]]] }
          : payload;
      return new Response(JSON.stringify(data), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    };
    payload = {
      ldhName: "example.org\n" + "x".repeat(1000),
      status: Array(20).fill("active\n" + "s".repeat(1000)),
      events: Array(20).fill({
        eventAction: "created\n" + "a".repeat(1000),
        eventDate: "2026-01-01\u0000" + "d".repeat(1000),
      }),
    };
    const output = await registry.get("whois").run({ text: "example.org" });
    assert.ok(output.length < 2300);
    assert.equal(output.split("\n").length, 8);
    assert.doesNotMatch(output, /\u0000/);
    assert.deepEqual(requests, [
      "https://data.iana.org/rdap/dns.json",
      "https://registry.example.org/domain/example.org",
    ]);
    payload = { ldhName: {}, status: {}, events: "unexpected" };
    assert.equal(
      await registry.get("whois").run({ text: "example.org" }),
      "example.org",
    );
  } finally {
    global.fetch = originalFetch;
  }
});

test("encurtador não devolve conteúdo arbitrário ou URLs inválidas do provedor", async () => {
  const originalFetch = global.fetch;
  const registry = buildRegistry();
  let value;
  try {
    global.fetch = async (input) => {
      assert.match(String(input), /^https:\/\/is\.gd\/create\.php\?/);
      return new Response(JSON.stringify({ shorturl: value }), { status: 200 });
    };
    const run = () =>
      registry.get("encurtar").run({ text: "https://example.org/page" });
    value = "https://is.gd/abc123";
    assert.equal(await run(), value);
    for (value of [
      "javascript:alert(1)",
      "http://127.0.0.1/x",
      "https://user:pass@example.org/",
      "https://is.gd/" + "a".repeat(501),
      { x: 1 },
    ])
      assert.match(await run(), /não pôde encurtar/);
  } finally {
    global.fetch = originalFetch;
  }
});

test("consultas de internet usam inglês quando solicitado e mantêm texto em português por padrão", async () => {
  const originalFetch = global.fetch;
  const endpoint = process.env.SCREENSHOT_ENDPOINT;
  const registry = buildRegistry();
  try {
    delete process.env.SCREENSHOT_ENDPOINT;
    global.fetch = async (input) => {
      const url = String(input);
      if (url === "https://data.iana.org/rdap/dns.json")
        return new Response(
          JSON.stringify({
            services: [[["org"], ["https://registry.example.org/"]]],
          }),
          { status: 200 },
        );
      if (url.startsWith("https://registry.example.org/"))
        return new Response("", { status: 404 });
      if (url.startsWith("https://is.gd/"))
        return new Response(JSON.stringify({ shorturl: "javascript:bad" }), {
          status: 200,
        });
      if (url.startsWith("https://speed.cloudflare.com/"))
        return new Response(Buffer.alloc(128), { status: 200 });
      throw Error("unexpected request");
    };
    const input = { text: "https://example.org/path", language: "en" };
    assert.match(
      await registry.get("whois").run({ text: "example.org", language: "en" }),
      /RDAP is unavailable/,
    );
    assert.match(
      await registry.get("whois").run({ text: "example.org" }),
      /RDAP indisponível/,
    );
    assert.match(
      await registry.get("browser").run(input),
      /Screenshots require a provider/,
    );
    assert.match(
      await registry.get("encurtar").run(input),
      /could not shorten/,
    );
    assert.match(
      await registry.get("speedtest").run({ language: "en" }),
      /Mbps in this sample/,
    );
    assert.match(await registry.get("speedtest").run(), /Mbps nesta amostra/);
  } finally {
    global.fetch = originalFetch;
    if (endpoint === undefined) delete process.env.SCREENSHOT_ENDPOINT;
    else process.env.SCREENSHOT_ENDPOINT = endpoint;
  }
});
