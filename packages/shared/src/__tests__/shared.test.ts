import test from 'node:test';
import assert from 'node:assert/strict';

import {
  applyPendingDailyLogMutations,
  applyPendingPrayerMutations,
  applyPendingSoapNoteMutations,
  buildCalendarDaySummaries,
  buildJournalMarkdown,
  calculateActiveStreakStatus,
  calculateCanonOverview,
  calculateCanonPaceProjection,
  calculateGroupPastoralMetrics,
  calculatePastoralDashboardOverview,
  calculatePlanProgress,
  calculateReadingStreak,
  collectChapterReadVerses,
  diffCalendarDays,
  enqueueAndCoalesceMutation,
  evaluateChapterCompletionFast,
  evaluateChapterVerseCoverage,
  filterExportDataset,
  getMonthGrid,
  groupConsecutiveVerseRanges,
  mapPastoralSummaryRow,
  parseBiblePassageString,
  parseIsoDateParts,
  parsePlanImportCsv,
  parsePlanImportJson,
  sanitizeBollsVerseHtml,
  serializePlanToCsv,
  toLocalDateStringFromIsoOrTimestamp,
} from '../index';
import type { DailyLog, DevotionalNote, OfflineQueueItem, PrayerRequest } from '../index';

function makeLog(overrides: Partial<DailyLog> = {}): DailyLog {
  return {
    id: overrides.id ?? 'log-1',
    user_id: overrides.user_id ?? 'u-1',
    plan_id: overrides.plan_id ?? null,
    plan_portion_id: overrides.plan_portion_id ?? null,
    book_code: overrides.book_code ?? 'PSA',
    chapter: overrides.chapter ?? 23,
    start_verse: overrides.start_verse ?? null,
    end_verse: overrides.end_verse ?? null,
    log_date: overrides.log_date ?? '2026-03-10',
    is_free_reading: overrides.is_free_reading ?? true,
    created_at: overrides.created_at ?? '2026-03-10T12:00:00.000Z',
  };
}

test('calendar: parseIsoDateParts rejects impossible calendar dates and trailing junk', () => {
  assert.deepEqual(parseIsoDateParts('2026-03-15'), { year: 2026, month: 3, day: 15 });
  assert.equal(parseIsoDateParts('2026-02-29'), null);
  assert.equal(parseIsoDateParts('2024-02-29')?.day, 29);
  assert.equal(parseIsoDateParts('2026-02-31'), null);
  assert.equal(parseIsoDateParts('2026-03-15abc'), null);
  assert.equal(diffCalendarDays('2026-03-01', '2026-03-10'), 9);
});

test('calendar: getMonthGrid aligns Monday-Sunday and marks inCurrentMonth accurately', () => {
  const grid = getMonthGrid(2026, 2); // Marzo 2026 (1 Mar 2026 es domingo)
  assert.equal(grid.length % 7, 0);
  const inMonth = grid.filter((c) => c.inCurrentMonth);
  assert.equal(inMonth.length, 31);
  assert.equal(inMonth[0].date, '2026-03-01');
  assert.equal(inMonth[30].date, '2026-03-31');
});

test('calendar: toLocalDateStringFromIsoOrTimestamp preserves plain YYYY-MM-DD and parses timestamps', () => {
  assert.equal(toLocalDateStringFromIsoOrTimestamp('2026-03-15'), '2026-03-15');
  const parsed = toLocalDateStringFromIsoOrTimestamp('2026-03-15T12:00:00.000Z');
  assert.ok(parsed && /^\d{4}-\d{2}-\d{2}$/.test(parsed));
  assert.equal(toLocalDateStringFromIsoOrTimestamp('invalid'), null);
});

