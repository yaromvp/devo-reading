import Svg, { Circle, G, Path, Rect } from 'react-native-svg';
import { useTheme } from '@/context/ThemeContext';

const PRAYING_HANDS_SILHOUETTE =
  'M 31.2 71.5 ' +
  'C 29 66.5 25.5 59.5 25.5 50.5 ' +
  'L 25.5 34.5 ' +
  'C 25.5 30.8 27.1 28.8 29 28.8 ' +
  'C 30.9 28.8 32.4 30.3 32.5 32.4 ' +
  'L 32.5 25.4 ' +
  'C 32.5 23.1 34.2 21.4 36.2 21.4 ' +
  'C 38.2 21.4 39.8 23 39.8 25.2 ' +
  'L 39.8 22.2 ' +
  'C 39.8 19.7 41.5 18 43.6 18 ' +
  'C 45.7 18 47.4 19.7 47.4 22.2 ' +
  'L 47.4 25.4 ' +
  'C 47.4 23.3 49 21.7 51 21.7 ' +
  'C 53 21.7 54.6 23.4 54.6 25.8 ' +
  'L 54.6 41.4 ' +
  'C 55.6 42.3 57.1 41.6 57.7 39.5 ' +
  'L 59.1 34.4 ' +
  'C 59.8 31.9 62 30.8 64 31.6 ' +
  'C 66 32.4 67 34.7 66.3 37.3 ' +
  'L 63.3 49.4 ' +
  'C 61.7 55.8 59.5 60.8 57.2 65.2 ' +
  'C 56.2 67.2 56.4 69.2 57.5 70.8 ' +
  'C 58.3 72 57.6 73.4 56.2 73.9 ' +
  'C 49.5 76 39.5 76 33.1 73.9 ' +
  'C 31.6 73.4 30.8 72.5 31.2 71.5 Z';

const PRAYING_HANDS_FINGER_CUTS =
  'M 32.5 31.2 V 47.6 ' +
  'M 39.8 24.4 V 46.2 ' +
  'M 47.4 24.4 V 45.6';

export type HomeSectionKey =
  | 'today'
  | 'calendar'
  | 'plans'
  | 'bible'
  | 'prayers'
  | 'community';

interface SectionIconProps {
  size?: number;
}

interface HomeSectionIconProps extends SectionIconProps {
  section: HomeSectionKey;
}

/**
 * Ícono "Hoy" (Ámbar dorado + Esmeralda):
 * Amanecer / llama cálida sobre páginas abiertas con rayos suaves de luz (ADN Lumbrera).
 */
export function TodaySectionIcon({ size = 64 }: SectionIconProps) {
  const { isDark } = useTheme();

  const haloOuter = isDark ? '#3D3018' : '#FEF3C7';
  const haloInner = isDark ? '#5E4924' : '#FDE68A';
  const gold = isDark ? '#F7C45F' : '#F59E0B';
  const goldCore = isDark ? '#FFE7A8' : '#FFFBEB';
  const emerald = isDark ? '#47C98A' : '#1F8A5B';
  const emeraldDeep = isDark ? '#2FA66D' : '#176E48';
  const pageBg = isDark ? '#192420' : '#FFFFFF';

  return (
    <Svg width={size} height={size} viewBox="0 0 88 88" fill="none">
      {/* Halo cálido de amanecer */}
      <Circle cx="44" cy="36" r="24" fill={haloOuter} opacity={isDark ? 0.85 : 1} />
      <Circle cx="44" cy="36" r="16" fill={haloInner} opacity={isDark ? 0.55 : 0.65} />

      {/* 3 rayos cortos de luz */}
      <Path d="M44 13 V18" stroke={gold} strokeWidth="3.2" strokeLinecap="round" />
      <Path d="M27.5 19.5 L31 23" stroke={gold} strokeWidth="3" strokeLinecap="round" />
      <Path d="M60.5 19.5 L57 23" stroke={gold} strokeWidth="3" strokeLinecap="round" />

      {/* Llama / sol naciente */}
      <Path
        d="M44 23 C49.5 29.8 52.5 34.8 52.5 39.5 C52.5 44.2 48.7 48 44 48 C39.3 48 35.5 44.2 35.5 39.5 C35.5 34.8 38.5 29.8 44 23 Z"
        fill={gold}
      />
      <Path
        d="M44 33 C46.2 36.2 47.4 38.4 47.4 40.5 C47.4 42.4 45.9 43.9 44 43.9 C42.1 43.9 40.6 42.4 40.6 40.5 C40.6 38.4 41.8 36.2 44 33 Z"
        fill={goldCore}
        opacity={isDark ? 0.8 : 0.92}
      />

      {/* Páginas abiertas en esmeralda */}
      <Path
        d="M17 53 C25 49 35 50 44 55 C53 50 63 49 71 53 V67 C63 63.5 53 64 44 69 C35 64 25 63.5 17 67 V53 Z"
        fill={emerald}
      />
      <Path
        d="M21 55.5 C27.5 53 35.5 53.8 42.5 57.8 V65 C35.5 61.5 27.5 61 21 63.5 V55.5 Z"
        fill={pageBg}
        opacity={isDark ? 0.22 : 0.3}
      />
      <Path
        d="M67 55.5 C60.5 53 52.5 53.8 45.5 57.8 V65 C52.5 61.5 60.5 61 67 63.5 V55.5 Z"
        fill={pageBg}
        opacity={isDark ? 0.16 : 0.22}
      />
      <Path d="M44 55 V69" stroke={emeraldDeep} strokeWidth="2.6" strokeLinecap="round" />
    </Svg>
  );
}

