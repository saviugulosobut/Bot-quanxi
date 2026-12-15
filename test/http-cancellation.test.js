"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { request } = require("../src/systems/http");
const http = require("node:http");

async function promptly(promise) {
  let timer;
  try {
    return await Promise.race([
      promise,
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(Error("request did not settle")), 1500);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

for (const mode of ["status", "header", "body"]) {
  test(`HTTP ${mode} rejection aborts promptly even when stream cancellation never settles`, async () => {
    const original = global.fetch;
    let signal,
      canceled = 0;
    try {
      global.fetch = async (_url, options) => {
        signal = options.signal;
        const stream = new ReadableStream({
          start(controller) {
            controller.enqueue(new Uint8Array(8));
          },
          cancel() {
            canceled++;
            return new Promise(() => {});
          },
        });
        return new Response(stream, {
          status: mode === "status" ? 503 : 200,
          headers: mode === "header" ? { "content-length": "8" } : {},
        });
      };
      await assert.rejects(
        promptly(request("https://synthetic.invalid", { max: 4 })),
        mode === "status" ? /HTTP 503/ : /excede o limite/,
      );
      assert.equal(signal.aborted, true);
      assert.equal(canceled, 1);
    } finally {
      global.fetch = original;
    }
  });
}

test("HTTP cancellation failure does not mask the size error or cause an unhandled rejection", async () => {
  const original = global.fetch;
  try {
    global.fetch = async () =>
      new Response(
        new ReadableStream({
          start(c) {
            c.enqueue(new Uint8Array(8));
          },
          cancel() {
            return Promise.reject(Error("synthetic cancellation failure"));
          },
        }),
      );
    await assert.rejects(
      promptly(request("https://synthetic.invalid", { max: 4 })),
      /excede o limite/,
    );
    await new Promise((resolve) => setImmediate(resolve));
  } finally {
    global.fetch = original;
  }
});

test("HTTP reads valid responses and keeps redirect and byte limits", async () => {
  const original = global.fetch;
  try {
    global.fetch = async (_url, options) => {
      assert.equal(options.redirect, "error");
      return new Response("ok", { headers: { "content-type": "text/plain" } });
    };
    const result = await request("https://synthetic.invalid", { max: 4 });
    assert.equal(result.data.toString(), "ok");
    assert.equal(result.type, "text/plain");
  } finally {
    global.fetch = original;
  }
});

test("oversized local HTTP stream closes the transport after rejection", async () => {
  let notifyClosed;
  const closed = new Promise((resolve) => {
    notifyClosed = resolve;
  });
  const server = http.createServer((_req, res) => {
    res.on("close", notifyClosed);
    res.writeHead(200, { "content-type": "application/octet-stream" });
    res.write(Buffer.alloc(8));
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  try {
    await assert.rejects(
      promptly(
        request(`http://127.0.0.1:${server.address().port}/`, { max: 4 }),
      ),
      /excede o limite/,
    );
    await promptly(closed);
  } finally {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  }
});
