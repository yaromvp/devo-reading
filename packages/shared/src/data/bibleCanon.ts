import type { BibleSection } from '../types/views';

export interface BibleBook {
  order: number;
  code: string;
  name: string;
  shortName: string;
  testament: 'AT' | 'NT';
  section: BibleSection;
  chapters: number;
}

/**
 * Canon bíblico completo: 66 libros, 1,189 capítulos (929 AT + 260 NT).
 */
export const BIBLE_BOOKS: readonly BibleBook[] = [
  // Pentateuco
  { order: 1, code: 'GEN', name: 'Génesis', shortName: 'Gén', testament: 'AT', section: 'Pentateuco', chapters: 50 },
  { order: 2, code: 'EXO', name: 'Éxodo', shortName: 'Éxo', testament: 'AT', section: 'Pentateuco', chapters: 40 },
  { order: 3, code: 'LEV', name: 'Levítico', shortName: 'Lev', testament: 'AT', section: 'Pentateuco', chapters: 27 },
  { order: 4, code: 'NUM', name: 'Números', shortName: 'Núm', testament: 'AT', section: 'Pentateuco', chapters: 36 },
  { order: 5, code: 'DEU', name: 'Deuteronomio', shortName: 'Deut', testament: 'AT', section: 'Pentateuco', chapters: 34 },

  // Históricos
  { order: 6, code: 'JOS', name: 'Josué', shortName: 'Jos', testament: 'AT', section: 'Históricos', chapters: 24 },
  { order: 7, code: 'JDG', name: 'Jueces', shortName: 'Jue', testament: 'AT', section: 'Históricos', chapters: 21 },
  { order: 8, code: 'RUT', name: 'Rut', shortName: 'Rut', testament: 'AT', section: 'Históricos', chapters: 4 },
  { order: 9, code: '1SA', name: '1 Samuel', shortName: '1 Sam', testament: 'AT', section: 'Históricos', chapters: 31 },
  { order: 10, code: '2SA', name: '2 Samuel', shortName: '2 Sam', testament: 'AT', section: 'Históricos', chapters: 24 },
  { order: 11, code: '1KI', name: '1 Reyes', shortName: '1 Rey', testament: 'AT', section: 'Históricos', chapters: 22 },
  { order: 12, code: '2KI', name: '2 Reyes', shortName: '2 Rey', testament: 'AT', section: 'Históricos', chapters: 25 },
  { order: 13, code: '1CH', name: '1 Crónicas', shortName: '1 Cró', testament: 'AT', section: 'Históricos', chapters: 29 },
  { order: 14, code: '2CH', name: '2 Crónicas', shortName: '2 Cró', testament: 'AT', section: 'Históricos', chapters: 36 },
  { order: 15, code: 'EZR', name: 'Esdras', shortName: 'Esd', testament: 'AT', section: 'Históricos', chapters: 10 },
  { order: 16, code: 'NEH', name: 'Nehemías', shortName: 'Neh', testament: 'AT', section: 'Históricos', chapters: 13 },
  { order: 17, code: 'EST', name: 'Ester', shortName: 'Est', testament: 'AT', section: 'Históricos', chapters: 10 },

  // Poéticos y Sapienciales
  { order: 18, code: 'JOB', name: 'Job', shortName: 'Job', testament: 'AT', section: 'Poéticos', chapters: 42 },
  { order: 19, code: 'PSA', name: 'Salmos', shortName: 'Sal', testament: 'AT', section: 'Poéticos', chapters: 150 },
  { order: 20, code: 'PRO', name: 'Proverbios', shortName: 'Prov', testament: 'AT', section: 'Poéticos', chapters: 31 },
  { order: 21, code: 'ECC', name: 'Eclesiastés', shortName: 'Ecl', testament: 'AT', section: 'Poéticos', chapters: 12 },
  { order: 22, code: 'SNG', name: 'Cantares', shortName: 'Cnt', testament: 'AT', section: 'Poéticos', chapters: 8 },

  // Profetas Mayores
  { order: 23, code: 'ISA', name: 'Isaías', shortName: 'Isa', testament: 'AT', section: 'Profetas Mayores', chapters: 66 },
  { order: 24, code: 'JER', name: 'Jeremías', shortName: 'Jer', testament: 'AT', section: 'Profetas Mayores', chapters: 52 },
  { order: 25, code: 'LAM', name: 'Lamentaciones', shortName: 'Lam', testament: 'AT', section: 'Profetas Mayores', chapters: 5 },
  { order: 26, code: 'EZK', name: 'Ezequiel', shortName: 'Eze', testament: 'AT', section: 'Profetas Mayores', chapters: 48 },
  { order: 27, code: 'DAN', name: 'Daniel', shortName: 'Dan', testament: 'AT', section: 'Profetas Mayores', chapters: 12 },

  // Profetas Menores
  { order: 28, code: 'HOS', name: 'Oseas', shortName: 'Ose', testament: 'AT', section: 'Profetas Menores', chapters: 14 },
  { order: 29, code: 'JOL', name: 'Joel', shortName: 'Joe', testament: 'AT', section: 'Profetas Menores', chapters: 3 },
  { order: 30, code: 'AMO', name: 'Amós', shortName: 'Amó', testament: 'AT', section: 'Profetas Menores', chapters: 9 },
  { order: 31, code: 'OBA', name: 'Abdías', shortName: 'Abd', testament: 'AT', section: 'Profetas Menores', chapters: 1 },
  { order: 32, code: 'JON', name: 'Jonás', shortName: 'Jon', testament: 'AT', section: 'Profetas Menores', chapters: 4 },
  { order: 33, code: 'MIC', name: 'Miqueas', shortName: 'Miq', testament: 'AT', section: 'Profetas Menores', chapters: 7 },
  { order: 34, code: 'NAM', name: 'Nahúm', shortName: 'Nah', testament: 'AT', section: 'Profetas Menores', chapters: 3 },
  { order: 35, code: 'HAB', name: 'Habacuc', shortName: 'Hab', testament: 'AT', section: 'Profetas Menores', chapters: 3 },
  { order: 36, code: 'ZEP', name: 'Sofonías', shortName: 'Sof', testament: 'AT', section: 'Profetas Menores', chapters: 3 },
  { order: 37, code: 'HAG', name: 'Hageo', shortName: 'Hag', testament: 'AT', section: 'Profetas Menores', chapters: 2 },
  { order: 38, code: 'ZEC', name: 'Zacarías', shortName: 'Zac', testament: 'AT', section: 'Profetas Menores', chapters: 14 },
  { order: 39, code: 'MAL', name: 'Malaquías', shortName: 'Mal', testament: 'AT', section: 'Profetas Menores', chapters: 4 },

  // Evangelios
  { order: 40, code: 'MAT', name: 'Mateo', shortName: 'Mat', testament: 'NT', section: 'Evangelios', chapters: 28 },
  { order: 41, code: 'MRK', name: 'Marcos', shortName: 'Mar', testament: 'NT', section: 'Evangelios', chapters: 16 },
  { order: 42, code: 'LUK', name: 'Lucas', shortName: 'Luc', testament: 'NT', section: 'Evangelios', chapters: 24 },
  { order: 43, code: 'JHN', name: 'Juan', shortName: 'Jua', testament: 'NT', section: 'Evangelios', chapters: 21 },

  // Historia NT
  { order: 44, code: 'ACT', name: 'Hechos', shortName: 'Hch', testament: 'NT', section: 'Historia NT', chapters: 28 },

  // Epístolas Paulinas
  { order: 45, code: 'ROM', name: 'Romanos', shortName: 'Rom', testament: 'NT', section: 'Epístolas Paulinas', chapters: 16 },
  { order: 46, code: '1CO', name: '1 Corintios', shortName: '1 Cor', testament: 'NT', section: 'Epístolas Paulinas', chapters: 16 },
  { order: 47, code: '2CO', name: '2 Corintios', shortName: '2 Cor', testament: 'NT', section: 'Epístolas Paulinas', chapters: 13 },
  { order: 48, code: 'GAL', name: 'Gálatas', shortName: 'Gál', testament: 'NT', section: 'Epístolas Paulinas', chapters: 6 },
  { order: 49, code: 'EPH', name: 'Efesios', shortName: 'Efe', testament: 'NT', section: 'Epístolas Paulinas', chapters: 6 },
  { order: 50, code: 'PHP', name: 'Filipenses', shortName: 'Fil', testament: 'NT', section: 'Epístolas Paulinas', chapters: 4 },
  { order: 51, code: 'COL', name: 'Colosenses', shortName: 'Col', testament: 'NT', section: 'Epístolas Paulinas', chapters: 4 },
  { order: 52, code: '1TH', name: '1 Tesalonicenses', shortName: '1 Tes', testament: 'NT', section: 'Epístolas Paulinas', chapters: 5 },
  { order: 53, code: '2TH', name: '2 Tesalonicenses', shortName: '2 Tes', testament: 'NT', section: 'Epístolas Paulinas', chapters: 3 },
  { order: 54, code: '1TI', name: '1 Timoteo', shortName: '1 Tim', testament: 'NT', section: 'Epístolas Paulinas', chapters: 6 },
  { order: 55, code: '2TI', name: '2 Timoteo', shortName: '2 Tim', testament: 'NT', section: 'Epístolas Paulinas', chapters: 4 },
  { order: 56, code: 'TIT', name: 'Tito', shortName: 'Tit', testament: 'NT', section: 'Epístolas Paulinas', chapters: 3 },
  { order: 57, code: 'PHM', name: 'Filemón', shortName: 'Flm', testament: 'NT', section: 'Epístolas Paulinas', chapters: 1 },

  // Epístolas Generales
  { order: 58, code: 'HEB', name: 'Hebreos', shortName: 'Heb', testament: 'NT', section: 'Epístolas Generales', chapters: 13 },
  { order: 59, code: 'JAS', name: 'Santiago', shortName: 'Stg', testament: 'NT', section: 'Epístolas Generales', chapters: 5 },
  { order: 60, code: '1PE', name: '1 Pedro', shortName: '1 Ped', testament: 'NT', section: 'Epístolas Generales', chapters: 5 },
  { order: 61, code: '2PE', name: '2 Pedro', shortName: '2 Ped', testament: 'NT', section: 'Epístolas Generales', chapters: 3 },
  { order: 62, code: '1JN', name: '1 Juan', shortName: '1 Jua', testament: 'NT', section: 'Epístolas Generales', chapters: 5 },
  { order: 63, code: '2JN', name: '2 Juan', shortName: '2 Jua', testament: 'NT', section: 'Epístolas Generales', chapters: 1 },
  { order: 64, code: '3JN', name: '3 Juan', shortName: '3 Jua', testament: 'NT', section: 'Epístolas Generales', chapters: 1 },
  { order: 65, code: 'JUD', name: 'Judas', shortName: 'Jud', testament: 'NT', section: 'Epístolas Generales', chapters: 1 },

  // Profecía NT
  { order: 66, code: 'REV', name: 'Apocalipsis', shortName: 'Apo', testament: 'NT', section: 'Profecía NT', chapters: 22 },
] as const;

export const TOTAL_BIBLE_CHAPTERS = BIBLE_BOOKS.reduce((acc, b) => acc + b.chapters, 0); // 1189

export const BIBLE_BOOK_MAP = new Map<string, BibleBook>(
  BIBLE_BOOKS.map((book) => [book.code, book])
);
