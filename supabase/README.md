# Supabase Backend — Reading Devo

Ejecuta los archivos SQL en el **SQL Editor** de tu proyecto de Supabase en este orden exacto:

1. `migrations/0001_initial_schema.sql` — Tablas, índices, triggers y función pastoral.
2. `migrations/0002_rls_policies.sql` — Seguridad a nivel de fila (RLS) con privacidad estricta de devocionales.
3. `migrations/0003_daily_logs_verses.sql` — Soporte de versículos y rangos parciales en lectura libre (`daily_logs`).
4. `migrations/0004_pastoral_groups_rls_and_rpcs.sql` — Políticas RLS sin recursión para grupos y RPCs pastorales (`get_my_groups`, `get_group_pastoral_summary`, `regenerate_group_invite_code`).
5. `migrations/0005_prayer_requests_index.sql` — Índice de rendimiento para consultas privadas del Cuaderno de Oración (`prayer_requests`).
6. `migrations/0006_security_indexes_and_rpcs.sql` — Bloqueo de escalación de privilegios en `profiles`, triggers `updated_at`, revocación de `PUBLIC`/`anon`, índices FK, restricciones `CHECK`, RPC batch `get_groups_pastoral_summary` y RPC transaccional `save_plan_with_schedule`.
7. `migrations/0007_ponytail_hardening_and_scale.sql` — Endurecimiento de RLS para ex-líderes, RPC `save_plan_with_schedule` basada en conjuntos y mejoras de escala pastoral.
8. `migrations/0008_leader_requests_and_role_management.sql` — Solicitudes de rol de líder (`leader_requests`) y RPCs seguras de gestión de roles para administradores.
9. `migrations/0009_group_friends_streaks_and_encouragements.sql` — Actividad de amigos de grupo, rachas activas y sistema anti-spam de ánimos in-app (`group_encouragements`).
10. `migrations/0010_profile_avatars_storage.sql` — Bucket público `avatars` y columna `avatar_url` en `get_group_friends_activity` / `get_group_pastoral_summary`.
11. `migrations/0011_security_and_scale_hardening.sql` — Restauración de privilegios `REVOKE PUBLIC/anon`, cierre de enumeración en `storage.objects`, `avatar_url` en `get_groups_pastoral_summary` y RPCs admin, acotamiento de `p_reference_date` y `current_day`, y cálculo de rachas optimizado (`LATERAL`).
12. `seed/0001_sample_plans.sql` — Catálogo inicial idempotente de planes (*Proverbios en 31 Días* y *Conociendo a Jesús: Evangelio de Juan en 21 Días*).
13. `seed/0002_demo_grupo_tingo.sql` — *(Opcional, solo desarrollo)* Datos de demostración de grupo pastoral.
