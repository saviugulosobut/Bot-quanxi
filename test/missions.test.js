'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { Store } = require('../src/database/store');
const m = require('../src/systems/missions');
const rpg = require('../src/systems/rpg');
test('missões verificam ações reais, têm períodos UTC e pagam somente uma vez', () => {
  const s = new Store(':memory:'),
    monday = Date.UTC(2026, 0, 5, 12);
  assert.equal(m.weekOf(monday), '2026-01-05');
  assert.equal(m.weekOf(monday - 86400000), '2025-12-29');
  assert.throws(() => m.claim(s, 'a', 'patrulha', monday), /não foi concluída/);
  m.record(s, 'a', 'work', monday);
  assert.equal(m.progress(s, 'a', 'patrulha', monday).count, 1);
  assert.equal(m.claim(s, 'a', 'patrulha', monday).reward, 25);
  assert.throws(() => m.claim(s, 'a', 'patrulha', monday), /já resgatada/);
  assert.equal(s.user('a').wallet, 25);
  assert.equal(m.progress(s, 'a', 'patrulha', monday + 86400000).count, 0);
  for (let i = 0; i < 8; i++)
    m.record(s, 'a', 'victory', monday + (i % 7) * 86400000);
  assert.equal(m.claim(s, 'a', 'vigilia', monday + 6 * 86400000).reward, 130);
  assert.throws(
    () => m.claim(s, 'a', 'vigilia', monday + 7 * 86400000),
    /não foi concluída/,
  );
  s.close();
});
test('trabalho e vitória alimentam progresso somente após sucesso', () => {
  const s = new Store(':memory:');
  s.claim('a', 'work', 3600000, 40);
  s.claim('a', 'work', 3600000, 40);
  assert.equal(m.progress(s, 'a', 'patrulha').count, 1);
  rpg.join(s, 'a', 'cacador');
  rpg.begin(s, 'a', false, () => 0);
  assert.equal(m.progress(s, 'a', 'caca').count, 0);
  let result;
  do {
    result = rpg.turn(s, 'a', 'atacar', (min, max) => max - 1);
  } while (result.result === 'continua');
  assert.equal(result.result, 'vitoria');
  assert.equal(m.progress(s, 'a', 'caca').count, 1);
  assert.throws(() => m.claim(s, 'a', '__proto__'), /desconhecida/);
  s.close();
});
