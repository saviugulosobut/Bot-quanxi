"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Store } = require("../src/database/store");
const schedule = require("../src/systems/group-messages");
test("agendamento é isolado por grupo, não duplica e não repete falha", async () => {
  const s = new Store(":memory:");
  schedule.configure(s, "1@g.us", "10:15", "bom dia");
  schedule.configure(s, "2@g.us", "10:16", "outro");
  const seen = [],
    client = {
      sendMessage: async (id, body) => {
        seen.push([id, body]);
        if (id === "2@g.us") throw Error("offline");
      },
    },
    log = { error() {} };
  const at = Date.UTC(2026, 0, 5, 10, 16);
  await Promise.all([
    schedule.deliver(s, client, at, log),
    schedule.deliver(s, client, at, log),
  ]);
  assert.equal(seen.length, 2);
  assert.equal(seen.filter(([x]) => x === "1@g.us").length, 1);
  await schedule.deliver(s, client, at + 1000, log);
  assert.equal(seen.length, 2);
  assert.throws(() => schedule.configure(s, "1@g.us", "25:01", "x"), /horário/);
  s.run("UPDATE group_automessages SET enabled=0 WHERE group_id=?", "1@g.us");
  await schedule.deliver(s, client, at + 86400000, log);
  assert.equal(seen.length, 3);
  assert.equal(seen[2][0], "2@g.us");
  s.close();
});

test("janela de entrega cruza meia-noite UTC sem repetir mensagem nem recuar a data", async () => {
  const s = new Store(":memory:");
  schedule.configure(s, "1@g.us", "23:59", "antes");
  schedule.configure(s, "2@g.us", "00:00", "depois");
  const seen = [];
  const client = {
    sendMessage: async (id) => {
      seen.push(id);
    },
  };
  const midnight = Date.UTC(2026, 0, 6, 0, 0);
  await schedule.deliver(s, client, midnight);
  assert.deepEqual(seen.sort(), ["1@g.us", "2@g.us"]);
  assert.equal(
    s.get("SELECT last_day FROM group_automessages WHERE group_id=?", "1@g.us")
      .last_day,
    "2026-01-05",
  );
  assert.equal(
    s.get("SELECT last_day FROM group_automessages WHERE group_id=?", "2@g.us")
      .last_day,
    "2026-01-06",
  );
  await schedule.deliver(s, client, midnight + 60000);
  assert.equal(seen.length, 2);
  schedule.configure(s, "2@g.us", "23:59", "horário alterado");
  await schedule.deliver(s, client, midnight + 120000);
  assert.equal(
    seen.length,
    2,
    "alteração não deve disparar o dia anterior depois do envio atual",
  );
  s.close();
});

test("mensagem de ontem fora da janela não é enviada ao reiniciar", async () => {
  const s = new Store(":memory:");
  schedule.configure(s, "1@g.us", "23:59", "antes");
  const seen = [];
  await schedule.deliver(
    s,
    {
      sendMessage: async (id) => {
        seen.push(id);
      },
    },
    Date.UTC(2026, 0, 6, 0, 4),
  );
  assert.equal(seen.length, 0);
  s.close();
});

test("rejeição de envio pode ocorrer após entrega e não bloqueia outros grupos", async () => {
  const store = new Store(":memory:");
  try {
    for (const group of ["a@g.us", "b@g.us", "c@g.us"])
      schedule.configure(store, group, "12:00", "aviso");
    const attempts = [],
      logs = [];
    const client = {
      async sendMessage(group) {
        attempts.push(group); // O transporte pode ter aceitado antes de rejeitar.
        if (group === "a@g.us") throw new Error("detalhe privado");
        if (group === "b@g.us") throw null;
      },
    };
    const at = Date.UTC(2026, 0, 6, 12, 0);
    const logger = { error: (message) => logs.push(message) };
    await schedule.deliver(store, client, at, logger);
    await schedule.deliver(store, client, at + 1000, logger);
    assert.deepEqual(attempts, ["a@g.us", "b@g.us", "c@g.us"]);
    assert.equal(logs.length, 2);
    assert.ok(logs.every((line) => line.includes("não confirmado")));
    assert.ok(logs.every((line) => line.includes("não será repetido")));
    assert.ok(logs.every((line) => !line.includes("detalhe privado")));
  } finally {
    store.close();
  }
});
