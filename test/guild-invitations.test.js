"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Store } = require("../src/database/store");
const { buildRegistry } = require("../src/core/build-registry");
const { createRouter } = require("../src/core/router");
const rpg = require("../src/systems/rpg");
const guild = require("../src/systems/guilds");

test("convite de guilda aparece somente ao destinatário e pode ser recusado", async () => {
  const s = new Store(":memory:"),
    group = "g@g.us",
    leader = "1@c.us",
    guest = "2@c.us",
    outsider = "3@c.us";
  s.setSetting("global", "antispam", "off");
  for (const id of [leader, guest, outsider]) rpg.join(s, id, "cacador");
  guild.create(s, group, leader, "Aurora");
  guild.invite(s, group, leader, guest);
  guild.create(s, "h@g.us", outsider, "Outra");
  guild.invite(s, "h@g.us", outsider, guest);
  const participants = [leader, guest, outsider].map((id) => ({
    id: { _serialized: id },
  }));
  const route = createRouter({
    store: s,
    registry: buildRegistry(),
    client: {},
    ownerId: "8@c.us",
    botId: "9@c.us",
    logger: { info() {}, error() {} },
  });
  const send = async (actor, body, chatId = group) => {
    let response;
    await route({
      from: chatId,
      author: actor,
      body,
      getChat: async () => ({ isGroup: true, participants }),
      reply: async (text) => {
        response = text;
      },
    });
    return response;
  };
  try {
    const list = await send(guest, "!pedidos");
    assert.match(list, /guilda Aurora/);
    assert.match(list, /!recusarcla/);
    assert.doesNotMatch(list, /Outra/);
    assert.match(await send(outsider, "!pedidos"), /não tem pedidos pendentes/);
    assert.match(await send(outsider, "!recusarcla"), /nenhum convite/i);
    s.db.exec(
      "CREATE TRIGGER fail_decline BEFORE DELETE ON guild_invites WHEN OLD.group_id='g@g.us' BEGIN SELECT RAISE(ABORT,'private guild detail'); END",
    );
    const failure = await send(guest, "!recusarcla");
    assert.match(failure, /Não foi possível confirmar/);
    assert.doesNotMatch(failure, /private guild detail/);
    assert.equal(
      s.get("SELECT COUNT(*) AS n FROM guild_invites WHERE group_id='g@g.us'")
        .n,
      1,
    );
    s.db.exec("DROP TRIGGER fail_decline");
    assert.match(await send(guest, "!recusarcla"), /convite.*recusado/i);
    assert.match(await send(guest, "!aceitarcla"), /não há convite/);
    assert.match(await send(guest, "!pedidos"), /não tem pedidos pendentes/);
    assert.equal(
      s.get("SELECT COUNT(*) AS n FROM guild_invites WHERE group_id='h@g.us'")
        .n,
      1,
    );
    guild.create(s, group, outsider, "Nova");
    guild.invite(s, group, outsider, guest);
    assert.match(await send(guest, "!aceitarcla"), /guilda Nova/);
  } finally {
    s.close();
  }
});

test("convites sociais e de guilda compartilham paginação por vencimento", async () => {
  const s = new Store(":memory:"),
    group = "g@g.us",
    guest = "2@c.us",
    now = Date.now();
  try {
    rpg.join(s, "1@c.us", "cacador");
    rpg.join(s, guest, "cacador");
    guild.create(s, group, "1@c.us", "Aurora", now - 1000);
    for (let i = 10; i < 20; i++)
      require("../src/systems/social").request(
        s,
        group,
        guest,
        `${i}@c.us`,
        "amizade",
        now - 1000,
      );
    guild.invite(s, group, "1@c.us", guest, now);
    const command = buildRegistry().get("pedidos");
    const c = {
      store: s,
      actor: guest,
      ownerId: "8@c.us",
      chatId: group,
      args: [],
      prefix: "!",
      client: {},
      chat: { isGroup: true, participants: [{ id: { _serialized: guest } }] },
    };
    const first = await command.run(c);
    assert.match(first, /guilda Aurora/);
    assert.equal((first.match(/Enviado para/g) || []).length, 9);
    assert.match(first, /!pedidos 2/);
    const second = await command.run({ ...c, args: ["2"] });
    assert.doesNotMatch(second, /guilda Aurora/);
    assert.equal((second.match(/Enviado para/g) || []).length, 1);
  } finally {
    s.close();
  }
});

