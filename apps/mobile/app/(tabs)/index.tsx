import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import {
  BIBLE_BOOK_MAP,
  BIBLE_BOOKS,
  buildDailyLogSignature,
  buildPlanChapterKey,
  calculateActiveStreakStatus,
  expandPlanPortionChapters,
  formatChapterNumbersSummary,
  formatCompactDateLabel,
  formatDailyLogLabel,
  formatVerseRangeSuffix,
  getChapterVerseCount,
  getLocalDateString,
  normalizeVerseRange,
  type ActivePlanDailyState,
  type BibleBook,
  type DailyLog,
  type DevotionalNote,
  type GroupEncouragementItem,
  type PlanPortionChapterItem,
} from '@reading-devo/shared';
import {
  ActivePlanCard,
  type PlanDailyFeedback,
  type PlanUndoAdvanceInfo,
} from '@/components/daily/ActivePlanCard';
import { BookPickerModal } from '@/components/daily/BookPickerModal';
import {
  ChapterSelector,
  type ReadingFeedback,
} from '@/components/daily/ChapterSelector';
import { DailyHeroCard } from '@/components/daily/DailyHeroCard';
import { ReceivedEncouragementsBanner } from '@/components/daily/ReceivedEncouragementsBanner';
import { RecentNotesModal } from '@/components/daily/RecentNotesModal';
import {
  SoapGuidedModal,
  type SoapFeedback,
  type SoapStepKey,
} from '@/components/daily/SoapGuidedModal';
import { SoapSummaryCard } from '@/components/daily/SoapSummaryCard';
import { TodayReadingsList } from '@/components/daily/TodayReadingsList';
import { JournalExportModal } from '@/components/export/JournalExportModal';
import { OfflineStatusBanner } from '@/components/offline/OfflineStatusBanner';
import { ProfileHeaderButton } from '@/components/profile/ProfileHeaderButton';
import { StreakPill } from '@/components/ui/StreakPill';
import { ThemeToggleButton } from '@/components/ui/ThemeToggleButton';
import { useAuth } from '@/context/AuthContext';
import { useOffline } from '@/context/OfflineContext';
import { useTheme, useThemedStyles } from '@/context/ThemeContext';
import { fetchUserReadingDatesForStreak } from '@/services/calendarService';
import {
  fetchMyUnreadEncouragements,
  markGroupEncouragementsRead,
} from '@/services/groupService';
import {
  completePlanChapter,
  fetchActivePlansWithCurrentDay,
  reconcileEnrollmentAfterPlanLogRemoval,
  revertPlanDayAdvance,
  uncompletePlanChapter,
} from '@/services/planService';
import {
  computeNextFreeReadingTarget,
  deleteDailyLog,
  deleteDevotionalNote,
  fetchChapterVerseCoverage,
  fetchDailyLogsByDate,
  fetchLatestFreeReadingLog,
  fetchRecentDevotionalNotes,
  logFreeReadingRange,
  saveDevotionalNote,
  updateDevotionalNote,
} from '@/services/readingService';
import type { ThemeColors } from '@/theme/colors';
import { Fonts } from '@/theme/typography';

const DEFAULT_BOOK = BIBLE_BOOKS[18]; // Salmos

function parsePositiveInt(value: string): number | null {
  const cleaned = value.replace(/[^0-9]/g, '');
  if (!cleaned) return null;
  const num = Number.parseInt(cleaned, 10);
  return Number.isFinite(num) && num > 0 ? num : null;
}

/**
 * Vista Diaria (Hoy):
 * - Modo Mi Plan Diario (`user_reading_plans` + `plan_days` + `plan_portions` -> `daily_logs` con `is_free_reading = false`).
 * - Modo Lectura Libre (`daily_logs` con `is_free_reading = true`).
 * - Diario Devocional privado SOAP (`devotional_notes`) + historial rápido reciente.
 */
