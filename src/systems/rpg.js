"use strict";
const { RuleError } = require("../core/rule-error");
const crypto = require("node:crypto");
const { WEAPONS, ARMORS } = require("./equipment");
const RESULT_TTL = 24 * 60 * 60000;
const CLASSES = Object.freeze({
  cacador: "Caçador de Demônios",
  hibrido: "Híbrido",
  espadachim: "Espadachim",
  assassino: "Assassino",
  especial: "Caçador Especial",
});
const STATS = {
  cacador: { hp: 5, damage: 2, skill: 3, defense: 0 },
  hibrido: { hp: 16, damage: 0, skill: 3, defense: 1 },
  espadachim: { hp: 4, damage: 4, skill: 2, defense: 0 },
  assassino: { hp: 0, damage: 2, skill: 6, defense: 0 },
  especial: { hp: 7, damage: 0, skill: 4, defense: 2 },
};
const TALENTS = Object.freeze({
  cacador: {
    name: "Mira da Vigília",
    description: "golpe preciso com dano extra",
  },
  hibrido: {
    name: "Fôlego Mutante",
    description: "golpe e recuperação de até 10 de vida",
  },
  espadachim: {
    name: "Corte do Horizonte",
    description: "golpe de dano elevado",
  },
  assassino: {
    name: "Passo Fantasma",
    description: "golpe e redução de 3 no dano recebido",
  },
  especial: {
    name: "Selo do Sino",
    description:
      "golpe, redução de 2 no dano recebido e fim do sangramento após o dano inicial do turno",
  },
});
const ORIGINS = Object.freeze({
  humano: { name: "Humano", hp: 0, attack: 1, defense: 0 },
  crepuscular: { name: "Crepuscular", hp: 4, attack: 2, defense: 0 },
  guardiao: { name: "Guardião", hp: 12, attack: 0, defense: 1 },
});
const maxHp = (p, trait) =>
  60 +
  p.level * 5 +
  (STATS[p.class]?.hp || 0) +
  (ORIGINS[trait?.origin]?.hp || 0);
function attributes(p, trait, armor) {
  const stats = STATS[p.class];
  if (!stats) throw new RuleError("classe desconhecida");
  const origin = ORIGINS[trait?.origin] || ORIGINS.humano;
  const weapon = Object.values(WEAPONS).find(
    (entry) => entry.stored === p.weapon,
  );
  const armorStats = Object.hasOwn(ARMORS, armor) ? ARMORS[armor] : null;
  const offense = p.level * 2 + origin.attack;
  return {
    maxHp: maxHp(p, trait),
    attackBonus: stats.damage + offense + (weapon?.attack || 0),
    skillBonus: stats.skill + offense + (weapon?.skill || 0),
    defense: stats.defense + origin.defense + (armorStats?.defense || 0),
  };
}
function addExperience(player, gained) {
  let xp = player.xp + gained,
    level = player.level;
  while (xp >= level * 100) {
    xp -= level * 100;
    level++;
  }
  return { xp, level };
}
function chooseOrigin(store, id, origin) {
  return store.tx(() => {
    if (!Object.hasOwn(ORIGINS, origin)) throw new RuleError("origem inválida");
    if (!store.get("SELECT user_id FROM rpg_players WHERE user_id=?", id))
      throw new RuleError("escolha uma classe primeiro");
    if (store.get("SELECT user_id FROM rpg_battles WHERE user_id=?", id))
      throw new RuleError("escolha sua origem fora de combate");
    if (store.get("SELECT user_id FROM rpg_traits WHERE user_id=?", id))
      throw new RuleError("a origem já foi escolhida");
    store.run("INSERT INTO rpg_traits(user_id,origin) VALUES(?,?)", id, origin);
  });
}

