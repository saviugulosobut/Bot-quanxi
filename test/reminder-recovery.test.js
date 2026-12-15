"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Store } = require("../src/database/store");
const { buildRegistry } = require("../src/core/build-registry");
const reminders = require("../src/systems/reminders");

const logger = { error() {} };
test("falha ao registrar envio concluído preserva o lembrete sem enviar novamente", async () => {
  const s = new Store(":memory:");
  try {
    s.run("INSERT INTO reminders(chat_id,user_id,body,due) VALUES(?,?,?,?)", "g@g.us", "1@c.us", "Teste", 0);
    const id = s.get("SELECT id FROM reminders").id;
    s.db.exec("CREATE TRIGGER fail_delete BEFORE DELETE ON reminders BEGIN SELECT RAISE(ABORT,'synthetic failure'); END");
    let calls = 0;
    const client = { sendMessage: async () => { calls++; } };
    await reminders.deliverDue(s, client, logger);
    assert.equal(calls, 1);
    assert.ok(s.get("SELECT 1 FROM reminder_holds WHERE reminder_id=?", id));
    await reminders.deliverDue(s, client, logger);
    assert.equal(calls, 1);
    s.db.exec("DROP TRIGGER fail_delete");
    assert.equal(reminders.reschedule(s, "g@g.us", "1@c.us", String(id), "1s"), true);
    s.run("UPDATE reminders SET due=0 WHERE id=?", id);
    await reminders.deliverDue(s, client, logger);
    assert.equal(calls, 2);
    assert.equal(s.get("SELECT COUNT(*) AS n FROM reminders").n, 0);
  } finally { s.close(); }
});

test("envio preso fica visível sem bloquear próximos lembretes nem ser repetido automaticamente", async () => {
  const s = new Store(":memory:");
  s.run(
    "INSERT INTO reminders(chat_id,user_id,body,due) VALUES(?,?,?,?)",
    "g@g.us",
    "1@c.us",
    "Primeiro",
    0,
  );
  const id = s.get("SELECT id FROM reminders WHERE body=?", "Primeiro").id;
  s.run(
    "INSERT INTO reminders(chat_id,user_id,body,due) VALUES(?,?,?,?)",
    "g@g.us",
    "2@c.us",
    "Segundo",
    0,
  );
  let calls = 0,
    release;
  const stuck = new Promise((resolve) => {
    release = resolve;
  });
  const client = {
    sendMessage: async () => {
      calls++;
      if (calls === 1) await stuck;
    },
  };
  const keeper = setTimeout(() => {}, 1000);
  try {
    await reminders.deliverDue(s, client, logger, () => false, {
      timeoutMs: 20,
    });
  } finally {
    clearTimeout(keeper);
  }
  assert.equal(calls, 2);
  assert.equal(s.get("SELECT COUNT(*) AS n FROM reminders").n, 1);
  assert.ok(s.get("SELECT 1 FROM reminder_holds WHERE reminder_id=?", id));
  await reminders.deliverDue(s, client, logger);
  assert.equal(calls, 2);
  const reg = buildRegistry();
  const c = {
    store: s,
    chatId: "g@g.us",
    actor: "1@c.us",
    args: [],
    prefix: "!",
  };
  const listed = await reg.get("lembretes").run(c);
  assert.match(listed, /Primeiro/);
  assert.match(listed, /pode já ter ocorrido/);
  assert.match(
    await reg.get("lembretes").run({ ...c, actor: "3@c.us" }),
    /Nenhum/,
  );
  assert.match(
    await reg.get("lembretes").run({ ...c, chatId: "other@g.us" }),
    /Nenhum/,
  );
  assert.match(
    await reg.get("reagendarlembrete").run({ ...c, args: [String(id), "1s"] }),
    /reagendado/,
  );
  assert.equal(s.get("SELECT COUNT(*) AS n FROM reminder_holds").n, 0);
  s.run("UPDATE reminders SET due=0 WHERE id=?", id);
  release();
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(s.get("SELECT COUNT(*) AS n FROM reminders").n, 1);
  await reminders.deliverDue(s, client, logger);
  assert.equal(calls, 3);
  assert.equal(s.get("SELECT COUNT(*) AS n FROM reminders").n, 0);
  s.close();
});

