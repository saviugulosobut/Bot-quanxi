"use strict";
// Loaded only by the entrypoint integration test, in a separate process.
const { createRequire } = require("node:module");
const { EventEmitter } = require("node:events");
const assert = require("node:assert/strict");
const fromRepo = createRequire(process.env.QUANXI_TEST_PACKAGE);
const whatsapp = fromRepo("whatsapp-web.js");
fromRepo("qrcode-terminal").generate = () => console.log("SYNTHETIC_QR");

const host = "17777777777@c.us";
const guest = "16666666666@c.us";
const bot = "18888888888@c.us";
const group = "10@g.us";
let clientCount = 0,
  gameCode;
const participants = [
  { id: { _serialized: host }, isAdmin: true },
  { id: { _serialized: guest } },
  { id: { _serialized: bot }, isAdmin: true },
];

class SyntheticClient extends EventEmitter {
  constructor() {
    super();
    this.info = { wid: { _serialized: bot } };
    this.pupBrowser = { connected: false };
    this.instance = ++clientCount;
    this.sequence = 0;
  }
  async initialize() {
    this.emit("qr", "synthetic");
    setImmediate(
      () =>
        void this.exercise().catch((error) => {
          console.error("SYNTHETIC_SMOKE_FAIL", error.stack);
          process.exit(1);
        }),
    );
  }
  async destroy() {
    console.log(`SYNTHETIC_DESTROY_${this.instance}`);
  }
  send(from, author, body) {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(
        () => reject(new Error(`No reply to ${body}`)),
        3000,
      );
      this.emit("message", {
        from,
        author,
        body,
        id: { _serialized: `synthetic-${this.instance}-${++this.sequence}` },
        getChat: async () => ({ isGroup: from === group, participants }),
        reply: async (text) => {
          clearTimeout(timer);
          resolve(text);
        },
      });
    });
  }
  async exercise() {
    this.emit("ready");
    this.emit("ready");
    const deadline = Date.now() + 3000;
    while (this.listenerCount("message") === 0 && Date.now() < deadline)
      await new Promise((resolve) => setTimeout(resolve, 5));
    assert.equal(this.listenerCount("message"), 1);
    if (this.instance === 1) {
      assert.match(
        await this.send(group, host, "!configgrupo idioma en"),
        /now in English/,
      );
      assert.match(await this.send(group, host, "!batalhanaval"), /Room open/);
      assert.match(await this.send(group, guest, "!entrarnaval"), /2\/2/);
      const started = await this.send(group, host, "!iniciarnaval");
      gameCode = /!tabuleironaval ([a-f0-9]{12})/.exec(started)?.[1];
      assert.ok(gameCode, "start response contains a private board code");
      console.log("SYNTHETIC_DISCONNECT");
      this.emit("disconnected", "synthetic");
      return;
    }
    assert.equal(this.instance, 2, "one new client follows the disconnect");
    assert.ok(gameCode);
    assert.match(
      await this.send(host, undefined, `!tabuleironaval ${gameCode}`),
      /YOUR PRIVATE BOARD/,
    );
    console.log("SYNTHETIC_RECONNECTED");
    assert.match(
      await this.send(group, guest, "!fecharnaval"),
      /closed without points/,
    );
    console.log("SYNTHETIC_SMOKE_OK");
    process.kill(process.pid, "SIGTERM");
  }
}
whatsapp.Client = SyntheticClient;
