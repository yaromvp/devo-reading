-- ============================================================================
-- Reading Devo — 0006: Seguridad RLS, Índices FK, Integridad y RPCs Atómicas
-- ============================================================================
-- 1) Bloquea escalación de privilegios en `public.profiles` (impide cambiar `role` o `email`).
-- 2) Triggers automáticos de `updated_at` en `profiles`, `reading_plans` y `devotional_notes`.
-- 3) Endurece permisos de funciones SECURITY DEFINER (revoca PUBLIC/anon) y líderes degradados.
-- 4) Agrega índices faltantes en llaves foráneas calientes y restricciones CHECK.
-- 5) Mejora `join_group_by_code` (sargable) y `get_group_pastoral_summary` (fecha local + cota superior).
-- 6) Agrega `get_groups_pastoral_summary` (batch sin N+1) y `save_plan_with_schedule` (transaccional).

-- ----------------------------------------------------------------------------
-- 1. Protección contra escalación de privilegios en `public.profiles`
-- ----------------------------------------------------------------------------
create or replace function public.prevent_profile_role_escalation()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  -- Permite cambios de mantenimiento (service_role / postgres donde auth.uid() es null) o admins.
  if auth.uid() is not null and not public.is_admin() then
    if new.role is distinct from old.role then
      raise exception 'No autorizado para modificar el rol del perfil'
        using errcode = '42501';
    end if;

    if new.email is distinct from old.email then
      raise exception 'No autorizado para modificar el correo del perfil directamente'
        using errcode = '42501';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_prevent_profile_role_escalation on public.profiles;
create trigger trg_prevent_profile_role_escalation
  before update on public.profiles
  for each row execute procedure public.prevent_profile_role_escalation();

-- ----------------------------------------------------------------------------
-- 2. Triggers automáticos para `updated_at`
-- ----------------------------------------------------------------------------
create or replace function public.set_updated_at_timestamp()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_profiles_set_updated_at on public.profiles;
create trigger trg_profiles_set_updated_at
  before update on public.profiles
  for each row execute procedure public.set_updated_at_timestamp();

drop trigger if exists trg_reading_plans_set_updated_at on public.reading_plans;
create trigger trg_reading_plans_set_updated_at
  before update on public.reading_plans
  for each row execute procedure public.set_updated_at_timestamp();

drop trigger if exists trg_devotional_notes_set_updated_at on public.devotional_notes;
create trigger trg_devotional_notes_set_updated_at
  before update on public.devotional_notes
  for each row execute procedure public.set_updated_at_timestamp();

-- ----------------------------------------------------------------------------
-- 3. Endurecimiento de helpers y políticas RLS para líderes degradados
-- ----------------------------------------------------------------------------
create or replace function public.is_group_leader(p_group_id uuid)
returns boolean
language sql
stable security definer set search_path = public
as $$
  select exists (
    select 1
    from public.groups g
    where g.id = p_group_id
      and g.leader_id = auth.uid()
      and public.is_leader_or_admin()
  );
$$;

create or replace function public.is_leader_of(target_user_id uuid)
returns boolean
language sql
stable security definer set search_path = public
as $$
  select exists (
    select 1
    from public.groups g
    join public.group_members gm on gm.group_id = g.id
    where g.leader_id = auth.uid()
      and gm.user_id = target_user_id
      and public.is_leader_or_admin()
  );
$$;

drop policy if exists "Líderes y admins crean/gestionan sus grupos" on public.groups;
create policy "Líderes y admins crean/gestionan sus grupos"
  on public.groups for all
  using (
    (leader_id = auth.uid() and public.is_leader_or_admin())
    or public.is_admin()
  )
  with check (
    (leader_id = auth.uid() and public.is_leader_or_admin())
    or public.is_admin()
  );

