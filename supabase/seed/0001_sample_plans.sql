-- ============================================================================
-- Reading Devo — Seed 0001: Catálogo Inicial de Planes de Lectura (Idempotente)
-- ============================================================================

-- Plan 1: Proverbios en 31 Días (1 capítulo diario)
do $$
declare
  v_plan_id uuid;
  v_day_id uuid;
  i integer;
begin
  if exists (
    select 1 from public.reading_plans
    where title = 'Proverbios en 31 Días' and is_official = true
  ) then
    return;
  end if;

  insert into public.reading_plans (title, description, category, total_days, is_published, is_official)
  values (
    'Proverbios en 31 Días',
    'Un capítulo de sabiduría práctica cada día del mes. Ideal para crear el hábito devocional diario.',
    'book_study',
    31,
    true,
    true
  )
  returning id into v_plan_id;

  for i in 1..31 loop
    insert into public.plan_days (plan_id, day_number, devotional_title)
    values (v_plan_id, i, 'Día ' || i || ' — Sabiduría en Proverbios ' || i)
    returning id into v_day_id;

    insert into public.plan_portions (plan_day_id, book_code, start_chapter, end_chapter)
    values (v_day_id, 'PRO', i, i);
  end loop;
end $$;

-- Plan 2: Evangelio de Juan en 21 Días
do $$
declare
  v_plan_id uuid;
  v_day_id uuid;
  i integer;
begin
  if exists (
    select 1 from public.reading_plans
    where title = 'Conociendo a Jesús: Evangelio de Juan en 21 Días' and is_official = true
  ) then
    return;
  end if;

  insert into public.reading_plans (title, description, category, total_days, is_published, is_official)
  values (
    'Conociendo a Jesús: Evangelio de Juan en 21 Días',
    'Un recorrido profundo por la vida, señales y enseñanzas de Jesús en 3 semanas.',
    'thematic',
    21,
    true,
    true
  )
  returning id into v_plan_id;

  for i in 1..21 loop
    insert into public.plan_days (plan_id, day_number, devotional_title)
    values (v_plan_id, i, 'Día ' || i || ' — Juan ' || i)
    returning id into v_day_id;

    insert into public.plan_portions (plan_day_id, book_code, start_chapter, end_chapter)
    values (v_day_id, 'JHN', i, i);
  end loop;
end $$;
