"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { Store } = require("../src/database/store");
const { buildRegistry } = require("../src/core/build-registry");
const { createRouter } = require("../src/core/router");
const { ITEMS, trade, giveItem } = require("../src/systems/economy");
const { RECIPES, craft } = require("../src/systems/forge");
const rpg = require("../src/systems/rpg");
const dungeon = require("../src/systems/dungeon");
const market = require("../src/systems/market");

function setup() {
  const store = new Store(":memory:");
  store.user("a");
  store.run("UPDATE users SET wallet=10000 WHERE id='a'");
  rpg.join(store, "a", "cacador");
  return store;
}
function amount(store, id, item) {
  return (
    store.get(
      "SELECT quantity FROM inventory WHERE user_id=? AND item=?",
      id,
      item,
    )?.quantity || 0
  );
}

test("forging consumes materials atomically, unequips the last copy, and adds usable equipment", () => {
  const store = setup();
  try {
    for (const item of ["lanca", "amuleto", "couraca", "antidoto"])
      trade(store, "a", item, item === "amuleto" ? 2 : 1);
    rpg.equip(store, "a", "lanca");
    rpg.equip(store, "a", "couraca");
    const wallet = store.user("a").wallet;
    assert.deepEqual(craft(store, "a", "aurora"), {
      key: "aurora",
      fee: 150,
      before: wallet,
      after: wallet - 150,
    });
    assert.equal(amount(store, "a", "lanca"), 0);
    assert.equal(
      store.get("SELECT weapon FROM rpg_players WHERE user_id='a'").weapon,
      "lâmina comum",
    );
    assert.equal(amount(store, "a", "aurora"), 1);
    assert.throws(() => craft(store, "a", "aurora"), /material insuficiente/);
    assert.equal(amount(store, "a", "aurora"), 1);
    assert.equal(store.user("a").wallet, wallet - 150);
    rpg.equip(store, "a", "aurora");
    const attack = rpg.attributes(
      store.get("SELECT * FROM rpg_players WHERE user_id='a'"),
      null,
      "couraca",
    );
    assert.equal(attack.attackBonus, 13);
    rpg.begin(store, "a", false, () => 0);
    assert.equal(rpg.turn(store, "a", "atacar", (min) => min).damage, 21);
    rpg.flee(store, "a");
    craft(store, "a", "manto");
    assert.equal(
      store.get("SELECT armor FROM rpg_armor WHERE user_id='a'"),
      undefined,
    );
    rpg.equip(store, "a", "manto");
    const armor = store.get(
      "SELECT armor FROM rpg_armor WHERE user_id='a'",
    ).armor;
    assert.equal(
      rpg.attributes(
        store.get("SELECT * FROM rpg_players WHERE user_id='a'"),
        null,
        armor,
      ).defense,
      7,
    );
    store.run("UPDATE rpg_players SET level=2 WHERE user_id='a'");
    dungeon.start(store, "a", 1);
    const turn = dungeon.act(store, "a", "foco", 2, (min) => min);
    assert.equal(turn.last.incoming, 1);
    market.list(store, "g", "a", "aurora", 1, "sale", 100, 1, 0);
    assert.equal(
      store.get("SELECT weapon FROM rpg_players WHERE user_id='a'").weapon,
      "lâmina comum",
    );
    giveItem(store, "a", "b", "manto", 1);
    assert.equal(
      store.get("SELECT armor FROM rpg_armor WHERE user_id='a'"),
      undefined,
    );
    assert.equal(amount(store, "b", "manto"), 1);
  } finally {
    store.close();
  }
});

test("failed crafting leaves balances, materials, equipped items and history unchanged", () => {
  const store = setup();
  try {
    trade(store, "a", "lanca", 1);
    rpg.equip(store, "a", "lanca");
    const before = store.user("a").wallet;
    assert.throws(
      () => craft(store, "a", "aurora"),
      /material insuficiente: amuleto/,
    );
    assert.equal(amount(store, "a", "lanca"), 1);
    assert.equal(
      store.get("SELECT weapon FROM rpg_players WHERE user_id='a'").weapon,
      "Lança da Vigília",
    );
    assert.equal(store.user("a").wallet, before);
    trade(store, "a", "amuleto", 1);
    store.run("UPDATE users SET wallet=149 WHERE id='a'");
    assert.throws(() => craft(store, "a", "aurora"), /saldo insuficiente/);
    assert.equal(amount(store, "a", "lanca"), 1);
    assert.equal(amount(store, "a", "amuleto"), 1);
    store.run("UPDATE users SET wallet=1000 WHERE id='a'");
    const paid = store.user("a").wallet;
    const history = store.get(
      "SELECT COUNT(*) AS n FROM currency_history WHERE user_id='a'",
    ).n;
    store.db.exec(
      "CREATE TRIGGER fail_forge BEFORE INSERT ON inventory WHEN NEW.item='aurora' BEGIN SELECT RAISE(ABORT,'synthetic'); END",
    );
    assert.throws(() => craft(store, "a", "aurora"), /synthetic/);
    assert.equal(amount(store, "a", "lanca"), 1);
    assert.equal(amount(store, "a", "amuleto"), 1);
    assert.equal(
      store.get("SELECT weapon FROM rpg_players WHERE user_id='a'").weapon,
      "Lança da Vigília",
    );
    assert.equal(store.user("a").wallet, paid);
    assert.equal(
      store.get("SELECT COUNT(*) AS n FROM currency_history WHERE user_id='a'")
        .n,
      history,
    );
    assert.throws(() => craft(store, "a", "__proto__"), /receita desconhecida/);
    assert.throws(() => craft(store, "b", "aurora"), /classe primeiro/);
  } finally {
    store.close();
  }
});

