import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { dirname, resolve } from 'node:path';
import test from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import type { DailyLog, PlanDayDraft, PlanMetadataDraft } from '@reading-devo/shared';

// Resuelve imports relativos sin extensión (.js compilados en .test-dist y .ts de @reading-devo/shared)
registerHooks({
  resolve(specifier, context, nextResolve) {
    try {
      return nextResolve(specifier, context);
    } catch (err) {
      if (context.parentURL && specifier.startsWith('.')) {
        const base = resolve(dirname(fileURLToPath(context.parentURL)), specifier);
        for (const ext of ['.js', '.ts']) {
          if (existsSync(base + ext)) {
            return nextResolve(pathToFileURL(base + ext).href, context);
          }
        }
      }
      throw err;
    }
  },
});

const { supabase } = await import('../lib/supabase');
const { savePlanWithSchedule, togglePlanPublished } = await import('../services/planCmsService');
const { createGroup, fetchMemberReadingDetail, fetchPastoralOverview } = await import(
  '../services/pastoralService'
);
const { fetchLeaderRequests, reviewLeaderRequest, setUserLeaderRole } = await import(
  '../services/leaderRequestsService'
);

type RpcCall = { fn: string; args: Record<string, unknown> };

function makeDraftMetadata(overrides: Partial<PlanMetadataDraft> = {}): PlanMetadataDraft {
  return {
    title: '  Evangelio de Marcos  ',
    description: '  Lectura guiada  ',
    category: 'thematic',
    cover_image_url: '   ',
    is_published: false,
    is_official: true,
    ...overrides,
  };
}

function makeDraftDay(dayNumber: number, overrides: Partial<PlanDayDraft> = {}): PlanDayDraft {
  return {
    tempId: `day-${dayNumber}`,
    day_number: dayNumber,
    devotional_title: '  Inicio  ',
    devotional_text: '   ',
    memory_verse: 'Marcos 1:1',
    portions: [
      {
        tempId: `por-${dayNumber}-1`,
        book_code: 'MRK',
        start_chapter: 1,
        end_chapter: 1,
        start_verse: 1,
        end_verse: 15,
      },
      {
        tempId: `por-${dayNumber}-2`,
        book_code: 'MRK',
        start_chapter: 2,
        end_chapter: 3,
        start_verse: null,
        end_verse: null,
      },
    ],
    ...overrides,
  };
}

test('planCmsService: savePlanWithSchedule envía payload normalizado a la RPC y permite borradores de 0 días', async (t) => {
  const rpcCalls: RpcCall[] = [];
  let fromCalls = 0;

  t.mock.method(supabase, 'from', () => {
    fromCalls += 1;
    throw new Error('No debe usar fallback no atómico por tabla');
  });

  t.mock.method(
    supabase,
    'rpc',
    ((fn: string, args: Record<string, unknown>) => {
      rpcCalls.push({ fn, args });
      return Promise.resolve({ data: 'plan-123', error: null });
    }) as unknown as typeof supabase.rpc
  );

  // 1. Plan con días desordenados y espacios opcionales
  const resWithDays = await savePlanWithSchedule({
    planId: null,
    authorId: 'admin-1',
    metadata: makeDraftMetadata(),
    days: [makeDraftDay(5)],
  });

  assert.equal(resWithDays.error, null);
  assert.equal(resWithDays.planId, 'plan-123');
  assert.equal(fromCalls, 0);
  assert.equal(rpcCalls.length, 1);
  assert.equal(rpcCalls[0].fn, 'save_plan_with_schedule');
  assert.deepEqual(rpcCalls[0].args.p_metadata, {
    title: 'Evangelio de Marcos',
    description: 'Lectura guiada',
    category: 'thematic',
    cover_image_url: null,
    is_published: false,
    is_official: true,
  });

  const sentDays = rpcCalls[0].args.p_days as Array<Record<string, unknown>>;
  assert.equal(sentDays.length, 1);
  assert.equal(sentDays[0].day_number, 1);
  assert.equal(sentDays[0].devotional_title, 'Inicio');
  assert.equal(sentDays[0].devotional_text, null);
  assert.deepEqual(sentDays[0].portions, [
    {
      id: null,
      book_code: 'MRK',
      start_chapter: 1,
      end_chapter: 1,
      start_verse: 1,
      end_verse: 15,
    },
    {
      id: null,
      book_code: 'MRK',
      start_chapter: 2,
      end_chapter: 3,
      start_verse: null,
      end_verse: null,
    },
  ]);

  // 2. Borrador no publicado de 0 días también pasa por la RPC atómica
  const resEmptyDraft = await savePlanWithSchedule({
    planId: 'plan-123',
    metadata: makeDraftMetadata({ is_published: false }),
    days: [],
  });

  assert.equal(resEmptyDraft.error, null);
  assert.equal(resEmptyDraft.planId, 'plan-123');
  assert.equal(fromCalls, 0);
  assert.equal(rpcCalls.length, 2);
  assert.deepEqual(rpcCalls[1].args.p_days, []);
});

