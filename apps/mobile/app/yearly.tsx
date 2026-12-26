import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';
import {
  BIBLE_BOOKS,
  calculateCanonOverview,
  filterLogsByCanonScope,
  getLocalDateString,
  groupBooksByTestamentAndSection,
  normalizeSearchText,
  parseIsoDateParts,
  type BookProgress,
  type CanonBookFilterStatus,
  type CanonScope,
  type DailyLog,
} from '@reading-devo/shared';

const BOOK_SEARCH_HAYSTACK_BY_CODE = new Map<string, string>(
  BIBLE_BOOKS.map((book) => [
    book.code,
    `${normalizeSearchText(book.name)} ${normalizeSearchText(book.shortName)} ${normalizeSearchText(book.code)} ${normalizeSearchText(book.section)}`,
  ])
);
import {
  BookChaptersModal,
  type BookModalFeedback,
} from '@/components/yearly/BookChaptersModal';
import {
  CanonFilterBar,
  type CanonTestamentFilter,
} from '@/components/yearly/CanonFilterBar';
import { CanonSectionGroup } from '@/components/yearly/CanonSectionGroup';
import { CanonStatsHeaderCard } from '@/components/yearly/CanonStatsHeaderCard';
import { OfflineStatusBanner } from '@/components/offline/OfflineStatusBanner';
import { HomeBackButton } from '@/components/ui/HomeBackButton';
import { useAuth } from '@/context/AuthContext';
import { useOffline } from '@/context/OfflineContext';
import { useTheme, useThemedStyles } from '@/context/ThemeContext';
import {
  fetchAllUserCanonLogs,
  markCanonChaptersRead,
  unmarkCanonChapterLogs,
} from '@/services/canonService';
import type { ThemeColors } from '@/theme/colors';
import { Fonts } from '@/theme/typography';

function matchesBookStatus(book: BookProgress, status: CanonBookFilterStatus): boolean {
  if (status === 'all') return true;
  const isComplete = book.completedChapters >= book.totalChapters && book.totalChapters > 0;
  if (status === 'completed') return isComplete;
  if (status === 'in_progress') return book.completedChapters > 0 && !isComplete;
  return book.completedChapters === 0;
}

/**
 * Vista Anual (M05): Matriz Canónica de los 66 Libros (1,189 capítulos).
 * Integra sin duplicados lecturas de planes y lecturas libres, muestra indicadores anuales
 * con proyección de ritmo y permite inspeccionar y marcar/desmarcar capítulos por libro.
 */
