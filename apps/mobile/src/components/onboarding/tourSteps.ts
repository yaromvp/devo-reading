import type { MascotMood } from '@reading-devo/shared';

export type OnboardingTourTargetKey =
  | 'fosi'
  | 'today'
  | 'calendar'
  | 'plans'
  | 'bible'
  | 'prayers'
  | 'community'
  | 'profile';

export interface OnboardingTourStep {
  id: string;
  targetKey: OnboardingTourTargetKey;
  title: string;
  description: string;
  fosiMood: MascotMood;
  holePadding?: number;
  holeRadius?: number;
}

export interface SpotlightRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export const HOME_TOUR_STEPS: readonly OnboardingTourStep[] = [
  {
    id: 'welcome-fosi',
    targetKey: 'fosi',
    title: '¡Hola! Soy Fósi',
    description:
      'Bienvenido a Lumbrera. Te acompañaré cada día en tu lectura bíblica y mi llama cambiará según tu avance y la hora del día.',
    fosiMood: 'morning',
    holePadding: 6,
    holeRadius: 16,
  },
  {
    id: 'today',
    targetKey: 'today',
    title: 'Hoy',
    description:
      'Tu espacio diario: sigue tu plan activo o registra lecturas libres, abre el lector bíblico y escribe reflexiones privadas con el método SOAP.',
    fosiMood: 'afternoon',
    holePadding: 6,
    holeRadius: 26,
  },
  {
    id: 'calendar',
    targetKey: 'calendar',
    title: 'Calendario',
    description:
      'Mira tu racha y tu ritmo mensual en un mapa de calor. Si te atrasas algún día, usa el Modo Gracia para ponerte al día sin culpa.',
    fosiMood: 'morning',
    holePadding: 6,
    holeRadius: 26,
  },
  {
    id: 'plans',
    targetKey: 'plans',
    title: 'Planes',
    description:
      'Explora planes de lectura temáticos, cronológicos o anuales. Puedes seguir uno o varios planes a tu propio ritmo.',
    fosiMood: 'morning',
    holePadding: 6,
    holeRadius: 26,
  },
  {
    id: 'bible',
    targetKey: 'bible',
    title: 'Biblia',
    description:
      'Recorre los 66 libros de la Biblia, sigue tu progreso anual y abre cualquier capítulo en el lector integrado, incluso sin conexión.',
    fosiMood: 'afternoon',
    holePadding: 6,
    holeRadius: 26,
  },
  {
    id: 'prayers',
    targetKey: 'prayers',
    title: 'Oración',
    description:
      'Tu cuaderno 100% privado de peticiones. Vincula pasajes bíblicos, guarda testimonios y celebra cada oración respondida.',
    fosiMood: 'morning',
    holePadding: 6,
    holeRadius: 26,
  },
  {
    id: 'community',
    targetKey: 'community',
    title: 'Comunidad',
    description:
      'Únete a grupos de discipulado con un código de invitación, comparte tu constancia y recibe mensajes de ánimo. Tus notas siguen siendo privadas.',
    fosiMood: 'completed',
    holePadding: 6,
    holeRadius: 26,
  },
  {
    id: 'profile',
    targetKey: 'profile',
    title: 'Perfil y ajustes',
    description:
      'Cambia tu traducción bíblica, activa recordatorios diarios, descarga Biblias sin conexión, exporta tu diario o repite este recorrido cuando quieras.',
    fosiMood: 'completed',
    holePadding: 6,
    holeRadius: 22,
  },
] as const;

export function buildSpotlightCutoutPath(
  viewportWidth: number,
  viewportHeight: number,
  hole: SpotlightRect | null,
  borderRadius = 20
): string {
  const outer = `M0 0 H${viewportWidth} V${viewportHeight} H0 Z`;
  if (!hole || hole.width <= 0 || hole.height <= 0) {
    return outer;
  }

  const x = Math.max(0, hole.x);
  const y = Math.max(0, hole.y);
  const w = Math.max(0, Math.min(hole.width, viewportWidth - x));
  const h = Math.max(0, Math.min(hole.height, viewportHeight - y));
  if (w <= 0 || h <= 0) return outer;

  const r = Math.max(0, Math.min(borderRadius, w / 2, h / 2));
  const inner = [
    `M${x + r} ${y}`,
    `H${x + w - r}`,
    `A${r} ${r} 0 0 1 ${x + w} ${y + r}`,
    `V${y + h - r}`,
    `A${r} ${r} 0 0 1 ${x + w - r} ${y + h}`,
    `H${x + r}`,
    `A${r} ${r} 0 0 1 ${x} ${y + h - r}`,
    `V${y + r}`,
    `A${r} ${r} 0 0 1 ${x + r} ${y}`,
    'Z',
  ].join(' ');

  return `${outer} ${inner}`;
}

export function computeTooltipPlacement(params: {
  viewportHeight: number;
  hole: SpotlightRect | null;
  estimatedCardHeight: number;
  topInset: number;
  bottomInset: number;
  gap?: number;
}): { placement: 'above' | 'below' | 'center'; top: number } {
  const { viewportHeight, hole, estimatedCardHeight, topInset, bottomInset, gap = 14 } = params;
  const minTop = topInset + 12;
  const maxTop = Math.max(minTop, viewportHeight - bottomInset - estimatedCardHeight - 12);

  if (!hole) {
    const centered = Math.round((viewportHeight - estimatedCardHeight) / 2);
    return {
      placement: 'center',
      top: Math.max(minTop, Math.min(centered, maxTop)),
    };
  }

  const spaceBelow = viewportHeight - bottomInset - (hole.y + hole.height + gap);
  const spaceAbove = hole.y - gap - topInset;

  if (spaceBelow >= estimatedCardHeight || spaceBelow >= spaceAbove) {
    const desiredTop = hole.y + hole.height + gap;
    return {
      placement: 'below',
      top: Math.max(minTop, Math.min(desiredTop, maxTop)),
    };
  }

  const desiredTop = hole.y - gap - estimatedCardHeight;
  return {
    placement: 'above',
    top: Math.max(minTop, Math.min(desiredTop, maxTop)),
  };
}
