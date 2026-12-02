import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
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

type ModalStep =
  | 'form'
  | 'book_picker'
  | 'chapter_picker'
  | 'start_verse_picker'
  | 'end_verse_picker';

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

  // Estado estricto del pasaje bíblico (solo seleccionable, sin texto libre)
  const [selectedBook, setSelectedBook] = useState<BibleBook | null>(null);
  const [selectedChapter, setSelectedChapter] = useState<number>(1);
  const [useVerses, setUseVerses] = useState<boolean>(false);
  const [startVerse, setStartVerse] = useState<number>(1);
  const [endVerse, setEndVerse] = useState<number | null>(null);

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
      if (parsed.startVerse !== null) {
        setUseVerses(true);
        setStartVerse(parsed.startVerse);
        setEndVerse(parsed.endVerse);
      } else {
        setUseVerses(false);
        setStartVerse(1);
        setEndVerse(null);
      }
    } else {
      setSelectedBook(null);
      setSelectedChapter(1);
      setUseVerses(false);
      setStartVerse(1);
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

  const formattedPassage = useMemo(() => {
    if (!selectedBook) return '';
    const suffix = useVerses ? formatVerseRangeSuffix(startVerse, endVerse) : '';
    return `${selectedBook.name} ${selectedChapter}${suffix}`;
  }, [endVerse, selectedBook, selectedChapter, startVerse, useVerses]);

  const filteredBooks = useMemo(() => {
    const q = normalizeSearchText(bookSearch);
    return BIBLE_BOOKS.filter((book) => {
      if (bookTestament !== 'ALL' && book.testament !== bookTestament) return false;
      if (!q) return true;
      return (
        normalizeSearchText(book.name).includes(q) ||
        normalizeSearchText(book.shortName).includes(q) ||
        normalizeSearchText(book.section).includes(q)
      );
    });
  }, [bookSearch, bookTestament]);

  const numberPickerConfig = useMemo(() => {
    if (!selectedBook) return null;

    if (step === 'chapter_picker') {
      return {
        title: `Capítulo de ${selectedBook.name}`,
        subtitle: `Elige un capítulo existente (1–${selectedBook.chapters})`,
        options: Array.from({ length: selectedBook.chapters }, (_, i) => i + 1),
        selectedValue: selectedChapter as number | null,
        allowClear: false,
        clearLabel: '',
      };
    }

    if (step === 'start_verse_picker') {
      return {
        title: `Versículo inicial — ${selectedBook.name} ${selectedChapter}`,
        subtitle: `Elige un versículo existente (1–${maxVerses})`,
        options: Array.from({ length: maxVerses }, (_, i) => i + 1),
        selectedValue: startVerse as number | null,
        allowClear: false,
        clearLabel: '',
      };
    }

    if (step === 'end_verse_picker') {
      return {
        title: `Versículo final — ${selectedBook.name} ${selectedChapter}`,
        subtitle: `Elige hasta qué versículo (${startVerse}–${maxVerses}) o deja solo el versículo ${startVerse}`,
        options: Array.from(
          { length: Math.max(0, maxVerses - startVerse + 1) },
          (_, i) => startVerse + i
        ),
        selectedValue: endVerse,
        allowClear: true,
        clearLabel: `Solo versículo ${startVerse} (sin rango)`,
      };
    }

    return null;
  }, [endVerse, maxVerses, selectedBook, selectedChapter, startVerse, step]);

  function handleSelectBook(book: BibleBook) {
    setSelectedBook(book);
    setSelectedChapter(1);
    setUseVerses(false);
    setStartVerse(1);
    setEndVerse(null);
    setStep('form');
  }

  function handleClearPassage() {
    setSelectedBook(null);
    setSelectedChapter(1);
    setUseVerses(false);
    setStartVerse(1);
    setEndVerse(null);
  }

  function handleSelectNumber(value: number | null) {
    if (step === 'chapter_picker' && value !== null) {
      setSelectedChapter(value);
      const nextMaxV = selectedBook ? (getChapterVerseCount(selectedBook.code, value) ?? 1) : 1;
      setStartVerse((prev) => Math.min(nextMaxV, Math.max(1, prev)));
      setEndVerse((prev) => {
        if (prev === null) return null;
        if (prev > nextMaxV) return null;
        return prev;
      });
    } else if (step === 'start_verse_picker' && value !== null) {
      setStartVerse(value);
      setEndVerse((prev) => (prev !== null && prev <= value ? null : prev));
    } else if (step === 'end_verse_picker') {
      if (value === null || value <= startVerse) {
        setEndVerse(null);
      } else {
        setEndVerse(value);
      }
    }
    setStep('form');
  }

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
      <KeyboardAvoidingView
        style={styles.overlay}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.sheet}>
          {/* VISTA 1: Selector estricto de los 66 libros */}
          {step === 'book_picker' ? (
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
                <Text style={styles.subHeading}>Elegir libro bíblico</Text>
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
                    { id: 'AT', label: 'Antiguo Test.' },
                    { id: 'NT', label: 'Nuevo Test.' },
                  ] as const
                ).map((item) => {
                  const active = bookTestament === item.id;
                  return (
                    <Pressable
                      key={item.id}
                      style={[styles.testamentChip, active && styles.testamentChipActive]}
                      onPress={() => setBookTestament(item.id)}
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
          ) : numberPickerConfig ? (
            /* VISTA 2: Cuadrícula estricta de capítulos o versículos */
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
                <View style={styles.headerSpacer} />
              </View>

              <View style={styles.gridHeaderBlock}>
                <Text style={styles.subHeading}>{numberPickerConfig.title}</Text>
                <Text style={styles.gridSubtitle}>{numberPickerConfig.subtitle}</Text>
              </View>

              {numberPickerConfig.allowClear ? (
                <Pressable
                  style={[
                    styles.clearOptionBtn,
                    numberPickerConfig.selectedValue === null && styles.clearOptionBtnActive,
                  ]}
                  onPress={() => handleSelectNumber(null)}
                >
                  <Text
                    style={[
                      styles.clearOptionText,
                      numberPickerConfig.selectedValue === null && styles.clearOptionTextActive,
                    ]}
                  >
                    {numberPickerConfig.clearLabel}
                  </Text>
                  {numberPickerConfig.selectedValue === null ? (
                    <Ionicons name="checkmark-circle" size={18} color={colors.primaryText} />
                  ) : null}
                </Pressable>
              ) : null}

              <FlatList
                data={numberPickerConfig.options}
                keyExtractor={(item) => String(item)}
                numColumns={5}
                style={styles.pickerList}
                contentContainerStyle={styles.gridContent}
                columnWrapperStyle={styles.gridRow}
                renderItem={({ item }) => {
                  const isSelected = numberPickerConfig.selectedValue === item;
                  return (
                    <Pressable
                      style={[styles.gridCell, isSelected && styles.gridCellSelected]}
                      onPress={() => handleSelectNumber(item)}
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

                {/* Selector estricto de pasaje bíblico (solo selección de lista/cuadrícula) */}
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
                    >
                      <Ionicons name="book-outline" size={18} color={colors.primaryText} />
                      <Text style={styles.selectPassagePlaceholder}>
                        Seleccionar libro, capítulo y versículo...
                      </Text>
                      <Ionicons name="chevron-forward" size={17} color={colors.primaryText} />
                    </Pressable>
                  ) : (
                    <View style={styles.selectedPassageBlock}>
                      {/* Vista previa del pasaje validado */}
                      <View style={styles.previewPill}>
                        <Ionicons name="book" size={14} color={colors.accentText} />
                        <Text style={styles.previewPillText}>{formattedPassage}</Text>
                      </View>

                      {/* Fila Libro + Capítulo */}
                      <View style={styles.selectorsRow}>
                        <View style={styles.selectorColWide}>
                          <Text style={styles.subLabel}>Libro</Text>
                          <Pressable
                            style={styles.dropdownBtn}
                            onPress={() => setStep('book_picker')}
                            disabled={saving}
                          >
                            <Text style={styles.dropdownValue} numberOfLines={1}>
                              {selectedBook.name}
                            </Text>
                            <Ionicons name="chevron-down" size={16} color={colors.primaryText} />
                          </Pressable>
                        </View>

                        <View style={styles.selectorColNarrow}>
                          <Text style={styles.subLabel}>Capítulo</Text>
                          <Pressable
                            style={styles.dropdownBtn}
                            onPress={() => setStep('chapter_picker')}
                            disabled={saving}
                          >
                            <Text style={styles.dropdownValue}>Cap. {selectedChapter}</Text>
                            <Ionicons name="chevron-down" size={16} color={colors.primaryText} />
                          </Pressable>
                        </View>
                      </View>

                      {/* Alcance: Capítulo completo vs Versículo(s) */}
                      <View style={styles.modeRow}>
                        <Pressable
                          style={[styles.modePill, !useVerses && styles.modePillActive]}
                          onPress={() => {
                            setUseVerses(false);
                            setEndVerse(null);
                          }}
                          disabled={saving}
                        >
                          <Text
                            style={[
                              styles.modePillText,
                              !useVerses && styles.modePillTextActive,
                            ]}
                          >
                            Capítulo completo
                          </Text>
                        </Pressable>
                        <Pressable
                          style={[styles.modePill, useVerses && styles.modePillActive]}
                          onPress={() => {
                            setUseVerses(true);
                            setStartVerse((prev) => Math.min(maxVerses, Math.max(1, prev)));
                          }}
                          disabled={saving}
                        >
                          <Text
                            style={[
                              styles.modePillText,
                              useVerses && styles.modePillTextActive,
                            ]}
                          >
                            Versículo(s)
                          </Text>
                        </Pressable>
                      </View>

                      {useVerses ? (
                        <View style={styles.selectorsRow}>
                          <View style={styles.selectorColEqual}>
                            <Text style={styles.subLabel}>Desde versículo</Text>
                            <Pressable
                              style={styles.dropdownBtn}
                              onPress={() => setStep('start_verse_picker')}
                              disabled={saving}
                            >
                              <Text style={styles.dropdownValue}>Vers. {startVerse}</Text>
                              <Ionicons name="chevron-down" size={16} color={colors.primaryText} />
                            </Pressable>
                          </View>

                          <View style={styles.selectorColEqual}>
                            <Text style={styles.subLabel}>Hasta (opcional)</Text>
                            <Pressable
                              style={styles.dropdownBtn}
                              onPress={() => setStep('end_verse_picker')}
                              disabled={saving}
                            >
                              <Text
                                style={[
                                  styles.dropdownValue,
                                  endVerse === null && styles.dropdownPlaceholder,
                                ]}
                                numberOfLines={1}
                              >
                                {endVerse !== null ? `Vers. ${endVerse}` : 'Solo 1 vers.'}
                              </Text>
                              <Ionicons name="chevron-down" size={16} color={colors.primaryText} />
                            </Pressable>
                          </View>
                        </View>
                      ) : null}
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
                      <Ionicons name="heart" size={16} color={colors.onPrimary} />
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
      </KeyboardAvoidingView>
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
      fontSize: 16,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    backBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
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
    subLabel: {
      fontSize: 11,
      fontWeight: '600',
      color: colors.textSecondary,
      marginBottom: 4,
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
      gap: 10,
    },
    previewPill: {
      alignSelf: 'flex-start',
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      backgroundColor: colors.accentSoft,
      borderWidth: 1,
      borderColor: colors.accentBorder,
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: 999,
    },
    previewPillText: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.accentText,
    },
    selectorsRow: {
      flexDirection: 'row',
      gap: 8,
    },
    selectorColWide: {
      flex: 1.4,
    },
    selectorColNarrow: {
      flex: 1,
    },
    selectorColEqual: {
      flex: 1,
    },
    dropdownBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 6,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 10,
      paddingHorizontal: 10,
      paddingVertical: 10,
    },
    dropdownValue: {
      flex: 1,
      fontSize: 13,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    dropdownPlaceholder: {
      color: colors.textSecondary,
      fontWeight: '600',
    },
    modeRow: {
      flexDirection: 'row',
      backgroundColor: colors.surfaceMuted,
      borderRadius: 10,
      padding: 3,
      gap: 4,
    },
    modePill: {
      flex: 1,
      paddingVertical: 7,
      borderRadius: 8,
      alignItems: 'center',
    },
    modePillActive: {
      backgroundColor: colors.surface,
    },
    modePillText: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    modePillTextActive: {
      color: colors.primaryText,
      fontWeight: '700',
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
      maxHeight: 380,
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
      gap: 2,
    },
    gridSubtitle: {
      fontSize: 12,
      color: colors.textSecondary,
    },
    clearOptionBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 12,
      paddingVertical: 10,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.background,
    },
    clearOptionBtnActive: {
      backgroundColor: colors.primaryLight,
      borderColor: colors.primaryText,
    },
    clearOptionText: {
      fontSize: 13,
      fontWeight: '600',
      color: colors.textPrimary,
    },
    clearOptionTextActive: {
      color: colors.primaryText,
      fontWeight: '700',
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
      maxWidth: '20%',
      aspectRatio: 1.15,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.background,
      alignItems: 'center',
      justifyContent: 'center',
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
      paddingHorizontal: 16,
      paddingVertical: 13,
      borderRadius: 12,
      backgroundColor: colors.surfaceMuted,
      alignItems: 'center',
      justifyContent: 'center',
    },
    cancelBtnText: {
      fontSize: 14,
      fontWeight: '700',
      color: colors.textSecondary,
    },
    submitBtn: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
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
