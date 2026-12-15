"use strict";
const { RuleError } = require("../core/rule-error");
const crypto = require("node:crypto");
const { unequipIfMissing } = require("./equipment");
const ITEMS = Object.freeze({
  pocao: {
    name: "Poção",
    price: 60,
    rarity: "comum",
    description: "Recupera vida durante combate.",
  },
  lamina: {
    name: "Lâmina",
    price: 200,
    rarity: "incomum",
    description: "Lâmina de aço usada pelos caçadores.",
  },
  lanca: {
    name: "Lança da Vigília",
    price: 450,
    rarity: "raro",
    description: "Arma de alcance: +7 ataque e +1 habilidade no RPG.",
  },
  catalisador: {
    name: "Catalisador do Eco",
    price: 450,
    rarity: "raro",
    description: "Foco de ressonância: +1 ataque e +7 habilidade no RPG.",
  },
  amuleto: {
    name: "Amuleto",
    price: 350,
    rarity: "raro",
    description: "Relíquia para sua coleção.",
  },
  armadura: {
    name: "Colete da Vigília",
    price: 280,
    rarity: "incomum",
    description: "Reduz dano recebido durante o combate.",
  },
  couraca: {
    name: "Couraça do Sino",
    price: 650,
    rarity: "raro",
    description: "Placas gravadas com sinos: +5 defesa no RPG.",
  },
  aurora: {
    name: "Lâmina da Aurora",
    price: 1000,
    rarity: "épico",
    description: "Forjada na oficina: +8 ataque e +3 habilidade no RPG.",
    craftOnly: true,
  },
  manto: {
    name: "Manto da Névoa",
    price: 1200,
    rarity: "épico",
    description: "Forjado na oficina: +7 defesa no RPG.",
    craftOnly: true,
  },
  antidoto: {
    name: "Antídoto",
    price: 45,
    rarity: "comum",
    description: "Estanca o sangramento no próximo turno.",
  },
  caixa: {
    name: "Caixa da Névoa",
    price: 100,
    rarity: "incomum",
    description: "Contém um item fictício; use abrir caixa.",
  },
  emblema: {
    name: "Emblema do Sino",
    price: 1200,
    rarity: "lendário",
    description: "Colecionável marcado pelo último sino.",
  },
});
function amount(value, max = 1000000000) {
  const n = Number(value);
  if (!Number.isSafeInteger(n) || n < 1 || n > max)
    throw new RuleError("valor inválido");
  return n;
}
function trade(store, id, item, quantity, sell = false, options = {}) {
  const product = Object.hasOwn(ITEMS, item) ? ITEMS[item] : null;
  if (!product) throw new RuleError("item inexistente");
  if (!sell && product.craftOnly)
    throw new RuleError("esse item é obtido na forja ou no mercado");
  const n = amount(quantity, 1000),
    sale =
      !sell &&
      require("./events").economySaleActive(store, options.group, options.now),
    unitPrice = sell
      ? Math.floor(product.price / 2)
      : sale
        ? Math.ceil(product.price * 0.8)
        : product.price,
    price = unitPrice * n;
  return store.tx(() => {
    store.user(id);
    if (sell) {
      const r = store.run(
        "UPDATE inventory SET quantity=quantity-? WHERE user_id=? AND item=? AND quantity>=?",
        n,
        id,
        item,
        n,
      );
      if (!r.changes) throw new RuleError("itens insuficientes");
      unequipIfMissing(store, id, item);
      store.run("UPDATE users SET wallet=wallet+? WHERE id=?", price, id);
    } else {
      const r = store.run(
        "UPDATE users SET wallet=wallet-? WHERE id=? AND wallet>=?",
        price,
        id,
        price,
      );
      if (!r.changes) throw new RuleError("saldo insuficiente");
      store.run(
        "INSERT INTO inventory VALUES(?,?,?) ON CONFLICT(user_id,item) DO UPDATE SET quantity=quantity+excluded.quantity",
        id,
        item,
        n,
      );
    }
    return price;
  });
}
function gamble(store, id, value, random = crypto.randomInt) {
  const bet = amount(value);
  return store.tx(() => {
    store.user(id);
    const taken = store.run(
      "UPDATE users SET wallet=wallet-? WHERE id=? AND wallet>=?",
      bet,
      id,
      bet,
    );
    if (!taken.changes) throw new RuleError("saldo insuficiente");
    const win = random(2) === 1;
    if (win)
      store.run("UPDATE users SET wallet=wallet+? WHERE id=?", bet * 2, id);
    return win;
  });
}
function giveItem(store, from, to, item, quantity) {
  if (!Object.hasOwn(ITEMS, item)) throw new RuleError("item desconhecido");
  if (!from || !to || from === to || store.protected(to))
    throw new RuleError("destinatário indisponível");
  const count = amount(quantity, 100);
  return store.tx(() => {
    const changed = store.run(
      "UPDATE inventory SET quantity=quantity-? WHERE user_id=? AND item=? AND quantity>=?",
      count,
      from,
      item,
      count,
    );
    if (!changed.changes) throw new RuleError("itens insuficientes");
    unequipIfMissing(store, from, item);
    store.user(to);
    store.run(
      "INSERT INTO inventory VALUES(?,?,?) ON CONFLICT(user_id,item) DO UPDATE SET quantity=quantity+excluded.quantity",
      to,
      item,
      count,
    );
    return count;
  });
}
function openBox(store, id, random = crypto.randomInt) {
  return store.tx(() => {
    const used = store.run(
      "UPDATE inventory SET quantity=quantity-1 WHERE user_id=? AND item='caixa' AND quantity>0",
      id,
    );
    if (!used.changes)
      throw new RuleError("você precisa de uma caixa da névoa");
    const roll = random(100);
    const item =
      roll < 60
        ? "pocao"
        : roll < 85
          ? "antidoto"
          : roll < 95
            ? "amuleto"
            : "emblema";
    store.run(
      "INSERT INTO inventory VALUES(?,?,1) ON CONFLICT(user_id,item) DO UPDATE SET quantity=quantity+1",
      id,
      item,
    );
    return item;
  });
}
function risk(
  store,
  id,
  action,
  target,
  random = crypto.randomInt,
  { ownerId } = {},
) {
  return store.tx(() => {
    if (!["crime", "roubar"].includes(action))
      throw new RuleError("ação inválida");
    if (action === "roubar" && (!target || target === id))
      throw new RuleError("alvo inválido");
    if (
      action === "roubar" &&
      (store.protected(target) ||
        require("../core/privacy").isOwner(store, ownerId, target))
    )
      throw new RuleError("proprietário e bot estão protegidos");
    store.user(id);
    if (target) store.user(target);
    const now = Date.now(),
      until =
        store.get(
          "SELECT until FROM cooldowns WHERE user_id=? AND action=?",
          id,
          action,
        )?.until || 0;
    if (until > now)
      throw new RuleError(
        `aguarde ${Math.ceil((until - now) / 60000)} minutos`,
      );
    let delta = 0;
    const win = random(100) < 50;
    if (action === "crime") {
      delta = win ? 80 : -Math.min(store.user(id).wallet, 40);
      store.run("UPDATE users SET wallet=wallet+? WHERE id=?", delta, id);
    } else if (win) {
      delta = Math.min(store.user(target).wallet, 100);
      store.run("UPDATE users SET wallet=wallet-? WHERE id=?", delta, target);
      store.run("UPDATE users SET wallet=wallet+? WHERE id=?", delta, id);
    } else {
      delta = -Math.min(store.user(id).wallet, 30);
      store.run("UPDATE users SET wallet=wallet+? WHERE id=?", delta, id);
    }
    store.run(
      "INSERT INTO cooldowns VALUES(?,?,?) ON CONFLICT(user_id,action) DO UPDATE SET until=excluded.until",
      id,
      action,
      now + 3600000,
    );
    return { win, delta };
  });
}
module.exports = { ITEMS, trade, gamble, risk, openBox, giveItem };
