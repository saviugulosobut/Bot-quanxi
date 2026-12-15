"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Store } = require("../src/database/store");
const { buildRegistry } = require("../src/core/build-registry");
const social = require("../src/systems/social");

test("pedidos lista somente pendências da pessoa no grupo, mascara donos e ausentes e ignora expirados", async () => {
  const store = new Store(":memory:"), registry = buildRegistry(), now = Date.now();
  const actor = "2@c.us", owner = "8@c.us", member = "3@c.us", absent = "4@c.us";
  try {
    store.propose("g@g.us", absent, actor);
    social.request(store, "g@g.us", owner, actor, "amizade");
    social.request(store, "g@g.us", actor, member, "rivalidade");
    social.request(store, "outro@g.us", actor, "7@c.us", "amizade");
    social.request(store, "g@g.us", "5@c.us", actor, "rivalidade", now - 86400001);
    const c = { store, actor, ownerId: owner, chatId: "g@g.us", args: [], prefix: "!", client: {}, chat: { isGroup: true, participants: [actor, owner, member].map((id) => ({ id: { _serialized: id } })) } };
    const result = await registry.get("pedidos").run(c);
    assert.match(result, /Recebido de Participante indisponível · amizade/);
    assert.match(result, /Recebido de Participante indisponível · casamento/);
    assert.match(result, /Enviado para @3 · rivalidade/);
    assert.doesNotMatch(result, /@8|@4|@7|@5/);
    assert.match(result, /!aceitarsocial/);
    assert.match(await registry.get("menuamor").run({ prefix: "!" }), /!pedidos/);
    assert.match(await registry.get("pedidos").run({ ...c, actor: "6@c.us" }), /não tem pedidos pendentes/);
  } finally { store.close(); }
});

test("pedidos pagina convites sem exibir outras pessoas nem grupos", async () => {
  const store = new Store(":memory:"), registry = buildRegistry(), actor = "2@c.us";
  try {
    for (let i = 10; i < 22; i++) social.request(store, "g@g.us", actor, `${i}@c.us`, "amizade");
    const c = { store, actor, ownerId: "8@c.us", chatId: "g@g.us", args: [], prefix: "!", client: {}, chat: { isGroup: true, participants: [{ id: { _serialized: actor } }] } };
    const first = await registry.get("pedidos").run(c);
    assert.equal((first.match(/Enviado para/g) || []).length, 10);
    assert.match(first, /!pedidos 2/);
    const second = await registry.get("pedidos").run({ ...c, args: ["2"] });
    assert.equal((second.match(/Enviado para/g) || []).length, 2);
    assert.doesNotMatch(second, /Próxima/);
    assert.match(await registry.get("pedidos").run({ ...c, args: ["0"] }), /página/);
  } finally { store.close(); }
});