test('planCmsService: savePlanWithSchedule informa migración faltante en PGRST202 y propaga errores internos sin fallback no atómico', async (t) => {
  let fromCalls = 0;
  t.mock.method(supabase, 'from', () => {
    fromCalls += 1;
    throw new Error('No debe intentar escrituras no atómicas');
  });

  let mode: 'pgrst202' | 'db_error' = 'pgrst202';
  t.mock.method(
    supabase,
    'rpc',
    (() => {
      if (mode === 'pgrst202') {
        return Promise.resolve({
          data: null,
          error: { code: 'PGRST202', message: 'Could not find the function in the schema cache' },
        });
      }
      return Promise.resolve({
        data: null,
        error: {
          code: 'P0001',
          message: 'Error en save_plan_with_schedule: violación de regla interna',
        },
      });
    }) as unknown as typeof supabase.rpc
  );

  const missingRes = await savePlanWithSchedule({
    planId: 'plan-1',
    metadata: makeDraftMetadata(),
    days: [makeDraftDay(1)],
  });
  assert.equal(missingRes.planId, 'plan-1');
  assert.match(missingRes.error ?? '', /migraciones SQL 0006\/0007/i);
  assert.equal(fromCalls, 0);

  // Un error de Postgres que menciona el nombre de la función NO se confunde con RPC ausente
  mode = 'db_error';
  const dbErrRes = await savePlanWithSchedule({
    planId: 'plan-1',
    metadata: makeDraftMetadata(),
    days: [makeDraftDay(1)],
  });
  assert.equal(dbErrRes.planId, 'plan-1');
  assert.equal(dbErrRes.error, 'Error en save_plan_with_schedule: violación de regla interna');
  assert.equal(fromCalls, 0);
});

test('planCmsService: togglePlanPublished rechaza publicar planes sin días o con días vacíos', async (t) => {
  let updateCalled = false;
  let mockDays: Array<{ id: string; day_number: number; plan_portions: Array<{ id: string }> }> =
    [];

  t.mock.method(
    supabase,
    'from',
    ((table: string) => {
      if (table === 'plan_days') {
        const builder = {
          select: () => builder,
          eq: () => builder,
          order: () => builder,
          returns: () => Promise.resolve({ data: mockDays, error: null }),
        };
        return builder;
      }
      if (table === 'reading_plans') {
        return {
          update: () => {
            updateCalled = true;
            return { eq: () => Promise.resolve({ error: null }) };
          },
        };
      }
      throw new Error(`Tabla inesperada: ${table}`);
    }) as unknown as typeof supabase.from
  );

  // 0 días
  const zeroRes = await togglePlanPublished('plan-empty', true);
  assert.match(zeroRes.error ?? '', /no tiene días configurados/i);
  assert.equal(updateCalled, false);

  // Día sin porciones
  mockDays = [{ id: 'd1', day_number: 1, plan_portions: [] }];
  const emptyDayRes = await togglePlanPublished('plan-empty-day', true);
  assert.match(emptyDayRes.error ?? '', /Día 1 no tiene porciones/i);
  assert.equal(updateCalled, false);
});

test('pastoralService: fetchPastoralOverview pagina get_groups_pastoral_summary más allá de 1,000 filas sin truncar', async (t) => {
  const rangesRequested: Array<[number, number]> = [];
  const totalMembers = 1250;

  t.mock.method(
    supabase,
    'from',
    ((table: string) => {
      assert.equal(table, 'groups');
      const builder = {
        select: () => builder,
        order: () =>
          Promise.resolve({
            data: [
              {
                id: 'group-1',
                name: 'Congregación Central',
                description: null,
                leader_id: 'admin-1',
                invite_code: 'ABCD12',
                active_plan_id: null,
                created_at: '2026-01-01T00:00:00Z',
                leader: { full_name: 'Pastor Juan' },
                active_plan: null,
                group_members: [{ count: totalMembers }],
              },
            ],
            error: null,
          }),
      };
      return builder;
    }) as unknown as typeof supabase.from
  );

  t.mock.method(
    supabase,
    'rpc',
    ((fn: string) => {
      assert.equal(fn, 'get_groups_pastoral_summary');
      return {
        range: (from: number, to: number) => {
          rangesRequested.push([from, to]);
          const endExclusive = Math.min(totalMembers, to + 1);
          const batch = [];
          for (let i = from; i < endExclusive; i++) {
            batch.push({
              group_id: 'group-1',
              user_id: `user-${i}`,
              full_name: `Miembro ${i}`,
              email: `user${i}@example.com`,
              joined_at: '2026-01-01T00:00:00Z',
              last_reading_date: '2026-12-03',
              chapters_last_7_days: 3,
              chapters_last_30_days: 12,
              active_plan_title: null,
              active_plan_current_day: null,
              active_plan_total_days: null,
            });
          }
          return Promise.resolve({ data: batch, error: null });
        },
      };
    }) as unknown as typeof supabase.rpc
  );

  const result = await fetchPastoralOverview('admin-1', 'admin', 'all');
  assert.equal(result.error, null);
  assert.deepEqual(rangesRequested, [
    [0, 999],
    [1000, 1999],
  ]);
  assert.equal(result.overview.totalUniqueMembers, totalMembers);
  assert.equal(result.groupMetrics[0].totalMembers, totalMembers);
  assert.equal('groups' in result, false);
});

