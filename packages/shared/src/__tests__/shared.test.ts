import test from 'node:test';
import assert from 'node:assert/strict';

import {
  applyPendingDailyLogMutations,
  applyPendingPrayerMutations,
  applyPendingSoapNoteMutations,
  buildBookChaptersGrid,
  buildCalendarDaySummaries,
  buildChapterSequenceFromSelection,
  buildEncouragementMessage,
  buildExportFilename,
  buildJournalHtml,
  buildJournalMarkdown,
  buildMemberBookBreakdowns,
  calculateActiveStreakStatus,
  calculateCanonOverview,
  calculateCanonPaceProjection,
  calculateCanonProgress,
  calculateGroupPastoralMetrics,
  calculateMonthlySummary,
  calculatePastoralDashboardOverview,
  calculatePlanProgress,
  calculatePlanScheduleStatus,
  collectChapterReadVerses,
  collectPendingEntityIds,
  diffCalendarDays,
  ENCOURAGEMENT_MAX_LENGTH,
  enqueueAndCoalesceMutation,
  evaluateChapterCompletionFast,
  evaluateChapterVerseCoverage,
  expandPlanPortionChapters,
  filterAndSortPrayers,
  filterExportDataset,
  formatReminderTime,
  generatePlanDaysFromSelection,
  getAdjacentChapter,
  getMonthGrid,
  getPeerEncouragementPresets,
  groupBooksByTestamentAndSection,
  groupConsecutiveVerseRanges,
  isGraceCatchUpLog,
  mapGroupEncouragementRow,
  mapGroupFriendActivityRow,
  mapPastoralSummaryRow,
  mergeGeneratedDays,
  normalizeVerseRange,
  parseBiblePassageString,
  parseBollsChapterResponse,
  parseHelloAoChapterResponse,
  parseIsoDateParts,
  parsePlanImportCsv,
  parsePlanImportJson,
  resolveExportDateRange,
  resolveReadableTranslation,
  sanitizeBollsVerseHtml,
  serializePlanToCsv,
  shiftReminderTime,
  summarizePlanDraft,
  toLocalDateStringFromIsoOrTimestamp,
  validatePlanDraft,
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

test('offline: coalescing assigns incoming queueId, isolates userId, and sorts mixed ISO timestamps', () => {
  const baseCreate: OfflineQueueItem = {
    queueId: 'q-old',
    userId: 'u-1',
    entityId: 'note-1',
    createdAt: '2026-03-10T10:00:00.000Z',
    attempts: 0,
    status: 'pending',
    lastError: null,
    type: 'SOAP_NOTE_CREATE',
    payload: {
      note: {
        id: 'note-1',
        user_id: 'u-1',
        note_date: '2026-03-10',
        observation: 'v1',
        tags: [],
        is_favorite: false,
        created_at: '2026-03-10T10:00:00.000Z',
        updated_at: '2026-03-10T10:00:00.000Z',
      },
    },
  };

  // Same entityId for another user must NOT coalesce
  const otherUserUpdate: OfflineQueueItem = {
    queueId: 'q-other',
    userId: 'u-2',
    entityId: 'note-1',
    createdAt: '2026-03-10T10:01:00.000Z',
    attempts: 0,
    status: 'pending',
    lastError: null,
    type: 'SOAP_NOTE_UPDATE',
    payload: {
      noteId: 'note-1',
      updates: { observation: 'other', updated_at: '2026-03-10T10:01:00.000Z' },
    },
  };
  const isolated = enqueueAndCoalesceMutation([baseCreate], otherUserUpdate);
  assert.equal(isolated.length, 2);
  assert.deepEqual(Array.from(collectPendingEntityIds(isolated, 'u-1')), ['note-1']);
  assert.deepEqual(Array.from(collectPendingEntityIds(isolated, 'u-3')), []);

  // Same user edit must replace queueId so in-flight removeQueueItem('q-old') does not drop v2
  const sameUserUpdate: OfflineQueueItem = {
    ...otherUserUpdate,
    queueId: 'q-new',
    userId: 'u-1',
    payload: {
      noteId: 'note-1',
      updates: { observation: 'v2', updated_at: '2026-03-10T10:02:00.000Z' },
    },
  };
  const merged = enqueueAndCoalesceMutation([baseCreate], sameUserUpdate);
  assert.equal(merged.length, 1);
  assert.equal(merged[0].queueId, 'q-new');

  // Mixed ISO offsets sort chronologically (14:00-05:00 = 19:00Z is newer than 15:00Z)
  const sorted = applyPendingDailyLogMutations(
    [
      makeLog({ id: 'older', created_at: '2026-03-10T15:00:00.000Z' }),
      makeLog({ id: 'newer', created_at: '2026-03-10T14:00:00-05:00' }),
    ],
    []
  );
  assert.equal(sorted[0].id, 'newer');
});

test('planCms: CSV spaces before quotes, unclosed quotes, inverted single_book, 365-day generator & validation', () => {
  const spacedCsv = parsePlanImportCsv(
    'day_number,book_code,start_chapter,end_chapter,devotional_title,memory_verse\n1,PRO,1,1, "Día 1, Gozo",Prov 1:7'
  );
  assert.equal(spacedCsv.errors.length, 0);
  assert.equal(spacedCsv.days[0].devotional_title, 'Día 1, Gozo');
  assert.equal(spacedCsv.days[0].memory_verse, 'Prov 1:7');

  const unclosed = parsePlanImportCsv('day_number,book_code,start_chapter,end_chapter,devotional_title\n1,PRO,1,1,"Sin cierre');
  assert.ok(unclosed.errors.some((e) => e.includes('comilla')));

  const inverted = buildChapterSequenceFromSelection({
    kind: 'single_book',
    bookCode: 'GEN',
    startChapter: 10,
    endChapter: 5,
  });
  assert.equal(inverted.length, 6);
  assert.equal(inverted[0].chapter, 5);
  assert.equal(inverted[5].chapter, 10);

  const wholeBible = generatePlanDaysFromSelection({
    scope: { kind: 'preset', presetId: 'whole_bible' },
    distributionMode: 'by_days',
    targetDays: 365,
    chaptersPerDay: 3,
  });
  assert.equal(wholeBible.length, 365);
  assert.equal(summarizePlanDraft(wholeBible).totalChapters, 1189);

  const mergedParallel = mergeGeneratedDays(
    [
      {
        id: 'day-uuid-1',
        tempId: 't1',
        day_number: 1,
        devotional_title: 'Existente',
        devotional_text: '',
        memory_verse: '',
        portions: [
          {
            id: 'por-uuid-1',
            tempId: 'p1',
            book_code: 'GEN',
            start_chapter: 1,
            end_chapter: 1,
            start_verse: null,
            end_verse: null,
          },
        ],
      },
    ],
    [wholeBible[0]],
    'combine_parallel'
  );
  assert.equal(mergedParallel[0].id, 'day-uuid-1');
  assert.equal(mergedParallel[0].portions[0].id, 'por-uuid-1');
  assert.ok(mergedParallel[0].portions.length >= 2);

  const validationIssues = validatePlanDraft(
    {
      title: 'Test Plan',
      description: '',
      category: 'thematic',
      cover_image_url: 'javascript:alert(1)',
      is_published: true,
      is_official: true,
    },
    [
      {
        tempId: 'd1',
        day_number: 1,
        devotional_title: '',
        devotional_text: '',
        memory_verse: '',
        portions: [
          {
            tempId: 'p1',
            book_code: 'GEN',
            start_chapter: 1,
            end_chapter: 3,
            start_verse: 1,
            end_verse: 5,
          },
        ],
      },
    ],
    { forPublish: true }
  );
  assert.ok(validationIssues.some((i) => i.message.includes('URL de portada')));
  assert.ok(validationIssues.some((i) => i.message.includes('capítulo inicial y final son iguales')));
});

test('bibleReader: no double-decode of &amp;, poetic line breaks preserved, bounds & O(1) adjacent chapter', () => {
  const sanitized = sanitizeBollsVerseHtml('literal &amp;lt;tag&amp;gt; y &amp;aacute;');
  assert.equal(sanitized.text, 'literal &lt;tag&gt; y &aacute;');

  const tr = resolveReadableTranslation('NBV').translation;
  const parsedHelloAo = parseHelloAoChapterResponse(
    {
      chapter: {
        content: [
          { type: 'heading', content: ['Salmo de David'] },
          { type: 'verse', number: 1, content: ['Dijo «', { lineBreak: true }, 'Hola»'] },
        ],
      },
    },
    { translation: tr, bookCode: 'PSA', chapter: 23 }
  );
  assert.equal(parsedHelloAo.error, null);
  assert.equal(parsedHelloAo.content?.verses[0].text, 'Dijo «\nHola»');
  assert.equal(parsedHelloAo.content?.verses[0].heading, 'Salmo de David');

  const bollsBlocked = parseBollsChapterResponse(
    [{ pk: 1, verse: 1, text: 'Copyright Biblica, Inc. All rights reserved.' }],
    { translation: resolveReadableTranslation('RVR1960').translation, bookCode: 'GEN', chapter: 1 }
  );
  assert.ok(bollsBlocked.error?.includes('derechos editoriales'));

  assert.equal(getAdjacentChapter('GEN', 1, 'prev'), null);
  assert.equal(getAdjacentChapter('GEN', 100, 'prev'), null);
  assert.equal(getAdjacentChapter('GEN', -5, 'next'), null);
  assert.deepEqual(getAdjacentChapter('GEN', 50, 'next')?.bookCode, 'EXO');
  assert.equal(getAdjacentChapter('REV', 22, 'next'), null);
});

test('exportJournal: HTML XSS escaping, invalid todayIso fallback, filename sanitization & CRLF normalization', () => {
  const rangeInvalid = resolveExportDateRange({ periodPreset: 'last_30_days' }, 'bad-date');
  assert.ok(/^\d{4}-\d{2}-\d{2}$/.test(rangeInvalid.endDate ?? ''));
  assert.ok(/^\d{4}-\d{2}-\d{2}$/.test(rangeInvalid.startDate ?? ''));

  const janPrev = resolveExportDateRange({ periodPreset: 'previous_month' }, '2026-01-10');
  assert.equal(janPrev.startDate, '2025-12-01');
  assert.equal(janPrev.endDate, '2025-12-31');

  assert.equal(buildExportFilename('../../etc/passwd', 'pdf'), 'lumbrera-diario-etc-passwd.pdf');

  const dataset = filterExportDataset({
    notes: [
      {
        id: 'n-xss',
        user_id: 'u1',
        note_date: '2026-03-10',
        scripture: '<script>alert(1)</script>',
        observation: 'Line1\r\nLine2',
        application: 'App\r\nLine',
        prayer: 'Pray\r\nLine',
        tags: ['<b>tag</b>'],
        is_favorite: false,
        created_at: '2026-03-10T10:00:00.000Z',
        updated_at: '2026-03-10T10:00:00.000Z',
      },
    ],
    prayers: [],
    options: {
      periodPreset: 'all',
      includeSoapNotes: true,
      favoritesOnly: false,
      includePrayers: false,
      prayerStatusFilter: 'all',
    },
    userName: 'Ana <img src=x>',
    todayIso: '2026-03-10',
  });

  const md = buildJournalMarkdown(dataset);
  assert.ok(!md.includes('\r'));

  const html = buildJournalHtml(dataset);
  assert.ok(!html.includes('<script>'));
  assert.ok(!html.includes('<img src=x>'));
  assert.ok(html.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));
});

