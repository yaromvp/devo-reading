import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { useTheme } from '@/context/ThemeContext';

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
 * Ícono "Oración" (Coral cálido + Dorado suave):
 * Corazón radiante con halo de paz y destellos ascendentes.
 */
export function PrayerSectionIcon({ size = 64 }: SectionIconProps) {
  const { isDark } = useTheme();

  const haloOuter = isDark ? '#381820' : '#FDECEF';
  const haloInner = isDark ? '#542330' : '#FAD5DD';
  const coral = isDark ? '#EE6179' : '#E85D75';
  const coralLight = isDark ? '#FF94A6' : '#FF8EA1';
  const gold = isDark ? '#F7C45F' : '#F59E0B';

  return (
    <Svg width={size} height={size} viewBox="0 0 88 88" fill="none">
      {/* Halo suave de paz */}
      <Circle cx="44" cy="46" r="28" fill={haloOuter} />
      <Circle cx="44" cy="46" r="19" fill={haloInner} opacity={isDark ? 0.65 : 0.75} />

      {/* Corazón cálido */}
      <Path
        d="M44 65.5 C44 65.5 22 52.8 22 37.8 C22 30.8 27.4 25.5 34.2 25.5 C38.5 25.5 42.2 27.8 44 31.2 C45.8 27.8 49.5 25.5 53.8 25.5 C60.6 25.5 66 30.8 66 37.8 C66 52.8 44 65.5 44 65.5 Z"
        fill={coral}
      />

      {/* Brillo interior sutil */}
      <Path
        d="M29.5 36.5 C29.5 33.2 32 30.8 35.2 30.8"
        stroke={coralLight}
        strokeWidth="3.2"
        strokeLinecap="round"
      />

      {/* Destellos dorados ascendentes */}
      <Path
        d="M44 12 L45.6 16 L49.5 17.5 L45.6 19 L44 23 L42.4 19 L38.5 17.5 L42.4 16 Z"
        fill={gold}
      />
      <Circle cx="65" cy="24" r="2.8" fill={gold} opacity={0.9} />
      <Circle cx="23" cy="24" r="2.2" fill={gold} opacity={0.75} />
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
