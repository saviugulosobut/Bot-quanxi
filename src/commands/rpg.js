"use strict";
const rpg = require("../systems/rpg");
const { rethrowUnexpected } = require("../core/rule-error");
const forgeNames = Object.freeze({
  lanca: "Vigil Spear",
  amuleto: "Amulet",
  couraca: "Bell Cuirass",
  antidoto: "Antidote",
  aurora: "Dawn Blade",
  manto: "Fog Mantle",
});
const forgeErrors = new Map([
  ["receita desconhecida", "unknown recipe"],
  ["escolha uma classe primeiro", "choose a class first"],
  ["saldo insuficiente", "insufficient balance"],
]);
module.exports = (reg) => {
  const add = (d) => reg.add({ ...d, category: "RPG" });
  const wrap = (fn) => async (c) => {
    try {
      return await fn(c);
    } catch (e) {
      rethrowUnexpected(e);
      return `⚠️ ${e.message}.`;
    }
  };
  function resultText(r, prefix) {
    if (r.result === "vitoria") {
      const chapter = r.chapter && rpg.REGIONS[r.chapter];
      return `🏆 ${r.enemy} caiu.${r.status || ""} ${chapter?.resolution || "A névoa perdeu mais um posto."}\n🎒 +${r.reward} lâminas · +${r.xp} XP${r.multiplier === 2 ? " (dobro)" : ""} · Nível ${r.level} (${r.currentXp}/${r.level * 100} XP).\nPróximo passo: ${prefix}${chapter ? "campanha" : "missao"}.`;
    }
    return `💀 Você foi derrotado.${r.status || ""} Pode iniciar outra missão.`;
  }
  add({
    name: "classe",
    usage: "cacador|hibrido|espadachim|assassino|especial",
    description: "Inicia sua aventura com uma classe",
    run: wrap(async (c) => {
      if (c.args.length !== 1)
        return `Use ${c.prefix}classe cacador|hibrido|espadachim|assassino|especial.`;
      rpg.join(c.store, c.actor, c.args[0]?.toLowerCase());
      return `⚔️ Classe escolhida. Quanxi deixou missões no quadro. Use ${c.prefix}missao para iniciar um combate.`;
    }),
  });
  add({
    name: "rpg",
    description: "Mostra seu personagem",
    run: wrap(async (c) => {
      const p = c.store.get(
        "SELECT * FROM rpg_players WHERE user_id=?",
        c.actor,
      );
      if (!p) return `Escolha sua classe com ${c.prefix}classe.`;
      const trait = c.store.get(
        "SELECT origin FROM rpg_traits WHERE user_id=?",
        c.actor,
      );
      const armor = c.store.get(
        "SELECT armor FROM rpg_armor WHERE user_id=?",
        c.actor,
      )?.armor;
      const stats = rpg.attributes(p, trait, armor);
      const origin = trait
        ? rpg.ORIGINS[trait.origin]?.name || trait.origin
        : "não escolhida (atributos humanos)";
      const talent = rpg.TALENTS[p.class];
      return `⚔️ ${rpg.CLASSES[p.class]} · Nível ${p.level}\n✨ XP ${p.xp}/${p.level * 100} · Vitórias ${p.wins}\n🌙 Origem: ${origin}\n🗡️ Arma: ${p.weapon} · Armadura: ${rpg.ARMORS[armor]?.name || "nenhuma"}\n❤️ Vida máxima: ${stats.maxHp} · Defesa: ${stats.defense}\n⚔️ Bônus de ataque: +${stats.attackBonus} · Bônus de habilidade: +${stats.skillBonus}\n🌟 Talento ${talent.name}: ${talent.description}. Use ${c.prefix}talento, com duas ações entre usos.`;
    }),
  });
  for (const [name, boss] of [
    ["missao", false],
    ["chefe", true],
  ])
    add({
      name,
      description: boss
        ? "Enfrenta o chefe a partir do nível 3"
        : "Inicia uma missão de combate",
      run: wrap(async (c) => {
        if (c.args?.length) return `Use ${c.prefix}${name}.`;
        const e = rpg.begin(c.store, c.actor, boss, undefined, undefined, {
          group: c.chatId,
        });
        return `⚔️ ${e.name} apareceu com ${e.hp} de vida.${e.multiplier === 2 ? " Evento: XP em dobro." : ""}${e.hint ? "\n" + e.hint : ""} Use ${c.prefix}atacar, ${c.prefix}habilidade ou ${c.prefix}curar.`;
      }),
    });
  for (const name of [
    "atacar",
    "habilidade",
    "talento",
    "curar",
    "defender",
    "foco",
    "antidoto",
  ])
    add({
      name,
      description: "Executa uma ação em seu combate",
      run: wrap(async (c) => {
        if (c.args?.length) return `Use ${c.prefix}${name}.`;
        const r = rpg.turn(c.store, c.actor, name);
        if (r.result === "vitoria" || r.result === "derrota")
          return resultText(r, c.prefix);
        return `⚔️ Dano: ${r.damage} · Recebido: ${r.incoming}. ${r.enemy}: ${r.enemyHp} HP · Você: ${r.playerHp} HP. ${r.status || ""}`;
      }),
    });
  add({
    name: "ultimocombate",
    usage: "[apagar]",
    description: "Consulta ou remove seu resultado recente de combate",
    run: wrap(async (c) => {
      if (c.args.length === 1 && c.args[0] === "apagar") {
        rpg.clearResult(c.store, c.actor);
        return "🌙 Resultado recente removido. Pontos, experiência e recompensas permanecem.";
      }
      if (c.args.length)
        return `Use ${c.prefix}ultimocombate ou ${c.prefix}ultimocombate apagar.`;
      const result = rpg.recentResult(c.store, c.actor);
      if (!result) return "🌙 Não há resultado recente de combate para você.";
      return `${resultText(result, c.prefix)}\nRegistro temporário por até 24 horas ou até iniciar outro combate. Para remover: ${c.prefix}ultimocombate apagar.`;
    }),
  });
  add({
    name: "combate",
    description: "Mostra seu combate atual e os efeitos ativos",
    run: wrap(async (c) => {
      const battle = rpg.battleStatus(c.store, c.actor);
      return `⚔️ COMBATE ATUAL\n${battle.enemy}: ${battle.enemyHp} HP · Você: ${battle.playerHp}/${battle.maxHp} HP${battle.hint ? "\n" + battle.hint : ""}\nTurnos concluídos: ${battle.rounds} · Sangramento: ${battle.bleed} · Foco: ${battle.focused ? "ativo" : "não"}\nTalento: ${battle.talentWait ? `aguarde ${battle.talentWait} ação(ões)` : "disponível"}. Use ${c.prefix}atacar, ${c.prefix}habilidade ou ${c.prefix}fugir.`;
    }),
  });
  add({
    name: "fugir",
    description: "Abandona seu combate atual sem receber recompensas",
    run: wrap(async (c) => {
      if (c.args?.length) return `Use ${c.prefix}fugir.`;
      rpg.flee(c.store, c.actor);
      return `🌙 Você deixou o combate sem recompensa. A próxima missão começa com vida cheia; use ${c.prefix}missao quando quiser.`;
    }),
  });
  add({
    name: "equipar",
    usage: "lamina|lanca|catalisador|aurora|armadura|couraca|manto",
    description: "Equipa arma ou armadura do inventário",
    run: wrap(async (c) => {
      if (c.args.length !== 1) return `Use ${c.prefix}equipar item.`;
      rpg.equip(c.store, c.actor, c.args[0]);
      return "🗡️ Equipamento ajustado.";
    }),
  });
  add({
    name: "receitas",
    description: "Mostra equipamentos que podem ser feitos na forja",
    run: async (c) => {
      if (c.args.length) return `Use ${c.prefix}receitas.`;
      const english = c.language === "en";
      const { RECIPES } = require("../systems/forge");
      const { ITEMS } = require("../systems/economy");
      const lines = Object.entries(RECIPES).map(([key, recipe]) => {
        const ingredients = Object.entries(recipe.ingredients)
          .map(
            ([item, count]) =>
              `${count}× ${english ? forgeNames[item] : ITEMS[item].name} (${item})`,
          )
          .join(" + ");
        if (english) {
          const weapon = rpg.WEAPONS[key],
            armor = rpg.ARMORS[key];
          const bonus = weapon
            ? `+${weapon.attack} attack and +${weapon.skill} skill`
            : `+${armor.defense} defense`;
          return `${forgeNames[key]} (${key}): ${ingredients} + ${recipe.fee} fictional blades. ${bonus}. Shop resale: ${Math.floor(ITEMS[key].price / 2)} blades.`;
        }
        return `${ITEMS[key].name} (${key}): ${ingredients} + ${recipe.fee} lâminas. ${ITEMS[key].description} Venda à loja: ${Math.floor(ITEMS[key].price / 2)} lâminas.`;
      });
      if (english)
        return `⚒️ VIGIL FORGE\n${lines.join("\n")}\nChoose a class and use ${c.prefix}forjar aurora or ${c.prefix}forjar manto. Consumed equipment is removed from your character if no copy remains.`;
      return `⚒️ FORJA DA VIGÍLIA\n${lines.join("\n")}\nEscolha uma classe e use ${c.prefix}forjar aurora ou ${c.prefix}forjar manto. Equipamentos consumidos saem da ficha se não houver outra cópia.`;
    },
  });
  add({
    name: "forjar",
    usage: "aurora|manto",
    required: true,
    description: "Fabrica um equipamento usando itens e lâminas fictícias",
    run: wrap(async (c) => {
      if (c.args.length !== 1) return `Use ${c.prefix}forjar aurora|manto.`;
      try {
        const result = require("../systems/forge").craft(
          c.store,
          c.actor,
          c.args[0].toLowerCase(),
        );
        const item = require("../systems/economy").ITEMS[result.key];
        return c.language === "en"
          ? `⚒️ The forge delivered ${forgeNames[result.key]} [epic]. Materials consumed and ${result.fee} fictional blades paid.\nWallet: ${result.before} → ${result.after}. Use ${c.prefix}equipar ${result.key}.`
          : `⚒️ A forja entregou ${item.name} [${item.rarity}]. Materiais consumidos e ${result.fee} lâminas pagas.\nCarteira: ${result.before} → ${result.after}. Use ${c.prefix}equipar ${result.key}.`;
      } catch (error) {
        rethrowUnexpected(error);
        if (c.language !== "en") throw error;
        const material = /^material insuficiente: ([a-z]+)$/.exec(
          error.message,
        );
        const message = material
          ? `not enough materials: ${forgeNames[material[1]] || material[1]} (${material[1]})`
          : forgeErrors.get(error.message) || "this action is unavailable";
        return `⚠️ ${message}.`;
      }
    }),
  });
  add({
    name: "rankrpg",
    description: "Ranking de personagens",
    run: async (c) => {
      const rows = c.store.all(
        "SELECT user_id,level,xp,wins FROM rpg_players ORDER BY level DESC,xp DESC,wins DESC LIMIT 10",
      );
      return rows.length
        ? rows
            .map(
              (p, i) =>
                `${i + 1}. ${p.user_id === c.actor ? "Você" : "Caçador"} — nível ${p.level}, ${p.wins} vitórias`,
            )
            .join("\n")
        : "Ainda não há caçadores.";
    },
  });
  add({
    name: "classes",
    description: "Mostra as especialidades e bônus de classe",
    run: async () =>
      Object.entries(rpg.CLASSES)
        .map(([key, value]) => {
          const stat = rpg.STATS[key];
          return `${value} (${key}) · Vida +${stat.hp} · Ataque +${stat.damage} · Habilidade +${stat.skill} · Defesa +${stat.defense}\n  Talento: ${rpg.TALENTS[key].name} — ${rpg.TALENTS[key].description}.`;
        })
        .join("\n") + "\nTalentos exigem duas ações entre usos.",
  });
  add({
    name: "campanha",
    description: "Mostra o progresso de Os Sinos da Névoa",
    run: wrap(async (c) => {
      const p = c.store.get(
        "SELECT level FROM rpg_players WHERE user_id=?",
        c.actor,
      );
      if (!p)
        return `Escolha sua classe com ${c.prefix}classe para abrir o mapa.`;
      const rows = Object.entries(rpg.REGIONS).map(([key, x]) => {
        const cleared = c.store.setting(c.actor, "campaign:" + key) === "on";
        const ready =
          p.level >= x.min &&
          (!x.after ||
            c.store.setting(c.actor, "campaign:" + x.after) === "on");
        return `${cleared ? "✓" : ready ? "✦" : "🔒"} ${x.title} (${key}) — nível ${x.min}`;
      });
      return `⚔️ OS SINOS DA NÉVOA\n${rows.join("\n")}\nQuanxi deixou sua rota num bilhete. Abra uma etapa com ${c.prefix}explorar região.`;
    }),
  });
  add({
    name: "explorar",
    usage: "docas|cisterna|torre|farol|subsolo|horizonte",
    required: true,
    description: "Abre um combate de campanha numa região disponível",
    run: wrap(async (c) => {
      if (c.args.length !== 1)
        return `Use ${c.prefix}explorar docas|cisterna|torre|farol|subsolo|horizonte.`;
      const key = c.args[0];
      const enemy = rpg.begin(c.store, c.actor, false, undefined, key, {
        group: c.chatId,
      });
      return `⚔️ ${rpg.REGIONS[key].title}\n${rpg.REGIONS[key].note}\nO inimigo ${enemy.name} tem ${enemy.hp} HP. Use ${c.prefix}atacar ou ${c.prefix}habilidade.`;
    }),
  });
  add({
    name: "origem",
    usage: "humano|crepuscular|guardiao",
    description: "Escolhe uma origem fictícia permanente para sua ficha",
    required: true,
    run: wrap(async (c) => {
      if (c.args.length !== 1)
        return `Use ${c.prefix}origem humano|crepuscular|guardiao.`;
      rpg.chooseOrigin(c.store, c.actor, c.args[0]);
      return `⚔️ Origem escolhida: ${rpg.ORIGINS[c.args[0]].name}. Os atributos passam a valer; em uma masmorra em andamento, a vida atual não aumenta automaticamente.`;
    }),
  });
  add({
    name: "origens",
    description: "Mostra as origens fictícias e seus atributos",
    run: async () =>
      Object.entries(rpg.ORIGINS)
        .map(
          ([key, v]) =>
            `${v.name} (${key}): vida +${v.hp}, ataque +${v.attack}, defesa +${v.defense}`,
        )
        .join("\n"),
  });
};
