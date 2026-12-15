'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { Store } = require('../src/database/store');
const t = require('../src/systems/tournament');
test('torneio isola grupos, valida turno, progride tabela e recompensa uma vez', () => {
  const s = new Store(':memory:');
  t.open(s, 'g', 'a', 0);
  t.open(s, 'h', 'x', 0);
  for (const id of ['b', 'c', 'd', 'e']) t.join(s, 'g', id, 1);
  assert.throws(() => t.start(s, 'g', 'b', 2), /apenas/);
  let result = t.start(s, 'g', 'a', 2, (n) => n - 1),
    matches = 0;
  while (!result.champion) {
    const players = result.match.players;
    assert.throws(() => t.play(s, 'g', 'outsider', 1, 3), /turno/);
    for (const [who, pos] of [
      [0, 1],
      [1, 4],
      [0, 2],
      [1, 5],
      [0, 3],
    ])
      result = t.play(s, 'g', players[who], pos, 3);
    matches++;
  }
  assert.equal(matches, 4);
  assert.equal(
    s.get(
      'SELECT points FROM game_scores WHERE chat_id=? AND user_id=?',
      'g',
      result.champion,
    ).points,
    5,
  );
  assert.throws(() => t.play(s, 'g', result.champion, 1, 10), /não há/);
  assert.throws(() => t.start(s, 'h', 'x', 2), /quatro/);
  s.close();
});
