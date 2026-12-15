"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"),
  os = require("node:os"),
  path = require("node:path");
const { Store } = require("../src/database/store");
const { buildRegistry } = require("../src/core/build-registry");
const { createRouter } = require("../src/core/router");

test("global settings and owner actions reject extra arguments without replacing pending confirmation", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "owner-arguments-"));
  const store = new Store(":memory:"),
    owner = "1@c.us",
    files = ["quanxi-20261214.sqlite", "quanxi-20261215.sqlite"],
    calls = [];
  try {
    for (const file of files)
      fs.writeFileSync(path.join(dir, file), "synthetic");
    store.setSetting("global", "antispam", "off");
    let tick = Date.now();
    const lifecycle = {
      restore: async (file) => calls.push(["restore", file]),
      restart: () => calls.push(["restart"]),
      shutdown: () => calls.push(["shutdown"]),
    };
    const route = createRouter({
      store,
      registry: buildRegistry(),
      client: {},
      ownerId: owner,
      botId: "9@c.us",
      backupDir: dir,
      lifecycle,
      now: () => (tick += 3000),
      logger: { info() {}, error() {} },
    });
    async function send(body) {
      let response;
      await route({
        from: owner,
        body,
        getChat: async () => ({ isGroup: false, participants: [] }),
        reply: async (text) => {
          response = text;
        },
      });
      return response;
    }
    assert.match(await send("!antispam on não"), /Use !antispam/);
    assert.equal(store.setting("global", "antispam"), "off");
    assert.match(await send("!antispam on"), /Configuração atualizada/);
    assert.match(await send("!maintenance on não"), /Use !maintenance/);
    assert.equal(store.setting("global", "maintenance"), "");
    assert.match(await send("!maintenance on"), /Configuração atualizada/);
    assert.match(await send("!setcooldown 900 extra"), /700 a 60000/);
    assert.equal(store.setting("global", "cooldown", "1500"), "1500");
    assert.match(await send("!setcooldown 900"), /Intervalo atualizado/);
    assert.equal(store.setting("global", "cooldown"), "900");
    assert.match(await send(`!restore ${files[0]} extra`), /Use !restore/);
    assert.match(await send("!confirmar"), /Não há confirmação válida/);
    assert.match(await send(`!restore ${files[0]}`), /Confirme/);
    assert.match(await send(`!restore ${files[1]} extra`), /continua pendente/);
    assert.match(await send("!shutdown não"), /continua pendente/);
    assert.match(await send("!restart não"), /continua pendente/);
    assert.deepEqual(calls, []);
    assert.match(await send("!confirmar"), /Restauração agendada/);
    assert.deepEqual(calls, [["restore", path.join(dir, files[0])]]);
    assert.match(await send("!shutdown"), /Confirme/);
    assert.match(await send("!cancelar"), /cancelada/);
    assert.match(await send("!restart"), /Confirme/);
    assert.match(await send("!confirmar"), /Reconexão agendada/);
    assert.deepEqual(calls, [
      ["restore", path.join(dir, files[0])],
      ["restart"],
    ]);
  } finally {
    store.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
