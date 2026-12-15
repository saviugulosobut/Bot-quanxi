"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Store } = require("../src/database/store");
const rpg = require("../src/systems/rpg");
const guild = require("../src/systems/guilds");
function setup() {
  const s = new Store(":memory:");
  for (const id of ["a", "b", "c"]) {
    rpg.join(s, id, "cacador");
    s.user(id);
    s.run("UPDATE users SET wallet=200 WHERE id=?", id);
  }
  s.protect("bot");
  return s;
}
test("guilda exige convite e aceite; cada grupo tem sua associação", () => {
  const s = setup();
  guild.create(s, "g", "a", "Caçadores", 0);
  assert.throws(() => guild.accept(s, "g", "b", 1), /convite/);
  assert.throws(() => guild.invite(s, "g", "a", "bot", 0), /disponível/);
  guild.invite(s, "g", "a", "b", 0);
  assert.throws(() => guild.accept(s, "outro", "b", 1), /convite/);
  guild.accept(s, "g", "b", 1);
  guild.create(s, "outro", "b", "Outra", 1);
  assert.notEqual(
    guild.getMembership(s, "g", "b").id,
    guild.getMembership(s, "outro", "b").id,
  );
  assert.throws(() => guild.leave(s, "g", "a", 2), /liderança/);
  guild.transferLeadership(s, "g", "a", "b");
  guild.leave(s, "g", "a", 2);
  assert.equal(guild.getMembership(s, "g", "b").leader, "b");
  s.close();
});
test("cofre transfere saldo de forma atômica e apenas líder retira", () => {
  const s = setup();
  guild.create(s, "g", "a", "Grupo", 0);
  guild.invite(s, "g", "a", "b", 0);
  guild.accept(s, "g", "b", 1);
  guild.deposit(s, "g", "b", "100");
  assert.equal(s.user("b").wallet, 100);
  assert.throws(() => guild.withdraw(s, "g", "b", "10"), /líder/);
  assert.throws(() => guild.withdraw(s, "g", "a", "101"), /insuficiente/);
  guild.withdraw(s, "g", "a", "100");
  assert.equal(s.user("a").wallet, 300);
  assert.equal(guild.getMembership(s, "g", "a").treasury, 0);
  s.close();
});
test("expedição exige participantes e turnos, distribui uma vez e respeita cooldown", () => {
  const s = setup();
  guild.create(s, "g", "a", "Grupo", 0);
  guild.invite(s, "g", "a", "b", 0);
  guild.accept(s, "g", "b", 1);
  guild.openRaid(s, "g", "a", 10);
  assert.throws(() => guild.startRaid(s, "g", "a", 11), /duas/);
  guild.joinRaid(s, "g", "b", 12);
  guild.startRaid(s, "g", "a", 13);
  assert.throws(() => guild.raidTurn(s, "g", "b", "atacar", 14), /turno/);
  assert.throws(() => guild.leave(s, "g", "b", 14), /expedição/);
  let state;
  for (let i = 0; i < 20; i++) {
    state = guild.raidTurn(
      s,
      "g",
      i % 2 ? "b" : "a",
      "atacar",
      20 + i,
      (_min, max) => max - 1,
    );
    if (state.result !== "active") break;
  }
  assert.equal(state.result, "won");
  assert.equal(s.user("a").wallet, 260);
  assert.equal(s.user("b").wallet, 260);
  assert.throws(() => guild.raidTurn(s, "g", "a", "atacar", 100), /não há/);
  assert.throws(() => guild.openRaid(s, "g", "a", 100), /24 horas/);
  s.close();
});
test("recriar guilda ou trocar de grupo não remove intervalo pessoal", () => {
  const s = setup();
  guild.create(s, "g", "a", "Original", 0);
  guild.invite(s, "g", "a", "b", 0);
  guild.accept(s, "g", "b", 1);
  guild.openRaid(s, "g", "a", 10);
  guild.joinRaid(s, "g", "b", 11);
  guild.startRaid(s, "g", "a", 12);
  guild.endRaid(s, "g", "a");
  guild.leave(s, "g", "b", 13);
  guild.leave(s, "g", "a", 14);
  guild.create(s, "outro", "a", "Outra", 15);
  guild.invite(s, "outro", "a", "b", 15);
  guild.accept(s, "outro", "b", 16);
  guild.openRaid(s, "outro", "a", 17);
  guild.joinRaid(s, "outro", "b", 18);
  assert.throws(
    () => guild.startRaid(s, "outro", "a", 19),
    /intervalo pessoal/,
  );
  assert.equal(
    s.get(
      "SELECT until FROM cooldowns WHERE user_id=? AND action=?",
      "a",
      "guildraid",
    ).until,
    86400012,
  );
  s.close();
});
test("livro do cofre registra somente operações concluídas", () => {
  const s = setup();
  guild.create(s, "g", "a", "Grupo", 0);
  guild.deposit(s, "g", "a", 50);
  assert.throws(() => guild.withdraw(s, "g", "a", 100), /insuficiente/);
  guild.withdraw(s, "g", "a", 20);
  assert.deepEqual(
    s
      .all("SELECT action,amount FROM guild_ledger ORDER BY id")
      .map((x) => [x.action, x.amount]),
    [
      ["deposit", 50],
      ["withdraw", 20],
    ],
  );
  assert.equal(guild.getMembership(s, "g", "a").treasury, 30);
  s.close();
});