test('bible: partial verse coverage completes chapter accurately in O(K+V)', () => {
  const partialLogs = [
    makeLog({ id: '1', book_code: 'PSA', chapter: 23, start_verse: 1, end_verse: 3 }),
    makeLog({ id: '2', book_code: 'PSA', chapter: 23, start_verse: 3, end_verse: 6 }),
  ];

  const detailed = evaluateChapterVerseCoverage('PSA', 23, partialLogs);
  assert.equal(detailed?.isComplete, true);
  assert.equal(detailed?.completedViaParts, true);
  assert.equal(detailed?.coveredRangesSummary, '1–6');

  const fast = evaluateChapterCompletionFast('PSA', 23, partialLogs);
  assert.deepEqual(fast, { isComplete: true, completedViaFullLog: false });

  // Salmos 119 tiene 176 versículos
  const incompletePsa119 = evaluateChapterCompletionFast('PSA', 119, [
    makeLog({ book_code: 'PSA', chapter: 119, start_verse: 1, end_verse: 175 }),
  ]);
  assert.equal(incompletePsa119.isComplete, false);
});

test('progress: streak calculation ignores invalid/future dates and matches active status', () => {
  const dates = ['2026-03-07', '2026-03-08', '2026-03-09', '2026-03-10', '2026-02-31', '2026-03-20'];
  assert.equal(calculateReadingStreak(dates, 0, '2026-03-10'), 4);

  const status = calculateActiveStreakStatus(dates, '2026-03-10', 0);
  assert.equal(status.currentStreak, 4);
  assert.equal(status.bestStreak, 4);
  assert.equal(status.hasReadToday, true);
  assert.equal(status.lastReadingDate, '2026-03-10');

  // Racha rota hace 3 días (sin días de gracia)
  const broken = calculateActiveStreakStatus(['2026-03-01', '2026-03-02', '2026-03-03'], '2026-03-10', 0);
  assert.equal(broken.currentStreak, 0);
  assert.equal(broken.bestStreak, 3);
});

test('canon: calculateCanonOverview single-pass matches full + partial logs without double counting', () => {
  const logs: DailyLog[] = [
    makeLog({ id: 'a', book_code: 'PSA', chapter: 23, log_date: '2026-03-01', is_free_reading: false }),
    // Logs parciales del mismo capítulo NO deben duplicar el conteo ni el ritmo
    makeLog({ id: 'b', book_code: 'PSA', chapter: 23, start_verse: 1, end_verse: 6, log_date: '2026-03-02', is_free_reading: true }),
    // Capítulo completado únicamente por partes
    makeLog({ id: 'c', book_code: 'PSA', chapter: 117, start_verse: 1, end_verse: 1, log_date: '2026-03-03', is_free_reading: true }),
    makeLog({ id: 'd', book_code: 'PSA', chapter: 117, start_verse: 2, end_verse: 2, log_date: '2026-03-04', is_free_reading: true }),
  ];

  const overview = calculateCanonOverview(logs, '2026-03-10');
  assert.equal(overview.totalChaptersCompleted, 2);
  assert.equal(overview.uniquePlanChapters, 1);
  assert.equal(overview.uniqueFreeOnlyChapters, 1);

  const pace = calculateCanonPaceProjection(logs, overview.totalChaptersCompleted, '2026-03-10');
  assert.equal(pace.status, 'active');
  assert.equal(pace.chaptersInWindow, 2);
});

test('calendar: buildCalendarDaySummaries classifies completed, partial, free_only and missed', () => {
  const summaries = buildCalendarDaySummaries({
    dates: ['2026-03-08', '2026-03-09', '2026-03-10', '2026-03-11'],
    todayIso: '2026-03-10',
    logs: [
      makeLog({
        id: 'p1',
        book_code: 'PRO',
        chapter: 1,
        log_date: '2026-03-08',
        is_free_reading: false,
        plan_id: 'plan-1',
        plan_portion_id: 'por-1',
        created_at: '2026-03-08T10:00:00.000Z',
      }),
      makeLog({
        id: 'f1',
        book_code: 'PSA',
        chapter: 23,
        log_date: '2026-03-10',
        is_free_reading: true,
        created_at: '2026-03-10T10:00:00.000Z',
      }),
    ],
    notes: [],
    portionToPlanDayId: { 'por-1': 'day-1' },
    planDayRequirements: {
      'day-1': {
        planDayId: 'day-1',
        planId: 'plan-1',
        planTitle: 'Proverbios',
        dayNumber: 1,
        requiredChapterKeys: ['por-1:1', 'por-1:2'],
      },
    },
  });

  assert.equal(summaries['2026-03-08'].status, 'partial');
  assert.equal(summaries['2026-03-09'].status, 'missed');
  assert.equal(summaries['2026-03-10'].status, 'free_only');
  assert.equal(summaries['2026-03-11'].status, 'upcoming');
});

