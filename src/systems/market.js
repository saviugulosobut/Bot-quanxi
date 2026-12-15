"use strict";
const { RuleError } = require("../core/rule-error");
const { ITEMS } = require("./economy");
const { unequipIfMissing } = require("./equipment");
const HOUR = 3600000;
function bounded(raw, max) {
  const value = Number(raw);
  if (
    !/^\d+$/.test(String(raw || "")) ||
    !Number.isSafeInteger(value) ||
    value < 1 ||
    value > max
  )
    throw new RuleError("valor inválido");
  return value;
}
function restoreItem(store, id, item, qty) {
  store.run(
    "INSERT INTO inventory VALUES(?,?,?) ON CONFLICT(user_id,item) DO UPDATE SET quantity=quantity+excluded.quantity",
    id,
    item,
    qty,
  );
}
function list(
  store,
  group,
  seller,
  item,
  quantity,
  kind,
  price,
  hours,
  now = Date.now(),
) {
  if (!Object.hasOwn(ITEMS, item)) throw new RuleError("item desconhecido");
  if (!["sale", "auction"].includes(kind)) throw new RuleError("tipo inválido");
  const qty = bounded(quantity, 100),
    value = bounded(price, 1000000),
    duration = bounded(hours, 24);
  return store.tx(() => {
    if (
      store.get(
        "SELECT COUNT(*) AS n FROM market_listings WHERE group_id=? AND seller=? AND state=? AND expires>?",
        group,
        seller,
        "open",
        now,
      ).n >= 10
    )
      throw new RuleError("limite de dez anúncios ativos");
    const removed = store.run(
      "UPDATE inventory SET quantity=quantity-? WHERE user_id=? AND item=? AND quantity>=?",
      qty,
      seller,
      item,
      qty,
    );
    if (!removed.changes) throw new RuleError("itens insuficientes");
    unequipIfMissing(store, seller, item);
    return Number(
      store.run(
        "INSERT INTO market_listings(group_id,seller,item,quantity,kind,price,expires,state) VALUES(?,?,?,?,?,?,?,?)",
        group,
        seller,
        item,
        qty,
        kind,
        value,
        now + duration * HOUR,
        "open",
      ).lastInsertRowid,
    );
  });
}
function getOpen(store, group, id) {
  return store.get(
    "SELECT * FROM market_listings WHERE id=? AND group_id=? AND state='open'",
    bounded(id, Number.MAX_SAFE_INTEGER),
    group,
  );
}
function settleOne(store, row) {
  if (row.kind === "auction" && row.highest_bidder) {
    const tax = Math.floor((row.price * 5) / 100);
    store.run(
      "UPDATE users SET wallet=wallet+? WHERE id=?",
      row.price - tax,
      row.seller,
    );
    restoreItem(store, row.highest_bidder, row.item, row.quantity);
    store.run(
      "INSERT INTO market_transactions VALUES(?,?,?,?,?,?,?)",
      row.id,
      row.group_id,
      row.seller,
      row.highest_bidder,
      row.price,
      tax,
      Date.now(),
    );
    store.run(
      "UPDATE market_listings SET state='sold' WHERE id=? AND state='open'",
      row.id,
    );
    return { id: row.id, state: "sold", tax };
  }
  restoreItem(store, row.seller, row.item, row.quantity);
  store.run(
    "UPDATE market_listings SET state='expired' WHERE id=? AND state='open'",
    row.id,
  );
  return { id: row.id, state: "expired" };
}
function expire(store, group, now = Date.now()) {
  return store.tx(() =>
    store
      .all(
        "SELECT * FROM market_listings WHERE group_id=? AND state='open' AND expires<=? ORDER BY id LIMIT 50",
        group,
        now,
      )
      .map((row) => settleOne(store, row)),
  );
}
function settleDue(store, now = Date.now(), limit = 50) {
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 500)
    throw new RuleError("limite inválido");
  return store.tx(() =>
    store
      .all(
        "SELECT * FROM market_listings WHERE state='open' AND expires<=? ORDER BY expires,id LIMIT ?",
        now,
        limit,
      )
      .map((row) => settleOne(store, row)),
  );
}
function startSettlement(store, logger = console, timers = globalThis) {
  let stopped = false,
    continuation;
  const run = () => {
    if (stopped) return;
    if (continuation) {
      clearImmediate(continuation);
      continuation = undefined;
    }
    try {
      const settled = settleDue(store);
      if (settled.length === 50)
        continuation = setImmediate(() => {
          continuation = undefined;
          run();
        });
    } catch (error) {
      logger.error("Falha ao liquidar mercado: " + error.name);
    }
  };
  const timer = timers.setInterval(run, 60000);
  timer.unref?.();
  run();
  return () => {
    stopped = true;
    timers.clearInterval(timer);
    if (continuation) clearImmediate(continuation);
  };
}
function buy(store, group, buyer, id, now = Date.now()) {
  return store.tx(() => {
    const row = getOpen(store, group, id);
    if (!row || row.kind !== "sale" || row.expires <= now)
      throw new RuleError("anúncio indisponível");
    if (row.seller === buyer)
      throw new RuleError("você não pode comprar seu anúncio");
    store.user(buyer);
    if (
      !store.run(
        "UPDATE users SET wallet=wallet-? WHERE id=? AND wallet>=?",
        row.price,
        buyer,
        row.price,
      ).changes
    )
      throw new RuleError("saldo insuficiente");
    const tax = Math.floor((row.price * 5) / 100);
    store.run(
      "UPDATE users SET wallet=wallet+? WHERE id=?",
      row.price - tax,
      row.seller,
    );
    restoreItem(store, buyer, row.item, row.quantity);
    store.run(
      "INSERT INTO market_transactions VALUES(?,?,?,?,?,?,?)",
      row.id,
      group,
      row.seller,
      buyer,
      row.price,
      tax,
      now,
    );
    store.run(
      "UPDATE market_listings SET state='sold' WHERE id=? AND state='open'",
      row.id,
    );
    return { ...row, tax };
  });
}
function bid(store, group, bidder, id, offer, now = Date.now()) {
  const value = bounded(offer, 1000000);
  return store.tx(() => {
    const row = getOpen(store, group, id);
    if (!row || row.kind !== "auction" || row.expires <= now)
      throw new RuleError("leilão indisponível");
    if (row.seller === bidder)
      throw new RuleError("você não pode dar lance no próprio leilão");
    if (row.highest_bidder === bidder)
      throw new RuleError("você já detém o maior lance");
    if (value < (row.highest_bidder ? row.price + 1 : row.price))
      throw new RuleError("lance abaixo do mínimo");
    store.user(bidder);
    if (
      !store.run(
        "UPDATE users SET wallet=wallet-? WHERE id=? AND wallet>=?",
        value,
        bidder,
        value,
      ).changes
    )
      throw new RuleError("saldo insuficiente");
    if (row.highest_bidder)
      store.run(
        "UPDATE users SET wallet=wallet+? WHERE id=?",
        row.price,
        row.highest_bidder,
      );
    store.run(
      "UPDATE market_listings SET highest_bidder=?,price=? WHERE id=?",
      bidder,
      value,
      row.id,
    );
    return { ...row, price: value };
  });
}
function cancel(store, group, seller, id) {
  return store.tx(() => {
    const row = getOpen(store, group, id);
    if (!row || row.seller !== seller)
      throw new RuleError("anúncio não encontrado");
    if (row.highest_bidder)
      throw new RuleError("leilão com lance não pode ser cancelado");
    restoreItem(store, row.seller, row.item, row.quantity);
    store.run(
      "UPDATE market_listings SET state='cancelled' WHERE id=?",
      row.id,
    );
  });
}
module.exports = { list, buy, bid, cancel, expire, settleDue, startSettlement };
