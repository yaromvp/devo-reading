-- ============================================================================
-- Reading Devo — 0011: Endurecimiento de Seguridad, Escala y Consistencia
-- ============================================================================
-- 1) Restaura mínimo privilegio (REVOKE PUBLIC/anon) en RPCs recreadas en 0010.
-- 2) Restringe SELECT en `storage.objects` (`avatars`) a la carpeta propia del usuario
--    (cierra enumeración anónima de UUIDs; URLs públicas siguen funcionando vía bucket público).
-- 3) Optimiza `compute_users_streak_status` con LATERAL + caminata recursiva acotada
--    (evita escanear el 100% del historial de `daily_logs` para usuarios inactivos).
-- 4) Acota `p_reference_date` a ±1 día en `send_group_encouragement` (cierra bypass anti-spam).
-- 5) Extiende `get_groups_pastoral_summary`, `admin_list_leader_requests` y
--    `admin_list_users_for_role_management` con `avatar_url` (elimina queries extra a `profiles`).
-- 6) Ajusta `user_reading_plans.current_day` al acortar un plan en `save_plan_with_schedule`.
-- 7) Maneja `unique_violation` concurrente en `request_leader_role` con mensaje amigable.

-- ----------------------------------------------------------------------------
-- 1. Storage `avatars`: cerrar listado anónimo en `storage.objects`
-- ----------------------------------------------------------------------------
drop policy if exists "Avatars lectura pública" on storage.objects;
drop policy if exists "Usuario lista su propia carpeta de avatar" on storage.objects;

create policy "Usuario lista su propia carpeta de avatar"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- ----------------------------------------------------------------------------
-- 2. Optimizar `compute_users_streak_status` (LATERAL + caminata recursiva)
-- ----------------------------------------------------------------------------
create or replace function public.compute_users_streak_status(
  p_user_ids uuid[],
  p_reference_date date default current_date
)
returns table (
  user_id uuid,
  last_reading_date date,
  has_read_today boolean,
  current_streak integer
)
language sql
stable
set search_path = public
as $$
  with recursive input_users as (
    select distinct unnest(coalesce(p_user_ids, '{}'::uuid[])) as user_id
  ),
  last_reads as (
    select
      iu.user_id,
      lr.last_reading_date
    from input_users iu
    left join lateral (
      select dl.log_date as last_reading_date
      from public.daily_logs dl
      where dl.user_id = iu.user_id
        and dl.log_date <= p_reference_date
      order by dl.log_date desc
      limit 1
    ) lr on true
  ),
  streak_walk as (
    select
      lr.user_id,
      lr.last_reading_date as day_date,
      1::integer as streak_len
    from last_reads lr
    where lr.last_reading_date is not null
      and (p_reference_date - lr.last_reading_date) <= 1

    union all

    select
      sw.user_id,
      (sw.day_date - 1)::date as day_date,
      sw.streak_len + 1
    from streak_walk sw
    where sw.streak_len < 3660
      and exists (
        select 1
        from public.daily_logs dl
        where dl.user_id = sw.user_id
          and dl.log_date = (sw.day_date - 1)::date
      )
  ),
  streak_totals as (
    select
      sw.user_id,
      max(sw.streak_len)::integer as current_streak
    from streak_walk sw
    group by sw.user_id
  )
  select
    lr.user_id,
    lr.last_reading_date,
    coalesce(lr.last_reading_date = p_reference_date, false) as has_read_today,
    coalesce(st.current_streak, 0) as current_streak
  from last_reads lr
  left join streak_totals st on st.user_id = lr.user_id;
$$;

-- ----------------------------------------------------------------------------
-- 3. `send_group_encouragement`: acotar `p_reference_date` a ±1 día del servidor
-- ----------------------------------------------------------------------------
create or replace function public.send_group_encouragement(
  p_group_id uuid,
  p_recipient_id uuid,
  p_message text,
  p_reference_date date default current_date
)
returns table (
  id uuid,
  group_id uuid,
  sender_id uuid,
  recipient_id uuid,
  message text,
  sent_date date,
  created_at timestamptz
)
language plpgsql
security definer set search_path = public
as $$
declare
  v_caller_id uuid := auth.uid();
  v_ref_date date := coalesce(p_reference_date, current_date);
  v_clean_message text := trim(coalesce(p_message, ''));
  v_leader_id uuid;
  v_caller_allowed boolean;
  v_recipient_in_group boolean;
