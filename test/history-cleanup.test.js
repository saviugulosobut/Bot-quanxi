"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Store } = require("../src/database/store");
const { cleanHistory } = require("../src/systems/history-cleanup");
const { createRouter } = require("../src/core/router");
const { buildRegistry } = require("../src/core/build-registry");

test("limpeza em lotes preserva registros recentes e outros históricos", async () => {
  const s = new Store(":memory:");
  s.tx(() => {
    for (let i = 0; i < 1201; i++)
      s.run("INSERT INTO command_history VALUES(?,?,?,?)", "a", "g", "ping", i);
    s.run(
      "INSERT INTO command_history VALUES(?,?,?,?)",
      "a",
      "g",
      "recente",
      5000,
    );
    s.run(
      "INSERT INTO moderation_history(chat_id,actor_id,action,at) VALUES(?,?,?,?)",
      "g",
      "a",
      "aviso",
      0,
    );
  });
  let yields = 0;
  const result = await cleanHistory(s, "comandos", 2000, {
    yieldControl: async () => {
      yields++;
      await new Promise(setImmediate);
    },
  });
  assert.deepEqual(result, { removed: 1201, stopped: false });
  assert.equal(yields, 2);
  assert.equal(s.get("SELECT COUNT(*) AS n FROM command_history").n, 1);
  assert.equal(s.get("SELECT COUNT(*) AS n FROM moderation_history").n, 1);
  await assert.rejects(
    cleanHistory(s, "comandos; DROP TABLE users", 2000),
    /inválidos/,
  );
  assert.ok(s.get("SELECT name FROM sqlite_master WHERE name='users'"));
  s.close();
});

test("limpeza interrompida para após lote e não usa banco quando conexão termina", async () => {
  const s = new Store(":memory:");
  s.tx(() => {
    for (let i = 0; i < 1001; i++)
      s.run("INSERT INTO command_history VALUES(?,?,?,?)", "a", "g", "ping", 0);
  });
  let active = true;
  const result = await cleanHistory(s, "comandos", 1, {
    active: () => active,
    yieldControl: async () => {
      active = false;
    },
  });
  assert.deepEqual(result, { removed: 500, stopped: true });
  assert.equal(s.get("SELECT COUNT(*) AS n FROM command_history").n, 501);
  s.close();
});

test("somente dono principal no privado pode confirmar exclusão dos históricos escolhidos", async () => {
  const s = new Store(":memory:");
  s.setSetting("owners", "2@c.us", "on");
  const old = Date.now() - 100 * 86400000;
  s.run(
    "INSERT INTO command_history VALUES(?,?,?,?)",
    "3@c.us",
    "g@g.us",
    "antigo",
    old,
  );
  s.run(
    "INSERT INTO moderation_history(chat_id,actor_id,action,at) VALUES(?,?,?,?)",
    "g@g.us",
    "3@c.us",
    "aviso",
    old,
  );
  let clock = Date.now();
  const route = createRouter({
    client: {},
    store: s,
    registry: buildRegistry(),
    ownerId: "1@c.us",
    botId: "9@c.us",
    now: () => (clock += 3000),
    logger: { info() {}, error() {} },
  });
  async function send(actor, body, group = false) {
    let reply;
    await route({
      from: group ? "g@g.us" : actor,
      author: group ? actor : undefined,
      body,
      getChat: async () => ({
        isGroup: group,
        participants: [{ id: { _serialized: actor }, isAdmin: true }],
      }),
      reply: async (value) => {
        reply = value;
      },
    });
    return reply;
  }
  assert.match(
    await send("2@c.us", "!limparhistorico comandos 90"),
    /dono principal/,
  );
  assert.match(
    await send("1@c.us", "!limparhistorico comandos 90", true),
    /conversa privada/,
  );
  assert.match(
    await send("1@c.us", "!limparhistorico comandos 29"),
    /30 e 3650/,
  );
  const confirmation = await send("1@c.us", "!limparhistorico comandos 90");
  assert.match(confirmation, /Confirme/);
  assert.match(confirmation, /contagem de até cinco comandos.*permanece/);
  assert.equal(
    s.get("SELECT COUNT(*) AS n FROM command_history WHERE command='antigo'").n,
    1,
  );
  assert.match(await send("1@c.us", "!cancelar"), /cancelada/);
  assert.equal(
    s.get("SELECT COUNT(*) AS n FROM command_history WHERE command='antigo'").n,
    1,
  );
  await send("1@c.us", "!limparhistorico comandos 90");
  assert.match(await send("1@c.us", "!confirmar"), /1 registro/);
  assert.equal(
    s.get("SELECT COUNT(*) AS n FROM command_history WHERE command='antigo'").n,
    0,
  );
  assert.equal(s.get("SELECT COUNT(*) AS n FROM moderation_history").n, 1);
  s.close();
});

test("duas limpezas não executam ao mesmo tempo", async () => {
  const s = new Store(":memory:");
  for (let i = 0; i < 3; i++)
    s.run("INSERT INTO command_history VALUES(?,?,?,?)", "a", "g", "ping", 0);
  let release, entered;
  const waiting = new Promise((resolve) => {
    release = resolve;
  });
  const enteredPromise = new Promise((resolve) => {
    entered = resolve;
  });
  const first = cleanHistory(s, "comandos", 1, {
    batch: 1,
    yieldControl: async () => {
      entered();
      await waiting;
    },
  });
  await enteredPromise;
  await assert.rejects(cleanHistory(s, "moderacao", 1), /andamento/);
  release();
  assert.equal((await first).removed, 3);
  s.close();
});

test("falha depois de um lote informa remoção parcial sem expor erro do banco", async () => {
  const s = new Store(":memory:"), owner = "1@c.us", old = Date.now() - 100 * 86400000;
  s.setSetting("global", "antispam", "off");
  try {
    s.tx(() => {
      for (let i = 0; i < 1001; i++)
        s.run("INSERT INTO command_history VALUES(?,?,?,?)", "a", "g", i === 500 ? "bloqueado" : "ping", old + i);
    });
    s.db.exec("CREATE TRIGGER fail_cleanup BEFORE DELETE ON command_history WHEN OLD.command='bloqueado' BEGIN SELECT RAISE(ABORT,'private cleanup detail'); END");
    const route = createRouter({ store: s, registry: buildRegistry(), client: {}, ownerId: owner, botId: "9@c.us", logger: { info() {}, error() {} } });
    const send = async (body) => {
      let response;
      await route({ from: owner, body, getChat: async () => ({ isGroup: false }), reply: async (text) => { response = text; } });
      return response;
    };
    assert.match(await send("!limparhistorico comandos 90"), /Confirme/);
    const response = await send("!confirmar");
    assert.match(response, /alguns registros podem ter sido removidos/i);
    assert.doesNotMatch(response, /private cleanup detail/);
    assert.equal(s.get("SELECT COUNT(*) AS n FROM command_history WHERE at<?", old + 2000).n, 501);
  } finally { s.close(); }
});
