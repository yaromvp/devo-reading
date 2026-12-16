/**
 * Script reproducible para descargar RVR1960 desde Bolls.life y generar
 * el paquete compacto `apps/mobile/assets/bibles/RVR1960.json`.
 *
 * Uso: node apps/mobile/scripts/bundle-rvr1960.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const OUTPUT_PATH = path.resolve(__dirname, '../assets/bibles/RVR1960.json');
const SOURCE_URL = 'https://bolls.life/static/translations/RV1960.json';

const BOOK_CODES_BY_ORDER = [
  null,
  'GEN', 'EXO', 'LEV', 'NUM', 'DEU', 'JOS', 'JDG', 'RUT', '1SA', '2SA',
  '1KI', '2KI', '1CH', '2CH', 'EZR', 'NEH', 'EST', 'JOB', 'PSA', 'PRO',
  'ECC', 'SNG', 'ISA', 'JER', 'LAM', 'EZK', 'DAN', 'HOS', 'JOL', 'AMO',
  'OBA', 'JON', 'MIC', 'NAM', 'HAB', 'ZEP', 'HAG', 'ZEC', 'MAL', 'MAT',
  'MRK', 'LUK', 'JHN', 'ACT', 'ROM', '1CO', '2CO', 'GAL', 'EPH', 'PHP',
  'COL', '1TH', '2TH', '1TI', '2TI', 'TIT', 'PHM', 'HEB', 'JAS', '1PE',
  '2PE', '1JN', '2JN', '3JN', 'JUD', 'REV',
];

const HTML_ENTITIES = {
  nbsp: ' ',
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  laquo: '«',
  raquo: '»',
  mdash: '—',
  ndash: '–',
  hellip: '…',
  iquest: '¿',
  iexcl: '¡',
  aacute: 'á',
  eacute: 'é',
  iacute: 'í',
  oacute: 'ó',
  uacute: 'ú',
  uuml: 'ü',
  ntilde: 'ñ',
  Aacute: 'Á',
  Eacute: 'É',
  Iacute: 'Í',
  Oacute: 'Ó',
  Uacute: 'Ú',
  Uuml: 'Ü',
  Ntilde: 'Ñ',
};

function decodeHtmlEntities(input) {
  return input.replace(/&(?:#x([0-9a-fA-F]+)|#(\d+)|([a-zA-Z]+));/g, (full, hex, dec, name) => {
    if (hex) {
      const cp = Number.parseInt(hex, 16);
      return Number.isInteger(cp) && cp >= 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : '';
    }
    if (dec) {
      const cp = Number.parseInt(dec, 10);
      return Number.isInteger(cp) && cp >= 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : '';
    }
    if (name) {
      return HTML_ENTITIES[name] ?? HTML_ENTITIES[name.toLowerCase()] ?? full;
    }
    return full;
  });
}

function sanitizeBollsVerseHtml(rawHtml) {
  let working = String(rawHtml ?? '').trim();
  if (working.startsWith("'") && working.includes('<p')) {
    working = working.slice(1).trim();
  }

  let heading = null;
  const headingMatch = working.match(/^<p[^>]*align=['"]?center['"]?[^>]*>([\s\S]*?)<\/p>/i);
  if (headingMatch) {
    const rawHeading = decodeHtmlEntities(headingMatch[1].replace(/<[^>]+>/g, ' '))
      .replace(/\s+/g, ' ')
      .trim();
    if (rawHeading) heading = rawHeading;
    working = working.slice(headingMatch[0].length).trim();
  }

  working = working
    .replace(/<S>[\s\S]*?<\/S>/gi, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>\s*<p[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, '');

  working = decodeHtmlEntities(working)
    .replace(/\s*•\s*/g, ' ')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n[ \t]+/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();

  return { text: working, heading };
}

async function main() {
  console.log(`Descargando ${SOURCE_URL}...`);
  const res = await fetch(SOURCE_URL, { headers: { Accept: 'application/json' } });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} al descargar RVR1960`);
  }

  const rows = await res.json();
  if (!Array.isArray(rows) || rows.length === 0) {
    throw new Error('La respuesta de RVR1960 está vacía.');
  }

  const books = {};
  let verseCount = 0;

  for (const row of rows) {
    const bookCode = BOOK_CODES_BY_ORDER[row.book];
    if (!bookCode || !Number.isInteger(row.chapter) || !Number.isInteger(row.verse)) continue;
    const cleaned = sanitizeBollsVerseHtml(row.text);
    if (!cleaned.text) continue;

    if (!books[bookCode]) books[bookCode] = {};
    const chKey = String(row.chapter);
    if (!books[bookCode][chKey]) books[bookCode][chKey] = [];
    books[bookCode][chKey].push(
      cleaned.heading ? [row.verse, cleaned.text, cleaned.heading] : [row.verse, cleaned.text]
    );
    verseCount += 1;
  }

  let chapterCount = 0;
  for (const chMap of Object.values(books)) {
    for (const verses of Object.values(chMap)) {
      verses.sort((a, b) => a[0] - b[0]);
      chapterCount += 1;
    }
  }

  const pack = {
    version: 1,
    code: 'RVR1960',
    books,
  };

  fs.mkdirSync(path.dirname(OUTPUT_PATH), { recursive: true });
  const serialized = JSON.stringify(pack);
  fs.writeFileSync(OUTPUT_PATH, serialized, 'utf8');

  const sizeMb = (Buffer.byteLength(serialized, 'utf8') / (1024 * 1024)).toFixed(2);
  console.log(
    `OK: ${Object.keys(books).length} libros, ${chapterCount} capítulos, ${verseCount} versículos (${sizeMb} MB) -> ${OUTPUT_PATH}`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