begin
  if v_caller_id is null then
    raise exception 'Debes iniciar sesión para enviar un ánimo';
  end if;

  if abs(v_ref_date - current_date) > 1 then
    v_ref_date := current_date;
  end if;

  if p_recipient_id is null or p_recipient_id = v_caller_id then
    raise exception 'Selecciona a un compañero del grupo para enviar ánimo';
  end if;

  if char_length(v_clean_message) < 1 then
    raise exception 'Escribe un breve mensaje de ánimo antes de enviar';
  end if;

  if char_length(v_clean_message) > 280 then
    raise exception 'El mensaje de ánimo debe tener máximo 280 caracteres';
  end if;

  select g.leader_id
  into v_leader_id
  from public.groups g
  where g.id = p_group_id;

  if v_leader_id is null then
    raise exception 'Grupo no encontrado';
  end if;

  v_caller_allowed := public.is_member_of_group(p_group_id)
    or public.is_group_leader(p_group_id)
    or public.is_admin();

  if not v_caller_allowed then
    raise exception 'No autorizado para enviar ánimos en este grupo';
  end if;

  select (
    p_recipient_id = v_leader_id
    or exists (
      select 1
      from public.group_members gm
      where gm.group_id = p_group_id
        and gm.user_id = p_recipient_id
    )
  ) into v_recipient_in_group;

  if not v_recipient_in_group then
    raise exception 'Esta persona ya no pertenece al grupo';
  end if;

  begin
    return query
    insert into public.group_encouragements (
      group_id,
      sender_id,
      recipient_id,
      message,
      sent_date
    )
    values (
      p_group_id,
      v_caller_id,
      p_recipient_id,
      v_clean_message,
      v_ref_date
    )
    returning
      group_encouragements.id,
      group_encouragements.group_id,
      group_encouragements.sender_id,
      group_encouragements.recipient_id,
      group_encouragements.message,
      group_encouragements.sent_date,
      group_encouragements.created_at;
  exception when unique_violation then
    raise exception 'Ya enviaste un ánimo hoy a esta persona en este grupo';
  end;
end;
$$;

-- ----------------------------------------------------------------------------
-- 4. Extender `get_groups_pastoral_summary` con `avatar_url`
-- ----------------------------------------------------------------------------
drop function if exists public.get_groups_pastoral_summary(uuid[], date);

create or replace function public.get_groups_pastoral_summary(
  p_group_ids uuid[],
  p_reference_date date default current_date
)
returns table (
  group_id uuid,
  user_id uuid,
  full_name text,
  email text,
  avatar_url text,
  joined_at timestamptz,
  chapters_last_7_days bigint,
  chapters_last_30_days bigint,
  active_days_last_7_days bigint,
  last_reading_date date,
  active_plan_title text,
  uses_free_reading boolean,
  current_streak integer,
  has_read_today boolean
)
language plpgsql
security definer set search_path = public
as $$
declare
  v_ref_date date := coalesce(p_reference_date, current_date);
  v_member_ids uuid[];
