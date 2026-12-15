"use strict";
const dungeon = require("../systems/dungeon");
const { rethrowUnexpected } = require("../core/rule-error");

module.exports = (reg) => {
  const add = (d) => reg.add({ category: "RPG", ...d });
  const wrap = (fn) => async (c) => {
    try {
      return await fn(c);
    } catch (error) {
      rethrowUnexpected(error);
      return `🕯️ ${error.message}.`;
    }
  };
  function show(c, game) {
    if (!game)
      return `🕯️ Não há masmorra em andamento. No nível 2, use ${c.prefix}iniciarmasmorra para entrar na Galeria das Lanternas.`;
    if (game.phase === "finished") {
      if (game.outcome === "derrota")
        return `🌙 A expedição terminou na sala ${game.stage}, sem recompensa. Você pode tentar novamente com ${c.prefix}iniciarmasmorra.`;
      return `🏆 MASMORRA CONCLUÍDA\nAs três lanternas voltaram a acender. Você recebeu ${game.reward} lâminas fictícias e ${game.xp} XP${game.multiplier === 2 ? " (evento em dobro)" : ""}.\nNível ${game.level} · XP ${game.currentXp}/${game.level * 100}. A recompensa é limitada a uma vitória por dia UTC.`;
    }
    const last = game.last
      ? `\nÚltima ação: ${game.last.action} · dano ${game.last.damage} · recebido ${game.last.incoming}.${game.last.weakness ? " Fraqueza explorada: +3 de dano." : ""}${game.last.roomCleared ? " Sala vencida; próxima porta aberta." : ""}`
      : "";
    return `🕯️ GALERIA DAS LANTERNAS · SALA ${game.stage}/3\n${game.room}: ${game.enemy}, ${game.enemyHp} HP\n${game.scene}\nFraqueza: ${game.weakness} (+3 de dano).\nVocê: ${game.playerHp}/${game.maxHp} HP · Foco ${game.focused ? "ativo" : "inativo"}.${last}\nUse ${c.prefix}masmorraacao atacar|habilidade|foco|curar. Foco reduz o dano recebido pela metade neste turno e soma 6 ao próximo ataque; curar consome uma poção. A vida continua entre as salas.`;
  }
  add({
    name: "masmorra",
    description: "Mostra sua expedição individual ou resultado recente",
    run: wrap(async (c) => show(c, dungeon.status(c.store, c.actor))),
  });
  add({
    name: "iniciarmasmorra",
    description: "Inicia a Galeria das Lanternas no nível 2",
    run: wrap(async (c) =>
      show(c, dungeon.start(c.store, c.actor, Date.now(), c.chatId)),
    ),
  });
  add({
    name: "masmorraacao",
    usage: "atacar|habilidade|foco|curar",
    required: true,
    description: "Executa uma ação na sua masmorra",
    run: wrap(async (c) => {
      if (c.args.length !== 1)
        return `Use ${c.prefix}masmorraacao atacar|habilidade|foco|curar.`;
      return show(c, dungeon.act(c.store, c.actor, c.args[0].toLowerCase()));
    }),
  });
  add({
    name: "sairmasmorra",
    description: "Abandona a masmorra ou remove seu resultado recente",
    run: wrap(async (c) =>
      dungeon.close(c.store, c.actor)
        ? "🌙 Resultado da masmorra removido. Recompensa e experiência permanecem."
        : "🌙 Você deixou a masmorra sem recompensa.",
    ),
  });
};
