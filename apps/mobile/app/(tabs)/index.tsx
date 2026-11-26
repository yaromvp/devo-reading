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
import {
  BIBLE_BOOK_MAP,
  BIBLE_BOOKS,
  formatChapterNumbersSummary,
  getLocalDateString,
  type BibleBook,
  type DailyLog,
  type DevotionalNote,
} from '@reading-devo/shared';
import { BookPickerModal } from '@/components/daily/BookPickerModal';
import {
  ChapterSelector,
  type ReadingFeedback,
} from '@/components/daily/ChapterSelector';
import { RecentNotesList } from '@/components/daily/RecentNotesList';
import {
  SoapJournalCard,
  type SoapFeedback,
} from '@/components/daily/SoapJournalCard';
import { TodayReadingsList } from '@/components/daily/TodayReadingsList';
import { useAuth } from '@/context/AuthContext';
import {
  deleteDailyLog,
  deleteDevotionalNote,
  fetchDailyLogsByDate,
  fetchRecentDevotionalNotes,
  logFreeReadingRange,
  saveDevotionalNote,
  toggleDevotionalNoteFavorite,
  updateDevotionalNote,
} from '@/services/readingService';
import { Colors } from '@/theme/colors';

const DEFAULT_BOOK = BIBLE_BOOKS[18]; // Salmos

const WEEKDAYS_ES = [
  'Domingo',
  'Lunes',
  'Martes',
  'Miércoles',
  'Jueves',
  'Viernes',
  'Sábado',
];

const MONTHS_ES = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre',
];

function formatTodayHeaderDate(date: Date = new Date()): string {
  const weekday = WEEKDAYS_ES[date.getDay()] ?? '';
  const day = date.getDate();
  const month = MONTHS_ES[date.getMonth()] ?? '';
  return `${weekday}, ${day} de ${month}`;
}

function parsePositiveInt(value: string): number | null {
  const cleaned = value.replace(/[^0-9]/g, '');
  if (!cleaned) return null;
  const num = Number.parseInt(cleaned, 10);
  return Number.isFinite(num) && num > 0 ? num : null;
}

/**
 * Vista Diaria (Hoy):
 * - Modo Lectura Libre (100% conectado a Supabase `daily_logs` con `is_free_reading = true`).
 * - Diario Devocional privado SOAP (`devotional_notes`) + historial rápido reciente.
 * - Marcador de Modo Plan Diario (se activará en M03).
 */
