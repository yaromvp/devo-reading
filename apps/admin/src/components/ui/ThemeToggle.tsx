import { useEffect, useState } from 'react';
import type { ThemePreference } from '@reading-devo/shared';

const STORAGE_KEY = 'color-scheme';

function readStoredPreference(): ThemePreference {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (stored === 'light' || stored === 'dark') {
      return stored;
    }
  } catch {
    // Ignorar si localStorage está bloqueado
  }
  return 'system';
}

function applyColorSchemeMeta(pref: ThemePreference): void {
  const content = pref === 'system' ? 'light dark' : pref;
  let meta = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');
  if (!meta) {
    meta = document.createElement('meta');
    meta.name = 'color-scheme';
    document.head.appendChild(meta);
  }
  meta.content = content;
}

/**
 * Selector 2-estados de esquema de color (Sol / Luna) siguiendo Modern Web Guidance (`dark-mode-toggle`):
 * - Sincroniza `<meta name="color-scheme">` (que CSS refleja mediante `:has(> head > meta[...])`).
 * - Al seleccionar el tema que coincide con la preferencia actual del SO, elimina la clave en
 *   `localStorage` y vuelve a `'system'` (`light dark`), sin fijar el tema innecesariamente.
 * - Escucha `storage` entre pestañas y `prefers-color-scheme` sin borrar overrides cuando el SO cambia.
 */
export function ThemeToggle() {
  const [preference, setPreference] = useState<ThemePreference>(() =>
    typeof window !== 'undefined' ? readStoredPreference() : 'system'
  );
  const [systemDark, setSystemDark] = useState<boolean>(() =>
    typeof window !== 'undefined'
      ? window.matchMedia('(prefers-color-scheme: dark)').matches
      : false
  );

  useEffect(() => {
    applyColorSchemeMeta(preference);
  }, [preference]);

  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const handleMediaChange = (event: MediaQueryListEvent) => {
      setSystemDark(event.matches);
    };
    media.addEventListener('change', handleMediaChange);

    const handleStorage = (event: StorageEvent) => {
      if (event.key === STORAGE_KEY) {
        setPreference(readStoredPreference());
      }
    };
    window.addEventListener('storage', handleStorage);

    return () => {
      media.removeEventListener('change', handleMediaChange);
      window.removeEventListener('storage', handleStorage);
    };
  }, []);

  function selectScheme(target: 'light' | 'dark') {
    const systemScheme: 'light' | 'dark' = systemDark ? 'dark' : 'light';
    const next: ThemePreference = target === systemScheme ? 'system' : target;
    setPreference(next);
    try {
      if (next === 'system') {
        window.localStorage.removeItem(STORAGE_KEY);
      } else {
        window.localStorage.setItem(STORAGE_KEY, next);
      }
    } catch {
      // Aplicar tema en sesión aunque no se pueda persistir
    }
  }

  const resolvedDark = preference === 'dark' || (preference === 'system' && systemDark);

  return (
    <div className="theme-control" role="group" aria-label="Apariencia de color">
      <div className="theme-segmented">
        <button
          type="button"
          className={`theme-btn ${!resolvedDark ? 'active' : ''}`}
          aria-pressed={!resolvedDark}
          aria-label="Tema claro"
          title="Tema claro"
          onClick={() => selectScheme('light')}
        >
          <svg
            width="15"
            height="15"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <circle cx="12" cy="12" r="4" />
            <path d="M12 2v2" />
            <path d="M12 20v2" />
            <path d="m4.93 4.93 1.41 1.41" />
            <path d="m17.66 17.66 1.41 1.41" />
            <path d="M2 12h2" />
            <path d="M20 12h2" />
            <path d="m6.34 17.66-1.41 1.41" />
            <path d="m19.07 4.93-1.41 1.41" />
          </svg>
        </button>
        <button
          type="button"
          className={`theme-btn ${resolvedDark ? 'active' : ''}`}
          aria-pressed={resolvedDark}
          aria-label="Tema oscuro"
          title="Tema oscuro"
          onClick={() => selectScheme('dark')}
        >
          <svg
            width="15"
            height="15"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />
          </svg>
        </button>
      </div>
    </div>
  );
}
