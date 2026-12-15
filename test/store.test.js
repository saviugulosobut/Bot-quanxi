'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { Store } = require('../src/database/store');
test('casamentos exigem consentimento e protegem o bot no banco', () => {
  const s = new Store(':memory:');
  s.protect('bot@c.us');
  assert.throws(() => s.propose('g', 'a', 'bot@c.us'), /protected/);
  assert.throws(
    () =>
      s.run(
        'INSERT INTO relationships VALUES(?,?,?,?)',
        'g',
        'a',
        'bot@c.us',
        Date.now(),
      ),
    /protected/,
  );
  assert.throws(
    () =>
      s.run(
        'INSERT INTO proposals VALUES(?,?,?,?)',
        'g',
        'a',
        'bot@c.us',
        Date.now(),
      ),
    /protected/,
  );
  s.propose('g', 'a', 'b');
  assert.equal(s.partner('g', 'a'), undefined);
  assert.throws(() => s.respond('g', 'c', true), /no proposal/);
  s.respond('g', 'b', true);
  assert.ok(s.partner('g', 'a'));
  assert.throws(() => s.propose('g', 'a', 'c'), /married/);
  s.divorce('g', 'a');
  assert.equal(s.partner('g', 'a'), undefined);
  assert.equal(s.all('SELECT * FROM relationship_history').length, 2);
  s.propose('g', 'a', 'b');
  s.respond('g', 'b', false);
  assert.equal(s.partner('g', 'a'), undefined);
  s.close();
});
test('identidade protegida remove vínculos anteriores e bloqueia updates', () => {
  const s = new Store(':memory:');
  s.propose('g', 'a', 'b');
  s.respond('g', 'b', true);
  s.protect('a');
  assert.equal(s.partner('g', 'b'), undefined);
  s.run('INSERT INTO relationships VALUES(?,?,?,?)', 'g', 'c', 'd', 1);
  assert.throws(
    () => s.run('UPDATE relationships SET a=? WHERE a=?', 'a', 'c'),
    /protected/,
  );
  s.close();
});
test('economia é persistente e transferências e cooldowns são atômicos', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'quanxi-'));
  const file = path.join(dir, 'db.sqlite');
  let s = new Store(file);
  assert.equal(s.claim('a', 'daily', 86400000, 100), 0);
  assert.ok(s.claim('a', 'daily', 86400000, 100) > 0);
  s.transfer('a', 'b', 30);
  assert.throws(() => s.transfer('a', 'b', 100), /insufficient/);
  assert.throws(() => s.transfer('a', 'b', -1), /invalid/);
  s.transfer('a', 'a', 20, 'wallet', 'bank');
  await s.backup(path.join(dir, 'backup.sqlite'));
  s.close();
  s = new Store(file);
  assert.equal(s.user('a').wallet, 50);
  assert.equal(s.user('a').bank, 20);
  assert.equal(s.user('b').wallet, 30);
  s.close();
  s = new Store(path.join(dir, 'backup.sqlite'));
  assert.equal(s.user('b').wallet, 30);
  s.close();
  fs.rmSync(dir, { recursive: true, force: true });
});
