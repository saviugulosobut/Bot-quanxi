"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Store } = require("../src/database/store");
const { buildRegistry } = require("../src/core/build-registry");
const { createRouter } = require("../src/core/router");
const rpg = require("../src/systems/rpg");

test("guilda rejeita argumentos ambíguos antes de alterar cofre, convites ou turnos", async () => {
  const store = new Store(":memory:");
  try {
    store.setSetting("global", "antispam", "off");
    for (const id of ["1@c.us", "2@c.us", "3@c.us"]) {
      store.user(id);
      rpg.join(store, id, "cacador");
    }
    store.run("UPDATE users SET wallet=100 WHERE id=?", "1@c.us");
    const route = createRouter({
      store,
      registry: buildRegistry(),
      client: {},
      ownerId: "8@c.us",
      botId: "9@c.us",
      logger: { info() {}, error() {} },
    });
    const participants = ["1@c.us", "2@c.us", "3@c.us", "9@c.us"].map((id) => ({
      id: { _serialized: id },
    }));
    async function send(actor, body, mentions = []) {
      const replies = [];
      await route({
        from: "g@g.us",
        author: actor,
        body,
        mentionedIds: mentions,
        getChat: async () => ({ isGroup: true, participants }),
        reply: async (...args) => replies.push(args),
      });
      return replies[0]?.[0];
    }
    const created = await send(
      "1@c.us",
      "!criarcla Vigias" + " ".repeat(200) + "do Sino",
    );
    assert.match(created, /guilda Vigias do Sino abriu/);
    assert.ok(created.length < 150);
    assert.equal(store.get("SELECT name FROM guilds").name, "Vigias do Sino");
    assert.match(
      await send("1@c.us", "!convidarcla @2 @3", ["2@c.us", "3@c.us"]),
      /pessoa verificável/,
    );
    assert.equal(store.get("SELECT COUNT(*) AS n FROM guild_invites").n, 0);
    assert.match(
      await send("1@c.us", "!convidarcla @2", ["2@c.us"]),
      /deixou um convite/,
    );
    assert.match(await send("2@c.us", "!aceitarcla"), /entrou na guilda/);
    assert.match(
      await send("1@c.us", "!lidercla @2 @3", ["2@c.us", "3@c.us"]),
      /Marque alguém/,
    );
    assert.equal(store.get("SELECT leader FROM guilds").leader, "1@c.us");
    assert.match(
      await send("1@c.us", "!doarcla 20 extra"),
      /Use !doarcla valor/,
    );
    assert.equal(store.user("1@c.us").wallet, 100);
    assert.match(await send("1@c.us", "!doarcla 20"), /Cofre da guilda: 20/);
    assert.match(
      await send("1@c.us", "!sacarcla 10 extra"),
      /Use !sacarcla valor/,
    );
    assert.equal(store.get("SELECT treasury FROM guilds").treasury, 20);
    assert.match(await send("1@c.us", "!sacarcla 10"), /Cofre da guilda: 10/);
    assert.equal(store.user("1@c.us").wallet, 90);
    assert.match(
      await send("1@c.us", "!expedicao cisterna extra"),
      /Escolha cisterna/,
    );
    assert.equal(store.get("SELECT COUNT(*) AS n FROM guild_raids").n, 0);
    assert.match(await send("1@c.us", "!expedicao cisterna"), /abriu a rota/);
    assert.match(await send("2@c.us", "!entraexpedicao"), /Você entrou/);
    assert.match(await send("1@c.us", "!iniciaexpedicao"), /desperta/);
    const before = store.get("SELECT state FROM guild_raids").state;
    assert.match(await send("1@c.us", "!turno atacar extra"), /Use !turno/);
    assert.equal(store.get("SELECT state FROM guild_raids").state, before);
    assert.match(await send("1@c.us", "!turno atacar"), /Próximo turno/);
    assert.notEqual(store.get("SELECT state FROM guild_raids").state, before);
  } finally {
    store.close();
  }
});

test("convites e expedição exigem comandos sem texto adicional", async () => {
  const store = new Store(":memory:");
  const ids = ["1@c.us", "2@c.us", "3@c.us"];
  const participants = ids.map((id) => ({ id: { _serialized: id } }));
  store.setSetting("global", "antispam", "off");
  for (const id of ids) rpg.join(store, id, "cacador");
  const route = createRouter({
    store,
    registry: buildRegistry(),
    client: {},
    ownerId: "8@c.us",
    botId: "9@c.us",
    logger: { info() {}, error() {} },
  });
  const send = async (actor, body) => {
    let response;
    await route({
      from: "g@g.us",
      author: actor,
      body,
      getChat: async () => ({ isGroup: true, participants }),
      reply: async (text) => {
        response = text;
      },
    });
    return response;
  };
  const guild = require("../src/systems/guilds");
  try {
    guild.create(store, "g@g.us", ids[0], "Vigias");
    guild.invite(store, "g@g.us", ids[0], ids[1]);
    assert.match(await send(ids[1], "!aceitarcla não"), /Use !aceitarcla/);
    assert.equal(guild.getMembership(store, "g@g.us", ids[1]), undefined);
    assert.equal(store.get("SELECT COUNT(*) AS n FROM guild_invites").n, 1);
    assert.match(await send(ids[1], "!recusarcla não"), /Use !recusarcla/);
    assert.equal(store.get("SELECT COUNT(*) AS n FROM guild_invites").n, 1);
    assert.match(await send(ids[1], "!aceitarcla"), /entrou na guilda/);
    guild.invite(store, "g@g.us", ids[0], ids[2]);
    assert.match(await send(ids[2], "!recusarcla"), /recusado/);
    assert.match(await send(ids[1], "!saircla não"), /Use !saircla/);
    assert.ok(guild.getMembership(store, "g@g.us", ids[1]));
    assert.match(await send(ids[0], "!expedicao"), /abriu a rota/);
    let before = store.get("SELECT state FROM guild_raids").state;
    assert.match(
      await send(ids[1], "!entraexpedicao não"),
      /Use !entraexpedicao/,
    );
    assert.equal(store.get("SELECT state FROM guild_raids").state, before);
    assert.match(await send(ids[1], "!entraexpedicao"), /Você entrou/);
    before = store.get("SELECT state FROM guild_raids").state;
    assert.match(
      await send(ids[0], "!iniciaexpedicao não"),
      /Use !iniciaexpedicao/,
    );
    assert.equal(store.get("SELECT state FROM guild_raids").state, before);
    assert.match(await send(ids[0], "!iniciaexpedicao"), /desperta/);
    const state = JSON.parse(store.get("SELECT state FROM guild_raids").state);
    state.turnStarted = Date.now() - 120001;
    store.run("UPDATE guild_raids SET state=?", JSON.stringify(state));
    before = store.get("SELECT state FROM guild_raids").state;
    assert.match(
      await send(ids[0], "!passarexpedicao não"),
      /Use !passarexpedicao/,
    );
    assert.equal(store.get("SELECT state FROM guild_raids").state, before);
    assert.match(await send(ids[0], "!passarexpedicao"), /Turno passado/);
    before = store.get("SELECT state FROM guild_raids").state;
    assert.match(
      await send(ids[0], "!fecharexpedicao não"),
      /Use !fecharexpedicao/,
    );
    assert.equal(store.get("SELECT state FROM guild_raids").state, before);
    assert.match(await send(ids[0], "!fecharexpedicao"), /Expedição encerrada/);
    assert.match(
      await send(ids[1], "!saircla"),
      /registro na guilda foi encerrado/,
    );
  } finally {
    store.close();
  }
});