test("crafted equipment cannot be purchased directly or sold for a profit over discounted materials", () => {
  const store = setup();
  try {
    for (const [key, recipe] of Object.entries(RECIPES)) {
      const minimumCost =
        recipe.fee +
        Object.entries(recipe.ingredients).reduce(
          (sum, [item, count]) =>
            sum + Math.ceil(ITEMS[item].price * 0.8) * count,
          0,
        );
      assert.ok(Math.floor(ITEMS[key].price / 2) < minimumCost);
      assert.throws(() => trade(store, "a", key, 1), /forja ou no mercado/);
    }
    assert.equal(store.user("a").wallet, 10000);
  } finally {
    store.close();
  }
});

test("router lists recipes and respects group RPG settings before crafting", async () => {
  const store = setup();
  try {
    store.setSetting("global", "antispam", "off");
    const registry = buildRegistry();
    const route = createRouter({
      store,
      registry,
      client: {},
      ownerId: "8@c.us",
      botId: "9@c.us",
      logger: { info() {}, error() {} },
    });
    async function send(body) {
      let output;
      await route({
        from: "g@g.us",
        author: "1@c.us",
        body,
        getChat: async () => ({ isGroup: true, participants: [] }),
        reply: async (text) => {
          output = text;
        },
      });
      return output;
    }
    store.user("1@c.us");
    store.run("UPDATE users SET wallet=10000 WHERE id='1@c.us'");
    rpg.join(store, "1@c.us", "cacador");
    trade(store, "1@c.us", "lanca", 1);
    trade(store, "1@c.us", "amuleto", 1);
    assert.match(await send("!receitas"), /aurora.*lança.*amuleto/i);
    assert.match(await send("!forjar aurora extra"), /Use !forjar/);
    assert.equal(amount(store, "1@c.us", "aurora"), 0);
    store.setSetting("g@g.us", "feature:RPG", "off");
    assert.match(await send("!forjar aurora"), /desativad/i);
    assert.equal(amount(store, "1@c.us", "aurora"), 0);
    store.setSetting("g@g.us", "feature:RPG", "on");
    assert.match(await send("!forjar aurora"), /Lâmina da Aurora/);
    assert.equal(amount(store, "1@c.us", "aurora"), 1);
    assert.match(await send("!inventario"), /Lâmina da Aurora/);
    assert.doesNotMatch(await send("!loja"), /aurora:.*lâminas/);
  } finally {
    store.close();
  }
});

test("a lost crafting reply and duplicate message do not craft twice", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "forge-recovery-"));
  const file = path.join(dir, "test.sqlite");
  let store = new Store(file);
  try {
    store.setSetting("global", "antispam", "off");
    store.user("1@c.us");
    store.run("UPDATE users SET wallet=10000 WHERE id='1@c.us'");
    rpg.join(store, "1@c.us", "cacador");
    trade(store, "1@c.us", "lanca", 2);
    trade(store, "1@c.us", "amuleto", 2);
    const before = store.user("1@c.us").wallet;
    const router = () =>
      createRouter({
        store,
        registry: buildRegistry(),
        client: {},
        ownerId: "8@c.us",
        botId: "9@c.us",
        logger: { info() {}, error() {} },
      });
    const replies = [];
    const message = {
      id: { _serialized: "synthetic-forge-message" },
      from: "g@g.us",
      author: "1@c.us",
      body: "!forjar aurora",
      getChat: async () => ({ isGroup: true, participants: [] }),
      reply: async (text) => {
        replies.push(text);
        if (replies.length === 1) throw new Error("unconfirmed delivery");
      },
    };
    await router()(message);
    assert.match(replies[1], /Não foi possível confirmar/);
    store.close();
    store = new Store(file);
    await router()(message);
    assert.equal(replies.length, 2);
    assert.equal(amount(store, "1@c.us", "aurora"), 1);
    assert.equal(amount(store, "1@c.us", "lanca"), 1);
    assert.equal(amount(store, "1@c.us", "amuleto"), 1);
    assert.equal(store.user("1@c.us").wallet, before - 150);
  } finally {
    store.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("forge explains recipes and rule errors in English without changing the accepted keys", async () => {
  const store = new Store(":memory:");
  try {
    const registry = buildRegistry();
    const context = {
      store,
      actor: "1@c.us",
      prefix: "?",
      language: "en",
      args: [],
    };
    const recipes = await registry.get("receitas").run(context);
    assert.match(recipes, /VIGIL FORGE/);
    assert.match(
      recipes,
      /Dawn Blade \(aurora\).*Vigil Spear \(lanca\).*150 fictional blades/,
    );
    assert.match(recipes, /Shop resale: 500 blades/);
    assert.match(
      await registry.get("forjar").run({ ...context, args: ["aurora"] }),
      /choose a class first/,
    );
    rpg.join(store, context.actor, "cacador");
    assert.match(
      await registry.get("forjar").run({ ...context, args: ["aurora"] }),
      /insufficient balance/,
    );
    store.user(context.actor);
    store.run("UPDATE users SET wallet=10000 WHERE id=?", context.actor);
    assert.match(
      await registry.get("forjar").run({ ...context, args: ["aurora"] }),
      /not enough materials: Vigil Spear \(lanca\)/,
    );
    trade(store, context.actor, "lanca", 1);
    trade(store, context.actor, "amuleto", 1);
    const before = store.user(context.actor).wallet;
    const result = await registry
      .get("forjar")
      .run({ ...context, args: ["aurora"] });
    assert.match(result, /forge delivered Dawn Blade \[epic\]/);
    assert.match(result, /\?equipar aurora/);
    assert.equal(store.user(context.actor).wallet, before - 150);
    assert.equal(amount(store, context.actor, "aurora"), 1);
  } finally {
    store.close();
  }
});
