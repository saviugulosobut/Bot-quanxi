'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { Store } = require('../src/database/store');
const { createModeration } = require('../src/core/moderation');
test('antilink apenas exclui mensagens de membros comuns quando bot é admin', async () => {
  const store = new Store(':memory:');
  store.setSetting('g@g.us', 'antilink', 'on');
  let deleted = 0;
  const members = [
    { id: { _serialized: '1@c.us' }, isAdmin: false },
    { id: { _serialized: '2@c.us' }, isAdmin: true },
    { id: { _serialized: '9@c.us' }, isAdmin: true },
  ];
  const moderation = createModeration({
    client: {},
    store,
    ownerId: '8@c.us',
    botId: '9@c.us',
  });
  const msg = (id) => ({
    from: 'g@g.us',
    author: id,
    body: 'veja https://example.com',
    getChat: async () => ({ participants: members }),
    delete: async (everyone) => {
      assert.equal(everyone, true);
      deleted++;
    },
  });
  assert.equal(await moderation(msg('1@c.us')), true);
  assert.equal(await moderation(msg('2@c.us')), false);
  members[2].isAdmin = false;
  assert.equal(await moderation(msg('1@c.us')), false);
  assert.equal(deleted, 1);
  assert.deepEqual(
    store
      .all('SELECT action FROM moderation_history WHERE chat_id=?', 'g@g.us')
      .map((row) => row.action),
    ['solicitação de exclusão por filtro (resultado para todos não confirmado)'],
  );
  store.close();
});
