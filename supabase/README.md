# Supabase Backend — Reading Devo

Ejecuta los archivos SQL en el **SQL Editor** de tu proyecto de Supabase en este orden exacto:

1. `migrations/0001_initial_schema.sql` — Tablas, índices, triggers y función pastoral.
2. `migrations/0002_rls_policies.sql` — Seguridad a nivel de fila (RLS) con privacidad estricta de devocionales.
3. `migrations/0003_daily_logs_verses.sql` — Soporte de versículos y rangos parciales en lectura libre (`daily_logs`).
4. `migrations/0004_pastoral_groups_rls_and_rpcs.sql` — Políticas RLS sin recursión para grupos y RPCs pastorales (`get_my_groups`, `get_group_pastoral_summary`, `regenerate_group_invite_code`).
5. `migrations/0005_prayer_requests_index.sql` — Índice de rendimiento para consultas privadas del Cuaderno de Oración (`prayer_requests`).
6. `migrations/0006_security_indexes_and_rpcs.sql` — Bloqueo de escalación de privilegios en `profiles`, triggers `updated_at`, revocación de `PUBLIC`/`anon`, índices FK, restricciones `CHECK`, RPC batch `get_groups_pastoral_summary` y RPC transaccional `save_plan_with_schedule`.
7. `seed/0001_sample_plans.sql` — Catálogo inicial idempotente de planes (*Proverbios en 31 Días* y *Conociendo a Jesús: Evangelio de Juan en 21 Días*).
8. `seed/0002_demo_grupo_tingo.sql` — *(Opcional, solo desarrollo)* Datos de demostración de grupo pastoral.
