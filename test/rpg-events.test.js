'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { Store } = require('../src/database/store');
const rpg = require('../src/systems/rpg');
test('XP dobrado exige opção do grupo e fim de semana, determinado no início', () => {
  const s = new Store(':memory:');
  rpg.join(s, 'a', 'cacador');
  s.setSetting('group', 'event:dxp', 'on');
  const saturday = Date.UTC(2026, 0, 3, 12),
    monday = Date.UTC(2026, 0, 5, 12);
  assert.equal(
    rpg.begin(s, 'a', false, () => 0, undefined, {
      group: 'outro',
      now: saturday,
    }).multiplier,
    1,
  );
  let result;
  do {
    result = rpg.turn(s, 'a', 'atacar', (a, b) => (b ? b - 1 : 0));
  } while (result.result === 'continua');
  assert.equal(result.xp, 35);
  assert.equal(
    rpg.begin(s, 'a', false, () => 0, undefined, {
      group: 'group',
      now: monday,
    }).multiplier,
    1,
  );
  do {
    result = rpg.turn(s, 'a', 'atacar', (a, b) => (b ? b - 1 : 0));
  } while (result.result === 'continua');
  assert.equal(result.xp, 35);
  assert.equal(
    rpg.begin(s, 'a', false, () => 0, undefined, {
      group: 'group',
      now: saturday,
    }).multiplier,
    2,
  );
  s.setSetting('group', 'event:dxp', 'off');
  do {
    result = rpg.turn(s, 'a', 'atacar', (a, b) => (b ? b - 1 : 0));
  } while (result.result === 'continua');
  assert.equal(result.xp, 70);
  assert.equal(result.multiplier, 2);
  assert.equal(
    s.get('SELECT * FROM rpg_battle_bonus WHERE user_id=?', 'a'),
    undefined,
  );
  s.close();
});