-- ----------------------------------------------------------------------------
-- 4. Índices en llaves foráneas calientes y restricciones CHECK de integridad
-- ----------------------------------------------------------------------------
create index if not exists idx_plan_portions_plan_day_id
  on public.plan_portions (plan_day_id);

create index if not exists idx_group_members_user_id
  on public.group_members (user_id);

create index if not exists idx_groups_leader_id
  on public.groups (leader_id);

create index if not exists idx_user_reading_plans_plan_id
  on public.user_reading_plans (plan_id);

create index if not exists idx_daily_logs_plan_id
  on public.daily_logs (plan_id)
  where plan_id is not null;

create index if not exists idx_daily_logs_plan_portion_id
  on public.daily_logs (plan_portion_id)
  where plan_portion_id is not null;

do $$ begin
  alter table public.plan_portions
    add constraint chk_plan_portions_verses_valid
    check (
      (start_verse is null and end_verse is null)
      or (
        start_verse is not null
        and start_verse > 0
        and (end_verse is null or end_verse >= start_verse)
      )
    );
exception when duplicate_object then null; end $$;

do $$ begin
  alter table public.user_reading_plans
    add constraint chk_user_reading_plans_current_day_positive
    check (current_day > 0);
exception when duplicate_object then null; end $$;

do $$ begin
  alter table public.devotional_notes
    add constraint chk_devotional_notes_chapter_positive
    check (chapter is null or chapter > 0);
exception when duplicate_object then null; end $$;

-- ----------------------------------------------------------------------------
-- 5. RPC `join_group_by_code` sargable (aprovecha índice UNIQUE en invite_code)
-- ----------------------------------------------------------------------------
create or replace function public.join_group_by_code(p_invite_code text)
returns uuid
language plpgsql
security definer set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_clean_code text;
  v_group_id uuid;
  v_leader_id uuid;
begin
  if v_user_id is null then
    raise exception 'Debes iniciar sesión para unirte a un grupo';
  end if;

  v_clean_code := regexp_replace(upper(trim(coalesce(p_invite_code, ''))), '[^A-Z0-9]', '', 'g');

  if v_clean_code = '' then
    raise exception 'Código de invitación inválido';
  end if;

  select id, leader_id into v_group_id, v_leader_id
  from public.groups
  where invite_code = v_clean_code;

  if v_group_id is null then
    raise exception 'Código de invitación inválido';
  end if;

  if v_leader_id = v_user_id then
    raise exception 'Ya eres el líder de este grupo';
  end if;

  insert into public.group_members (group_id, user_id)
  values (v_group_id, v_user_id)
  on conflict (group_id, user_id) do nothing;

  return v_group_id;
end;
$$;

-- ----------------------------------------------------------------------------
-- 6. RPCs Pastorales con fecha local de referencia, cota superior y soporte batch
-- ----------------------------------------------------------------------------
drop function if exists public.get_group_pastoral_summary(uuid);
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
  select
    p.id as user_id,
    p.full_name,
    p.email,
    gm.joined_at,
    count(distinct (dl.log_date, dl.book_code, dl.chapter))
      filter (
        where dl.id is not null
          and dl.log_date >= v_ref_date - 6
          and dl.log_date <= v_ref_date
      ) as chapters_last_7_days,
    count(distinct (dl.log_date, dl.book_code, dl.chapter))
      filter (
        where dl.id is not null
          and dl.log_date >= v_ref_date - 29
          and dl.log_date <= v_ref_date
      ) as chapters_last_30_days,
    count(distinct dl.log_date)
      filter (
        where dl.id is not null
          and dl.log_date >= v_ref_date - 6
          and dl.log_date <= v_ref_date
      ) as active_days_last_7_days,
    max(dl.log_date) filter (where dl.log_date <= v_ref_date) as last_reading_date,
    (
      select rp.title
      from public.user_reading_plans urp
      join public.reading_plans rp on rp.id = urp.plan_id
      where urp.user_id = p.id and urp.is_active = true
      order by urp.started_at desc
      limit 1
    ) as active_plan_title,
    coalesce(
      bool_or(dl.is_free_reading)
        filter (where dl.log_date >= v_ref_date - 29 and dl.log_date <= v_ref_date),
      false
    ) as uses_free_reading
  from public.group_members gm
  join public.profiles p on p.id = gm.user_id
  left join public.daily_logs dl
    on dl.user_id = gm.user_id
   and dl.log_date <= v_ref_date
  where gm.group_id = p_group_id
  group by p.id, p.full_name, p.email, gm.joined_at
  order by last_reading_date desc nulls last, p.full_name asc;
