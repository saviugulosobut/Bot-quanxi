"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const roulette = require("../src/systems/roulette");

test.beforeEach(() => roulette.reset());

test("com bala na rodada 3, o tiro sai na terceira puxada", () => {
  const values = [0, 2]; // sorteio de carregar (0 < 500) e posição 1 + 2 = 3
  const rand = () => values.shift();
  const env = { ROLETA_CHANCE: "0.5" };
  const states = [1, 2, 3].map(() =>
    roulette.pull("g", "a", { rand, env }),
  );
  assert.deepEqual(
    states.map((s) => s.state),
    ["click", "click", "bang"],
  );
  assert.equal(states[0].fresh, true);
  assert.equal(states[1].fresh, false);
});

test("tambor vazio termina em seis rodadas sem tiro", () => {
  const rand = () => 999; // nunca carrega
  const out = Array.from({ length: 6 }, () =>
    roulette.pull("g", "a", { rand, env: { ROLETA_CHANCE: "0.5" } }),
  );
  assert.equal(out[5].state, "empty");
  assert.equal(out[5].round, 6);
});

test("partidas de pessoas e grupos diferentes são independentes", () => {
  const rand = () => 0;
  roulette.pull("g1", "a", { rand });
  assert.equal(roulette.pull("g2", "a", { rand }).round, 1);
  assert.equal(roulette.pull("g1", "b", { rand }).round, 1);
});

test("silêncio dura 5 minutos e depois expira", () => {
  const t0 = 1_000_000;
  roulette.mute("g", "a", t0);
  assert.equal(roulette.hasMutes("g", t0 + 1000), true);
  assert.equal(roulette.isMuted("g", "a", t0 + 299_000), true);
  assert.equal(roulette.isMuted("g", "b", t0 + 1000), false);
  assert.equal(roulette.isMuted("g", "a", t0 + 300_001), false);
  assert.equal(roulette.hasMutes("g", t0 + 300_001), false);
});

test("comando silencia quem leva o tiro e poupa o dono", async () => {
  const { buildRegistry } = require("../src/core/build-registry");
  const cmd = buildRegistry().get("roleta");
  const old = process.env.ROLETA_CHANCE;
  process.env.ROLETA_CHANCE = "1";
  try {
    let text = "";
    for (let i = 0; i < 6 && !text.includes("BANG"); i++)
      text = await cmd.run({ chatId: "g", actor: "x", prefix: "!", ownerId: "o" });
    assert.match(text, /BANG/);
    assert.equal(roulette.isMuted("g", "x"), true);
    roulette.reset();
    for (let i = 0; i < 6 && !text.includes("imune"); i++)
      text = await cmd.run({ chatId: "g", actor: "o", prefix: "!", ownerId: "o" });
    assert.match(text, /imune/);
    assert.equal(roulette.isMuted("g", "o"), false);
  } finally {
    if (old === undefined) delete process.env.ROLETA_CHANCE;
    else process.env.ROLETA_CHANCE = old;
  }
});
