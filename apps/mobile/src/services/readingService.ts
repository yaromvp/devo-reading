import type { DailyLog, DevotionalNote } from '@reading-devo/shared';
import { supabase } from '../lib/supabase';

export async function logFreeReading(params: {
  userId: string;
  bookCode: string;
  chapter: number;
  logDate?: string;
}) {
  const logDate = params.logDate ?? new Date().toISOString().slice(0, 10);

  return supabase
    .from('daily_logs')
    .insert({
      user_id: params.userId,
      book_code: params.bookCode,
      chapter: params.chapter,
      log_date: logDate,
      is_free_reading: true,
      plan_id: null,
      plan_portion_id: null,
    })
    .select()
    .single<DailyLog>();
}

export async function logPlanReading(params: {
  userId: string;
  planId: string;
  planPortionId: string;
  bookCode: string;
  chapter: number;
  logDate?: string;
}) {
  const logDate = params.logDate ?? new Date().toISOString().slice(0, 10);

  return supabase
    .from('daily_logs')
    .insert({
      user_id: params.userId,
      plan_id: params.planId,
      plan_portion_id: params.planPortionId,
      book_code: params.bookCode,
      chapter: params.chapter,
      log_date: logDate,
      is_free_reading: false,
    })
    .select()
    .single<DailyLog>();
}

export async function fetchUserReadingLogs(userId: string) {
  return supabase
    .from('daily_logs')
    .select('*')
    .eq('user_id', userId)
    .order('log_date', { ascending: false })
    .returns<DailyLog[]>();
}

export async function saveDevotionalNote(
  note: Omit<DevotionalNote, 'id' | 'created_at' | 'updated_at'>
) {
  return supabase.from('devotional_notes').insert(note).select().single<DevotionalNote>();
}