test('calendar, canon, prayer & pastoral: deduplication, 99% cap, re-read pace, passage punctuation & breakdowns', () => {
  // Same-day partial logs for same chapter do not double-count chapter total
  const daySummaries = buildCalendarDaySummaries({
    dates: ['2026-03-10'],
    todayIso: '2026-03-10',
    logs: [
      makeLog({ id: 'p1', book_code: 'PSA', chapter: 23, start_verse: 1, end_verse: 3 }),
      makeLog({ id: 'p2', book_code: 'PSA', chapter: 23, start_verse: 4, end_verse: 6 }),
    ],
    notes: [],
  });
  assert.equal(daySummaries['2026-03-10'].freeChaptersRead, 1);
  assert.equal(daySummaries['2026-03-10'].chaptersRead, 1);

  // Incomplete section caps at 99% instead of rounding 248/249 -> 100%
  const sections = groupBooksByTestamentAndSection([
    {
      code: 'EST',
      name: 'Ester',
      shortName: 'Est',
      testament: 'AT',
      section: 'Históricos',
      totalChapters: 249,
      completedChapters: 248,
      percentage: 99,
    },
  ]);
  assert.equal(sections[0].percentage, 99);

  // Re-reading a chapter by verses in 2026 after a 2024 full log counts as active pace
  const rereadPace = calculateCanonPaceProjection(
    [
      makeLog({ id: 'old', book_code: 'PSA', chapter: 23, log_date: '2024-01-01' }),
      makeLog({ id: 'r1', book_code: 'PSA', chapter: 23, start_verse: 1, end_verse: 3, log_date: '2026-03-08' }),
      makeLog({ id: 'r2', book_code: 'PSA', chapter: 23, start_verse: 4, end_verse: 6, log_date: '2026-03-09' }),
    ],
    1,
    '2026-03-10'
  );
  assert.equal(rereadPace.status, 'active');
  assert.equal(rereadPace.chaptersInWindow, 1);

  // parseBiblePassageString avoids endVerse === startVerse and handles trailing punctuation
  const clamped = parseBiblePassageString('Salmos 23:8-12');
  assert.equal(clamped?.startVerse, 6);
  assert.equal(clamped?.endVerse, null);

  const punctuated = parseBiblePassageString('Romanos 8:28.');
  assert.equal(punctuated?.book.code, 'ROM');
  assert.equal(punctuated?.chapter, 8);
  assert.equal(punctuated?.startVerse, 28);

  const multiVerse = parseBiblePassageString('Filipenses 4:6-7, 13');
  assert.equal(multiVerse?.book.code, 'PHP');
  assert.equal(multiVerse?.startVerse, 6);
  assert.equal(multiVerse?.endVerse, 7);

  // Reminder midnight wraparound
  assert.equal(shiftReminderTime('23:50', 15), '00:05');
  assert.equal(shiftReminderTime('00:05', -15), '23:50');

  // Prayer sorting handles mixed ISO offsets
  const prayersSorted = filterAndSortPrayers([
    {
      id: 'p-older',
      user_id: 'u1',
      title: 'Older',
      is_answered: false,
      created_at: '2026-03-10T15:00:00.000Z',
    },
    {
      id: 'p-newer',
      user_id: 'u1',
      title: 'Newer',
      is_answered: false,
      created_at: '2026-03-10T14:00:00-05:00',
    },
  ]);
  assert.equal(prayersSorted[0].id, 'p-newer');

  // Member book breakdown distinguishes partial verses from full chapters
  const breakdowns = buildMemberBookBreakdowns([
    makeLog({ id: 'part', book_code: 'PSA', chapter: 119, start_verse: 1, end_verse: 8 }),
    makeLog({ id: 'full', book_code: 'PSA', chapter: 23, start_verse: null, end_verse: null }),
  ]);
  assert.equal(breakdowns[0].bookCode, 'PSA');
  assert.equal(breakdowns[0].uniqueChaptersCount, 1);
  assert.equal(breakdowns[0].partialChaptersCount, 1);

  // Free reading Grace Catch-up: retroactive free logs count as grace_catchup
  const retroactiveFreeLog = makeLog({
    id: 'free-grace',
    book_code: 'GEN',
    chapter: 1,
    log_date: '2026-03-08',
    is_free_reading: true,
    created_at: '2026-03-10T15:00:00.000Z',
  });
  const sameDayFreeLog = makeLog({
    id: 'free-normal',
    book_code: 'GEN',
    chapter: 2,
    log_date: '2026-03-09',
    is_free_reading: true,
    created_at: '2026-03-09T15:00:00.000Z',
  });
  assert.equal(isGraceCatchUpLog(retroactiveFreeLog), true);
  assert.equal(isGraceCatchUpLog(sameDayFreeLog), false);

  const graceFreeSummaries = buildCalendarDaySummaries({
    dates: ['2026-03-08', '2026-03-09'],
    todayIso: '2026-03-10',
    logs: [retroactiveFreeLog, sameDayFreeLog],
    notes: [],
  });
  assert.equal(graceFreeSummaries['2026-03-08'].status, 'grace_catchup');
  assert.equal(graceFreeSummaries['2026-03-08'].graceCatchUpChaptersRead, 1);
  assert.equal(graceFreeSummaries['2026-03-09'].status, 'free_only');
  assert.equal(graceFreeSummaries['2026-03-09'].graceCatchUpChaptersRead, 0);
});

