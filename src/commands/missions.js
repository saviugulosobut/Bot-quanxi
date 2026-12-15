'use strict';
const { rethrowUnexpected } = require('../core/rule-error');
const { missions, progress, claim } = require('../systems/missions');
module.exports = (reg) => {
  reg.add({
    name: 'missoes',
    category: 'RPG',
    description: 'Mostra missões diárias e semanais em UTC',
    run: async (c) => {
      const rows = Object.keys(missions).map((key) =>
        progress(c.store, c.actor, key),
      );
      return `📜 MURAL DE MISSÕES · UTC\n${rows.map((x) => `${x.claimed ? '✓' : x.count >= x.target ? '✦' : '◦'} ${x.key} — ${x.description} (${Math.min(x.count, x.target)}/${x.target}) · ${x.reward} lâminas`).join('\n')}\nUse ${c.prefix}coletarmissao nome. Missões diárias reiniciam à meia-noite; a semanal, na segunda.`;
    },
  });
  reg.add({
    name: 'coletarmissao',
    category: 'RPG',
    usage: 'nome',
    required: true,
    description: 'Resgata uma missão concluída uma vez por período',
    run: async (c) => {
      if (c.args.length !== 1) return `Use ${c.prefix}coletarmissao nome.`;
      try {
        const m = claim(c.store, c.actor, c.args[0]);
        return `📜 ${m.title} concluída. +${m.reward} lâminas na carteira. A guilda registrou seu trabalho.`;
      } catch (e) {
        rethrowUnexpected(e);
        return '⚔️ ' + e.message + '.';
      }
    },
  });
};