export default function YearlyCanonScreen() {
  const { user, profile } = useAuth();
  const { syncVersion } = useOffline();
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const router = useRouter();
  const userId = user?.id ?? null;

  const [todayIso, setTodayIso] = useState<string>(() => getLocalDateString());
  const currentYear = useMemo(() => {
    const parsed = parseIsoDateParts(todayIso);
    return parsed ? parsed.year : new Date().getFullYear();
  }, [todayIso]);

  const [allLogs, setAllLogs] = useState<DailyLog[]>([]);
  const [scope, setScope] = useState<CanonScope>('all');
  const [testamentFilter, setTestamentFilter] = useState<CanonTestamentFilter>('ALL');
  const [statusFilter, setStatusFilter] = useState<CanonBookFilterStatus>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Estado del modal de capítulos de libro
  const [selectedBookCode, setSelectedBookCode] = useState<string | null>(null);
  const [busyChapter, setBusyChapter] = useState<number | null>(null);
  const [markingRemaining, setMarkingRemaining] = useState<boolean>(false);
  const [modalFeedback, setModalFeedback] = useState<BookModalFeedback | null>(null);

  const hasLoadedOnceRef = useRef<boolean>(false);
  const requestSeqRef = useRef<number>(0);

  const loadCanonData = useCallback(
    async (isRefresh = false, silent = false) => {
      const freshToday = getLocalDateString();
      setTodayIso(freshToday);

      if (!userId) {
        setAllLogs([]);
        setErrorMessage(null);
        setLoading(false);
        setRefreshing(false);
        return;
      }

      const seq = ++requestSeqRef.current;

      if (isRefresh) {
        setRefreshing(true);
      } else if (!silent) {
        setLoading(true);
      }

      try {
        const { logs, error } = await fetchAllUserCanonLogs(userId);
        if (seq !== requestSeqRef.current) return;

        if (error) {
          setErrorMessage(`No se pudo cargar tu progreso bíblico: ${error}`);
        } else {
          setErrorMessage(null);
          setAllLogs(logs);
        }
      } finally {
        if (seq === requestSeqRef.current) {
          hasLoadedOnceRef.current = true;
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [userId]
  );

  useEffect(() => {
    void loadCanonData(false, false);
  }, [loadCanonData]);

  // Recarga en vivo al regresar desde Hoy, Calendario o Planes
  useFocusEffect(
    useCallback(() => {
      if (hasLoadedOnceRef.current) {
        void loadCanonData(false, true);
      }
    }, [loadCanonData])
  );

  // Recarga silenciosa al completar sincronización offline
  useEffect(() => {
    if (syncVersion > 0 && hasLoadedOnceRef.current) {
      void loadCanonData(false, true);
    }
  }, [loadCanonData, syncVersion]);

  const scopedLogs = useMemo(
    () => filterLogsByCanonScope(allLogs, scope, currentYear),
    [allLogs, scope, currentYear]
  );

  const overview = useMemo(
    () => calculateCanonOverview(scopedLogs, todayIso),
    [scopedLogs, todayIso]
  );

  const testamentScopedBooks = useMemo(() => {
    if (testamentFilter === 'ALL') return overview.books;
    return overview.books.filter((book) => book.testament === testamentFilter);
  }, [overview.books, testamentFilter]);

  const filterCounts = useMemo(() => {
    let completed = 0;
    let inProgress = 0;
    let notStarted = 0;

    for (const book of testamentScopedBooks) {
      if (book.completedChapters >= book.totalChapters && book.totalChapters > 0) {
        completed += 1;
      } else if (book.completedChapters > 0) {
        inProgress += 1;
      } else {
        notStarted += 1;
      }
    }

    return {
      total: testamentScopedBooks.length,
      completed,
      inProgress,
      notStarted,
    };
  }, [testamentScopedBooks]);

  const filteredSections = useMemo(() => {
    const normalizedQuery = normalizeSearchText(searchQuery);

    const visibleBooks = testamentScopedBooks.filter((book) => {
      if (!matchesBookStatus(book, statusFilter)) return false;

      if (!normalizedQuery) return true;

      return (BOOK_SEARCH_HAYSTACK_BY_CODE.get(book.code) ?? '').includes(normalizedQuery);
    });

    return groupBooksByTestamentAndSection(visibleBooks);
  }, [testamentScopedBooks, statusFilter, searchQuery]);

  const oldTestamentSections = useMemo(
    () => filteredSections.filter((s) => s.testament === 'AT'),
    [filteredSections]
  );

  const newTestamentSections = useMemo(
    () => filteredSections.filter((s) => s.testament === 'NT'),
    [filteredSections]
  );

  const selectedBook = useMemo<BookProgress | null>(() => {
    if (!selectedBookCode) return null;
    return overview.books.find((book) => book.code === selectedBookCode) ?? null;
  }, [overview.books, selectedBookCode]);

  function handleSelectBook(book: BookProgress) {
    setModalFeedback(null);
    setSelectedBookCode(book.code);
  }

  function handleCloseModal() {
    if (busyChapter !== null || markingRemaining) return;
    setSelectedBookCode(null);
    setModalFeedback(null);
  }

  function handleResetFilters() {
    setTestamentFilter('ALL');
    setStatusFilter('all');
    setSearchQuery('');
  }

  async function handleMarkChapter(book: BookProgress, chapter: number) {
    if (!userId || busyChapter !== null || markingRemaining) return;
    setBusyChapter(chapter);
    setModalFeedback(null);

    try {
      const logDate = getLocalDateString();
      const { data, error, queuedOffline } = await markCanonChaptersRead({
        userId,
        bookCode: book.code,
        chapters: [chapter],
        logDate,
      });

      if (error) {
        setModalFeedback({
          type: 'error',
          text: `No se pudo marcar ${book.name} ${chapter}: ${error}`,
        });
        return;
      }

      if (data.length > 0) {
        setAllLogs((prev) => [...data, ...prev]);
        setModalFeedback({
          type: 'success',
          text: queuedOffline
            ? `${book.name} ${chapter} guardado sin conexión. Se sincronizará al reconectar.`
            : `${book.name} ${chapter} marcado como leído hoy.`,
        });
      } else {
        setModalFeedback({
          type: 'info',
          text: `${book.name} ${chapter} ya estaba registrado hoy.`,
        });
        void loadCanonData(false, true);
      }
    } finally {
      setBusyChapter(null);
    }
  }

  async function handleUnmarkLogs(
    book: BookProgress,
    chapter: number,
    logIds: string[],
    label: string
  ) {
    if (!userId || logIds.length === 0 || busyChapter !== null || markingRemaining) return;
    setBusyChapter(chapter);
    setModalFeedback(null);

    try {
      const { error, queuedOffline } = await unmarkCanonChapterLogs(userId, logIds);

      if (error) {
        setModalFeedback({
          type: 'error',
          text: `No se pudo desmarcar ${label}: ${error}`,
        });
        return;
      }

      const removedSet = new Set(logIds);
      setAllLogs((prev) => prev.filter((log) => !removedSet.has(log.id)));
      setModalFeedback({
        type: 'info',
        text: queuedOffline
          ? `${label} desmarcado sin conexión. Se sincronizará al reconectar.`
          : `${label} se desmarcó correctamente.`,
      });
    } finally {
      setBusyChapter(null);
    }
  }

  async function handleMarkRemaining(book: BookProgress, chapters: number[]) {
    if (!userId || chapters.length === 0 || markingRemaining || busyChapter !== null) return;
    setMarkingRemaining(true);
    setModalFeedback(null);

    try {
      const logDate = getLocalDateString();
      const { data, error, queuedOffline } = await markCanonChaptersRead({
        userId,
        bookCode: book.code,
        chapters,
        logDate,
      });

      if (error) {
        setModalFeedback({
          type: 'error',
          text: `No se pudieron marcar los capítulos faltantes de ${book.name}: ${error}`,
        });
        return;
      }

      if (data.length > 0) {
        setAllLogs((prev) => [...data, ...prev]);
        const offlineSuffix = queuedOffline ? ' (guardado sin conexión · se sincronizará al reconectar)' : '';
        setModalFeedback({
          type: 'success',
          text:
            data.length === 1
              ? `¡${book.name} completado! Se registró el capítulo faltante${offlineSuffix}.`
              : `¡${book.name} completado! Se registraron ${data.length} capítulos${offlineSuffix}.`,
        });
      } else {
        void loadCanonData(false, true);
      }
    } finally {
      setMarkingRemaining(false);
    }
  }

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void loadCanonData(true, false)}
            tintColor={colors.primaryText}
            colors={[colors.primaryText]}
          />
        }
      >
        <OfflineStatusBanner />

        {/* Cabecera estilo Stitch: Inicio + Mi Biblia + Toggle Este año / Histórico */}
        <View style={styles.headerRow}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flexShrink: 1 }}>
            <HomeBackButton />
            <Text style={styles.screenTitle}>Mi Biblia</Text>
          </View>
          <View style={styles.scopeToggle}>
            <Pressable
              style={[styles.scopeBtn, scope === 'current_year' && styles.scopeBtnActive]}
              onPress={() => setScope('current_year')}
            >
              <Text
                style={[styles.scopeBtnText, scope === 'current_year' && styles.scopeBtnTextActive]}
              >
                Este año
              </Text>
            </Pressable>
            <Pressable
              style={[styles.scopeBtn, scope === 'all' && styles.scopeBtnActive]}
              onPress={() => setScope('all')}
            >
              <Text style={[styles.scopeBtnText, scope === 'all' && styles.scopeBtnTextActive]}>
                Histórico
              </Text>
            </Pressable>
          </View>
        </View>

        {errorMessage ? (
          <View style={styles.errorBanner}>
            <Ionicons name="alert-circle-outline" size={18} color={colors.danger} />
            <Text style={styles.errorText}>{errorMessage}</Text>
            <Pressable
              style={styles.retryBtn}
              onPress={() => void loadCanonData(false, false)}
            >
              <Text style={styles.retryBtnText}>Reintentar</Text>
            </Pressable>
          </View>
        ) : null}

        {loading && !hasLoadedOnceRef.current ? (
          <View style={styles.loadingCard}>
            <ActivityIndicator size="large" color={colors.primaryText} />
            <Text style={styles.loadingText}>Calculando tu avance en los 66 libros...</Text>
          </View>
        ) : (
          <>
            {/* Indicadores anuales y proyección */}
            <CanonStatsHeaderCard
              stats={overview}
              scope={scope}
              currentYear={currentYear}
              onChangeScope={setScope}
            />

            {/* Filtros por Testamento, Estado y Búsqueda */}
            <CanonFilterBar
              testament={testamentFilter}
              statusFilter={statusFilter}
              searchQuery={searchQuery}
              counts={filterCounts}
              onChangeTestament={setTestamentFilter}
              onChangeStatus={setStatusFilter}
              onChangeSearch={setSearchQuery}
            />

            {/* Estado vacío cuando los filtros no devuelven libros */}
            {filteredSections.length === 0 ? (
              <View style={styles.emptyCard}>
                <Ionicons name="book-outline" size={28} color={colors.textSecondary} />
                <Text style={styles.emptyTitle}>Sin libros con estos filtros</Text>
                <Text style={styles.emptySubtitle}>
                  Prueba cambiar el filtro de estado o limpiar la búsqueda para ver toda la
                  matriz canónica.
                </Text>
                <Pressable style={styles.resetBtn} onPress={handleResetFilters}>
                  <Text style={styles.resetBtnText}>Mostrar los 66 libros</Text>
                </Pressable>
              </View>
            ) : (
              <>
                {/* Antiguo Testamento */}
                {oldTestamentSections.length > 0 ? (
                  <View style={styles.testamentBlock}>
                    <View style={styles.testamentBanner}>
                      <Text style={styles.testamentHeading}>Antiguo Testamento</Text>
                      <Text style={styles.testamentSub}>
                        {overview.oldTestament.completedBooks}/{overview.oldTestament.totalBooks}{' '}
                        libros · {overview.oldTestament.percentage.toFixed(1)}%
                      </Text>
                    </View>

                    {oldTestamentSections.map((section) => (
                      <CanonSectionGroup
                        key={section.key}
                        section={section}
                        onSelectBook={handleSelectBook}
                      />
                    ))}
                  </View>
                ) : null}

                {/* Nuevo Testamento */}
                {newTestamentSections.length > 0 ? (
                  <View style={styles.testamentBlock}>
                    <View style={styles.testamentBanner}>
                      <Text style={styles.testamentHeading}>Nuevo Testamento</Text>
                      <Text style={styles.testamentSub}>
                        {overview.newTestament.completedBooks}/{overview.newTestament.totalBooks}{' '}
                        libros · {overview.newTestament.percentage.toFixed(1)}%
                      </Text>
                    </View>

                    {newTestamentSections.map((section) => (
                      <CanonSectionGroup
                        key={section.key}
                        section={section}
                        onSelectBook={handleSelectBook}
                      />
                    ))}
                  </View>
                ) : null}
              </>
            )}
          </>
        )}
      </ScrollView>

      <BookChaptersModal
        visible={selectedBook !== null}
        book={selectedBook}
        logs={scopedLogs}
        scope={scope}
        currentYear={currentYear}
        busyChapter={busyChapter}
        markingRemaining={markingRemaining}
        feedback={modalFeedback}
        onClose={handleCloseModal}
        onMarkChapter={handleMarkChapter}
        onUnmarkLogs={handleUnmarkLogs}
        onMarkRemaining={handleMarkRemaining}
        onReadChapter={(book, chapter) => {
          setSelectedBookCode(null);
          router.push({
            pathname: '/reader',
            params: {
              bookCode: book.code,
              chapter: String(chapter),
              translation: profile?.preferred_translation ?? 'RVR1960',
              source: 'canon',
            },
          });
        }}
      />
    </SafeAreaView>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.background,
    },
    content: {
      paddingHorizontal: 16,
      paddingTop: 10,
      paddingBottom: 34,
      gap: 14,
    },
    headerRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 10,
    },
    screenTitle: {
      fontFamily: Fonts.headingBold,
      fontSize: 24,
      fontWeight: '700',
      color: colors.textPrimary,
      letterSpacing: -0.3,
    },
    scopeToggle: {
      flexDirection: 'row',
      backgroundColor: colors.surfaceMuted,
      borderRadius: 999,
      padding: 4,
      borderWidth: 1,
      borderColor: colors.border,
    },
    scopeBtn: {
      paddingVertical: 6,
      paddingHorizontal: 13,
      borderRadius: 999,
      alignItems: 'center',
    },
    scopeBtnActive: {
      backgroundColor: colors.primary,
    },
    scopeBtnText: {
      fontFamily: Fonts.bodySemiBold,
      fontSize: 12.5,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    scopeBtnTextActive: {
      fontFamily: Fonts.bodyBold,
      fontWeight: '700',
      color: colors.onPrimary,
    },
    errorBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      backgroundColor: colors.dangerSoft,
      borderColor: colors.dangerBorder,
      borderWidth: 1,
      borderRadius: 12,
      padding: 12,
    },
    errorText: {
      flex: 1,
      fontSize: 13,
      color: colors.danger,
      fontWeight: '600',
    },
    retryBtn: {
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 8,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.dangerBorder,
    },
    retryBtnText: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.danger,
    },
    loadingCard: {
      backgroundColor: colors.surface,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: colors.border,
      paddingVertical: 40,
      paddingHorizontal: 20,
      alignItems: 'center',
      gap: 12,
    },
    loadingText: {
      fontSize: 14,
      color: colors.textSecondary,
      fontWeight: '600',
    },
    testamentBlock: {
      gap: 12,
    },
    testamentBanner: {
      flexDirection: 'row',
      alignItems: 'baseline',
      justifyContent: 'space-between',
      paddingHorizontal: 4,
      marginTop: 4,
    },
    testamentHeading: {
      fontSize: 17,
      fontWeight: '800',
      color: colors.textPrimary,
    },
    testamentSub: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    emptyCard: {
      backgroundColor: colors.surface,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 28,
      alignItems: 'center',
      gap: 8,
    },
    emptyTitle: {
      fontSize: 16,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    emptySubtitle: {
      fontSize: 13,
      color: colors.textSecondary,
      textAlign: 'center',
      lineHeight: 19,
    },
    resetBtn: {
      marginTop: 6,
      paddingHorizontal: 14,
      paddingVertical: 9,
      borderRadius: 10,
      backgroundColor: colors.primaryLight,
    },
    resetBtnText: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.primaryText,
    },
  });
}