test('pastoral: group friends activity, encouragement mapping, streak fallback & warm presets', () => {
  const friend = mapGroupFriendActivityRow({
    user_id: 'u-2',
    full_name: '  María López ',
    is_leader: true,
    is_me: false,
    has_read_today: true,
    current_streak: '5',
    encouraged_by_me_today: false,
  });
  assert.equal(friend.fullName, 'María López');
  assert.equal(friend.isLeader, true);
  assert.equal(friend.hasReadToday, true);
  assert.equal(friend.currentStreak, 5);
  assert.equal(friend.encouragedByMeToday, false);

  const enc = mapGroupEncouragementRow({
    id: 'e-1',
    group_id: 'g-1',
    group_name: 'Grupo Tingo',
    sender_id: 'u-3',
    sender_name: '  ',
    message: '  ¡Ánimo hoy!  ',
    sent_date: '2026-12-14T00:00:00Z',
    created_at: '2026-12-14T10:00:00Z',
  });
  assert.equal(enc.senderName, 'Un compañero del grupo');
  assert.equal(enc.message, '¡Ánimo hoy!');
  assert.equal(enc.sentDate, '2026-12-14');

  // Backward-compatible fallback when RPC omits current_streak / has_read_today
  const legacySummary = mapPastoralSummaryRow(
    {
      user_id: 'u-4',
      full_name: 'Carlos',
      chapters_last_7_days: 3,
      chapters_last_30_days: 10,
      active_days_last_7_days: 3,
      last_reading_date: '2026-12-14',
      uses_free_reading: false,
    },
    '2026-12-14'
  );
  assert.equal(legacySummary.hasReadToday, true);
  assert.equal(legacySummary.currentStreak, 0);

  const streakPresets = getPeerEncouragementPresets({
    friendName: 'María López',
    hasReadToday: true,
    currentStreak: 5,
  });
  assert.equal(streakPresets.length, 3);
  assert.ok(streakPresets[0].text.includes('5 días'));
  assert.ok(
    getPeerEncouragementPresets({
      friendName: 'Carlos',
      hasReadToday: false,
      currentStreak: 0,
    })[0].text.includes('Carlos')
  );
});

