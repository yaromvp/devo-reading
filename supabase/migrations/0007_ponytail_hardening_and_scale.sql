-- ============================================================================
-- Reading Devo — 0007: Endurecimiento Ponytail (Seguridad, Integridad y Escala)
-- ============================================================================
-- 1) Fija `search_path = public` en `set_updated_at_timestamp()`.
-- 2) Normaliza y restringe `groups.invite_code` para alinear con `join_group_by_code`.
-- 3) Revoca visibilidad de ex-líderes degradados en `groups` SELECT RLS y `get_my_groups()`
--    (además elimina subconsulta correlacionada `COUNT(*)` en `get_my_groups()`).
-- 4) Endurece restricciones CHECK en `plan_portions` (versículos solo en 1 capítulo, book_code válido).
-- 5) Optimiza `get_group_pastoral_summary` y `get_groups_pastoral_summary` con ventana de 30 días,
--    `LATERAL` por índice para `last_reading_date`, deduplicación por usuario y desempate `p.id`.
-- 6) Reescribe `save_plan_with_schedule` en modo set-based: evita secuestro entre planes,
--    preserva UUIDs de porciones movidas entre días y soporta borradores de 0 días.

-- ----------------------------------------------------------------------------
-- 1. Fijar search_path en trigger de updated_at
-- ----------------------------------------------------------------------------
create or replace function public.set_updated_at_timestamp()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ----------------------------------------------------------------------------
-- 2. Normalizar y validar formato de `groups.invite_code`
-- ----------------------------------------------------------------------------
update public.groups
set invite_code = case
  when char_length(regexp_replace(upper(trim(invite_code)), '[^A-Z0-9]', '', 'g')) between 4 and 12
    then regexp_replace(upper(trim(invite_code)), '[^A-Z0-9]', '', 'g')
  else upper(substring(replace(gen_random_uuid()::text, '-', ''), 1, 6))
end
where invite_code !~ '^[A-Z0-9]{4,12}$';

alter table public.groups
  drop constraint if exists chk_groups_invite_code_format;

alter table public.groups
  add constraint chk_groups_invite_code_format
  check (invite_code ~ '^[A-Z0-9]{4,12}$');

-- ----------------------------------------------------------------------------
-- 3. Revocar visibilidad a ex-líderes degradados y optimizar `get_my_groups()`
-- ----------------------------------------------------------------------------
drop policy if exists "Miembros y líderes ven sus grupos" on public.groups;
create policy "Miembros y líderes ven sus grupos"
  on public.groups for select
  using (
    (leader_id = auth.uid() and public.is_leader_or_admin())
    or public.is_admin()
    or public.is_member_of_group(id)
  );

create or replace function public.get_my_groups()
returns table (
  id uuid,
  name text,
  description text,
  leader_id uuid,
  leader_name text,
  invite_code text,
  active_plan_id uuid,
  active_plan_title text,
  member_count bigint,
  is_leader boolean,
  joined_at timestamptz,
  created_at timestamptz
)
language plpgsql
security definer set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_can_lead boolean;
begin
  if v_user_id is null then
    raise exception 'No autenticado';
  end if;

  v_can_lead := public.is_leader_or_admin();

  return query
  with visible_groups as (
    select
      g.id,
      g.name,
      g.description,
      g.leader_id,
      g.invite_code,
      g.active_plan_id,
      (g.leader_id = v_user_id and v_can_lead) as is_leader,
      my_gm.joined_at,
      g.created_at
    from public.groups g
    left join public.group_members my_gm
      on my_gm.group_id = g.id and my_gm.user_id = v_user_id
    where (g.leader_id = v_user_id and v_can_lead)
       or my_gm.user_id is not null
  ),
  member_counts as (
    select
      gm.group_id,
      count(*) as cnt
    from public.group_members gm
    join visible_groups vg on vg.id = gm.group_id
    group by gm.group_id
  )
  select
    vg.id,
    vg.name,
    vg.description,
    vg.leader_id,
    coalesce(nullif(trim(lp.full_name), ''), 'Líder del grupo') as leader_name,
    vg.invite_code,
    vg.active_plan_id,
    rp.title as active_plan_title,
    coalesce(mc.cnt, 0) as member_count,
    vg.is_leader,
    vg.joined_at,
    vg.created_at
  from visible_groups vg
  left join public.profiles lp on lp.id = vg.leader_id
  left join public.reading_plans rp on rp.id = vg.active_plan_id
  left join member_counts mc on mc.group_id = vg.id
  order by vg.is_leader desc, vg.created_at desc, vg.id asc;
end;
$$;

-- ----------------------------------------------------------------------------
-- 4. Restricciones de integridad en `plan_portions`
-- ----------------------------------------------------------------------------
update public.plan_portions
set start_verse = null, end_verse = null
where start_chapter <> end_chapter
  and (start_verse is not null or end_verse is not null);

alter table public.plan_portions
  drop constraint if exists chk_plan_portions_verses_valid;

alter table public.plan_portions
  add constraint chk_plan_portions_verses_valid
  check (
    (start_verse is null and end_verse is null)
    or (
      start_chapter = end_chapter
      and start_verse is not null
      and start_verse > 0
      and (end_verse is null or end_verse >= start_verse)
    )
  );

alter table public.plan_portions
  drop constraint if exists chk_plan_portions_book_code_valid;