/**
 * Ícono "Calendario" (Teal sereno + Esmeralda + destello dorado):
 * Tarjeta mensual con días iluminados y estrella de constancia.
 */
export function CalendarSectionIcon({ size = 64 }: SectionIconProps) {
  const { isDark } = useTheme();

  const halo = isDark ? '#103232' : '#E0F7F6';
  const teal = isDark ? '#3CBDBB' : '#0EA5A4';
  const tealDeep = isDark ? '#258E8C' : '#0F766E';
  const cardBg = isDark ? '#192420' : '#FFFFFF';
  const dotMuted = isDark ? '#2B3A34' : '#D9ECEB';
  const emerald = isDark ? '#47C98A' : '#1F8A5B';
  const gold = isDark ? '#F7C45F' : '#F59E0B';

  return (
    <Svg width={size} height={size} viewBox="0 0 88 88" fill="none">
      {/* Halo sereno */}
      <Circle cx="44" cy="46" r="28" fill={halo} />

      {/* Cuerpo del calendario */}
      <Rect
        x="19"
        y="24"
        width="50"
        height="46"
        rx="12"
        fill={cardBg}
        stroke={teal}
        strokeWidth="3"
      />
      {/* Banda superior */}
      <Path
        d="M19 36 C19 29.4 24.4 24 31 24 H57 C63.6 24 69 29.4 69 36 V38 H19 V36 Z"
        fill={teal}
      />
      {/* Argollas superiores */}
      <Path d="M32 18 V27" stroke={tealDeep} strokeWidth="4" strokeLinecap="round" />
      <Path d="M56 18 V27" stroke={tealDeep} strokeWidth="4" strokeLinecap="round" />

      {/* Cuadrícula de constancia (días completados en esmeralda/teal) */}
      <Circle cx="31" cy="48" r="3.6" fill={emerald} />
      <Circle cx="44" cy="48" r="3.6" fill={emerald} />
      <Circle cx="57" cy="48" r="3.6" fill={teal} />
      <Circle cx="31" cy="59" r="3.6" fill={emerald} />
      <Circle cx="44" cy="59" r="3.6" fill={gold} />
      <Circle cx="57" cy="59" r="3.6" fill={dotMuted} />

      {/* Destello dorado de racha arriba a la derecha */}
      <Path
        d="M68 15 L69.7 19.3 L74 21 L69.7 22.7 L68 27 L66.3 22.7 L62 21 L66.3 19.3 Z"
        fill={gold}
      />
    </Svg>
  );
}

/**
 * Ícono "Planes" (Esmeralda + Dorado):
 * Pergamino en capas con brújula / ruta espiritual.
 */
export function PlansSectionIcon({ size = 64 }: SectionIconProps) {
  const { isDark } = useTheme();

  const halo = isDark ? '#163829' : '#E4F5EC';
  const emerald = isDark ? '#47C98A' : '#1F8A5B';
  const emeraldDeep = isDark ? '#2FA66D' : '#176E48';
  const cardBack = isDark ? '#214A37' : '#C6EBDA';
  const cardFront = isDark ? '#192420' : '#FFFFFF';
  const gold = isDark ? '#F7C45F' : '#F59E0B';
  const lineMuted = isDark ? '#325B47' : '#CBE5D7';

  return (
    <Svg width={size} height={size} viewBox="0 0 88 88" fill="none">
      <Circle cx="44" cy="44" r="28" fill={halo} />

      {/* Capa trasera del plan */}
      <Rect
        x="26"
        y="19"
        width="40"
        height="48"
        rx="10"
        fill={cardBack}
      />

      {/* Tarjeta principal del plan */}
      <Rect
        x="20"
        y="24"
        width="40"
        height="48"
        rx="10"
        fill={cardFront}
        stroke={emerald}
        strokeWidth="3"
      />

      {/* Líneas de ruta / pasos */}
      <Path d="M29 36 H51" stroke={emerald} strokeWidth="3.2" strokeLinecap="round" />
      <Path d="M29 46 H46" stroke={lineMuted} strokeWidth="3.2" strokeLinecap="round" />
      <Path d="M29 56 H42" stroke={lineMuted} strokeWidth="3.2" strokeLinecap="round" />

      {/* Medallón brújula dorado en esquina inferior derecha */}
      <Circle cx="58" cy="58" r="14" fill={emeraldDeep} />
      <Circle cx="58" cy="58" r="10.5" fill={cardFront} opacity={isDark ? 0.16 : 0.18} />
      <Path
        d="M58 49.5 L61.8 58 L58 66.5 L54.2 58 Z"
        fill={gold}
      />
      <Circle cx="58" cy="58" r="2.2" fill={emeraldDeep} />
    </Svg>
  );
}

