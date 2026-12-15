"use strict";
const crypto = require("node:crypto");
const { RuleError } = require("../core/rule-error");
const rpg = require("./rpg");
const missions = require("./missions");
const DURATION = 30 * 60000,
  REWARD = 180,
  BASE_XP = 90,
  CLAIM = "masmorra_lanternas";
const ROOMS = Object.freeze([
  {
    title: "Portão das Lanternas",
    enemy: "Vigia de Vidro",
    hp: 48,
    attack: 7,
    weakness: "habilidade",
    scene: "O vigia reflete golpes; a ressonância atravessa o vidro.",
  },
  {
    title: "Galeria dos Ecos",
    enemy: "Tecelã de Fios",
    hp: 60,
    attack: 9,
    weakness: "atacar",
    scene: "Fios cercam a passagem; um corte direto abre caminho.",
  },
  {
    title: "Câmara do Sino",
    enemy: "Guardião da Chave",
    hp: 75,
    attack: 11,
    weakness: "habilidade",
    scene: "O sino responde à energia que atravessa sua armadura.",
  },
]);
function read(store, user, now) {
  const row = store.get(
    "SELECT state FROM rpg_dungeons WHERE user_id=? AND expires>?",
    user,
    now,
  );
  return row ? JSON.parse(row.state) : null;
}
function save(store, user, game, now) {
  store.run(
    "INSERT INTO rpg_dungeons VALUES(?,?,?) ON CONFLICT(user_id) DO UPDATE SET state=excluded.state,expires=excluded.expires",
    user,
    JSON.stringify(game),
    now + DURATION,
  );
}
function stats(store, user) {
  const player = store.get("SELECT * FROM rpg_players WHERE user_id=?", user);
  if (!player) throw new RuleError("escolha uma classe primeiro");
  const trait = store.get(
    "SELECT origin FROM rpg_traits WHERE user_id=?",
    user,
  );
  const armor = store.get(
    "SELECT armor FROM rpg_armor WHERE user_id=?",
    user,
  )?.armor;
  return { player, attributes: rpg.attributes(player, trait, armor) };
}
function claimed(store, user, now) {
  return !!store.get(
    "SELECT 1 FROM mission_claims WHERE user_id=? AND period=? AND mission=?",
    user,
    missions.dayOf(now),
    CLAIM,
  );
}
function view(game, maxHp) {
  if (game.phase === "finished") return { ...game };
  const room = ROOMS[game.stage - 1];
  return {
    phase: "playing",
    stage: game.stage,
    room: room.title,
    scene: room.scene,
    weakness: room.weakness,
    enemy: room.enemy,
    enemyHp: game.enemyHp,
    playerHp: game.playerHp,
    maxHp,
    focused: game.focused,
    multiplier: game.multiplier,
    last: game.last,
  };
}
function start(store, user, now = Date.now(), group) {
  return store.tx(() => {
    const { player, attributes } = stats(store, user);
    if (player.level < 2) throw new RuleError("a masmorra exige nível 2");
    const current = read(store, user, now);
    if (current?.phase === "playing")
      throw new RuleError("já há uma masmorra em andamento");
    if (claimed(store, user, now))
      throw new RuleError("você já concluiu a masmorra hoje em UTC");
    store.run(
      "DELETE FROM rpg_dungeons WHERE user_id=? AND expires<=?",
      user,
      now,
    );
    store.run(
      "DELETE FROM rpg_dungeons WHERE rowid IN (SELECT rowid FROM rpg_dungeons WHERE expires<=? ORDER BY expires LIMIT 100)",
      now,
    );
    const weekend = [0, 6].includes(new Date(now).getUTCDay());
    const multiplier =
      group?.endsWith("@g.us") &&
      weekend &&
      store.setting(group, "event:dxp") === "on"
        ? 2
        : 1;
    const game = {
      phase: "playing",
      stage: 1,
      enemyHp: ROOMS[0].hp,
      playerHp: attributes.maxHp,
      focused: false,
      multiplier,
      last: null,
    };
    save(store, user, game, now);
    return view(game, attributes.maxHp);
  });
}
function status(store, user, now = Date.now()) {
  const game = read(store, user, now);
  if (!game) return null;
  return view(game, stats(store, user).attributes.maxHp);
}
function act(store, user, action, now = Date.now(), random = crypto.randomInt) {
  if (!["atacar", "habilidade", "foco", "curar"].includes(action))
    throw new RuleError("escolha atacar, habilidade, foco ou curar");
  return store.tx(() => {
    const game = read(store, user, now);
    if (!game || game.phase !== "playing")
      throw new RuleError("não há masmorra em andamento");
    const { player, attributes } = stats(store, user),
      room = ROOMS[game.stage - 1];
    if (action === "foco" && game.focused)
      throw new RuleError("você já está concentrado");
    if (action === "curar") {
      if (game.playerHp >= attributes.maxHp)
        throw new RuleError("sua vida já está cheia");
      const used = store.run(
        "UPDATE inventory SET quantity=quantity-1 WHERE user_id=? AND item='pocao' AND quantity>0",
        user,
      );
      if (!used.changes) throw new RuleError("você precisa de uma poção");
      game.playerHp = Math.min(attributes.maxHp, game.playerHp + 30);
    }
    let damage = 0;
    const weakness = action === room.weakness;
    if (action === "foco") game.focused = true;
    if (action === "atacar" || action === "habilidade") {
      damage =
        (action === "atacar"
          ? random(8, 14) + attributes.attackBonus
          : random(5, 18) + attributes.skillBonus) +
        (game.focused ? 6 : 0) +
        (weakness ? 3 : 0);
      game.focused = false;
      game.enemyHp -= damage;
    }
    let incoming = 0,
      roomCleared = false;
    if (game.enemyHp <= 0) {
      roomCleared = true;
      if (game.stage < ROOMS.length) {
        game.stage++;
        game.enemyHp = ROOMS[game.stage - 1].hp;
      } else {
        if (claimed(store, user, now))
          throw new RuleError("você já concluiu a masmorra hoje em UTC");
        const xp = BASE_XP * game.multiplier,
          next = rpg.addExperience(player, xp);
        store.run(
          "INSERT INTO mission_claims VALUES(?,?,?,?)",
          user,
          missions.dayOf(now),
          CLAIM,
          now,
        );
        store.run(
          "UPDATE rpg_players SET xp=?,level=?,wins=wins+1 WHERE user_id=?",
          next.xp,
          next.level,
          user,
        );
        missions.record(store, user, "victory", now);
        store.user(user);
        store.run("UPDATE users SET wallet=wallet+? WHERE id=?", REWARD, user);
        const result = {
          phase: "finished",
          outcome: "vitoria",
          reward: REWARD,
          xp,
          multiplier: game.multiplier,
          level: next.level,
          currentXp: next.xp,
        };
        save(store, user, result, now);
        return view(result);
      }
    } else {
      incoming = Math.max(
        1,
        random(Math.max(1, room.attack - 2), room.attack + 3) -
          attributes.defense,
      );
      if (action === "foco") incoming = Math.max(1, Math.ceil(incoming / 2));
      game.playerHp -= incoming;
      if (game.playerHp <= 0) {
        const result = {
          phase: "finished",
          outcome: "derrota",
          stage: game.stage,
        };
        save(store, user, result, now);
        return view(result);
      }
    }
    game.last = { action, damage, incoming, roomCleared, weakness };
    save(store, user, game, now);
    return view(game, attributes.maxHp);
  });
}
function close(store, user, now = Date.now()) {
  return store.tx(() => {
    const game = read(store, user, now);
    if (!game)
      throw new RuleError("não há masmorra ativa ou resultado recente");
    store.run("DELETE FROM rpg_dungeons WHERE user_id=?", user);
    return game.phase === "finished";
  });
}
module.exports = { DURATION, ROOMS, start, status, act, close };
