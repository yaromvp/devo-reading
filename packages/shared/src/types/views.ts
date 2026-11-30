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
