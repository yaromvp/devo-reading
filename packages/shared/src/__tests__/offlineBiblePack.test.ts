import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { getBibleTranslationOption } from '../utils/bibleReader';
import {
  buildOfflinePackFromBollsBulk,
  buildOfflinePackFromHelloAoComplete,
  extractChapterFromOfflinePack,
  getBulkDownloadUrlForTranslation,
} from '../utils/offlineBiblePack';

describe('offlineBiblePack', () => {
  it('builds bulk download URLs for Bolls and HelloAO translations', () => {
    const rvr = getBibleTranslationOption('RVR1960')!;
    const rv09 = getBibleTranslationOption('RV1909')!;
    assert.equal(
      getBulkDownloadUrlForTranslation(rvr),
      'https://bolls.life/static/translations/RV1960.json'
    );
    assert.equal(
      getBulkDownloadUrlForTranslation(rv09),
      'https://bible.helloao.org/api/spa_r09/complete.json'
    );
  });

  it('converts Bolls bulk verses into compact OfflineBiblePack and extracts chapters', () => {
    const rvr = getBibleTranslationOption('RVR1960')!;
    const { pack, error } = buildOfflinePackFromBollsBulk(
      [
        { book: 1, chapter: 1, verse: 2, text: 'Y la tierra estaba desordenada.' },
        {
          book: 1,
          chapter: 1,
          verse: 1,
          text: "<p align='center'><b>La creación</b></p>En el principio creó Dios los cielos y la tierra.",
        },
      ],
      rvr
    );

    assert.equal(error, null);
    assert.ok(pack);
    const chapter = extractChapterFromOfflinePack(pack, rvr, 'GEN', 1);
    assert.ok(chapter);
    assert.equal(chapter.verses.length, 2);
    assert.equal(chapter.verses[0].number, 1);
    assert.equal(chapter.verses[0].heading, 'La creación');
    assert.equal(chapter.verses[0].text, 'En el principio creó Dios los cielos y la tierra.');
    assert.equal(chapter.verses[1].number, 2);
    assert.equal(chapter.verses[1].heading, null);
  });

  it('converts HelloAO complete.json into compact OfflineBiblePack and extracts chapters', () => {
    const rv09 = getBibleTranslationOption('RV1909')!;
    const { pack, error } = buildOfflinePackFromHelloAoComplete(
      {
        books: [
          {
            id: 'PSA',
            chapters: [
              {
                chapter: {
                  number: 23,
                  content: [
                    { type: 'heading', content: ['Jehová es mi pastor'] },
                    { type: 'verse', number: 1, content: ['Jehová es mi pastor; nada me faltará.'] },
                  ],
                },
              },
            ],
          },
        ],
      },
      rv09
    );

    assert.equal(error, null);
    assert.ok(pack);
    const chapter = extractChapterFromOfflinePack(pack, rv09, 'PSA', 23);
    assert.ok(chapter);
    assert.equal(chapter.verses.length, 1);
    assert.equal(chapter.verses[0].heading, 'Jehová es mi pastor');
    assert.equal(chapter.verses[0].text, 'Jehová es mi pastor; nada me faltará.');

    const rvr = getBibleTranslationOption('RVR1960')!;
    assert.equal(extractChapterFromOfflinePack(pack, rvr, 'PSA', 23), null);
  });
});
