-- ============================================================================
-- Reading Devo — 0001: Esquema Inicial de Base de Datos (PostgreSQL / Supabase)
-- ============================================================================

create extension if not exists "pgcrypto";

-- 1. Tipos enumerados
do $$ begin
  create type public.user_role as enum ('user', 'leader', 'admin');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.plan_category as enum (
    'yearly',
    'chronological',
    'thematic',
    'book_study',
    'seasonal',
    'church'
  );
exception when duplicate_object then null; end $$;

-- 2. Perfiles de usuario (vinculado a auth.users)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  full_name text not null default '',
  avatar_url text,
  role public.user_role not null default 'user',
  preferred_translation text not null default 'RVR1960',
  daily_reminder_time time,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Trigger automático al registrar un usuario en Supabase Auth
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data->>'full_name', '')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- 3. Catálogo Dinámico de Planes de Lectura
create table if not exists public.reading_plans (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text not null default '',
  category public.plan_category not null default 'thematic',
  total_days integer not null check (total_days > 0),
  cover_image_url text,
  is_published boolean not null default false,
  is_official boolean not null default true,
  author_id uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.plan_days (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references public.reading_plans(id) on delete cascade,
  day_number integer not null check (day_number > 0),
  devotional_title text,
  devotional_text text,
  memory_verse text,
  unique (plan_id, day_number)
);

create table if not exists public.plan_portions (
  id uuid primary key default gen_random_uuid(),
  plan_day_id uuid not null references public.plan_days(id) on delete cascade,
  book_code text not null, -- GEN, EXO, PSA, MAT, etc.
  start_chapter integer not null check (start_chapter > 0),
  end_chapter integer not null check (end_chapter >= start_chapter),
  start_verse integer,
  end_verse integer
);

create table if not exists public.user_reading_plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  plan_id uuid not null references public.reading_plans(id) on delete cascade,
  started_at date not null default current_date,
  current_day integer not null default 1,
  is_active boolean not null default true,
  completed_at timestamptz,
  unique (user_id, plan_id)
);

-- 4. Grupos / Células de Discipulado Pastoral
create table if not exists public.groups (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text,
  leader_id uuid not null references public.profiles(id) on delete cascade,
  invite_code text not null unique default upper(substring(replace(gen_random_uuid()::text, '-', ''), 1, 6)),
  active_plan_id uuid references public.reading_plans(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.group_members (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  joined_at timestamptz not null default now(),
  unique (group_id, user_id)
);

-- 5. Registro Diario Unificado (Con Plan + Lectura Libre sin Plan)
create table if not exists public.daily_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  plan_id uuid references public.reading_plans(id) on delete set null,
  plan_portion_id uuid references public.plan_portions(id) on delete set null,
  book_code text not null,
  chapter integer not null check (chapter > 0),
  log_date date not null default current_date,
  is_free_reading boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_daily_logs_user_date on public.daily_logs (user_id, log_date desc);
create index if not exists idx_daily_logs_user_book on public.daily_logs (user_id, book_code, chapter);

-- 6. Diario Devocional Privado (Método SOAP)
create table if not exists public.devotional_notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  note_date date not null default current_date,
  book_code text,
  chapter integer,
  scripture text,
  observation text,
  application text,
  prayer text,
  tags text[] not null default '{}',
  is_favorite boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_devotional_notes_user_date on public.devotional_notes (user_id, note_date desc);

-- 7. Cuaderno de Peticiones de Oración Privado
create table if not exists public.prayer_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  details text,
  linked_passage text,
  is_answered boolean not null default false,
  answered_at timestamptz,
  testimony text,
  created_at timestamptz not null default now()
);

-- 8. Función RPC: Unirse a un grupo mediante código de invitación
create or replace function public.join_group_by_code(p_invite_code text)
returns uuid
language plpgsql
security definer set search_path = public
as $$
declare
  v_group_id uuid;
begin
  select id into v_group_id
  from public.groups
  where upper(invite_code) = upper(trim(p_invite_code));

  if v_group_id is null then
    raise exception 'Código de invitación inválido';
  end if;

  insert into public.group_members (group_id, user_id)
  values (v_group_id, auth.uid())
  on conflict (group_id, user_id) do nothing;

  return v_group_id;
end;
$$;

-- 9. Función RPC: Resumen Pastoral de Grupo (solo avance cuantitativo, nunca notas privadas)
create or replace function public.get_group_pastoral_summary(p_group_id uuid)
returns table (
  user_id uuid,
  full_name text,
  chapters_last_7_days bigint,
  chapters_last_30_days bigint,
  active_days_last_7_days bigint,
  last_reading_date date,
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
    count(dl.id) filter (where dl.log_date >= current_date - interval '7 days') as chapters_last_7_days,
    count(dl.id) filter (where dl.log_date >= current_date - interval '30 days') as chapters_last_30_days,
    count(distinct dl.log_date) filter (where dl.log_date >= current_date - interval '7 days') as active_days_last_7_days,
    max(dl.log_date) as last_reading_date,
    coalesce(bool_or(dl.is_free_reading), false) as uses_free_reading
  from public.group_members gm
  join public.profiles p on p.id = gm.user_id
  left join public.daily_logs dl on dl.user_id = gm.user_id
  where gm.group_id = p_group_id
  group by p.id, p.full_name
  order by last_reading_date desc nulls last, p.full_name asc;
end;
$$;
