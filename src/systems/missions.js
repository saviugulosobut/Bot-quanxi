'use strict';
const { RuleError } = require('../core/rule-error');
function dayOf(now) {
  const date = new Date(now);
  if (!Number.isFinite(date.getTime())) throw Error('data inválida');
  return date.toISOString().slice(0, 10);
}
function weekOf(now) {
  const d = new Date(now);
  if (!Number.isFinite(d.getTime())) throw Error('data inválida');
  d.setUTCHours(0, 0, 0, 0);
  const weekday = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - weekday);
  return d.toISOString().slice(0, 10);
}
const missions = Object.freeze({
  patrulha: {
    title: 'Patrulha da Névoa',
    action: 'work',
    target: 1,
    reward: 25,
    period: 'day',
    description: 'Conclua um turno de trabalho.',
  },
  caca: {
    title: 'Caça ao Eco',
    action: 'victory',
    target: 2,
    reward: 45,
    period: 'day',
    description: 'Vença duas batalhas individuais de RPG.',
  },
  vigilia: {
    title: 'Vigília da Semana',
    action: 'victory',
    target: 8,
    reward: 130,
    period: 'week',
    description: 'Vença oito batalhas individuais nesta semana UTC.',
  },
});
function record(store, id, action, now = Date.now()) {
  if (!['work', 'victory'].includes(action))
    throw Error('ação de missão inválida');
  store.run(
    'INSERT INTO mission_progress VALUES(?,?,?,1) ON CONFLICT(user_id,day,action) DO UPDATE SET count=count+1',
    id,
    dayOf(now),
    action,
  );
}
function progress(store, id, key, now = Date.now()) {
  if (!Object.hasOwn(missions, key)) throw new RuleError('missão desconhecida');
  const mission = missions[key],
    today = dayOf(now),
    period = mission.period === 'day' ? today : weekOf(now);
  const count =
    mission.period === 'day'
      ? store.get(
          'SELECT count FROM mission_progress WHERE user_id=? AND day=? AND action=?',
          id,
          today,
          mission.action,
        )?.count || 0
      : store.get(
          'SELECT COALESCE(SUM(count),0) AS n FROM mission_progress WHERE user_id=? AND day>=? AND day<=? AND action=?',
          id,
          period,
          today,
          mission.action,
        ).n;
  return {
    key,
    ...mission,
    count,
    period,
    claimed: !!store.get(
      'SELECT 1 FROM mission_claims WHERE user_id=? AND period=? AND mission=?',
      id,
      period,
      key,
    ),
  };
}
function claim(store, id, key, now = Date.now()) {
  return store.tx(() => {
    const mission = progress(store, id, key, now);
    if (mission.claimed) throw new RuleError('recompensa já resgatada neste período');
    if (mission.count < mission.target)
      throw new RuleError('missão ainda não foi concluída');
    store.user(id);
    store.run(
      'INSERT INTO mission_claims VALUES(?,?,?,?)',
      id,
      mission.period,
      key,
      now,
    );
    store.run(
      'UPDATE users SET wallet=wallet+? WHERE id=?',
      mission.reward,
      id,
    );
    return mission;
  });
}
module.exports = { missions, dayOf, weekOf, record, progress, claim };
