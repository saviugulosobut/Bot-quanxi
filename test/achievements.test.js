"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Store } = require("../src/database/store");
const a = require("../src/systems/achievements");
test("recompensa só é liberada ao cumprir condição e não pode ser duplicada", () => {
  const s = new Store(":memory:");
  s.user("u");
  assert.throws(() => a.claim(s, "u", "guardiao"), /não foi alcançada/);
  s.run("UPDATE users SET bank=500 WHERE id=?", "u");
  assert.deepEqual(a.claim(s, "u", "guardiao", 100), {
    title: "Guardião do Cofre",
    reward: 30,
  });
  assert.equal(s.user("u").wallet, 30);
  const status = a.status(s, "u");
  assert.equal(status.find((x) => x.key === "guardiao").claimed, true);
  assert.equal(status.find((x) => x.key === "guardiao").eligible, true);
  assert.equal(status.find((x) => x.key === "veterano").claimed, false);
  assert.equal(status.find((x) => x.key === "veterano").eligible, false);
  assert.throws(() => a.claim(s, "u", "guardiao", 100), /já foi resgatada/);
  assert.equal(s.user("u").wallet, 30);
  assert.throws(() => a.claim(s, "u", "__proto__"), /desconhecida/);
  assert.equal(a.title(s, "u", "guardiao"), "Guardião do Cofre");
  assert.throws(() => a.title(s, "u", "veterano"), /resgate/);
  s.close();
});
