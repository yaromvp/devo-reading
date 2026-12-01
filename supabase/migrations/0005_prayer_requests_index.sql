-- ============================================================================
-- Reading Devo — 0005: Índice de rendimiento para Cuaderno de Oración
-- ============================================================================
-- Migración opcional y no bloqueante: la tabla `public.prayer_requests` y su
-- política RLS estrictamente privada (`user_id = auth.uid()`) ya existen desde
-- las migraciones 0001 y 0002.

create index if not exists idx_prayer_requests_user_status_created
  on public.prayer_requests (user_id, is_answered, created_at desc);
