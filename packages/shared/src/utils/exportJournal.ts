import type { DevotionalNote, PrayerRequest } from '../types/database';
import { formatPassageLabel, getLocalDateString } from './bible';
import {
  addDaysToDateString,
  formatIsoDateParts,
  formatLongDateLabel,
  formatMonthYearLabel,
  formatShortDateLabel,
  getMonthDateBounds,
  parseIsoDateParts,
  toLocalDateStringFromIsoOrTimestamp,
} from './calendar';
import type { PrayerFilterStatus } from './prayer';

export type ExportPeriodPreset =
  | 'this_month'
  | 'previous_month'
  | 'last_30_days'
  | 'this_year'
  | 'all'
  | 'custom_month';

export interface JournalExportOptions {
  periodPreset: ExportPeriodPreset;
  /** Año para `custom_month` (p. ej. 2026). */
  customYear?: number;
  /** Mes 0–11 para `custom_month`. */
  customMonthIndex?: number;
  includeSoapNotes: boolean;
  favoritesOnly: boolean;
  includePrayers: boolean;
  prayerStatusFilter: PrayerFilterStatus;
}

export interface ExportDateRange {
  startDate: string | null;
  endDate: string | null;
  label: string;
  fileSlug: string;
}

export interface JournalExportDataset {
  userName: string;
  periodLabel: string;
  fileSlug: string;
  generatedAtIso: string;
  includeSoapNotes: boolean;
  includePrayers: boolean;
  notes: DevotionalNote[];
  prayers: PrayerRequest[];
}

function buildMonthRange(year: number, monthIndex: number): ExportDateRange {
  const safeMonth = Math.min(11, Math.max(0, monthIndex));
  const { startDate, endDate } = getMonthDateBounds(year, safeMonth);
  const mm = String(safeMonth + 1).padStart(2, '0');
  return {
    startDate,
    endDate,
    label: formatMonthYearLabel(year, safeMonth),
    fileSlug: `${year}-${mm}`,
  };
}

/**
 * Convierte la configuración de período elegida por el usuario en un rango YYYY-MM-DD exacto.
 */
export function resolveExportDateRange(
  options: Pick<JournalExportOptions, 'periodPreset' | 'customYear' | 'customMonthIndex'>,
  todayIso: string = getLocalDateString()
): ExportDateRange {
  const parsed = parseIsoDateParts(todayIso) ?? {
    year: new Date().getFullYear(),
    month: new Date().getMonth() + 1,
    day: new Date().getDate(),
  };

  const safeTodayIso = formatIsoDateParts(parsed.year, parsed.month, parsed.day);
  const currentYear = parsed.year;
  const currentMonthIndex = parsed.month - 1;

  if (options.periodPreset === 'this_month') {
    return buildMonthRange(currentYear, currentMonthIndex);
  }

  if (options.periodPreset === 'previous_month') {
    const prevYear = currentMonthIndex === 0 ? currentYear - 1 : currentYear;
    const prevMonth = currentMonthIndex === 0 ? 11 : currentMonthIndex - 1;
    return buildMonthRange(prevYear, prevMonth);
  }

  if (options.periodPreset === 'custom_month') {
    const targetYear = options.customYear ?? currentYear;
    const targetMonth = options.customMonthIndex ?? currentMonthIndex;
    return buildMonthRange(targetYear, targetMonth);
  }

  if (options.periodPreset === 'last_30_days') {
    const startDate = addDaysToDateString(safeTodayIso, -29);
    return {
      startDate,
      endDate: safeTodayIso,
      label: `Últimos 30 días (${formatShortDateLabel(startDate)} – ${formatShortDateLabel(safeTodayIso)})`,
      fileSlug: `ultimos-30-dias-${safeTodayIso}`,
    };
  }

  if (options.periodPreset === 'this_year') {
    return {
      startDate: formatIsoDateParts(currentYear, 1, 1),
      endDate: formatIsoDateParts(currentYear, 12, 31),
      label: `Año ${currentYear}`,
      fileSlug: `anio-${currentYear}`,
    };
  }

  return {
    startDate: null,
    endDate: null,
    label: 'Todo el historial',
    fileSlug: 'historial-completo',
  };
}

