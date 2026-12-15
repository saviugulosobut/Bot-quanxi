"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Store } = require("../src/database/store");
const { nextOccurrence, upcoming } = require("../src/systems/birthdays");

test("próxima data considera virada de ano e aniversários em 29 de fevereiro", () => {
  assert.equal(
    nextOccurrence("01/01", Date.UTC(2026, 11, 31)),
    Date.UTC(2027, 0, 1),
  );
  assert.equal(
    nextOccurrence("31/12", Date.UTC(2026, 11, 31, 23)),
    Date.UTC(2026, 11, 31),
  );
  assert.equal(
    nextOccurrence("29/02", Date.UTC(2025, 1, 28)),
    Date.UTC(2028, 1, 29),
  );
  assert.equal(
    nextOccurrence("29/02", Date.UTC(2096, 2, 1)),
    Date.UTC(2104, 1, 29),
  );
  assert.equal(nextOccurrence("31/04", Date.UTC(2026, 0, 1)), null);
  assert.equal(nextOccurrence("00/01", Date.UTC(2026, 0, 1)), null);
});

test("lista exibe aniversários por proximidade, isola grupos e oculta dono", async () => {
  const s = new Store(":memory:"),
    now = Date.UTC(2025, 1, 28),
    oldNow = Date.now;
  const group = "g@g.us",
    owner = "111@c.us";
  s.setSetting(group, "birthday:" + owner, "29/02");
  s.setSetting(group, "birthday:222@c.us", "01/03");
  s.setSetting(group, "birthday:333@c.us", "28/02");
  s.setSetting(group, "birthday:444@c.us", "31/04");
  s.setSetting("h@g.us", "birthday:555@c.us", "28/02");
  assert.deepEqual(
    upcoming(s, group, now).map((x) => x.value),
    ["28/02", "01/03", "29/02"],
  );
  const replies = [];
  const { buildRegistry } = require("../src/core/build-registry");
  try {
    Date.now = () => now;
    await buildRegistry()
      .get("aniversario")
      .run({
        store: s,
        ownerId: owner,
        client: {},
        chatId: group,
        chat: {
          isGroup: true,
          participants: [owner, "222@c.us", "333@c.us"].map((id) => ({
            id: { _serialized: id },
          })),
        },
        actor: "222@c.us",
        text: "",
        message: { reply: async (...args) => replies.push(args) },
      });
    const [text, , options] = replies[0];
    assert.ok(text.indexOf("28/02") < text.indexOf("01/03"));
    assert.ok(text.indexOf("01/03") < text.indexOf("29/02"));
    assert.ok(
      !text.includes("111") && !text.includes("444") && !text.includes("555"),
    );
    assert.deepEqual(options.mentions, ["333@c.us", "222@c.us"]);
  } finally {
    Date.now = oldNow;
    s.close();
  }
});
