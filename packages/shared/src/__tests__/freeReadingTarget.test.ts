import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { computeNextFreeReadingTarget } from '../utils/freeReadingTarget';

describe('computeNextFreeReadingTarget', () => {
  it('falls back to Salmos 23 when there is no previous free reading', () => {
    const target = computeNextFreeReadingTarget(null);
    assert.equal(target.book.code, 'PSA');
    assert.equal(target.chapter, 23);
  });

  it('falls back to Salmos 23 when the book code is unknown', () => {
    const target = computeNextFreeReadingTarget({ book_code: 'UNKNOWN', chapter: 5 });
    assert.equal(target.book.code, 'PSA');
    assert.equal(target.chapter, 23);
  });

  it('advances to the next chapter within the same book', () => {
    const target = computeNextFreeReadingTarget({ book_code: 'EZR', chapter: 2 });
    assert.equal(target.book.code, 'EZR');
    assert.equal(target.chapter, 3);
  });

  it('advances to chapter 1 of the next canonical book after finishing a book', () => {
    const target = computeNextFreeReadingTarget({ book_code: 'EZR', chapter: 10 });
    assert.equal(target.book.code, 'NEH');
    assert.equal(target.chapter, 1);
  });

  it('stays on Apocalipsis 22 after finishing the last chapter of the Bible', () => {
    const target = computeNextFreeReadingTarget({ book_code: 'REV', chapter: 22 });
    assert.equal(target.book.code, 'REV');
    assert.equal(target.chapter, 22);
  });
});
