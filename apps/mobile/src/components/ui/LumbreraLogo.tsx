import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { useTheme } from '@/context/ThemeContext';

interface LumbreraLogoProps {
  size?: number;
  framed?: boolean;
}

export function LumbreraLogo({ size = 96, framed = true }: LumbreraLogoProps) {
  const { isDark } = useTheme();

  const bg = isDark ? '#192420' : '#FBF9F4';
  const border = isDark ? '#2B3A34' : '#EAE4D8';
  const haloOuter = isDark ? '#3D3018' : '#FEF3C7';
  const haloInner = isDark ? '#5E4924' : '#FDE68A';
  const emerald = isDark ? '#47C98A' : '#1F8A5B';
  const emeraldDeep = isDark ? '#2FA66D' : '#176E48';
  const gold = isDark ? '#F7C45F' : '#F59E0B';
  const core = isDark ? '#192420' : '#FBF9F4';

  return (
    <Svg width={size} height={size} viewBox="0 0 512 512" fill="none">
      {framed && (
        <>
          <Rect width="512" height="512" rx="112" fill={bg} />
          <Rect x="6" y="6" width="500" height="500" rx="106" stroke={border} strokeWidth="12" />
        </>
      )}

      {/* Halo cálido circular detrás de la llama */}
      <Circle cx="256" cy="232" r="96" fill={haloOuter} opacity={isDark ? 0.8 : 1} />
      <Circle cx="256" cy="232" r="64" fill={haloInner} opacity={isDark ? 0.55 : 0.45} />

      {/* Abrazo comunitario / páginas abiertas */}
      <Path
        d="M244 402 C156 392 94 324 94 240 C94 182 126 132 176 110 C152 162 152 224 182 280 C200 314 222 338 244 350 V402 Z"
        fill={emerald}
      />
      <Path
        d="M268 402 C356 392 418 324 418 240 C418 182 386 132 336 110 C360 162 360 224 330 280 C312 314 290 338 268 350 V402 Z"
        fill={emerald}
      />

      {/* Arco superior de comunión */}
      <Path
        d="M196 116 C232 98 280 98 316 116"
        stroke={emeraldDeep}
        strokeWidth="20"
        strokeLinecap="round"
      />

      {/* 3 rayos cortos de luz */}
      <Path d="M256 134 V154" stroke={gold} strokeWidth="12" strokeLinecap="round" />
      <Path d="M202 158 L215 172" stroke={gold} strokeWidth="11" strokeLinecap="round" />
      <Path d="M310 158 L297 172" stroke={gold} strokeWidth="11" strokeLinecap="round" />

      {/* Llama dorada */}
      <Path
        d="M256 172 C278 202 290 224 290 246 C290 266 275 280 256 280 C237 280 222 266 222 246 C222 224 234 202 256 172 Z"
        fill={gold}
      />
      <Path
        d="M256 214 C264 228 269 238 269 248 C269 256 263 262 256 262 C249 262 243 256 243 248 C243 238 248 228 256 214 Z"
        fill={core}
        opacity={isDark ? 0.55 : 0.82}
      />

      {/* Cuenco minimalista de la lámpara */}
      <Path
        d="M198 292 H314 C310 318 288 336 256 336 C224 336 202 318 198 292 Z"
        fill={emeraldDeep}
      />
      <Path d="M206 292 H306" stroke={gold} strokeWidth="8" strokeLinecap="round" />
      <Path d="M234 348 H278" stroke={emeraldDeep} strokeWidth="12" strokeLinecap="round" />
    </Svg>
  );
}