export default function DailyScreen() {
  const { user, profile } = useAuth();
  const { pendingEntityIds, syncVersion } = useOffline();
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const router = useRouter();
  const params = useLocalSearchParams<{
    mode?: string;
    planId?: string;
    prefillSoapBook?: string;
    prefillSoapChapter?: string;
    prefillSoapScripture?: string;
    prefillSoapTs?: string;
  }>();
  const scrollViewRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const soapSectionYRef = useRef<number>(0);
  const hasUserSelectedModeRef = useRef(false);
  const hasUserPickedFreePassageRef = useRef(false);
  const hasLoadedOnceRef = useRef(false);
  const requestSeqRef = useRef(0);
  const consumedSoapPrefillRef = useRef<string | null>(null);
  const [exportModalVisible, setExportModalVisible] = useState(false);
  const [soapModalVisible, setSoapModalVisible] = useState(false);
  const [soapInitialStep, setSoapInitialStep] = useState<SoapStepKey>('S');
  const [recentNotesModalVisible, setRecentNotesModalVisible] = useState(false);
  const [streakDays, setStreakDays] = useState<number>(0);

  const [mode, setMode] = useState<'plan' | 'free'>('free');

  // Estado de Planes Activos (M03)
  const [activePlans, setActivePlans] = useState<ActivePlanDailyState[]>([]);
  const [selectedPlanId, setSelectedPlanId] = useState<string | null>(null);
  const [busyPlanChapterKey, setBusyPlanChapterKey] = useState<string | null>(null);
  const [undoingPlanAdvance, setUndoingPlanAdvance] = useState(false);
  const [planFeedback, setPlanFeedback] = useState<PlanDailyFeedback | null>(null);

  // Estado de Lectura Libre
  const [selectedBook, setSelectedBook] = useState<BibleBook>(DEFAULT_BOOK);
  const [startChapter, setStartChapter] = useState<number>(23);
  const [endChapter, setEndChapter] = useState<number | null>(null);
  const [startVerse, setStartVerse] = useState<number | null>(null);
  const [endVerse, setEndVerse] = useState<number | null>(null);
  const [bookPickerTarget, setBookPickerTarget] = useState<'reading' | 'soap' | null>(null);

  // Datos reales desde Supabase
  const [todayLogs, setTodayLogs] = useState<DailyLog[]>([]);
  const [recentNotes, setRecentNotes] = useState<DevotionalNote[]>([]);
  const [loadingData, setLoadingData] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [savingReading, setSavingReading] = useState(false);
  const [deletingLogId, setDeletingLogId] = useState<string | null>(null);
  const [readingFeedback, setReadingFeedback] = useState<ReadingFeedback | null>(null);

  // Estado del Diario SOAP
  const [editingNote, setEditingNote] = useState<DevotionalNote | null>(null);
  const [linkedBook, setLinkedBook] = useState<BibleBook | null>(null);
  const [linkedChapter, setLinkedChapter] = useState('');
  const [scripture, setScripture] = useState('');
  const [observation, setObservation] = useState('');
  const [application, setApplication] = useState('');
  const [prayer, setPrayer] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const [isFavorite, setIsFavorite] = useState(false);
  const [savingSoap, setSavingSoap] = useState(false);
  const [soapFeedback, setSoapFeedback] = useState<SoapFeedback | null>(null);
  const [busyNoteId, setBusyNoteId] = useState<string | null>(null);
  const [unreadEncouragements, setUnreadEncouragements] = useState<GroupEncouragementItem[]>([]);

  const userId = user?.id ?? null;

  // Respetar parámetros de navegación al llegar desde la pestaña Planes o Detalle del Plan
  useEffect(() => {
    const paramMode = Array.isArray(params.mode) ? params.mode[0] : params.mode;
    const paramPlanId = Array.isArray(params.planId) ? params.planId[0] : params.planId;

    if (paramMode === 'plan' || paramMode === 'free') {
      hasUserSelectedModeRef.current = true;
      setMode(paramMode);
    }

    if (paramPlanId) {
      setSelectedPlanId(paramPlanId);
    }
  }, [params.mode, params.planId]);

  // Precargar cita bíblica en el Diario SOAP al regresar desde el Lector Bíblico ("Citar en SOAP")
  useEffect(() => {
    const rawTs = Array.isArray(params.prefillSoapTs)
      ? params.prefillSoapTs[0]
      : params.prefillSoapTs;
    const rawBook = Array.isArray(params.prefillSoapBook)
      ? params.prefillSoapBook[0]
      : params.prefillSoapBook;
    const rawChapter = Array.isArray(params.prefillSoapChapter)
      ? params.prefillSoapChapter[0]
      : params.prefillSoapChapter;
    const rawScripture = Array.isArray(params.prefillSoapScripture)
      ? params.prefillSoapScripture[0]
      : params.prefillSoapScripture;

    if (!rawScripture && !rawBook) return;
    const key = `${rawTs ?? ''}|${rawBook ?? ''}|${rawChapter ?? ''}|${rawScripture ?? ''}`;
    if (consumedSoapPrefillRef.current === key) return;
    consumedSoapPrefillRef.current = key;

    if (rawBook) {
      const book = BIBLE_BOOK_MAP.get(rawBook.toUpperCase());
      if (book) {
        setLinkedBook(book);
        if (rawChapter) {
          setLinkedChapter(rawChapter);
        }
      }
    }

    if (rawScripture) {
      setScripture((prev) => (prev.trim() ? `${prev.trim()}\n${rawScripture}` : rawScripture));
    }

    setSoapFeedback(null);
    setSoapInitialStep('S');
    setSoapModalVisible(true);
    return undefined;
  }, [
    params.prefillSoapBook,
    params.prefillSoapChapter,
    params.prefillSoapScripture,
    params.prefillSoapTs,
  ]);

  const loadDailyData = useCallback(
    async (isRefresh = false, silent = false) => {
      if (!userId) {
        requestSeqRef.current += 1;
        setTodayLogs([]);
        setRecentNotes([]);
        setActivePlans([]);
        setLoadingData(false);
        setRefreshing(false);
        return;
      }

      const seq = ++requestSeqRef.current;

      if (isRefresh) {
        setRefreshing(true);
      } else if (!silent) {
        setLoadingData(true);
      }

      try {
        const todayDate = getLocalDateString();
        const [logsRes, notesRes, plansRes, streakDatesRes, encouragementsRes, latestFreeRes] =
          await Promise.all([
            fetchDailyLogsByDate(userId, todayDate),
            fetchRecentDevotionalNotes(userId, 15),
            fetchActivePlansWithCurrentDay(userId),
            fetchUserReadingDatesForStreak(userId),
            fetchMyUnreadEncouragements(10),
            fetchLatestFreeReadingLog(userId),
          ]);

        if (seq !== requestSeqRef.current) return;

        if (!latestFreeRes.error && !hasUserPickedFreePassageRef.current) {
          const nextTarget = computeNextFreeReadingTarget(latestFreeRes.data);
          setSelectedBook(nextTarget.book);
          setStartChapter(nextTarget.chapter);
          setEndChapter(null);
          setStartVerse(null);
          setEndVerse(null);
        }

        if (!encouragementsRes.error) {
          setUnreadEncouragements(encouragementsRes.data);
        }

        if (!streakDatesRes.error) {
          const streakStatus = calculateActiveStreakStatus(streakDatesRes.dates, todayDate);
          setStreakDays(streakStatus.currentStreak);
        }

        if (logsRes.error) {
          setReadingFeedback({
            type: 'error',
            text: `No se pudieron cargar tus lecturas de hoy: ${logsRes.error.message}`,
          });
        } else {
          setTodayLogs(logsRes.data ?? []);
        }

        if (notesRes.error) {
          setSoapFeedback({
            type: 'error',
            text: `No se pudo cargar tu historial de notas: ${notesRes.error.message}`,
          });
        } else {
          setRecentNotes(notesRes.data ?? []);
        }

        if (plansRes.error) {
          setPlanFeedback({
            type: 'error',
            text: `No se pudieron cargar tus planes activos: ${plansRes.error}`,
          });
        } else {
          setActivePlans(plansRes.data);
          setSelectedPlanId((current) => {
            if (current && plansRes.data.some((item) => item.plan.id === current)) {
              return current;
            }
            return plansRes.data[0]?.plan.id ?? null;
          });

          if (!hasUserSelectedModeRef.current && plansRes.data.length > 0) {
            setMode('plan');
          }
        }
      } finally {
        if (seq === requestSeqRef.current) {
          hasLoadedOnceRef.current = true;
          setLoadingData(false);
          setRefreshing(false);
        }
      }
    },
    [userId]
  );

  useFocusEffect(
    useCallback(() => {
      void loadDailyData(false, hasLoadedOnceRef.current);
    }, [loadDailyData])
  );

  useEffect(() => {
    if (syncVersion > 0) {
      void loadDailyData(false, true);
    }
  }, [loadDailyData, syncVersion]);

  const readChaptersForSelectedBook = useMemo(() => {
    const set = new Set<number>();
    for (const log of todayLogs) {
      if (log.book_code === selectedBook.code) {
        set.add(log.chapter);
      }
    }
    return set;
  }, [selectedBook.code, todayLogs]);

  const readSignaturesToday = useMemo(() => {
    const set = new Set<string>();
    for (const log of todayLogs) {
      set.add(
        buildDailyLogSignature(log.book_code, log.chapter, log.start_verse, log.end_verse)
      );
    }
    return set;
  }, [todayLogs]);

  const todayReadBookCodes = useMemo(() => {
    const seen = new Set<string>();
    const codes: string[] = [];
    for (const log of todayLogs) {
      if (!seen.has(log.book_code)) {
        seen.add(log.book_code);
        codes.push(log.book_code);
      }
    }
    return codes;
  }, [todayLogs]);

  const currentReadingChapterNumber = useMemo(
    () => Math.min(selectedBook.chapters, Math.max(1, startChapter)),
    [selectedBook.chapters, startChapter]
  );

  const currentPlanSuggestion = useMemo(() => {
    const currentPlan =
      activePlans.find((item) => item.plan.id === selectedPlanId) ?? activePlans[0] ?? null;
    if (!currentPlan?.currentDayData) return null;
    const firstItem = expandPlanPortionChapters(currentPlan.currentDayData.plan_portions)[0];
    if (!firstItem) return null;
    const book = BIBLE_BOOK_MAP.get(firstItem.bookCode);
    if (!book) return null;
    return { book, chapter: firstItem.chapter };
  }, [activePlans, selectedPlanId]);

  const soapSuggestedBook =
    mode === 'plan' && currentPlanSuggestion ? currentPlanSuggestion.book : selectedBook;
  const soapSuggestedChapter =
    mode === 'plan' && currentPlanSuggestion
      ? currentPlanSuggestion.chapter
      : currentReadingChapterNumber;

  async function refreshActivePlansOnly(preferredPlanId?: string | null) {
    if (!userId) return;
    const plansRes = await fetchActivePlansWithCurrentDay(userId);
    if (!plansRes.error) {
      setActivePlans(plansRes.data);
      setSelectedPlanId((current) => {
        const target = preferredPlanId ?? current;
        if (target && plansRes.data.some((item) => item.plan.id === target)) {
          return target;
        }
        return plansRes.data[0]?.plan.id ?? null;
      });
    }
  }

  async function handleTogglePlanChapter(
    planState: ActivePlanDailyState,
    item: PlanPortionChapterItem,
    existingLog?: DailyLog
  ) {
    if (!userId) return;
    const busyKey = `${planState.plan.id}:${item.key}`;
    setBusyPlanChapterKey(busyKey);
    setPlanFeedback(null);

    if (existingLog) {
      const { error, queuedOffline } = await uncompletePlanChapter(userId, existingLog.id, existingLog);
      setBusyPlanChapterKey(null);

      if (error) {
        setPlanFeedback({
          type: 'error',
          text: `No se pudo desmarcar ${item.label}: ${error}`,
        });
        return;
      }

      setTodayLogs((prev) => prev.filter((row) => row.id !== existingLog.id));
      setActivePlans((prev) =>
        prev.map((entry) => {
          if (entry.plan.id !== planState.plan.id) return entry;
          const nextMap = { ...entry.completedLogsByKey };
          delete nextMap[item.key];
          return { ...entry, completedLogsByKey: nextMap };
        })
      );
      if (queuedOffline) {
        setPlanFeedback({
          type: 'info',
          text: `${item.label} desmarcado sin conexión. Se sincronizará al reconectar.`,
        });
      }
      return;
    }

    const result = await completePlanChapter({
      userId,
      enrollment: planState.enrollment,
      plan: planState.plan,
      currentDayPortions: planState.currentDayData?.plan_portions ?? [],
      portionId: item.portionId,
      bookCode: item.bookCode,
      chapter: item.chapter,
      completedKeysBefore: Object.keys(planState.completedLogsByKey),
      logDate: getLocalDateString(),
    });

    setBusyPlanChapterKey(null);

    if (result.error && !result.log) {
      setPlanFeedback({
        type: 'error',
        text: `No se pudo registrar ${item.label}: ${result.error}`,
      });
      return;
    }

    if (result.log) {
      const savedLog = result.log;
      setTodayLogs((prev) =>
        prev.some((row) => row.id === savedLog.id) ? prev : [savedLog, ...prev]
      );

      if (!editingNote && !linkedBook) {
        const book = BIBLE_BOOK_MAP.get(item.bookCode);
        if (book) {
          setLinkedBook(book);
          setLinkedChapter(String(item.chapter));
        }
      }
    }

    if (result.error) {
      setPlanFeedback({
        type: 'error',
        text: result.error,
      });
      await refreshActivePlansOnly(planState.plan.id);
      return;
    }

    if (result.completedPlan && result.log && result.advancedFromDay !== null) {
      setPlanFeedback({
        type: 'success',
        text: `¡Felicidades! Completaste el Día ${result.advancedFromDay} y terminaste el plan "${planState.plan.title}".`,
        undoInfo: {
          enrollmentId: planState.enrollment.id,
          planId: planState.plan.id,
          previousDay: result.advancedFromDay,
          logIdToDelete: result.log.id,
        },
      });
      await refreshActivePlansOnly(null);
      return;
    }

    if (result.advancedToDay !== null && result.log && result.advancedFromDay !== null) {
      setPlanFeedback({
        type: 'success',
        text: `¡Día ${result.advancedFromDay} completado! Avanzaste automáticamente al Día ${result.advancedToDay} de "${planState.plan.title}".`,
        undoInfo: {
          enrollmentId: planState.enrollment.id,
          planId: planState.plan.id,
          previousDay: result.advancedFromDay,
          logIdToDelete: result.log.id,
        },
      });
      await refreshActivePlansOnly(planState.plan.id);
      return;
    }

    if (result.log) {
      const savedLog = result.log;
      setActivePlans((prev) =>
        prev.map((entry) => {
          if (entry.plan.id !== planState.plan.id) return entry;
          return {
            ...entry,
            completedLogsByKey: {
              ...entry.completedLogsByKey,
              [item.key]: savedLog,
            },
          };
        })
      );
      setPlanFeedback({
        type: 'success',
        text: result.queuedOffline
          ? `${item.label} guardado sin conexión. Se sincronizará automáticamente al reconectar.`
          : `${item.label} marcado como leído.`,
      });
    }
  }

  async function handleUndoPlanAdvance(undoInfo: PlanUndoAdvanceInfo) {
    if (!userId) return;
    setUndoingPlanAdvance(true);

    const { error } = await revertPlanDayAdvance({
      userId,
      enrollmentId: undoInfo.enrollmentId,
      previousDay: undoInfo.previousDay,
      logIdToDelete: undoInfo.logIdToDelete,
    });

    setUndoingPlanAdvance(false);

    if (error) {
      setPlanFeedback({
        type: 'error',
        text: `No se pudo deshacer el avance: ${error}`,
      });
      return;
    }

    setTodayLogs((prev) => prev.filter((row) => row.id !== undoInfo.logIdToDelete));
    await refreshActivePlansOnly(undoInfo.planId);
    setPlanFeedback({
      type: 'info',
      text: `Se deshizo el registro. Volviste al Día ${undoInfo.previousDay}.`,
    });
  }

  function handleSelectBook(book: BibleBook) {
    if (bookPickerTarget === 'reading') {
      hasUserPickedFreePassageRef.current = true;
      setSelectedBook(book);
      setReadingFeedback(null);
      setStartVerse(null);
      setEndVerse(null);

      if (book.chapters === 1) {
        setStartChapter(1);
        setEndChapter(null);
      } else {
        const clampedStart = Math.min(book.chapters, Math.max(1, startChapter));
        const clampedEnd =
          endChapter !== null && endChapter > clampedStart
            ? Math.min(book.chapters, endChapter)
            : null;
        setStartChapter(clampedStart);
        setEndChapter(clampedEnd);
      }
    } else if (bookPickerTarget === 'soap') {
      setLinkedBook(book);
      const parsed = parsePositiveInt(linkedChapter);
      if (parsed && parsed <= book.chapters) {
        setLinkedChapter(String(parsed));
      } else {
        setLinkedChapter('1');
      }
      setSoapFeedback(null);
    }
  }

  function handleApplyChapterRange(nextStart: number, nextEnd: number | null) {
    hasUserPickedFreePassageRef.current = true;
    const clampedStart = Math.min(selectedBook.chapters, Math.max(1, nextStart));
    const clampedEnd =
      nextEnd !== null && nextEnd > clampedStart
        ? Math.min(selectedBook.chapters, nextEnd)
        : null;

    setStartChapter(clampedStart);
    setEndChapter(clampedEnd);
    setReadingFeedback(null);

    if (clampedEnd !== null) {
      // Un rango de varios capítulos registra capítulos completos
      setStartVerse(null);
      setEndVerse(null);
      return;
    }

    // Si cambió de capítulo único y había versículos elegidos, acotarlos al nuevo máximo
    if (startVerse !== null) {
      const maxVerses = getChapterVerseCount(selectedBook.code, clampedStart) ?? 1;
      if (startVerse > maxVerses) {
        setStartVerse(null);
        setEndVerse(null);
      } else if (endVerse !== null && endVerse > maxVerses) {
        setEndVerse(maxVerses > startVerse ? maxVerses : null);
      }
    }
  }

  function handleApplyVerseRange(nextStartVerse: number | null, nextEndVerse: number | null) {
    setReadingFeedback(null);
    if (nextStartVerse === null) {
      setStartVerse(null);
      setEndVerse(null);
      return;
    }

    const clampedChapter = Math.min(selectedBook.chapters, Math.max(1, startChapter));
    const maxVerses = getChapterVerseCount(selectedBook.code, clampedChapter) ?? 1;
    const checked = normalizeVerseRange(nextStartVerse, nextEndVerse, maxVerses);
    if (checked.error) {
      setStartVerse(null);
      setEndVerse(null);
      return;
    }

    setStartVerse(checked.startVerse);
    setEndVerse(checked.endVerse);
  }

  async function handleLogReading() {
    if (!userId) return;

    const parsedStart = Math.min(selectedBook.chapters, Math.max(1, startChapter));
    const isChapterRange = endChapter !== null && endChapter > parsedStart;
    const parsedEnd = isChapterRange
      ? Math.min(selectedBook.chapters, endChapter)
      : parsedStart;

    let finalStartVerse: number | null = null;
    let finalEndVerse: number | null = null;

    if (!isChapterRange && startVerse !== null) {
      const maxVerses = getChapterVerseCount(selectedBook.code, parsedStart);
      if (!maxVerses) {
        setReadingFeedback({
          type: 'error',
          text: `El capítulo ${parsedStart} no existe en ${selectedBook.name}.`,
        });
        return;
      }

      const normalized = normalizeVerseRange(startVerse, endVerse, maxVerses);
      if (normalized.error) {
        setReadingFeedback({
          type: 'error',
          text: `${selectedBook.name} ${parsedStart} tiene ${maxVerses} ${maxVerses === 1 ? 'versículo' : 'versículos'}. ${normalized.error}`,
        });
        return;
      }
      finalStartVerse = normalized.startVerse;
      finalEndVerse = normalized.endVerse;
    }

    setReadingFeedback(null);
    setSavingReading(true);

    const todayDate = getLocalDateString();
    const result = await logFreeReadingRange({
      userId,
      bookCode: selectedBook.code,
      startChapter: parsedStart,
      endChapter: parsedEnd,
      startVerse: finalStartVerse,
      endVerse: finalEndVerse,
      logDate: todayDate,
      existingSignatures: Array.from(readSignaturesToday),
    });

    setSavingReading(false);

    if (result.error) {
      setReadingFeedback({
        type: 'error',
        text: `No se pudo registrar la lectura: ${result.error}`,
      });
      return;
    }

    const verseSuffix = formatVerseRangeSuffix(finalStartVerse, finalEndVerse);

    if (result.data.length === 0) {
      setReadingFeedback({
        type: 'info',
        text:
          result.skippedChapters.length === 1
            ? `${selectedBook.name} ${result.skippedChapters[0]}${verseSuffix} ya estaba registrado hoy.`
            : `${selectedBook.name} ${formatChapterNumbersSummary(result.skippedChapters)} ya estaban registrados hoy.`,
      });
      return;
    }

    setTodayLogs((prev) => [...result.data, ...prev]);

    const addedChapters = result.data.map((row) => row.chapter);
    const addedSummary = formatChapterNumbersSummary(addedChapters);
    const offlineSuffix = result.queuedOffline
      ? ' (guardado sin conexión · se sincronizará al reconectar)'
      : '';

    if (result.skippedChapters.length > 0) {
      const skippedSummary = formatChapterNumbersSummary(result.skippedChapters);
      setReadingFeedback({
        type: 'success',
        text: `Se registró ${selectedBook.name} ${addedSummary}${offlineSuffix}. (${selectedBook.shortName} ${skippedSummary} ya estaba registrado hoy.)`,
      });
    } else if (result.data.length === 1) {
      const loggedRow = result.data[0];
      const label = formatDailyLogLabel(loggedRow);

      if (loggedRow.start_verse != null) {
        const { coverage } = await fetchChapterVerseCoverage(
          userId,
          loggedRow.book_code,
          loggedRow.chapter
        );

        if (coverage?.isComplete) {
          setReadingFeedback({
            type: 'success',
            text: `¡${label} registrado${offlineSuffix}! Completaste todos los versículos de ${selectedBook.name} ${loggedRow.chapter} (${coverage.totalVerses}/${coverage.totalVerses}) y ya cuenta en Biblia.`,
          });
        } else if (coverage) {
          setReadingFeedback({
            type: 'success',
            text: `${label} marcado hoy${offlineSuffix} (${coverage.coveredVersesCount}/${coverage.totalVerses} versículos · faltan v. ${coverage.missingRangesSummary}).`,
          });
        } else {
          setReadingFeedback({
            type: 'success',
            text: `${label} marcado como leído hoy${offlineSuffix}.`,
          });
        }
      } else {
        setReadingFeedback({
          type: 'success',
          text: `${label} marcado como leído hoy${offlineSuffix}.`,
        });
      }
    } else {
      setReadingFeedback({
        type: 'success',
        text: `${selectedBook.name} ${addedSummary} marcados como leídos hoy (${addedChapters.length} capítulos)${offlineSuffix}.`,
      });
    }

    // Sugerir automáticamente el pasaje en el diario SOAP si no está editando otra nota
    if (!editingNote && !linkedBook) {
      const firstAdded = Math.min(...addedChapters);
      setLinkedBook(selectedBook);
      setLinkedChapter(String(firstAdded));
    }

    // Avanzar automáticamente Lectura Libre al siguiente capítulo del libro
    const maxAddedChapter = Math.max(...addedChapters);
    const nextTarget = computeNextFreeReadingTarget({
      book_code: selectedBook.code,
      chapter: maxAddedChapter,
    });
    hasUserPickedFreePassageRef.current = false;
    setSelectedBook(nextTarget.book);
    setStartChapter(nextTarget.chapter);
    setEndChapter(null);
    setStartVerse(null);
    setEndVerse(null);
  }

  async function handleRemoveLog(log: DailyLog) {
    if (!userId) return;
    setDeletingLogId(log.id);
    setReadingFeedback(null);

    const { error, queuedOffline } = await deleteDailyLog(userId, log.id, log);

    if (error) {
      setDeletingLogId(null);
      setReadingFeedback({
        type: 'error',
        text: `No se pudo desmarcar el capítulo: ${error.message}`,
      });
      return;
    }

    setTodayLogs((prev) => prev.filter((item) => item.id !== log.id));

    if (!log.is_free_reading && log.plan_id && log.plan_portion_id) {
      if (queuedOffline) {
        const key = buildPlanChapterKey(log.plan_portion_id, log.chapter);
        setActivePlans((prev) =>
          prev.map((entry) => {
            if (entry.plan.id !== log.plan_id || !entry.completedLogsByKey[key]) return entry;
            const nextMap = { ...entry.completedLogsByKey };
            delete nextMap[key];
            return { ...entry, completedLogsByKey: nextMap };
          })
        );
        setDeletingLogId(null);
        setReadingFeedback({
          type: 'info',
          text: 'Lectura desmarcada sin conexión. Se sincronizará al reconectar.',
        });
        return;
      }

      const reconcileRes = await reconcileEnrollmentAfterPlanLogRemoval(userId, log);
      setDeletingLogId(null);

      if (reconcileRes.error) {
        setPlanFeedback({
          type: 'error',
          text: `Se eliminó el capítulo, pero no se pudo actualizar el día del plan: ${reconcileRes.error}`,
        });
        await refreshActivePlansOnly(log.plan_id);
        return;
      }

      if (reconcileRes.revertedToDay !== null) {
        const bookName = BIBLE_BOOK_MAP.get(log.book_code)?.name ?? log.book_code;
        setPlanFeedback({
          type: 'info',
          text: reconcileRes.planTitle
            ? `Se desmarcó ${bookName} ${log.chapter}. "${reconcileRes.planTitle}" volvió al Día ${reconcileRes.revertedToDay}.`
            : `Se desmarcó ${bookName} ${log.chapter}. El plan volvió al Día ${reconcileRes.revertedToDay}.`,
        });
        await refreshActivePlansOnly(reconcileRes.planId);
        return;
      }

      const key = buildPlanChapterKey(log.plan_portion_id, log.chapter);
      setActivePlans((prev) =>
        prev.map((entry) => {
          if (entry.plan.id !== log.plan_id || !entry.completedLogsByKey[key]) return entry;
          const nextMap = { ...entry.completedLogsByKey };
          delete nextMap[key];
          return { ...entry, completedLogsByKey: nextMap };
        })
      );

      if (planFeedback?.undoInfo?.logIdToDelete === log.id) {
        setPlanFeedback(null);
      }
      return;
    }

    setDeletingLogId(null);
  }

  function openBibleReader(target: {
    bookCode: string;
    chapter: number;
    startVerse?: number | null;
    endVerse?: number | null;
    source?: 'plan' | 'free';
    planId?: string;
    planPortionId?: string;
  }) {
    const query: Record<string, string> = {
      bookCode: target.bookCode,
      chapter: String(target.chapter),
      translation: profile?.preferred_translation ?? 'RVR1960',
    };
    if (target.startVerse != null) query.startVerse = String(target.startVerse);
    if (target.endVerse != null) query.endVerse = String(target.endVerse);
    if (target.source) query.source = target.source;
    if (target.planId) query.planId = target.planId;
    if (target.planPortionId) query.planPortionId = target.planPortionId;
    query.scrollTs = String(Date.now());

    router.push({ pathname: '/reader', params: query });
  }

  function handleUseLogForSoap(
    bookCode: string,
    chapter: number,
    verseStart?: number | null,
    verseEnd?: number | null
  ) {
    const book = BIBLE_BOOK_MAP.get(bookCode);
    if (!book) return;
    setLinkedBook(book);
    setLinkedChapter(String(chapter));
    if (verseStart != null && !scripture.trim()) {
      setScripture(`${book.name} ${chapter}${formatVerseRangeSuffix(verseStart, verseEnd)} — `);
    }
    setSoapFeedback(null);
    setSoapInitialStep('S');
    setSoapModalVisible(true);
  }

  function resetSoapForm() {
    setEditingNote(null);
    setLinkedBook(null);
    setLinkedChapter('');
    setScripture('');
    setObservation('');
    setApplication('');
    setPrayer('');
    setTags([]);
    setIsFavorite(false);
  }

  function handleStartEditNote(note: DevotionalNote) {
    setEditingNote(note);
    setLinkedBook(note.book_code ? BIBLE_BOOK_MAP.get(note.book_code) ?? null : null);
    setLinkedChapter(note.chapter ? String(note.chapter) : '');
    setScripture(note.scripture ?? '');
    setObservation(note.observation ?? '');
    setApplication(note.application ?? '');
    setPrayer(note.prayer ?? '');
    setTags(note.tags ?? []);
    setIsFavorite(Boolean(note.is_favorite));
    setSoapFeedback(null);
    setSoapInitialStep('S');
    setSoapModalVisible(true);
  }

  function handleCancelEditNote() {
    resetSoapForm();
    setSoapFeedback(null);
  }

  async function handleSaveSoap() {
    if (!userId) return;

    const trimmedScripture = scripture.trim();
    const trimmedObservation = observation.trim();

    if (!trimmedScripture && !trimmedObservation) {
      setSoapFeedback({
        type: 'error',
        text: 'Completa los campos obligatorios: Escritura (S) y Observación (O).',
      });
      return;
    }

    if (!trimmedScripture) {
      setSoapFeedback({
        type: 'error',
        text: 'El campo Escritura (S) es obligatorio para guardar tu reflexión.',
      });
      return;
    }

    if (!trimmedObservation) {
      setSoapFeedback({
        type: 'error',
        text: 'El campo Observación (O) es obligatorio para guardar tu reflexión.',
      });
      return;
    }

    let finalChapter: number | null = null;
    if (linkedBook && linkedChapter.trim() !== '') {
      const parsed = parsePositiveInt(linkedChapter);
      if (!parsed || parsed > linkedBook.chapters) {
        setSoapFeedback({
          type: 'error',
          text: `El capítulo vinculado de ${linkedBook.name} debe estar entre 1 y ${linkedBook.chapters}.`,
        });
        return;
      }
      finalChapter = parsed;
    }

    setSoapFeedback(null);
    setSavingSoap(true);

    if (editingNote) {
      const { data, error, queuedOffline } = await updateDevotionalNote(userId, editingNote.id, {
        book_code: linkedBook ? linkedBook.code : null,
        chapter: linkedBook ? finalChapter : null,
        scripture: trimmedScripture,
        observation: trimmedObservation,
        application,
        prayer,
        tags,
        is_favorite: isFavorite,
      });

      setSavingSoap(false);

      if (error || !data) {
        setSoapFeedback({
          type: 'error',
          text: `No se pudo actualizar la nota: ${error?.message ?? 'Error desconocido'}`,
        });
        return;
      }

      setRecentNotes((prev) =>
        prev
          .map((item) => (item.id === data.id ? data : item))
          .sort((a, b) => {
            if (a.note_date !== b.note_date) return b.note_date.localeCompare(a.note_date);
            return b.updated_at.localeCompare(a.updated_at);
          })
      );
      resetSoapForm();
      setSoapModalVisible(false);
      setSoapFeedback({
        type: 'success',
        text: queuedOffline
          ? 'Tu reflexión SOAP se actualizó sin conexión y se sincronizará al reconectar.'
          : 'Tu reflexión SOAP se actualizó correctamente.',
      });
      return;
    }

    const { data, error, queuedOffline } = await saveDevotionalNote({
      user_id: userId,
      note_date: getLocalDateString(),
      book_code: linkedBook ? linkedBook.code : null,
      chapter: linkedBook ? finalChapter : null,
      scripture: trimmedScripture,
      observation: trimmedObservation,
      application: application.trim() || null,
      prayer: prayer.trim() || null,
      tags,
      is_favorite: isFavorite,
    });

    setSavingSoap(false);

    if (error || !data) {
      setSoapFeedback({
        type: 'error',
        text: `No se pudo guardar la reflexión: ${error?.message ?? 'Error desconocido'}`,
      });
      return;
    }

    setRecentNotes((prev) => [data, ...prev].slice(0, 15));
    resetSoapForm();
    setSoapModalVisible(false);
    setSoapFeedback({
      type: 'success',
      text: queuedOffline
        ? 'Tu reflexión SOAP quedó guardada sin conexión. Se sincronizará automáticamente al reconectar.'
        : 'Tu reflexión SOAP quedó guardada de forma privada.',
    });
  }

  async function handleToggleRecentFavorite(note: DevotionalNote) {
    if (!userId) return;
    setBusyNoteId(note.id);

    const nextFavorite = !note.is_favorite;
    const { data, error } = await updateDevotionalNote(userId, note.id, {
      is_favorite: nextFavorite,
    });
    setBusyNoteId(null);

    if (error || !data) {
      setSoapFeedback({
        type: 'error',
        text: `No se pudo actualizar favorito: ${error?.message ?? 'Error desconocido'}`,
      });
      return;
    }

    setRecentNotes((prev) => prev.map((item) => (item.id === data.id ? data : item)));
    if (editingNote?.id === data.id) {
      setEditingNote(data);
      setIsFavorite(data.is_favorite);
    }
  }

  async function handleDeleteRecentNote(note: DevotionalNote) {
    if (!userId) return;
    setBusyNoteId(note.id);

    const { error } = await deleteDevotionalNote(userId, note.id);
    setBusyNoteId(null);

    if (error) {
      setSoapFeedback({
        type: 'error',
        text: `No se pudo eliminar la nota: ${error.message}`,
      });
      return;
    }

    setRecentNotes((prev) => prev.filter((item) => item.id !== note.id));
    if (editingNote?.id === note.id) {
      resetSoapForm();
    }
  }

  function handleCreatePrayerFromSoap() {
    const passageLabel = linkedBook
      ? linkedChapter.trim()
        ? `${linkedBook.name} ${linkedChapter.trim()}`
        : linkedBook.name
      : `${soapSuggestedBook.name} ${soapSuggestedChapter}`;

    router.push({
      pathname: '/(tabs)/prayers',
      params: {
        openNew: String(Date.now()),
        prefillTitle: passageLabel ? `Oración sobre ${passageLabel}` : '',
        prefillDetails: prayer.trim(),
        prefillPassage: passageLabel,
      },
    });
  }

  const selectedPlanState = useMemo(() => {
    if (activePlans.length === 0) return null;
    if (selectedPlanId) {
      const matched = activePlans.find((item) => item.plan.id === selectedPlanId);
      if (matched) return matched;
    }
    return activePlans[0];
  }, [activePlans, selectedPlanId]);

  const planDayChapters = useMemo(() => {
    if (!selectedPlanState?.currentDayData) return [];
    return expandPlanPortionChapters(selectedPlanState.currentDayData.plan_portions);
  }, [selectedPlanState]);

  const planCompletedCount = useMemo(() => {
    if (!selectedPlanState) return 0;
    return planDayChapters.filter((item) => Boolean(selectedPlanState.completedLogsByKey[item.key]))
      .length;
  }, [planDayChapters, selectedPlanState]);

  const nextUnreadPlanChapter = useMemo(() => {
    if (!selectedPlanState) return null;
    return (
      planDayChapters.find((item) => !selectedPlanState.completedLogsByKey[item.key]) ??
      planDayChapters[0] ??
      null
    );
  }, [planDayChapters, selectedPlanState]);

  const handleHeroCta = () => {
    if (mode === 'plan' && selectedPlanState && nextUnreadPlanChapter) {
      openBibleReader({
        bookCode: nextUnreadPlanChapter.bookCode,
        chapter: nextUnreadPlanChapter.chapter,
        source: 'plan',
        planId: selectedPlanState.plan.id,
        planPortionId: nextUnreadPlanChapter.portionId,
      });
      return;
    }
    if (mode === 'plan' && !selectedPlanState) {
      router.push('/(tabs)/plans');
      return;
    }
    openBibleReader({
      bookCode: selectedBook.code,
      chapter: startChapter,
      startVerse,
      endVerse,
      source: 'free',
    });
  };

  const heroCtaLabel =
    mode === 'plan'
      ? selectedPlanState
        ? planCompletedCount >= planDayChapters.length && planDayChapters.length > 0
          ? 'Abrir lector'
          : 'Seguir leyendo'
        : 'Explorar planes'
      : todayLogs.length > 0
        ? 'Seguir leyendo'
        : 'Leer ahora';

  const todayIso = getLocalDateString();
  const todaySavedSoap = useMemo(
    () => recentNotes.find((note) => note.note_date === todayIso) ?? null,
    [recentNotes, todayIso]
  );

  const soapPassageHint = linkedBook
    ? `${linkedBook.name}${linkedChapter.trim() ? ` ${linkedChapter.trim()}` : ''}`
    : `${soapSuggestedBook.name} ${soapSuggestedChapter}`;

  return (
    <SafeAreaView style={styles.flex} edges={['top']}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 88 : 0}
      >
        <ScrollView
          ref={scrollViewRef}
          style={styles.container}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => void loadDailyData(true)}
              tintColor={colors.primaryText}
              colors={[colors.primaryText]}
            />
          }
        >
          <OfflineStatusBanner />

          {/* Cabecera compacta: Fecha resumida + Tema, Racha y Perfil con iniciales */}
          <View style={styles.heroRow}>
            <View style={styles.heroTextGroup}>
              <Text style={styles.dateHeader} numberOfLines={1}>
                {formatCompactDateLabel(todayIso)}
              </Text>
            </View>
            <View style={styles.headerBadges}>
              <ThemeToggleButton />
              <StreakPill
                days={streakDays}
                onPress={() => router.push('/(tabs)/calendar')}
              />
              <ProfileHeaderButton compact />
            </View>
          </View>

          {/* Tarjeta Hero: Meta diaria + Anillo SVG */}
          <DailyHeroCard
            mode={mode}
            completedCount={planCompletedCount}
            targetCount={planDayChapters.length}
            freeChaptersToday={todayLogs.length}
            ctaLabel={heroCtaLabel}
            onPressCta={handleHeroCta}
          />

          <ReceivedEncouragementsBanner
            items={unreadEncouragements}
            onDismissOne={(id) => {
              setUnreadEncouragements((prev) => prev.filter((item) => item.id !== id));
              void markGroupEncouragementsRead([id]);
            }}
            onDismissAll={() => {
              const ids = unreadEncouragements.map((item) => item.id);
              setUnreadEncouragements([]);
              void markGroupEncouragementsRead(ids);
            }}
          />

          {/* Selector de modalidad: Mi Plan vs Lectura Libre */}
          <View style={styles.segment}>
            <Pressable
              style={[styles.segmentBtn, mode === 'plan' && styles.segmentBtnActive]}
              onPress={() => {
                hasUserSelectedModeRef.current = true;
                setMode('plan');
              }}
            >
              <Ionicons
                name="book"
                size={15}
                color={mode === 'plan' ? colors.primaryText : colors.textSecondary}
              />
              <Text style={[styles.segmentText, mode === 'plan' && styles.segmentTextActive]}>
                Mi Plan
              </Text>
            </Pressable>
            <Pressable
              style={[styles.segmentBtn, mode === 'free' && styles.segmentBtnActive]}
              onPress={() => {
                hasUserSelectedModeRef.current = true;
                setMode('free');
              }}
            >
              <Ionicons
                name="sparkles"
                size={15}
                color={mode === 'free' ? colors.primaryText : colors.textSecondary}
              />
              <Text style={[styles.segmentText, mode === 'free' && styles.segmentTextActive]}>
                Lectura Libre
              </Text>
            </Pressable>
          </View>

          {mode === 'plan' ? (
            <ActivePlanCard
              activePlans={activePlans}
              selectedPlanId={selectedPlanId}
              loading={loadingData}
              busyChapterKey={busyPlanChapterKey}
              undoingAdvance={undoingPlanAdvance}
              feedback={planFeedback}
              onSelectPlan={(planId) => {
                setSelectedPlanId(planId);
                setPlanFeedback(null);
              }}
              onToggleChapter={(planState, item, existingLog) =>
                void handleTogglePlanChapter(planState, item, existingLog)
              }
              onUndoAdvance={(undoInfo) => void handleUndoPlanAdvance(undoInfo)}
              onDismissFeedback={() => setPlanFeedback(null)}
              onOpenPlanDetail={(planId) =>
                router.push({ pathname: '/plan/[id]', params: { id: planId } })
              }
              onExplorePlans={() => router.push('/(tabs)/plans')}
              onSwitchToFree={() => {
                hasUserSelectedModeRef.current = true;
                setMode('free');
              }}
              onUseForSoap={handleUseLogForSoap}
              onOpenReader={({ bookCode, chapter, planId, planPortionId }) =>
                openBibleReader({
                  bookCode,
                  chapter,
                  source: 'plan',
                  planId,
                  planPortionId,
                })
              }
            />
          ) : (
            <>
              <ChapterSelector
                book={selectedBook}
                startChapter={startChapter}
                endChapter={endChapter}
                startVerse={startVerse}
                endVerse={endVerse}
                readChaptersToday={readChaptersForSelectedBook}
                readSignaturesToday={readSignaturesToday}
                saving={savingReading}
                feedback={readingFeedback}
                onOpenBookPicker={() => setBookPickerTarget('reading')}
                onApplyChapterRange={handleApplyChapterRange}
                onApplyVerseRange={handleApplyVerseRange}
                onSubmit={() => void handleLogReading()}
                onOpenReader={({ bookCode, chapter, startVerse: sv, endVerse: ev }) =>
                  openBibleReader({
                    bookCode,
                    chapter,
                    startVerse: sv,
                    endVerse: ev,
                    source: 'free',
                  })
                }
              />

              <TodayReadingsList
                logs={todayLogs}
                loading={loadingData}
                deletingId={deletingLogId}
                pendingIds={pendingEntityIds}
                onRemoveLog={(log) => void handleRemoveLog(log)}
                onUseForSoap={handleUseLogForSoap}
                onOpenReader={(bookCode, chapter, sv, ev) =>
                  openBibleReader({
                    bookCode,
                    chapter,
                    startVerse: sv,
                    endVerse: ev,
                    source: 'free',
                  })
                }
              />
            </>
          )}

          {/* Tarjeta compacta del Diario Devocional SOAP */}
          <View
            onLayout={(event) => {
              soapSectionYRef.current = event.nativeEvent.layout.y;
            }}
          >
            <SoapSummaryCard
              hasScripture={
                scripture.trim().length > 0 || Boolean(todaySavedSoap?.scripture?.trim())
              }
              hasObservation={
                observation.trim().length > 0 || Boolean(todaySavedSoap?.observation?.trim())
              }
              hasApplication={
                application.trim().length > 0 || Boolean(todaySavedSoap?.application?.trim())
              }
              hasPrayer={
                prayer.trim().length > 0 || Boolean(todaySavedSoap?.prayer?.trim())
              }
              isEditing={Boolean(editingNote)}
              passageHint={soapPassageHint}
              recentNotesCount={recentNotes.length}
              onOpenEditor={(step = 'S') => {
                setSoapInitialStep(step);
                setSoapFeedback(null);
                setSoapModalVisible(true);
              }}
              onOpenRecentNotes={() => setRecentNotesModalVisible(true)}
            />
          </View>
        </ScrollView>

        {/* Bottom Sheet Modal guiado SOAP */}
        <SoapGuidedModal
          visible={soapModalVisible}
          initialStep={soapInitialStep}
          editingNote={editingNote}
          linkedBook={linkedBook}
          linkedChapter={linkedChapter}
          currentReadingBook={soapSuggestedBook}
          currentReadingChapter={soapSuggestedChapter}
          scripture={scripture}
          observation={observation}
          application={application}
          prayer={prayer}
          tags={tags}
          isFavorite={isFavorite}
          saving={savingSoap}
          feedback={soapFeedback}
          onClose={() => setSoapModalVisible(false)}
          onOpenPassageBookPicker={() => setBookPickerTarget('soap')}
          onChangeLinkedChapter={(value) => {
            setLinkedChapter(value);
            if (soapFeedback) setSoapFeedback(null);
          }}
          onLinkCurrentReading={() => {
            setLinkedBook(soapSuggestedBook);
            setLinkedChapter(String(soapSuggestedChapter));
            if (soapFeedback) setSoapFeedback(null);
          }}
          onClearLinkedPassage={() => {
            setLinkedBook(null);
            setLinkedChapter('');
          }}
          onChangeScripture={(value) => {
            setScripture(value);
            if (soapFeedback) setSoapFeedback(null);
          }}
          onChangeObservation={(value) => {
            setObservation(value);
            if (soapFeedback) setSoapFeedback(null);
          }}
          onChangeApplication={(value) => {
            setApplication(value);
            if (soapFeedback) setSoapFeedback(null);
          }}
          onChangePrayer={(value) => {
            setPrayer(value);
            if (soapFeedback) setSoapFeedback(null);
          }}
          onChangeTags={setTags}
          onToggleFavorite={() => setIsFavorite((prev) => !prev)}
          onCancelEdit={handleCancelEditNote}
          onSubmit={() => void handleSaveSoap()}
          onCreatePrayerFromSoap={() => {
            setSoapModalVisible(false);
            handleCreatePrayerFromSoap();
          }}
        />

        {/* Modal de notas recientes */}
        <RecentNotesModal
          visible={recentNotesModalVisible}
          notes={recentNotes}
          loading={loadingData}
          editingNoteId={editingNote?.id ?? null}
          busyNoteId={busyNoteId}
          pendingIds={pendingEntityIds}
          onClose={() => setRecentNotesModalVisible(false)}
          onEditNote={handleStartEditNote}
          onToggleFavorite={(note) => void handleToggleRecentFavorite(note)}
          onDeleteNote={(note) => void handleDeleteRecentNote(note)}
          onOpenExport={() => setExportModalVisible(true)}
        />

        {/* Modal compartido para seleccionar libro (Lectura Libre o Pasaje SOAP) */}
        <BookPickerModal
          visible={bookPickerTarget !== null}
          selectedBookCode={
            bookPickerTarget === 'soap' ? linkedBook?.code ?? null : selectedBook.code
          }
          highlightedBookCodes={todayReadBookCodes}
          title={
            bookPickerTarget === 'soap'
              ? 'Pasaje para tu reflexión SOAP'
              : 'Elegir libro para lectura libre'
          }
          onSelect={handleSelectBook}
          onClose={() => setBookPickerTarget(null)}
        />

        <JournalExportModal
          visible={exportModalVisible}
          userId={userId}
          userName={profile?.full_name || user?.email}
          onClose={() => setExportModalVisible(false)}
        />
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    flex: {
      flex: 1,
      backgroundColor: colors.background,
    },
    container: {
      flex: 1,
      backgroundColor: colors.background,
    },
    content: {
      paddingHorizontal: 16,
      paddingTop: 10,
      gap: 16,
      paddingBottom: 32,
    },
    heroRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
    },
    heroTextGroup: {
      flex: 1,
      minWidth: 0,
    },
    headerBadges: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      flexShrink: 0,
    },
    dateHeader: {
      fontFamily: Fonts.headingBold,
      fontSize: 15,
      fontWeight: '700',
      color: colors.textPrimary,
      letterSpacing: -0.2,
    },
    segment: {
      flexDirection: 'row',
      backgroundColor: colors.surfaceMuted,
      borderRadius: 999,
      padding: 4,
      borderWidth: 1,
      borderColor: colors.border,
    },
    segmentBtn: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      paddingVertical: 10,
      borderRadius: 999,
    },
    segmentBtnActive: {
      backgroundColor: colors.primaryLight,
    },
    segmentText: {
      fontFamily: Fonts.bodySemiBold,
      fontSize: 14,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    segmentTextActive: {
      fontFamily: Fonts.bodyBold,
      fontWeight: '700',
      color: colors.primaryText,
    },
  });
}
