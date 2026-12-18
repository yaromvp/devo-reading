import { memo, useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Clipboard from 'expo-clipboard';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import {
  ACTIVE_BIBLE_TRANSLATIONS,
  BIBLE_BOOK_MAP,
  BIBLE_BOOKS,
  buildDailyLogSignature,
  buildPlanChapterKey,
  collectChapterReadVerses,
  expandPlanPortionChapters,
  formatSelectedVersesReference,
  formatVerseSelectionQuote,
  getAdjacentChapter,
  getLocalDateString,
  groupConsecutiveVerseRanges,
  resolveReadableTranslation,
  type ActiveBibleTranslationCode,
  type ActivePlanDailyState,
  type BibleBook,
  type BibleChapterContent,
  type BibleVerse,
  type DailyLog,
} from '@reading-devo/shared';
import { BookPickerModal } from '@/components/daily/BookPickerModal';
import { ReaderSettingsSheet } from '@/components/reader/ReaderSettingsSheet';
import { useAuth } from '@/context/AuthContext';
import { useOffline } from '@/context/OfflineContext';
import { useTheme, useThemedStyles } from '@/context/ThemeContext';
import {
  clearBibleReaderCache,
  DEFAULT_READER_PREFERENCES,
  fetchBibleChapter,
  getBibleReaderCacheCount,
  loadBibleReaderPreferences,
  READER_FONT_FAMILIES,
  READER_FONT_METRICS,
  READER_THEMES,
  saveBibleReaderPreferences,
  type BibleReaderPreferences,
} from '@/services/bibleReaderService';
import { getOfflineBibleStatuses } from '@/services/offlineBibleService';
import {
  completePlanChapter,
  fetchActivePlansWithCurrentDay,
} from '@/services/planService';
import {
  fetchChapterVerseCoverage,
  fetchDailyLogsByDate,
  logFreeReading,
  logFreeReadingVerseRanges,
} from '@/services/readingService';
import type { ThemeColors } from '@/theme/colors';
import { Fonts } from '@/theme/typography';

function getSingleParam(value?: string | string[]): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function parsePositiveInt(value?: string): number | null {
  if (!value) return null;
  const parsed = Number.parseInt(value, 10);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}

interface ReaderBanner {
  type: 'success' | 'info' | 'error';
  text: string;
}

/**
 * Pantalla Lector Bíblico Integrado (M09):
 * - Carga capítulos mediante arquitectura híbrida (Bolls.life + Free Use Bible API) con caché LRU offline.
 * - Permite seleccionar versículos para copiar, citar en Diario SOAP o vincular en Cuaderno de Oración.
 * - Permite marcar el capítulo como leído (plan o lectura libre) alimentando `daily_logs`, Calendario y Biblia.
 */
export default function BibleReaderScreen() {
  const { user, profile, updateProfile } = useAuth();
  const { syncVersion } = useOffline();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const styles = useThemedStyles(createStyles);
  const router = useRouter();
  const params = useLocalSearchParams<{
    bookCode?: string;
    chapter?: string;
    startVerse?: string;
    endVerse?: string;
    translation?: string;
    source?: string;
    planId?: string;
    planPortionId?: string;
    scrollTs?: string;
  }>();

  const initialBookCode = useMemo(() => {
    const raw = getSingleParam(params.bookCode)?.toUpperCase();
    return raw && BIBLE_BOOK_MAP.has(raw) ? raw : 'PSA';
  }, [params.bookCode]);

  const initialChapter = useMemo(() => {
    const book = BIBLE_BOOK_MAP.get(initialBookCode) ?? BIBLE_BOOKS[18];
    const parsed = parsePositiveInt(getSingleParam(params.chapter)) ?? 1;
    return Math.min(book.chapters, Math.max(1, parsed));
  }, [initialBookCode, params.chapter]);

  const initialStartVerse = useMemo(
    () => parsePositiveInt(getSingleParam(params.startVerse)),
    [params.startVerse]
  );
  const initialEndVerse = useMemo(
    () => parsePositiveInt(getSingleParam(params.endVerse)),
    [params.endVerse]
  );
  const initialScrollTs = getSingleParam(params.scrollTs) ?? '';

  const initialPlanContext = useMemo(() => {
    const planId = getSingleParam(params.planId);
    const planPortionId = getSingleParam(params.planPortionId);
    if (!planId || !planPortionId) return null;
    return {
      planId,
      planPortionId,
      bookCode: initialBookCode,
      chapter: initialChapter,
    };
  }, [initialBookCode, initialChapter, params.planId, params.planPortionId]);

  const initialTranslationResolved = useMemo(
    () =>
      resolveReadableTranslation(
        getSingleParam(params.translation) ?? profile?.preferred_translation
      ),
    [params.translation, profile?.preferred_translation]
  );

  const [bookCode, setBookCode] = useState<string>(initialBookCode);
  const [chapter, setChapter] = useState<number>(initialChapter);
  const [focusedPassage, setFocusedPassage] = useState<{
    bookCode: string;
    chapter: number;
    startVerse: number;
    endVerse: number | null;
    token: string;
  } | null>(() =>
    initialStartVerse != null
      ? {
          bookCode: initialBookCode,
          chapter: initialChapter,
          startVerse: initialStartVerse,
          endVerse: initialEndVerse,
          token: `${initialBookCode}:${initialChapter}:${initialStartVerse}:${initialEndVerse ?? ''}:${initialScrollTs}`,
        }
      : null
  );
  const [translationCode, setTranslationCode] = useState<ActiveBibleTranslationCode>(
    initialTranslationResolved.translation.code
  );
  const [fallbackNotice, setFallbackNotice] = useState<string | null>(
    initialTranslationResolved.fallbackNotice
  );

  // Sincronizar libro/capítulo/versículo objetivo si la pantalla recibe nuevos parámetros al re-navegar
  useEffect(() => {
    setBookCode(initialBookCode);
    setChapter(initialChapter);
    if (initialStartVerse != null) {
      setFocusedPassage({
        bookCode: initialBookCode,
        chapter: initialChapter,
        startVerse: initialStartVerse,
        endVerse: initialEndVerse,
        token: `${initialBookCode}:${initialChapter}:${initialStartVerse}:${initialEndVerse ?? ''}:${initialScrollTs}`,
      });
    } else {
      setFocusedPassage(null);
    }
  }, [initialBookCode, initialChapter, initialEndVerse, initialScrollTs, initialStartVerse]);

  useEffect(() => {
    setTranslationCode(initialTranslationResolved.translation.code);
    setFallbackNotice(initialTranslationResolved.fallbackNotice);
  }, [initialTranslationResolved.fallbackNotice, initialTranslationResolved.translation.code]);

  const [preferences, setPreferences] = useState<BibleReaderPreferences>(
    DEFAULT_READER_PREFERENCES
  );
  const [chapterData, setChapterData] = useState<BibleChapterContent | null>(null);
  const [fromCache, setFromCache] = useState(false);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [cachedCount, setCachedCount] = useState(0);

  // Selección de versículos (Set O(1) para evitar includes O(N^2) en capítulos largos como Salmos 119)
  const [selectedVerseNumbers, setSelectedVerseNumbers] = useState<number[]>([]);
  const selectedVerseSet = useMemo(() => new Set<number>(selectedVerseNumbers), [selectedVerseNumbers]);
  const [banner, setBanner] = useState<ReaderBanner | null>(null);

  // Estado de lectura marcada hoy (cacheado en memoria y filtrado por capítulo activo)
  const [todayLogs, setTodayLogs] = useState<DailyLog[]>([]);
  const [activePlanState, setActivePlanState] = useState<ActivePlanDailyState | null>(null);
  const [planStateLoaded, setPlanStateLoaded] = useState(false);
  const [markingRead, setMarkingRead] = useState(false);
  const [markingSelectedVerses, setMarkingSelectedVerses] = useState(false);

  // Modales del lector
  const [settingsVisible, setSettingsVisible] = useState(false);
  const [translationMenuVisible, setTranslationMenuVisible] = useState(false);
  const [offlineTranslationCodes, setOfflineTranslationCodes] = useState<Set<string>>(
    () => new Set(['RVR1960'])
  );
  const [bookPickerVisible, setBookPickerVisible] = useState(false);
  const [chapterPickerVisible, setChapterPickerVisible] = useState(false);

  const versesListRef = useRef<ComponentRef<typeof FlatList<BibleVerse>>>(null);
  const requestSeqRef = useRef(0);
  const [listLayoutReady, setListLayoutReady] = useState(false);
  const scrolledTokenRef = useRef<string | null>(null);
  const scrollRetryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const scrollRetryCountRef = useRef(0);
  const scrollFailedSyncRef = useRef(false);
  const userDraggedRef = useRef(false);
  const userId = user?.id ?? null;

  const cancelPendingAutoScroll = useCallback(() => {
    if (scrollRetryTimerRef.current) {
      clearTimeout(scrollRetryTimerRef.current);
      scrollRetryTimerRef.current = null;
    }
  }, []);

  useEffect(() => cancelPendingAutoScroll, [cancelPendingAutoScroll]);

  const currentBook: BibleBook = useMemo(
    () => BIBLE_BOOK_MAP.get(bookCode) ?? BIBLE_BOOKS[18],
    [bookCode]
  );

  const palette = READER_THEMES[preferences.theme];
  const fontMetrics = READER_FONT_METRICS[preferences.fontSize];
  const readerFontFamily = READER_FONT_FAMILIES[preferences.fontFamily].fontFamily;

  const prevChapter = useMemo(
    () => getAdjacentChapter(bookCode, chapter, 'prev'),
    [bookCode, chapter]
  );
  const nextChapter = useMemo(
    () => getAdjacentChapter(bookCode, chapter, 'next'),
    [bookCode, chapter]
  );

  const activePlanChapterTarget = useMemo(() => {
    if (!initialPlanContext) return null;

    const currentPortions = activePlanState?.currentDayData?.plan_portions;
    if (activePlanState && currentPortions && currentPortions.length > 0) {
      const expanded = expandPlanPortionChapters(currentPortions);
      const matches = expanded.filter(
        (item) => item.bookCode === bookCode && item.chapter === chapter
      );
      if (matches.length === 0) return null;

      const pendingMatch = matches.find(
        (item) => !activePlanState.completedLogsByKey[item.key]
      );
      const chosen = pendingMatch ?? matches[0];
      return {
        planId: activePlanState.plan.id,
        portionId: chosen.portionId,
        key: chosen.key,
        isCompleted: Boolean(activePlanState.completedLogsByKey[chosen.key]),
      };
    }

    // Respaldo mientras carga el estado del plan para evitar parpadeo en el capítulo inicial
    if (
      !planStateLoaded &&
      initialPlanContext.bookCode === bookCode &&
      initialPlanContext.chapter === chapter
    ) {
      return {
        planId: initialPlanContext.planId,
        portionId: initialPlanContext.planPortionId,
        key: buildPlanChapterKey(initialPlanContext.planPortionId, chapter),
        isCompleted: false,
      };
    }

    return null;
  }, [activePlanState, bookCode, chapter, initialPlanContext, planStateLoaded]);

  const isActivePlanTarget = Boolean(activePlanChapterTarget);
  const isPlanTargetCompleted = Boolean(activePlanChapterTarget?.isCompleted);

  const todayChapterLogs = useMemo(
    () => todayLogs.filter((log) => log.book_code === bookCode && log.chapter === chapter),
    [bookCode, chapter, todayLogs]
  );

  const readStateToday = useMemo(
    () => collectChapterReadVerses(bookCode, chapter, todayChapterLogs),
    [bookCode, chapter, todayChapterLogs]
  );

  const readVersesTodaySet = readStateToday.coveredVerses;

  const isMarkedReadToday = isActivePlanTarget
    ? isPlanTargetCompleted
    : readStateToday.isCompleteByCoverage;

  // Cargar preferencias una vez al montar
  useEffect(() => {
    let active = true;
    void (async () => {
      const prefs = await loadBibleReaderPreferences();
      if (!active) return;
      setPreferences(prefs);
    })();
    return () => {
      active = false;
    };
  }, []);

  // Consultar el tamaño de la caché bíblica solo cuando se abre el panel de ajustes
  useEffect(() => {
    if (!settingsVisible) return;
    let active = true;
    void (async () => {
      const count = await getBibleReaderCacheCount();
      if (active) {
        setCachedCount(count);
      }
    })();
    return () => {
      active = false;
    };
  }, [settingsVisible]);

  const loadChapter = useCallback(
    async (
      targetBook: string,
      targetChapter: number,
      targetTranslation: ActiveBibleTranslationCode,
      forceRefresh = false
    ) => {
      const seq = ++requestSeqRef.current;
      cancelPendingAutoScroll();
      setListLayoutReady(false);
      setLoading(true);
      setErrorMessage(null);
      setSelectedVerseNumbers([]);

      const result = await fetchBibleChapter({
        bookCode: targetBook,
        chapter: targetChapter,
        translationCode: targetTranslation,
        forceRefresh,
      });

      if (seq !== requestSeqRef.current) return;

      setLoading(false);
      setFromCache(result.fromCache);
      if (result.fallbackNotice) {
        setFallbackNotice(result.fallbackNotice);
      }

      if (result.error || !result.data) {
        setChapterData(null);
        setErrorMessage(result.error ?? 'No se pudo cargar el capítulo.');
      } else {
        setChapterData(result.data);
        setErrorMessage(null);
      }
    },
    [cancelPendingAutoScroll]
  );

  const targetVerseIndex = useMemo(() => {
    if (
      !focusedPassage ||
      !chapterData ||
      chapterData.bookCode !== focusedPassage.bookCode ||
      chapterData.chapter !== focusedPassage.chapter ||
      focusedPassage.startVerse <= 1
    ) {
      return null;
    }
    const idx = chapterData.verses.findIndex((v) => v.number >= focusedPassage.startVerse);
    return idx > 0 ? idx : null;
  }, [chapterData, focusedPassage]);

  const computedInitialNumToRender = useMemo(() => {
    if (!chapterData) return 24;
    if (targetVerseIndex === null) return 24;
    return Math.min(chapterData.verses.length, Math.max(24, targetVerseIndex + 16));
  }, [chapterData, targetVerseIndex]);

  const attemptScrollToVerseIndex = useCallback(
    (token: string, index: number) => {
      if (userDraggedRef.current || !versesListRef.current || scrolledTokenRef.current === token) {
        return;
      }

      scrollFailedSyncRef.current = false;
      versesListRef.current.scrollToIndex({
        index,
        animated: false,
        viewPosition: 0.04,
      });

      if (!scrollFailedSyncRef.current) {
        scrolledTokenRef.current = token;
        // Verificación final breve por si los encabezados o fuentes terminan de ajustar alturas
        cancelPendingAutoScroll();
        scrollRetryTimerRef.current = setTimeout(() => {
          if (!userDraggedRef.current && versesListRef.current) {
            versesListRef.current.scrollToIndex({
              index,
              animated: false,
              viewPosition: 0.04,
            });
          }
        }, 140);
      }
    },
    [cancelPendingAutoScroll]
  );

  const handleScrollToIndexFailed = useCallback(
    (info: {
      index: number;
      highestMeasuredFrameIndex: number;
      averageItemLength: number;
    }) => {
      scrollFailedSyncRef.current = true;
      if (userDraggedRef.current || !focusedPassage || targetVerseIndex === null) return;
      if (scrollRetryCountRef.current >= 10) return;

      if (scrolledTokenRef.current === focusedPassage.token) {
        scrolledTokenRef.current = null;
      }

      const estimatedItemHeight =
        info.averageItemLength > 0 ? info.averageItemLength : fontMetrics.lineHeight * 2.6;
      const estimatedOffset = Math.max(0, estimatedItemHeight * info.index - 24);

      versesListRef.current?.scrollToOffset({
        offset: estimatedOffset,
        animated: false,
      });

      scrollRetryCountRef.current += 1;
      const token = focusedPassage.token;
      const targetIdx = info.index;

      cancelPendingAutoScroll();
      scrollRetryTimerRef.current = setTimeout(() => {
        attemptScrollToVerseIndex(token, targetIdx);
      }, 110);
    },
    [
      attemptScrollToVerseIndex,
      cancelPendingAutoScroll,
      focusedPassage,
      fontMetrics.lineHeight,
      targetVerseIndex,
    ]
  );

  // Desplazar con precisión al versículo elegido en cuanto el FlatList esté montado y medido
  useEffect(() => {
    if (loading || !chapterData || !listLayoutReady) return;
    if (chapterData.bookCode !== bookCode || chapterData.chapter !== chapter) return;

    if (focusedPassage && targetVerseIndex !== null) {
      if (scrolledTokenRef.current === focusedPassage.token) return;

      userDraggedRef.current = false;
      scrollRetryCountRef.current = 0;
      const token = focusedPassage.token;
      const index = targetVerseIndex;

      cancelPendingAutoScroll();
      scrollRetryTimerRef.current = setTimeout(() => {
        attemptScrollToVerseIndex(token, index);
      }, 30);
      return;
    }

    // Sin versículo objetivo (o versículo 1): comenzar al inicio del capítulo
    versesListRef.current?.scrollToOffset({ offset: 0, animated: false });
  }, [
    attemptScrollToVerseIndex,
    bookCode,
    cancelPendingAutoScroll,
    chapter,
    chapterData,
    focusedPassage,
    listLayoutReady,
    loading,
    targetVerseIndex,
  ]);

  useEffect(() => {
    void loadChapter(bookCode, chapter, translationCode, false);
  }, [bookCode, chapter, translationCode, loadChapter]);

  // Cargar registros de hoy una sola vez al montar o tras sincronizar (sin refetch al cambiar de capítulo)
  useEffect(() => {
    let active = true;
    if (!userId) {
      setTodayLogs([]);
      return;
    }

    void (async () => {
      const todayIso = getLocalDateString();
      const { data } = await fetchDailyLogsByDate(userId, todayIso);
      if (!active) return;
      setTodayLogs(data ?? []);
    })();

    return () => {
      active = false;
    };
  }, [syncVersion, userId]);

  // Cargar el día activo del plan cuando el lector se abrió desde un Plan Diario
  // para mantener el contexto al avanzar a otros capítulos del mismo día (y del día siguiente al completarlo)
  useEffect(() => {
    let active = true;
    const planId = initialPlanContext?.planId;
    if (!userId || !planId) {
      setActivePlanState(null);
      setPlanStateLoaded(true);
      return;
    }

    setPlanStateLoaded(false);
    void (async () => {
      const res = await fetchActivePlansWithCurrentDay(userId);
      if (!active) return;
      if (!res.error) {
        setActivePlanState(res.data.find((item) => item.plan.id === planId) ?? null);
      }
      setPlanStateLoaded(true);
    })();

    return () => {
      active = false;
    };
  }, [initialPlanContext?.planId, syncVersion, userId]);

  useEffect(() => {
    if (!translationMenuVisible) return;
    let active = true;
    void getOfflineBibleStatuses().then((statuses) => {
      if (!active) return;
      const ready = new Set<string>();
      for (const s of statuses) {
        if (s.availability !== 'not_downloaded') {
          ready.add(s.translation.code);
        }
      }
      setOfflineTranslationCodes(ready);
    });
    return () => {
      active = false;
    };
  }, [translationMenuVisible]);

  function handleSelectTranslation(nextTranslation: ActiveBibleTranslationCode) {
    setTranslationMenuVisible(false);
    if (nextTranslation === translationCode) return;
    setFallbackNotice(null);
    setTranslationCode(nextTranslation);
    if (profile && profile.preferred_translation !== nextTranslation) {
      void updateProfile({ preferred_translation: nextTranslation });
    }
  }

  function handleApplyReaderSettings(nextPrefs: BibleReaderPreferences) {
    setPreferences(nextPrefs);
    void saveBibleReaderPreferences(nextPrefs);
  }

  async function handleClearCache() {
    await clearBibleReaderCache();
    setCachedCount(0);
    setFromCache(false);
    setBanner({
      type: 'info',
      text: 'Se limpió la caché local de capítulos bíblicos.',
    });
  }

  const handleToggleVerse = useCallback((verseNumber: number) => {
    setSelectedVerseNumbers((prev) =>
      prev.includes(verseNumber)
        ? prev.filter((item) => item !== verseNumber)
        : [...prev, verseNumber].sort((a, b) => a - b)
    );
  }, []);

  const selectedVerses = useMemo(() => {
    if (!chapterData || selectedVerseNumbers.length === 0) return [];
    const selectedSet = new Set(selectedVerseNumbers);
    return chapterData.verses.filter((verse) => selectedSet.has(verse.number));
  }, [chapterData, selectedVerseNumbers]);

  const selectedRefLabel = useMemo(
    () => formatSelectedVersesReference(currentBook.name, chapter, selectedVerseNumbers),
    [chapter, currentBook.name, selectedVerseNumbers]
  );

  const unreadSelectedVerseNumbers = useMemo(
    () => selectedVerseNumbers.filter((verseNum) => !readVersesTodaySet.has(verseNum)),
    [readVersesTodaySet, selectedVerseNumbers]
  );

  const allSelectedVersesReadToday =
    selectedVerseNumbers.length > 0 && unreadSelectedVerseNumbers.length === 0;

  async function handleMarkSelectedVersesRead() {
    if (!userId || selectedVerseNumbers.length === 0 || markingSelectedVerses) return;

    if (allSelectedVersesReadToday) {
      setBanner({
        type: 'info',
        text: `${selectedRefLabel} ya está marcado como leído hoy.`,
      });
      setSelectedVerseNumbers([]);
      return;
    }

    const ranges = groupConsecutiveVerseRanges(unreadSelectedVerseNumbers);
    if (ranges.length === 0) return;

    setMarkingSelectedVerses(true);
    setBanner(null);

    try {
      const existingSignatures = todayChapterLogs.map((log) =>
        buildDailyLogSignature(log.book_code, log.chapter, log.start_verse, log.end_verse)
      );

      const result = await logFreeReadingVerseRanges({
        userId,
        bookCode,
        chapter,
        ranges,
        logDate: getLocalDateString(),
        existingSignatures,
      });

      if (result.error) {
        setBanner({
          type: 'error',
          text: `No se pudieron marcar los versículos: ${result.error}`,
        });
        return;
      }

      if (result.alreadyCoveredByFullChapter) {
        setBanner({
          type: 'info',
          text: `${currentBook.name} ${chapter} ya está marcado como capítulo completo hoy.`,
        });
        setSelectedVerseNumbers([]);
        return;
      }

      if (result.data.length === 0) {
        setBanner({
          type: 'info',
          text: `${selectedRefLabel} ya estaba registrado hoy.`,
        });
        setSelectedVerseNumbers([]);
        return;
      }

      setTodayLogs((prev) => [...result.data, ...prev]);
      setSelectedVerseNumbers([]);

      const savedRef = formatSelectedVersesReference(
        currentBook.name,
        chapter,
        unreadSelectedVerseNumbers
      );
      const offlineSuffix = result.queuedOffline
        ? ' (guardado sin conexión · se sincronizará al reconectar)'
        : '';

      const { coverage } = await fetchChapterVerseCoverage(userId, bookCode, chapter);
      if (coverage?.isComplete) {
        setBanner({
          type: 'success',
          text: `¡${savedRef} marcado${offlineSuffix}! Completaste todos los versículos de ${currentBook.name} ${chapter} (${coverage.totalVerses}/${coverage.totalVerses}) y ya cuenta en Biblia.`,
        });
      } else if (coverage) {
        setBanner({
          type: 'success',
          text: `${savedRef} marcado como leído hoy${offlineSuffix} (${coverage.coveredVersesCount}/${coverage.totalVerses} versículos).`,
        });
      } else {
        setBanner({
          type: 'success',
          text: `${savedRef} marcado como leído hoy${offlineSuffix}.`,
        });
      }
    } finally {
      setMarkingSelectedVerses(false);
    }
  }

  async function handleCopySelection() {
    if (!chapterData || selectedVerses.length === 0) return;
    const quote = formatVerseSelectionQuote(
      currentBook.name,
      chapter,
      selectedVerses,
      chapterData.translationShortName
    );
    await Clipboard.setStringAsync(quote);
    setBanner({
      type: 'success',
      text: `${selectedRefLabel} copiado al portapapeles.`,
    });
    setSelectedVerseNumbers([]);
  }

  function handleCiteInSoap() {
    if (!chapterData || selectedVerses.length === 0) return;
    const quote = formatVerseSelectionQuote(
      currentBook.name,
      chapter,
      selectedVerses,
      chapterData.translationShortName
    );
    router.navigate({
      pathname: '/(tabs)',
      params: {
        prefillSoapBook: currentBook.code,
        prefillSoapChapter: String(chapter),
        prefillSoapScripture: quote,
        prefillSoapTs: String(Date.now()),
      },
    });
  }

  function handleSendToPrayer() {
    if (!chapterData || selectedVerses.length === 0) return;
    const quote = formatVerseSelectionQuote(
      currentBook.name,
      chapter,
      selectedVerses,
      chapterData.translationShortName
    );
    router.navigate({
      pathname: '/(tabs)/prayers',
      params: {
        openNew: String(Date.now()),
        prefillPassage: selectedRefLabel,
        prefillDetails: quote,
      },
    });
  }

  async function handleMarkChapterAsRead() {
    if (!userId || markingRead) return;
    setMarkingRead(true);
    setBanner(null);

    try {
      // Si el capítulo pertenece al día activo del Plan Diario con el que se abrió el lector
      if (activePlanChapterTarget && initialPlanContext) {
        const plansRes = await fetchActivePlansWithCurrentDay(userId);
        if (plansRes.error) {
          setBanner({
            type: 'error',
            text: `No se pudo verificar tu plan diario: ${plansRes.error}`,
          });
          return;
        }

        const planState = plansRes.data.find((item) => item.plan.id === activePlanChapterTarget.planId);
        setActivePlanState(planState ?? null);
        setPlanStateLoaded(true);

        if (!planState || !planState.currentDayData) {
          setBanner({
            type: 'info',
            text: `${currentBook.name} ${chapter} ya no pertenece al día pendiente de tu plan.`,
          });
          return;
        }

        const expandedNow = expandPlanPortionChapters(planState.currentDayData.plan_portions);
        const matchingNow = expandedNow.filter(
          (item) => item.bookCode === bookCode && item.chapter === chapter
        );
        const targetItem =
          matchingNow.find((item) => !planState.completedLogsByKey[item.key]) ?? matchingNow[0];

        if (!targetItem) {
          setBanner({
            type: 'info',
            text: `${currentBook.name} ${chapter} ya no pertenece al día pendiente de tu plan.`,
          });
          return;
        }

        const existingPlanLog = planState.completedLogsByKey[targetItem.key];
        if (existingPlanLog) {
          setTodayLogs((prev) =>
            prev.some((row) => row.id === existingPlanLog.id) ? prev : [existingPlanLog, ...prev]
          );
          setBanner({
            type: 'info',
            text: `${currentBook.name} ${chapter} ya está marcado en tu plan diario.`,
          });
          return;
        }

        const result = await completePlanChapter({
          userId,
          enrollment: planState.enrollment,
          plan: planState.plan,
          currentDayPortions: planState.currentDayData.plan_portions,
          portionId: targetItem.portionId,
          bookCode,
          chapter,
          completedKeysBefore: Object.keys(planState.completedLogsByKey),
          logDate: getLocalDateString(),
        });

        if (result.error) {
          setBanner({
            type: 'error',
            text: `No se pudo marcar en tu plan diario: ${result.error}`,
          });
          return;
        }

        if (result.log) {
          const savedLog = result.log;
          setTodayLogs((prev) =>
            prev.some((row) => row.id === savedLog.id) ? prev : [savedLog, ...prev]
          );

          if (result.advancedToDay || result.completedPlan) {
            // Refrescar el estado del plan para reconocer de inmediato las porciones del nuevo día
            const refreshed = await fetchActivePlansWithCurrentDay(userId);
            if (!refreshed.error) {
              setActivePlanState(
                refreshed.data.find((item) => item.plan.id === planState.plan.id) ?? null
              );
            }
          } else {
            setActivePlanState({
              ...planState,
              completedLogsByKey: {
                ...planState.completedLogsByKey,
                [targetItem.key]: savedLog,
              },
            });
          }
        }
        setBanner({
          type: 'success',
          text: result.advancedToDay
            ? `¡${currentBook.name} ${chapter} marcado! Completaste el día y avanzaste al Día ${result.advancedToDay}.`
            : result.completedPlan
              ? `¡Felicidades! Completaste el plan "${planState.plan.title}".`
              : `${currentBook.name} ${chapter} marcado en tu plan diario${result.queuedOffline ? ' (sin conexión)' : ''}.`,
        });
        return;
      }

      // Registro unificado en Lectura Libre (`daily_logs`)
      const result = await logFreeReading({
        userId,
        bookCode,
        chapter,
        logDate: getLocalDateString(),
      });

      if (result.error) {
        setBanner({
          type: 'error',
          text: `No se pudo marcar como leído: ${result.error.message}`,
        });
        return;
      }

      if (result.data) {
        const savedLog = result.data;
        setTodayLogs((prev) =>
          prev.some((row) => row.id === savedLog.id) ? prev : [savedLog, ...prev]
        );
      }
      setBanner({
        type: 'success',
        text: result.queuedOffline
          ? `${currentBook.name} ${chapter} guardado sin conexión. Se sincronizará al reconectar.`
          : `${currentBook.name} ${chapter} marcado como leído hoy.`,
      });
    } finally {
      setMarkingRead(false);
    }
  }

  function handleNavigateChapter(targetBookCode: string, targetChapter: number) {
    cancelPendingAutoScroll();
    setBanner(null);
    setFocusedPassage(null);
    setBookCode(targetBookCode);
    setChapter(targetChapter);
  }

  function handleSelectBookFromPicker(book: BibleBook) {
    cancelPendingAutoScroll();
    setBanner(null);
    setFocusedPassage(null);
    setBookCode(book.code);
    setChapter(1);
    setBookPickerVisible(false);
  }

  const isVerseHighlightedByParam = useCallback(
    (verseNumber: number) => {
      if (!focusedPassage) return false;
      if (bookCode !== focusedPassage.bookCode || chapter !== focusedPassage.chapter) return false;
      const end = focusedPassage.endVerse ?? focusedPassage.startVerse;
      return verseNumber >= focusedPassage.startVerse && verseNumber <= end;
    },
    [bookCode, chapter, focusedPassage]
  );

  const chapterGridOptions = useMemo(
    () => Array.from({ length: currentBook.chapters }, (_, i) => i + 1),
    [currentBook.chapters]
  );

  return (
    <SafeAreaView
      style={[styles.container, { backgroundColor: palette.background }]}
      edges={['top', 'bottom']}
    >
      <StatusBar style={palette.statusBarStyle} />

      {/* Barra superior del Lector */}
      <View
        style={[
          styles.topBar,
          { backgroundColor: palette.surface, borderBottomColor: palette.border },
        ]}
      >
        <Pressable
          style={styles.iconBtn}
          onPress={() => router.back()}
          hitSlop={8}
          accessibilityLabel="Volver"
        >
          <Ionicons name="arrow-back" size={22} color={palette.textPrimary} />
        </Pressable>

        <View style={styles.passageControls}>
          <Pressable
            style={[styles.passagePill, { backgroundColor: palette.surfaceMuted }]}
            onPress={() => setBookPickerVisible(true)}
          >
            <Text
              style={[styles.passagePillText, { color: palette.textPrimary }]}
              numberOfLines={1}
            >
              {currentBook.name}
            </Text>
            <Ionicons name="chevron-down" size={14} color={palette.textSecondary} />
          </Pressable>

          <Pressable
            style={[styles.chapterPill, { backgroundColor: palette.surfaceMuted }]}
            onPress={() => setChapterPickerVisible(true)}
          >
            <Text style={[styles.passagePillText, { color: palette.textPrimary }]}>
              {chapter}
            </Text>
            <Ionicons name="chevron-down" size={13} color={palette.textSecondary} />
          </Pressable>
        </View>

        <View style={styles.topRightActions}>
          <Pressable
            style={[
              styles.translationPill,
              {
                borderColor: palette.border,
                backgroundColor: palette.background,
              },
            ]}
            onPress={() => setTranslationMenuVisible(true)}
            accessibilityRole="button"
            accessibilityLabel={`Cambiar versión bíblica, actual ${translationCode}`}
          >
            <Text style={[styles.translationPillText, { color: palette.accent }]}>
              {translationCode}
            </Text>
            <Ionicons name="chevron-down" size={12} color={palette.accent} />
          </Pressable>

          <Pressable
            style={[styles.aaBtn, { backgroundColor: palette.surfaceMuted }]}
            onPress={() => setSettingsVisible(true)}
            accessibilityLabel="Ajustes de lectura"
          >
            <Text style={[styles.aaBtnText, { color: palette.textPrimary }]}>Aa</Text>
          </Pressable>
        </View>
      </View>

      {/* Banners informativos */}
      {fallbackNotice ? (
        <View
          style={[
            styles.noticeBar,
            { backgroundColor: palette.surfaceMuted, borderBottomColor: palette.border },
          ]}
        >
          <Ionicons name="information-circle-outline" size={16} color={palette.accent} />
          <Text style={[styles.noticeText, { color: palette.textSecondary }]}>
            {fallbackNotice}
          </Text>
          <Pressable onPress={() => setFallbackNotice(null)} hitSlop={8}>
            <Ionicons name="close" size={15} color={palette.textSecondary} />
          </Pressable>
        </View>
      ) : null}

      {banner ? (
        <View
          style={[
            styles.bannerBar,
            banner.type === 'error'
              ? styles.bannerError
              : banner.type === 'info'
                ? styles.bannerInfo
                : styles.bannerSuccess,
          ]}
        >
          <Ionicons
            name={
              banner.type === 'error'
                ? 'alert-circle-outline'
                : banner.type === 'info'
                  ? 'information-circle-outline'
                  : 'checkmark-circle-outline'
            }
            size={16}
            color={
              banner.type === 'error'
                ? colors.danger
                : banner.type === 'info'
                  ? colors.primaryText
                  : colors.success
            }
          />
          <Text style={styles.bannerText}>{banner.text}</Text>
          <Pressable onPress={() => setBanner(null)} hitSlop={8}>
            <Ionicons name="close" size={15} color={colors.textSecondary} />
          </Pressable>
        </View>
      ) : null}

      {/* Cuerpo del capítulo */}
      {loading ? (
        <View style={styles.centerState}>
          <ActivityIndicator size="large" color={palette.accent} />
          <Text style={[styles.centerTitle, { color: palette.textPrimary }]}>
            Cargando {currentBook.name} {chapter}...
          </Text>
          <Text style={[styles.centerSubtitle, { color: palette.textSecondary }]}>
            Traducción {translationCode}
          </Text>
        </View>
      ) : errorMessage || !chapterData ? (
        <View style={styles.centerState}>
          <View style={[styles.errorIconWrap, { backgroundColor: palette.surfaceMuted }]}>
            <Ionicons name="cloud-offline-outline" size={28} color={palette.accent} />
          </View>
          <Text style={[styles.centerTitle, { color: palette.textPrimary }]}>
            No se pudo cargar {currentBook.name} {chapter}
          </Text>
          <Text style={[styles.centerSubtitle, { color: palette.textSecondary }]}>
            {errorMessage ?? 'Ocurrió un error al obtener el texto bíblico.'}
          </Text>
          <View style={styles.errorActions}>
            <Pressable
              style={[styles.retryBtn, { backgroundColor: palette.accent }]}
              onPress={() => void loadChapter(bookCode, chapter, translationCode, true)}
            >
              <Ionicons name="refresh-outline" size={16} color="#FFFFFF" />
              <Text style={styles.retryBtnText}>Reintentar</Text>
            </Pressable>
            <Pressable
              style={[
                styles.altTranslationBtn,
                { borderColor: palette.border, backgroundColor: palette.surface },
              ]}
              onPress={() => setTranslationMenuVisible(true)}
            >
              <Text style={[styles.altTranslationBtnText, { color: palette.textPrimary }]}>
                Cambiar traducción
              </Text>
            </Pressable>
          </View>
        </View>
      ) : (
        <FlatList
          key={`${chapterData.bookCode}:${chapterData.chapter}`}
          ref={versesListRef}
          style={styles.scroll}
          contentContainerStyle={[
            styles.scrollContent,
            selectedVerses.length > 0 && styles.scrollContentWithBar,
          ]}
          data={chapterData.verses}
          keyExtractor={(item) => String(item.number)}
          extraData={{
            selectedVerseSet,
            readVersesTodaySet,
            focusedToken: focusedPassage?.token ?? null,
            theme: preferences.theme,
            fontSize: preferences.fontSize,
            fontFamily: preferences.fontFamily,
            showVerseNumbers: preferences.showVerseNumbers,
          }}
          initialNumToRender={computedInitialNumToRender}
          maxToRenderPerBatch={30}
          windowSize={9}
          showsVerticalScrollIndicator
          onLayout={() => setListLayoutReady(true)}
          onScrollBeginDrag={() => {
            userDraggedRef.current = true;
            cancelPendingAutoScroll();
          }}
          onScrollToIndexFailed={handleScrollToIndexFailed}
          ListHeaderComponent={
            <View style={styles.chapterHeader}>
              <View style={styles.chapterTitleRow}>
                <Text
                  style={[
                    styles.chapterBookTitle,
                    { color: palette.textPrimary, fontFamily: readerFontFamily },
                  ]}
                >
                  {chapterData.bookName} {chapterData.chapter}
                </Text>
                <View style={styles.chapterBadgesRow}>
                  {readVersesTodaySet.size > 0 && !isMarkedReadToday ? (
                    <View
                      style={[
                        styles.readProgressBadge,
                        { backgroundColor: palette.readTodayBg },
                      ]}
                    >
                      <Ionicons
                        name="checkmark-circle-outline"
                        size={12}
                        color={palette.readTodayAccent}
                      />
                      <Text
                        style={[
                          styles.readProgressBadgeText,
                          { color: palette.readTodayAccent },
                        ]}
                      >
                        {readVersesTodaySet.size}/{readStateToday.totalVerses} hoy
                      </Text>
                    </View>
                  ) : null}
                  {fromCache ? (
                    <View style={[styles.cacheBadge, { backgroundColor: palette.surfaceMuted }]}>
                      <Ionicons name="cloud-done-outline" size={12} color={palette.accent} />
                      <Text style={[styles.cacheBadgeText, { color: palette.textSecondary }]}>
                        Offline listo
                      </Text>
                    </View>
                  ) : null}
                </View>
              </View>
              <Text style={[styles.chapterMeta, { color: palette.textSecondary }]}>
                {chapterData.translationFullName} ({chapterData.translationShortName}) · Toca uno o
                varios versículos para marcarlos como leídos, citar en tu Diario o copiar.
              </Text>
            </View>
          }
          renderItem={({ item: verse }) => (
            <ReaderVerseRow
              verse={verse}
              isSelected={selectedVerseSet.has(verse.number)}
              isHighlighted={isVerseHighlightedByParam(verse.number)}
              isReadToday={readVersesTodaySet.has(verse.number)}
              showVerseNumbers={preferences.showVerseNumbers}
              palette={palette}
              fontMetrics={fontMetrics}
              readerFontFamily={readerFontFamily}
              styles={styles}
              onToggle={handleToggleVerse}
            />
          )}
          ListFooterComponent={
            <View style={[styles.licenseFooter, { borderTopColor: palette.border }]}>
              <Text style={[styles.licenseText, { color: palette.textSecondary }]}>
                {chapterData.licenseLabel}
              </Text>
            </View>
          }
        />
      )}

      {/* Barra flotante contextual estilo Stitch para versículos seleccionados */}
      {selectedVerses.length > 0 ? (
        <View
          style={[
            styles.selectionCard,
            { backgroundColor: palette.surface, borderColor: palette.border },
          ]}
        >
          <View style={styles.selectionTopRow}>
            <Text style={[styles.selectionRefText, { color: palette.textPrimary }]}>
              {selectedRefLabel}
            </Text>

            <View style={styles.selectionTopRight}>
              <Pressable
                style={[
                  styles.selMarkPill,
                  allSelectedVersesReadToday
                    ? styles.selActionReadDone
                    : styles.selActionMarkRead,
                  (!userId || markingSelectedVerses) && styles.navBtnDisabled,
                ]}
                disabled={!userId || markingSelectedVerses}
                onPress={() => void handleMarkSelectedVersesRead()}
                accessibilityRole="button"
                accessibilityLabel={
                  allSelectedVersesReadToday
                    ? 'Versículos ya marcados como leídos hoy'
                    : `Marcar ${selectedRefLabel} como leído`
                }
              >
                {markingSelectedVerses ? (
                  <ActivityIndicator size="small" color={colors.primaryText} />
                ) : (
                  <Ionicons
                    name={
                      allSelectedVersesReadToday
                        ? 'checkmark-done-circle'
                        : 'checkmark-circle-outline'
                    }
                    size={14}
                    color={colors.primaryText}
                  />
                )}
                <Text style={styles.selMarkPillText} numberOfLines={1}>
                  {allSelectedVersesReadToday ? 'Leído' : 'Marcar leído'}
                </Text>
              </Pressable>

              <Pressable
                onPress={() => setSelectedVerseNumbers([])}
                hitSlop={8}
                accessibilityLabel="Limpiar selección"
              >
                <Ionicons name="close" size={20} color={palette.textSecondary} />
              </Pressable>
            </View>
          </View>

          <View style={styles.selectionTilesRow}>
            <Pressable
              style={[styles.selTile, { backgroundColor: palette.surfaceMuted }]}
              onPress={() => void handleCopySelection()}
              accessibilityRole="button"
              accessibilityLabel={`Copiar ${selectedRefLabel}`}
            >
              <Ionicons name="copy-outline" size={19} color={palette.textPrimary} />
              <Text style={[styles.selTileText, { color: palette.textPrimary }]}>Copiar</Text>
            </Pressable>

            <Pressable
              style={[styles.selTile, { backgroundColor: colors.accentSoft }]}
              onPress={handleCiteInSoap}
              accessibilityRole="button"
              accessibilityLabel={`Citar ${selectedRefLabel} en Diario Devocional`}
            >
              <Ionicons name="create-outline" size={19} color={colors.accentText} />
              <Text style={[styles.selTileText, { color: colors.accentText }]}>
                Citar en Diario
              </Text>
            </Pressable>

            <Pressable
              style={[styles.selTile, { backgroundColor: colors.prayerSoft }]}
              onPress={handleSendToPrayer}
              accessibilityRole="button"
              accessibilityLabel={`Crear petición de oración con ${selectedRefLabel}`}
            >
              <Ionicons name="heart" size={19} color={colors.prayerText} />
              <Text style={[styles.selTileText, { color: colors.prayerText }]}>Orar esto</Text>
            </Pressable>
          </View>
        </View>
      ) : null}

      {/* Barra inferior: navegación de capítulos + marcar como leído */}
      <View
        style={[
          styles.bottomBar,
          { backgroundColor: palette.surface, borderTopColor: palette.border },
        ]}
      >
        <Pressable
          style={[styles.chapterNavTextBtn, !prevChapter && styles.navBtnDisabled]}
          disabled={!prevChapter}
          onPress={() =>
            prevChapter && handleNavigateChapter(prevChapter.bookCode, prevChapter.chapter)
          }
          accessibilityLabel="Capítulo anterior"
        >
          <Ionicons name="chevron-back" size={16} color={palette.textSecondary} />
          <Text style={[styles.chapterNavLabel, { color: palette.textSecondary }]} numberOfLines={1}>
            {prevChapter ? `Cap. ${prevChapter.chapter}` : 'Inicio'}
          </Text>
        </Pressable>

        <Pressable
          style={[
            styles.markReadBtn,
            isMarkedReadToday
              ? styles.markReadBtnDone
              : {
                  backgroundColor: colors.primary,
                  borderBottomWidth: 2,
                  borderBottomColor: colors.primaryDark,
                },
            markingRead && styles.navBtnDisabled,
          ]}
          disabled={markingRead || isMarkedReadToday || !userId}
          onPress={() => void handleMarkChapterAsRead()}
        >
          {markingRead ? (
            <ActivityIndicator size="small" color={colors.onPrimary} />
          ) : (
            <>
              <Ionicons
                name={isMarkedReadToday ? 'checkmark-done-circle' : 'checkmark-circle'}
                size={18}
                color={isMarkedReadToday ? colors.primaryText : colors.onPrimary}
              />
              <Text
                style={[
                  styles.markReadBtnText,
                  isMarkedReadToday && styles.markReadBtnTextDone,
                ]}
                numberOfLines={1}
              >
                {isActivePlanTarget && isPlanTargetCompleted
                  ? 'Leído'
                  : isActivePlanTarget
                    ? 'Completar día'
                    : isMarkedReadToday
                      ? 'Leído hoy'
                      : 'Marcar leído'}
              </Text>
            </>
          )}
        </Pressable>

        <Pressable
          style={[styles.chapterNavTextBtn, !nextChapter && styles.navBtnDisabled]}
          disabled={!nextChapter}
          onPress={() =>
            nextChapter && handleNavigateChapter(nextChapter.bookCode, nextChapter.chapter)
          }
          accessibilityLabel="Capítulo siguiente"
        >
          <Text style={[styles.chapterNavLabel, { color: palette.textSecondary }]} numberOfLines={1}>
            {nextChapter ? `Cap. ${nextChapter.chapter}` : 'Fin'}
          </Text>
          <Ionicons name="chevron-forward" size={16} color={palette.textSecondary} />
        </Pressable>
      </View>

      {/* Dropdown rápido de versión bíblica */}
      <Modal
        visible={translationMenuVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setTranslationMenuVisible(false)}
      >
        <Pressable
          style={styles.dropdownBackdrop}
          onPress={() => setTranslationMenuVisible(false)}
        >
          <View
            style={[
              styles.dropdownMenu,
              {
                top: insets.top + 54,
                backgroundColor: palette.surface,
                borderColor: palette.border,
              },
            ]}
          >
            {ACTIVE_BIBLE_TRANSLATIONS.map((item, idx) => {
              const selected = item.code === translationCode;
              const isOffline = offlineTranslationCodes.has(item.code);
              return (
                <Pressable
                  key={item.code}
                  style={({ pressed }) => [
                    styles.dropdownItem,
                    idx > 0 && { borderTopWidth: 1, borderTopColor: palette.border },
                    selected && { backgroundColor: palette.surfaceMuted },
                    pressed && { opacity: 0.75 },
                  ]}
                  onPress={() => handleSelectTranslation(item.code)}
                  accessibilityRole="menuitem"
                  accessibilityState={{ selected }}
                >
                  <View style={styles.dropdownItemCopy}>
                    <View style={styles.dropdownItemTopRow}>
                      <Text
                        style={[
                          styles.dropdownItemCode,
                          { color: selected ? palette.accent : palette.textPrimary },
                        ]}
                      >
                        {item.shortName}
                      </Text>
                      {isOffline ? (
                        <View
                          style={[
                            styles.dropdownOfflineBadge,
                            { backgroundColor: palette.surfaceMuted },
                          ]}
                        >
                          <Text
                            style={[
                              styles.dropdownOfflineText,
                              { color: palette.accent },
                            ]}
                          >
                            Offline
                          </Text>
                        </View>
                      ) : null}
                    </View>
                    <Text
                      style={[styles.dropdownItemName, { color: palette.textSecondary }]}
                      numberOfLines={1}
                    >
                      {item.fullName}
                    </Text>
                  </View>
                  {selected ? (
                    <Ionicons name="checkmark" size={18} color={palette.accent} />
                  ) : null}
                </Pressable>
              );
            })}
          </View>
        </Pressable>
      </Modal>

      {/* Modal Ajustes del Lector */}
      <ReaderSettingsSheet
        visible={settingsVisible}
        preferences={preferences}
        currentTranslation={translationCode}
        cachedChaptersCount={cachedCount}
        onClose={() => setSettingsVisible(false)}
        onApply={handleApplyReaderSettings}
        onClearCache={() => void handleClearCache()}
      />

      {/* Modal Selector de Libro */}
      <BookPickerModal
        visible={bookPickerVisible}
        selectedBookCode={currentBook.code}
        onSelect={handleSelectBookFromPicker}
        onClose={() => setBookPickerVisible(false)}
      />

      {/* Modal Selector Rápido de Capítulo */}
      <Modal
        visible={chapterPickerVisible}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setChapterPickerVisible(false)}
      >
        <SafeAreaView style={styles.pickerModalContainer} edges={['top', 'bottom']}>
          <View style={styles.pickerModalHeader}>
            <View style={{ flex: 1 }}>
              <Text style={styles.pickerModalTitle}>Capítulos de {currentBook.name}</Text>
              <Text style={styles.pickerModalSub}>
                Elige un capítulo (1–{currentBook.chapters})
              </Text>
            </View>
            <Pressable
              style={styles.pickerCloseBtn}
              onPress={() => setChapterPickerVisible(false)}
              hitSlop={8}
            >
              <Ionicons name="close" size={22} color={colors.textPrimary} />
            </Pressable>
          </View>

          <FlatList
            data={chapterGridOptions}
            keyExtractor={(item) => String(item)}
            numColumns={5}
            contentContainerStyle={styles.chapterGridContent}
            columnWrapperStyle={styles.chapterGridRow}
            renderItem={({ item }) => {
              const selected = item === chapter;
              return (
                <Pressable
                  style={[
                    styles.chapterGridCell,
                    selected && styles.chapterGridCellSelected,
                  ]}
                  onPress={() => {
                    setChapterPickerVisible(false);
                    handleNavigateChapter(currentBook.code, item);
                  }}
                >
                  <Text
                    style={[
                      styles.chapterGridText,
                      selected && styles.chapterGridTextSelected,
                    ]}
                  >
                    {item}
                  </Text>
                </Pressable>
              );
            }}
          />
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    container: {
      flex: 1,
    },
    topBar: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 12,
      paddingVertical: 10,
      borderBottomWidth: 1,
      gap: 8,
    },
    iconBtn: {
      width: 36,
      height: 36,
      borderRadius: 10,
      alignItems: 'center',
      justifyContent: 'center',
    },
    passageControls: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    passagePill: {
      flexShrink: 1,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 10,
      paddingVertical: 7,
      borderRadius: 10,
    },
    chapterPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 3,
      paddingHorizontal: 10,
      paddingVertical: 7,
      borderRadius: 10,
    },
    passagePillText: {
      fontSize: 14,
      fontWeight: '700',
    },
    topRightActions: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    translationPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 3,
      borderWidth: 1,
      borderRadius: 10,
      paddingHorizontal: 9,
      paddingVertical: 6,
    },
    translationPillText: {
      fontSize: 12,
      fontWeight: '800',
    },
    dropdownBackdrop: {
      flex: 1,
      backgroundColor: 'rgba(0,0,0,0.22)',
    },
    dropdownMenu: {
      position: 'absolute',
      right: 12,
      width: 248,
      borderRadius: 14,
      borderWidth: 1,
      overflow: 'hidden',
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.16,
      shadowRadius: 14,
      elevation: 8,
    },
    dropdownItem: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
      paddingHorizontal: 13,
      paddingVertical: 10,
    },
    dropdownItemCopy: {
      flex: 1,
      gap: 1,
    },
    dropdownItemTopRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    dropdownItemCode: {
      fontFamily: Fonts.bodyBold,
      fontSize: 13.5,
      fontWeight: '700',
    },
    dropdownOfflineBadge: {
      borderRadius: 999,
      paddingHorizontal: 6,
      paddingVertical: 1,
    },
    dropdownOfflineText: {
      fontFamily: Fonts.bodyBold,
      fontSize: 9.5,
      fontWeight: '700',
    },
    dropdownItemName: {
      fontFamily: Fonts.bodyMedium,
      fontSize: 11.5,
    },
    aaBtn: {
      width: 36,
      height: 34,
      borderRadius: 10,
      alignItems: 'center',
      justifyContent: 'center',
    },
    aaBtnText: {
      fontSize: 14,
      fontWeight: '800',
    },
    noticeBar: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      paddingHorizontal: 14,
      paddingVertical: 9,
      borderBottomWidth: 1,
    },
    noticeText: {
      flex: 1,
      fontSize: 12,
      lineHeight: 17,
    },
    bannerBar: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      paddingHorizontal: 14,
      paddingVertical: 9,
      borderBottomWidth: 1,
    },
    bannerSuccess: {
      backgroundColor: colors.successSoft,
      borderBottomColor: colors.successBorder,
    },
    bannerInfo: {
      backgroundColor: colors.primaryLight,
      borderBottomColor: colors.primaryBorder,
    },
    bannerError: {
      backgroundColor: colors.dangerSoft,
      borderBottomColor: colors.dangerBorder,
    },
    bannerText: {
      flex: 1,
      fontSize: 12,
      fontWeight: '600',
      color: colors.textPrimary,
      lineHeight: 17,
    },
    centerState: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: 28,
      gap: 10,
    },
    errorIconWrap: {
      width: 56,
      height: 56,
      borderRadius: 18,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: 4,
    },
    centerTitle: {
      fontSize: 17,
      fontWeight: '700',
      textAlign: 'center',
    },
    centerSubtitle: {
      fontSize: 13,
      textAlign: 'center',
      lineHeight: 19,
    },
    errorActions: {
      flexDirection: 'row',
      gap: 10,
      marginTop: 8,
    },
    retryBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: 16,
      paddingVertical: 11,
      borderRadius: 12,
    },
    retryBtnText: {
      color: '#FFFFFF',
      fontWeight: '700',
      fontSize: 14,
    },
    altTranslationBtn: {
      borderWidth: 1,
      paddingHorizontal: 14,
      paddingVertical: 11,
      borderRadius: 12,
    },
    altTranslationBtnText: {
      fontWeight: '700',
      fontSize: 14,
    },
    scroll: {
      flex: 1,
    },
    scrollContent: {
      paddingHorizontal: 18,
      paddingTop: 18,
      paddingBottom: 32,
    },
    scrollContentWithBar: {
      paddingBottom: 92,
    },
    chapterHeader: {
      marginBottom: 18,
      gap: 5,
    },
    chapterTitleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
    },
    chapterBadgesRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    readProgressBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 9,
      paddingVertical: 4,
      borderRadius: 999,
    },
    readProgressBadgeText: {
      fontSize: 11,
      fontWeight: '700',
    },
    chapterBookTitle: {
      fontSize: 26,
      fontWeight: '800',
      letterSpacing: -0.3,
    },
    cacheBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 9,
      paddingVertical: 4,
      borderRadius: 999,
    },
    cacheBadgeText: {
      fontSize: 11,
      fontWeight: '600',
    },
    chapterMeta: {
      fontSize: 12,
      lineHeight: 17,
    },
    versesList: {
      gap: 4,
    },
    verseBlock: {
      gap: 6,
    },
    sectionHeading: {
      fontWeight: '800',
      marginTop: 14,
      marginBottom: 4,
      lineHeight: 24,
    },
    verseRow: {
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: 'transparent',
    },
    verseText: {
      fontWeight: '400',
    },
    verseNumber: {
      fontWeight: '800',
    },
    licenseFooter: {
      marginTop: 26,
      paddingTop: 14,
      borderTopWidth: 1,
      alignItems: 'center',
    },
    licenseText: {
      fontSize: 11,
      textAlign: 'center',
    },
    selectionCard: {
      marginHorizontal: 14,
      marginBottom: 8,
      borderRadius: 20,
      borderWidth: 1,
      padding: 14,
      gap: 12,
      elevation: 4,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 3 },
      shadowOpacity: 0.12,
      shadowRadius: 8,
    },
    selectionTopRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
    },
    selectionTopRight: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
    },
    selectionRefText: {
      fontFamily: Fonts.bodyBold,
      fontSize: 13.5,
      fontWeight: '700',
    },
    selMarkPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      borderRadius: 999,
      paddingHorizontal: 10,
      paddingVertical: 5,
    },
    selMarkPillText: {
      fontFamily: Fonts.bodyBold,
      fontSize: 11.5,
      fontWeight: '700',
      color: colors.primaryText,
    },
    selectionTilesRow: {
      flexDirection: 'row',
      gap: 8,
    },
    selTile: {
      flex: 1,
      borderRadius: 14,
      paddingVertical: 12,
      paddingHorizontal: 6,
      alignItems: 'center',
      justifyContent: 'center',
      gap: 5,
    },
    selTileText: {
      fontFamily: Fonts.bodyBold,
      fontSize: 11.5,
      fontWeight: '700',
      textAlign: 'center',
    },
    chapterNavTextBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 3,
      paddingVertical: 8,
      paddingHorizontal: 6,
      minWidth: 74,
      justifyContent: 'center',
    },
    chapterNavLabel: {
      fontFamily: Fonts.bodySemiBold,
      fontSize: 13,
      fontWeight: '600',
    },
    selActionMarkRead: {
      backgroundColor: colors.successSoft,
      borderWidth: 1,
      borderColor: colors.successBorder,
    },
    selActionReadDone: {
      backgroundColor: colors.successSoft,
      borderWidth: 1,
      borderColor: colors.successBorder,
      opacity: 0.82,
    },
    selActionMarkReadText: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.success,
    },
    selActionPrimary: {
      backgroundColor: colors.primary,
    },
    selActionText: {
      fontSize: 13,
      fontWeight: '700',
    },
    selActionPrimaryText: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.onPrimary,
    },
    bottomBar: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      paddingHorizontal: 14,
      paddingVertical: 10,
      borderTopWidth: 1,
    },
    navBtn: {
      width: 44,
      height: 44,
      borderRadius: 12,
      alignItems: 'center',
      justifyContent: 'center',
    },
    navBtnDisabled: {
      opacity: 0.45,
    },
    markReadBtn: {
      flex: 1,
      height: 44,
      borderRadius: 12,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 7,
      paddingHorizontal: 12,
    },
    markReadBtnDone: {
      backgroundColor: colors.successSoft,
      borderWidth: 1,
      borderColor: colors.successBorder,
    },
    markReadBtnText: {
      fontSize: 14,
      fontWeight: '700',
      color: colors.onPrimary,
    },
    markReadBtnTextDone: {
      color: colors.success,
    },
    pickerModalContainer: {
      flex: 1,
      backgroundColor: colors.background,
    },
    pickerModalHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 18,
      paddingVertical: 14,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    pickerModalTitle: {
      fontSize: 19,
      fontWeight: '800',
      color: colors.textPrimary,
    },
    pickerModalSub: {
      fontSize: 13,
      color: colors.textSecondary,
      marginTop: 2,
    },
    pickerCloseBtn: {
      width: 36,
      height: 36,
      borderRadius: 999,
      backgroundColor: colors.surfaceMuted,
      alignItems: 'center',
      justifyContent: 'center',
    },
    chapterGridContent: {
      padding: 16,
      gap: 8,
    },
    chapterGridRow: {
      gap: 8,
      marginBottom: 8,
    },
    chapterGridCell: {
      flex: 1,
      maxWidth: '19%',
      aspectRatio: 1.15,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    chapterGridCellSelected: {
      backgroundColor: colors.primary,
      borderColor: colors.primary,
    },
    chapterGridText: {
      fontSize: 15,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    chapterGridTextSelected: {
      color: colors.onPrimary,
    },
  });
}

