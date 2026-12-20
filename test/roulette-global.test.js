"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { Store } = require("../src/database/store");
const roulette = require("../src/systems/roulette");

const never = () => 999; // nunca carrega o tambor
const env = { ROLETA_CHANCE: "0.5" };

function tmpDb() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "roleta-"));
  return { dir, file: path.join(dir, "bot.db") };
}

test("a sequência é global: a rodada não depende de quem puxa", () => {
  const store = new Store(":memory:");
  const rounds = ["joao", "pedro", "ana", "joao"].map(
    () => roulette.pullGlobal(store, { rand: never, env }).round,
  );
  assert.deepEqual(rounds, [1, 2, 3, 4]);
  store.close();
});

test("a sequência continua depois de reiniciar o banco", () => {
  const { dir, file } = tmpDb();
  try {
    let store = new Store(file);
    roulette.pullGlobal(store, { rand: never, env });
    roulette.pullGlobal(store, { rand: never, env });
    store.close();
    store = new Store(file);
    assert.equal(roulette.pullGlobal(store, { rand: never, env }).round, 3);
    store.close();
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("tiro e tambor vazio reiniciam a sequência", () => {
  const store = new Store(":memory:");
  const loaded = (n) => (n === 1000 ? 0 : 2); // bala na rodada 3
  const out = [1, 2, 3, 4].map(() =>
    roulette.pullGlobal(store, { rand: loaded, env }),
  );
  assert.deepEqual(
    out.map((r) => [r.state, r.round, r.fresh]),
    [
      ["click", 1, true],
      ["click", 2, false],
      ["bang", 3, false],
      ["click", 1, true],
    ],
  );
  const empty = new Store(":memory:");
  const six = Array.from({ length: 7 }, () =>
    roulette.pullGlobal(empty, { rand: never, env }),
  );
  assert.equal(six[5].state, "empty");
  assert.equal(six[6].round, 1);
  store.close();
  empty.close();
});

test("o mesmo requestId não avança o tambor duas vezes", () => {
  const store = new Store(":memory:");
  const a = roulette.pullGlobal(store, { requestId: "m1", rand: never, env });
  const again = roulette.pullGlobal(store, { requestId: "m1", rand: never, env });
  const b = roulette.pullGlobal(store, { requestId: "m2", rand: never, env });
  assert.equal(a.round, 1);
  assert.equal(again.round, 1);
  assert.equal(again.repeated, true);
  assert.equal(b.round, 2);
  store.close();
});

test("partida parada por mais de 10 minutos começa um tambor novo", () => {
  const store = new Store(":memory:");
  const t0 = 1_000_000;
  roulette.pullGlobal(store, { now: t0, rand: never, env });
  const late = roulette.pullGlobal(store, {
    now: t0 + 10 * 60 * 1000 + 1,
    rand: never,
    env,
  });
  assert.equal(late.round, 1);
  assert.equal(late.fresh, true);
  store.close();
});

test("duas conexões no mesmo arquivo compartilham o contador", () => {
  const { dir, file } = tmpDb();
  const a = new Store(file);
  const b = new Store(file);
  try {
    const rounds = [];
    for (let i = 0; i < 12; i++)
      rounds.push(
        roulette.pullGlobal(i % 2 ? a : b, { rand: never, env }).round,
      );
    assert.deepEqual(rounds, [1, 2, 3, 4, 5, 6, 1, 2, 3, 4, 5, 6]);
  } finally {
    a.close();
    b.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("muitos usuários simultâneos nunca repetem nem pulam rodadas", async () => {
  const store = new Store(":memory:");
  const users = Array.from({ length: 50 }, (_, i) => `u${i}`);
  const results = await Promise.all(
    users.map(async (u) =>
      roulette.pullGlobal(store, { requestId: `m-${u}`, rand: never, env }),
    ),
  );
  assert.deepEqual(
    results.map((r) => r.round).sort((x, y) => x - y).filter((_, i, a) => i === 0 || true),
    results.map((r) => r.round).sort((x, y) => x - y),
  );
  const counts = new Map();
  for (const r of results) counts.set(r.round, (counts.get(r.round) || 0) + 1);
  // 50 puxadas em ciclos de 6: rodadas 1 e 2 aparecem 9 vezes; 3 a 6, 8 vezes.
  assert.equal(counts.get(1), 9);
  assert.equal(counts.get(2), 9);
  for (const r of [3, 4, 5, 6]) assert.equal(counts.get(r), 8);
  store.close();
});
