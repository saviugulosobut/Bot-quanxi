"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Store } = require("../src/database/store");
const { buildRegistry } = require("../src/core/build-registry");
const { createRouter } = require("../src/core/router");

test("ambiguous RPG commands cannot change permanent choices, equipment or combat", async () => {
  const store = new Store(":memory:"),
    actor = "1@c.us",
    group = "g@g.us";
  try {
    store.setSetting("global", "antispam", "off");
    store.setSetting(group, "group:prefix", "?");
    const route = createRouter({
      store,
      registry: buildRegistry(),
      client: {},
      ownerId: "8@c.us",
      botId: "9@c.us",
      logger: { info() {}, error() {} },
    });
    async function send(body) {
      let response;
      await route({
        from: group,
        author: actor,
        body,
        getChat: async () => ({ isGroup: true, participants: [] }),
        reply: async (text) => {
          response = text;
        },
      });
      return response;
    }
    assert.match(await send("?classe cacador hibrido"), /Use \?classe/);
    assert.equal(
      store.get("SELECT * FROM rpg_players WHERE user_id=?", actor),
      undefined,
    );
    assert.match(await send("?classe cacador"), /Classe escolhida/);
    assert.match(await send("?origem humano guardiao"), /Use \?origem/);
    assert.equal(
      store.get("SELECT * FROM rpg_traits WHERE user_id=?", actor),
      undefined,
    );
    assert.match(await send("?origem guardiao"), /Origem escolhida/);
    store.run("INSERT INTO inventory VALUES(?,?,?)", actor, "lamina", 1);
    const beforeWeapon = store.get(
      "SELECT weapon FROM rpg_players WHERE user_id=?",
      actor,
    ).weapon;
    assert.match(await send("?equipar lamina armadura"), /Use \?equipar/);
    assert.equal(
      store.get("SELECT weapon FROM rpg_players WHERE user_id=?", actor).weapon,
      beforeWeapon,
    );
    assert.match(await send("?equipar lamina"), /Equipamento ajustado/);
    store.run("UPDATE rpg_players SET level=2 WHERE user_id=?", actor);
    assert.match(await send("?explorar docas cisterna"), /Use \?explorar/);
    assert.match(await send("?missao extra"), /Use \?missao/);
    assert.equal(
      store.get("SELECT * FROM rpg_battles WHERE user_id=?", actor),
      undefined,
    );
    assert.match(await send("?missao"), /apareceu/);
    const beforeBattle = store.get(
      "SELECT * FROM rpg_battles WHERE user_id=?",
      actor,
    );
    const beforeState = store.get(
      "SELECT * FROM rpg_combat_state WHERE user_id=?",
      actor,
    );
    for (const command of [
      "atacar",
      "habilidade",
      "talento",
      "curar",
      "defender",
      "foco",
      "antidoto",
      "fugir",
    ]) {
      assert.match(
        await send(`?${command} extra`),
        new RegExp(`Use \\?${command}`),
      );
      assert.deepEqual(
        store.get("SELECT * FROM rpg_battles WHERE user_id=?", actor),
        beforeBattle,
      );
      assert.deepEqual(
        store.get("SELECT * FROM rpg_combat_state WHERE user_id=?", actor),
        beforeState,
      );
    }
    assert.match(await send("?atacar"), /Dano:/);
    assert.match(await send("?fugir"), /sem recompensa/);
    assert.equal(
      store.get("SELECT * FROM rpg_battles WHERE user_id=?", actor),
      undefined,
    );
    assert.match(await send("?explorar docas"), /Docas de Vidro/);
  } finally {
    store.close();
  }
});
