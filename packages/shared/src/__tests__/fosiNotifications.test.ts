import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildFosiNotificationPlan,
  buildFosiNotificationPlanSignature,
  buildFosiTestNotificationCopy,
} from '../utils/fosiNotifications';

describe('fosiNotifications rolling planner', () => {
  it('schedules 3 daily nudges (13:00, 18:00, 21:00) for first 3 days and 1 gentle nudge (18:00) for days 4..10', () => {
    const now = new Date(2026, 11, 22, 9, 0, 0); // 2026-12-22 09:00
    const plan = buildFosiNotificationPlan({
      now,
      hasReadToday: false,
      currentStreak: 0,
    });

    // 3 días * 3 avisos + 7 días * 1 aviso = 16 notificaciones (nunca 00:00)
    assert.equal(plan.length, 16);
    assert.equal(plan.some((item) => item.hour === 0), false);

    // Día 0: 13, 18, 21
    const day0 = plan.filter((item) => item.slotDateIso === '2026-12-22');
    assert.deepEqual(
      day0.map((i) => ({ hour: i.hour, mood: i.slotMood })),
      [
        { hour: 13, mood: 'afternoon' },
        { hour: 18, mood: 'evening' },
        { hour: 21, mood: 'late_night' },
      ]
    );

    // Día 3 (cuarto día): solo 18:00 gentle_return
    const day3 = plan.filter((item) => item.slotDateIso === '2026-12-25');
    assert.deepEqual(
      day3.map((i) => ({ hour: i.hour, mood: i.slotMood })),
      [{ hour: 18, mood: 'gentle_return' }]
    );
  });

  it('skips past hours and respects the 60s lead-time buffer on day 0', () => {
    const now = new Date(2026, 11, 22, 12, 59, 30); // 30s antes de las 13:00
    const plan = buildFosiNotificationPlan({
      now,
      hasReadToday: false,
      currentStreak: 0,
    });

    const day0 = plan.filter((item) => item.slotDateIso === '2026-12-22');
    assert.deepEqual(
      day0.map((i) => i.hour),
      [18, 21]
    );
    assert.equal(plan.length, 15);
  });

  it('cancels all of today when hasReadToday is true while preserving tomorrow and future days', () => {
    const now = new Date(2026, 11, 22, 8, 30, 0);
    const plan = buildFosiNotificationPlan({
      now,
      hasReadToday: true,
      currentStreak: 4,
    });

    // 0 hoy + 2 días * 3 + 7 días * 1 = 13 notificaciones
    assert.equal(plan.length, 13);
    assert.equal(plan.some((item) => item.slotDateIso === '2026-12-22'), false);
    assert.equal(plan[0].slotDateIso, '2026-12-23');
    assert.equal(plan[0].hour, 13);
  });

  it('mentions active streak ONLY on days where the streak is actually valid', () => {
    const now = new Date(2026, 11, 22, 10, 0, 0);

    // Caso A: no ha leído hoy, racha activa de 5 días -> solo día 0 (18:00 y 21:00) menciona racha
    const unreadPlan = buildFosiNotificationPlan({
      now,
      hasReadToday: false,
      currentStreak: 5,
    });
    const unreadDay0Evening = unreadPlan.find(
      (i) => i.slotDateIso === '2026-12-22' && i.hour === 18
    );
    const unreadDay0Late = unreadPlan.find(
      (i) => i.slotDateIso === '2026-12-22' && i.hour === 21
    );
    const unreadDay1Evening = unreadPlan.find(
      (i) => i.slotDateIso === '2026-12-23' && i.hour === 18
    );
    assert.equal(unreadDay0Evening?.effectiveStreak, 5);
    assert.ok(unreadDay0Evening?.title.includes('5'));
    assert.equal(unreadDay0Late?.effectiveStreak, 5);
    assert.ok(unreadDay0Late?.title.includes('5'));
    assert.equal(unreadDay1Evening?.effectiveStreak, 0);
    assert.equal(unreadDay1Evening?.title.includes('5'), false);

    // Caso B: ya leyó hoy, racha de 6 días -> mañana (día 1) sí menciona racha, día 2 no
    const readPlan = buildFosiNotificationPlan({
      now,
      hasReadToday: true,
      currentStreak: 6,
    });
    const readDay1Evening = readPlan.find(
      (i) => i.slotDateIso === '2026-12-23' && i.hour === 18
    );
    const readDay2Evening = readPlan.find(
      (i) => i.slotDateIso === '2026-12-24' && i.hour === 18
    );
    assert.equal(readDay1Evening?.effectiveStreak, 6);
    assert.ok(readDay1Evening?.title.includes('6'));
    assert.equal(readDay2Evening?.effectiveStreak, 0);
    assert.equal(readDay2Evening?.title.includes('6'), false);
  });

  it('produces deterministic signatures and rotates copy across consecutive days', () => {
    const now = new Date(2026, 11, 22, 9, 0, 0);
    const planA = buildFosiNotificationPlan({ now, hasReadToday: false, currentStreak: 0 });
    const planB = buildFosiNotificationPlan({ now, hasReadToday: false, currentStreak: 0 });

    assert.equal(
      buildFosiNotificationPlanSignature(planA),
      buildFosiNotificationPlanSignature(planB)
    );

    const day0Afternoon = planA.find((i) => i.slotDateIso === '2026-12-22' && i.hour === 13);
    const day1Afternoon = planA.find((i) => i.slotDateIso === '2026-12-23' && i.hour === 13);
    assert.notEqual(day0Afternoon?.title, day1Afternoon?.title);

    const testCopy = buildFosiTestNotificationCopy('completed', 3, now);
    assert.ok(testCopy.title.includes('Fósi'));
  });

  it('returns an empty plan instead of throwing when given an invalid Date', () => {
    const plan = buildFosiNotificationPlan({
      now: new Date('invalid'),
      hasReadToday: false,
      currentStreak: 3,
    });
    assert.deepEqual(plan, []);
  });
});
