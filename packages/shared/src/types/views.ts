export type DayCompletionStatus = 'completed' | 'partial' | 'free_only' | 'missed' | 'upcoming';

export interface CalendarDaySummary {
  date: string; // YYYY-MM-DD
  chaptersRead: number;
  planChaptersRead: number;
  freeChaptersRead: number;
  hasDevotionalNote: boolean;
  status: DayCompletionStatus;
}

export interface BookProgress {
  code: string;
  name: string;
  testament: 'AT' | 'NT';
  section: BibleSection;
  totalChapters: number;
  completedChapters: number;
  percentage: number;
}

export type BibleSection =
  | 'Pentateuco'
  | 'Históricos'
  | 'Poéticos'
  | 'Profetas Mayores'
  | 'Profetas Menores'
  | 'Evangelios'
  | 'Historia NT'
  | 'Epístolas Paulinas'
  | 'Epístolas Generales'
  | 'Profecía NT';

export interface MemberPastoralSummary {
  userId: string;
  fullName: string;
  chaptersLast7Days: number;
  chaptersLast30Days: number;
  activeDaysLast7Days: number;
  lastReadingDate: string | null;
  daysSinceLastReading: number | null;
  activePlanTitle: string | null;
  usesFreeReading: boolean;
  needsFollowUp: boolean;
}