test('regression: offline coalescing preserves prior keys when incoming update has undefined', () => {
  const q1 = enqueueAndCoalesceMutation([], {
    queueId: 'q-1',
    userId: 'u-1',
    entityId: 'u-1',
    createdAt: '2026-03-10T10:00:00.000Z',
    attempts: 0,
    status: 'pending',
    lastError: null,
    type: 'PROFILE_UPDATE',
    payload: { full_name: 'Ana María', avatar_url: 'https://example.com/a.png' },
  });
  const q2 = enqueueAndCoalesceMutation(q1, {
    queueId: 'q-2',
    userId: 'u-1',
    entityId: 'u-1',
    createdAt: '2026-03-10T10:01:00.000Z',
    attempts: 0,
    status: 'pending',
    lastError: null,
    type: 'PROFILE_UPDATE',
    payload: { full_name: undefined, preferred_translation: 'NTV' },
  });
  assert.equal(q2.length, 1);
  assert.equal(q2[0].type, 'PROFILE_UPDATE');
  if (q2[0].type === 'PROFILE_UPDATE') {
    assert.equal(q2[0].payload.full_name, 'Ana María');
    assert.equal(q2[0].payload.avatar_url, 'https://example.com/a.png');
    assert.equal(q2[0].payload.preferred_translation, 'NTV');
  }
});

