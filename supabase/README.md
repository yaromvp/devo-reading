# Supabase Backend — Reading Devo

Ejecuta los archivos SQL en el **SQL Editor** de tu proyecto de Supabase en este orden exacto:

1. `migrations/0001_initial_schema.sql` — Tablas, índices, triggers y función pastoral.
2. `migrations/0002_rls_policies.sql` — Seguridad a nivel de fila (RLS) con privacidad estricta de devocionales.
3. `migrations/0003_daily_logs_verses.sql` — Soporte de versículos y rangos parciales en lectura libre (`daily_logs`).
4. `migrations/0004_pastoral_groups_rls_and_rpcs.sql` — Políticas RLS sin recursión para grupos y RPCs pastorales (`get_my_groups`, `get_group_pastoral_summary`, `regenerate_group_invite_code`).
5. `migrations/0005_prayer_requests_index.sql` — *(Opcional)* Índice de rendimiento para consultas privadas del Cuaderno de Oración (`prayer_requests`).
6. `seed/0001_sample_plans.sql` — Catálogo inicial de planes (*Proverbios en 31 Días* y *Los Evangelios en 30 Días*).
