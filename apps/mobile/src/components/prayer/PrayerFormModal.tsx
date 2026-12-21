import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  BIBLE_BOOKS,
  formatVerseRangeSuffix,
  getChapterVerseCount,
  normalizeSearchText,
  parseBiblePassageString,
  type BibleBook,
  type PrayerRequest,
} from '@reading-devo/shared';
import { PrayingHandsMiniIcon } from '@/components/home/HomeSectionIcons';
import { ModalKeyboardView } from '@/components/ui/ModalKeyboardView';
import { useTheme, useThemedStyles } from '@/context/ThemeContext';
import type { ThemeColors } from '@/theme/colors';

export interface PrayerFormSubmitValues {
  title: string;
  details: string;
  linkedPassage: string;
}

interface PrayerFormModalProps {
  visible: boolean;
  editingPrayer: PrayerRequest | null;
  initialPrefill?: {
    title?: string;
    details?: string;
    linkedPassage?: string;
  } | null;
  saving: boolean;
  onClose: () => void;
  onSubmit: (values: PrayerFormSubmitValues) => Promise<void>;
}

type ModalStep = 'form' | 'book_picker' | 'chapter_picker' | 'verse_picker';

const PRECOMPUTED_BOOK_HAYSTACKS = BIBLE_BOOKS.map((book) => ({
  book,
  haystack: normalizeSearchText(`${book.name} ${book.shortName} ${book.code} ${book.section}`),
}));

