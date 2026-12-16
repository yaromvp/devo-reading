import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { formatCompactDateLabel } from '../utils/calendar';

describe('formatCompactDateLabel', () => {
  it('formats standard ISO dates as "Weekday DD/Mes/YY"', () => {
    assert.equal(formatCompactDateLabel('2026-12-15'), 'Martes 15/Dic/26');
  });

  it('pads single-digit days with leading zero and capitalizes Spanish short month', () => {
    assert.equal(formatCompactDateLabel('2026-01-05'), 'Lunes 05/Ene/26');
  });

  it('returns the original input for invalid dates', () => {
    assert.equal(formatCompactDateLabel('invalid-date'), 'invalid-date');
  });
});
