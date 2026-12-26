import { useEffect, useId, useState } from 'react';
import type { PastoralMemberStatus, PlanCategory } from '@reading-devo/shared';
import { isSafeHttpUrl } from '../../lib/files';

export function getInitials(name?: string | null, email?: string | null): string {
  const source = name?.trim() || email?.trim() || 'U';
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

export function KpiSparkline({
  color,
  variant = 'up',
}: {
  color: string;
  variant?: 'up' | 'gentle' | 'down';
}) {
  const points =
    variant === 'up'
      ? '2,22 14,19 26,15 38,17 50,9 62,4'
      : variant === 'down'
        ? '2,8 14,12 26,10 38,15 50,18 62,21'
        : '2,18 14,16 26,18 38,12 50,10 62,6';

  return (
    <svg
      width="64"
      height="26"
      viewBox="0 0 64 26"
      fill="none"
      aria-hidden="true"
      className="kpi-sparkline"
    >
      <polyline
        points={points}
        stroke={color}
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function KpiMiniRing({ percentage }: { percentage: number }) {
  const clamped = Math.max(0, Math.min(100, Math.round(percentage)));
  const size = 40;
  const stroke = 4.5;
  const radius = (size - stroke) / 2;
  const circ = 2 * Math.PI * radius;
  const offset = circ - (clamped / 100) * circ;

  return (
    <div className="kpi-ring-wrap" aria-hidden="true">
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="var(--surface-muted)"
          strokeWidth={stroke}
        />
        {clamped > 0 ? (
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="var(--primary)"
            strokeWidth={stroke}
            strokeDasharray={`${circ} ${circ}`}
            strokeDashoffset={offset}
            strokeLinecap="round"
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
          />
        ) : null}
      </svg>
      <span className="kpi-ring-bolt">⚡</span>
    </div>
  );
}

export interface CommunityHealthSegment {
  key: 'active' | 'moderate' | 'new_member' | 'inactive';
  label: string;
  count: number;
  color: string;
}

export function CommunityHealthDonut({
  totalMembers,
  segments,
}: {
  totalMembers: number;
  segments: CommunityHealthSegment[];
}) {
  const size = 152;
  const strokeWidth = 19;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const safeTotal = Math.max(1, totalMembers);

  let cumulativeOffset = 0;

  return (
    <div className="donut-layout">
      <div
        className="donut-chart-wrap"
        role="img"
        aria-label={`Salud comunitaria sobre ${totalMembers} miembros`}
      >
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="var(--surface-muted)"
            strokeWidth={strokeWidth}
          />
          {totalMembers > 0
            ? segments.map((seg) => {
                if (seg.count <= 0) return null;
                const ratio = seg.count / safeTotal;
                const dashLen = ratio * circumference;
                const dashOffset = -cumulativeOffset;
                cumulativeOffset += dashLen;

                return (
                  <circle
                    key={seg.key}
                    cx={size / 2}
                    cy={size / 2}
                    r={radius}
                    fill="none"
                    stroke={seg.color}
                    strokeWidth={strokeWidth}
                    strokeDasharray={`${dashLen} ${circumference}`}
                    strokeDashoffset={dashOffset}
                    transform={`rotate(-90 ${size / 2} ${size / 2})`}
                  />
                );
              })
            : null}
        </svg>
        <div className="donut-center">
          <strong className="tabular-nums">{totalMembers}</strong>
          <span>{totalMembers === 1 ? 'miembro' : 'miembros'}</span>
        </div>
      </div>

      <ul className="donut-legend" role="list">
        {segments.map((seg) => {
          const pct = totalMembers > 0 ? Math.round((seg.count / totalMembers) * 100) : 0;
          return (
            <li key={seg.key} className="donut-legend-row">
              <span className="donut-legend-left">
                <span className="donut-dot" style={{ backgroundColor: seg.color }} />
                <span>{seg.label}</span>
              </span>
              <strong className="tabular-nums">{pct}%</strong>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export interface GroupActivityBarItem {
  groupId: string;
  groupName: string;
  activePercent: number;
  activeCount: number;
  totalMembers: number;
}

export function GroupActivityBars({
  groups,
  onOpenGroup,
}: {
  groups: GroupActivityBarItem[];
  onOpenGroup: (groupId: string) => void;
}) {
  if (groups.length === 0) {
    return (
      <div className="empty-state">
        <p className="muted">Aún no hay grupos con actividad registrada.</p>
      </div>
    );
  }

  return (
    <div className="group-bars-list">
      {groups.map((item) => {
        const clamped = Math.max(0, Math.min(100, Math.round(item.activePercent)));
        const tone =
          clamped >= 75 ? 'emerald' : clamped >= 60 ? 'teal' : 'amber';

        return (
          <button
            key={item.groupId}
            type="button"
            className="group-bar-row"
            onClick={() => onOpenGroup(item.groupId)}
          >
            <div className="group-bar-top">
              <span className="group-bar-name">{item.groupName}</span>
              <span className={`group-bar-pill group-bar-pill--${tone} tabular-nums`}>
                {clamped}% activos
              </span>
            </div>
            <div className="group-bar-track" aria-hidden="true">
              <div
                className={`group-bar-fill group-bar-fill--${tone}`}
                style={{ width: `${Math.max(clamped > 0 ? 4 : 0, clamped)}%` }}
              />
            </div>
          </button>
        );
      })}
    </div>
  );
}

export function MemberSevenDayStrip({
  activeDays,
  status,
}: {
  activeDays: number;
  status: PastoralMemberStatus;
}) {
  const filled = Math.max(0, Math.min(7, Math.round(activeDays)));
  const fillClass =
    status === 'inactive'
      ? 'dot-coral'
      : status === 'moderate'
        ? 'dot-amber'
        : 'dot-emerald';

  return (
    <span
      className="seven-day-strip"
      role="img"
      aria-label={`${filled} de 7 días activos esta semana`}
    >
      {Array.from({ length: 7 }, (_, i) => (
        <span
          key={i}
          className={`seven-day-dot ${i < filled ? fillClass : 'dot-empty'}`}
        />
      ))}
    </span>
  );
}

export function PlanCoverSvg({
  category,
  coverImageUrl,
  className = '',
}: {
  category: PlanCategory;
  coverImageUrl?: string | null;
  className?: string;
}) {
  const uid = useId().replace(/:/g, '');
  const rawUrl = coverImageUrl?.trim() || null;
  const safeUrl = rawUrl && isSafeHttpUrl(rawUrl) ? rawUrl : null;
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [safeUrl]);

  if (safeUrl && !imgFailed) {
    return (
      <div className={`plan-cover-frame ${className}`}>
        <img
          src={safeUrl}
          alt=""
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
        />
      </div>
    );
  }

  const bsId = `admBsBg-${uid}`;
  const thId = `admThBg-${uid}`;
  const chId = `admChBg-${uid}`;
  const yrId = `admYrSky-${uid}`;

  return (
    <div className={`plan-cover-frame ${className}`} aria-hidden="true">
      {category === 'book_study' ? (
        <svg viewBox="0 0 240 160" preserveAspectRatio="xMidYMid slice">
          <defs>
            <linearGradient id={bsId} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#FDF6E7" />
              <stop offset="100%" stopColor="#F5E1B8" />
            </linearGradient>
          </defs>
          <rect width="240" height="160" fill={`url(#${bsId})`} />
          <circle cx="195" cy="34" r="34" fill="#F59E0B" opacity="0.16" />
          <path
            d="M46 116 Q72 86 98 62 M196 118 Q170 92 146 66"
            stroke="#2E7D5B"
            strokeWidth="3.5"
            strokeLinecap="round"
            fill="none"
            opacity="0.7"
          />
          <rect x="72" y="34" width="96" height="92" rx="12" fill="#FFFBF0" stroke="#C68B59" strokeWidth="3" />
          <rect x="64" y="28" width="112" height="16" rx="8" fill="#D99B52" />
          <rect x="64" y="116" width="112" height="16" rx="8" fill="#D99B52" />
          <path d="M92 64 H148 M92 80 H142 M92 96 H132" stroke="#92400E" strokeWidth="3" strokeLinecap="round" opacity="0.45" />
        </svg>
      ) : category === 'thematic' ? (
        <svg viewBox="0 0 240 160" preserveAspectRatio="xMidYMid slice">
          <defs>
            <linearGradient id={thId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#E6F7F7" />
              <stop offset="55%" stopColor="#CBEFEF" />
              <stop offset="100%" stopColor="#8FD7D6" />
            </linearGradient>
          </defs>
          <rect width="240" height="160" fill={`url(#${thId})`} />
          <circle cx="120" cy="48" r="30" fill="#FFF7E0" opacity="0.85" />
          <path d="M92 60 Q120 42 152 38" stroke="#1F8A5B" strokeWidth="3" strokeLinecap="round" fill="none" />
          <path d="M108 50 Q106 36 118 42 Z M126 44 Q128 30 139 38 Z" fill="#1F8A5B" opacity="0.85" />
          <path d="M0 104 Q60 88 120 104 T240 104 V160 H0 Z" fill="#28A9A8" opacity="0.45" />
          <path d="M0 124 Q60 110 120 124 T240 124 V160 H0 Z" fill="#0EA5A4" opacity="0.65" />
        </svg>
      ) : category === 'church' ? (
        <svg viewBox="0 0 240 160" preserveAspectRatio="xMidYMid slice">
          <defs>
            <linearGradient id={chId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#1B2E3C" />
              <stop offset="100%" stopColor="#21463E" />
            </linearGradient>
          </defs>
          <rect width="240" height="160" fill={`url(#${chId})`} />
          <circle cx="120" cy="86" r="54" fill="#F59E0B" opacity="0.2" />
          <circle cx="120" cy="86" r="32" fill="#FBBF24" opacity="0.3" />
          <rect x="102" y="54" width="36" height="58" rx="8" fill="#FEF3C7" stroke="#92400E" strokeWidth="3.5" />
          <circle cx="120" cy="83" r="12" fill="#F59E0B" opacity="0.85" />
          <rect x="98" y="112" width="44" height="10" rx="4" fill="#111916" />
        </svg>
      ) : (
        <svg viewBox="0 0 360 160" preserveAspectRatio="xMidYMid slice">
          <defs>
            <linearGradient id={yrId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#FBB884" />
              <stop offset="55%" stopColor="#FCE4B8" />
              <stop offset="100%" stopColor="#E6F4EA" />
            </linearGradient>
          </defs>
          <rect width="360" height="160" fill={`url(#${yrId})`} />
          <circle cx="180" cy="76" r="34" fill="#F59E0B" opacity="0.9" />
          <path d="M0 98 Q84 62 174 96 T360 88 V160 H0 Z" fill="#77B988" />
          <path d="M0 114 Q108 78 212 126 T360 106 V160 H0 Z" fill="#2E8B5C" />
          <path d="M0 136 Q130 110 248 134 T360 122 V160 H0 Z" fill="#1F6F49" />
          <path d="M148 160 Q168 132 184 118 Q194 108 178 96" stroke="#F6D7A7" strokeWidth="8" strokeLinecap="round" fill="none" />
        </svg>
      )}
    </div>
  );
}