/**
 * Ícono "Biblia" (Esmeralda profundo + Ámbar):
 * Escrituras abiertas con marcador dorado y rayo de luz.
 */
export function BibleSectionIcon({ size = 64 }: SectionIconProps) {
  const { isDark } = useTheme();

  const halo = isDark ? '#183529' : '#E9F4EE';
  const haloGold = isDark ? '#3D3018' : '#FEF3C7';
  const emeraldDeep = isDark ? '#2FA66D' : '#176E48';
  const emerald = isDark ? '#47C98A' : '#1F8A5B';
  const pageFill = isDark ? '#1F2E28' : '#FFFDF8';
  const lineSoft = isDark ? '#3A5448' : '#C5DDD0';
  const gold = isDark ? '#F7C45F' : '#F59E0B';

  return (
    <Svg width={size} height={size} viewBox="0 0 88 88" fill="none">
      {/* Halo base + resplandor superior */}
      <Circle cx="44" cy="46" r="28" fill={halo} />
      <Circle cx="44" cy="24" r="10" fill={haloGold} opacity={isDark ? 0.7 : 0.9} />

      {/* Cubierta exterior */}
      <Path
        d="M16 33 C25 29 36 30 44 35 C52 30 63 29 72 33 V64 C63 60 52 61 44 66 C36 61 25 60 16 64 V33 Z"
        fill={emeraldDeep}
      />

      {/* Páginas abiertas */}
      <Path
        d="M20 35.5 C27.5 32.5 36.5 33.5 43 37.8 V61.5 C36.5 57.5 27.5 56.8 20 59.5 V35.5 Z"
        fill={pageFill}
      />
      <Path
        d="M68 35.5 C60.5 32.5 51.5 33.5 45 37.8 V61.5 C51.5 57.5 60.5 56.8 68 59.5 V35.5 Z"
        fill={pageFill}
      />

      {/* Líneas de texto en páginas */}
      <Path d="M25 42.5 H38 M25 48.5 H36 M25 54 H34" stroke={lineSoft} strokeWidth="2.4" strokeLinecap="round" />
      <Path d="M50 42.5 H63 M50 48.5 H61 M50 54 H59" stroke={lineSoft} strokeWidth="2.4" strokeLinecap="round" />

      {/* Lomo central */}
      <Path d="M44 35 V66" stroke={emerald} strokeWidth="2.5" strokeLinecap="round" />

      {/* Separador / cinta dorada */}
      <Path
        d="M52 31 H59 V48 L55.5 45 L52 48 V31 Z"
        fill={gold}
      />

      {/* Destello sutil superior */}
      <Path d="M44 16 V22" stroke={gold} strokeWidth="2.8" strokeLinecap="round" />
      <Path d="M36 20 L38.5 23" stroke={gold} strokeWidth="2.4" strokeLinecap="round" />
      <Path d="M52 20 L49.5 23" stroke={gold} strokeWidth="2.4" strokeLinecap="round" />
    </Svg>
  );
}

/**
 * Ícono "Oración" (Editorial Teal + Esmeralda + Dorado):
 * Dos manos juntas en oración con mano frontal clara, contorno teal, mano trasera esmeralda y destello dorado.
 */