function extractLocalDateIso(value?: string | null): string | null {
  return toLocalDateStringFromIsoOrTimestamp(value);
}

function isDateWithinRange(
  dateIso: string | null,
  startDate: string | null,
  endDate: string | null
): boolean {
  if (!startDate && !endDate) return true;
  if (!dateIso) return false;
  if (startDate && dateIso < startDate) return false;
  if (endDate && dateIso > endDate) return false;
  return true;
}

function compareIsoTimestampsDesc(a: string, b: string): number {
  const msA = Date.parse(a);
  const msB = Date.parse(b);
  if (Number.isFinite(msA) && Number.isFinite(msB) && msA !== msB) {
    return msB - msA;
  }
  return b.localeCompare(a);
}

/**
 * Filtra y ordena notas SOAP y peticiones de oración privadas para la exportación.
 */
export function filterExportDataset(params: {
  notes: DevotionalNote[];
  prayers: PrayerRequest[];
  options: JournalExportOptions;
  userName?: string | null;
  todayIso?: string;
  generatedAtIso?: string;
}): JournalExportDataset {
  const todayIso = params.todayIso ?? getLocalDateString();
  const range = resolveExportDateRange(params.options, todayIso);

  const filteredNotes = params.options.includeSoapNotes
    ? params.notes
        .filter((note) => {
          if (params.options.favoritesOnly && !note.is_favorite) return false;
          return isDateWithinRange(note.note_date, range.startDate, range.endDate);
        })
        .sort((a, b) => {
          if (a.note_date !== b.note_date) return b.note_date.localeCompare(a.note_date);
          return compareIsoTimestampsDesc(a.updated_at, b.updated_at);
        })
    : [];

  const filteredPrayers = params.options.includePrayers
    ? params.prayers
        .filter((prayer) => {
          if (params.options.prayerStatusFilter === 'active' && prayer.is_answered) return false;
          if (params.options.prayerStatusFilter === 'answered' && !prayer.is_answered) return false;

          const createdDate = extractLocalDateIso(prayer.created_at);
          const answeredDate = extractLocalDateIso(prayer.answered_at);
          return (
            isDateWithinRange(createdDate, range.startDate, range.endDate) ||
            isDateWithinRange(answeredDate, range.startDate, range.endDate)
          );
        })
        .sort((a, b) => {
          if (a.is_answered !== b.is_answered) return a.is_answered ? 1 : -1;
          if (a.is_answered && b.is_answered) {
            const aDate = a.answered_at ?? a.created_at;
            const bDate = b.answered_at ?? b.created_at;
            const cmp = compareIsoTimestampsDesc(aDate, bDate);
            if (cmp !== 0) return cmp;
          }
          return compareIsoTimestampsDesc(a.created_at, b.created_at);
        })
    : [];

  return {
    userName: params.userName?.trim() || 'Mi Diario Espiritual',
    periodLabel: range.label,
    fileSlug: range.fileSlug,
    generatedAtIso: extractLocalDateIso(params.generatedAtIso) ?? todayIso,
    includeSoapNotes: params.options.includeSoapNotes,
    includePrayers: params.options.includePrayers,
    notes: filteredNotes,
    prayers: filteredPrayers,
  };
}

export function buildExportFilename(
  fileSlug: string,
  ext: 'md' | 'pdf'
): string {
  const safeSlug = fileSlug
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  return `reading-devo-diario-${safeSlug || 'respaldo'}.${ext}`;
}

/**
 * Genera un documento Markdown limpio y portable con el diario SOAP y cuaderno de oración.
 */
