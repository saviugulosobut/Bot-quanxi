"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const net = require("node:net");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { once } = require("node:events");

async function freePort() {
  const server = net.createServer();
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const port = server.address().port;
  await new Promise((resolve, reject) =>
    server.close((error) => (error ? reject(error) : resolve())),
  );
  return port;
}
function request(port, target) {
  return new Promise((resolve, reject) => {
    let response = "";
    const socket = net.connect(port, "127.0.0.1", () =>
      socket.write(
        `GET ${target} HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\n\r\n`,
      ),
    );
    socket.setTimeout(3000, () => socket.destroy(new Error("preview timeout")));
    socket.on("data", (chunk) => {
      response += chunk;
    });
    socket.on("error", reject);
    socket.on("end", () => resolve(response));
  });
}

test(
  "URL inválida não derruba o servidor da prévia",
  { timeout: 15000 },
  async () => {
    const repo = path.resolve(__dirname, "..");
    const port = await freePort();
    const child = spawn(
      process.execPath,
      [path.join(repo, "preview/server.js")],
      {
        cwd: repo,
        env: { PATH: process.env.PATH, PREVIEW_PORT: String(port) },
        stdio: ["ignore", "ignore", "pipe"],
      },
    );
    const closed = once(child, "close");
    let stderr = "";
    child.stderr.on("data", (chunk) => {
      stderr += chunk.toString().slice(0, 1000);
    });
    try {
      let ready = false;
      for (let i = 0; i < 150 && !ready && child.exitCode === null; i++) {
        try {
          ready = (await request(port, "/")).startsWith("HTTP/1.1 200");
        } catch {
          await new Promise((resolve) => setTimeout(resolve, 30));
        }
      }
      assert.ok(ready, `preview did not start: ${stderr}`);
      assert.match(await request(port, "http://["), /^HTTP\/1\.1 400/);
      assert.match(await request(port, "/?menu=menujogos"), /^HTTP\/1\.1 200/);
      assert.equal(child.exitCode, null);
    } finally {
      if (child.exitCode === null && child.signalCode === null)
        child.kill("SIGTERM");
      await closed;
    }
  },
);