test('regression: cross-chapter verse range, prototype entity lookup, reminder NaN, partial re-read & pastoral caps', () => {
  // Cross-chapter verse range must NOT swallow chapter 6 as endVerse
  const cross = parseBiblePassageString('Mateo 5:1-6:4');
  assert.equal(cross?.book.code, 'MAT');
  assert.equal(cross?.chapter, 5);
  assert.equal(cross?.startVerse, 1);
  assert.equal(cross?.endVerse, null);

  // Prototype keys in HTML entity decoder & CSV headers
  const sanitized = sanitizeBollsVerseHtml('Hola &constructor; y &toString;');
  assert.equal(sanitized.text, 'Hola &constructor; y &toString;');
  const csvRes = parsePlanImportCsv('constructor,day_number,book_code,start_chapter\nx,1,GEN,1');
  assert.equal(csvRes.errors.length, 0);
  assert.equal(csvRes.days.length, 1);

  // formatReminderTime rejects NaN and truncates floats
  assert.equal(formatReminderTime(Number.NaN, 0), '07:00');
  assert.equal(formatReminderTime(7, 30.8), '07:30');

  // Partial re-read in 2026 after partial completion in 2024 stays active in pace projection
  const paceLogs: DailyLog[] = [
    makeLog({ id: 'p1', book_code: 'PSA', chapter: 117, start_verse: 1, end_verse: 1, log_date: '2024-01-01' }),
    makeLog({ id: 'p2', book_code: 'PSA', chapter: 117, start_verse: 2, end_verse: 2, log_date: '2024-01-02' }),
    makeLog({ id: 'p3', book_code: 'PSA', chapter: 117, start_verse: 1, end_verse: 1, log_date: '2026-03-08' }),
    makeLog({ id: 'p4', book_code: 'PSA', chapter: 117, start_verse: 2, end_verse: 2, log_date: '2026-03-09' }),
  ];
  const pace = calculateCanonPaceProjection(paceLogs, 1, '2026-03-10');
  assert.equal(pace.status, 'active');

  // Future logs excluded when todayIso is passed to calculateCanonProgress & buildBookChaptersGrid
  const futureLog = makeLog({ id: 'fut', book_code: 'GEN', chapter: 1, log_date: '2026-03-20' });
  assert.equal(calculateCanonProgress([futureLog], '2026-03-10').totalChaptersCompleted, 0);
  const grid = buildBookChaptersGrid('GEN', [futureLog], '2026-03-10');
  assert.equal(grid[0].isRead, false);

  // Auto-generated encouragement always stays <= 280 chars even with long names/titles
  const longMsg = buildEncouragementMessage({
    memberName: 'María Guadalupe Fernández',
    groupName: 'Jóvenes Universitarios Zona Norte Central',
    daysSinceLastReading: 8,
    activePlanTitle: 'Evangelio de Marcos en 16 Días — Edición Especial Comunitaria',
    needsFollowUp: true,
  });
  assert.ok(longMsg.length <= ENCOURAGEMENT_MAX_LENGTH, `length was ${longMsg.length}`);

  // Dashboard overview computes mutually exclusive statusCounts
  const mInactiveRecent = mapPastoralSummaryRow(
    {
      user_id: 'u-inactive-5d',
      full_name: 'Pedro',
      chapters_last_7_days: 2,
      chapters_last_30_days: 2,
      active_days_last_7_days: 1,
      last_reading_date: '2026-03-05',
      uses_free_reading: true,
    },
    '2026-03-10'
  );
  const mNew = mapPastoralSummaryRow(
    {
      user_id: 'u-new',
      full_name: 'Lucía',
      joined_at: '2026-03-09T10:00:00Z',
      chapters_last_7_days: 0,
      chapters_last_30_days: 0,
      active_days_last_7_days: 0,
      last_reading_date: null,
      uses_free_reading: false,
    },
    '2026-03-10'
  );
  const gm = calculateGroupPastoralMetrics(
    { id: 'g-1', name: 'Grupo', inviteCode: 'ABC123', leaderName: 'Líder', activePlanTitle: null },
    [mInactiveRecent, mNew]
  );
  const ov = calculatePastoralDashboardOverview([gm]);
  assert.deepEqual(ov.statusCounts, { active: 0, moderate: 0, new_member: 1, inactive: 1 });
  assert.equal(
    ov.statusCounts.active + ov.statusCounts.moderate + ov.statusCounts.new_member + ov.statusCounts.inactive,
    ov.totalUniqueMembers
  );

  // buildMemberBookBreakdowns skips invalid book/chapter
  const bd = buildMemberBookBreakdowns([
    makeLog({ id: 'bad1', book_code: 'XXX', chapter: 1 }),
    makeLog({ id: 'bad2', book_code: 'GEN', chapter: 99 }),
    makeLog({ id: 'ok1', book_code: 'GEN', chapter: 1 }),
  ]);
  assert.equal(bd.length, 1);
  assert.equal(bd[0].bookCode, 'GEN');
});