test('prayer: parseBiblePassageString resolves aliases, chapter ranges and trailing notes in O(1)', () => {
  const salmo = parseBiblePassageString('Salmo 23');
  assert.equal(salmo?.book.code, 'PSA');
  assert.equal(salmo?.chapter, 23);

  const cor = parseBiblePassageString('1 Corintios 13:4-8');
  assert.equal(cor?.book.code, '1CO');
  assert.equal(cor?.chapter, 13);
  assert.equal(cor?.startVerse, 4);
  assert.equal(cor?.endVerse, 8);

  const range = parseBiblePassageString('Mateo 5–7');
  assert.equal(range?.book.code, 'MAT');
  assert.equal(range?.chapter, 5);
  assert.equal(range?.startVerse, null);

  const withNote = parseBiblePassageString('Proverbio 3:5 - confiar en Dios');
  assert.equal(withNote?.book.code, 'PRO');
  assert.equal(withNote?.chapter, 3);
  assert.equal(withNote?.startVerse, 5);
});

test('plans: calculatePlanProgress never reports 100% when completedAt is null', () => {
  const inProgress = calculatePlanProgress(35, 31, null);
  assert.equal(inProgress.isCompleted, false);
  assert.ok(inProgress.percentage < 100);

  const completed = calculatePlanProgress(31, 31, '2026-03-31T10:00:00.000Z');
  assert.equal(completed.isCompleted, true);
  assert.equal(completed.percentage, 100);
});

test('offline: enqueueAndCoalesceMutation resets attempts on edit and cancels CREATE+DELETE', () => {
  const failedCreate: OfflineQueueItem = {
    queueId: 'q1',
    userId: 'u-1',
    entityId: 'note-1',
    createdAt: '2026-03-10T10:00:00.000Z',
    attempts: 3,
    status: 'failed',
    lastError: 'Temporary error',
    type: 'SOAP_NOTE_CREATE',
    payload: {
      note: {
        id: 'note-1',
        user_id: 'u-1',
        note_date: '2026-03-10',
        scripture: 'Salmos 23:1',
        observation: 'Inicial',
        tags: [],
        is_favorite: false,
        created_at: '2026-03-10T10:00:00.000Z',
        updated_at: '2026-03-10T10:00:00.000Z',
      },
    },
  };

  const updateIncoming: OfflineQueueItem = {
    queueId: 'q2',
    userId: 'u-1',
    entityId: 'note-1',
    createdAt: '2026-03-10T10:05:00.000Z',
    attempts: 0,
    status: 'pending',
    lastError: null,
    type: 'SOAP_NOTE_UPDATE',
    payload: {
      noteId: 'note-1',
      updates: { observation: 'Editado', updated_at: '2026-03-10T10:05:00.000Z' },
    },
  };

  const afterUpdate = enqueueAndCoalesceMutation([failedCreate], updateIncoming);
  assert.equal(afterUpdate.length, 1);
  assert.equal(afterUpdate[0].attempts, 0);
  assert.equal(afterUpdate[0].status, 'pending');

  const deleteIncoming: OfflineQueueItem = {
    queueId: 'q3',
    userId: 'u-1',
    entityId: 'note-1',
    createdAt: '2026-03-10T10:06:00.000Z',
    attempts: 0,
    status: 'pending',
    lastError: null,
    type: 'SOAP_NOTE_DELETE',
    payload: { noteId: 'note-1' },
  };

  const afterDelete = enqueueAndCoalesceMutation(afterUpdate, deleteIncoming);
  assert.equal(afterDelete.length, 0);

  // Overlay filters by userId when supplied
  const overlaidLogs = applyPendingDailyLogMutations([], [
    {
      queueId: 'q4',
      userId: 'other-user',
      entityId: 'log-x',
      createdAt: '2026-03-10T10:00:00.000Z',
      attempts: 0,
      status: 'pending',
      lastError: null,
      type: 'DAILY_LOG_CREATE_FREE',
      payload: { log: makeLog({ id: 'log-x', user_id: 'other-user' }) },
    },
  ], 'u-1');
  assert.equal(overlaidLogs.length, 0);
  assert.equal(applyPendingSoapNoteMutations([], afterUpdate, 'other-user').length, 0);
  assert.equal(applyPendingPrayerMutations([], [], 'u-1').length, 0);
});

