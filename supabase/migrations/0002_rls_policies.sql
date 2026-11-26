-- ============================================================================
-- Reading Devo — 0002: Políticas de Seguridad a Nivel de Fila (RLS)
-- ============================================================================

alter table public.profiles enable row level security;
alter table public.reading_plans enable row level security;
alter table public.plan_days enable row level security;
alter table public.plan_portions enable row level security;
alter table public.user_reading_plans enable row level security;
alter table public.groups enable row level security;
alter table public.group_members enable row level security;
alter table public.daily_logs enable row level security;
alter table public.devotional_notes enable row level security;
alter table public.prayer_requests enable row level security;

-- Helper: verificar si el usuario autenticado es admin
create or replace function public.is_admin()
returns boolean
language sql
stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin'
  );
$$;

-- Helper: verificar si el usuario autenticado lidera algún grupo del usuario objetivo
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
  );
$$;

-- PROFILES
create policy "Usuarios ven su propio perfil"
  on public.profiles for select
  using (id = auth.uid() or public.is_admin() or public.is_leader_of(id));

create policy "Usuarios actualizan su propio perfil"
  on public.profiles for update
  using (id = auth.uid())
  with check (id = auth.uid());

-- READING PLANS (Catálogo dinámico)
create policy "Todos leen planes publicados"
  on public.reading_plans for select
  using (is_published = true or author_id = auth.uid() or public.is_admin());

create policy "Admins gestionan planes"
  on public.reading_plans for all
  using (public.is_admin())
  with check (public.is_admin());

create policy "Lectura de días de planes visibles"
  on public.plan_days for select
  using (
    exists (
      select 1 from public.reading_plans rp
      where rp.id = plan_id and (rp.is_published = true or rp.author_id = auth.uid() or public.is_admin())
    )
  );

create policy "Admins gestionan días de planes"
  on public.plan_days for all
  using (public.is_admin())
  with check (public.is_admin());

create policy "Lectura de porciones visibles"
  on public.plan_portions for select
  using (
    exists (
      select 1 from public.plan_days pd
      join public.reading_plans rp on rp.id = pd.plan_id
      where pd.id = plan_day_id and (rp.is_published = true or rp.author_id = auth.uid() or public.is_admin())
    )
  );

create policy "Admins gestionan porciones"
  on public.plan_portions for all
  using (public.is_admin())
  with check (public.is_admin());

-- USER READING PLANS
create policy "Usuario gestiona sus inscripciones a planes"
  on public.user_reading_plans for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy "Líder/Admin ve planes activos de sus miembros"
  on public.user_reading_plans for select
  using (public.is_admin() or public.is_leader_of(user_id));

-- GROUPS & GROUP MEMBERS
create policy "Miembros y líderes ven sus grupos"
  on public.groups for select
  using (
    leader_id = auth.uid()
    or public.is_admin()
    or exists (
      select 1 from public.group_members gm
      where gm.group_id = id and gm.user_id = auth.uid()
    )
  );

create policy "Líderes y admins crean/gestionan sus grupos"
  on public.groups for all
  using (leader_id = auth.uid() or public.is_admin())
  with check (
    (leader_id = auth.uid() and exists (select 1 from public.profiles where id = auth.uid() and role in ('leader', 'admin')))
    or public.is_admin()
  );

create policy "Ver membresías del grupo"
  on public.group_members for select
  using (
    user_id = auth.uid()
    or public.is_admin()
    or exists (select 1 from public.groups g where g.id = group_id and g.leader_id = auth.uid())
  );

create policy "Usuario puede salir de un grupo o líder remover miembro"
  on public.group_members for delete
  using (
    user_id = auth.uid()
    or public.is_admin()
    or exists (select 1 from public.groups g where g.id = group_id and g.leader_id = auth.uid())
  );

-- DAILY LOGS (Avance cuantitativo: visible para el usuario y su líder/admin)
create policy "Usuario gestiona su propio registro de lectura"
  on public.daily_logs for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy "Líder y admin consultan avance cuantitativo de miembros"
  on public.daily_logs for select
  using (public.is_admin() or public.is_leader_of(user_id));

-- DEVOTIONAL NOTES (Privacidad inviolable: SOLO el propio usuario)
create policy "Notas devocionales son 100% privadas"
  on public.devotional_notes for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- PRAYER REQUESTS (Privacidad inviolable: SOLO el propio usuario)
create policy "Peticiones de oración son 100% privadas"
  on public.prayer_requests for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());