const ENEMIES = [
  { name: "Demônio da Névoa", hp: 45, attack: 7, reward: 50, xp: 35 },
  { name: "Demônio do Eco", hp: 55, attack: 8, reward: 65, xp: 45 },
  {
    name: "Sentinela do Espelho",
    hp: 50,
    attack: 7,
    reward: 55,
    xp: 40,
    resistance: "atacar",
    hint: "As placas refletem ataques diretos: atacar causa 3 de dano a menos. Habilidade não sofre essa redução.",
  },
  {
    name: "Ouvinte do Subsolo",
    hp: 55,
    attack: 8,
    reward: 60,
    xp: 40,
    resistance: "habilidade",
    hint: "O eco absorve habilidades: habilidade causa 3 de dano a menos. Ataque direto não sofre essa redução.",
  },
];
function join(store, id, role) {
  if (!Object.hasOwn(CLASSES, role)) throw new RuleError("classe inválida");
  if (store.get("SELECT user_id FROM rpg_players WHERE user_id=?", id))
    throw new RuleError("você já tem uma classe");
  store.run("INSERT INTO rpg_players(user_id,class) VALUES(?,?)", id, role);
}
const REGIONS = {
  docas: {
    title: "Docas de Vidro",
    min: 2,
    enemy: { name: "Sentinela de Sal", hp: 70, attack: 10, reward: 95, xp: 65 },
    note: "Quanxi marcou três armazéns. Só um ainda tem luz.",
    resolution:
      "O mapa de sal aponta para uma escadaria escondida sob a cidade.",
  },
  cisterna: {
    title: "Cisterna Rubra",
    min: 3,
    after: "docas",
    enemy: {
      name: "Arquiteto das Cinzas",
      hp: 95,
      attack: 12,
      reward: 150,
      xp: 100,
    },
    note: "A carta encontrada nas docas aponta para degraus sob a cidade.",
    resolution:
      "Entre as cinzas, você encontra a chave da Torre do Último Sino.",
  },
  torre: {
    title: "Torre do Último Sino",
    min: 4,
    after: "cisterna",
    enemy: {
      name: "Guardião do Sino",
      hp: 140,
      attack: 15,
      reward: 230,
      xp: 160,
    },
    note: "Tire a cidade do silêncio. Quanxi espera na última plataforma.",
    resolution:
      "O sino voltou a tocar. Na luz do farol, uma nova mensagem aparece.",
  },
  farol: {
    title: "Farol da Maré Cega",
    min: 5,
    after: "torre",
    enemy: {
      name: "Cartógrafa da Maré",
      hp: 160,
      attack: 14,
      reward: 290,
      xp: 190,
    },
    note: "A luz gira ao contrário. Quanxi encontrou marcas de uma rota apagada nos vidros.",
    resolution:
      "O farol revela o caminho para um arquivo que a maré tentou esconder.",
  },
  subsolo: {
    title: "Arquivo Submerso",
    min: 6,
    after: "farol",
    enemy: {
      name: "Bibliotecário do Abismo",
      hp: 180,
      attack: 16,
      reward: 350,
      xp: 230,
    },
    note: "Estantes vazias guardam páginas que só aparecem à luz de uma lanterna.",
    resolution:
      "Uma página resgatada identifica a origem dos ecos: o Jardim do Horizonte.",
  },
  horizonte: {
    title: "Jardim do Horizonte",
    min: 7,
    after: "subsolo",
    enemy: {
      name: "Tecelão do Horizonte",
      hp: 200,
      attack: 18,
      reward: 430,
      xp: 280,
    },
    note: "No jardim acima da névoa, Quanxi protege a passagem enquanto você enfrenta o último eco.",
    resolution:
      "Os sinos voltam a tocar sem comandar ninguém. Quanxi guarda a última página para uma nova jornada.",
  },
};
function begin(
  store,
  id,
  boss = false,
  random = crypto.randomInt,
  chapter,
  options = {},
) {
  return store.tx(() => {
    const p = store.get("SELECT * FROM rpg_players WHERE user_id=?", id);
    if (!p) throw new RuleError("escolha uma classe primeiro");
    if (store.get("SELECT user_id FROM rpg_battles WHERE user_id=?", id))
      throw new RuleError("já existe um combate em andamento");
    if (boss && p.level < 3) throw new RuleError("chefes exigem nível 3");
    const region =
      chapter && Object.hasOwn(REGIONS, chapter) ? REGIONS[chapter] : null;
    if (chapter && !region)
      throw new RuleError("região desconhecida; consulte campanha");
    if (
      region &&
      (p.level < region.min ||
        (region.after &&
          store.setting(id, "campaign:" + region.after) !== "on"))
    )
      throw new RuleError(
        "esta região ainda está bloqueada; consulte campanha",
      );
    const e =
      region?.enemy ||
      (boss
        ? {
            name: "Demônio do Eclipse",
            hp: 120,
            attack: 13,
            reward: 220,
            xp: 140,
          }
        : ENEMIES[random(ENEMIES.length)]);
    const now = options.now ?? Date.now();
    store.run("DELETE FROM rpg_recent_results WHERE user_id=?", id);
    store.run(
      "DELETE FROM rpg_recent_results WHERE rowid IN (SELECT rowid FROM rpg_recent_results WHERE expires<=? ORDER BY expires LIMIT 100)",
      now,
    );
    store.run(
      "INSERT INTO rpg_battles VALUES(?,?,?,?,?,?,?)",
      id,
      e.name,
      e.hp,
      maxHp(p, store.get("SELECT * FROM rpg_traits WHERE user_id=?", id)),
      e.attack,
      e.reward,
      e.xp,
    );
    const day = new Date(now).getUTCDay();
    const bonus =
      options.group &&
      store.setting(options.group, "event:dxp") === "on" &&
      (day === 0 || day === 6)
        ? 2
        : 1;
    store.run(
      "INSERT INTO rpg_battle_bonus VALUES(?,?) ON CONFLICT(user_id) DO UPDATE SET multiplier=excluded.multiplier",
      id,
      bonus,
    );
    store.run("DELETE FROM rpg_combat_state WHERE user_id=?", id);
    store.run("INSERT INTO rpg_combat_state(user_id) VALUES(?)", id);
    store.run(
      "INSERT INTO rpg_talent_state(user_id,ready_round) VALUES(?,0) ON CONFLICT(user_id) DO UPDATE SET ready_round=0",
      id,
    );
    return { ...e, multiplier: bonus };
  });
}
function saveResult(store, id, result, now) {
  store.run(
    "INSERT INTO rpg_recent_results VALUES(?,?,?) ON CONFLICT(user_id) DO UPDATE SET state=excluded.state,expires=excluded.expires",
    id,
    JSON.stringify(result),
    now + RESULT_TTL,
  );
  return result;
}
function recentResult(store, id, now = Date.now()) {
  const row = store.get(
    "SELECT state FROM rpg_recent_results WHERE user_id=? AND expires>?",
    id,
    now,
  );
  return row ? JSON.parse(row.state) : null;
}
function clearResult(store, id) {
  return store.run("DELETE FROM rpg_recent_results WHERE user_id=?", id)
    .changes;
}
function turn(store, id, action, random = crypto.randomInt, now = Date.now()) {
  return store.tx(() => {
    const p = store.get("SELECT * FROM rpg_players WHERE user_id=?", id),
      b = store.get("SELECT * FROM rpg_battles WHERE user_id=?", id);
    if (!p || !b) throw new RuleError("não há combate em andamento");
    store.run("INSERT OR IGNORE INTO rpg_combat_state(user_id) VALUES(?)", id);
    const state = store.get(
      "SELECT * FROM rpg_combat_state WHERE user_id=?",
      id,
    );
    const trait = store.get("SELECT * FROM rpg_traits WHERE user_id=?", id);
    const armor = store.get(
      "SELECT armor FROM rpg_armor WHERE user_id=?",
      id,
    )?.armor;
    const attributesNow = attributes(p, trait, armor);
    let damage = 0,
      mitigation = 0,
      status = "";
    if (
      ![
        "curar",
        "defender",
        "foco",
        "antidoto",
        "talento",
        "atacar",
        "habilidade",
      ].includes(action)
    )
      throw new RuleError("ação inválida");
    if (action === "foco" && state.focus)
      throw new RuleError("você já está concentrado");
    if (action === "antidoto" && !state.bleed)
      throw new RuleError("você não está sangrando");
    if (action === "curar" && !state.bleed && b.player_hp >= maxHp(p, trait))
      throw new RuleError("sua vida já está cheia");
    if (["curar", "antidoto"].includes(action)) {
      const item = action === "curar" ? "pocao" : "antidoto";
      if (
        !store.get(
          "SELECT 1 FROM inventory WHERE user_id=? AND item=? AND quantity>0",
          id,
          item,
        )
      )
        throw new RuleError(
          action === "curar"
            ? "você precisa de uma poção"
            : "você precisa de um antídoto",
        );
    }
    if (action === "talento") {
      const ready =
        store.get(
          "SELECT ready_round FROM rpg_talent_state WHERE user_id=?",
          id,
        )?.ready_round ?? 0;
      if (state.rounds < ready)
        throw new RuleError(
          `talento disponível após ${ready - state.rounds} turno(s)`,
        );
    }
    if (state.bleed > 0 && action !== "antidoto") {
      b.player_hp -= 3;
      state.bleed--;
      status = "O sangramento causou 3 de dano.";
      if (b.player_hp <= 0) {
        store.run("DELETE FROM rpg_battles WHERE user_id=?", id);
        store.run("DELETE FROM rpg_combat_state WHERE user_id=?", id);
        store.run("DELETE FROM rpg_battle_bonus WHERE user_id=?", id);
        store.run("DELETE FROM rpg_talent_state WHERE user_id=?", id);
        return saveResult(store, id, { result: "derrota", status }, now);
      }
    }

    if (action === "curar") {
      if (b.player_hp >= maxHp(p, trait))
        throw new RuleError("sua vida já está cheia");
      const used = store.run(
        "UPDATE inventory SET quantity=quantity-1 WHERE user_id=? AND item='pocao' AND quantity>0",
        id,
      );
      if (!used.changes) throw new RuleError("você precisa de uma poção");
      b.player_hp = Math.min(maxHp(p, trait), b.player_hp + 30);
    } else if (action === "defender") {
      status += " Você assumiu uma postura defensiva.";
    } else if (action === "foco") {
      if (state.focus) throw new RuleError("você já está concentrado");
      state.focus = 1;
      status += " Sua próxima ofensiva terá +6 de dano.";
    } else if (action === "antidoto") {
      if (!state.bleed) throw new RuleError("você não está sangrando");
      const used = store.run(
        "UPDATE inventory SET quantity=quantity-1 WHERE user_id=? AND item='antidoto' AND quantity>0",
        id,
      );
      if (!used.changes) throw new RuleError("você precisa de um antídoto");
      state.bleed = 0;
      status += " O sangramento foi estancado.";
    } else if (action === "talento") {
      const extra = state.focus ? 6 : 0;
      state.focus = 0;
      const talent = TALENTS[p.class];
      if (!talent) throw new RuleError("classe desconhecida");
      if (p.class === "cacador")
        damage = random(9, 16) + attributesNow.attackBonus + 3;
      else if (p.class === "hibrido") {
        damage = random(5, 11) + attributesNow.skillBonus;
        const healed = Math.min(10, Math.max(0, maxHp(p, trait) - b.player_hp));
        b.player_hp += healed;
        status += ` Recuperação: ${healed} HP.`;
      } else if (p.class === "espadachim")
        damage = random(12, 19) + attributesNow.attackBonus;
      else if (p.class === "assassino") {
        damage = random(7, 14) + attributesNow.skillBonus;
        mitigation = 3;
      } else {
        damage = random(5, 12) + attributesNow.skillBonus;
        mitigation = 2;
        if (state.bleed) {
          state.bleed = 0;
          status += " O sangramento foi interrompido.";
        }
      }
      damage += extra;
      b.enemy_hp -= damage;
      status = ` ${talent.name}.` + status;
      store.run(
        "INSERT INTO rpg_talent_state(user_id,ready_round) VALUES(?,?) ON CONFLICT(user_id) DO UPDATE SET ready_round=excluded.ready_round",
        id,
        state.rounds + 3,
      );
    } else if (action === "atacar" || action === "habilidade") {
      damage =
        (action === "habilidade"
          ? random(5, 18) + attributesNow.skillBonus
          : random(8, 14) + attributesNow.attackBonus) + (state.focus ? 6 : 0);
      state.focus = 0;
      if (
        ENEMIES.find((enemy) => enemy.name === b.enemy)?.resistance === action
      ) {
        damage = Math.max(1, damage - 3);
        status += " A resistência da criatura reduziu o dano em 3.";
      }
      b.enemy_hp -= damage;
    } else throw new RuleError("ação inválida");
    if (b.enemy_hp <= 0) {
      store.run("DELETE FROM rpg_battles WHERE user_id=?", id);
      store.run("DELETE FROM rpg_combat_state WHERE user_id=?", id);
      const multiplier =
        store.get("SELECT multiplier FROM rpg_battle_bonus WHERE user_id=?", id)
          ?.multiplier || 1;
      store.run("DELETE FROM rpg_battle_bonus WHERE user_id=?", id);
      store.run("DELETE FROM rpg_talent_state WHERE user_id=?", id);
      const { xp, level } = addExperience(p, b.xp * multiplier);
      store.run(
        "UPDATE rpg_players SET xp=?,level=?,wins=wins+1 WHERE user_id=?",
        xp,
        level,
        id,
      );
      store.user(id);
      require("./missions").record(store, id, "victory", now);
      store.run("UPDATE users SET wallet=wallet+? WHERE id=?", b.reward, id);
      const chapter = Object.keys(REGIONS).find(
        (key) => REGIONS[key].enemy.name === b.enemy,
      );
      if (chapter) store.setSetting(id, "campaign:" + chapter, "on");
      return saveResult(
        store,
        id,
        {
          result: "vitoria",
          damage,
          reward: b.reward,
          xp: b.xp * multiplier,
          multiplier,
          level,
          currentXp: xp,
          enemy: b.enemy,
          chapter,
          status,
        },
        now,
      );
    }
    let incoming = Math.max(
      1,
      random(Math.max(1, b.enemy_attack - 2), b.enemy_attack + 3) -
        attributesNow.defense -
        mitigation,
    );
    if (action === "defender") incoming = Math.max(1, Math.ceil(incoming / 2));
    b.player_hp -= incoming;
    state.rounds++;
    if (
      [
        "Arquiteto das Cinzas",
        "Guardião do Sino",
        "Demônio do Eclipse",
        "Cartógrafa da Maré",
        "Bibliotecário do Abismo",
        "Tecelão do Horizonte",
      ].includes(b.enemy) &&
      state.rounds % 3 === 0
    ) {
      state.bleed = 2;
      status += " A criatura causou sangramento por dois turnos.";
    }

    if (b.player_hp <= 0) {
      store.run("DELETE FROM rpg_battles WHERE user_id=?", id);
      store.run("DELETE FROM rpg_combat_state WHERE user_id=?", id);
      store.run("DELETE FROM rpg_battle_bonus WHERE user_id=?", id);
      store.run("DELETE FROM rpg_talent_state WHERE user_id=?", id);
      return saveResult(store, id, { result: "derrota", damage, status }, now);
    }
    store.run(
      "UPDATE rpg_combat_state SET rounds=?,focus=?,bleed=? WHERE user_id=?",
      state.rounds,
      state.focus,
      state.bleed,
      id,
    );
    store.run(
      "UPDATE rpg_battles SET enemy_hp=?,player_hp=? WHERE user_id=?",
      b.enemy_hp,
      b.player_hp,
      id,
    );
    return {
      result: "continua",
      damage,
      enemy: b.enemy,
      enemyHp: b.enemy_hp,
      playerHp: b.player_hp,
      incoming,
      status,
    };
  });
}
function battleStatus(store, id) {
  const player = store.get("SELECT * FROM rpg_players WHERE user_id=?", id);
  const battle = store.get("SELECT * FROM rpg_battles WHERE user_id=?", id);
  if (!player || !battle) throw new RuleError("não há combate em andamento");
  const state = store.get("SELECT * FROM rpg_combat_state WHERE user_id=?", id);
  const ready =
    store.get("SELECT ready_round FROM rpg_talent_state WHERE user_id=?", id)
      ?.ready_round ?? 0;
  const trait = store.get("SELECT * FROM rpg_traits WHERE user_id=?", id);
  const hint = ENEMIES.find((enemy) => enemy.name === battle.enemy)?.hint;
  return {
    enemy: battle.enemy,
    enemyHp: battle.enemy_hp,
    playerHp: battle.player_hp,
    maxHp: maxHp(player, trait),
    rounds: state?.rounds || 0,
    bleed: state?.bleed || 0,
    focused: !!state?.focus,
    talentWait: Math.max(0, ready - (state?.rounds || 0)),
    ...(hint ? { hint } : {}),
  };
}
function flee(store, id) {
  return store.tx(() => {
    if (!store.get("SELECT user_id FROM rpg_battles WHERE user_id=?", id))
      throw new RuleError("não há combate em andamento");
    for (const table of [
      "rpg_battles",
      "rpg_combat_state",
      "rpg_battle_bonus",
      "rpg_talent_state",
    ])
      store.run(`DELETE FROM ${table} WHERE user_id=?`, id);
  });
}
function equip(store, id, item) {
  if (!Object.hasOwn(WEAPONS, item) && !Object.hasOwn(ARMORS, item))
    throw new RuleError("equipamento inválido");
  return store.tx(() => {
    if (!store.get("SELECT user_id FROM rpg_players WHERE user_id=?", id))
      throw new RuleError("escolha uma classe primeiro");
    if (
      !store.get(
        "SELECT quantity FROM inventory WHERE user_id=? AND item=? AND quantity>0",
        id,
        item,
      )
    )
      throw new RuleError("você não possui esse equipamento");
    if (Object.hasOwn(WEAPONS, item))
      store.run(
        "UPDATE rpg_players SET weapon=? WHERE user_id=?",
        WEAPONS[item].stored,
        id,
      );
    else {
      store.run(
        "INSERT INTO rpg_armor VALUES(?,?) ON CONFLICT(user_id) DO UPDATE SET armor=excluded.armor",
        id,
        item,
      );
    }
  });
}
module.exports = {
  RESULT_TTL,
  WEAPONS,
  ARMORS,
  CLASSES,
  STATS,
  TALENTS,
  REGIONS,
  ORIGINS,
  attributes,
  addExperience,
  chooseOrigin,
  join,
  begin,
  turn,
  recentResult,
  clearResult,
  battleStatus,
  flee,
  equip,
};
