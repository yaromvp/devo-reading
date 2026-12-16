-- ============================================================================
-- Reading Devo — 0010: Storage para Avatares de Perfil y avatar_url en Grupos
-- ============================================================================
-- 1) Crea el bucket público `avatars` en Supabase Storage (máx. 5 MB, JPEG/PNG/WebP).
-- 2) Políticas RLS en `storage.objects`: lectura pública, escritura/borrado solo
--    dentro de la carpeta propia `{auth.uid()}/...`.
-- 3) Extiende las RPCs `get_group_friends_activity` y `get_group_pastoral_summary`
--    para devolver `avatar_url` desde `public.profiles`.

-- ----------------------------------------------------------------------------
-- 1. Bucket público `avatars`
-- ----------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'avatars',
  'avatars',
  true,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- ----------------------------------------------------------------------------
-- 2. Políticas RLS en `storage.objects` para el bucket `avatars`
-- ----------------------------------------------------------------------------
drop policy if exists "Avatars lectura pública" on storage.objects;
create policy "Avatars lectura pública"
  on storage.objects for select
  using (bucket_id = 'avatars');

drop policy if exists "Usuario sube su propio avatar" on storage.objects;
create policy "Usuario sube su propio avatar"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Usuario actualiza su propio avatar" on storage.objects;
create policy "Usuario actualiza su propio avatar"
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  )
  with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Usuario elimina su propio avatar" on storage.objects;
create policy "Usuario elimina su propio avatar"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- ----------------------------------------------------------------------------
-- 3. Extender `get_group_friends_activity` con `avatar_url`
-- ----------------------------------------------------------------------------
drop function if exists public.get_group_friends_activity(uuid, date);

create or replace function public.get_group_friends_activity(
  p_group_id uuid,
  p_reference_date date default current_date
)
returns table (
  user_id uuid,
  full_name text,
  avatar_url text,
  is_leader boolean,
  is_me boolean,
  has_read_today boolean,
  current_streak integer,
  encouraged_by_me_today boolean
)
language plpgsql
security definer set search_path = public
as $$
declare
  v_caller_id uuid := auth.uid();
  v_ref_date date := coalesce(p_reference_date, current_date);
  v_leader_id uuid;
  v_is_authorized boolean;
  v_participant_ids uuid[];
begin
  if v_caller_id is null then
    raise exception 'No autenticado';
  end if;

  select g.leader_id into v_leader_id
  from public.groups g
  where g.id = p_group_id;

  if v_leader_id is null then
    raise exception 'El grupo no existe';
  end if;

  v_is_authorized := public.is_member_of_group(p_group_id)
    or public.is_group_leader(p_group_id)
    or public.is_admin();

  if not v_is_authorized then
    raise exception 'No autorizado para consultar los amigos de este grupo';
  end if;

  select coalesce(array_agg(distinct participant_id), '{}'::uuid[])
  into v_participant_ids
  from (
    select gm.user_id as participant_id
    from public.group_members gm
    where gm.group_id = p_group_id
    union
    select v_leader_id as participant_id
  ) participants;

  return query
  with streaks as (
    select *
    from public.compute_users_streak_status(v_participant_ids, v_ref_date)
  ),
  sent_today as (
    select ge.recipient_id
    from public.group_encouragements ge
    where ge.group_id = p_group_id
      and ge.sender_id = v_caller_id
      and ge.sent_date = v_ref_date
  )
  select
    p.id as user_id,
    coalesce(nullif(trim(p.full_name), ''), 'Miembro del grupo') as full_name,
    p.avatar_url,
    (p.id = v_leader_id) as is_leader,
    (p.id = v_caller_id) as is_me,
    coalesce(s.has_read_today, false) as has_read_today,
    coalesce(s.current_streak, 0) as current_streak,
    (st.recipient_id is not null) as encouraged_by_me_today
  from unnest(v_participant_ids) as pid(id)
  join public.profiles p on p.id = pid.id
  left join streaks s on s.user_id = p.id
  left join sent_today st on st.recipient_id = p.id
  order by
    coalesce(s.has_read_today, false) desc,
    coalesce(s.current_streak, 0) desc,
    (p.id = v_leader_id) desc,
    p.full_name asc,
    p.id asc;
end;
$$;

-- ----------------------------------------------------------------------------
-- 4. Extender `get_group_pastoral_summary` con `avatar_url`
-- ----------------------------------------------------------------------------
drop function if exists public.get_group_pastoral_summary(uuid, date);

create or replace function public.get_group_pastoral_summary(
  p_group_id uuid,
  p_reference_date date default current_date
)
returns table (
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
  v_is_authorized boolean;
  v_ref_date date := coalesce(p_reference_date, current_date);
  v_member_ids uuid[];
begin
  select (
    exists (
      select 1 from public.groups g
      where g.id = p_group_id and g.leader_id = auth.uid()
    ) and public.is_leader_or_admin()
  ) or public.is_admin()
  into v_is_authorized;

  if not v_is_authorized then
    raise exception 'No autorizado para consultar el avance de este grupo';
  end if;

  select coalesce(array_agg(gm.user_id), '{}'::uuid[])
  into v_member_ids
  from public.group_members gm
  where gm.group_id = p_group_id;

  return query
  with target_members as (
    select gm.user_id, gm.joined_at
    from public.group_members gm
    where gm.group_id = p_group_id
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
    join target_members tm on tm.user_id = dl.user_id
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
    join target_members tm on tm.user_id = urp.user_id
    where urp.is_active = true
    order by urp.user_id, urp.started_at desc
  ),
  streaks as (
    select *
    from public.compute_users_streak_status(v_member_ids, v_ref_date)
  )
  select
    p.id as user_id,
    p.full_name,
    p.email,
    p.avatar_url,
    tm.joined_at,
    coalesce(rs.chapters_last_7_days, 0) as chapters_last_7_days,
    coalesce(rs.chapters_last_30_days, 0) as chapters_last_30_days,
    coalesce(rs.active_days_last_7_days, 0) as active_days_last_7_days,
    s.last_reading_date,
    ap.title as active_plan_title,
    coalesce(rs.uses_free_reading, false) as uses_free_reading,
    coalesce(s.current_streak, 0) as current_streak,
    coalesce(s.has_read_today, false) as has_read_today
  from target_members tm
  join public.profiles p on p.id = tm.user_id
  left join recent_stats rs on rs.user_id = p.id
  left join active_plans ap on ap.user_id = p.id
  left join streaks s on s.user_id = p.id
  order by s.last_reading_date desc nulls last, p.full_name asc, p.id asc;
end;
$$;