test("rotas de expedição têm recompensas distintas, registro único e intervalo compartilhado", () => {
  const s = setup();
  guild.create(s, "g", "a", "Grupo", 0);
  guild.invite(s, "g", "a", "b", 0);
  guild.accept(s, "g", "b", 1);
  assert.throws(
    () => guild.openRaid(s, "g", "a", 10, "abismo"),
    /local desconhecido/,
  );
  guild.openRaid(s, "g", "a", 10, "estacao");
  guild.joinRaid(s, "g", "b", 11);
  const battle = guild.startRaid(s, "g", "a", 12);
  assert.equal(battle.boss, 190);
  let result;
  for (let turn = 0; turn < 20; turn++) {
    result = guild.raidTurn(
      s,
      "g",
      turn % 2 ? "b" : "a",
      "atacar",
      20 + turn,
      (_min, max) => max - 1,
    );
    if (result.result !== "active") break;
  }
  assert.equal(result.result, "won");
  assert.equal(result.reward, 90);
  assert.equal(s.user("a").wallet, 290);
  assert.equal(s.user("b").wallet, 290);
  assert.deepEqual(
    {
      ...s.get(
        "SELECT dungeon,result,players,reward,xp FROM guild_raid_history",
      ),
    },
    { dungeon: "estacao", result: "won", players: 2, reward: 90, xp: 60 },
  );
  assert.throws(() => guild.raidTurn(s, "g", "a", "atacar", 200), /não há/);
  assert.equal(s.get("SELECT COUNT(*) AS n FROM guild_raid_history").n, 1);
  assert.throws(() => guild.openRaid(s, "g", "a", 200, "jardim"), /24 horas/);
  s.close();
});

test("expedição antiga sem rota continua com recompensa da cisterna", () => {
  const s = setup();
  guild.create(s, "g", "a", "Grupo", 0);
  guild.invite(s, "g", "a", "b", 0);
  guild.accept(s, "g", "b", 1);
  guild.openRaid(s, "g", "a", 10);
  guild.joinRaid(s, "g", "b", 11);
  guild.startRaid(s, "g", "a", 12);
  const old = JSON.parse(s.get("SELECT state FROM guild_raids").state);
  delete old.dungeon;
  old.boss = 1;
  s.run("UPDATE guild_raids SET state=?", JSON.stringify(old));
  const result = guild.raidTurn(s, "g", "a", "atacar", 20, (min) => min);
  assert.equal(result.reward, 60);
  assert.equal(
    s.get("SELECT dungeon FROM guild_raid_history").dungeon,
    "cisterna",
  );
  s.close();
});

test("cura cooperativa consome poção do jogador certo sem ultrapassar a vida máxima", () => {
  const s = setup();
  guild.create(s, "g", "a", "Grupo", 0);
  guild.invite(s, "g", "a", "b", 0);
  guild.accept(s, "g", "b", 1);
  guild.openRaid(s, "g", "a", 10, "jardim");
  guild.joinRaid(s, "g", "b", 11);
  guild.startRaid(s, "g", "a", 12);
  s.run("INSERT INTO inventory VALUES('a','pocao',1)");
  assert.throws(() => guild.raidTurn(s, "g", "a", "curar", 13), /vida cheia/);
  assert.equal(
    s.get("SELECT quantity FROM inventory WHERE user_id='a' AND item='pocao'")
      .quantity,
    1,
  );
  guild.raidTurn(s, "g", "a", "atacar", 14, (min) => min);
  assert.throws(() => guild.raidTurn(s, "g", "b", "curar", 15), /poção/);
  s.run("INSERT INTO inventory VALUES('b','pocao',1)");
  const result = guild.raidTurn(s, "g", "b", "curar", 16, (min) => min);
  assert.equal(result.healed, 5);
  assert.equal(result.incoming, 5);
  assert.equal(result.team, 85);
  assert.equal(result.damage, 0);
  assert.equal(
    s.get("SELECT quantity FROM inventory WHERE user_id='b' AND item='pocao'")
      .quantity,
    0,
  );
  assert.equal(result.next, "a");
  s.close();
});