test('coverage: normalizeVerseRange, calculatePlanScheduleStatus, calculateMonthlySummary & expandPlanPortionChapters', () => {
  assert.deepEqual(normalizeVerseRange(null, null, 6), {
    startVerse: null,
    endVerse: null,
    error: null,
  });
  assert.deepEqual(normalizeVerseRange(4, 2, 6), {
    startVerse: 2,
    endVerse: 4,
    error: null,
  });
  assert.ok(normalizeVerseRange(null, 3, 6).error);
  assert.ok(normalizeVerseRange(1, 9, 6).error);

  const expanded = expandPlanPortionChapters([
    { id: 'p-1', plan_day_id: 'd-1', book_code: 'GEN', start_chapter: 1, end_chapter: 3 },
  ]);
  assert.deepEqual(
    expanded.map((e) => e.chapter),
    [1, 2, 3]
  );

  const schedule = calculatePlanScheduleStatus('2026-03-01', 2, 10, '2026-03-05');
  assert.equal(schedule.expectedDay, 5);
  assert.equal(schedule.behindDays, 3);
  assert.equal(schedule.isBehind, true);

  const summaries = buildCalendarDaySummaries({
    dates: ['2026-03-01', '2026-03-02', '2026-03-03'],
    todayIso: '2026-03-03',
    logs: [makeLog({ id: 'm1', log_date: '2026-03-01' }), makeLog({ id: 'm2', log_date: '2026-03-03' })],
    notes: [],
  });
  const monthly = calculateMonthlySummary(
    2026,
    2,
    ['2026-03-01', '2026-03-02', '2026-03-03'],
    summaries,
    '2026-03-03'
  );
  assert.equal(monthly.activeDays, 2);
  assert.equal(monthly.consistencyPercentage, 67);
});