end;
$$;

-- RPC Batch para Dashboard Pastoral (reemplaza 1 + N llamadas desde apps/admin)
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
  active_plans as (
    select distinct on (urp.user_id)
      urp.user_id,
      rp.title
    from public.user_reading_plans urp
    join public.reading_plans rp on rp.id = urp.plan_id
    where urp.is_active = true
      and urp.user_id in (
        select gm_sub.user_id
        from public.group_members gm_sub
        join allowed_groups ag_sub on ag_sub.id = gm_sub.group_id
      )
    order by urp.user_id, urp.started_at desc
  )
  select
    gm.group_id,
    p.id as user_id,
    p.full_name,
    p.email,
    gm.joined_at,
    count(distinct (dl.log_date, dl.book_code, dl.chapter))
      filter (
        where dl.id is not null
          and dl.log_date >= v_ref_date - 6
          and dl.log_date <= v_ref_date
      ) as chapters_last_7_days,
    count(distinct (dl.log_date, dl.book_code, dl.chapter))
      filter (
        where dl.id is not null
          and dl.log_date >= v_ref_date - 29
          and dl.log_date <= v_ref_date
      ) as chapters_last_30_days,
    count(distinct dl.log_date)
      filter (
        where dl.id is not null
          and dl.log_date >= v_ref_date - 6
          and dl.log_date <= v_ref_date
      ) as active_days_last_7_days,
    max(dl.log_date) filter (where dl.log_date <= v_ref_date) as last_reading_date,
    ap.title as active_plan_title,
    coalesce(
      bool_or(dl.is_free_reading)
        filter (where dl.log_date >= v_ref_date - 29 and dl.log_date <= v_ref_date),
      false
    ) as uses_free_reading
  from allowed_groups ag
  join public.group_members gm on gm.group_id = ag.id
  join public.profiles p on p.id = gm.user_id
  left join active_plans ap on ap.user_id = p.id
  left join public.daily_logs dl
    on dl.user_id = gm.user_id
   and dl.log_date <= v_ref_date
  group by gm.group_id, p.id, p.full_name, p.email, gm.joined_at, ap.title
  order by gm.group_id, last_reading_date desc nulls last, p.full_name asc;
end;
$$;

-- Actualizar `regenerate_group_invite_code` para exigir rol activo de líder/admin
create or replace function public.regenerate_group_invite_code(p_group_id uuid)
returns text
language plpgsql
security definer set search_path = public
as $$
declare
  v_is_authorized boolean;
  v_new_code text;
begin
  select (
    exists (
      select 1 from public.groups g
      where g.id = p_group_id and g.leader_id = auth.uid()
    ) and public.is_leader_or_admin()
  ) or public.is_admin()
  into v_is_authorized;

  if not v_is_authorized then
    raise exception 'No autorizado para regenerar el código de este grupo';
  end if;

  loop
    v_new_code := upper(substring(replace(gen_random_uuid()::text, '-', ''), 1, 6));
    exit when not exists (select 1 from public.groups where invite_code = v_new_code);
  end loop;

  update public.groups
  set invite_code = v_new_code
  where id = p_group_id;

  return v_new_code;
end;
$$;

