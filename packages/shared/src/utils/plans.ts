import { BIBLE_BOOK_MAP } from '../data/bibleCanon';
import type { PlanCategory, PlanPortion } from '../types/database';
import { expandChapterRange } from './bible';

export const PLAN_CATEGORY_LABELS: Record<PlanCategory, string> = {
  book_study: 'Estudio de Libro',
  thematic: 'Temático',
  yearly: 'Anual',
  chronological: 'Cronológico',
  seasonal: 'Especial',
  church: 'Iglesia',
};

export const PLAN_CATEGORY_OPTIONS: ReadonlyArray<{
  value: PlanCategory | 'all';
  label: string;
}> = [
  { value: 'all', label: 'Todos' },
  { value: 'book_study', label: PLAN_CATEGORY_LABELS.book_study },
  { value: 'thematic', label: PLAN_CATEGORY_LABELS.thematic },
  { value: 'yearly', label: PLAN_CATEGORY_LABELS.yearly },
  { value: 'chronological', label: PLAN_CATEGORY_LABELS.chronological },
  { value: 'seasonal', label: PLAN_CATEGORY_LABELS.seasonal },
  { value: 'church', label: PLAN_CATEGORY_LABELS.church },
];

export interface PlanPortionChapterItem {
  key: string; // `${portionId}:${chapter}`
  portionId: string;
  bookCode: string;
  bookName: string;
  chapter: number;
  startVerse?: number | null;
  endVerse?: number | null;
  label: string;
}

export interface PlanProgressSummary {
  completedDays: number;
  totalDays: number;
  percentage: number;
  isCompleted: boolean;
}

export function getPlanCategoryLabel(category: PlanCategory): string {
  return PLAN_CATEGORY_LABELS[category] ?? category;
}

export function buildPlanChapterKey(portionId: string, chapter: number): string {
  return `${portionId}:${chapter}`;
}

/**
 * Formatea una porción de plan en texto legible (p. ej. "Proverbios 1", "Salmos 1–3" o "Juan 3:1–16").
 */
export function formatPlanPortionLabel(
  portion: Pick<PlanPortion, 'book_code' | 'start_chapter' | 'end_chapter' | 'start_verse' | 'end_verse'>
): string {
  const bookName = BIBLE_BOOK_MAP.get(portion.book_code)?.name ?? portion.book_code;

  if (portion.end_chapter > portion.start_chapter) {
    if (portion.start_verse != null && portion.end_verse != null) {
      return `${bookName} ${portion.start_chapter}:${portion.start_verse}–${portion.end_chapter}:${portion.end_verse}`;
    }
    return `${bookName} ${portion.start_chapter}–${portion.end_chapter}`;
  }

  if (portion.start_verse != null) {
    if (portion.end_verse != null && portion.end_verse > portion.start_verse) {
      return `${bookName} ${portion.start_chapter}:${portion.start_verse}–${portion.end_verse}`;
    }
    return `${bookName} ${portion.start_chapter}:${portion.start_verse}`;
  }

  return `${bookName} ${portion.start_chapter}`;
}

/**
 * Expande una lista de porciones de un día en capítulos individuales marcables con checkbox.
 */
export function expandPlanPortionChapters(portions: PlanPortion[]): PlanPortionChapterItem[] {
  const items: PlanPortionChapterItem[] = [];

  for (const portion of portions) {
    const book = BIBLE_BOOK_MAP.get(portion.book_code);
    const bookName = book?.name ?? portion.book_code;
    const maxChapters = book?.chapters ?? Math.max(portion.start_chapter, portion.end_chapter);
    const chapters = expandChapterRange(portion.start_chapter, portion.end_chapter, maxChapters);
    const isSingleChapter = portion.start_chapter === portion.end_chapter;

    for (const chapter of chapters) {
      items.push({
        key: buildPlanChapterKey(portion.id, chapter),
        portionId: portion.id,
        bookCode: portion.book_code,
        bookName,
        chapter,
        startVerse: isSingleChapter ? portion.start_verse : null,
        endVerse: isSingleChapter ? portion.end_verse : null,
        label: isSingleChapter ? formatPlanPortionLabel(portion) : `${bookName} ${chapter}`,
      });
    }
  }

  return items;
}

/**
 * Calcula el progreso de una inscripción de plan a partir de `current_day`, `total_days` y `completed_at`.
 */
export function calculatePlanProgress(
  currentDay: number,
  totalDays: number,
  completedAt?: string | null
): PlanProgressSummary {
  const safeTotal = Math.max(1, totalDays);

  if (completedAt) {
    return {
      completedDays: safeTotal,
      totalDays: safeTotal,
      percentage: 100,
      isCompleted: true,
    };
  }

  const completedDays = Math.max(0, Math.min(safeTotal, currentDay - 1));
  const percentage = Math.round((completedDays / safeTotal) * 100);

  return {
    completedDays,
    totalDays: safeTotal,
    percentage,
    isCompleted: false,
  };
}