test('pastoral: calculatePastoralDashboardOverview deduplicates multi-group members deterministically', () => {
  const newInGroupA = mapPastoralSummaryRow(
    {
      user_id: 'u-shared',
      full_name: 'Ana Pérez',
      joined_at: '2026-03-09T12:00:00.000Z',
      chapters_last_7_days: 0,
      chapters_last_30_days: 0,
      active_days_last_7_days: 0,
      last_reading_date: null,
      uses_free_reading: false,
    },
    '2026-03-10'
  );

  const inactiveInGroupB = mapPastoralSummaryRow(
    {
      user_id: 'u-shared',
      full_name: 'Ana Pérez',
      joined_at: '2026-01-01T12:00:00.000Z',
      chapters_last_7_days: 0,
      chapters_last_30_days: 0,
      active_days_last_7_days: 0,
      last_reading_date: null,
      uses_free_reading: false,
    },
    '2026-03-10'
  );

  const gA = calculateGroupPastoralMetrics(
    { id: 'g1', name: 'Grupo A', inviteCode: 'AAA111', leaderName: 'Líder', activePlanTitle: null },
    [newInGroupA]
  );
  const gB = calculateGroupPastoralMetrics(
    { id: 'g2', name: 'Grupo B', inviteCode: 'BBB222', leaderName: 'Líder', activePlanTitle: null },
    [inactiveInGroupB]
  );

  const overviewAB = calculatePastoralDashboardOverview([gA, gB]);
  const overviewBA = calculatePastoralDashboardOverview([gB, gA]);

  assert.equal(overviewAB.membersNeedingFollowUpCount, 1);
  assert.equal(overviewBA.membersNeedingFollowUpCount, 1);
  assert.equal(overviewAB.totalUniqueMembers, 1);
});

test('planCms: CSV formula neutralization and JSON duplicate/gap warnings', () => {
  const csv = serializePlanToCsv([
    {
      tempId: 'd1',
      day_number: 1,
      devotional_title: '=HYPERLINK("https://evil.example","Click")',
      devotional_text: '',
      memory_verse: '',
      portions: [
        {
          tempId: 'p1',
          book_code: 'PRO',
          start_chapter: 1,
          end_chapter: 1,
          start_verse: null,
          end_verse: null,
        },
      ],
    },
  ]);
  assert.ok(csv.includes("'=HYPERLINK"));

  const parsedCsv = parsePlanImportCsv('day_number,book_code,start_chapter,end_chapter\n1,PRO,1,1\n2,PRO,2,2');
  assert.equal(parsedCsv.errors.length, 0);
  assert.equal(parsedCsv.days.length, 2);

  const parsedJson = parsePlanImportJson(
    JSON.stringify({
      days: [
        { day_number: 1, portions: [{ book_code: 'PRO', start_chapter: 1, end_chapter: 1 }] },
        { day_number: 1, portions: [{ book_code: 'PRO', start_chapter: 2, end_chapter: 2 }] },
      ],
    })
  );
  assert.equal(parsedJson.days.length, 2);
  assert.ok(parsedJson.warnings.some((w) => w.includes('duplicados')));
});

