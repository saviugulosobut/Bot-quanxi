"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { Store } = require("../src/database/store");
const { claimGift, GIFT } = require("../src/systems/birthdays");
const { buildRegistry } = require("../src/core/build-registry");
const { createRouter } = require("../src/core/router");

test("one birthday gift per UTC year across groups; changing the date cannot bypass it", () => {
  const store = new Store(":memory:");
  const day = Date.UTC(2026, 11, 31, 23, 59);
  try {
    store.setSetting("g@g.us", "birthday:a", "31/12");
    store.setSetting("h@g.us", "birthday:a", "31/12");
    assert.throws(
      () => claimGift(store, "other@g.us", "a", day),
      /data cadastrada/,
    );
    assert.throws(
      () => claimGift(store, "g@g.us", "a", day - 86400000),
      /data cadastrada/,
    );
    assert.deepEqual(claimGift(store, "g@g.us", "a", day), {
      reward: GIFT,
      before: 0,
      after: GIFT,
      year: 2026,
    });
    assert.throws(() => claimGift(store, "h@g.us", "a", day), /já resgatou/);
    store.setSetting("h@g.us", "birthday:a", "01/01");
    assert.equal(
      claimGift(store, "h@g.us", "a", Date.UTC(2027, 0, 1)).reward,
      GIFT,
    );
    store.setSetting("g@g.us", "birthday:a", "02/01");
    assert.throws(
      () => claimGift(store, "g@g.us", "a", Date.UTC(2027, 0, 2)),
      /já resgatou/,
    );
    assert.equal(store.user("a").wallet, GIFT * 2);
    store.setSetting("g@g.us", "birthday:b", "02/01");
    assert.equal(
      claimGift(store, "g@g.us", "b", Date.UTC(2027, 0, 2)).reward,
      GIFT,
    );
    assert.throws(() => claimGift(store, "1@c.us", "b", day), /exige um grupo/);
    assert.throws(() => claimGift(store, "g@g.us", "b", NaN), /data inválida/);
  } finally {
    store.close();
  }
});

test("29 February works only when it occurs and failed writes roll back the gift", () => {
  const store = new Store(":memory:");
  try {
    store.setSetting("g@g.us", "birthday:a", "29/02");
    assert.throws(
      () => claimGift(store, "g@g.us", "a", Date.UTC(2027, 1, 28)),
      /data cadastrada/,
    );
    assert.throws(
      () => claimGift(store, "g@g.us", "a", Date.UTC(2027, 2, 1)),
      /data cadastrada/,
    );
    const leapDay = Date.UTC(2028, 1, 29, 12);
    store.db.exec(
      "CREATE TRIGGER fail_birthday BEFORE UPDATE ON users WHEN NEW.id='a' BEGIN SELECT RAISE(ABORT,'synthetic'); END",
    );
    assert.throws(() => claimGift(store, "g@g.us", "a", leapDay), /synthetic/);
    assert.equal(
      store.get(
        "SELECT COUNT(*) AS n FROM mission_claims WHERE mission='birthday_gift'",
      ).n,
      0,
    );
    assert.equal(
      store.get("SELECT COUNT(*) AS n FROM users WHERE id='a'").n,
      0,
    );
    store.db.exec("DROP TRIGGER fail_birthday");
    assert.equal(claimGift(store, "g@g.us", "a", leapDay).reward, GIFT);
    assert.throws(
      () => claimGift(store, "g@g.us", "a", leapDay),
      /já resgatou/,
    );
    assert.equal(
      store.get("SELECT COUNT(*) AS n FROM currency_history WHERE user_id='a'")
        .n,
      1,
    );
  } finally {
    store.close();
  }
});