interface ReaderVerseRowProps {
  verse: BibleVerse;
  isSelected: boolean;
  isHighlighted: boolean;
  isReadToday: boolean;
  showVerseNumbers: boolean;
  palette: (typeof READER_THEMES)[keyof typeof READER_THEMES];
  fontMetrics: (typeof READER_FONT_METRICS)[keyof typeof READER_FONT_METRICS];
  readerFontFamily: string | undefined;
  styles: ReturnType<typeof createStyles>;
  onToggle: (verseNumber: number) => void;
}

const ReaderVerseRow = memo(function ReaderVerseRow({
  verse,
  isSelected,
  isHighlighted,
  isReadToday,
  showVerseNumbers,
  palette,
  fontMetrics,
  readerFontFamily,
  styles,
  onToggle,
}: ReaderVerseRowProps) {
  return (
    <View style={styles.verseBlock}>
      {verse.heading ? (
        <Text
          style={[
            styles.sectionHeading,
            {
              color: palette.accent,
              fontSize: fontMetrics.headingSize,
              fontFamily: readerFontFamily,
            },
          ]}
        >
          {verse.heading}
        </Text>
      ) : null}

      <Pressable
        style={[
          styles.verseRow,
          isReadToday &&
            !isSelected &&
            !isHighlighted && {
              backgroundColor: palette.readTodayBg,
              borderLeftWidth: 3,
              borderLeftColor: palette.readTodayAccent,
            },
          isHighlighted &&
            !isSelected && {
              backgroundColor: palette.highlightBg,
              borderColor: palette.border,
              borderLeftWidth: 3,
              borderLeftColor: isReadToday ? palette.readTodayAccent : palette.accent,
            },
          isSelected && {
            backgroundColor: palette.selectedBg,
            borderColor: palette.selectedBorder,
          },
        ]}
        onPress={() => onToggle(verse.number)}
      >
        <Text
          style={[
            styles.verseText,
            {
              color: palette.textPrimary,
              fontSize: fontMetrics.verseSize,
              lineHeight: fontMetrics.lineHeight,
              fontFamily: readerFontFamily,
            },
          ]}
        >
          {showVerseNumbers ? (
            <Text
              style={[
                styles.verseNumber,
                {
                  color: palette.verseNumber,
                  fontSize: Math.max(12, fontMetrics.verseSize - 4),
                },
              ]}
            >
              {verse.number}{' '}
            </Text>
          ) : null}
          {verse.text}
        </Text>
      </Pressable>
    </View>
  );
});