export function PrayerFormModal({
  visible,
  editingPrayer,
  initialPrefill,
  saving,
  onClose,
  onSubmit,
}: PrayerFormModalProps) {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);

  const [step, setStep] = useState<ModalStep>('form');
  const [title, setTitle] = useState('');
  const [details, setDetails] = useState('');
  const [errorText, setErrorText] = useState<string | null>(null);

  // Estado simplificado del pasaje bíblico (`startVerse == null` => capítulo completo)
  const [selectedBook, setSelectedBook] = useState<BibleBook | null>(null);
  const [selectedChapter, setSelectedChapter] = useState<number>(1);
  const [startVerse, setStartVerse] = useState<number | null>(null);
  const [endVerse, setEndVerse] = useState<number | null>(null);

  // Borrador de cuadrícula inteligente para selección de rango de versículos
  const [draftStartVerse, setDraftStartVerse] = useState<number | null>(null);
  const [draftEndVerse, setDraftEndVerse] = useState<number | null>(null);
  const [hasPickedVerseInSession, setHasPickedVerseInSession] = useState(false);

  // Filtros internos del selector de libros
  const [bookSearch, setBookSearch] = useState('');
  const [bookTestament, setBookTestament] = useState<'ALL' | 'AT' | 'NT'>('ALL');

  useEffect(() => {
    if (!visible) return;

    const rawPassage = editingPrayer
      ? editingPrayer.linked_passage
      : initialPrefill?.linkedPassage;

    setTitle(editingPrayer ? editingPrayer.title : (initialPrefill?.title ?? ''));
    setDetails(editingPrayer ? (editingPrayer.details ?? '') : (initialPrefill?.details ?? ''));

    const parsed = parseBiblePassageString(rawPassage);
    if (parsed) {
      setSelectedBook(parsed.book);
      setSelectedChapter(parsed.chapter);
      setStartVerse(parsed.startVerse);
      setEndVerse(parsed.endVerse);
    } else {
      setSelectedBook(null);
      setSelectedChapter(1);
      setStartVerse(null);
      setEndVerse(null);
    }

    setStep('form');
    setBookSearch('');
    setBookTestament('ALL');
    setErrorText(null);
  }, [editingPrayer, initialPrefill, visible]);

  const maxVerses = useMemo(() => {
    if (!selectedBook) return 1;
    return getChapterVerseCount(selectedBook.code, selectedChapter) ?? 1;
  }, [selectedBook, selectedChapter]);

  const hasCustomVerses = startVerse !== null;

  const verseFieldLabel = useMemo(() => {
    if (startVerse === null) return 'Todo';
    if (endVerse !== null && endVerse > startVerse) {
      return `${startVerse}–${endVerse}`;
    }
    return `${startVerse}`;
  }, [endVerse, startVerse]);

  const formattedPassage = useMemo(() => {
    if (!selectedBook) return '';
    const suffix = formatVerseRangeSuffix(startVerse, endVerse);
    return `${selectedBook.name} ${selectedChapter}${suffix}`;
  }, [endVerse, selectedBook, selectedChapter, startVerse]);

  const filteredBooks = useMemo(() => {
    const q = normalizeSearchText(bookSearch);
    const list: BibleBook[] = [];
    for (const entry of PRECOMPUTED_BOOK_HAYSTACKS) {
      if (bookTestament !== 'ALL' && entry.book.testament !== bookTestament) continue;
      if (q && !entry.haystack.includes(q)) continue;
      list.push(entry.book);
    }
    return list;
  }, [bookSearch, bookTestament]);

  const chapterOptions = useMemo(() => {
    if (!selectedBook) return [];
    return Array.from({ length: selectedBook.chapters }, (_, i) => i + 1);
  }, [selectedBook]);

  const verseOptions = useMemo(
    () => Array.from({ length: maxVerses }, (_, i) => i + 1),
    [maxVerses]
  );

  function handleSelectBook(book: BibleBook) {
    setSelectedBook(book);
    setSelectedChapter(1);
    setStartVerse(null);
    setEndVerse(null);
    setBookSearch('');
    setStep('form');
  }

  function handleClearPassage() {
    setSelectedBook(null);
    setSelectedChapter(1);
    setStartVerse(null);
    setEndVerse(null);
  }

  function handleSelectChapter(chapterNumber: number) {
    setSelectedChapter(chapterNumber);
    if (selectedBook && startVerse !== null) {
      const nextMaxV = getChapterVerseCount(selectedBook.code, chapterNumber) ?? 1;
      if (startVerse > nextMaxV) {
        setStartVerse(null);
        setEndVerse(null);
      } else if (endVerse !== null && endVerse > nextMaxV) {
        setEndVerse(nextMaxV > startVerse ? nextMaxV : null);
      }
    }
    setStep('form');
  }

  function handleOpenVersePicker() {
    if (!selectedBook) return;
    setDraftStartVerse(startVerse);
    setDraftEndVerse(endVerse);
    setHasPickedVerseInSession(false);
    setStep('verse_picker');
  }

  function handleVerseGridPress(value: number) {
    if (!hasPickedVerseInSession) {
      setDraftStartVerse(value);
      setDraftEndVerse(null);
      setHasPickedVerseInSession(true);
      return;
    }

    if (draftStartVerse !== null && draftEndVerse === null) {
      // Doble toque sobre el mismo versículo: aplica de inmediato como versículo único
      if (value === draftStartVerse) {
        setStartVerse(value);
        setEndVerse(null);
        setStep('form');
        return;
      }

      setDraftStartVerse(Math.min(draftStartVerse, value));
      setDraftEndVerse(Math.max(draftStartVerse, value));
      return;
    }

    setDraftStartVerse(value);
    setDraftEndVerse(null);
  }

  function handleApplyVerseDraft() {
    if (draftStartVerse === null) {
      setStartVerse(null);
      setEndVerse(null);
    } else {
      setStartVerse(draftStartVerse);
      setEndVerse(
        draftEndVerse !== null && draftEndVerse > draftStartVerse ? draftEndVerse : null
      );
    }
    setStep('form');
  }

  function handleUseFullChapterInPicker() {
    setStartVerse(null);
    setEndVerse(null);
    setStep('form');
  }

  const verseDraftPreview = useMemo(() => {
    if (!selectedBook) return '';
    if (draftStartVerse === null) {
      return `${selectedBook.name} ${selectedChapter} · Capítulo completo`;
    }
    if (draftEndVerse !== null && draftEndVerse > draftStartVerse) {
      return `${selectedBook.name} ${selectedChapter}:${draftStartVerse}–${draftEndVerse}`;
    }
    return `${selectedBook.name} ${selectedChapter}:${draftStartVerse}`;
  }, [draftEndVerse, draftStartVerse, selectedBook, selectedChapter]);

  const verseDraftHint = useMemo(() => {
    if (!hasPickedVerseInSession) {
      return 'Toca un versículo. Toca otro distinto para crear un rango.';
    }
    if (draftStartVerse !== null && draftEndVerse === null) {
      return `Toca otro número para crear rango desde ${draftStartVerse}, o toca ${draftStartVerse} de nuevo para aplicar.`;
    }
    return 'Rango listo. Pulsa Aplicar o toca otro número para elegir de nuevo.';
  }, [draftEndVerse, draftStartVerse, hasPickedVerseInSession]);

  const applyVerseButtonLabel = useMemo(() => {
    if (draftStartVerse === null) return 'Usar capítulo completo';
    if (draftEndVerse !== null && draftEndVerse > draftStartVerse) {
      return `Aplicar v. ${draftStartVerse}–${draftEndVerse}`;
    }
    return `Aplicar v. ${draftStartVerse}`;
  }, [draftEndVerse, draftStartVerse]);

  async function handleSave() {
    const trimmedTitle = title.trim();
    if (trimmedTitle.length < 2) {
      setErrorText('Escribe un título breve para tu petición de oración.');
      return;
    }

    setErrorText(null);
    await onSubmit({
      title: trimmedTitle,
      details: details.trim(),
      linkedPassage: formattedPassage,
    });
  }

  function handleRequestClose() {
    if (saving) return;
    if (step !== 'form') {
      setStep('form');
      return;
    }
    onClose();
  }

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      onRequestClose={handleRequestClose}
    >
      <ModalKeyboardView style={styles.overlay}>
        <View style={styles.sheet}>
          {/* VISTA 1: Selector de libros */}
          {step === 'book_picker' ? (
            <>
              <View style={styles.headerRow}>
                <Pressable
                  style={styles.backBtn}
                  onPress={() => {
                    setBookSearch('');
                    setStep('form');
                  }}
                  hitSlop={8}
                >
                  <Ionicons name="arrow-back" size={20} color={colors.primaryText} />
                  <Text style={styles.backBtnText}>Volver</Text>
                </Pressable>
                <Text style={styles.subHeading}>Elegir libro</Text>
                <View style={styles.headerSpacer} />
              </View>

              <View style={styles.searchRow}>
                <Ionicons name="search-outline" size={16} color={colors.textSecondary} />
                <TextInput
                  style={styles.searchInput}
                  value={bookSearch}
                  onChangeText={setBookSearch}
                  placeholder="Buscar libro (ej. Salmos, Filipenses)..."
                  placeholderTextColor={colors.textSecondary}
                />
                {bookSearch.trim() !== '' ? (
                  <Pressable onPress={() => setBookSearch('')} hitSlop={8}>
                    <Ionicons name="close-circle" size={16} color={colors.textSecondary} />
                  </Pressable>
                ) : null}
              </View>

              <View style={styles.testamentRow}>
                {(
                  [
                    { id: 'ALL', label: 'Todos (66)' },
                    { id: 'AT', label: 'Antiguo (39)' },
                    { id: 'NT', label: 'Nuevo (27)' },
                  ] as const
                ).map((item) => {
                  const active = bookTestament === item.id;
                  return (
                    <Pressable
                      key={item.id}
                      style={[styles.testamentChip, active && styles.testamentChipActive]}
                      onPress={() => setBookTestament(item.id)}
                      accessibilityRole="tab"
                      accessibilityState={{ selected: active }}
                    >
                      <Text
                        style={[
                          styles.testamentChipText,
                          active && styles.testamentChipTextActive,
                        ]}
                      >
                        {item.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <FlatList
                data={filteredBooks}
                keyExtractor={(item) => item.code}
                style={styles.pickerList}
                keyboardShouldPersistTaps="handled"
                renderItem={({ item }) => {
                  const isSelected = selectedBook?.code === item.code;
                  return (
                    <Pressable
                      style={[styles.bookRow, isSelected && styles.bookRowSelected]}
                      onPress={() => handleSelectBook(item)}
                    >
                      <View style={styles.bookRowLeft}>
                        <Text
                          style={[styles.bookName, isSelected && styles.bookNameSelected]}
                        >
                          {item.name}
                        </Text>
                        <Text style={styles.bookMeta}>
                          {item.testament} · {item.section} · {item.chapters}{' '}
                          {item.chapters === 1 ? 'cap.' : 'caps.'}
                        </Text>
                      </View>
                      {isSelected ? (
                        <Ionicons name="checkmark-circle" size={20} color={colors.primaryText} />
                      ) : (
                        <Ionicons name="chevron-forward" size={17} color={colors.textSecondary} />
                      )}
                    </Pressable>
                  );
                }}
                ListEmptyComponent={
                  <View style={styles.emptySearchBox}>
                    <Text style={styles.emptySearchText}>
                      No se encontró ningún libro bíblico con “{bookSearch}”.
                    </Text>
                  </View>
                }
              />
            </>
          ) : step === 'chapter_picker' && selectedBook ? (
            /* VISTA 2: Cuadrícula rápida de capítulos (1 toque) */
            <>
              <View style={styles.headerRow}>
                <Pressable
                  style={styles.backBtn}
                  onPress={() => setStep('form')}
                  hitSlop={8}
                >
                  <Ionicons name="arrow-back" size={20} color={colors.primaryText} />
                  <Text style={styles.backBtnText}>Volver</Text>
                </Pressable>
                <Text style={styles.subHeading}>Capítulo · {selectedBook.name}</Text>
                <View style={styles.headerSpacer} />
              </View>

              <Text style={styles.gridSubtitle}>
                Toca un capítulo (1–{selectedBook.chapters})
              </Text>

              <FlatList
                data={chapterOptions}
                keyExtractor={(item) => String(item)}
                numColumns={5}
                style={styles.pickerList}
                initialNumToRender={45}
                maxToRenderPerBatch={35}
                contentContainerStyle={styles.gridContent}
                columnWrapperStyle={styles.gridRow}
                renderItem={({ item }) => {
                  const isSelected = item === selectedChapter;
                  return (
                    <Pressable
                      style={[styles.gridCell, isSelected && styles.gridCellSelected]}
                      onPress={() => handleSelectChapter(item)}
                      accessibilityRole="button"
                      accessibilityState={{ selected: isSelected }}
                    >
                      <Text
                        style={[
                          styles.gridCellText,
                          isSelected && styles.gridCellTextSelected,
                        ]}
                      >
                        {item}
                      </Text>
                    </Pressable>
                  );
                }}
              />
            </>
          ) : step === 'verse_picker' && selectedBook ? (
            /* VISTA 3: Cuadrícula inteligente de versículos (1 toque o rango en 2 toques) */
            <>
              <View style={styles.headerRow}>
                <Pressable
                  style={styles.backBtn}
                  onPress={() => setStep('form')}
                  hitSlop={8}
                >
                  <Ionicons name="arrow-back" size={20} color={colors.primaryText} />
                  <Text style={styles.backBtnText}>Volver</Text>
                </Pressable>
                <Text style={styles.subHeading}>
                  Versículos · {selectedBook.name} {selectedChapter}
                </Text>
                <View style={styles.headerSpacer} />
              </View>

              <View style={styles.gridHeaderBlock}>
                <View style={styles.modalPreviewPill}>
                  <Ionicons name="bookmark-outline" size={13} color={colors.primaryText} />
                  <Text style={styles.modalPreviewText}>{verseDraftPreview}</Text>
                </View>
                <Text style={styles.gridSubtitle}>{verseDraftHint}</Text>
              </View>

              <FlatList
                data={verseOptions}
                keyExtractor={(item) => String(item)}
                numColumns={5}
                style={styles.pickerList}
                initialNumToRender={45}
                maxToRenderPerBatch={35}
                contentContainerStyle={styles.gridContent}
                columnWrapperStyle={styles.gridRow}
                extraData={{ draftStartVerse, draftEndVerse }}
                renderItem={({ item }) => {
                  const isEndpoint = item === draftStartVerse || item === draftEndVerse;
                  const isInRange =
                    draftStartVerse !== null &&
                    draftEndVerse !== null &&
                    item > draftStartVerse &&
                    item < draftEndVerse;

                  return (
                    <Pressable
                      style={[
                        styles.gridCell,
                        isInRange && styles.gridCellInRange,
                        isEndpoint && styles.gridCellSelected,
                      ]}
                      onPress={() => handleVerseGridPress(item)}
                      accessibilityRole="button"
                      accessibilityState={{ selected: isEndpoint || isInRange }}
                    >
                      <Text
                        style={[
                          styles.gridCellText,
                          isInRange && styles.gridCellTextInRange,
                          isEndpoint && styles.gridCellTextSelected,
                        ]}
                      >
                        {item}
                      </Text>
                    </Pressable>
                  );
                }}
              />

              <View style={styles.footerRow}>
                <Pressable
                  style={styles.cancelBtn}
                  onPress={handleUseFullChapterInPicker}
                  accessibilityRole="button"
                  accessibilityLabel="Usar capítulo completo"
                >
                  <Text style={styles.cancelBtnText}>Todo el cap.</Text>
                </Pressable>

                <Pressable
                  style={styles.submitBtn}
                  onPress={handleApplyVerseDraft}
                  accessibilityRole="button"
                  accessibilityLabel={applyVerseButtonLabel}
                >
                  <Ionicons name="checkmark" size={17} color={colors.onPrimary} />
                  <Text style={styles.submitBtnText}>{applyVerseButtonLabel}</Text>
                </Pressable>
              </View>
            </>
          ) : (
            /* VISTA PRINCIPAL: Formulario de Petición */
            <>
              <View style={styles.headerRow}>
                <Text style={styles.heading}>
                  {editingPrayer ? 'Editar petición' : 'Nueva petición de oración'}
                </Text>
                <Pressable onPress={onClose} disabled={saving} hitSlop={8}>
                  <Ionicons name="close" size={22} color={colors.textSecondary} />
                </Pressable>
              </View>

              <View style={styles.privacyRow}>
                <Ionicons name="lock-closed-outline" size={13} color={colors.textSecondary} />
                <Text style={styles.privacyText}>
                  100% privada — nadie más (ni líderes ni admins) puede verla.
                </Text>
              </View>

              <ScrollView
                contentContainerStyle={styles.formContent}
                keyboardShouldPersistTaps="handled"
              >
                <View style={styles.fieldGroup}>
                  <Text style={styles.label}>Motivo o título *</Text>
                  <TextInput
                    style={styles.input}
                    value={title}
                    onChangeText={(text) => {
                      setTitle(text);
                      if (errorText) setErrorText(null);
                    }}
                    placeholder="Ej. Sabiduría para una decisión, salud de mamá..."
                    placeholderTextColor={colors.textSecondary}
                    maxLength={120}
                    editable={!saving}
                  />
                </View>

                <View style={styles.fieldGroup}>
                  <Text style={styles.label}>Detalles (opcional)</Text>
                  <TextInput
                    style={[styles.input, styles.textArea]}
                    multiline
                    value={details}
                    onChangeText={setDetails}
                    placeholder="Escribe tus pensamientos, personas por quienes intercedes o tu oración..."
                    placeholderTextColor={colors.textSecondary}
                    editable={!saving}
                  />
                </View>

                {/* Selector unificado compacto: [Libro] [Cap.] [Vers.] */}
                <View style={styles.passageCard}>
                  <View style={styles.labelRow}>
                    <Text style={styles.label}>Pasaje bíblico vinculado (opcional)</Text>
                    {selectedBook ? (
                      <Pressable
                        onPress={handleClearPassage}
                        disabled={saving}
                        hitSlop={8}
                      >
                        <Text style={styles.clearLink}>Quitar</Text>
                      </Pressable>
                    ) : null}
                  </View>

                  {!selectedBook ? (
                    <Pressable
                      style={styles.selectPassageBtn}
                      onPress={() => setStep('book_picker')}
                      disabled={saving}
                      accessibilityRole="button"
                      accessibilityLabel="Seleccionar libro, capítulo y versículo"
                    >
                      <Ionicons name="book-outline" size={18} color={colors.primaryText} />
                      <Text style={styles.selectPassagePlaceholder}>
                        Seleccionar libro, capítulo y versículo...
                      </Text>
                      <Ionicons name="chevron-forward" size={17} color={colors.primaryText} />
                    </Pressable>
                  ) : (
                    <View style={styles.selectedPassageBlock}>
                      <View style={styles.unifiedRow}>
                        {/* Libro */}
                        <Pressable
                          style={[styles.selectorCell, styles.bookCell]}
                          onPress={() => setStep('book_picker')}
                          disabled={saving}
                          accessibilityRole="button"
                          accessibilityLabel={`Libro: ${selectedBook.name}`}
                        >
                          <Text style={styles.cellLabel}>Libro</Text>
                          <View style={styles.cellValueRow}>
                            <Text style={styles.cellValue} numberOfLines={1}>
                              {selectedBook.name}
                            </Text>
                            <Ionicons
                              name="chevron-down"
                              size={14}
                              color={colors.textSecondary}
                            />
                          </View>
                        </Pressable>

                        {/* Capítulo */}
                        <Pressable
                          style={[
                            styles.selectorCell,
                            styles.chapterCell,
                            selectedBook.chapters <= 1 && styles.selectorCellStatic,
                          ]}
                          onPress={() => setStep('chapter_picker')}
                          disabled={saving || selectedBook.chapters <= 1}
                          accessibilityRole="button"
                          accessibilityLabel={`Capítulo: ${selectedChapter}`}
                        >
                          <Text style={styles.cellLabel}>Cap.</Text>
                          <View style={styles.cellValueRow}>
                            <Text style={styles.cellValue} numberOfLines={1}>
                              {selectedChapter}
                            </Text>
                            {selectedBook.chapters > 1 ? (
                              <Ionicons
                                name="chevron-down"
                                size={14}
                                color={colors.textSecondary}
                              />
                            ) : null}
                          </View>
                        </Pressable>

                        {/* Versículo(s) */}
                        <View
                          style={[
                            styles.selectorCell,
                            styles.verseCell,
                            styles.verseCellWrap,
                            hasCustomVerses && styles.selectorCellHighlighted,
                          ]}
                        >
                          <Pressable
                            style={styles.verseCellMainPress}
                            onPress={handleOpenVersePicker}
                            disabled={saving}
                            accessibilityRole="button"
                            accessibilityLabel={`Versículos: ${verseFieldLabel}`}
                          >
                            <Text style={styles.cellLabel}>Vers.</Text>
                            <View style={styles.cellValueRow}>
                              <Text
                                style={[
                                  styles.cellValue,
                                  !hasCustomVerses && styles.cellValuePlaceholder,
                                  hasCustomVerses && styles.cellValueHighlighted,
                                ]}
                                numberOfLines={1}
                              >
                                {verseFieldLabel}
                              </Text>
                              {!hasCustomVerses ? (
                                <Ionicons
                                  name="chevron-down"
                                  size={14}
                                  color={colors.textSecondary}
                                />
                              ) : null}
                            </View>
                          </Pressable>

                          {hasCustomVerses ? (
                            <Pressable
                              style={styles.clearVerseBtn}
                              onPress={() => {
                                setStartVerse(null);
                                setEndVerse(null);
                              }}
                              disabled={saving}
                              hitSlop={6}
                              accessibilityRole="button"
                              accessibilityLabel="Volver a capítulo completo"
                            >
                              <Ionicons
                                name="close-circle"
                                size={16}
                                color={colors.primaryText}
                              />
                            </Pressable>
                          ) : null}
                        </View>
                      </View>

                      <View style={styles.previewRow}>
                        <Ionicons name="book" size={13} color={colors.accentText} />
                        <Text style={styles.previewText} numberOfLines={1}>
                          {formattedPassage}
                          {!hasCustomVerses ? ` · Capítulo completo (${maxVerses} vers.)` : ''}
                        </Text>
                      </View>
                    </View>
                  )}
                </View>

                {errorText ? (
                  <View style={styles.errorBox}>
                    <Ionicons name="alert-circle-outline" size={16} color={colors.danger} />
                    <Text style={styles.errorText}>{errorText}</Text>
                  </View>
                ) : null}
              </ScrollView>

              <View style={styles.footerRow}>
                <Pressable
                  style={styles.cancelBtn}
                  onPress={onClose}
                  disabled={saving}
                >
                  <Text style={styles.cancelBtnText}>Cancelar</Text>
                </Pressable>

                <Pressable
                  style={[styles.submitBtn, saving && styles.btnDisabled]}
                  onPress={() => void handleSave()}
                  disabled={saving}
                >
                  {saving ? (
                    <ActivityIndicator color={colors.onPrimary} size="small" />
                  ) : (
                    <>
                      <PrayingHandsMiniIcon size={17} color={colors.onPrimary} />
                      <Text style={styles.submitBtnText}>
                        {editingPrayer ? 'Guardar cambios' : 'Guardar petición'}
                      </Text>
                    </>
                  )}
                </Pressable>
              </View>
            </>
          )}
        </View>
      </ModalKeyboardView>
    </Modal>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    overlay: {
      flex: 1,
      backgroundColor: colors.overlay,
      justifyContent: 'flex-end',
    },
    sheet: {
      backgroundColor: colors.surface,
      borderTopLeftRadius: 22,
      borderTopRightRadius: 22,
      paddingHorizontal: 18,
      paddingTop: 18,
      paddingBottom: 24,
      maxHeight: '90%',
      gap: 12,
    },
    headerRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 10,
    },
    heading: {
      fontSize: 18,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    subHeading: {
      fontSize: 15,
      fontWeight: '700',
      color: colors.textPrimary,
      flex: 1,
      textAlign: 'center',
    },
    backBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingVertical: 4,
    },
    backBtnText: {
      fontSize: 14,
      fontWeight: '700',
      color: colors.primaryText,
    },
    headerSpacer: {
      width: 56,
    },
    privacyRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    privacyText: {
      fontSize: 12,
      color: colors.textSecondary,
      flex: 1,
    },
    formContent: {
      gap: 14,
      paddingVertical: 4,
    },
    fieldGroup: {
      gap: 6,
    },
    labelRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    label: {
      fontSize: 13,
      fontWeight: '600',
      color: colors.textPrimary,
    },
    clearLink: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.danger,
    },
    input: {
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 10,
      paddingHorizontal: 12,
      paddingVertical: 11,
      backgroundColor: colors.background,
      color: colors.textPrimary,
      fontSize: 14,
    },
    textArea: {
      minHeight: 88,
      textAlignVertical: 'top',
      lineHeight: 20,
    },
    passageCard: {
      backgroundColor: colors.background,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 12,
      padding: 12,
      gap: 10,
    },
    selectPassageBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 10,
      paddingHorizontal: 12,
      paddingVertical: 12,
    },
    selectPassagePlaceholder: {
      flex: 1,
      fontSize: 13,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    selectedPassageBlock: {
      gap: 8,
    },
    unifiedRow: {
      flexDirection: 'row',
      gap: 7,
    },
    selectorCell: {
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 11,
      paddingHorizontal: 10,
      paddingVertical: 8,
      minHeight: 52,
      justifyContent: 'center',
      gap: 2,
    },
    bookCell: {
      flex: 1.55,
    },
    chapterCell: {
      flex: 0.9,
    },
    verseCell: {
      flex: 1.1,
    },
    verseCellWrap: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 0,
      paddingVertical: 0,
      overflow: 'hidden',
    },
    verseCellMainPress: {
      flex: 1,
      paddingHorizontal: 10,
      paddingVertical: 8,
      justifyContent: 'center',
      gap: 2,
    },
    clearVerseBtn: {
      paddingRight: 7,
      paddingVertical: 10,
      alignItems: 'center',
      justifyContent: 'center',
    },
    selectorCellStatic: {
      backgroundColor: colors.surfaceMuted,
    },
    selectorCellHighlighted: {
      backgroundColor: colors.primaryLight,
      borderColor: colors.primaryBorder,
    },
    cellLabel: {
      fontSize: 10,
      fontWeight: '700',
      color: colors.textSecondary,
      textTransform: 'uppercase',
      letterSpacing: 0.3,
    },
    cellValueRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 3,
    },
    cellValue: {
      flex: 1,
      fontSize: 13,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    cellValuePlaceholder: {
      color: colors.textSecondary,
      fontWeight: '600',
    },
    cellValueHighlighted: {
      color: colors.primaryText,
    },
    previewRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    previewText: {
      flex: 1,
      fontSize: 12,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    // Estilos del selector de libros y cuadrícula
    searchRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      backgroundColor: colors.background,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 10,
      paddingHorizontal: 10,
      paddingVertical: 8,
    },
    searchInput: {
      flex: 1,
      fontSize: 14,
      color: colors.textPrimary,
    },
    testamentRow: {
      flexDirection: 'row',
      gap: 8,
    },
    testamentChip: {
      flex: 1,
      paddingVertical: 7,
      borderRadius: 9,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.background,
      alignItems: 'center',
    },
    testamentChipActive: {
      backgroundColor: colors.primary,
      borderColor: colors.primary,
    },
    testamentChipText: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.textSecondary,
    },
    testamentChipTextActive: {
      color: colors.onPrimary,
    },
    pickerList: {
      maxHeight: 360,
    },
    bookRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingVertical: 11,
      paddingHorizontal: 10,
      borderBottomWidth: 1,
      borderBottomColor: colors.surfaceMuted,
      borderRadius: 10,
    },
    bookRowSelected: {
      backgroundColor: colors.primaryLight,
    },
    bookRowLeft: {
      flex: 1,
      gap: 2,
    },
    bookName: {
      fontSize: 15,
      fontWeight: '600',
      color: colors.textPrimary,
    },
    bookNameSelected: {
      color: colors.primaryText,
      fontWeight: '700',
    },
    bookMeta: {
      fontSize: 12,
      color: colors.textSecondary,
    },
    emptySearchBox: {
      padding: 24,
      alignItems: 'center',
    },
    emptySearchText: {
      fontSize: 13,
      color: colors.textSecondary,
      textAlign: 'center',
    },
    gridHeaderBlock: {
      gap: 6,
    },
    modalPreviewPill: {
      alignSelf: 'flex-start',
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      backgroundColor: colors.primaryLight,
      borderWidth: 1,
      borderColor: colors.primaryBorder,
      borderRadius: 999,
      paddingHorizontal: 10,
      paddingVertical: 4,
    },
    modalPreviewText: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.primaryText,
    },
    gridSubtitle: {
      fontSize: 12,
      color: colors.textSecondary,
      lineHeight: 17,
    },
    gridContent: {
      gap: 8,
      paddingBottom: 12,
    },
    gridRow: {
      gap: 8,
    },
    gridCell: {
      flex: 1,
      maxWidth: '19%',
      aspectRatio: 1.15,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.background,
      alignItems: 'center',
      justifyContent: 'center',
    },
    gridCellInRange: {
      backgroundColor: colors.primaryLight,
      borderColor: colors.primaryBorder,
    },
    gridCellSelected: {
      backgroundColor: colors.primary,
      borderColor: colors.primary,
    },
    gridCellText: {
      fontSize: 14,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    gridCellTextInRange: {
      color: colors.primaryText,
    },
    gridCellTextSelected: {
      color: colors.onPrimary,
    },
    errorBox: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      backgroundColor: colors.dangerSoft,
      borderWidth: 1,
      borderColor: colors.dangerBorder,
      borderRadius: 10,
      padding: 10,
    },
    errorText: {
      flex: 1,
      fontSize: 12,
      fontWeight: '600',
      color: colors.danger,
    },
    footerRow: {
      flexDirection: 'row',
      gap: 10,
      paddingTop: 6,
    },
    cancelBtn: {
      paddingHorizontal: 14,
      paddingVertical: 13,
      borderRadius: 12,
      backgroundColor: colors.surfaceMuted,
      alignItems: 'center',
      justifyContent: 'center',
    },
    cancelBtnText: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.textSecondary,
    },
    submitBtn: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 7,
      paddingVertical: 13,
      borderRadius: 12,
      backgroundColor: colors.primary,
    },
    submitBtnText: {
      fontSize: 14,
      fontWeight: '700',
      color: colors.onPrimary,
    },
    btnDisabled: {
      opacity: 0.55,
    },
  });
}
