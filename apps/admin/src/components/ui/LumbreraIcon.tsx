interface LumbreraIconProps {
  size?: number;
  variant?: 'framed' | 'bare';
  tone?: 'auto' | 'light' | 'dark';
  className?: string;
}

export function LumbreraIcon({
  size = 32,
  variant = 'framed',
  tone = 'auto',
  className,
}: LumbreraIconProps) {
  const isDark = tone === 'dark';
  const isAuto = tone === 'auto';

  const bg = isAuto ? 'var(--bg)' : isDark ? '#192420' : '#FBF9F4';
  const border = isAuto ? 'var(--border)' : isDark ? '#2B3A34' : '#EAE4D8';
  const haloOuter = isAuto ? 'var(--warning-bg)' : isDark ? '#F7C45F' : '#FEF3C7';
  const haloOuterOpacity = isDark ? 0.16 : isAuto ? 0.65 : 1;
  const haloInner = isAuto ? 'var(--accent-decor)' : isDark ? '#F7C45F' : '#FDE68A';
  const haloInnerOpacity = isDark ? 0.14 : isAuto ? 0.22 : 0.45;
  const emerald = isAuto ? 'var(--primary)' : isDark ? '#47C98A' : '#1F8A5B';
  const emeraldDeep = isAuto ? 'var(--primary-hover)' : isDark ? '#7AE0AE' : '#176E48';
  const gold = isAuto ? 'var(--accent-decor)' : isDark ? '#F7C45F' : '#F59E0B';
  const core = isAuto ? 'var(--bg)' : isDark ? '#FFFDF5' : '#FBF9F4';

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 512 512"
      fill="none"
      aria-hidden="true"
      className={className}
      style={{ display: 'block', flexShrink: 0 }}
    >
      {variant === 'framed' && (
        <>
          <rect width="512" height="512" rx="112" fill={bg} />
          <rect x="6" y="6" width="500" height="500" rx="106" stroke={border} strokeWidth="12" />
        </>
      )}
      <circle cx="256" cy="232" r="96" fill={haloOuter} opacity={haloOuterOpacity} />
      <circle cx="256" cy="232" r="64" fill={haloInner} opacity={haloInnerOpacity} />
      <path
        d="M244 402 C156 392 94 324 94 240 C94 182 126 132 176 110 C152 162 152 224 182 280 C200 314 222 338 244 350 V402 Z"
        fill={emerald}
      />
      <path
        d="M268 402 C356 392 418 324 418 240 C418 182 386 132 336 110 C360 162 360 224 330 280 C312 314 290 338 268 350 V402 Z"
        fill={emerald}
      />
      <path
        d="M196 116 C232 98 280 98 316 116"
        stroke={emeraldDeep}
        strokeWidth="20"
        strokeLinecap="round"
      />
      <path d="M256 134 V154" stroke={gold} strokeWidth="12" strokeLinecap="round" />
      <path d="M202 158 L215 172" stroke={gold} strokeWidth="11" strokeLinecap="round" />
      <path d="M310 158 L297 172" stroke={gold} strokeWidth="11" strokeLinecap="round" />
      <path
        d="M256 172 C278 202 290 224 290 246 C290 266 275 280 256 280 C237 280 222 266 222 246 C222 224 234 202 256 172 Z"
        fill={gold}
      />
      <path
        d="M256 214 C264 228 269 238 269 248 C269 256 263 262 256 262 C249 262 243 256 243 248 C243 238 248 228 256 214 Z"
        fill={core}
        opacity="0.86"
      />
      <path
        d="M198 292 H314 C310 318 288 336 256 336 C224 336 202 318 198 292 Z"
        fill={emeraldDeep}
      />
      <path d="M206 292 H306" stroke={gold} strokeWidth="8" strokeLinecap="round" />
      <path d="M234 348 H278" stroke={emeraldDeep} strokeWidth="12" strokeLinecap="round" />
    </svg>
  );
}
