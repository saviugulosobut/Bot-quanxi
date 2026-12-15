"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Store } = require("../src/database/store");
const { festivalProgress, claimFestival } = require("../src/systems/events");

const now = Date.parse("2026-12-20T12:00:00Z"),
  group = "g@g.us";
function score(store, g, user, month, points) {
  store.run(
    "INSERT INTO season_scores VALUES(?,?,?,?)",
    g,
    user,
    month,
    points,
  );
}

test("festival exige adesão, meta coletiva e participação pessoal, com resgate mensal global", () => {
  const store = new Store(":memory:");
  try {
    score(store, group, "a", "2026-12", 3);
    score(store, group, "b", "2026-12", 26);
    score(store, "other@g.us", "x", "2026-12", 100);
    assert.equal(festivalProgress(store, group, "a", now).enabled, false);
    assert.throws(() => claimFestival(store, group, "a", now), /ativ/);
    store.setSetting(group, "event:festival", "on");
    assert.throws(() => claimFestival(store, group, "a", now), /meta/);
    store.run(
      "UPDATE season_scores SET points=27 WHERE group_id=? AND user_id='b'",
      group,
    );
    assert.equal(festivalProgress(store, group, "a", now).groupPoints, 30);
    assert.equal(claimFestival(store, group, "a", now).reward, 50);
    assert.equal(store.user("a").wallet, 50);
    assert.throws(() => claimFestival(store, group, "a", now), /já/);
    store.setSetting("other@g.us", "event:festival", "on");
    score(store, "other@g.us", "a", "2026-12", 3);
    assert.throws(() => claimFestival(store, "other@g.us", "a", now), /já/);
    assert.throws(() => claimFestival(store, group, "c", now), /pontos/);
    assert.throws(
      () => claimFestival(store, "private@c.us", "a", now),
      /grupo/,
    );
    score(store, group, "a", "2027-01", 3);
    score(store, group, "b", "2027-01", 27);
    assert.equal(
      claimFestival(store, group, "a", Date.parse("2027-01-01T00:00:00Z"))
        .reward,
      50,
    );
    assert.equal(store.user("a").wallet, 100);
  } finally {
    store.close();
  }
});

test("pontos de duelos reais alimentam a meta do festival", async () => {
  const { buildRegistry } = require("../src/core/build-registry");
  const store = new Store(":memory:"),
    registry = buildRegistry(),
    group = "g@g.us";
  try {
    store.setSetting(group, "event:festival", "on");
    for (let i = 0; i < 15; i++) {
      const winner = i % 2 ? "a" : "b",
        other = i % 2 ? "b" : "a";
      const c = {
        store,
        chatId: group,
        actor: winner,
        prefix: "!",
        target: async () => other,
        chat: { participants: [{ id: { _serialized: other } }] },
        message: { mentionedIds: [other], reply: async () => {} },
      };
      await registry.get("duelo").run(c);
      await registry.get("aceitarduelo").run({ ...c, actor: other });
      for (const [actor, choice] of [
        [winner, "1"],
        [other, "4"],
        [winner, "2"],
        [other, "5"],
        [winner, "3"],
      ])
        await registry.get("jogada").run({ ...c, actor, args: [choice] });
    }
    const progress = festivalProgress(store, group, "a");
    assert.equal(progress.groupPoints, 30);
    assert.equal(progress.participants, 2);
    assert.equal(progress.ownPoints, 14);
    assert.equal(claimFestival(store, group, "a").reward, 50);
    assert.equal(store.user("a").wallet, 50);
  } finally {
    store.close();
  }
});

test("festival exige duas pessoas e reverte resgate se crédito falhar", () => {
  const store = new Store(":memory:");
  try {
    store.setSetting(group, "event:festival", "on");
    score(store, group, "a", "2026-12", 30);
    assert.throws(() => claimFestival(store, group, "a", now), /duas pessoas/);
    score(store, group, "b", "2026-12", 1);
    store.user("a");
    store.db.exec(
      "CREATE TRIGGER fail_festival BEFORE UPDATE OF wallet ON users BEGIN SELECT RAISE(ABORT,'synthetic'); END",
    );
    assert.throws(() => claimFestival(store, group, "a", now), /synthetic/);
    assert.equal(festivalProgress(store, group, "a", now).claimed, false);
    assert.equal(store.user("a").wallet, 0);
    store.db.exec("DROP TRIGGER fail_festival");
    claimFestival(store, group, "a", now);
    assert.equal(festivalProgress(store, group, "a", now).claimed, true);
    assert.equal(store.user("a").wallet, 50);
    const plan = store
      .all(
        "EXPLAIN QUERY PLAN SELECT SUM(points) FROM season_scores WHERE group_id=? AND month=?",
        group,
        "2026-12",
      )
      .map((x) => x.detail)
      .join(" ");
    assert.match(plan, /season_rank/);
  } finally {
    store.close();
  }
});

test("configuração exige administrador e resgate incerto pode ser consultado", async () => {
  const fs = require("node:fs"),
    os = require("node:os"),
    path = require("node:path");
  const { buildRegistry } = require("../src/core/build-registry"),
    { createRouter } = require("../src/core/router");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "quanxi-festival-")),
    file = path.join(dir, "db.sqlite");
  const group = "10@g.us",
    admin = "1@c.us",
    player = "2@c.us",
    month = new Date().toISOString().slice(0, 7);
  let store = new Store(file);
  try {
    store.setSetting("global", "antispam", "off");
    score(store, group, admin, month, 27);
    score(store, group, player, month, 3);
    const participants = [
      { id: { _serialized: admin }, isAdmin: true },
      { id: { _serialized: player } },
    ];
    const registry = buildRegistry();
    const makeRoute = () =>
      createRouter({
        store,
        registry,
        client: {},
        ownerId: "8@c.us",
        botId: "9@c.us",
        logger: { info() {}, error() {} },
      });
    let route = makeRoute();
    async function send(actor, body, failFirst = false) {
      let text,
        calls = 0;
      await route({
        from: group,
        author: actor,
        body,
        getChat: async () => ({ isGroup: true, participants }),
        reply: async (value) => {
          if (failFirst && calls++ === 0) throw Error("network");
          text = value;
        },
      });
      return text;
    }
    assert.match(await send(player, "!eventofestival on"), /administradores/);
    assert.match(await send(admin, "!eventofestival on"), /ativado/);
    assert.equal(store.setting("other@g.us", "event:festival"), "");
    assert.match(await send(player, "!festival"), /30\/30/);
    assert.match(await send(player, "!eventos"), /Festival da Névoa/);
    assert.match(
      await send(player, "!coletarfestival", true),
      /Não foi possível confirmar/,
    );
    store.close();
    store = new Store(file);
    route = makeRoute();
    assert.match(await send(player, "!festival"), /já resgatou/);
    assert.match(await send(player, "!coletarfestival"), /já resgatou/);
    assert.equal(store.user(player).wallet, 50);
    assert.match(
      await registry.get("menueco").run({ prefix: "?" }),
      /\?coletarfestival/,
    );
  } finally {
    store.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
