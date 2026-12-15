"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { sendMedia } = require("../src/systems/media-send");

test("envio preso expira, solicita reconexão e não envia de novo", async () => {
  let release,
    sends = 0,
    restarts = 0;
  const context = {
    chatId: "g@g.us",
    client: {
      sendMessage: () => {
        sends++;
        return new Promise((resolve) => {
          release = resolve;
        });
      },
    },
    lifecycle: {
      restart: () => {
        restarts++;
        return Promise.reject(Error("synthetic restart"));
      },
    },
  };
  await assert.rejects(sendMedia(context, "fixture", {}, { timeoutMs: 10 }), {
    code: "MEDIA_SEND_TIMEOUT",
  });
  assert.equal(sends, 1);
  assert.equal(restarts, 1);
  release("late success");
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(sends, 1);
});

test("envios ainda pendentes ocupam duas vagas até realmente terminarem", async () => {
  const pending = [];
  const context = {
    chatId: "g@g.us",
    client: {
      sendMessage: () => new Promise((resolve) => pending.push(resolve)),
    },
    lifecycle: { restart() {} },
  };
  const first = sendMedia(context, "one", {}, { timeoutMs: 10 });
  const second = sendMedia(context, "two", {}, { timeoutMs: 10 });
  await assert.rejects(sendMedia(context, "three", {}, { timeoutMs: 10 }), {
    code: "MEDIA_SEND_BUSY",
  });
  await Promise.all([
    assert.rejects(first, { code: "MEDIA_SEND_TIMEOUT" }),
    assert.rejects(second, { code: "MEDIA_SEND_TIMEOUT" }),
  ]);
  await assert.rejects(sendMedia(context, "four", {}, { timeoutMs: 10 }), {
    code: "MEDIA_SEND_BUSY",
  });
  assert.equal(pending.length, 2);
  pending[0]();
  await new Promise((resolve) => setImmediate(resolve));
  const next = sendMedia(context, "five", {}, { timeoutMs: 100 });
  assert.equal(pending.length, 3);
  pending[2]("ok");
  assert.equal(await next, "ok");
});

test("falha síncrona libera vaga e parada impede envio", async () => {
  let sends = 0,
    active = true;
  const context = {
    chatId: "g@g.us",
    isActive: () => active,
    client: {
      sendMessage: () => {
        sends++;
        if (sends < 4) throw Error("offline");
        return "ok";
      },
    },
  };
  for (let i = 0; i < 3; i++)
    await assert.rejects(
      sendMedia(context, "fixture", {}, { timeoutMs: 10 }),
      /offline/,
    );
  assert.equal(
    await sendMedia(context, "fixture", {}, { timeoutMs: 10 }),
    "ok",
  );
  active = false;
  assert.equal(
    await sendMedia(context, "fixture", {}, { timeoutMs: 10 }),
    undefined,
  );
  assert.equal(sends, 4);
});

test("prazo de conexão antiga não reinicia uma conexão nova e rejeição tardia é absorvida", async () => {
  let active = true,
    rejectSend,
    restarts = 0;
  const context = {
    chatId: "g@g.us",
    isActive: () => active,
    client: {
      sendMessage: () =>
        new Promise((_, reject) => {
          rejectSend = reject;
        }),
    },
    lifecycle: {
      restart: () => {
        restarts++;
      },
    },
  };
  const job = sendMedia(context, "fixture", {}, { timeoutMs: 10 });
  active = false;
  await assert.rejects(job, { code: "MEDIA_SEND_TIMEOUT" });
  rejectSend(Error("late rejection"));
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(restarts, 0);
});
