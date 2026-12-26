import type {
  DailyLog,
  LeaderRequestStatus,
  PlanCategory,
  PlanDay,
  PlanPortion,
  ReadingPlan,
  UserReadingPlan,
  UserRole,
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

export type PastoralMemberStatus = 'active' | 'moderate' | 'inactive' | 'new_member';

export interface MemberPastoralSummary {
  userId: string;
  fullName: string;
  email?: string | null;
  avatarUrl?: string | null;
  joinedAt?: string | null;
  chaptersLast7Days: number;
  chaptersLast30Days: number;
  activeDaysLast7Days: number;
  lastReadingDate: string | null;
  daysSinceLastReading: number | null;
  activePlanTitle: string | null;
  usesFreeReading: boolean;
  needsFollowUp: boolean;
  status: PastoralMemberStatus;
  currentStreak: number;
  hasReadToday: boolean;
}

export interface GroupFriendActivity {
  userId: string;
  fullName: string;
  avatarUrl?: string | null;
  isLeader: boolean;
  isMe: boolean;
  hasReadToday: boolean;
  currentStreak: number;
  encouragedByMeToday: boolean;
}

export interface GroupEncouragementItem {
  id: string;
  groupId: string;
  groupName: string;
  senderId: string;
  senderName: string;
  message: string;
  sentDate: string;
  createdAt: string;
}

export interface GroupWithMeta {
  id: string;
  name: string;
  description: string | null;
  leaderId: string;
  leaderName: string;
  inviteCode: string;
  activePlanId: string | null;
  activePlanTitle: string | null;
  memberCount: number;
  isLeader: boolean;
  joinedAt: string | null;
  createdAt: string;
}

export interface PastoralGroupMetrics {
  groupId: string;
  groupName: string;
  inviteCode: string;
  leaderName: string;
  activePlanTitle: string | null;
  totalMembers: number;
  activeMembersLast7Days: number;
  inactiveMembersCount: number;
  totalChaptersLast7Days: number;
  totalChaptersLast30Days: number;
  averageActiveDaysLast7Days: number;
  members: MemberPastoralSummary[];
}

export interface PastoralFollowUpAlert {
  groupId: string;
  groupName: string;
  member: MemberPastoralSummary;
}

export interface PastoralDashboardOverview {
  totalGroups: number;
  totalUniqueMembers: number;
  activeMembersLast7Days: number;
  totalChaptersLast7Days: number;
  totalChaptersLast30Days: number;
  membersNeedingFollowUpCount: number;
  statusCounts: Record<PastoralMemberStatus, number>;
  followUpAlerts: PastoralFollowUpAlert[];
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

export interface PlanPortionDraft {
  id?: string;
  tempId: string;
  book_code: string;
  start_chapter: number;
  end_chapter: number;
  start_verse: number | null;
  end_verse: number | null;
}

export interface PlanDayDraft {
  id?: string;
  tempId: string;
  day_number: number;
  devotional_title: string;
  devotional_text: string;
  memory_verse: string;
  portions: PlanPortionDraft[];
}

export interface PlanMetadataDraft {
  title: string;
  description: string;
  category: PlanCategory;
  cover_image_url: string;
  is_published: boolean;
  is_official: boolean;
}

export interface PlanCmsSummary extends ReadingPlan {
  configured_days_count: number;
  enrolled_users_count: number;
  author_name: string | null;
}

export interface PlanValidationIssue {
  level: 'error' | 'warning';
  dayNumber?: number;
  message: string;
}

export type PlanGeneratorPresetId =
  | 'whole_bible'
  | 'old_testament'
  | 'new_testament'
  | 'gospels'
  | 'psalms'
  | 'proverbs'
  | 'pauline_epistles';

export type PlanGeneratorScope =
  | { kind: 'preset'; presetId: PlanGeneratorPresetId }
  | { kind: 'single_book'; bookCode: string; startChapter: number; endChapter: number }
  | { kind: 'book_range'; startBookCode: string; endBookCode: string };

export type PlanGeneratorDistributionMode = 'by_days' | 'by_chapters_per_day';

export type PlanGeneratorApplyMode = 'replace' | 'append' | 'combine_parallel';

export interface PlanImportMeta {
  title?: string;
  description?: string;
  category?: PlanCategory;
  cover_image_url?: string;
  is_official?: boolean;
}

export interface PlanImportParseResult {
  days: PlanDayDraft[];
  planMeta?: PlanImportMeta;
  errors: string[];
  warnings: string[];
  stats: {
    totalDays: number;
    totalPortions: number;
    totalChapters: number;
  };
}

export interface PlanDraftStats {
  totalDays: number;
  totalPortions: number;
  totalChapters: number;
  uniqueBooksCount: number;
  averageChaptersPerDay: number;
  daysWithoutPortions: number;
}

export type ThemePreference = 'system' | 'light' | 'dark';

export interface MemberBookReadingBreakdown {
  bookCode: string;
  bookName: string;
  chaptersSummary: string;
  uniqueChaptersCount: number;
  partialChaptersCount: number;
  planLogsCount: number;
  freeLogsCount: number;
}

export interface AdminLeaderRequestItem {
  id: string;
  userId: string;
  fullName: string;
  email: string;
  avatarUrl?: string | null;
  currentRole: UserRole;
  status: LeaderRequestStatus;
  reason: string | null;
  reviewNote: string | null;
  reviewedBy: string | null;
  reviewedByName: string | null;
  reviewedAt: string | null;
  createdAt: string;
}

export interface AdminManageableUser {
  userId: string;
  fullName: string;
  email: string;
  avatarUrl?: string | null;
  role: 'user' | 'leader';
  groupsLedCount: number;
  hasPendingRequest: boolean;
  createdAt: string;
}
