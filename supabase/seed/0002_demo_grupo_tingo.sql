-- ============================================================================
-- Reading Devo — Seed 0002: Grupo Tingo (8 usuarios de prueba hace 1 mes)
-- ============================================================================
-- Ejecutar en el SQL Editor de Supabase. Es idempotente (puedes re-ejecutarlo
-- para regenerar los datos alineados con la fecha de hoy).
--
-- Contraseña de todos los usuarios demo (por si deseas probarlos en móvil):
--   Tingo1234!
--
-- Distribución de los 8 miembros (ingresados hace 30 días):
--   1. Lucía Mendoza     — Al día (30/30 días), Lectura Libre (Salmos 1–30)
--   2. Mateo Paredes     — Al día (30/30 días), Plan Proverbios en 31 Días (Prov 1–30)
--   3. Andrea Quispe     — 24 días leídos / 6 faltantes, sin plan (Marcos 1–16, Lucas 1–8)
--   4. Diego Salazar     — 25 días leídos / últimos 5 días faltantes (Prov 1–25, alerta +5d)
--   5. Camila Rojas      — 10 días leídos, Lectura Libre (Juan 1–10)
--   6. Gabriel Torres    — 10 días leídos, Plan Proverbios 31 rezagado (Prov 1–10, alerta +9d)
--   7. Valeria Castro    — 0 días leídos, sin plan (alerta sin lecturas)
--   8. Sebastián Flores  — 0 días leídos, inscrito a Proverbios 31 sin iniciar (alerta sin lecturas)

do $$
declare
  v_leader_id uuid;
  v_proverbs_plan_id uuid;
  v_group_id uuid;
  v_start_date date := current_date - 29; -- Ventana de 30 días (hace 1 mes hasta hoy)
  v_joined_at timestamptz := now() - interval '30 days';
  v_password_hash text;

  -- IDs determinísticos para re-ejecución segura
  u_lucia     uuid := '11111111-1111-4111-8111-000000000001';
  u_mateo     uuid := '11111111-1111-4111-8111-000000000002';
  u_andrea    uuid := '11111111-1111-4111-8111-000000000003';
  u_diego     uuid := '11111111-1111-4111-8111-000000000004';
  u_camila    uuid := '11111111-1111-4111-8111-000000000005';
  u_gabriel   uuid := '11111111-1111-4111-8111-000000000006';
  u_valeria   uuid := '11111111-1111-4111-8111-000000000007';
  u_sebastian uuid := '11111111-1111-4111-8111-000000000008';

  v_demo_users uuid[] := array[
    '11111111-1111-4111-8111-000000000001'::uuid,
    '11111111-1111-4111-8111-000000000002'::uuid,
    '11111111-1111-4111-8111-000000000003'::uuid,
    '11111111-1111-4111-8111-000000000004'::uuid,
    '11111111-1111-4111-8111-000000000005'::uuid,
    '11111111-1111-4111-8111-000000000006'::uuid,
    '11111111-1111-4111-8111-000000000007'::uuid,
    '11111111-1111-4111-8111-000000000008'::uuid
  ];

  v_user_rec record;
  v_day_id uuid;
  v_portion_id uuid;
  v_log_date date;
  v_offset integer;
  v_chapter_counter integer;
  v_andrea_missing integer[] := array[4, 9, 14, 19, 23, 27]; -- 6 días faltantes -> 24 días leídos
  v_camila_offsets integer[] := array[0, 3, 6, 9, 12, 16, 19, 22, 25, 28]; -- 10 días leídos
  v_gabriel_offsets integer[] := array[0, 1, 3, 5, 7, 9, 11, 14, 17, 20]; -- 10 días leídos (último hace 9 días)
