export type UserRole = 'user' | 'leader' | 'admin';

export type PlanCategory =
  | 'yearly'
  | 'chronological'
  | 'thematic'
  | 'book_study'
  | 'seasonal'
  | 'church';

export interface UserProfile {
  id: string;
  email: string;
  full_name: string;
  avatar_url?: string | null;
  role: UserRole;
  preferred_translation: string;
  daily_reminder_time?: string | null; // "07:00"
  created_at: string;
  updated_at?: string;
}

export interface Group {
  id: string;
  name: string;
  description?: string | null;
  leader_id: string;
  invite_code: string;
  active_plan_id?: string | null;
  created_at: string;
}

export interface GroupMember {
  id: string;
  group_id: string;
  user_id: string;
  joined_at: string;
}

export interface ReadingPlan {
  id: string;
  title: string;
  description: string;
  category: PlanCategory;
  total_days: number;
  cover_image_url?: string | null;
  is_published: boolean;
  is_official: boolean;
  author_id?: string | null;
  created_at: string;
  updated_at?: string;
}

export interface PlanDay {
  id: string;
  plan_id: string;
  day_number: number;
  devotional_title?: string | null;
  devotional_text?: string | null;
  memory_verse?: string | null;
}

export interface PlanPortion {
  id: string;
  plan_day_id: string;
  book_code: string;
  start_chapter: number;
  end_chapter: number;
  start_verse?: number | null;
  end_verse?: number | null;
}

export interface UserReadingPlan {
  id: string;
  user_id: string;
  plan_id: string;
  started_at: string;
  current_day: number;
  is_active: boolean;
  completed_at?: string | null;
}

/**
 * Registro unificado de avance: soporta tanto lecturas de planes como lectura libre (sin plan).
 */
export interface DailyLog {
  id: string;
  user_id: string;
  plan_id?: string | null;
  plan_portion_id?: string | null;
  book_code: string;
  chapter: number;
  start_verse?: number | null;
  end_verse?: number | null;
  log_date: string; // YYYY-MM-DD
  is_free_reading: boolean;
  created_at: string;
}

/**
 * Nota devocional privada (método SOAP).
 * Protegida por RLS: nunca visible para líderes ni administradores.
 */
export interface DevotionalNote {
  id: string;
  user_id: string;
  note_date: string; // YYYY-MM-DD
  book_code?: string | null;
  chapter?: number | null;
  scripture?: string | null;
  observation?: string | null;
  application?: string | null;
  prayer?: string | null;
  tags: string[];
  is_favorite: boolean;
  created_at: string;
  updated_at: string;
}

export interface PrayerRequest {
  id: string;
  user_id: string;
  title: string;
  details?: string | null;
  linked_passage?: string | null;
  is_answered: boolean;
  answered_at?: string | null;
  testimony?: string | null;
  created_at: string;
}

export type LeaderRequestStatus = 'pending' | 'approved' | 'rejected' | 'cancelled';

export interface LeaderRequest {
  id: string;
  user_id: string;
  status: LeaderRequestStatus;
  reason?: string | null;
  review_note?: string | null;
  reviewed_by?: string | null;
  reviewed_at?: string | null;
  created_at: string;
  updated_at: string;
}