export function PrayerSectionIcon({ size = 64 }: SectionIconProps) {
  const { isDark } = useTheme();

  const haloOuter = isDark ? '#103232' : '#E0F7F6';
  const haloInner = isDark ? '#163829' : '#E4F5EC';
  const backFill = isDark ? '#2FA66D' : '#1F8A5B';
  const frontFill = isDark ? '#192420' : '#FFFFFF';
  const frontStroke = isDark ? '#3CBDBB' : '#0EA5A4';
  const gold = isDark ? '#F7C45F' : '#F59E0B';

  return (
    <Svg width={size} height={size} viewBox="0 0 88 88" fill="none">
      {/* Halo suave teal + esmeralda */}
      <Circle cx="44" cy="46" r="28" fill={haloOuter} />
      <Circle cx="40" cy="42" r="19" fill={haloInner} opacity={0.7} />

      {/* Destello dorado */}
      <Path
        d="M64 15 L65.6 18.8 L69.5 20.3 L65.6 21.8 L64 25.6 L62.4 21.8 L58.5 20.3 L62.4 18.8 Z"
        fill={gold}
      />
      <Circle cx="24" cy="21" r="2.2" fill={gold} opacity={0.85} />

      {/* Dos manos juntas (escala compacta 0.75 dentro del halo) */}
      <G transform="translate(46, 47) rotate(-42) scale(0.75) translate(-44, -46)">
        <G transform="translate(-5.2, -2.4)">
          <Path d={PRAYING_HANDS_SILHOUETTE} fill={backFill} />
        </G>
        <Path
          d={PRAYING_HANDS_SILHOUETTE}
          fill={frontFill}
          stroke={frontStroke}
          strokeWidth="3.1"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        <Path
          d={PRAYING_HANDS_FINGER_CUTS}
          stroke={frontStroke}
          strokeWidth="2.6"
          strokeLinecap="round"
        />
      </G>
    </Svg>
  );
}

/**
 * Versión miniatura monocromática de manos en oración para badges y botones (15–22px).
 */
export function PrayingHandsMiniIcon({
  size = 16,
  color = '#0F5E5E',
}: {
  size?: number;
  color?: string;
}) {
  return (
    <Svg width={size} height={size} viewBox="0 0 88 88" fill="none">
      <G transform="translate(46, 46) rotate(-42) scale(1.02) translate(-44, -46)">
        <G transform="translate(-5.4, -2.5)">
          <Path d={PRAYING_HANDS_SILHOUETTE} fill={color} opacity={0.45} />
        </G>
        <Path
          d={PRAYING_HANDS_SILHOUETTE}
          fill="none"
          stroke={color}
          strokeWidth="4.6"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        <Path
          d={PRAYING_HANDS_FINGER_CUTS}
          stroke={color}
          strokeWidth="3.8"
          strokeLinecap="round"
        />
      </G>
    </Svg>
  );
}

/**
 * Ícono "Comunidad" (Esmeralda + Ámbar/Teal):
 * Dos arcos de comunión (eco del abrazo de LumbreraLogo) con luz compartida.
 */
export function CommunitySectionIcon({ size = 64 }: SectionIconProps) {
  const { isDark } = useTheme();

  const halo = isDark ? '#163829' : '#E4F5EC';
  const haloWarm = isDark ? '#3D3018' : '#FEF3C7';
  const emerald = isDark ? '#47C98A' : '#1F8A5B';
  const teal = isDark ? '#3CBDBB' : '#0EA5A4';
  const emeraldDeep = isDark ? '#2FA66D' : '#176E48';
  const gold = isDark ? '#F7C45F' : '#F59E0B';

  return (
    <Svg width={size} height={size} viewBox="0 0 88 88" fill="none">
      <Circle cx="44" cy="45" r="28" fill={halo} />
      <Circle cx="44" cy="34" r="11" fill={haloWarm} opacity={isDark ? 0.7 : 0.9} />

      {/* Arco superior de comunión */}
      <Path
        d="M29 24 C37.5 19.5 50.5 19.5 59 24"
        stroke={emeraldDeep}
        strokeWidth="3.4"
        strokeLinecap="round"
      />

      {/* Persona izquierda */}
      <Circle cx="32" cy="37" r="6.8" fill={emerald} />
      <Path
        d="M19 61 C19 52.5 24.8 47 32 47 C36.4 47 40.3 49.1 42.6 52.4 V61 H19 Z"
        fill={emerald}
      />

      {/* Persona derecha */}
      <Circle cx="56" cy="37" r="6.8" fill={teal} />
      <Path
        d="M45.4 52.4 C47.7 49.1 51.6 47 56 47 C63.2 47 69 52.5 69 61 H45.4 V52.4 Z"
        fill={teal}
      />

      {/* Luz / chispa compartida en el centro */}
      <Path
        d="M44 26 L46 31 L51 33 L46 35 L44 40 L42 35 L37 33 L42 31 Z"
        fill={gold}
      />
    </Svg>
  );
}

export function HomeSectionIcon({ section, size = 64 }: HomeSectionIconProps) {
  switch (section) {
    case 'today':
      return <TodaySectionIcon size={size} />;
    case 'calendar':
      return <CalendarSectionIcon size={size} />;
    case 'plans':
      return <PlansSectionIcon size={size} />;
    case 'bible':
      return <BibleSectionIcon size={size} />;
    case 'prayers':
      return <PrayerSectionIcon size={size} />;
    case 'community':
      return <CommunitySectionIcon size={size} />;
  }
}
