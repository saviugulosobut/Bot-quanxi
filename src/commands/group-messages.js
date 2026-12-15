'use strict';
const { rethrowUnexpected } = require("../core/rule-error");
const schedule = require('../systems/group-messages');
module.exports = (reg) =>
  reg.add({
    name: 'mensagemauto',
    category: 'Grupo',
    permission: 'admin',
    usage: 'HH:MM | mensagem, ou off',
    required: true,
    description:
      'Agenda uma mensagem diária neste grupo em UTC, sem repetição automática em caso de falha',
    run: async (c) => {
      if (c.text === 'off') {
        c.store.run(
          'UPDATE group_automessages SET enabled=0 WHERE group_id=?',
          c.chatId,
        );
        return '🌙 Mensagem automática desativada neste grupo.';
      }
      const [time, ...parts] = c.text.split('|');
      try {
        schedule.configure(c.store, c.chatId, time.trim(), parts.join('|'));
        return `⚔️ Agenda salva para ${time.trim()} UTC. Um envio por dia neste grupo.`;
      } catch (e) {
        rethrowUnexpected(e);
        return '⚠️ ' + e.message + '.';
      }
    },
  });
