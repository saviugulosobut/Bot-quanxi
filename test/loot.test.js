'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { Store } = require('../src/database/store');
const { openBox } = require('../src/systems/economy');
test('caixa consome item uma vez e distribui somente um resultado com probabilidades definidas', () => {
  const s = new Store(':memory:');
  s.user('a');
  s.run('INSERT INTO inventory VALUES(?,?,?)', 'a', 'caixa', 4);
  for (const [roll, item] of [
    [0, 'pocao'],
    [60, 'antidoto'],
    [85, 'amuleto'],
    [95, 'emblema'],
  ])
    assert.equal(
      openBox(s, 'a', () => roll),
      item,
    );
  assert.throws(() => openBox(s, 'a', () => 0), /precisa de uma caixa/);
  assert.equal(
    s.get(
      "SELECT SUM(quantity) AS n FROM inventory WHERE user_id=? AND item<>'caixa'",
      'a',
    ).n,
    4,
  );
  s.close();
});
test('presente move inventário atomicamente e não pode ir para o bot ou ser duplicado', () => {
  const s = new Store(':memory:');
  s.user('a');
  s.protect('bot');
  s.run('INSERT INTO inventory VALUES(?,?,?)', 'a', 'pocao', 2);
  const { giveItem } = require('../src/systems/economy');
  assert.throws(() => giveItem(s, 'a', 'bot', 'pocao', 1), /indisponível/);
  assert.throws(() => giveItem(s, 'a', 'b', 'pocao', 3), /insuficientes/);
  assert.equal(giveItem(s, 'a', 'b', 'pocao', 2), 2);
  assert.throws(() => giveItem(s, 'a', 'b', 'pocao', 1), /insuficientes/);
  assert.equal(
    s.get(
      'SELECT quantity FROM inventory WHERE user_id=? AND item=?',
      'b',
      'pocao',
    ).quantity,
    2,
  );
  s.close();
});
