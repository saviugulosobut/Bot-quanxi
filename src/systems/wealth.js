"use strict";
const holdings = `SELECT u.id,u.wallet,u.bank,COALESCE(i.principal,0) AS invested,i.maturity,
  COALESCE((SELECT SUM(m.price) FROM market_listings m
    WHERE m.highest_bidder=u.id AND m.state='open' AND m.kind='auction'),0) AS escrow
  FROM users u LEFT JOIN investments i ON i.user_id=u.id`;
function getWealth(store, user) {
  store.user(user);
  const row = store.get(`${holdings} WHERE u.id=?`, user);
  return { ...row, total: row.wallet + row.bank + row.invested + row.escrow };
}
function rankWealth(store) {
  return store.all(`WITH holdings AS (${holdings})
    SELECT *,wallet+bank+invested+escrow AS total FROM holdings ORDER BY total DESC,id LIMIT 10`);
}
module.exports = { getWealth, rankWealth };
