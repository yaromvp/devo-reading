import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Clipboard from 'expo-clipboard';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import {
  BIBLE_BOOK_MAP,
  BIBLE_BOOKS,
  buildPlanChapterKey,
  formatSelectedVersesReference,
  formatVerseSelectionQuote,
  getAdjacentChapter,
  getLocalDateString,
  resolveReadableTranslation,
  type ActiveBibleTranslationCode,
  type BibleBook,
  type BibleChapterContent,
} from '@reading-devo/shared';
import { BookPickerModal } from '@/components/daily/BookPickerModal';
import { ReaderSettingsSheet } from '@/components/reader/ReaderSettingsSheet';
import { useAuth } from '@/context/AuthContext';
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
import {
  completePlanChapter,
  fetchActivePlansWithCurrentDay,
} from '@/services/planService';
import {
  fetchDailyLogsByDate,
  logFreeReading,
} from '@/services/readingService';
import type { ThemeColors } from '@/theme/colors';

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
 * - Permite marcar el capítulo como leído (plan o lectura libre) alimentando `daily_logs`, Calendario y Biblia 66.
 */
export default function BibleReaderScreen() {
  const { user, profile } = useAuth();
  const { colors } = useTheme();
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
  const [translationCode, setTranslationCode] = useState<ActiveBibleTranslationCode>(
    initialTranslationResolved.translation.code
  );
  const [fallbackNotice, setFallbackNotice] = useState<string | null>(
    initialTranslationResolved.fallbackNotice
  );

  const [preferences, setPreferences] = useState<BibleReaderPreferences>(
    DEFAULT_READER_PREFERENCES
  );
  const [chapterData, setChapterData] = useState<BibleChapterContent | null>(null);
  const [fromCache, setFromCache] = useState(false);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [cachedCount, setCachedCount] = useState(0);

  // Selección de versículos
  const [selectedVerseNumbers, setSelectedVerseNumbers] = useState<number[]>([]);
  const [banner, setBanner] = useState<ReaderBanner | null>(null);

  // Estado de lectura marcada hoy
  const [isMarkedReadToday, setIsMarkedReadToday] = useState(false);
  const [markingRead, setMarkingRead] = useState(false);

  // Modales del lector
  const [settingsVisible, setSettingsVisible] = useState(false);
  const [bookPickerVisible, setBookPickerVisible] = useState(false);
  const [chapterPickerVisible, setChapterPickerVisible] = useState(false);

  const scrollViewRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const requestSeqRef = useRef(0);
  const userId = user?.id ?? null;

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

  const isActivePlanTarget = useMemo(
    () =>
      Boolean(
        initialPlanContext &&
          initialPlanContext.bookCode === bookCode &&
          initialPlanContext.chapter === chapter
      ),
    [bookCode, chapter, initialPlanContext]
  );

  // Cargar preferencias y contador de caché una vez
  useEffect(() => {
    let active = true;
    void (async () => {
      const [prefs, count] = await Promise.all([
        loadBibleReaderPreferences(),
        getBibleReaderCacheCount(),
      ]);
      if (!active) return;
      setPreferences(prefs);
      setCachedCount(count);
    })();
    return () => {
      active = false;
    };
  }, []);

  const loadChapter = useCallback(
    async (
      targetBook: string,
      targetChapter: number,
      targetTranslation: ActiveBibleTranslationCode,
      forceRefresh = false
    ) => {
      const seq = ++requestSeqRef.current;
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
        scrollViewRef.current?.scrollTo({ y: 0, animated: false });
      }

      const count = await getBibleReaderCacheCount();
      if (seq === requestSeqRef.current) {
        setCachedCount(count);
      }
    },
    []
  );

  useEffect(() => {
    void loadChapter(bookCode, chapter, translationCode, false);
  }, [bookCode, chapter, translationCode, loadChapter]);

  // Verificar si este capítulo ya fue registrado hoy en `daily_logs`
  useEffect(() => {
    let active = true;
    if (!userId) {
      setIsMarkedReadToday(false);
      return;
    }

    void (async () => {
      const todayIso = getLocalDateString();
      const { data } = await fetchDailyLogsByDate(userId, todayIso);
      if (!active) return;
      const alreadyLogged = (data ?? []).some(
        (log) =>
          log.book_code === bookCode &&
          log.chapter === chapter &&
          log.start_verse == null
      );
      setIsMarkedReadToday(alreadyLogged);
    })();

    return () => {
      active = false;
    };
  }, [bookCode, chapter, userId]);

  function handleApplyReaderSettings(
    nextPrefs: BibleReaderPreferences,
    nextTranslation: ActiveBibleTranslationCode
  ) {
    setPreferences(nextPrefs);
    void saveBibleReaderPreferences(nextPrefs);
    if (nextTranslation !== translationCode) {
      setFallbackNotice(null);
      setTranslationCode(nextTranslation);
    }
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

  function handleToggleVerse(verseNumber: number) {
    setSelectedVerseNumbers((prev) =>
      prev.includes(verseNumber)
        ? prev.filter((item) => item !== verseNumber)
        : [...prev, verseNumber].sort((a, b) => a - b)
    );
  }

  const selectedVerses = useMemo(() => {
    if (!chapterData || selectedVerseNumbers.length === 0) return [];
    const selectedSet = new Set(selectedVerseNumbers);
    return chapterData.verses.filter((verse) => selectedSet.has(verse.number));
  }, [chapterData, selectedVerseNumbers]);

  const selectedRefLabel = useMemo(
    () => formatSelectedVersesReference(currentBook.name, chapter, selectedVerseNumbers),
    [chapter, currentBook.name, selectedVerseNumbers]
  );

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
      // Si se abrió desde una porción activa de un Plan Diario, registrar vinculado al plan
      if (isActivePlanTarget && initialPlanContext) {
        const plansRes = await fetchActivePlansWithCurrentDay(userId);
        const planState = plansRes.data.find((item) => item.plan.id === initialPlanContext.planId);
        const key = buildPlanChapterKey(initialPlanContext.planPortionId, chapter);

        if (planState && planState.currentDayData && !planState.completedLogsByKey[key]) {
          const result = await completePlanChapter({
            userId,
            enrollment: planState.enrollment,
            plan: planState.plan,
            currentDayPortions: planState.currentDayData.plan_portions,
            portionId: initialPlanContext.planPortionId,
            bookCode,
            chapter,
            completedKeysBefore: Object.keys(planState.completedLogsByKey),
            logDate: getLocalDateString(),
          });

          if (!result.error) {
            setIsMarkedReadToday(true);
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
        }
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

      setIsMarkedReadToday(true);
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
    setBanner(null);
    setBookCode(targetBookCode);
    setChapter(targetChapter);
  }

  function handleSelectBookFromPicker(book: BibleBook) {
    setBanner(null);
    setBookCode(book.code);
    setChapter(1);
    setBookPickerVisible(false);
  }

  const isVerseHighlightedByParam = useCallback(
    (verseNumber: number) => {
      if (bookCode !== initialBookCode || chapter !== initialChapter) return false;
      if (initialStartVerse == null) return false;
      const end = initialEndVerse ?? initialStartVerse;
      return verseNumber >= initialStartVerse && verseNumber <= end;
    },
    [bookCode, chapter, initialBookCode, initialChapter, initialEndVerse, initialStartVerse]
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
            onPress={() => setSettingsVisible(true)}
          >
            <Text style={[styles.translationPillText, { color: palette.accent }]}>
              {translationCode}
            </Text>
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
              onPress={() => setSettingsVisible(true)}
            >
              <Text style={[styles.altTranslationBtnText, { color: palette.textPrimary }]}>
                Cambiar traducción
              </Text>
            </Pressable>
          </View>
        </View>
      ) : (
        <ScrollView
          ref={scrollViewRef}
          style={styles.scroll}
          contentContainerStyle={[
            styles.scrollContent,
            selectedVerses.length > 0 && styles.scrollContentWithBar,
          ]}
          showsVerticalScrollIndicator
        >
          {/* Cabecera del capítulo */}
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
              {fromCache ? (
                <View style={[styles.cacheBadge, { backgroundColor: palette.surfaceMuted }]}>
                  <Ionicons name="cloud-done-outline" size={12} color={palette.accent} />
                  <Text style={[styles.cacheBadgeText, { color: palette.textSecondary }]}>
                    Offline listo
                  </Text>
                </View>
              ) : null}
            </View>
            <Text style={[styles.chapterMeta, { color: palette.textSecondary }]}>
              {chapterData.translationFullName} ({chapterData.translationShortName}) · Toca uno o
              varios versículos para citar en SOAP o copiar.
            </Text>
          </View>

          {/* Versículos */}
          <View style={styles.versesList}>
            {chapterData.verses.map((verse) => {
              const isSelected = selectedVerseNumbers.includes(verse.number);
              const isHighlighted = isVerseHighlightedByParam(verse.number);

              return (
                <View key={verse.number} style={styles.verseBlock}>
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
                      isHighlighted &&
                        !isSelected && {
                          backgroundColor: palette.highlightBg,
                          borderColor: palette.border,
                        },
                      isSelected && {
                        backgroundColor: palette.selectedBg,
                        borderColor: palette.selectedBorder,
                      },
                    ]}
                    onPress={() => handleToggleVerse(verse.number)}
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
                      {preferences.showVerseNumbers ? (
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
            })}
          </View>

          {/* Pie de atribución y licencia */}
          <View style={[styles.licenseFooter, { borderTopColor: palette.border }]}>
            <Text style={[styles.licenseText, { color: palette.textSecondary }]}>
              {chapterData.licenseLabel}
            </Text>
          </View>
        </ScrollView>
      )}

      {/* Barra flotante de acciones para versículos seleccionados */}
      {selectedVerses.length > 0 ? (
        <View
          style={[
            styles.selectionBar,
            { backgroundColor: palette.surface, borderTopColor: palette.border },
          ]}
        >
          <View style={styles.selectionTopRow}>
            <Text style={[styles.selectionRefText, { color: palette.textPrimary }]}>
              {selectedRefLabel} ({selectedVerses.length}{' '}
              {selectedVerses.length === 1 ? 'versículo' : 'versículos'})
            </Text>
            <Pressable onPress={() => setSelectedVerseNumbers([])} hitSlop={8}>
              <Text style={[styles.clearSelectionText, { color: palette.textSecondary }]}>
                Limpiar
              </Text>
            </Pressable>
          </View>
          <View style={styles.selectionActionsRow}>
            <Pressable
              style={[styles.selActionBtn, { backgroundColor: palette.surfaceMuted }]}
              onPress={() => void handleCopySelection()}
            >
              <Ionicons name="copy-outline" size={16} color={palette.textPrimary} />
              <Text style={[styles.selActionText, { color: palette.textPrimary }]}>Copiar</Text>
            </Pressable>

            <Pressable
              style={[styles.selActionBtn, styles.selActionPrimary]}
              onPress={handleCiteInSoap}
            >
              <Ionicons name="create-outline" size={16} color={colors.onPrimary} />
              <Text style={styles.selActionPrimaryText}>Citar en SOAP</Text>
            </Pressable>

            <Pressable
              style={[styles.selActionBtn, { backgroundColor: palette.surfaceMuted }]}
              onPress={handleSendToPrayer}
            >
              <Ionicons name="heart-outline" size={16} color={palette.accent} />
              <Text style={[styles.selActionText, { color: palette.accent }]}>Oración</Text>
            </Pressable>
          </View>
        </View>
      ) : (
        /* Barra inferior: navegación de capítulos + marcar como leído */
        <View
          style={[
            styles.bottomBar,
            { backgroundColor: palette.surface, borderTopColor: palette.border },
          ]}
        >
          <Pressable
            style={[
              styles.navBtn,
              { backgroundColor: palette.surfaceMuted },
              !prevChapter && styles.navBtnDisabled,
            ]}
            disabled={!prevChapter}
            onPress={() =>
              prevChapter && handleNavigateChapter(prevChapter.bookCode, prevChapter.chapter)
            }
            accessibilityLabel="Capítulo anterior"
          >
            <Ionicons name="chevron-back" size={18} color={palette.textPrimary} />
          </Pressable>

          <Pressable
            style={[
              styles.markReadBtn,
              isMarkedReadToday
                ? styles.markReadBtnDone
                : { backgroundColor: colors.primary },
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
                  name={isMarkedReadToday ? 'checkmark-done-circle' : 'checkmark-circle-outline'}
                  size={18}
                  color={isMarkedReadToday ? colors.success : colors.onPrimary}
                />
                <Text
                  style={[
                    styles.markReadBtnText,
                    isMarkedReadToday && styles.markReadBtnTextDone,
                  ]}
                  numberOfLines={1}
                >
                  {isMarkedReadToday
                    ? 'Leído hoy'
                    : isActivePlanTarget
                      ? 'Completar en mi plan'
                      : 'Marcar capítulo leído'}
                </Text>
              </>
            )}
          </Pressable>

          <Pressable
            style={[
              styles.navBtn,
              { backgroundColor: palette.surfaceMuted },
              !nextChapter && styles.navBtnDisabled,
            ]}
            disabled={!nextChapter}
            onPress={() =>
              nextChapter && handleNavigateChapter(nextChapter.bookCode, nextChapter.chapter)
            }
            accessibilityLabel="Capítulo siguiente"
          >
            <Ionicons name="chevron-forward" size={18} color={palette.textPrimary} />
          </Pressable>
        </View>
      )}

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
      borderWidth: 1,
      borderRadius: 10,
      paddingHorizontal: 9,
      paddingVertical: 6,
    },
    translationPillText: {
      fontSize: 12,
      fontWeight: '800',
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
      paddingBottom: 40,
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
    selectionBar: {
      borderTopWidth: 1,
      paddingHorizontal: 14,
      paddingVertical: 10,
      gap: 10,
    },
    selectionTopRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    selectionRefText: {
      fontSize: 13,
      fontWeight: '700',
    },
    clearSelectionText: {
      fontSize: 12,
      fontWeight: '600',
    },
    selectionActionsRow: {
      flexDirection: 'row',
      gap: 8,
    },
    selActionBtn: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      paddingVertical: 10,
      borderRadius: 11,
    },
    selActionPrimary: {
      flex: 1.35,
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
