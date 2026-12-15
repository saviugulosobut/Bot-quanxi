"use strict";
const { RuleError } = require("../core/rule-error");
function calendar(now = Date.now()) {
  const d = new Date(now);
  if (!Number.isFinite(d.getTime())) throw new RuleError("data inválida");
  return {
    day: d.getUTCDate(),
    weekday: d.getUTCDay(),
    month: d.toISOString().slice(0, 7),
    date: d.toISOString().slice(0, 10),
  };
}
function economySaleActive(store, group, now = Date.now()) {
  if (
    !group?.endsWith("@g.us") ||
    store.setting(group, "event:economy") !== "on"
  )
    return false;
  return [0, 6].includes(calendar(now).weekday);
}
function quanxiGift(store, id, now = Date.now()) {
  const d = calendar(now);
  if (d.day !== 15) throw new RuleError("o presente aparece no dia 15, em UTC");
  return store.tx(() => {
    store.user(id);
    if (
      store.get(
        "SELECT 1 FROM mission_claims WHERE user_id=? AND period=? AND mission=?",
        id,
        d.month,
        "quanxi_gift",
      )
    )
      throw new RuleError("você já abriu o presente deste mês");
    store.run(
      "INSERT INTO mission_claims VALUES(?,?,?,?)",
      id,
      d.month,
      "quanxi_gift",
      now,
    );
    store.run("UPDATE users SET wallet=wallet+75 WHERE id=?", id);
    return 75;
  });
}
function festivalProgress(store, group, id, now = Date.now()) {
  if (!group?.endsWith("@g.us"))
    throw new RuleError("o festival exige um grupo");
  const month = calendar(now).month;
  const aggregate = store.get(
    "SELECT COALESCE(SUM(points),0) AS points, COALESCE(SUM(CASE WHEN points>0 THEN 1 ELSE 0 END),0) AS people FROM season_scores WHERE group_id=? AND month=?",
    group,
    month,
  );
  const own = store.get(
    "SELECT points FROM season_scores WHERE group_id=? AND user_id=? AND month=?",
    group,
    id,
    month,
  );
  return {
    month,
    enabled: store.setting(group, "event:festival") === "on",
    groupPoints: aggregate.points,
    participants: aggregate.people,
    ownPoints: own?.points || 0,
    claimed: !!store.get(
      "SELECT 1 FROM mission_claims WHERE user_id=? AND period=? AND mission=?",
      id,
      month,
      "festival_nevoa",
    ),
    groupTarget: 30,
    ownTarget: 3,
    reward: 50,
  };
}
function claimFestival(store, group, id, now = Date.now()) {
  return store.tx(() => {
    const progress = festivalProgress(store, group, id, now);
    if (!progress.enabled)
      throw new RuleError("o festival não está ativado neste grupo");
    if (progress.claimed)
      throw new RuleError("você já resgatou o festival neste mês");
    if (progress.groupPoints < progress.groupTarget)
      throw new RuleError(
        "a meta de 30 pontos do grupo ainda não foi alcançada",
      );
    if (progress.participants < 2)
      throw new RuleError(
        "são necessárias pelo menos duas pessoas com pontos no grupo",
      );
    if (progress.ownPoints < progress.ownTarget)
      throw new RuleError(
        "você precisa conquistar ao menos três pontos neste grupo",
      );
    store.user(id);
    store.run(
      "INSERT INTO mission_claims VALUES(?,?,?,?)",
      id,
      progress.month,
      "festival_nevoa",
      now,
    );
    store.run(
      "UPDATE users SET wallet=wallet+? WHERE id=?",
      progress.reward,
      id,
    );
    return progress;
  });
}
module.exports = {
  calendar,
  quanxiGift,
  economySaleActive,
  festivalProgress,
  claimFestival,
};