export default function DailyScreen() {
  const { user, profile } = useAuth();
  const scrollViewRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const soapSectionYRef = useRef<number>(0);

  const [mode, setMode] = useState<'plan' | 'free'>('free');

  // Estado de Lectura Libre
  const [selectedBook, setSelectedBook] = useState<BibleBook>(DEFAULT_BOOK);
  const [isRangeMode, setIsRangeMode] = useState(false);
  const [startChapter, setStartChapter] = useState('23');
  const [endChapter, setEndChapter] = useState('25');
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

  const userId = user?.id ?? null;

  const loadDailyData = useCallback(
    async (isRefresh = false) => {
      if (!userId) {
        setTodayLogs([]);
        setRecentNotes([]);
        setLoadingData(false);
        return;
      }

      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoadingData(true);
      }

      try {
        const todayDate = getLocalDateString();
        const [logsRes, notesRes] = await Promise.all([
          fetchDailyLogsByDate(userId, todayDate),
          fetchRecentDevotionalNotes(userId, 15),
        ]);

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
      } finally {
        setLoadingData(false);
        setRefreshing(false);
      }
    },
    [userId]
  );

  useEffect(() => {
    void loadDailyData(false);
  }, [loadDailyData]);

  const readChaptersForSelectedBook = useMemo(() => {
    const set = new Set<number>();
    for (const log of todayLogs) {
      if (log.book_code === selectedBook.code) {
        set.add(log.chapter);
      }
    }
    return set;
  }, [selectedBook.code, todayLogs]);

  const currentReadingChapterNumber = useMemo(() => {
    const parsed = parsePositiveInt(startChapter) ?? 1;
    return Math.min(selectedBook.chapters, Math.max(1, parsed));
  }, [selectedBook.chapters, startChapter]);

  function handleSelectBook(book: BibleBook) {
    if (bookPickerTarget === 'reading') {
      setSelectedBook(book);
      setReadingFeedback(null);

      if (book.chapters === 1) {
        setIsRangeMode(false);
        setStartChapter('1');
        setEndChapter('1');
      } else {
        const currentStart = parsePositiveInt(startChapter) ?? 1;
        const clampedStart = Math.min(book.chapters, Math.max(1, currentStart));
        const currentEnd = parsePositiveInt(endChapter) ?? Math.min(book.chapters, clampedStart + 2);
        const clampedEnd = Math.min(book.chapters, Math.max(clampedStart, currentEnd));
        setStartChapter(String(clampedStart));
        setEndChapter(String(clampedEnd));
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

  function handleToggleRangeMode(nextRange: boolean) {
    setIsRangeMode(nextRange);
    setReadingFeedback(null);
    if (nextRange) {
      const start = Math.min(selectedBook.chapters, Math.max(1, parsePositiveInt(startChapter) ?? 1));
      const suggestedEnd = Math.min(selectedBook.chapters, start + 2);
      setStartChapter(String(start));
      setEndChapter(String(suggestedEnd));
    }
  }

  async function handleLogReading() {
    if (!userId) return;

    const parsedStart = parsePositiveInt(startChapter);
    if (!parsedStart || parsedStart > selectedBook.chapters) {
      setReadingFeedback({
        type: 'error',
        text: `Ingresa un capítulo válido entre 1 y ${selectedBook.chapters}.`,
      });
      return;
    }

    let parsedEnd = parsedStart;
    if (isRangeMode) {
      const maybeEnd = parsePositiveInt(endChapter);
      if (!maybeEnd || maybeEnd > selectedBook.chapters) {
        setReadingFeedback({
          type: 'error',
          text: `Ingresa un capítulo final válido entre 1 y ${selectedBook.chapters}.`,
        });
        return;
      }
      parsedEnd = maybeEnd;
    }

    setReadingFeedback(null);
    setSavingReading(true);

    const todayDate = getLocalDateString();
    const result = await logFreeReadingRange({
      userId,
      bookCode: selectedBook.code,
      startChapter: parsedStart,
      endChapter: parsedEnd,
      logDate: todayDate,
      existingChapters: Array.from(readChaptersForSelectedBook),
    });

    setSavingReading(false);

    if (result.error) {
      setReadingFeedback({
        type: 'error',
        text: `No se pudo registrar la lectura: ${result.error}`,
      });
      return;
    }

    if (result.data.length === 0) {
      setReadingFeedback({
        type: 'info',
        text:
          result.skippedChapters.length === 1
            ? `${selectedBook.name} ${result.skippedChapters[0]} ya estaba registrado hoy.`
            : `${selectedBook.name} ${formatChapterNumbersSummary(result.skippedChapters)} ya estaban registrados hoy.`,
      });
      return;
    }

    setTodayLogs((prev) => [...result.data, ...prev]);

    const addedChapters = result.data.map((row) => row.chapter);
    const addedSummary = formatChapterNumbersSummary(addedChapters);

    if (result.skippedChapters.length > 0) {
      const skippedSummary = formatChapterNumbersSummary(result.skippedChapters);
      setReadingFeedback({
        type: 'success',
        text: `Se registró ${selectedBook.name} ${addedSummary}. (${selectedBook.shortName} ${skippedSummary} ya estaba registrado hoy.)`,
      });
    } else {
      setReadingFeedback({
        type: 'success',
        text:
          addedChapters.length === 1
            ? `${selectedBook.name} ${addedChapters[0]} marcado como leído hoy.`
            : `${selectedBook.name} ${addedSummary} marcados como leídos hoy (${addedChapters.length} capítulos).`,
      });
    }

    // Sugerir automáticamente el pasaje en el diario SOAP si no está editando otra nota
    if (!editingNote && !linkedBook) {
      const firstAdded = Math.min(...addedChapters);
      setLinkedBook(selectedBook);
      setLinkedChapter(String(firstAdded));
    }
  }

  async function handleRemoveLog(log: DailyLog) {
    if (!userId) return;
    setDeletingLogId(log.id);
    setReadingFeedback(null);

    const { error } = await deleteDailyLog(userId, log.id);
    setDeletingLogId(null);

    if (error) {
      setReadingFeedback({
        type: 'error',
        text: `No se pudo desmarcar el capítulo: ${error.message}`,
      });
      return;
    }

    setTodayLogs((prev) => prev.filter((item) => item.id !== log.id));
  }

  function handleUseLogForSoap(bookCode: string, chapter: number) {
    const book = BIBLE_BOOK_MAP.get(bookCode);
    if (!book) return;
    setLinkedBook(book);
    setLinkedChapter(String(chapter));
    setSoapFeedback(null);
    scrollViewRef.current?.scrollTo({
      y: Math.max(0, soapSectionYRef.current - 12),
      animated: true,
    });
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

    scrollViewRef.current?.scrollTo({
      y: Math.max(0, soapSectionYRef.current - 12),
      animated: true,
    });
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
      const { data, error } = await updateDevotionalNote(userId, editingNote.id, {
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
      setSoapFeedback({
        type: 'success',
        text: 'Tu reflexión SOAP se actualizó correctamente.',
      });
      return;
    }

    const { data, error } = await saveDevotionalNote({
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
    setSoapFeedback({
      type: 'success',
      text: 'Tu reflexión SOAP quedó guardada de forma privada.',
    });
  }

  async function handleToggleRecentFavorite(note: DevotionalNote) {
    if (!userId) return;
    setBusyNoteId(note.id);

    const nextFavorite = !note.is_favorite;
    const { data, error } = await toggleDevotionalNoteFavorite(userId, note.id, nextFavorite);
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

  const firstName = profile?.full_name?.trim().split(/\s+/)[0] ?? '';
  const greetingTitle = firstName ? `Hola, ${firstName}` : 'Tu tiempo con la Palabra';

  return (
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
            tintColor={Colors.primary}
            colors={[Colors.primary]}
          />
        }
      >
        {/* Cabecera de bienvenida */}
        <View style={styles.heroRow}>
          <View style={styles.heroTextGroup}>
            <Text style={styles.dateSubtitle}>{formatTodayHeaderDate()}</Text>
            <Text style={styles.greeting}>{greetingTitle}</Text>
          </View>
          <View style={styles.todayPill}>
            <Ionicons name="book" size={14} color={Colors.primary} />
            <Text style={styles.todayPillText}>
              {todayLogs.length} {todayLogs.length === 1 ? 'cap hoy' : 'caps hoy'}
            </Text>
          </View>
        </View>

        {/* Selector de modalidad: Con Plan vs Lectura Libre */}
        <View style={styles.segment}>
          <Pressable
            style={[styles.segmentBtn, mode === 'plan' && styles.segmentBtnActive]}
            onPress={() => setMode('plan')}
          >
            <Text style={[styles.segmentText, mode === 'plan' && styles.segmentTextActive]}>
              Mi Plan Diario
            </Text>
          </Pressable>
          <Pressable
            style={[styles.segmentBtn, mode === 'free' && styles.segmentBtnActive]}
            onPress={() => setMode('free')}
          >
            <Text style={[styles.segmentText, mode === 'free' && styles.segmentTextActive]}>
              Lectura Libre
            </Text>
          </Pressable>
        </View>

        {mode === 'plan' ? (
          <View style={styles.card}>
            <View style={styles.planHeaderRow}>
              <Text style={styles.cardTitle}>Porción del Plan Activo</Text>
              <View style={styles.comingSoonBadge}>
                <Text style={styles.comingSoonText}>M03</Text>
              </View>
            </View>
            <Text style={styles.cardBody}>
              La inscripción a planes y el seguimiento de porciones diarias se habilitarán en el siguiente módulo. Mientras tanto, puedes registrar cualquier lectura en{' '}
              <Text style={styles.inlineStrong}>Lectura Libre</Text>.
            </Text>
            <Pressable style={styles.switchModeBtn} onPress={() => setMode('free')}>
              <Text style={styles.switchModeBtnText}>Ir a Lectura Libre</Text>
            </Pressable>
          </View>
        ) : (
          <>
            <ChapterSelector
              book={selectedBook}
              isRangeMode={isRangeMode}
              startChapter={startChapter}
              endChapter={endChapter}
              readChaptersToday={readChaptersForSelectedBook}
              saving={savingReading}
              feedback={readingFeedback}
              onOpenBookPicker={() => setBookPickerTarget('reading')}
              onToggleRangeMode={handleToggleRangeMode}
              onChangeStartChapter={(value) => {
                setStartChapter(value);
                if (readingFeedback) setReadingFeedback(null);
              }}
              onChangeEndChapter={(value) => {
                setEndChapter(value);
                if (readingFeedback) setReadingFeedback(null);
              }}
              onSubmit={() => void handleLogReading()}
            />

            <TodayReadingsList
              logs={todayLogs}
              loading={loadingData}
              deletingId={deletingLogId}
              onRemoveLog={(log) => void handleRemoveLog(log)}
              onUseForSoap={handleUseLogForSoap}
            />
          </>
        )}

        {/* Reflexión Devocional SOAP */}
        <View
          onLayout={(event) => {
            soapSectionYRef.current = event.nativeEvent.layout.y;
          }}
        >
          <SoapJournalCard
            editingNote={editingNote}
            linkedBook={linkedBook}
            linkedChapter={linkedChapter}
            currentReadingBook={selectedBook}
            currentReadingChapter={currentReadingChapterNumber}
            scripture={scripture}
            observation={observation}
            application={application}
            prayer={prayer}
            tags={tags}
            isFavorite={isFavorite}
            saving={savingSoap}
            feedback={soapFeedback}
            onOpenPassageBookPicker={() => setBookPickerTarget('soap')}
            onChangeLinkedChapter={(value) => {
              setLinkedChapter(value);
              if (soapFeedback) setSoapFeedback(null);
            }}
            onLinkCurrentReading={() => {
              setLinkedBook(selectedBook);
              setLinkedChapter(String(currentReadingChapterNumber));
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
          />
        </View>

        {/* Historial rápido de notas recientes */}
        <RecentNotesList
          notes={recentNotes}
          loading={loadingData}
          editingNoteId={editingNote?.id ?? null}
          busyNoteId={busyNoteId}
          onEditNote={handleStartEditNote}
          onToggleFavorite={(note) => void handleToggleRecentFavorite(note)}
          onDeleteNote={(note) => void handleDeleteRecentNote(note)}
        />
      </ScrollView>

      {/* Modal compartido para seleccionar libro (Lectura Libre o Pasaje SOAP) */}
      <BookPickerModal
        visible={bookPickerTarget !== null}
        selectedBookCode={
          bookPickerTarget === 'soap' ? linkedBook?.code ?? null : selectedBook.code
        }
        title={
          bookPickerTarget === 'soap'
            ? 'Pasaje para tu reflexión SOAP'
            : 'Elegir libro para lectura libre'
        }
        onSelect={handleSelectBook}
        onClose={() => setBookPickerTarget(null)}
      />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  content: {
    padding: 16,
    gap: 16,
    paddingBottom: 36,
  },
  heroRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  heroTextGroup: {
    flex: 1,
    gap: 2,
  },
  dateSubtitle: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
  greeting: {
    fontSize: 22,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  todayPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Colors.primaryLight,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
  },
  todayPillText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.primary,
  },
  segment: {
    flexDirection: 'row',
    backgroundColor: Colors.surfaceMuted,
    borderRadius: 12,
    padding: 4,
  },
  segmentBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: 'center',
  },
  segmentBtnActive: {
    backgroundColor: Colors.primary,
  },
  segmentText: {
    fontWeight: '600',
    color: Colors.textSecondary,
  },
  segmentTextActive: {
    color: '#FFFFFF',
  },
  card: {
    backgroundColor: Colors.surface,
    padding: 16,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.border,
    gap: 12,
  },
  planHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  cardTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  cardBody: {
    fontSize: 14,
    color: Colors.textSecondary,
    lineHeight: 20,
  },
  inlineStrong: {
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  comingSoonBadge: {
    backgroundColor: Colors.surfaceMuted,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  comingSoonText: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.textSecondary,
  },
  switchModeBtn: {
    alignSelf: 'flex-start',
    backgroundColor: Colors.primaryLight,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 10,
  },
  switchModeBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.primary,
  },
});