test('pastoralService: fetchMemberReadingDetail pagina >1,000 daily_logs usando id como desempate final', async (t) => {
  const totalLogs = 1150;
  const orderCalls: Array<[string, boolean]> = [];
  const rangesRequested: Array<[number, number]> = [];

  t.mock.method(
    supabase,
    'from',
    ((table: string) => {
      if (table === 'daily_logs') {
        let currentRange: [number, number] = [0, 999];
        const builder = {
          select: () => builder,
          eq: () => builder,
          order: (col: string, opts?: { ascending?: boolean }) => {
            orderCalls.push([col, Boolean(opts?.ascending)]);
            return builder;
          },
          range: (from: number, to: number) => {
            currentRange = [from, to];
            rangesRequested.push([from, to]);
            return builder;
          },
          returns: () => {
            const [from, to] = currentRange;
            const endExclusive = Math.min(totalLogs, to + 1);
            const batch: DailyLog[] = [];
            for (let i = from; i < endExclusive; i++) {
              batch.push({
                id: `log-${String(i).padStart(4, '0')}`,
                user_id: 'member-1',
                plan_id: null,
                plan_portion_id: null,
                book_code: 'PSA',
                chapter: (i % 150) + 1,
                start_verse: null,
                end_verse: null,
                log_date: '2026-12-01',
                is_free_reading: true,
                created_at: '2026-12-01T12:00:00Z',
              });
            }
            return Promise.resolve({ data: batch, error: null });
          },
        };
        return builder;
      }

      if (table === 'user_reading_plans') {
        const builder = {
          select: () => builder,
          eq: () => builder,
          order: () => builder,
          returns: () => Promise.resolve({ data: [], error: null }),
        };
        return builder;
      }

      throw new Error(`Tabla inesperada: ${table}`);
    }) as unknown as typeof supabase.from
  );

  const detailRes = await fetchMemberReadingDetail('member-1');
  assert.equal(detailRes.error, null);
  assert.equal(detailRes.data.logs.length, totalLogs);
  assert.deepEqual(rangesRequested, [
    [0, 999],
    [1000, 1999],
  ]);
  // Cada página ordena por log_date DESC, created_at DESC e id DESC
  assert.deepEqual(orderCalls.slice(0, 3), [
    ['log_date', false],
    ['created_at', false],
    ['id', false],
  ]);
});

test('pastoralService: las mutaciones capturan rechazos de red y devuelven { error }', async (t) => {
  t.mock.method(
    supabase,
    'from',
    (() => ({
      insert: () => ({
        select: () => ({
          single: () => Promise.reject(new Error('Failed to fetch')),
        }),
      }),
    })) as unknown as typeof supabase.from
  );

  const res = await createGroup({ leaderId: 'leader-1', name: 'Grupo Norte' });
  assert.equal(res.data, null);
  assert.match(res.error ?? '', /Error de conexión/i);
});

test('leaderRequestsService: reviewLeaderRequest, setUserLeaderRole y detección de migración 0008', async (t) => {
  const rpcCalls: RpcCall[] = [];

  t.mock.method(
    supabase,
    'rpc',
    ((fn: string, args: Record<string, unknown>) => {
      rpcCalls.push({ fn, args });
      if (fn === 'admin_list_leader_requests') {
        return {
          range: () =>
            Promise.resolve({
              data: null,
              error: { code: 'PGRST202', message: 'Could not find the function' },
            }),
        };
      }
      return Promise.resolve({ data: null, error: null });
    }) as unknown as typeof supabase.rpc
  );

  // 1. PGRST202 informa claramente que falta migración 0008
  const listRes = await fetchLeaderRequests('pending');
  assert.equal(listRes.data.length, 0);
  assert.match(listRes.error ?? '', /migración SQL 0008/i);

  // 2. reviewLeaderRequest recorta espacios en reviewNote y envía parámetros exactos
  const reviewRes = await reviewLeaderRequest({
    requestId: 'req-1',
    decision: 'rejected',
    reviewNote: '  Necesitas completar discipulado primero  ',
  });
  assert.equal(reviewRes.error, null);
  assert.deepEqual(rpcCalls[1], {
    fn: 'review_leader_request',
    args: {
      p_request_id: 'req-1',
      p_decision: 'rejected',
      p_review_note: 'Necesitas completar discipulado primero',
    },
  });

  // 3. setUserLeaderRole bloquea roles distintos a user/leader sin tocar Supabase
  const invalidRoleRes = await setUserLeaderRole('user-1', 'admin' as unknown as 'leader');
  assert.match(invalidRoleRes.error ?? '', /miembro o líder/i);
  assert.equal(rpcCalls.length, 2);

  // 4. setUserLeaderRole envía leader correctamente
  const promoteRes = await setUserLeaderRole('user-1', 'leader');
  assert.equal(promoteRes.error, null);
  assert.deepEqual(rpcCalls[2], {
    fn: 'admin_set_user_role',
    args: { p_target_user_id: 'user-1', p_new_role: 'leader' },
  });
});