begin
  perform set_config('search_path', 'public, extensions, auth', true);

  -- 1. Obtener el líder/admin existente
  select id into v_leader_id
  from public.profiles
  where role in ('admin', 'leader')
  order by case when role = 'admin' then 0 else 1 end, created_at asc
  limit 1;

  if v_leader_id is null then
    raise exception 'No existe ningún usuario con rol admin o leader en public.profiles. Promueve primero tu cuenta.';
  end if;

  -- 2. Obtener (o crear si no existe) el plan "Proverbios en 31 Días"
  select id into v_proverbs_plan_id
  from public.reading_plans
  where lower(title) like '%proverbios%'
  order by is_published desc, created_at asc
  limit 1;

  if v_proverbs_plan_id is null then
    insert into public.reading_plans (title, description, category, total_days, is_published, is_official)
    values (
      'Proverbios en 31 Días',
      'Un capítulo de sabiduría práctica cada día del mes. Ideal para crear el hábito devocional diario.',
      'book_study',
      31,
      true,
      true
    )
    returning id into v_proverbs_plan_id;

    for v_offset in 1..31 loop
      insert into public.plan_days (plan_id, day_number, devotional_title)
      values (v_proverbs_plan_id, v_offset, 'Día ' || v_offset || ' — Sabiduría en Proverbios ' || v_offset)
      returning id into v_day_id;

      insert into public.plan_portions (plan_day_id, book_code, start_chapter, end_chapter)
      values (v_day_id, 'PRO', v_offset, v_offset);
    end loop;
  end if;

  -- 3. Crear o reutilizar "Grupo Tingo" creado hace 1 mes
  select id into v_group_id
  from public.groups
  where invite_code = 'TINGO1' or lower(name) = 'grupo tingo'
  limit 1;

  if v_group_id is null then
    insert into public.groups (name, description, leader_id, invite_code, active_plan_id, created_at)
    values (
      'Grupo Tingo',
      'Célula de discipulado Tingo — Cohorte de seguimiento mensual',
      v_leader_id,
      'TINGO1',
      v_proverbs_plan_id,
      now() - interval '31 days'
    )
    returning id into v_group_id;
  else
    update public.groups
    set leader_id = v_leader_id,
        active_plan_id = v_proverbs_plan_id
    where id = v_group_id;
  end if;

  -- 4. Crear los 8 usuarios demo en auth.users + auth.identities + public.profiles + group_members
  v_password_hash := crypt('Tingo1234!', gen_salt('bf'));

  for v_user_rec in
    select * from (
      values
        (u_lucia,     'lucia.tingo@demo.readingdevo.local',     'Lucía Mendoza'),
        (u_mateo,     'mateo.tingo@demo.readingdevo.local',     'Mateo Paredes'),
        (u_andrea,    'andrea.tingo@demo.readingdevo.local',    'Andrea Quispe'),
        (u_diego,     'diego.tingo@demo.readingdevo.local',     'Diego Salazar'),
        (u_camila,    'camila.tingo@demo.readingdevo.local',    'Camila Rojas'),
        (u_gabriel,   'gabriel.tingo@demo.readingdevo.local',   'Gabriel Torres'),
        (u_valeria,   'valeria.tingo@demo.readingdevo.local',   'Valeria Castro'),
        (u_sebastian, 'sebastian.tingo@demo.readingdevo.local', 'Sebastián Flores')
    ) as t(uid, email, full_name)
  loop
    insert into auth.users (
      instance_id,
      id,
      aud,
      role,
      email,
      encrypted_password,
      email_confirmed_at,
      confirmation_token,
      recovery_token,
      email_change_token_new,
      email_change,
      raw_app_meta_data,
      raw_user_meta_data,
      created_at,
      updated_at
    )
    values (
      '00000000-0000-0000-0000-000000000000',
      v_user_rec.uid,
      'authenticated',
      'authenticated',
      v_user_rec.email,
      v_password_hash,
      v_joined_at,
      '',
      '',
      '',
      '',
      '{"provider":"email","providers":["email"]}'::jsonb,
      jsonb_build_object('full_name', v_user_rec.full_name),
      v_joined_at,
      v_joined_at
    )
    on conflict (id) do nothing;

    insert into auth.identities (
      id,
      user_id,
      provider_id,
      identity_data,
      provider,
      last_sign_in_at,
      created_at,
      updated_at
    )
    values (
      v_user_rec.uid,
      v_user_rec.uid,
      v_user_rec.email,
      jsonb_build_object('sub', v_user_rec.uid::text, 'email', v_user_rec.email),
      'email',
      v_joined_at,
      v_joined_at,
      v_joined_at
    )
    on conflict do nothing;

    insert into public.profiles (id, email, full_name, role, preferred_translation, created_at, updated_at)
    values (
      v_user_rec.uid,
      v_user_rec.email,
      v_user_rec.full_name,
      'user',
      'RVR1960',
      v_joined_at,
      v_joined_at
    )
    on conflict (id) do update
      set full_name = excluded.full_name,
          email = excluded.email;

    insert into public.group_members (group_id, user_id, joined_at)
    values (v_group_id, v_user_rec.uid, v_joined_at)
    on conflict (group_id, user_id) do update
      set joined_at = excluded.joined_at;
  end loop;

  -- Limpiar logs e inscripciones previas de estos 8 usuarios demo para evitar duplicados
  delete from public.daily_logs where user_id = any(v_demo_users);
  delete from public.user_reading_plans where user_id = any(v_demo_users);

  -- ==========================================================================
  -- 5A. Lucía Mendoza: Al día por completo (30/30 días), Lectura Libre (Salmos 1–30)
  -- ==========================================================================
  for v_offset in 0..29 loop
    v_log_date := v_start_date + v_offset;
    insert into public.daily_logs (user_id, plan_id, plan_portion_id, book_code, chapter, log_date, is_free_reading, created_at)
    values (
      u_lucia,
      null,
      null,
      'PSA',
      v_offset + 1,
      v_log_date,
      true,
      (v_log_date::timestamp + interval '7 hours 30 minutes') at time zone 'UTC'
    );
  end loop;

  -- ==========================================================================
  -- 5B. Mateo Paredes: Al día por completo (30/30 días), Plan Proverbios 31
  -- ==========================================================================
  insert into public.user_reading_plans (user_id, plan_id, started_at, current_day, is_active)
  values (u_mateo, v_proverbs_plan_id, v_start_date, 31, true);

  for v_offset in 0..29 loop
    v_log_date := v_start_date + v_offset;
    select pp.id into v_portion_id
    from public.plan_days pd
    join public.plan_portions pp on pp.plan_day_id = pd.id
    where pd.plan_id = v_proverbs_plan_id and pd.day_number = v_offset + 1
    limit 1;

    insert into public.daily_logs (user_id, plan_id, plan_portion_id, book_code, chapter, log_date, is_free_reading, created_at)
    values (
      u_mateo,
      v_proverbs_plan_id,
      v_portion_id,
      'PRO',
      v_offset + 1,
      v_log_date,
      false,
      (v_log_date::timestamp + interval '8 hours') at time zone 'UTC'
    );
  end loop;

  -- ==========================================================================
  -- 5C. Andrea Quispe: 24 días leídos y 6 faltantes, sin plan (Marcos 1–16, Lucas 1–8)
  -- ==========================================================================
  v_chapter_counter := 0;
  for v_offset in 0..29 loop
    if not (v_offset = any(v_andrea_missing)) then
      v_chapter_counter := v_chapter_counter + 1;
      v_log_date := v_start_date + v_offset;
      insert into public.daily_logs (user_id, plan_id, plan_portion_id, book_code, chapter, log_date, is_free_reading, created_at)
      values (
        u_andrea,
        null,
        null,
        case when v_chapter_counter <= 16 then 'MRK' else 'LUK' end,
        case when v_chapter_counter <= 16 then v_chapter_counter else v_chapter_counter - 16 end,
        v_log_date,
        true,
        (v_log_date::timestamp + interval '9 hours') at time zone 'UTC'
      );
    end if;
  end loop;

  -- ==========================================================================
  -- 5D. Diego Salazar: 25 días leídos y los últimos 5 días faltantes (Proverbios 1–25)
  -- ==========================================================================
  insert into public.user_reading_plans (user_id, plan_id, started_at, current_day, is_active)
  values (u_diego, v_proverbs_plan_id, v_start_date, 26, true);

  for v_offset in 0..24 loop -- offsets 25..29 (últimos 5 días) quedan faltantes
    v_log_date := v_start_date + v_offset;
    select pp.id into v_portion_id
    from public.plan_days pd
    join public.plan_portions pp on pp.plan_day_id = pd.id
    where pd.plan_id = v_proverbs_plan_id and pd.day_number = v_offset + 1
    limit 1;

    insert into public.daily_logs (user_id, plan_id, plan_portion_id, book_code, chapter, log_date, is_free_reading, created_at)
    values (
      u_diego,
      v_proverbs_plan_id,
      v_portion_id,
      'PRO',
      v_offset + 1,
      v_log_date,
      false,
      (v_log_date::timestamp + interval '8 hours 15 minutes') at time zone 'UTC'
    );
  end loop;

  -- ==========================================================================
  -- 5E. Camila Rojas: Solamente 10 días leídos, Lectura Libre (Juan 1–10)
  -- ==========================================================================
  v_chapter_counter := 0;
  foreach v_offset in array v_camila_offsets loop
    v_chapter_counter := v_chapter_counter + 1;
    v_log_date := v_start_date + v_offset;
    insert into public.daily_logs (user_id, plan_id, plan_portion_id, book_code, chapter, log_date, is_free_reading, created_at)
    values (
      u_camila,
      null,
      null,
      'JHN',
      v_chapter_counter,
      v_log_date,
      true,
      (v_log_date::timestamp + interval '19 hours') at time zone 'UTC'
    );
  end loop;

  -- ==========================================================================
  -- 5F. Gabriel Torres: Solamente 10 días leídos, Plan Proverbios 31 (Prov 1–10)
  -- ==========================================================================
  insert into public.user_reading_plans (user_id, plan_id, started_at, current_day, is_active)
  values (u_gabriel, v_proverbs_plan_id, v_start_date, 11, true);

  v_chapter_counter := 0;
  foreach v_offset in array v_gabriel_offsets loop
    v_chapter_counter := v_chapter_counter + 1;
    v_log_date := v_start_date + v_offset;
    select pp.id into v_portion_id
    from public.plan_days pd
    join public.plan_portions pp on pp.plan_day_id = pd.id
    where pd.plan_id = v_proverbs_plan_id and pd.day_number = v_chapter_counter
    limit 1;

    insert into public.daily_logs (user_id, plan_id, plan_portion_id, book_code, chapter, log_date, is_free_reading, created_at)
    values (
      u_gabriel,
      v_proverbs_plan_id,
      v_portion_id,
      'PRO',
      v_chapter_counter,
      v_log_date,
      false,
      (v_log_date::timestamp + interval '20 hours') at time zone 'UTC'
    );
  end loop;

  -- ==========================================================================
  -- 5G. Valeria Castro: 0 días leídos, sin plan
  -- ==========================================================================
  -- (Sin registros en daily_logs ni user_reading_plans)

  -- ==========================================================================
  -- 5H. Sebastián Flores: 0 días leídos, inscrito a Proverbios 31 sin iniciar
  -- ==========================================================================
  insert into public.user_reading_plans (user_id, plan_id, started_at, current_day, is_active)
  values (u_sebastian, v_proverbs_plan_id, v_start_date, 1, true);

  raise notice 'Grupo Tingo listo (id=%, código=TINGO1) con 8 miembros sembrados hace 30 días.', v_group_id;
end $$;
