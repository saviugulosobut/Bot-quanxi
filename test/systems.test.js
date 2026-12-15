"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Store } = require("../src/database/store");
const eco = require("../src/systems/economy");
const rpg = require("../src/systems/rpg");
const games = require("../src/systems/games");
test("compra, venda e aposta preservam saldo e inventário", () => {
  const s = new Store(":memory:");
  s.claim("a", "daily", 1000, 100);
  assert.throws(() => eco.trade(s, "a", "lamina", 1), /saldo insuficiente/);
  assert.equal(s.user("a").wallet, 100);
  eco.trade(s, "a", "pocao", 1);
  assert.equal(s.user("a").wallet, 40);
  assert.throws(
    () => eco.trade(s, "a", "pocao", 2, true),
    /itens insuficientes/,
  );
  eco.trade(s, "a", "pocao", 1, true);
  assert.equal(s.user("a").wallet, 70);
  assert.equal(
    eco.gamble(s, "a", 30, () => 1),
    true,
  );
  assert.equal(s.user("a").wallet, 100);
  assert.throws(() => eco.gamble(s, "a", -10), /inválido/);
  s.close();
});
test("combate RPG termina uma vez e paga apenas na vitória", () => {
  const s = new Store(":memory:");
  rpg.join(s, "a", "cacador");
  const e = rpg.begin(s, "a", false, () => 0);
  assert.equal(e.name, "Demônio da Névoa");
  assert.throws(() => rpg.begin(s, "a"), /andamento/);
  let out;
  do {
    out = rpg.turn(s, "a", "atacar", (min, max) => (max ? max - 1 : 0));
  } while (out.result === "continua");
  assert.equal(out.result, "vitoria");
  assert.equal(s.user("a").wallet, 50);
  assert.throws(() => rpg.turn(s, "a", "atacar"), /não há combate/);
  assert.equal(s.user("a").wallet, 50);
  s.close();
});
test("sessões de jogos isolam jogador e grupo e pontuam uma vez", () => {
  const s = new Store(":memory:");
  games.start(s, "g1", "a", "quiz", () => 0);
  games.start(s, "g2", "a", "quiz", () => 1);
  games.start(s, "g1", "b", "quiz", () => 1);
  assert.match(games.answer(s, "g1", "a", "quiz", "56"), /Acertou/);
  assert.throws(() => games.answer(s, "g1", "a", "quiz", "56"), /não existe/);
  assert.match(games.answer(s, "g1", "b", "quiz", "marte"), /Acertou/);
  assert.match(games.answer(s, "g2", "a", "quiz", "marte"), /Acertou/);
  assert.equal(
    s.get(
      "SELECT points FROM game_scores WHERE chat_id=? AND user_id=?",
      "g1",
      "a",
    ).points,
    1,
  );
  s.close();
});
test("calculadora interpreta expressões sem executar código", () => {
  const { calculate } = require("../src/systems/calculator");
  assert.equal(calculate("2*(3+4)-5/2"), 11.5);
  assert.throws(() => calculate("process.exit()"), /inválida/);
  assert.throws(() => calculate("1/0"), /inválida/);
  assert.throws(() => calculate("(2+3"), /parênteses/);
});
test("lembretes validam limites e são persistidos", () => {
  const reminders = require("../src/systems/reminders");
  const s = new Store(":memory:");
  reminders.create(s, "chat", "a", "2h", "beber água");
  assert.equal(s.all("SELECT * FROM reminders").length, 1);
  assert.throws(() => reminders.create(s, "chat", "a", "999d", "x"), /tempo/);
  assert.throws(() => reminders.create(s, "chat", "a", "1h", ""), /lembrete/);
  s.close();
});
test("todos os módulos registram sem nomes duplicados", () => {
  const { Registry } = require("../src/core/registry");
  const reg = new Registry();
  for (const file of [
    "general",
    "economy",
    "relationships",
    "groups",
    "owner",
    "search",
    "stickers",
    "rpg",
    "games",
    "tools",
    "fun",
    "reminders",
  ])
    require(`../src/commands/${file}`)(reg);
  assert.ok(reg.get("classe"));
  assert.ok(reg.get("qr"));
});
test("pesquisa e clima usam fontes reais e indicam dados disponíveis", async () => {
  const { Registry } = require("../src/core/registry");
  const registry = new Registry();
  require("../src/commands/search")(registry);
  const original = global.fetch;
  try {
    global.fetch = async (url, options) => {
      assert.equal(options.redirect, "error");
      let result;
      if (url.includes("wikipedia"))
        result = {
          query: {
            pages: {
              1: {
                index: 1,
                title: "Teste",
                extract: "Resumo",
                fullurl: "https://pt.wikipedia.org/wiki/Teste",
              },
            },
          },
        };
      else if (url.includes("crossref"))
        result = {
          message: {
            items: [{ title: ["Artigo"], URL: "https://doi.org/10.1/example" }],
          },
        };
      else if (url.includes("geocoding"))
        result = {
          results: [
            { name: "Cidade", country: "BR", latitude: 1, longitude: 2 },
          ],
        };
      else
        result = {
          current: {
            temperature_2m: 20,
            relative_humidity_2m: 50,
            wind_speed_10m: 4,
            time: "12:00",
          },
          timezone: "UTC",
        };
      return new Response(JSON.stringify(result), {
        headers: { "content-type": "application/json" },
      });
    };
    assert.match(
      await registry.get("pesquisa").run({ text: "teste" }),
      /Artigo/,
    );
    assert.match(await registry.get("clima").run({ text: "Cidade" }), /20 °C/);
  } finally {
    global.fetch = original;
  }
});
test("conversão de figurinha rejeita mídia inválida", async () => {
  const { stickerToPng } = require("../src/systems/media");
  await assert.rejects(
    stickerToPng(Buffer.from("não é webp")),
    /conversão falhou/,
  );
});
test("conversão real de WebP gera PNG", async () => {
  const { spawnSync } = require("node:child_process");
  const png = await require("qrcode").toBuffer("teste");
  const encoded = spawnSync(
    "ffmpeg",
    ["-v", "error", "-i", "pipe:0", "-frames:v", "1", "-f", "webp", "pipe:1"],
    { input: png },
  );
  assert.equal(encoded.status, 0);
  const output = await require("../src/systems/media").stickerToPng(
    encoded.stdout,
  );
  assert.equal(output.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
});
test("lembretes enviados são removidos e falhas são reagendadas", async () => {
  const reminders = require("../src/systems/reminders"),
    s = new Store(":memory:");
  s.run(
    "INSERT INTO reminders(chat_id,user_id,body,due) VALUES(?,?,?,?)",
    "chat",
    "a@c.us",
    "oi",
    0,
  );
  let count = 0;
  await reminders.deliverDue(s, {
    sendMessage: async () => {
      count++;
    },
  });
  assert.equal(count, 1);
  assert.equal(s.all("SELECT * FROM reminders").length, 0);
  s.run(
    "INSERT INTO reminders(chat_id,user_id,body,due) VALUES(?,?,?,?)",
    "chat",
    "a@c.us",
    "oi",
    0,
  );
  await reminders.deliverDue(
    s,
    {
      sendMessage: async () => {
        throw Error("offline");
      },
    },
    { error() {} },
  );
  assert.ok(s.get("SELECT due FROM reminders").due > Date.now());
  s.close();
});
test("ship impede bot como participante e não cria relacionamento", async () => {
  const { Registry } = require("../src/core/registry");
  const reg = new Registry(),
    s = new Store(":memory:");
  s.protect("9@c.us");
  require("../src/commands/fun")(reg);
  const c = {
    actor: "1@c.us",
    message: { mentionedIds: ["9@c.us"] },
    client: {},
    store: s,
  };
  assert.match(await reg.get("ship").run(c), /NÃO ESTÁ DISPONÍVEL/);
  assert.equal(s.all("SELECT * FROM relationships").length, 0);
  s.close();
});
test("promoção pendente só ocorre após confirmação no mesmo chat e usuário", async () => {
  const { Registry } = require("../src/core/registry");
  const reg = new Registry();
  require("../src/commands/groups")(reg);
  let promoted = 0;
  const pending = new Map(),
    chat = {
      participants: [{ id: { _serialized: "2@c.us" } }],
      promoteParticipants: async () => {
        promoted++;
      },
    };
  const c = {
    chatId: "g",
    actor: "1@c.us",
    ownerId: "8@c.us",
    botId: "9@c.us",
    chat,
    pending,
    message: { mentionedIds: ["2@c.us"] },
    target: async () => "2@c.us",
    prefix: "!",
  };
  assert.match(await reg.get("promote").run(c), /confirme/i);
  assert.equal(promoted, 0);
  assert.match(
    await reg.get("confirmar").run({ ...c, actor: "3@c.us" }),
    /Não há/,
  );
  assert.equal(promoted, 0);
  await reg.get("confirmar").run(c);
  assert.equal(promoted, 1);
  assert.match(await reg.get("confirmar").run(c), /Não há/);
});
