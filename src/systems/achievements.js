"use strict";
const { RuleError } = require("../core/rule-error");
const catalog = Object.freeze({
  primeiro_passo: {
    title: "Primeiro Passo",
    reward: 25,
    description: "Use cinco comandos",
    test: (s, id) =>
      (s.get("SELECT total FROM command_milestones WHERE user_id=?", id)
        ?.total || 0) >= 5,
  },
  vigia: {
    title: "Vigia da Névoa",
    reward: 35,
    description: "Vença uma batalha individual de RPG",
    test: (s, id) =>
      (s.get("SELECT wins FROM rpg_players WHERE user_id=?", id)?.wins || 0) >=
      1,
  },
  veterano: {
    title: "Veterano das Docas",
    reward: 75,
    description: "Vença dez batalhas individuais de RPG",
    test: (s, id) =>
      (s.get("SELECT wins FROM rpg_players WHERE user_id=?", id)?.wins || 0) >=
      10,
  },
  estrategista: {
    title: "Estrategista",
    reward: 45,
    description: "Conquiste cinco pontos em jogos",
    test: (s, id) =>
      (s.get(
        "SELECT COALESCE(SUM(points),0) AS n FROM game_scores WHERE user_id=?",
        id,
      )?.n || 0) >= 5,
  },
  comerciante: {
    title: "Comerciante",
    reward: 50,
    description: "Conclua uma venda no mercado",
    test: (s, id) =>
      !!s.get(
        "SELECT id FROM market_listings WHERE seller=? AND state='sold' LIMIT 1",
        id,
      ),
  },
  colecionador: {
    title: "Colecionador",
    reward: 40,
    description: "Tenha três tipos de item no inventário",
    test: (s, id) =>
      s.get(
        "SELECT COUNT(*) AS n FROM inventory WHERE user_id=? AND quantity>0",
        id,
      ).n >= 3,
  },
  guardiao: {
    title: "Guardião do Cofre",
    reward: 30,
    description: "Mantenha pelo menos 500 lâminas no banco",
    test: (s, id) =>
      (s.get("SELECT bank FROM users WHERE id=?", id)?.bank || 0) >= 500,
  },
  unido: {
    title: "Companheiro de Guilda",
    reward: 25,
    description: "Participe de uma guilda",
    test: (s, id) =>
      !!s.get("SELECT guild_id FROM guild_members WHERE user_id=? LIMIT 1", id),
  },
  campainha: {
    title: "Ouvinte do Sino",
    reward: 60,
    description: "Conclua a região Torre do Último Sino",
    test: (s, id) => s.setting(id, "campaign:torre") === "on",
  },
  horizonte: {
    title: "Guardião do Horizonte",
    reward: 100,
    description: "Conclua o Jardim do Horizonte na campanha",
    test: (s, id) => s.setting(id, "campaign:horizonte") === "on",
  },
  faroleiro: {
    title: "Guardião das Lanternas",
    reward: 55,
    description: "Conclua a masmorra Galeria das Lanternas",
    test: (s, id) =>
      !!s.get(
        "SELECT 1 FROM mission_claims WHERE user_id=? AND mission=? LIMIT 1",
        id,
        "masmorra_lanternas",
      ),
  },
  navegante: {
    title: "Navegante da Névoa",
    reward: 60,
    description: "Vença uma batalha naval após a ativação desta conquista",
    test: (s, id) =>
      !!s.get(
        "SELECT 1 FROM game_milestones WHERE user_id=? AND kind=?",
        id,
        "batalhanaval",
      ),
  },
  celebrante: {
    title: "Amigo do Festival",
    reward: 40,
    description: "Resgate o Festival da Névoa",
    test: (s, id) =>
      !!s.get(
        "SELECT 1 FROM mission_claims WHERE user_id=? AND mission=? LIMIT 1",
        id,
        "festival_nevoa",
      ),
  },
});
function status(store, id) {
  const claimed = new Set(
    store
      .all("SELECT achievement FROM achievements WHERE user_id=?", id)
      .map((row) => row.achievement),
  );
  return Object.entries(catalog).map(([key, item]) => ({
    key,
    ...item,
    eligible: item.test(store, id),
    claimed: claimed.has(key),
  }));
}
function claim(store, id, key, now = Date.now()) {
  if (!Object.hasOwn(catalog, key))
    throw new RuleError("conquista desconhecida");
  return store.tx(() => {
    const item = catalog[key];
    store.user(id);
    if (
      store.get(
        "SELECT 1 FROM achievements WHERE user_id=? AND achievement=?",
        id,
        key,
      )
    )
      throw new RuleError("a recompensa já foi resgatada");
    if (!item.test(store, id))
      throw new RuleError("esta conquista ainda não foi alcançada");
    store.run("INSERT INTO achievements VALUES(?,?,?)", id, key, now);
    store.run("UPDATE users SET wallet=wallet+? WHERE id=?", item.reward, id);
    return { title: item.title, reward: item.reward };
  });
}
function title(store, id, key) {
  if (key === "nenhum") {
    store.run("DELETE FROM settings WHERE scope=? AND key='title'", id);
    return "";
  }
  if (
    !Object.hasOwn(catalog, key) ||
    !store.get(
      "SELECT 1 FROM achievements WHERE user_id=? AND achievement=?",
      id,
      key,
    )
  )
    throw new RuleError("resgate a conquista antes de usar o título");
  store.setSetting(id, "title", key);
  return catalog[key].title;
}
module.exports = { catalog, status, claim, title };