-- ----------------------------------------------------------------------------
-- 7. RPC Transaccional para Guardar Plan + Días + Porciones (CMS de Planes)
-- ----------------------------------------------------------------------------
-- Evita escrituras parciales, planes huérfanos y corrupción de `day_number` al fallar a mitad.
-- Preserva los IDs existentes de `plan_days` y `plan_portions` para mantener intacto el historial
-- de `daily_logs.plan_portion_id`.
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
  v_total_days integer;
  v_title text;
  v_description text;
  v_category public.plan_category;
  v_cover_image_url text;
  v_is_published boolean;
  v_is_official boolean;
  v_offset integer;
  v_day jsonb;
  v_portion jsonb;
  v_day_id uuid;
  v_day_num integer;
  v_portion_id uuid;
  v_kept_day_ids uuid[] := '{}';
  v_kept_portion_ids uuid[] := '{}';
  v_idx integer := 0;
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception 'Solo administradores pueden guardar planes de lectura'
      using errcode = '42501';
  end if;

  if p_days is null or jsonb_typeof(p_days) <> 'array' or jsonb_array_length(p_days) = 0 then
    raise exception 'El plan debe contener al menos un día de lectura';
  end if;

  v_total_days := jsonb_array_length(p_days);
  v_title := trim(coalesce(p_metadata->>'title', ''));
  v_description := trim(coalesce(p_metadata->>'description', ''));
  v_category := coalesce(nullif(trim(p_metadata->>'category'), ''), 'thematic')::public.plan_category;
  v_cover_image_url := nullif(trim(coalesce(p_metadata->>'cover_image_url', '')), '');
  v_is_published := coalesce((p_metadata->>'is_published')::boolean, false);
  v_is_official := coalesce((p_metadata->>'is_official')::boolean, true);

  if v_title = '' then
    raise exception 'El título del plan es obligatorio';
  end if;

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

  -- 2) Recolectar IDs de días existentes que permanecen en el borrador
  select coalesce(array_agg((d->>'id')::uuid), '{}')
  into v_kept_day_ids
  from jsonb_array_elements(p_days) as d
  where nullif(trim(coalesce(d->>'id', '')), '') is not null;

  -- Eliminar días que ya no están en el plan (cascade limpia sus porciones)
  delete from public.plan_days
  where plan_id = v_plan_id
    and not (id = any(v_kept_day_ids));

  -- Desplazar temporalmente los day_number existentes dentro de la transacción
  -- para evitar colisiones con unique(plan_id, day_number) al reordenar.
  select coalesce(max(day_number), 0) + 100000
  into v_offset
  from public.plan_days
  where plan_id = v_plan_id;

  update public.plan_days
  set day_number = day_number + v_offset
  where plan_id = v_plan_id;

  -- 3) Insertar / actualizar días y sus porciones en orden 1..N
  for v_day in select value from jsonb_array_elements(p_days)
  loop
    v_idx := v_idx + 1;
    v_day_num := v_idx;
    v_day_id := nullif(trim(coalesce(v_day->>'id', '')), '')::uuid;

    if v_day_id is not null then
      update public.plan_days
      set
        day_number = v_day_num,
        devotional_title = nullif(trim(coalesce(v_day->>'devotional_title', '')), ''),
        devotional_text = nullif(trim(coalesce(v_day->>'devotional_text', '')), ''),
        memory_verse = nullif(trim(coalesce(v_day->>'memory_verse', '')), '')
      where id = v_day_id and plan_id = v_plan_id;

      if not found then
        v_day_id := null;
      end if;
    end if;

    if v_day_id is null then
      insert into public.plan_days (
        plan_id,
        day_number,
        devotional_title,
        devotional_text,
        memory_verse
      )
      values (
        v_plan_id,
        v_day_num,
        nullif(trim(coalesce(v_day->>'devotional_title', '')), ''),
        nullif(trim(coalesce(v_day->>'devotional_text', '')), ''),
        nullif(trim(coalesce(v_day->>'memory_verse', '')), '')
      )
      returning id into v_day_id;
    end if;

    -- Recolectar IDs de porciones existentes que permanecen en este día
    v_kept_portion_ids := '{}';
    if jsonb_typeof(v_day->'portions') = 'array' then
      select coalesce(array_agg((p->>'id')::uuid), '{}')
      into v_kept_portion_ids
      from jsonb_array_elements(v_day->'portions') as p
      where nullif(trim(coalesce(p->>'id', '')), '') is not null;
    end if;

    delete from public.plan_portions
    where plan_day_id = v_day_id
      and not (id = any(v_kept_portion_ids));

    if jsonb_typeof(v_day->'portions') = 'array' then
      for v_portion in select value from jsonb_array_elements(v_day->'portions')
      loop
        v_portion_id := nullif(trim(coalesce(v_portion->>'id', '')), '')::uuid;

        if v_portion_id is not null then
          update public.plan_portions
          set
            plan_day_id = v_day_id,
            book_code = upper(trim(v_portion->>'book_code')),
            start_chapter = (v_portion->>'start_chapter')::integer,
            end_chapter = (v_portion->>'end_chapter')::integer,
            start_verse = nullif(trim(coalesce(v_portion->>'start_verse', '')), '')::integer,
            end_verse = nullif(trim(coalesce(v_portion->>'end_verse', '')), '')::integer
          where id = v_portion_id;

          if not found then
            v_portion_id := null;
          end if;
        end if;

        if v_portion_id is null then
          insert into public.plan_portions (
            plan_day_id,
            book_code,
            start_chapter,
            end_chapter,
            start_verse,
            end_verse
          )
          values (
            v_day_id,
            upper(trim(v_portion->>'book_code')),
            (v_portion->>'start_chapter')::integer,
            (v_portion->>'end_chapter')::integer,
            nullif(trim(coalesce(v_portion->>'start_verse', '')), '')::integer,
            nullif(trim(coalesce(v_portion->>'end_verse', '')), '')::integer
          );
        end if;
      end loop;
    end if;
  end loop;

  return v_plan_id;
