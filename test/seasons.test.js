'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { Store } = require('../src/database/store');
test('temporada registra somente acréscimos reais e isola usuários e grupos', () => {
  const s = new Store(':memory:'),
    month = new Date().toISOString().slice(0, 7);
  s.run('INSERT INTO game_scores VALUES(?,?,?)', 'g', 'a', 2);
  s.run(
    'UPDATE game_scores SET points=points+? WHERE chat_id=? AND user_id=?',
    3,
    'g',
    'a',
  );
  s.run('INSERT INTO game_scores VALUES(?,?,?)', 'h', 'a', 1);
  assert.equal(
    s.get(
      'SELECT points FROM season_scores WHERE group_id=? AND user_id=? AND month=?',
      'g',
      'a',
      month,
    ).points,
    5,
  );
  assert.equal(
    s.get(
      'SELECT points FROM season_scores WHERE group_id=? AND user_id=? AND month=?',
      'h',
      'a',
      month,
    ).points,
    1,
  );
  s.run(
    'UPDATE game_scores SET points=points WHERE chat_id=? AND user_id=?',
    'g',
    'a',
  );
  assert.equal(
    s.get(
      'SELECT points FROM season_scores WHERE group_id=? AND user_id=? AND month=?',
      'g',
      'a',
      month,
    ).points,
    5,
  );
  s.close();
});
