'use strict';
const { rethrowUnexpected } = require('../core/rule-error');
const achievements = require('../systems/achievements');
module.exports = (reg) => {
  const add = (d) => reg.add({ category: 'Economia', ...d });
  add({
    name: 'conquistas',
    description: 'Mostra objetivos e recompensas fictícias únicas',
    run: async (c) => {
      const rows = achievements.status(c.store, c.actor);
      return `🏅 ARQUIVO DE CONQUISTAS\n${rows.map((x) => `${x.claimed ? '✓' : x.eligible ? '✦' : '🔒'} ${x.key}: ${x.description} · ${x.reward} lâminas`).join('\n')}\nUse ${c.prefix}resgatarconquista nome.`;
    },
  });
  add({
    name: 'resgatarconquista',
    usage: 'nome',
    required: true,
    description: 'Resgata uma conquista alcançada uma vez',
    run: async (c) => {
      if (c.args.length !== 1) return `Use ${c.prefix}resgatarconquista nome.`;
      try {
        const x = achievements.claim(c.store, c.actor, c.args[0]);
        return `🏅 ${x.title} entrou no seu arquivo. +${x.reward} lâminas; esta recompensa é única.`;
      } catch (e) {
        rethrowUnexpected(e);
        return '⚔️ ' + e.message + '.';
      }
    },
  });
  add({
    name: 'titulo',
    usage: 'nome|nenhum',
    required: true,
    description: 'Escolhe um título de conquista já resgatada',
    run: async (c) => {
      if (c.args.length !== 1) return `Use ${c.prefix}titulo nome|nenhum.`;
      try {
        const result = achievements.title(c.store, c.actor, c.args[0]);
        return result
          ? `⚔️ Seu novo título é ${result}.`
          : '⚔️ Título removido.';
      } catch (e) {
        rethrowUnexpected(e);
        return '⚔️ ' + e.message + '.';
      }
    },
  });
};
