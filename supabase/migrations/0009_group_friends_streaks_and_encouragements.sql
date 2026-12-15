-- ============================================================================
-- Reading Devo — 0009: Amigos de Grupo, Rachas y Ánimo In-App
-- ============================================================================
-- 1) Tabla `public.group_encouragements` con límite anti-spam de 1 ánimo/día por par en un grupo.
-- 2) Helper interno `compute_users_streak_status` (gaps-and-islands consistente con `calculateActiveStreakStatus`).
-- 3) RPC `get_group_friends_activity`: permite a miembros y líderes ver si sus amigos leyeron hoy
--    y su racha activa (sin exponer correos, días ausentes, notas SOAP ni oraciones).
-- 4) RPCs `send_group_encouragement`, `get_my_unread_encouragements` y `mark_group_encouragements_read`.
-- 5) Extiende `get_group_pastoral_summary` y `get_groups_pastoral_summary` con `current_streak` y `has_read_today`.

-- ----------------------------------------------------------------------------
-- 1. Tabla de ánimos dentro de la app (`group_encouragements`)
-- ----------------------------------------------------------------------------
create table if not exists public.group_encouragements (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  recipient_id uuid not null references public.profiles(id) on delete cascade,
  message text not null,
  sent_date date not null default current_date,
  read_at timestamptz,
  created_at timestamptz not null default now(),
  constraint chk_group_encouragements_not_self check (sender_id <> recipient_id),
  constraint chk_group_encouragements_message_len check (char_length(trim(message)) between 1 and 280)
);

create unique index if not exists uq_group_encouragements_daily_pair
  on public.group_encouragements (group_id, sender_id, recipient_id, sent_date);

create index if not exists idx_group_encouragements_recipient_unread
  on public.group_encouragements (recipient_id, created_at desc)
  where read_at is null;

create index if not exists idx_group_encouragements_group_sender_date
  on public.group_encouragements (group_id, sender_id, sent_date);

alter table public.group_encouragements enable row level security;

drop policy if exists "Ver ánimos propios enviados o recibidos" on public.group_encouragements;
create policy "Ver ánimos propios enviados o recibidos"
  on public.group_encouragements for select
  using (sender_id = auth.uid() or recipient_id = auth.uid());

-- ----------------------------------------------------------------------------
-- 2. Helper interno de rachas activas (solo invocable desde RPCs SECURITY DEFINER)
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
  with input_users as (
    select distinct unnest(coalesce(p_user_ids, '{}'::uuid[])) as user_id
  ),
  distinct_days as (
    select distinct dl.user_id, dl.log_date
    from public.daily_logs dl
    join input_users iu on iu.user_id = dl.user_id
    where dl.log_date <= p_reference_date
  ),
  numbered as (
    select
      dd.user_id,
      dd.log_date,
      max(dd.log_date) over (partition by dd.user_id) as last_reading_date,
      dd.log_date + (row_number() over (partition by dd.user_id order by dd.log_date desc))::integer as grp
    from distinct_days dd
  ),
  latest_island as (
    select
      n.user_id,
      n.last_reading_date,
      count(*)::integer as streak_len
    from numbered n
    where n.grp = n.last_reading_date + 1
    group by n.user_id, n.last_reading_date
  )
  select
    iu.user_id,
    li.last_reading_date,
    coalesce(li.last_reading_date = p_reference_date, false) as has_read_today,
    case
      when li.last_reading_date is not null
        and (p_reference_date - li.last_reading_date) <= 1
        then li.streak_len
      else 0
    end as current_streak
  from input_users iu
  left join latest_island li on li.user_id = iu.user_id;
$$;

-- ----------------------------------------------------------------------------
-- 3. RPC: Actividad de amigos del grupo (miembros + líder)
-- ----------------------------------------------------------------------------
create or replace function public.get_group_friends_activity(
  p_group_id uuid,
  p_reference_date date default current_date
)
returns table (
  user_id uuid,
  full_name text,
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
  v_is_authorized boolean;
  v_leader_id uuid;
  v_participant_ids uuid[];
begin
  if v_caller_id is null then
    raise exception 'Debes iniciar sesión para ver a tus amigos del grupo';
  end if;

  select g.leader_id
  into v_leader_id
  from public.groups g
  where g.id = p_group_id;

  if v_leader_id is null then
    raise exception 'Grupo no encontrado';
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
-- 4. RPCs: Enviar, consultar y marcar como leídos los ánimos in-app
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

create or replace function public.get_my_unread_encouragements(
  p_limit integer default 10
)
returns table (
  id uuid,
  group_id uuid,
  group_name text,
  sender_id uuid,
  sender_name text,
  message text,
  sent_date date,
  created_at timestamptz
)
language plpgsql
security definer set search_path = public
as $$
declare
  v_caller_id uuid := auth.uid();
  v_limit integer := greatest(1, least(coalesce(p_limit, 10), 25));
begin
  if v_caller_id is null then
    raise exception 'No autenticado';
  end if;

  return query
  select
    ge.id,
    ge.group_id,
    g.name as group_name,
    ge.sender_id,
    coalesce(nullif(trim(sp.full_name), ''), 'Un compañero del grupo') as sender_name,
    ge.message,
    ge.sent_date,
    ge.created_at
  from public.group_encouragements ge
  join public.groups g on g.id = ge.group_id
  left join public.profiles sp on sp.id = ge.sender_id
  where ge.recipient_id = v_caller_id
    and ge.read_at is null
  order by ge.created_at desc
  limit v_limit;
end;
$$;

create or replace function public.mark_group_encouragements_read(
  p_ids uuid[] default null
)
returns integer
language plpgsql
security definer set search_path = public
as $$
declare
  v_caller_id uuid := auth.uid();
  v_updated integer := 0;
begin
  if v_caller_id is null then
    raise exception 'No autenticado';
  end if;

  update public.group_encouragements
  set read_at = now()
  where recipient_id = v_caller_id
    and read_at is null
    and (p_ids is null or id = any(p_ids));

  get diagnostics v_updated = row_count;
  return v_updated;
end;
$$;

-- ----------------------------------------------------------------------------
-- 5. Extender RPCs pastorales con `current_streak` y `has_read_today`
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
-- 6. Permisos explícitos (principio de mínimo privilegio)
-- ----------------------------------------------------------------------------
revoke all on function public.compute_users_streak_status(uuid[], date) from public, anon, authenticated;
revoke all on function public.get_group_friends_activity(uuid, date) from public, anon;
revoke all on function public.send_group_encouragement(uuid, uuid, text, date) from public, anon;
revoke all on function public.get_my_unread_encouragements(integer) from public, anon;
revoke all on function public.mark_group_encouragements_read(uuid[]) from public, anon;
revoke all on function public.get_group_pastoral_summary(uuid, date) from public, anon;
revoke all on function public.get_groups_pastoral_summary(uuid[], date) from public, anon;

grant execute on function public.get_group_friends_activity(uuid, date) to authenticated;
grant execute on function public.send_group_encouragement(uuid, uuid, text, date) to authenticated;
grant execute on function public.get_my_unread_encouragements(integer) to authenticated;
grant execute on function public.mark_group_encouragements_read(uuid[]) to authenticated;
grant execute on function public.get_group_pastoral_summary(uuid, date) to authenticated;
grant execute on function public.get_groups_pastoral_summary(uuid[], date) to authenticated;