test('exportJournal & bibleReader: timestamp normalization, markdown CRLF, safe entity decoding', () => {
  const notes: DevotionalNote[] = [
    {
      id: 'n1',
      user_id: 'u1',
      note_date: '2026-03-10',
      book_code: 'PSA',
      chapter: 23,
      scripture: 'Línea 1\r\nLínea 2',
      observation: 'Obs',
      tags: ['Fe'],
      is_favorite: true,
      created_at: '2026-03-10T10:00:00.000Z',
      updated_at: '2026-03-10T10:00:00.000Z',
    },
  ];
  const prayers: PrayerRequest[] = [
    {
      id: 'pr1',
      user_id: 'u1',
      title: 'Salud',
      details: 'Detalle 1\r\nDetalle 2',
      is_answered: true,
      answered_at: '2026-03-10T15:00:00.000Z',
      testimony: 'Contestada',
      created_at: '2026-03-01T15:00:00.000Z',
    },
  ];

  const dataset = filterExportDataset({
    notes,
    prayers,
    options: {
      periodPreset: 'this_month',
      includeSoapNotes: true,
      favoritesOnly: false,
      includePrayers: true,
      prayerStatusFilter: 'all',
    },
    todayIso: '2026-03-15',
    generatedAtIso: '2026-03-15T18:00:00-05:00',
  });

  const md = buildJournalMarkdown(dataset);
  assert.ok(!md.includes('\r'));
  assert.ok(md.includes('15 de marzo'));

  const sanitized = sanitizeBollsVerseHtml('En el principio&#99999999; cre&oacute; Dios &#xE1;guila');
  assert.equal(sanitized.text, 'En el principio creó Dios águila');
});

test('bible: groupConsecutiveVerseRanges splits non-contiguous verses and deduplicates', () => {
  assert.deepEqual(groupConsecutiveVerseRanges([]), []);
  assert.deepEqual(groupConsecutiveVerseRanges([16]), [{ startVerse: 16, endVerse: null }]);
  assert.deepEqual(groupConsecutiveVerseRanges([18, 16, 17, 16]), [
    { startVerse: 16, endVerse: 18 },
  ]);
  assert.deepEqual(groupConsecutiveVerseRanges([1, 2, 5, 6, 10, -1, 0]), [
    { startVerse: 1, endVerse: 2 },
    { startVerse: 5, endVerse: 6 },
    { startVerse: 10, endVerse: null },
  ]);
});

test('bible: collectChapterReadVerses tracks partial and full coverage accurately', () => {
  const partial = collectChapterReadVerses('PSA', 23, [
    makeLog({ id: '1', book_code: 'PSA', chapter: 23, start_verse: 1, end_verse: 2 }),
    makeLog({ id: '2', book_code: 'PSA', chapter: 23, start_verse: 5, end_verse: null }),
    makeLog({ id: '3', book_code: 'JHN', chapter: 3, start_verse: null, end_verse: null }),
  ]);
  assert.equal(partial.totalVerses, 6);
  assert.equal(partial.isFullChapterLogged, false);
  assert.equal(partial.isCompleteByCoverage, false);
  assert.deepEqual(Array.from(partial.coveredVerses).sort((a, b) => a - b), [1, 2, 5]);

  const completedByParts = collectChapterReadVerses('PSA', 117, [
    makeLog({ id: 'a', book_code: 'PSA', chapter: 117, start_verse: 1, end_verse: 1 }),
    makeLog({ id: 'b', book_code: 'PSA', chapter: 117, start_verse: 2, end_verse: 2 }),
  ]);
  assert.equal(completedByParts.isFullChapterLogged, false);
  assert.equal(completedByParts.isCompleteByCoverage, true);
  assert.equal(completedByParts.coveredVerses.size, 2);

  const full = collectChapterReadVerses('PSA', 23, [
    makeLog({ id: 'f', book_code: 'PSA', chapter: 23, start_verse: null, end_verse: null }),
  ]);
  assert.equal(full.isFullChapterLogged, true);
  assert.equal(full.isCompleteByCoverage, true);
  assert.equal(full.coveredVerses.size, 6);
});
