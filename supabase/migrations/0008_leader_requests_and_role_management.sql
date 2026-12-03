-- ============================================================================
-- Reading Devo — 0008: Solicitudes de Rol de Líder y Gestión de Roles (Admin)
-- ============================================================================
-- 1) Tabla `public.leader_requests` con índice único parcial (máximo 1 solicitud `pending` por usuario).
-- 2) Políticas RLS de lectura segura (solo dueño o admin); escrituras solo vía RPCs SECURITY DEFINER.
-- 3) RPCs para móvil (`request_leader_role`, `cancel_my_leader_request`) y panel web admin
--    (`review_leader_request`, `admin_list_leader_requests`, `admin_list_users_for_role_management`,
--    `admin_set_user_role`).
-- Privacidad inviolable: nunca consulta `devotional_notes` ni `prayer_requests`.
-- Seguridad RBAC: el rol `admin` jamás puede otorgarse ni revocarse desde la UI.

-- ----------------------------------------------------------------------------
-- 1. Tabla `public.leader_requests`
-- ----------------------------------------------------------------------------
create table if not exists public.leader_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'rejected', 'cancelled')),
  reason text check (reason is null or char_length(reason) <= 300),
  review_note text check (review_note is null or char_length(review_note) <= 300),
  reviewed_by uuid references public.profiles(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists idx_leader_requests_one_pending_per_user
  on public.leader_requests (user_id)
  where status = 'pending';

create index if not exists idx_leader_requests_status_created_at
  on public.leader_requests (status, created_at desc);

create index if not exists idx_leader_requests_user_created_at
  on public.leader_requests (user_id, created_at desc);

drop trigger if exists trg_leader_requests_set_updated_at on public.leader_requests;
create trigger trg_leader_requests_set_updated_at
  before update on public.leader_requests
  for each row execute procedure public.set_updated_at_timestamp();

-- ----------------------------------------------------------------------------
-- 2. RLS en `public.leader_requests` (solo SELECT directo; mutaciones vía RPC)
-- ----------------------------------------------------------------------------
alter table public.leader_requests enable row level security;

drop policy if exists "Usuario o admin ven solicitudes de líder" on public.leader_requests;
create policy "Usuario o admin ven solicitudes de líder"
  on public.leader_requests for select
  using (user_id = auth.uid() or public.is_admin());

-- ----------------------------------------------------------------------------
-- 3. RPCs para el usuario (App Móvil)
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

  insert into public.leader_requests (user_id, status, reason)
  values (v_user_id, 'pending', v_clean_reason)
  returning * into v_created;

  return v_created;
end;
$$;

create or replace function public.cancel_my_leader_request(p_request_id uuid default null)
returns boolean
language plpgsql
security definer set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_updated integer;
begin
  if v_user_id is null then
    raise exception 'No autenticado';
  end if;

  update public.leader_requests
  set status = 'cancelled', updated_at = now()
  where user_id = v_user_id
    and status = 'pending'
    and (p_request_id is null or id = p_request_id);

  get diagnostics v_updated = row_count;
  return v_updated > 0;
end;
$$;

-- ----------------------------------------------------------------------------
-- 4. RPCs para administradores (Panel Web Admin)
-- ----------------------------------------------------------------------------
create or replace function public.review_leader_request(
  p_request_id uuid,
  p_decision text,
  p_review_note text default null
)
returns public.leader_requests
language plpgsql
security definer set search_path = public
as $$
declare
  v_admin_id uuid := auth.uid();
  v_req public.leader_requests;
  v_clean_note text;
begin
  if v_admin_id is null or not public.is_admin() then
    raise exception 'Solo administradores pueden revisar solicitudes de líder'
      using errcode = '42501';
  end if;

  if p_decision not in ('approved', 'rejected') then
    raise exception 'Decisión inválida: debe ser approved o rejected';
  end if;

  select * into v_req
  from public.leader_requests
  where id = p_request_id and status = 'pending'
  for update;

  if not found then
    raise exception 'La solicitud no existe o ya fue procesada';
  end if;

  v_clean_note := nullif(trim(coalesce(p_review_note, '')), '');
  if v_clean_note is not null and char_length(v_clean_note) > 300 then
    v_clean_note := left(v_clean_note, 300);
  end if;

  update public.leader_requests
  set
    status = p_decision,
    review_note = v_clean_note,
    reviewed_by = v_admin_id,
    reviewed_at = now(),
    updated_at = now()
  where id = v_req.id
  returning * into v_req;

  if p_decision = 'approved' then
    update public.profiles
    set role = 'leader', updated_at = now()
    where id = v_req.user_id
      and role = 'user';
  end if;

  return v_req;
end;
$$;

drop function if exists public.admin_list_leader_requests(text);

create or replace function public.admin_list_leader_requests(p_status text default null)
returns table (
  id uuid,
  user_id uuid,
  full_name text,
  email text,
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

create or replace function public.admin_list_users_for_role_management(p_search text default null)
returns table (
  user_id uuid,
  full_name text,
  email text,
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

create or replace function public.admin_set_user_role(
  p_target_user_id uuid,
  p_new_role public.user_role
)
returns public.profiles
language plpgsql
security definer set search_path = public
as $$
declare
  v_admin_id uuid := auth.uid();
  v_updated public.profiles;
begin
  if v_admin_id is null or not public.is_admin() then
    raise exception 'Solo administradores pueden modificar roles de usuario'
      using errcode = '42501';
  end if;

  if p_new_role not in ('user', 'leader') then
    raise exception 'Solo se permite asignar el rol de miembro (user) o líder (leader)';
  end if;

  if p_target_user_id = v_admin_id then
    raise exception 'No puedes modificar tu propio rol desde esta pantalla';
  end if;

  update public.profiles
  set role = p_new_role, updated_at = now()
  where id = p_target_user_id
    and role in ('user', 'leader')
  returning * into v_updated;

  if not found then
    raise exception 'No se encontró el usuario o tiene un rol administrador protegido';
  end if;

  if p_new_role = 'leader' then
    update public.leader_requests
    set
      status = 'approved',
      reviewed_by = v_admin_id,
      reviewed_at = now(),
      updated_at = now()
    where user_id = p_target_user_id
      and status = 'pending';
  end if;

  return v_updated;
end;
$$;

-- ----------------------------------------------------------------------------
-- 5. Permisos explícitos en funciones SECURITY DEFINER
-- ----------------------------------------------------------------------------
revoke all on function public.request_leader_role(text) from public, anon;
revoke all on function public.cancel_my_leader_request(uuid) from public, anon;
revoke all on function public.review_leader_request(uuid, text, text) from public, anon;
revoke all on function public.admin_list_leader_requests(text) from public, anon;
revoke all on function public.admin_list_users_for_role_management(text) from public, anon;
revoke all on function public.admin_set_user_role(uuid, public.user_role) from public, anon;

grant execute on function public.request_leader_role(text) to authenticated;
grant execute on function public.cancel_my_leader_request(uuid) to authenticated;
grant execute on function public.review_leader_request(uuid, text, text) to authenticated;
grant execute on function public.admin_list_leader_requests(text) to authenticated;
grant execute on function public.admin_list_users_for_role_management(text) to authenticated;
grant execute on function public.admin_set_user_role(uuid, public.user_role) to authenticated;