test("claim survives restart and ignores a lost response or a new message", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "birthday-gift-"));
  const file = path.join(dir, "test.sqlite");
  let store = new Store(file);
  const originalNow = Date.now;
  try {
    Date.now = () => Date.UTC(2026, 5, 15, 13);
    store.setSetting("global", "antispam", "off");
    store.setSetting("g@g.us", "birthday:1@c.us", "15/06");
    const route = () =>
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
      id: { _serialized: "birthday-gift-message" },
      from: "g@g.us",
      author: "1@c.us",
      body: "!presenteaniversario",
      getChat: async () => ({ isGroup: true, participants: [] }),
      reply: async (text) => {
        replies.push(text);
        if (replies.length === 1) throw new Error("unconfirmed delivery");
      },
    };
    await route()(message);
    assert.match(replies[1], /Não foi possível confirmar/);
    store.close();
    store = new Store(file);
    await route()(message);
    assert.equal(replies.length, 2);
    message.id._serialized = "birthday-new-message";
    await route()(message);
    assert.match(replies[2], /já resgatou/);
    assert.equal(store.user("1@c.us").wallet, GIFT);
  } finally {
    Date.now = originalNow;
    store.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("router rejects extra arguments and honors group economy settings", async () => {
  const store = new Store(":memory:");
  const originalNow = Date.now;
  try {
    Date.now = () => Date.UTC(2026, 5, 15, 13);
    store.setSetting("global", "antispam", "off");
    store.setSetting("g@g.us", "birthday:1@c.us", "15/06");
    const route = createRouter({
      store,
      registry: buildRegistry(),
      client: {},
      ownerId: "8@c.us",
      botId: "9@c.us",
      logger: { info() {}, error() {} },
    });
    async function send(body, from = "g@g.us") {
      let output;
      await route({
        from,
        author: "1@c.us",
        body,
        getChat: async () => ({
          isGroup: from.endsWith("@g.us"),
          participants: [],
        }),
        reply: async (text) => {
          output = text;
        },
      });
      return output;
    }
    assert.match(
      await send("!presenteaniversario extra"),
      /Use !presenteaniversario/,
    );
    store.setSetting("g@g.us", "feature:Economia", "off");
    assert.match(await send("!presenteaniversario"), /desativad/);
    assert.equal(
      store.get(
        "SELECT COUNT(*) AS n FROM mission_claims WHERE mission='birthday_gift'",
      ).n,
      0,
    );
    store.setSetting("en@g.us", "group:language", "en");
    store.setSetting("en@g.us", "birthday:1@c.us", "16/06");
    assert.match(
      await send("!presenteaniversario", "en@g.us"),
      /not today in UTC/,
    );
    store.setSetting("g@g.us", "feature:Economia", "on");
    assert.match(await send("!presenteaniversario"), /80 lâminas fictícias/);
    assert.match(await send("!presenteaniversario"), /já resgatou/);
    store.setSetting("en@g.us", "birthday:1@c.us", "15/06");
    assert.match(
      await send("!presenteaniversario", "en@g.us"),
      /already claimed/,
    );
  } finally {
    Date.now = originalNow;
    store.close();
  }
});

test("calendar only advertises the gift when the group economy is enabled", async () => {
  const store = new Store(":memory:");
  const RealDate = Date;
  try {
    const fixed = RealDate.UTC(2026, 5, 15, 13);
    global.Date = class extends RealDate {
      constructor(...args) {
        super(...(args.length ? args : [fixed]));
      }
      static now() {
        return fixed;
      }
    };
    store.setSetting("g@g.us", "birthday:1@c.us", "15/06");
    const events = buildRegistry().get("eventos");
    const context = {
      store,
      chatId: "g@g.us",
      chat: { isGroup: true },
      prefix: "?",
      language: "en",
    };
    assert.match(await events.run(context), /\?presenteaniversario/);
    store.setSetting("g@g.us", "feature:Economia", "off");
    const disabled = await events.run(context);
    assert.match(disabled, /birthday\(s\) registered today/);
    assert.doesNotMatch(disabled, /\?presenteaniversario/);
    store.setSetting("g@g.us", "feature:Economia", "on");
    store.setSetting("g@g.us", "command:presenteaniversario", "off");
    assert.doesNotMatch(await events.run(context), /\?presenteaniversario/);
    const privacy = await buildRegistry().get("privacidade").run(context);
    assert.match(privacy, /\?aniversario off/);
    assert.match(privacy, /resgates de presente permanecem registrados/);
  } finally {
    global.Date = RealDate;
    store.close();
  }
});
