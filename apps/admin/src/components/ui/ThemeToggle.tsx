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
 * Selector tri-estado de esquema de color (Sistema / Claro / Oscuro) siguiendo Modern Web Guidance:
 * - Sincroniza `<meta name="color-scheme">` (que CSS refleja mediante `:has(> head > meta[...])`).
 * - Elimina la clave de `localStorage` al volver a `system` sin sobrescribirla cuando el SO cambia.
 * - Escucha `storage` entre pestañas y `prefers-color-scheme` para mostrar el estado actual del sistema.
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

  function selectPreference(next: ThemePreference) {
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

  return (
    <div className="theme-control" role="group" aria-label="Apariencia de color">
      <span className="theme-control-label">
        Tema{preference === 'system' ? ` (${systemDark ? 'oscuro' : 'claro'})` : ''}
      </span>
      <div className="theme-segmented">
        <button
          type="button"
          className={`theme-btn ${preference === 'system' ? 'active' : ''}`}
          aria-pressed={preference === 'system'}
          onClick={() => selectPreference('system')}
        >
          Sistema
        </button>
        <button
          type="button"
          className={`theme-btn ${preference === 'light' ? 'active' : ''}`}
          aria-pressed={preference === 'light'}
          onClick={() => selectPreference('light')}
        >
          Claro
        </button>
        <button
          type="button"
          className={`theme-btn ${preference === 'dark' ? 'active' : ''}`}
          aria-pressed={preference === 'dark'}
          onClick={() => selectPreference('dark')}
        >
          Oscuro
        </button>
      </div>
    </div>
  );
}
