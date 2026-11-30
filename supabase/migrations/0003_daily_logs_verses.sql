-- ============================================================================
-- Reading Devo — 0003: Soporte de Versículos en Registro Diario (daily_logs)
-- ============================================================================
-- Permite registrar lecturas libres por versículo único (start_verse) o rango
-- de versículos (start_verse..end_verse). Cuando ambos son NULL, representa
-- la lectura del capítulo completo (100% compatible con registros existentes).

alter table public.daily_logs
  add column if not exists start_verse integer check (start_verse is null or start_verse > 0),
  add column if not exists end_verse integer check (end_verse is null or end_verse > 0);

do $$ begin
  alter table public.daily_logs
    add constraint daily_logs_verse_range_check
    check (
      end_verse is null
      or (start_verse is not null and end_verse >= start_verse)
    );
exception when duplicate_object then null; end $$;