test("convite de guilda vencido não aparece nem pode ser aceito ou recusado", async () => {
  const s = new Store(":memory:"),
    group = "g@g.us";
  try {
    rpg.join(s, "1@c.us", "cacador");
    rpg.join(s, "2@c.us", "cacador");
    guild.create(s, group, "1@c.us", "Aurora", 0);
    guild.invite(s, group, "1@c.us", "2@c.us", 0);
    const c = {
      store: s,
      actor: "2@c.us",
      ownerId: "8@c.us",
      chatId: group,
      args: [],
      prefix: "!",
      client: {},
      chat: { isGroup: true, participants: [] },
    };
    assert.match(
      await buildRegistry().get("pedidos").run(c),
      /não tem pedidos pendentes/,
    );
    assert.match(
      await buildRegistry().get("recusarcla").run(c),
      /nenhum convite/i,
    );
    assert.throws(() => guild.accept(s, group, "2@c.us"), /convite válido/);
  } finally {
    s.close();
  }
});

test("líder consulta e retira somente convites da sua guilda", async () => {
  const s = new Store(":memory:"), group = "g@g.us", leader = "1@c.us", member = "3@c.us", otherLeader = "4@c.us", owner = "8@c.us", now = Date.now();
  s.setSetting("global", "antispam", "off");
  const guests = [owner, ...Array.from({ length: 11 }, (_, i) => `${10 + i}@c.us`)];
  for (const id of [leader, member, otherLeader, "50@c.us", "60@c.us", ...guests]) rpg.join(s, id, "cacador");
  guild.create(s, group, leader, "Aurora", now);
  guild.invite(s, group, leader, member, now);
  guild.accept(s, group, member, now + 1);
  guild.create(s, group, otherLeader, "Sombra", now);
  guild.invite(s, group, otherLeader, "50@c.us", now);
  for (const id of guests) guild.invite(s, group, leader, id, now);
  guild.invite(s, group, leader, "60@c.us", now - 86400001);
  const participants = [leader, member, otherLeader, owner, "10@c.us"].map((id) => ({ id: { _serialized: id } }));
  const registry = buildRegistry();
  const route = createRouter({ store: s, registry, client: {}, ownerId: owner, botId: "9@c.us", logger: { info() {}, error() {} } });
  const send = async (actor, body, target) => {
    let response;
    await route({ from: group, author: actor, body, mentionedIds: target ? [target] : [], getChat: async () => ({ isGroup: true, participants }), reply: async (text) => { response = text; } });
    return response;
  };
  try {
    assert.match(await send(member, "!convitescla"), /apenas o líder/i);
    const first = await send(leader, "!convitescla");
    assert.match(first, /!convitescla 2/);
    assert.doesNotMatch(first, /@8\b|@50\b|@60\b/);
    const second = await send(leader, "!convitescla 2");
    assert.doesNotMatch(second, /Próxima/);
    assert.doesNotMatch(second, /@8\b|@50\b|@60\b/);
    assert.match(await send(member, "!retirarconvitecla @10", "10@c.us"), /apenas o líder/i);
    assert.match(await send(otherLeader, "!retirarconvitecla @10", "10@c.us"), /nenhum convite válido/i);
    s.db.exec("CREATE TRIGGER fail_withdraw_guild BEFORE DELETE ON guild_invites BEGIN SELECT RAISE(ABORT,'private guild detail'); END");
    assert.match(await send(leader, "!retirarconvitecla @10", "10@c.us"), /Não foi possível confirmar/);
    assert.equal(s.get("SELECT COUNT(*) AS n FROM guild_invites WHERE group_id=? AND user_id=?", group, "10@c.us").n, 1);
    s.db.exec("DROP TRIGGER fail_withdraw_guild");
    assert.match(await send(leader, "!retirarconvitecla @10", "10@c.us"), /Convite retirado/);
    assert.throws(() => guild.accept(s, group, "10@c.us"), /convite válido/);
    assert.equal(s.get("SELECT COUNT(*) AS n FROM guild_invites WHERE group_id=? AND user_id=?", group, "50@c.us").n, 1);
    assert.match(await send(leader, "!retirarconvitecla @60", "60@c.us"), /nenhum convite válido/i);
  } finally { s.close(); }
});
