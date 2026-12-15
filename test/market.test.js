"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Store } = require("../src/database/store");
const market = require("../src/systems/market");
function fixture() {
  const s = new Store(":memory:");
  for (const id of ["a", "b", "c"]) {
    s.user(id);
    s.run("UPDATE users SET wallet=1000 WHERE id=?", id);
  }
  s.run("INSERT INTO inventory VALUES(?,?,?)", "a", "pocao", 3);
  return s;
}
const qty = (s, id) =>
  s.get("SELECT quantity FROM inventory WHERE user_id=? AND item='pocao'", id)
    ?.quantity || 0;
test("venda transfere custódia uma vez e recolhe taxa", () => {
  const s = fixture();
  const id = market.list(s, "g", "a", "pocao", 2, "sale", 100, 1, 0);
  assert.equal(qty(s, "a"), 1);
  assert.throws(() => market.buy(s, "outro", "b", id, 10), /indisponível/);
  const sold = market.buy(s, "g", "b", id, 10);
  assert.equal(sold.tax, 5);
  assert.equal(qty(s, "b"), 2);
  assert.equal(s.user("b").wallet, 900);
  assert.equal(s.user("a").wallet, 1095);
  assert.throws(() => market.buy(s, "g", "c", id, 10), /indisponível/);
  s.close();
});
test("lances ficam sob custódia, devolvem superado e liquidam exatamente uma vez", () => {
  const s = fixture();
  const id = market.list(s, "g", "a", "pocao", 1, "auction", 100, 1, 0);
  market.bid(s, "g", "b", id, 100, 5);
  assert.equal(s.user("b").wallet, 900);
  market.bid(s, "g", "c", id, 140, 6);
  assert.equal(s.user("b").wallet, 1000);
  assert.equal(s.user("c").wallet, 860);
  assert.throws(() => market.cancel(s, "g", "a", id), /lance/);
  assert.equal(market.expire(s, "g", 3600000)[0].state, "sold");
  assert.equal(qty(s, "c"), 1);
  assert.equal(s.user("a").wallet, 1133);
  assert.deepEqual(market.expire(s, "g", 3600000), []);
  s.close();
});
test("sem lance devolve itens; validação impede operações indevidas", () => {
  const s = fixture();
  const id = market.list(s, "g", "a", "pocao", 1, "auction", 10, 1, 0);
  assert.throws(() => market.bid(s, "g", "a", id, 50, 1), /próprio/);
  assert.throws(() => market.bid(s, "g", "b", id, 9, 1), /mínimo/);
  assert.throws(
    () => market.list(s, "g", "a", "__proto__", 1, "sale", 100, 1),
    /desconhecido/,
  );
  market.expire(s, "g", 3600000);
  assert.equal(qty(s, "a"), 3);
  assert.equal(s.user("a").wallet, 1000);
  s.close();
});
test("liquidação automática retoma leilões vencidos após abrir banco existente", async () => {
  const fs = require("node:fs"),
    os = require("node:os"),
    path = require("node:path");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "quanxi-market-")),
    file = path.join(dir, "db.sqlite");
  try {
    let s = new Store(file);
    for (const id of ["a", "b"]) {
      s.user(id);
      s.run("UPDATE users SET wallet=200 WHERE id=?", id);
    }
    s.run("INSERT INTO inventory VALUES(?,?,?)", "a", "pocao", 1);
    market.list(s, "g", "a", "pocao", 1, "auction", 100, 1, 0);
    market.bid(s, "g", "b", 1, 100, 10);
    s.close();
    s = new Store(file);
    const callback = [];
    const stop = market.startSettlement(
      s,
      { error: () => assert.fail("falha ao liquidar") },
      {
        setInterval(fn) {
          callback.push(fn);
          return 1;
        },
        clearInterval() {},
      },
    );
    assert.equal(s.user("a").wallet, 295);
    assert.equal(qty(s, "b"), 1);
    callback[0]();
    assert.equal(s.user("a").wallet, 295);
    stop();
    s.close();
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
test("extrato de mercado registra transação apenas uma vez e isola grupo", () => {
  const s = fixture();
  const id = market.list(s, "g", "a", "pocao", 1, "sale", 100, 1, 0);
  market.buy(s, "g", "b", id, 4);
  assert.throws(() => market.buy(s, "g", "b", id, 4), /indisponível/);
  const rows = s.all("SELECT * FROM market_transactions");
  assert.equal(rows.length, 1);
  assert.equal(rows[0].tax, 5);
  assert.equal(rows[0].buyer, "b");
  assert.equal(rows[0].seller, "a");
  assert.equal(rows[0].group_id, "g");
  const auction = market.list(s, "g", "a", "pocao", 1, "auction", 100, 1, 0);
  market.bid(s, "g", "c", auction, 100, 4);
  market.expire(s, "g", 3600000);
  assert.equal(s.all("SELECT * FROM market_transactions").length, 2);
  s.close();
});

test("liquidação processa lotes com pausa e parada cancela continuação", async () => {
  const s = fixture();
  const initial = qty(s, "a");
  for (let i = 0; i < 125; i++)
    s.run(
      "INSERT INTO market_listings(group_id,seller,item,quantity,kind,price,expires,state) VALUES('g','a','pocao',1,'sale',10,0,'open')",
    );
  const timers = {
    setInterval() {
      return 1;
    },
    clearInterval() {},
  };
  let stop = market.startSettlement(
    s,
    { error: () => assert.fail("falha") },
    timers,
  );
  assert.equal(
    s.get("SELECT COUNT(*) AS n FROM market_listings WHERE state='open'").n,
    75,
  );
  stop();
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(
    s.get("SELECT COUNT(*) AS n FROM market_listings WHERE state='open'").n,
    75,
  );
  stop = market.startSettlement(
    s,
    { error: () => assert.fail("falha") },
    timers,
  );
  await new Promise((resolve) => setImmediate(resolve));
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(
    s.get("SELECT COUNT(*) AS n FROM market_listings WHERE state='open'").n,
    0,
  );
  const count = s.get(
    "SELECT quantity FROM inventory WHERE user_id='a' AND item='pocao'",
  ).quantity;
  assert.equal(count, initial + 125);
  stop();
  s.close();
});

test("anúncios vencidos não aparecem nem bloqueiam novos anúncios enquanto aguardam lote", async () => {
  const s = fixture();
  for (let i = 0; i < 60; i++)
    s.run(
      "INSERT INTO market_listings(group_id,seller,item,quantity,kind,price,expires,state) VALUES('g','a','pocao',1,'sale',10,0,'open')",
    );
  const newId = market.list(
    s,
    "g",
    "a",
    "pocao",
    1,
    "sale",
    100,
    1,
    Date.now(),
  );
  const { buildRegistry } = require("../src/core/build-registry");
  const text = await buildRegistry()
    .get("mercado")
    .run({ store: s, chatId: "g", actor: "a", prefix: "!" });
  assert.match(text, new RegExp(`#${newId} ·`));
  assert.doesNotMatch(text, /#5[1-9] ·|#60 ·/);
  assert.equal(
    s.get(
      "SELECT COUNT(*) AS n FROM market_listings WHERE state='open' AND expires<=?",
      Date.now(),
    ).n,
    10,
  );
  s.close();
});