begin
  if auth.uid() is null or not public.is_leader_or_admin() then
    raise exception 'No autorizado para consultar el resumen pastoral';
  end if;

  if p_group_ids is null or cardinality(p_group_ids) = 0 then
    return;
  end if;

  select coalesce(array_agg(distinct gm.user_id), '{}'::uuid[])
  into v_member_ids
  from public.groups g
  join public.group_members gm on gm.group_id = g.id
  where g.id = any(p_group_ids)
    and (g.leader_id = auth.uid() or public.is_admin());

  return query
  with allowed_groups as (
    select g.id
    from public.groups g
    where g.id = any(p_group_ids)
      and (g.leader_id = auth.uid() or public.is_admin())
  ),
  memberships as (
    select gm.group_id, gm.user_id, gm.joined_at
    from allowed_groups ag
    join public.group_members gm on gm.group_id = ag.id
  ),
  target_users as (
    select distinct m.user_id
    from memberships m
  ),
  recent_stats as (
    select
      dl.user_id,
      count(distinct (dl.log_date, dl.book_code, dl.chapter))
        filter (where dl.log_date >= v_ref_date - 6) as chapters_last_7_days,
      count(distinct (dl.log_date, dl.book_code, dl.chapter)) as chapters_last_30_days,
      count(distinct dl.log_date)
        filter (where dl.log_date >= v_ref_date - 6) as active_days_last_7_days,
      coalesce(bool_or(dl.is_free_reading), false) as uses_free_reading
    from public.daily_logs dl
    join target_users tu on tu.user_id = dl.user_id
    where dl.log_date >= v_ref_date - 29
      and dl.log_date <= v_ref_date
    group by dl.user_id
  ),
  active_plans as (
    select distinct on (urp.user_id)
      urp.user_id,
      rp.title
    from public.user_reading_plans urp
    join public.reading_plans rp on rp.id = urp.plan_id
    join target_users tu on tu.user_id = urp.user_id
    where urp.is_active = true
    order by urp.user_id, urp.started_at desc
  ),
  streaks as (
    select *
    from public.compute_users_streak_status(v_member_ids, v_ref_date)
  )
  select
    m.group_id,
    p.id as user_id,
    p.full_name,
    p.email,
    p.avatar_url,
    m.joined_at,
    coalesce(rs.chapters_last_7_days, 0) as chapters_last_7_days,
    coalesce(rs.chapters_last_30_days, 0) as chapters_last_30_days,
    coalesce(rs.active_days_last_7_days, 0) as active_days_last_7_days,
    s.last_reading_date,
    ap.title as active_plan_title,
    coalesce(rs.uses_free_reading, false) as uses_free_reading,
    coalesce(s.current_streak, 0) as current_streak,
    coalesce(s.has_read_today, false) as has_read_today
  from memberships m
  join public.profiles p on p.id = m.user_id
  left join recent_stats rs on rs.user_id = p.id
  left join active_plans ap on ap.user_id = p.id
  left join streaks s on s.user_id = p.id
  order by m.group_id asc, s.last_reading_date desc nulls last, p.full_name asc, p.id asc;
end;
$$;

-- ----------------------------------------------------------------------------
-- 5. Extender RPCs admin de líderes/usuarios con `avatar_url`
-- ----------------------------------------------------------------------------
drop function if exists public.admin_list_leader_requests(text);

create or replace function public.admin_list_leader_requests(p_status text default null)
returns table (
  id uuid,
  user_id uuid,
  full_name text,
  email text,
  avatar_url text,
  applicant_role public.user_role,
  status text,
  reason text,
  review_note text,
  reviewed_by uuid,
  reviewed_by_name text,
  reviewed_at timestamptz,
  created_at timestamptz
)
language plpgsql
security definer set search_path = public
as $$
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception 'Solo administradores pueden listar solicitudes de líder'
      using errcode = '42501';
  end if;

  return query
  select
    lr.id,
    lr.user_id,
    p.full_name,
    p.email,
    p.avatar_url,
    p.role as applicant_role,
    lr.status,
    lr.reason,
    lr.review_note,
    lr.reviewed_by,
    rev.full_name as reviewed_by_name,
    lr.reviewed_at,
    lr.created_at
  from public.leader_requests lr
  join public.profiles p on p.id = lr.user_id
  left join public.profiles rev on rev.id = lr.reviewed_by
  where p_status is null or lr.status = p_status
  order by
    case when lr.status = 'pending' then 0 else 1 end asc,
    lr.created_at desc,
    lr.id asc;
end;
$$;

drop function if exists public.admin_list_users_for_role_management(text);

