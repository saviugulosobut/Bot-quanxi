'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { Store } = require('../src/database/store');
const { give } = require('../src/systems/reputation');
test('reconhecimento é diário e isolado por grupo, sem poder votar no próprio usuário ou no bot', () => {
  const s = new Store(':memory:');
  s.protect('bot');
  const day = Date.UTC(2026, 0, 5, 12);
  assert.throws(() => give(s, 'g@g.us', 'a', 'a', day), /outra pessoa/);
  assert.throws(() => give(s, 'g@g.us', 'a', 'bot', day), /não recebe/);
  assert.equal(give(s, 'g@g.us', 'a', 'b', day), 1);
  assert.throws(() => give(s, 'g@g.us', 'a', 'c', day), /já reconheceu/);
  assert.equal(give(s, 'h@g.us', 'a', 'b', day), 1);
  assert.equal(give(s, 'g@g.us', 'a', 'b', day + 86400000), 2);
  assert.equal(s.get('SELECT COUNT(*) AS n FROM reputation_votes').n, 3);
  s.close();
});