end;
$$;

-- ----------------------------------------------------------------------------
-- 8. Revocar permisos implícitos de PUBLIC y anon en funciones SECURITY DEFINER
-- ----------------------------------------------------------------------------
revoke all on function public.prevent_profile_role_escalation() from public, anon;
revoke all on function public.is_admin() from public, anon;
revoke all on function public.is_leader_of(uuid) from public, anon;
revoke all on function public.is_leader_or_admin() from public, anon;
revoke all on function public.is_group_leader(uuid) from public, anon;
revoke all on function public.is_member_of_group(uuid) from public, anon;
revoke all on function public.join_group_by_code(text) from public, anon;
revoke all on function public.get_my_groups() from public, anon;
revoke all on function public.get_group_pastoral_summary(uuid, date) from public, anon;
revoke all on function public.get_groups_pastoral_summary(uuid[], date) from public, anon;
revoke all on function public.regenerate_group_invite_code(uuid) from public, anon;
revoke all on function public.save_plan_with_schedule(uuid, jsonb, jsonb) from public, anon;

grant execute on function public.is_admin() to authenticated;
grant execute on function public.is_leader_of(uuid) to authenticated;
grant execute on function public.is_leader_or_admin() to authenticated;
grant execute on function public.is_group_leader(uuid) to authenticated;
grant execute on function public.is_member_of_group(uuid) to authenticated;
grant execute on function public.join_group_by_code(text) to authenticated;
grant execute on function public.get_my_groups() to authenticated;
grant execute on function public.get_group_pastoral_summary(uuid, date) to authenticated;
grant execute on function public.get_groups_pastoral_summary(uuid[], date) to authenticated;
grant execute on function public.regenerate_group_invite_code(uuid) to authenticated;
grant execute on function public.save_plan_with_schedule(uuid, jsonb, jsonb) to authenticated;