create or replace function public.admin_list_users_for_role_management(p_search text default null)
returns table (
  user_id uuid,
  full_name text,
  email text,
  avatar_url text,
  role public.user_role,
  groups_led_count bigint,
  has_pending_request boolean,
  created_at timestamptz
)
language plpgsql
security definer set search_path = public
as $$
declare
  v_pattern text := nullif(trim(coalesce(p_search, '')), '');
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception 'Solo administradores pueden consultar el directorio de roles'
      using errcode = '42501';
  end if;

  if v_pattern is not null then
    v_pattern := '%' || replace(replace(replace(v_pattern, '\', '\\'), '%', '\%'), '_', '\_') || '%';
  end if;

  return query
  with led_counts as (
    select g.leader_id, count(*) as cnt
    from public.groups g
    group by g.leader_id
  ),
  pending_reqs as (
    select distinct lr.user_id
    from public.leader_requests lr
    where lr.status = 'pending'
  )
  select
    p.id as user_id,
    p.full_name,
    p.email,
    p.avatar_url,
    p.role,
    coalesce(lc.cnt, 0) as groups_led_count,
    (pr.user_id is not null) as has_pending_request,
    p.created_at
  from public.profiles p
  left join led_counts lc on lc.leader_id = p.id
  left join pending_reqs pr on pr.user_id = p.id
  where p.role in ('user', 'leader')
    and (
      v_pattern is null
      or p.full_name ilike v_pattern escape '\'
      or p.email ilike v_pattern escape '\'
    )
  order by
    case when p.role = 'leader' then 0 else 1 end asc,
    lower(coalesce(p.full_name, '')) asc,
    p.id asc;
end;
$$;

-- ----------------------------------------------------------------------------
-- 6. `save_plan_with_schedule`: ajustar `current_day` si se acorta un plan
-- ----------------------------------------------------------------------------
create or replace function public.save_plan_with_schedule(
  p_plan_id uuid,
  p_metadata jsonb,
  p_days jsonb
)
returns uuid
language plpgsql
security definer set search_path = public
as $$
declare
  v_plan_id uuid := p_plan_id;
  v_days_count integer;
  v_total_days integer;
  v_title text;
  v_description text;
  v_category public.plan_category;
  v_cover_image_url text;
  v_is_published boolean;
  v_is_official boolean;
  v_offset integer;
  v_retained_day_ids uuid[] := '{}';
  v_retained_portion_ids uuid[] := '{}';
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception 'Solo administradores pueden guardar planes de lectura'
      using errcode = '42501';
  end if;

  if p_days is null or jsonb_typeof(p_days) <> 'array' then
    raise exception 'El cronograma de días debe ser un arreglo JSON válido';
  end if;

  v_days_count := jsonb_array_length(p_days);
  v_title := trim(coalesce(p_metadata->>'title', ''));
  v_description := trim(coalesce(p_metadata->>'description', ''));
  v_category := coalesce(nullif(trim(p_metadata->>'category'), ''), 'thematic')::public.plan_category;
  v_cover_image_url := nullif(trim(coalesce(p_metadata->>'cover_image_url', '')), '');
  v_is_published := coalesce((p_metadata->>'is_published')::boolean, false);
  v_is_official := coalesce((p_metadata->>'is_official')::boolean, true);

  if v_title = '' then
    raise exception 'El título del plan es obligatorio';
  end if;

  if v_is_published and v_days_count = 0 then
    raise exception 'Un plan publicado debe contener al menos un día de lectura';
  end if;

  if v_is_published and exists (
    select 1
    from jsonb_array_elements(p_days) as d
    where jsonb_typeof(d->'portions') <> 'array'
       or jsonb_array_length(d->'portions') = 0
  ) then
    raise exception 'Todos los días de un plan publicado deben tener al menos una porción bíblica';
  end if;

  v_total_days := greatest(1, v_days_count);

  if v_plan_id is null then
    insert into public.reading_plans (
      title,
      description,
      category,
      total_days,
      cover_image_url,
      is_published,
      is_official,
      author_id
    )
    values (
      v_title,
      v_description,
      v_category,
      v_total_days,
      v_cover_image_url,
      v_is_published,
      v_is_official,
      auth.uid()
    )
    returning id into v_plan_id;
  else
    update public.reading_plans
    set
      title = v_title,
      description = v_description,
      category = v_category,
      total_days = v_total_days,
      cover_image_url = v_cover_image_url,
      is_published = v_is_published,
      is_official = v_is_official,
      updated_at = now()
    where id = v_plan_id;

    if not found then
      raise exception 'No se encontró el plan de lectura especificado';
    end if;
  end if;

  if v_days_count = 0 then
    delete from public.plan_days where plan_id = v_plan_id;

    update public.user_reading_plans
    set current_day = 1
    where plan_id = v_plan_id
      and is_active = true
      and current_day > 1;

    return v_plan_id;
  end if;

  select coalesce(max(day_number), 0) + 100000
  into v_offset
  from public.plan_days
  where plan_id = v_plan_id;

  update public.plan_days
  set day_number = day_number + v_offset
  where plan_id = v_plan_id;

  create temp table if not exists _tmp_plan_day_map (
    day_num integer primary key,
    day_id uuid not null,
    portions jsonb not null
  ) on commit drop;
  truncate _tmp_plan_day_map;

  with parsed_days as (
    select
      ord::integer as day_num,
      nullif(trim(coalesce(elem->>'id', '')), '')::uuid as req_id,
      nullif(trim(coalesce(elem->>'devotional_title', '')), '') as devotional_title,
      nullif(trim(coalesce(elem->>'devotional_text', '')), '') as devotional_text,
      nullif(trim(coalesce(elem->>'memory_verse', '')), '') as memory_verse,
      case
        when jsonb_typeof(elem->'portions') = 'array' then elem->'portions'
        else '[]'::jsonb
      end as portions
    from jsonb_array_elements(p_days) with ordinality as t(elem, ord)
  ),
  updated_days as (
    update public.plan_days pd
    set
      day_number = d.day_num,
      devotional_title = d.devotional_title,
      devotional_text = d.devotional_text,
      memory_verse = d.memory_verse
    from parsed_days d
    where d.req_id is not null
      and pd.id = d.req_id
      and pd.plan_id = v_plan_id
    returning pd.id as day_id, d.day_num, d.portions
  ),
  inserted_days as (
    insert into public.plan_days (
      plan_id,
      day_number,
      devotional_title,
      devotional_text,
      memory_verse
    )
    select
      v_plan_id,
      d.day_num,
      d.devotional_title,
      d.devotional_text,
      d.memory_verse
    from parsed_days d
    where not exists (select 1 from updated_days u where u.day_num = d.day_num)
    returning id as day_id, day_number as day_num
  )
  insert into _tmp_plan_day_map (day_num, day_id, portions)
  select u.day_num, u.day_id, u.portions from updated_days u
  union all
  select i.day_num, i.day_id, d.portions
  from inserted_days i
  join parsed_days d on d.day_num = i.day_num;

  select coalesce(array_agg(day_id), '{}')
  into v_retained_day_ids
  from _tmp_plan_day_map;

  with parsed_portions as (
    select
      dm.day_num,
      dm.day_id,
      p_ord::integer as portion_ord,
      nullif(trim(coalesce(p_elem->>'id', '')), '')::uuid as req_id,
      upper(trim(coalesce(p_elem->>'book_code', ''))) as book_code,
      (p_elem->>'start_chapter')::integer as start_chapter,
      (p_elem->>'end_chapter')::integer as end_chapter,
      case
        when (p_elem->>'start_chapter')::integer = (p_elem->>'end_chapter')::integer
          then nullif(trim(coalesce(p_elem->>'start_verse', '')), '')::integer
        else null
      end as start_verse,
      case
        when (p_elem->>'start_chapter')::integer = (p_elem->>'end_chapter')::integer
          then nullif(trim(coalesce(p_elem->>'end_verse', '')), '')::integer
        else null
      end as end_verse
    from _tmp_plan_day_map dm
    cross join lateral jsonb_array_elements(dm.portions) with ordinality as pt(p_elem, p_ord)
  ),
  updated_portions as (
    update public.plan_portions pp
    set
      plan_day_id = p.day_id,
      book_code = p.book_code,
      start_chapter = p.start_chapter,
      end_chapter = p.end_chapter,
      start_verse = p.start_verse,
      end_verse = p.end_verse
    from parsed_portions p
    where p.req_id is not null
      and pp.id = p.req_id
      and pp.plan_day_id in (
        select existing_pd.id
        from public.plan_days existing_pd
        where existing_pd.plan_id = v_plan_id
      )
    returning pp.id, p.day_num, p.portion_ord
  ),
  inserted_portions as (
    insert into public.plan_portions (
      plan_day_id,
      book_code,
      start_chapter,
      end_chapter,
      start_verse,
      end_verse
    )
    select
      p.day_id,
      p.book_code,
      p.start_chapter,
      p.end_chapter,
      p.start_verse,
      p.end_verse
    from parsed_portions p
    where not exists (
      select 1
      from updated_portions up
      where up.day_num = p.day_num and up.portion_ord = p.portion_ord
    )
    returning id
  )
  select coalesce(array_agg(retained.id), '{}')
  into v_retained_portion_ids
  from (
    select id from updated_portions
    union all
    select id from inserted_portions
  ) as retained;

  delete from public.plan_portions
  where plan_day_id in (
      select id from public.plan_days where plan_id = v_plan_id
    )
    and not (id = any(v_retained_portion_ids));

  delete from public.plan_days
  where plan_id = v_plan_id
    and not (id = any(v_retained_day_ids));

  update public.user_reading_plans
  set current_day = v_total_days
  where plan_id = v_plan_id
    and is_active = true
    and current_day > v_total_days;

  return v_plan_id;
end;
$$;

-- ----------------------------------------------------------------------------
-- 7. `request_leader_role`: capturar `unique_violation` concurrente
-- ----------------------------------------------------------------------------
create or replace function public.request_leader_role(p_reason text default null)
returns public.leader_requests
language plpgsql
security definer set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_role public.user_role;
  v_clean_reason text;
  v_created public.leader_requests;
begin
  if v_user_id is null then
    raise exception 'Debes iniciar sesión para solicitar ser líder';
  end if;

  select role into v_role
  from public.profiles
  where id = v_user_id;

  if v_role is null then
    raise exception 'No se encontró tu perfil de usuario';
  end if;

  if v_role in ('leader', 'admin') then
    raise exception 'Ya tienes permisos de líder o administrador';
  end if;

  v_clean_reason := nullif(trim(coalesce(p_reason, '')), '');
  if v_clean_reason is not null and char_length(v_clean_reason) > 300 then
    v_clean_reason := left(v_clean_reason, 300);
  end if;

  if exists (
    select 1 from public.leader_requests
    where user_id = v_user_id and status = 'pending'
  ) then
    raise exception 'Ya tienes una solicitud pendiente en revisión';
  end if;

  begin
    insert into public.leader_requests (user_id, status, reason)
    values (v_user_id, 'pending', v_clean_reason)
    returning * into v_created;
  exception when unique_violation then
    raise exception 'Ya tienes una solicitud pendiente en revisión';
  end;

  return v_created;
end;
$$;

-- ----------------------------------------------------------------------------
-- 8. Permisos explícitos (principio de mínimo privilegio — restaura 0010 y 0011)
-- ----------------------------------------------------------------------------
revoke all on function public.compute_users_streak_status(uuid[], date) from public, anon, authenticated;

revoke all on function public.get_group_friends_activity(uuid, date) from public, anon;
revoke all on function public.get_group_pastoral_summary(uuid, date) from public, anon;
revoke all on function public.get_groups_pastoral_summary(uuid[], date) from public, anon;
revoke all on function public.send_group_encouragement(uuid, uuid, text, date) from public, anon;
revoke all on function public.save_plan_with_schedule(uuid, jsonb, jsonb) from public, anon;
revoke all on function public.request_leader_role(text) from public, anon;
revoke all on function public.admin_list_leader_requests(text) from public, anon;
revoke all on function public.admin_list_users_for_role_management(text) from public, anon;

grant execute on function public.get_group_friends_activity(uuid, date) to authenticated;
grant execute on function public.get_group_pastoral_summary(uuid, date) to authenticated;
grant execute on function public.get_groups_pastoral_summary(uuid[], date) to authenticated;
grant execute on function public.send_group_encouragement(uuid, uuid, text, date) to authenticated;
grant execute on function public.save_plan_with_schedule(uuid, jsonb, jsonb) to authenticated;
grant execute on function public.request_leader_role(text) to authenticated;
grant execute on function public.admin_list_leader_requests(text) to authenticated;
grant execute on function public.admin_list_users_for_role_management(text) to authenticated;
