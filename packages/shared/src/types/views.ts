import type {
  DailyLog,
  PlanDay,
  PlanPortion,
  ReadingPlan,
  UserReadingPlan,
} from './database';

export type DayCompletionStatus =
  | 'completed'
  | 'grace_catchup'
  | 'partial'
  | 'free_only'
  | 'missed'
  | 'upcoming';

export interface CalendarDaySummary {
  date: string; // YYYY-MM-DD
  chaptersRead: number;
  planChaptersRead: number;
  freeChaptersRead: number;
  graceCatchUpChaptersRead: number;
  hasDevotionalNote: boolean;
  notesCount: number;
  status: DayCompletionStatus;
}

export interface CalendarMonthCell {
  date: string; // YYYY-MM-DD
  dayNumber: number;
  inCurrentMonth: boolean;
}

export interface MonthlyCalendarSummary {
  year: number;
  monthIndex: number; // 0-11
  elapsedDays: number;
  totalDaysInMonth: number;
  activeDays: number;
  completedDays: number;
  graceCatchUpDays: number;
  partialDays: number;
  freeOnlyDays: number;
  consistencyPercentage: number;
  totalChapters: number;
  planChapters: number;
  freeChapters: number;
  notesCount: number;
}

export interface ActiveStreakStatus {
  currentStreak: number;
  bestStreak: number;
  hasReadToday: boolean;
  lastReadingDate: string | null;
}

export interface PlanScheduleStatus {
  expectedDay: number;
  behindDays: number;
  isBehind: boolean;
  isAhead: boolean;
}

export interface GraceOverdueDay {
  dayData: PlanDayWithPortions;
  scheduledDate: string; // YYYY-MM-DD
  completedLogsByKey: Record<string, DailyLog>;
}

export interface GraceCatchUpPlanState {
  enrollment: UserReadingPlan;
  plan: ReadingPlan;
  schedule: PlanScheduleStatus;
  overdueDays: GraceOverdueDay[];
}

export interface BookProgress {
  code: string;
  name: string;
  shortName: string;
  testament: 'AT' | 'NT';
  section: BibleSection;
  totalChapters: number;
  completedChapters: number;
  percentage: number;
}

export type CanonScope = 'all' | 'current_year';

export type CanonBookFilterStatus = 'all' | 'in_progress' | 'completed' | 'not_started';

export type CanonChapterSource = 'none' | 'partial_verses' | 'free' | 'plan' | 'both';

export interface CanonTestamentSummary {
  testament: 'AT' | 'NT';
  totalBooks: number;
  completedBooks: number;
  inProgressBooks: number;
  totalChapters: number;
  completedChapters: number;
  percentage: number;
}

export interface CanonSectionProgress {
  key: string;
  testament: 'AT' | 'NT';
  section: BibleSection;
  books: BookProgress[];
  totalBooks: number;
  completedBooks: number;
  totalChapters: number;
  completedChapters: number;
  percentage: number;
}

export type CanonPaceStatus = 'completed' | 'active' | 'paused' | 'no_data';

export interface CanonPaceProjection {
  status: CanonPaceStatus;
  windowDays: number;
  chaptersInWindow: number;
  chaptersPerDay: number;
  chaptersPerWeek: number;
  remainingChapters: number;
  estimatedDaysRemaining: number | null;
  estimatedCompletionDate: string | null;
}

export interface CanonOverviewStats {
  books: BookProgress[];
  totalBooks: number;
  completedBooksCount: number;
  inProgressBooksCount: number;
  notStartedBooksCount: number;
  totalChapters: number;
  totalChaptersCompleted: number;
  remainingChapters: number;
  overallPercentage: number;
  uniquePlanChapters: number;
  uniqueFreeOnlyChapters: number;
  oldTestament: CanonTestamentSummary;
  newTestament: CanonTestamentSummary;
  sections: CanonSectionProgress[];
  projection: CanonPaceProjection;
}

export interface ChapterVerseCoverage {
  bookCode: string;
  chapter: number;
  totalVerses: number;
  coveredVersesCount: number;
  missingVersesCount: number;
  isComplete: boolean;
  completedViaFullLog: boolean;
  completedViaParts: boolean;
  coveredRangesSummary: string;
  missingRangesSummary: string;
}

export interface BookChapterStatus {
  chapter: number;
  isRead: boolean;
  isPartial: boolean;
  source: CanonChapterSource;
  logs: DailyLog[];
  partialVerseLogs: DailyLog[];
  verseCoverage: ChapterVerseCoverage | null;
  lastReadDate: string | null;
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

export interface PlanDayWithPortions extends PlanDay {
  plan_portions: PlanPortion[];
}

export interface ReadingPlanDetail extends ReadingPlan {
  plan_days: PlanDayWithPortions[];
}

export interface UserReadingPlanWithPlan extends UserReadingPlan {
  reading_plans: ReadingPlan;
}

export interface ActivePlanDailyState {
  enrollment: UserReadingPlan;
  plan: ReadingPlan;
  currentDayData: PlanDayWithPortions | null;
  completedLogsByKey: Record<string, DailyLog>;
}
