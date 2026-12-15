"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Store } = require("../src/database/store");
const { getWealth, rankWealth } = require("../src/systems/wealth");
const { invest, redeem } = require("../src/systems/investment");
const market = require("../src/systems/market");
const { buildRegistry } = require("../src/core/build-registry");

test("investimento e lances em custódia entram no patrimônio uma vez", () => {
  const s = new Store(":memory:"),
    now = 1_000_000;
  try {
    for (const id of ["a", "b", "c"]) s.user(id);
    s.run("UPDATE users SET wallet=1000,bank=1000 WHERE id='a'");
    s.run("UPDATE users SET wallet=1000 WHERE id='c'");
    s.run("INSERT INTO inventory VALUES('b','pocao',1)");
    assert.equal(getWealth(s, "a").total, 2000);
    invest(s, "a", "500", now);
    assert.equal(getWealth(s, "a").total, 2000);
    const auction = market.list(
      s,
      "g",
      "b",
      "pocao",
      1,
      "auction",
      100,
      1,
      now,
    );
    market.bid(s, "g", "a", auction, 200, now + 1);
    let a = getWealth(s, "a");
    assert.deepEqual(
      [a.wallet, a.bank, a.invested, a.escrow, a.total],
      [800, 500, 500, 200, 2000],
    );
    assert.equal(rankWealth(s).find((row) => row.id === "a").total, 2000);
    market.bid(s, "g", "c", auction, 250, now + 2);
    a = getWealth(s, "a");
    assert.deepEqual([a.wallet, a.escrow, a.total], [1000, 0, 2000]);
    market.bid(s, "g", "a", auction, 300, now + 3);
    market.settleDue(s, now + 3600000);
    a = getWealth(s, "a");
    assert.deepEqual([a.wallet, a.escrow, a.total], [700, 0, 1700]);
    redeem(s, "a", now + 86400000);
    assert.equal(getWealth(s, "a").total, 1710);
    assert.ok(
      s.get(
        "SELECT name FROM sqlite_master WHERE type='index' AND name='market_bidder_state'",
      ),
    );
  } finally {
    s.close();
  }
});

test("comandos apresentam valores reservados e ranking sem expor identidades", async () => {
  const s = new Store(":memory:"),
    registry = buildRegistry(),
    now = Date.now();
  try {
    s.user("1@c.us");
    s.user("2@c.us");
    s.run("UPDATE users SET wallet=500,bank=500 WHERE id='1@c.us'");
    s.run("INSERT INTO inventory VALUES('2@c.us','pocao',1)");
    invest(s, "1@c.us", "100", now);
    const auction = market.list(
      s,
      "g@g.us",
      "2@c.us",
      "pocao",
      1,
      "auction",
      100,
      1,
      now,
    );
    market.bid(s, "g@g.us", "1@c.us", auction, 100, now + 1);
    const context = {
      store: s,
      actor: "1@c.us",
      chatId: "g@g.us",
      prefix: "!",
    };
    const wealth = await registry.get("patrimonio").run(context);
    assert.match(wealth, /Investido: 100 · Lances em custódia: 100/);
    assert.match(wealth, /Total: 1000 \(inclui valores reservados\)/);
    const rank = await registry.get("rankmoney").run(context);
    assert.match(rank, /Você — 1000 lâminas/);
    assert.match(rank, /inclui investimentos e lances em custódia/);
    assert.doesNotMatch(rank, /1@c\.us|2@c\.us/);
  } finally {
    s.close();
  }
});