export function buildJournalMarkdown(dataset: JournalExportDataset): string {
  const lines: string[] = [];

  const formatIndentedMarkdown = (text: string) =>
    text.trim().replace(/\r\n/g, '\n').replace(/\n/g, '\n    ');

  const generatedDateIso = extractLocalDateIso(dataset.generatedAtIso) ?? dataset.generatedAtIso;

  lines.push('# Diario Espiritual — Reading Devo');
  lines.push('');
  lines.push(`- **Usuario:** ${dataset.userName}`);
  lines.push(`- **Período:** ${dataset.periodLabel}`);
  lines.push(`- **Generado:** ${formatLongDateLabel(generatedDateIso)}`);

  const summaryParts: string[] = [];
  if (dataset.includeSoapNotes) {
    summaryParts.push(
      `${dataset.notes.length} ${dataset.notes.length === 1 ? 'nota SOAP' : 'notas SOAP'}`
    );
  }
  if (dataset.includePrayers) {
    const answeredCount = dataset.prayers.filter((p) => p.is_answered).length;
    summaryParts.push(
      `${dataset.prayers.length} ${dataset.prayers.length === 1 ? 'petición de oración' : 'peticiones de oración'} (${answeredCount} contestadas)`
    );
  }
  if (summaryParts.length > 0) {
    lines.push(`- **Resumen:** ${summaryParts.join(' · ')}`);
  }

  lines.push('');
  lines.push('---');

  if (dataset.includeSoapNotes) {
    lines.push('');
    lines.push('## Diario Devocional (SOAP)');
    lines.push('');

    if (dataset.notes.length === 0) {
      lines.push('_No hay notas devocionales registradas en este período._');
      lines.push('');
    } else {
      for (const note of dataset.notes) {
        const passage = formatPassageLabel(note.book_code, note.chapter);
        const dateHeading = formatLongDateLabel(note.note_date);
        const favoriteBadge = note.is_favorite ? ' ★' : '';
        const title = passage
          ? `### ${dateHeading} — ${passage}${favoriteBadge}`
          : `### ${dateHeading}${favoriteBadge}`;

        lines.push(title);
        lines.push('');

        if (note.scripture?.trim()) {
          lines.push('**S — Escritura**');
          lines.push(`> ${note.scripture.trim().replace(/\r\n/g, '\n').replace(/\n/g, '\n> ')}`);
          lines.push('');
        }

        if (note.observation?.trim()) {
          lines.push('**O — Observación**');
          lines.push(note.observation.trim());
          lines.push('');
        }

        if (note.application?.trim()) {
          lines.push('**A — Aplicación**');
          lines.push(note.application.trim());
          lines.push('');
        }

        if (note.prayer?.trim()) {
          lines.push('**P — Oración**');
          lines.push(note.prayer.trim());
          lines.push('');
        }

        if (note.tags && note.tags.length > 0) {
          lines.push(`_Etiquetas:_ ${note.tags.map((tag) => `#${tag}`).join(' ')}`);
          lines.push('');
        }

        lines.push('---');
        lines.push('');
      }
    }
  }

  if (dataset.includePrayers) {
    lines.push('');
    lines.push('## Cuaderno de Oración');
    lines.push('');

    if (dataset.prayers.length === 0) {
      lines.push('_No hay peticiones de oración registradas en este período._');
      lines.push('');
    } else {
      const activePrayers = dataset.prayers.filter((p) => !p.is_answered);
      const answeredPrayers = dataset.prayers.filter((p) => p.is_answered);

      if (activePrayers.length > 0) {
        lines.push(`### Peticiones activas (${activePrayers.length})`);
        lines.push('');
        for (const prayer of activePrayers) {
          const createdDate = extractLocalDateIso(prayer.created_at);
          lines.push(`- **${prayer.title.trim()}**`);
          if (prayer.linked_passage?.trim()) {
            lines.push(`  - *Pasaje:* ${prayer.linked_passage.trim()}`);
          }
          if (createdDate) {
            lines.push(`  - *Fecha:* ${formatShortDateLabel(createdDate)}`);
          }
          if (prayer.details?.trim()) {
            lines.push(`  - *Detalles:* ${formatIndentedMarkdown(prayer.details)}`);
          }
        }
        lines.push('');
      }

      if (answeredPrayers.length > 0) {
        lines.push(`### Oraciones contestadas (${answeredPrayers.length})`);
        lines.push('');
        for (const prayer of answeredPrayers) {
          const answeredDate = extractLocalDateIso(prayer.answered_at);
          lines.push(`- ✅ **${prayer.title.trim()}**`);
          if (prayer.linked_passage?.trim()) {
            lines.push(`  - *Pasaje:* ${prayer.linked_passage.trim()}`);
          }
          if (answeredDate) {
            lines.push(`  - *Contestada el:* ${formatShortDateLabel(answeredDate)}`);
          }
          if (prayer.details?.trim()) {
            lines.push(`  - *Petición:* ${formatIndentedMarkdown(prayer.details)}`);
          }
          if (prayer.testimony?.trim()) {
            lines.push(`  - *Testimonio:* ${formatIndentedMarkdown(prayer.testimony)}`);
          }
        }
        lines.push('');
      }
    }
  }

  lines.push('_Documento privado generado desde Reading Devo._');
  return lines.join('\n').replace(/\r\n?/g, '\n');
}

export function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function renderHtmlParagraph(text: string): string {
  return escapeHtml(text.trim()).replace(/\r?\n/g, '<br />');
}

/**
 * Genera HTML listo para imprimir/exportar a PDF vía `expo-print` con la estética de Reading Devo.
 */
export function buildJournalHtml(dataset: JournalExportDataset): string {
  const answeredCount = dataset.prayers.filter((p) => p.is_answered).length;
  const activeCount = dataset.prayers.length - answeredCount;

  const soapCardsHtml = dataset.notes
    .map((note) => {
      const passage = formatPassageLabel(note.book_code, note.chapter);
      const tagsHtml =
        note.tags && note.tags.length > 0
          ? `<div class="tags">${note.tags
              .map((tag) => `<span class="tag">#${escapeHtml(tag)}</span>`)
              .join('')}</div>`
          : '';

      return `
        <article class="entry-card">
          <div class="entry-header">
            <div>
              <div class="entry-date">${escapeHtml(formatLongDateLabel(note.note_date))}</div>
              ${passage ? `<div class="entry-passage">${escapeHtml(passage)}</div>` : ''}
            </div>
            ${note.is_favorite ? '<span class="fav-badge">★ Favorita</span>' : ''}
          </div>
          ${
            note.scripture?.trim()
              ? `<div class="soap-block scripture-block"><div class="soap-label">S · Escritura</div><div class="soap-text scripture-text">${renderHtmlParagraph(note.scripture)}</div></div>`
              : ''
          }
          ${
            note.observation?.trim()
              ? `<div class="soap-block"><div class="soap-label">O · Observación</div><div class="soap-text">${renderHtmlParagraph(note.observation)}</div></div>`
              : ''
          }
          ${
            note.application?.trim()
              ? `<div class="soap-block"><div class="soap-label">A · Aplicación</div><div class="soap-text">${renderHtmlParagraph(note.application)}</div></div>`
              : ''
          }
          ${
            note.prayer?.trim()
              ? `<div class="soap-block"><div class="soap-label">P · Oración</div><div class="soap-text">${renderHtmlParagraph(note.prayer)}</div></div>`
              : ''
          }
          ${tagsHtml}
        </article>
      `;
    })
    .join('\n');

  const prayerCardsHtml = dataset.prayers
    .map((prayer) => {
      const createdDate = extractLocalDateIso(prayer.created_at);
      const answeredDate = extractLocalDateIso(prayer.answered_at);
      const statusBadge = prayer.is_answered
        ? `<span class="status-badge status-answered">✓ Contestada${answeredDate ? ` · ${escapeHtml(formatShortDateLabel(answeredDate))}` : ''}</span>`
        : '<span class="status-badge status-active">En oración</span>';

      return `
        <article class="prayer-card ${prayer.is_answered ? 'prayer-answered' : ''}">
          <div class="entry-header">
            <div class="prayer-title">${escapeHtml(prayer.title.trim())}</div>
            ${statusBadge}
          </div>
          <div class="prayer-meta">
            ${prayer.linked_passage?.trim() ? `<span class="meta-pill">${escapeHtml(prayer.linked_passage.trim())}</span>` : ''}
            ${createdDate ? `<span class="meta-date">Creada: ${escapeHtml(formatShortDateLabel(createdDate))}</span>` : ''}
          </div>
          ${prayer.details?.trim() ? `<div class="soap-text">${renderHtmlParagraph(prayer.details)}</div>` : ''}
          ${
            prayer.testimony?.trim()
              ? `<div class="testimony-box"><div class="soap-label">Testimonio</div><div class="soap-text">${renderHtmlParagraph(prayer.testimony)}</div></div>`
              : ''
          }
        </article>
      `;
    })
    .join('\n');

  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="color-scheme" content="light" />
  <title>Diario Espiritual — ${escapeHtml(dataset.periodLabel)}</title>
  <style>
    @page { margin: 18mm 15mm; }
    :root { color-scheme: light; }
    *, *::before, *::after { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 0;
      font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      color: #1E2421;
      background: #FFFFFF;
      line-height: 1.55;
      font-size: 0.875rem;
      overflow-wrap: break-word;
    }
    h1, h2 {
      text-wrap: balance;
    }
    p, .soap-text {
      text-wrap: pretty;
    }
    .cover {
      background: #FAF8F5;
      border: 1px solid #E5E0D8;
      border-top: 5px solid #2C4A3E;
      border-radius: 12px;
      padding: 20px 22px;
      margin-bottom: 22px;
    }
    .brand {
      font-size: 11px;
      letter-spacing: 1.2px;
      text-transform: uppercase;
      color: #C68B59;
      font-weight: 700;
      margin-bottom: 4px;
    }
    h1 {
      margin: 0 0 6px 0;
      font-size: 24px;
      color: #2C4A3E;
    }
    .subtitle {
      font-size: 14px;
      color: #5F6B65;
      margin: 0 0 14px 0;
    }
    .meta-grid {
      display: flex;
      flex-wrap: wrap;
      gap: 10px;
    }
    .stat-pill {
      background: #FFFFFF;
      border: 1px solid #E5E0D8;
      border-radius: 8px;
      padding: 6px 12px;
      font-size: 12px;
      color: #1E2421;
    }
    .stat-pill strong { color: #2C4A3E; }
    h2 {
      font-size: 17px;
      color: #2C4A3E;
      border-bottom: 2px solid #E6F0EC;
      padding-bottom: 6px;
      margin: 22px 0 14px 0;
    }
    .entry-card, .prayer-card {
      border: 1px solid #E5E0D8;
      border-radius: 12px;
      padding: 14px 16px;
      margin-bottom: 14px;
      background: #FFFFFF;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .prayer-answered {
      background: #F6FBF8;
      border-color: #C6E2D4;
    }
    .entry-header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 12px;
      margin-bottom: 10px;
    }
    .entry-date {
      font-size: 12px;
      font-weight: 700;
      color: #5F6B65;
      text-transform: capitalize;
    }
    .entry-passage {
      font-size: 15px;
      font-weight: 700;
      color: #2C4A3E;
      margin-top: 2px;
    }
    .fav-badge {
      background: #FDF3E3;
      color: #9A661F;
      border: 1px solid #EBD3A3;
      border-radius: 999px;
      padding: 3px 9px;
      font-size: 11px;
      font-weight: 700;
      white-space: nowrap;
    }
    .soap-block {
      margin-top: 9px;
    }
    .scripture-block {
      background: #FAF8F5;
      border-left: 3px solid #C68B59;
      padding: 8px 11px;
      border-radius: 0 8px 8px 0;
    }
    .soap-label {
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.4px;
      text-transform: uppercase;
      color: #2C4A3E;
      margin-bottom: 3px;
    }
    .soap-text {
      font-size: 13px;
      color: #1E2421;
    }
    .scripture-text {
      font-style: italic;
    }
    .tags {
      margin-top: 10px;
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }
    .tag {
      background: #E6F0EC;
      color: #2C4A3E;
      border-radius: 999px;
      padding: 2px 8px;
      font-size: 11px;
      font-weight: 600;
    }
    .prayer-title {
      font-size: 14px;
      font-weight: 700;
      color: #1E2421;
    }
    .prayer-meta {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
      margin-bottom: 8px;
      font-size: 11px;
      color: #5F6B65;
    }
    .meta-pill {
      background: #E6F0EC;
      color: #2C4A3E;
      border-radius: 999px;
      padding: 2px 8px;
      font-weight: 600;
    }
    .status-badge {
      border-radius: 999px;
      padding: 3px 9px;
      font-size: 11px;
      font-weight: 700;
      white-space: nowrap;
    }
    .status-active {
      background: #FDF5E7;
      color: #8A5A12;
      border: 1px solid #EBD3A3;
    }
    .status-answered {
      background: #E6F4EC;
      color: #2E7D5B;
      border: 1px solid #BFE0CE;
    }
    .testimony-box {
      margin-top: 10px;
      background: #FFFFFF;
      border-left: 3px solid #2E7D5B;
      padding: 7px 10px;
      border-radius: 0 8px 8px 0;
    }
    .empty-msg {
      color: #5F6B65;
      font-style: italic;
      padding: 10px 0;
    }
    .footer {
      margin-top: 26px;
      padding-top: 10px;
      border-top: 1px solid #E5E0D8;
      text-align: center;
      font-size: 11px;
      color: #5F6B65;
    }
  </style>
</head>
<body>
  <header class="cover">
    <div class="brand">Reading Devo · Respaldo Personal Privado</div>
    <h1>Diario Espiritual</h1>
    <p class="subtitle">${escapeHtml(dataset.userName)} · ${escapeHtml(dataset.periodLabel)}</p>
    <div class="meta-grid">
      <div class="stat-pill">Generado: <strong>${escapeHtml(formatLongDateLabel(extractLocalDateIso(dataset.generatedAtIso) ?? dataset.generatedAtIso))}</strong></div>
      ${
        dataset.includeSoapNotes
          ? `<div class="stat-pill">Notas SOAP: <strong>${dataset.notes.length}</strong></div>`
          : ''
      }
      ${
        dataset.includePrayers
          ? `<div class="stat-pill">Oraciones: <strong>${dataset.prayers.length}</strong> (${activeCount} activas · ${answeredCount} contestadas)</div>`
          : ''
      }
    </div>
  </header>

  ${
    dataset.includeSoapNotes
      ? `<section>
          <h2>Diario Devocional (SOAP)</h2>
          ${dataset.notes.length > 0 ? soapCardsHtml : '<p class="empty-msg">No hay notas devocionales registradas en este período.</p>'}
        </section>`
      : ''
  }

  ${
    dataset.includePrayers
      ? `<section>
          <h2>Cuaderno de Oración</h2>
          ${dataset.prayers.length > 0 ? prayerCardsHtml : '<p class="empty-msg">No hay peticiones de oración registradas en este período.</p>'}
        </section>`
      : ''
  }

  <footer class="footer">
    Documento estrictamente privado generado localmente desde Reading Devo.
  </footer>
</body>
</html>`;
}
