'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { Store } = require('../src/database/store');
const game = require('../src/systems/party');
test('impostor mantém papel privado e pontua votantes uma vez', () => {
  const s = new Store(':memory:');
  const code = game.open(s, 'g', 'a', 'impostor', 0);
  game.join(s, 'g', 'b', 'impostor', 1);
  game.join(s, 'g', 'c', 'impostor', 2);
  assert.throws(() => game.start(s, 'g', 'b', 'impostor', 3), /apenas/);
  game.start(s, 'g', 'a', 'impostor', 4, () => 0);
  assert.deepEqual(game.role(s, 'a', code, 5), {
    role: 'impostor',
    word: 'livraria',
  });
  assert.deepEqual(game.role(s, 'b', code, 5), {
    role: 'equipe',
    word: 'biblioteca',
  });
  assert.throws(() => game.role(s, 'z', code, 5), /não participa/);
  game.vote(s, 'g', 'a', 'b', 6);
  assert.throws(() => game.vote(s, 'g', 'a', 'c', 7), /já votou/);
  assert.throws(() => game.vote(s, 'g', 'b', 'b', 7), /inválido/);
  game.vote(s, 'g', 'b', 'a', 8);
  assert.equal(game.vote(s, 'g', 'c', 'a', 9).caught, true);
  assert.equal(
    s.get(
      'SELECT points FROM game_scores WHERE chat_id=? AND user_id=?',
      'g',
      'b',
    ).points,
    1,
  );
  assert.throws(() => game.vote(s, 'g', 'c', 'a', 10), /não há/);
  s.close();
});
test('bingo exige cartela completa, números únicos e limita pontuação por rodada', () => {
  const s = new Store(':memory:');
  game.open(s, 'g', 'a', 'bingo', 0);
  game.join(s, 'g', 'b', 'bingo', 1);
  game.start(s, 'g', 'a', 'bingo', 2, (n) => n - 1);
  assert.throws(() => game.bingo(s, 'g', 'a', 3), /não está completa/);
  assert.throws(() => game.draw(s, 'g', 'b', 3), /apenas/);
  const card = game.card(s, 'g', 'a', 3);
  assert.equal(new Set(card.numbers).size, 9);
  for (let i = 0; i < 9; i++)
    assert.equal(
      game.draw(s, 'g', 'a', 3 + i, () => 0),
      i + 1,
    );
  assert.equal(game.bingo(s, 'g', 'a', 20), true);
  assert.equal(
    s.get(
      'SELECT points FROM game_scores WHERE chat_id=? AND user_id=?',
      'g',
      'a',
    ).points,
    3,
  );
  assert.throws(() => game.bingo(s, 'g', 'a', 20), /não está/);
  s.close();
});
test('salas expiram e ficam isoladas entre grupos e categorias', () => {
  const s = new Store(':memory:');
  const old = game.open(s, 'g', 'a', 'impostor', 0);
  game.open(s, 'h', 'a', 'impostor', 1);
  game.open(s, 'g', 'a', 'bingo', 1);
  assert.throws(() => game.open(s, 'g', 'b', 'impostor', 2), /existe/);
  game.open(s, 'g', 'b', 'impostor', 1200001);
  assert.throws(() => game.role(s, 'a', old, 1200002), /expirada/);
  s.close();
});
