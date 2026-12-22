import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  MASCOT_MOOD_META,
  MASCOT_MOOD_ORDER,
  MASCOT_NAME,
  getMascotMoodMeta,
  getNextMascotTransitionDate,
  hasReadingForDate,
  isMascotMood,
  resolveMascotMood,
  resolveMascotMoodAtDate,
} from '../utils/mascot';

describe('mascot (Fósi) state resolution', () => {
  it('exposes canonical name and 5 ordered moods with metadata', () => {
    assert.equal(MASCOT_NAME, 'Fósi');
    assert.deepEqual(MASCOT_MOOD_ORDER, [
      'morning',
      'afternoon',
      'evening',
      'late_night',
      'completed',
    ]);
    for (const mood of MASCOT_MOOD_ORDER) {
      assert.equal(isMascotMood(mood), true);
      const meta = getMascotMoodMeta(mood);
      assert.equal(meta.mood, mood);
      assert.ok(meta.androidAliasSuffix.startsWith('.FosiIcon'));
      assert.ok(meta.androidIconResourceName.startsWith('ic_launcher_fosi_'));
    }
    assert.equal(MASCOT_MOOD_META.morning.iosAlternateIconName, null);
    assert.equal(isMascotMood('unknown'), false);
  });

  it('resolves exact local hour boundaries when user has NOT read today', () => {
    assert.equal(resolveMascotMood({ hour: 0, hasReadToday: false }), 'morning');
    assert.equal(resolveMascotMood({ hour: 12, hasReadToday: false }), 'morning');
    assert.equal(resolveMascotMood({ hour: 13, hasReadToday: false }), 'afternoon');
    assert.equal(resolveMascotMood({ hour: 17, hasReadToday: false }), 'afternoon');
    assert.equal(resolveMascotMood({ hour: 18, hasReadToday: false }), 'evening');
    assert.equal(resolveMascotMood({ hour: 20, hasReadToday: false }), 'evening');
    assert.equal(resolveMascotMood({ hour: 21, hasReadToday: false }), 'late_night');
    assert.equal(resolveMascotMood({ hour: 23, hasReadToday: false }), 'late_night');
  });

  it('resolves completed at any hour when user HAS read today', () => {
    for (const hour of [0, 7, 13, 18, 21, 23]) {
      assert.equal(resolveMascotMood({ hour, hasReadToday: true }), 'completed');
    }
  });

  it('resolves mood from a Date instance at boundary minutes', () => {
    assert.equal(resolveMascotMoodAtDate(new Date(2026, 11, 21, 12, 59, 59), false), 'morning');
    assert.equal(resolveMascotMoodAtDate(new Date(2026, 11, 21, 13, 0, 0), false), 'afternoon');
    assert.equal(resolveMascotMoodAtDate(new Date(2026, 11, 21, 17, 59, 59), false), 'afternoon');
    assert.equal(resolveMascotMoodAtDate(new Date(2026, 11, 21, 18, 0, 0), false), 'evening');
    assert.equal(resolveMascotMoodAtDate(new Date(2026, 11, 21, 20, 59, 59), false), 'evening');
    assert.equal(resolveMascotMoodAtDate(new Date(2026, 11, 21, 21, 0, 0), false), 'late_night');
    assert.equal(resolveMascotMoodAtDate(new Date(2026, 11, 21, 23, 59, 59), true), 'completed');
  });

  it('computes the next local transition timestamp accurately across boundaries and year rollover', () => {
    const t1 = getNextMascotTransitionDate(new Date(2026, 11, 21, 9, 15, 0));
    assert.equal(t1.getFullYear(), 2026);
    assert.equal(t1.getMonth(), 11);
    assert.equal(t1.getDate(), 21);
    assert.equal(t1.getHours(), 13);
    assert.equal(t1.getMinutes(), 0);

    const t2 = getNextMascotTransitionDate(new Date(2026, 11, 21, 13, 0, 0));
    assert.equal(t2.getHours(), 18);

    const t3 = getNextMascotTransitionDate(new Date(2026, 11, 21, 19, 45, 0));
    assert.equal(t3.getHours(), 21);

    // Year rollover: Dec 31 22:30 -> Jan 1 00:00 next year
    const t4 = getNextMascotTransitionDate(new Date(2026, 11, 31, 22, 30, 0));
    assert.equal(t4.getFullYear(), 2027);
    assert.equal(t4.getMonth(), 0);
    assert.equal(t4.getDate(), 1);
    assert.equal(t4.getHours(), 0);
    assert.equal(t4.getMinutes(), 0);
  });

  it('detects whether logs include at least one reading for target date', () => {
    assert.equal(hasReadingForDate([], '2026-12-21'), false);
    assert.equal(hasReadingForDate([{ log_date: '2026-12-20' }], '2026-12-21'), false);
    assert.equal(
      hasReadingForDate([{ log_date: '2026-12-20' }, { log_date: '2026-12-21' }], '2026-12-21'),
      true
    );
  });
});
