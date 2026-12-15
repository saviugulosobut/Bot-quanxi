"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Store } = require("../src/database/store");
test("liquidação e classificação usam índices específicos em vez de percorrer tabelas inteiras", () => {
  const s = new Store(":memory:");
  const plan = (sql, ...params) =>
    s
      .all("EXPLAIN QUERY PLAN " + sql, ...params)
      .map((r) => r.detail)
      .join(" ");
  assert.match(
    plan(
      "SELECT * FROM market_listings WHERE state='open' AND expires<=? ORDER BY expires,id LIMIT ?",
      1,
      50,
    ),
    /market_due/,
  );
  assert.match(
    plan(
      "SELECT user_id,points FROM season_scores WHERE group_id=? AND month=? ORDER BY points DESC,user_id LIMIT 10",
      "g",
      "2026-12",
    ),
    /season_rank/,
  );
  assert.match(
    plan(
      "SELECT COALESCE(SUM(points),0) FROM game_scores WHERE user_id=?",
      "a",
    ),
    /game_scores_user/,
  );
  assert.match(
    plan(
      "SELECT id FROM market_listings WHERE seller=? AND state='sold' LIMIT 1",
      "a",
    ),
    /market_seller_state/,
  );
  assert.match(
    plan("SELECT guild_id FROM guild_members WHERE user_id=? LIMIT 1", "a"),
    /guild_members_user/,
  );
  assert.match(
    plan("SELECT 1 FROM proposals WHERE created<?", 1),
    /proposals_created/,
  );
  assert.match(
    plan("SELECT 1 FROM social_history WHERE a=? OR b=?", "a", "a"),
    /social_history_identity_a.*social_history_identity_b/,
  );
  assert.match(
    plan(
      "SELECT 1 FROM social_requests WHERE sender=? OR recipient=?",
      "a",
      "a",
    ),
    /social_requests_sender.*social_requests_recipient/,
  );
  s.close();
});
