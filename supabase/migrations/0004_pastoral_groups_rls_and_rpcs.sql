-- ============================================================================
-- Reading Devo — 0004: Corrección RLS de Grupos y RPCs Pastorales (M06)
-- ============================================================================
-- 1) Elimina la recursión infinita (42P17) entre policies de groups y group_members.
-- 2) Añade get_my_groups() y regenerate_group_invite_code().
-- 3) Enriquecimiento seguro de get_group_pastoral_summary() y validaciones en join_group_by_code().
-- Privacidad inviolable: ninguna consulta accede a notas devocionales ni peticiones de oración.

-- 1. Helpers SECURITY DEFINER para romper recursión entre groups y group_members
create or replace function public.is_leader_or_admin()
returns boolean
language sql
stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role in ('leader', 'admin')
  );
$$;

create or replace function public.is_group_leader(p_group_id uuid)
returns boolean
language sql
stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.groups
    where id = p_group_id and leader_id = auth.uid()
  );
$$;

create or replace function public.is_member_of_group(p_group_id uuid)
returns boolean
language sql
stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.group_members
    where group_id = p_group_id and user_id = auth.uid()
  );
$$;

-- 2. Políticas RLS sin recursión para groups y group_members
drop policy if exists "Miembros y líderes ven sus grupos" on public.groups;
create policy "Miembros y líderes ven sus grupos"
  on public.groups for select
  using (
    leader_id = auth.uid()
    or public.is_admin()
    or public.is_member_of_group(id)
  );

drop policy if exists "Líderes y admins crean/gestionan sus grupos" on public.groups;
create policy "Líderes y admins crean/gestionan sus grupos"
  on public.groups for all
  using (leader_id = auth.uid() or public.is_admin())
  with check (
    (leader_id = auth.uid() and public.is_leader_or_admin())
    or public.is_admin()
  );

drop policy if exists "Ver membresías del grupo" on public.group_members;
create policy "Ver membresías del grupo"
  on public.group_members for select
  using (
    user_id = auth.uid()
    or public.is_admin()
    or public.is_group_leader(group_id)
  );

drop policy if exists "Usuario puede salir de un grupo o líder remover miembro" on public.group_members;
create policy "Usuario puede salir de un grupo o líder remover miembro"
  on public.group_members for delete
  using (
    user_id = auth.uid()
    or public.is_admin()
    or public.is_group_leader(group_id)
  );

-- 3. RPC: Unirse a un grupo mediante código de invitación (con validaciones extra)
create or replace function public.join_group_by_code(p_invite_code text)
returns uuid
language plpgsql
security definer set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_group_id uuid;
  v_leader_id uuid;
begin
  if v_user_id is null then
    raise exception 'Debes iniciar sesión para unirte a un grupo';
  end if;

  select id, leader_id into v_group_id, v_leader_id
  from public.groups
  where upper(invite_code) = upper(trim(coalesce(p_invite_code, '')));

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

-- 4. RPC: Listar los grupos del usuario autenticado (como líder o miembro)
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
begin
  if v_user_id is null then
    raise exception 'No autenticado';
  end if;

  return query
  select
    g.id,
    g.name,
    g.description,
    g.leader_id,
    coalesce(nullif(trim(lp.full_name), ''), 'Líder del grupo') as leader_name,
    g.invite_code,
    g.active_plan_id,
    rp.title as active_plan_title,
    (select count(*) from public.group_members gm_cnt where gm_cnt.group_id = g.id) as member_count,
    (g.leader_id = v_user_id) as is_leader,
    my_gm.joined_at,
    g.created_at
  from public.groups g
  left join public.profiles lp on lp.id = g.leader_id
  left join public.reading_plans rp on rp.id = g.active_plan_id
  left join public.group_members my_gm
    on my_gm.group_id = g.id and my_gm.user_id = v_user_id
  where g.leader_id = v_user_id
     or my_gm.user_id is not null
  order by (g.leader_id = v_user_id) desc, g.created_at desc;
end;
$$;

-- 5. RPC: Resumen pastoral enriquecido (solo avance cuantitativo; jamás notas privadas)
drop function if exists public.get_group_pastoral_summary(uuid);

create or replace function public.get_group_pastoral_summary(p_group_id uuid)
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
begin
  select exists (
    select 1 from public.groups g
    where g.id = p_group_id and g.leader_id = auth.uid()
  ) or exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.role = 'admin'
  ) into v_is_authorized;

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
      filter (where dl.id is not null and dl.log_date >= current_date - 6) as chapters_last_7_days,
    count(distinct (dl.log_date, dl.book_code, dl.chapter))
      filter (where dl.id is not null and dl.log_date >= current_date - 29) as chapters_last_30_days,
    count(distinct dl.log_date)
      filter (where dl.id is not null and dl.log_date >= current_date - 6) as active_days_last_7_days,
    max(dl.log_date) as last_reading_date,
    (
      select rp.title
      from public.user_reading_plans urp
      join public.reading_plans rp on rp.id = urp.plan_id
      where urp.user_id = p.id and urp.is_active = true
      order by urp.started_at desc
      limit 1
    ) as active_plan_title,
    coalesce(bool_or(dl.is_free_reading), false) as uses_free_reading
  from public.group_members gm
  join public.profiles p on p.id = gm.user_id
  left join public.daily_logs dl on dl.user_id = gm.user_id
  where gm.group_id = p_group_id
  group by p.id, p.full_name, p.email, gm.joined_at
  order by last_reading_date desc nulls last, p.full_name asc;
end;
$$;

-- 6. RPC: Regenerar código de invitación de un grupo (solo líder del grupo o admin)
create or replace function public.regenerate_group_invite_code(p_group_id uuid)
returns text
language plpgsql
security definer set search_path = public
as $$
declare
  v_is_authorized boolean;
  v_new_code text;
begin
  select exists (
    select 1 from public.groups g
    where g.id = p_group_id and g.leader_id = auth.uid()
  ) or exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.role = 'admin'
  ) into v_is_authorized;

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

grant execute on function public.join_group_by_code(text) to authenticated;
grant execute on function public.get_my_groups() to authenticated;
grant execute on function public.get_group_pastoral_summary(uuid) to authenticated;
grant execute on function public.regenerate_group_invite_code(uuid) to authenticated;
