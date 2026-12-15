"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Store } = require("../src/database/store");
const market = require("../src/systems/market");

function fixture() {
  const store = new Store(":memory:");
  for (const id of ["seller", "first", "second"]) {
    store.user(id);
    store.run("UPDATE users SET wallet=1000 WHERE id=?", id);
  }
  store.run("INSERT INTO inventory VALUES('seller','pocao',3)");
  return store;
}
const quantity = (store, user) => store.get("SELECT quantity FROM inventory WHERE user_id=? AND item='pocao'", user)?.quantity || 0;

test("falha após transferência em venda reverte carteiras, inventário e anúncio", () => {
  const s = fixture();
  try {
    const id = market.list(s, "g", "seller", "pocao", 2, "sale", 100, 1, 0);
    s.db.exec("CREATE TRIGGER fail_sale BEFORE INSERT ON market_transactions BEGIN SELECT RAISE(ABORT, 'simulated failure'); END");
    assert.throws(() => market.buy(s, "g", "first", id, 10), /simulated failure/);
    assert.equal(s.user("seller").wallet, 1000);
    assert.equal(s.user("first").wallet, 1000);
    assert.equal(quantity(s, "seller"), 1);
    assert.equal(quantity(s, "first"), 0);
    assert.equal(s.get("SELECT state FROM market_listings WHERE id=?", id).state, "open");
    assert.equal(s.get("SELECT COUNT(*) AS n FROM market_transactions").n, 0);
    s.db.exec("DROP TRIGGER fail_sale");
    market.buy(s, "g", "first", id, 10);
    assert.equal(s.user("seller").wallet, 1095);
    assert.equal(s.user("first").wallet, 900);
    assert.equal(quantity(s, "first"), 2);
  } finally { s.close(); }
});

test("falha após substituir lance reverte débito e devolução do lance anterior", () => {
  const s = fixture();
  try {
    const id = market.list(s, "g", "seller", "pocao", 1, "auction", 100, 1, 0);
    market.bid(s, "g", "first", id, 100, 10);
    s.db.exec("CREATE TRIGGER fail_bid BEFORE UPDATE OF highest_bidder ON market_listings BEGIN SELECT RAISE(ABORT, 'simulated failure'); END");
    assert.throws(() => market.bid(s, "g", "second", id, 150, 11), /simulated failure/);
    assert.equal(s.user("first").wallet, 900);
    assert.equal(s.user("second").wallet, 1000);
    const row = s.get("SELECT highest_bidder,price,state FROM market_listings WHERE id=?", id);
    assert.equal(row.highest_bidder, "first");
    assert.equal(row.price, 100);
    assert.equal(row.state, "open");
    s.db.exec("DROP TRIGGER fail_bid");
    market.bid(s, "g", "second", id, 150, 11);
    assert.equal(s.user("first").wallet, 1000);
    assert.equal(s.user("second").wallet, 850);
  } finally { s.close(); }
});

test("falha na liquidação do leilão mantém custódia e permite recuperação única", () => {
  const s = fixture();
  try {
    const id = market.list(s, "g", "seller", "pocao", 1, "auction", 100, 1, 0);
    market.bid(s, "g", "first", id, 100, 10);
    s.db.exec("CREATE TRIGGER fail_settlement BEFORE INSERT ON market_transactions BEGIN SELECT RAISE(ABORT, 'simulated failure'); END");
    assert.throws(() => market.settleDue(s, 3_600_000), /simulated failure/);
    assert.equal(s.user("seller").wallet, 1000);
    assert.equal(s.user("first").wallet, 900);
    assert.equal(quantity(s, "first"), 0);
    assert.equal(s.get("SELECT state FROM market_listings WHERE id=?", id).state, "open");
    s.db.exec("DROP TRIGGER fail_settlement");
    assert.equal(market.settleDue(s, 3_600_000).length, 1);
    assert.deepEqual(market.settleDue(s, 3_600_000), []);
    assert.equal(s.user("seller").wallet, 1095);
    assert.equal(quantity(s, "first"), 1);
  } finally { s.close(); }
});