test("cancelar e reagendar exigem dono e conversa; atraso não apaga novo agendamento", async () => {
  const s = new Store(":memory:");
  s.run(
    "INSERT INTO reminders(chat_id,user_id,body,due) VALUES(?,?,?,?)",
    "g@g.us",
    "1@c.us",
    "Texto",
    0,
  );
  const id = String(s.get("SELECT id FROM reminders").id);
  assert.equal(reminders.cancel(s, "g@g.us", "2@c.us", id), false);
  assert.equal(reminders.reschedule(s, "h@g.us", "1@c.us", id, "1m"), false);
  let release, started;
  const startedPromise = new Promise((resolve) => {
    started = resolve;
  });
  const pending = new Promise((resolve) => {
    release = resolve;
  });
  const delivery = reminders.deliverDue(
    s,
    {
      sendMessage: async () => {
        started();
        await pending;
      },
    },
    logger,
  );
  await startedPromise;
  assert.equal(reminders.reschedule(s, "g@g.us", "1@c.us", id, "1m"), true);
  release();
  await delivery;
  assert.ok(
    s.get("SELECT due FROM reminders WHERE id=?", Number(id)).due > Date.now(),
  );
  s.run(
    "INSERT INTO reminder_holds(reminder_id,since) VALUES(?,?)",
    Number(id),
    Date.now(),
  );
  assert.equal(reminders.cancel(s, "g@g.us", "1@c.us", id), true);
  assert.equal(s.get("SELECT COUNT(*) AS n FROM reminder_holds").n, 0);
  assert.throws(
    () => reminders.cancel(s, "g@g.us", "1@c.us", "0 OR 1=1"),
    /número/,
  );
  s.close();
});

test("cancelamento durante envio de outro lembrete impede o envio ainda não iniciado", async () => {
  const s = new Store(":memory:");
  for (const body of ["A", "B"])
    s.run(
      "INSERT INTO reminders(chat_id,user_id,body,due) VALUES(?,?,?,?)",
      "g@g.us",
      "1@c.us",
      body,
      0,
    );
  const id = s.get("SELECT id FROM reminders WHERE body='B'").id;
  let release,
    started,
    calls = 0;
  const startedPromise = new Promise((resolve) => {
    started = resolve;
  });
  const pending = new Promise((resolve) => {
    release = resolve;
  });
  const delivery = reminders.deliverDue(
    s,
    {
      sendMessage: async () => {
        calls++;
        started();
        await pending;
      },
    },
    logger,
  );
  await startedPromise;
  assert.equal(reminders.cancel(s, "g@g.us", "1@c.us", String(id)), true);
  release();
  await delivery;
  assert.equal(calls, 1);
  assert.equal(s.get("SELECT COUNT(*) AS n FROM reminders").n, 0);
  s.close();
});

test("timeout solicita reconexão e não inicia outro envio na conexão antiga", async () => {
  const s = new Store(":memory:");
  for (const body of ["A", "B"])
    s.run(
      "INSERT INTO reminders(chat_id,user_id,body,due) VALUES(?,?,?,?)",
      "g@g.us",
      "1@c.us",
      body,
      0,
    );
  let active = true,
    calls = 0,
    restarts = 0;
  const client = {
    sendMessage: async () => {
      calls++;
      return new Promise(() => {});
    },
  };
  const keeper = setTimeout(() => {}, 1000);
  try {
    await reminders.deliverDue(s, client, logger, () => !active, {
      timeoutMs: 15,
      onStall: () => {
        restarts++;
        active = false;
      },
    });
  } finally {
    clearTimeout(keeper);
  }
  assert.equal(restarts, 1);
  assert.equal(calls, 1);
  assert.equal(s.get("SELECT COUNT(*) AS n FROM reminder_holds").n, 1);
  assert.equal(s.get("SELECT COUNT(*) AS n FROM reminders").n, 2);
  s.close();
});
