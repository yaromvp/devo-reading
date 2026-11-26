# Supabase Backend — Reading Devo

Ejecuta los archivos SQL en el **SQL Editor** de tu proyecto de Supabase en este orden exacto:

1. `migrations/0001_initial_schema.sql` — Tablas, índices, triggers y función pastoral.
2. `migrations/0002_rls_policies.sql` — Seguridad a nivel de fila (RLS) con privacidad estricta de devocionales.
3. `seed/0001_sample_plans.sql` — Catálogo inicial de planes (*Proverbios en 31 Días* y *Los Evangelios en 30 Días*).
