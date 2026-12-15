'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { Store } = require('../src/database/store');
const { calendar, quanxiGift } = require('../src/systems/events');
test('evento mensal obedece dia UTC e não permite resgate repetido', () => {
  const s = new Store(':memory:');
  const event = Date.UTC(2026, 11, 15),
    other = Date.UTC(2026, 11, 14, 23, 59);
  assert.equal(calendar(event).day, 15);
  assert.throws(() => quanxiGift(s, 'a', other), /dia 15/);
  assert.equal(quanxiGift(s, 'a', event), 75);
  assert.equal(s.user('a').wallet, 75);
  assert.throws(() => quanxiGift(s, 'a', event + 3600000), /já abriu/);
  assert.equal(quanxiGift(s, 'a', Date.UTC(2027, 0, 15)), 75);
  assert.equal(s.user('a').wallet, 150);
  s.close();
});
