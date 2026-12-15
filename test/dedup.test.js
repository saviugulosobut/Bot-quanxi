'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { Store } = require('../src/database/store');
const { Registry } = require('../src/core/registry');
const { createRouter } = require('../src/core/router');
test('mensagem repetida não executa comando mesmo após reiniciar o roteador', async () => {
  const s = new Store(':memory:'),
    r = new Registry();
  let calls = 0,
    t = 1000;
  r.add({
    name: 'recompensa',
    category: 'Teste',
    description: 'teste',
    run: async () => {
      calls++;
      return 'ok';
    },
  });
  const make = () =>
    createRouter({
      store: s,
      registry: r,
      ownerId: '1@c.us',
      botId: '9@c.us',
      client: {},
      now: () => (t += 10000),
      logger: { info() {}, error() {} },
    });
  const message = (id) => ({
    id: { _serialized: id },
    body: '!recompensa',
    from: '2@c.us',
    getChat: async () => ({ isGroup: false }),
    reply: async () => {},
  });
  let route = make();
  await Promise.all([route(message('abc')), route(message('abc'))]);
  assert.equal(calls, 1);
  route = make();
  await route(message('abc'));
  assert.equal(calls, 1);
  await route(message('def'));
  assert.equal(calls, 2);
  s.close();
});