alter table public.plan_portions
  add constraint chk_plan_portions_book_code_valid
  check (char_length(trim(book_code)) >= 3);

-- ----------------------------------------------------------------------------
-- 5. RPCs Pastorales optimizadas (ventana 30d + LATERAL + desempate p.id)
-- ----------------------------------------------------------------------------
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
  uses_free_reading boolean
)
language plpgsql
security definer set search_path = public
as $$
declare
  v_is_authorized boolean;
  v_ref_date date := coalesce(p_reference_date, current_date);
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
  )
  select
    p.id as user_id,
    p.full_name,
    p.email,
    tm.joined_at,
    coalesce(rs.chapters_last_7_days, 0) as chapters_last_7_days,
    coalesce(rs.chapters_last_30_days, 0) as chapters_last_30_days,
    coalesce(rs.active_days_last_7_days, 0) as active_days_last_7_days,
    lr.last_reading_date,
    ap.title as active_plan_title,
    coalesce(rs.uses_free_reading, false) as uses_free_reading
  from target_members tm
  join public.profiles p on p.id = tm.user_id
  left join recent_stats rs on rs.user_id = p.id
  left join active_plans ap on ap.user_id = p.id
  left join lateral (
    select dl.log_date as last_reading_date
    from public.daily_logs dl
    where dl.user_id = p.id
      and dl.log_date <= v_ref_date
    order by dl.log_date desc
    limit 1
  ) lr on true
  order by lr.last_reading_date desc nulls last, p.full_name asc, p.id asc;
end;
$$;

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
  uses_free_reading boolean
)
language plpgsql
security definer set search_path = public
as $$
declare
  v_ref_date date := coalesce(p_reference_date, current_date);
begin
  if auth.uid() is null or not public.is_leader_or_admin() then
    raise exception 'No autorizado para consultar el resumen pastoral';
  end if;

  if p_group_ids is null or cardinality(p_group_ids) = 0 then
    return;
  end if;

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
  last_readings as (
    select tu.user_id, lr.last_reading_date
    from target_users tu
    left join lateral (
      select dl.log_date as last_reading_date
      from public.daily_logs dl
      where dl.user_id = tu.user_id
        and dl.log_date <= v_ref_date
      order by dl.log_date desc
      limit 1
    ) lr on true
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
    lr.last_reading_date,
    ap.title as active_plan_title,
    coalesce(rs.uses_free_reading, false) as uses_free_reading
  from memberships m
  join public.profiles p on p.id = m.user_id
  left join recent_stats rs on rs.user_id = p.id
  left join last_readings lr on lr.user_id = p.id
  left join active_plans ap on ap.user_id = p.id
  order by m.group_id asc, lr.last_reading_date desc nulls last, p.full_name asc, p.id asc;
end;
$$;

-- ----------------------------------------------------------------------------
-- 6. RPC Transaccional Set-Based `save_plan_with_schedule`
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

  -- `reading_plans.total_days` tiene check (total_days > 0); para borradores vacíos usa 1.
  v_total_days := greatest(1, v_days_count);

  -- 1) Crear o actualizar encabezado del plan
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

  -- Si es borrador de 0 días, limpiar días existentes (cascade limpia porciones) y terminar
  if v_days_count = 0 then
    delete from public.plan_days where plan_id = v_plan_id;
    return v_plan_id;
  end if;

  -- 2) Desplazar temporalmente todos los day_number del plan para evitar colisiones UNIQUE
  select coalesce(max(day_number), 0) + 100000
  into v_offset
  from public.plan_days
  where plan_id = v_plan_id;

  update public.plan_days
  set day_number = day_number + v_offset
  where plan_id = v_plan_id;

  -- 3) Resolver días en bloque (actualizar los que pertenecen al plan, insertar nuevos)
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

  -- 4) Actualizar e insertar porciones en bloque (acotado estrictamente a v_plan_id)
  --    Al reasignar porciones ANTES de borrar días/porciones obsoletos, mover una porción
  --    entre días (incluso desde un día eliminado) conserva su UUID y `daily_logs.plan_portion_id`.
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

  -- 5) Eliminar únicamente las porciones y días que ya no pertenecen al plan
  delete from public.plan_portions
  where plan_day_id in (
      select id from public.plan_days where plan_id = v_plan_id
    )
    and not (id = any(v_retained_portion_ids));

  delete from public.plan_days
  where plan_id = v_plan_id
    and not (id = any(v_retained_day_ids));

  return v_plan_id;
end;
$$;

-- ----------------------------------------------------------------------------
-- 7. Permisos explícitos en funciones SECURITY DEFINER actualizadas
-- ----------------------------------------------------------------------------
revoke all on function public.get_my_groups() from public, anon;
revoke all on function public.get_group_pastoral_summary(uuid, date) from public, anon;
revoke all on function public.get_groups_pastoral_summary(uuid[], date) from public, anon;
revoke all on function public.save_plan_with_schedule(uuid, jsonb, jsonb) from public, anon;

grant execute on function public.get_my_groups() to authenticated;
grant execute on function public.get_group_pastoral_summary(uuid, date) to authenticated;
grant execute on function public.get_groups_pastoral_summary(uuid[], date) to authenticated;
grant execute on function public.save_plan_with_schedule(uuid, jsonb, jsonb) to authenticated;
