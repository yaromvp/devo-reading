import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { isMascotMood, type MascotMood } from '@reading-devo/shared';
import {
  getCurrentNativeFosiIconState,
  isFosiAutoBackgroundSupported,
  isFosiIconSupported,
  setManualNativeFosiIconState,
  syncNativeFosiIconState,
} from './fosiIconNative';

export const FOSI_DYNAMIC_ICON_STORAGE_KEY = '@reading_devo/fosi_dynamic_icon_enabled_v1';

export interface MascotIconAdapter {
  platformOs: 'android' | 'ios' | 'web' | string;
  isSupported: () => boolean;
  isAutoBackgroundSupported: () => boolean;
  getCurrentIconState: () => Promise<MascotMood | null>;
  syncState: (lastReadDate: string | null, dynamicEnabled: boolean) => Promise<MascotMood | null>;
  setManualIconState: (mood: MascotMood) => Promise<boolean>;
}

export interface MascotIconStorage {
  getItem: (key: string) => Promise<string | null>;
  setItem: (key: string, value: string) => Promise<void>;
}

const defaultAdapter: MascotIconAdapter = {
  platformOs: Platform.OS,
  isSupported: isFosiIconSupported,
  isAutoBackgroundSupported: isFosiAutoBackgroundSupported,
  getCurrentIconState: getCurrentNativeFosiIconState,
  syncState: syncNativeFosiIconState,
  setManualIconState: setManualNativeFosiIconState,
};

let activeAdapter: MascotIconAdapter = defaultAdapter;
let activeStorage: MascotIconStorage = AsyncStorage;

export function __setMascotIconTestDeps(deps: {
  adapter?: MascotIconAdapter;
  storage?: MascotIconStorage;
}): void {
  activeAdapter = deps.adapter ?? defaultAdapter;
  activeStorage = deps.storage ?? AsyncStorage;
}

export function __resetMascotIconTestDeps(): void {
  activeAdapter = defaultAdapter;
  activeStorage = AsyncStorage;
}

export interface MascotIconRuntimeInfo {
  supported: boolean;
  autoBackgroundSupported: boolean;
  platformOs: string;
  currentDeviceIcon: MascotMood | null;
}

export async function getDynamicIconEnabled(): Promise<boolean> {
  try {
    const raw = await activeStorage.getItem(FOSI_DYNAMIC_ICON_STORAGE_KEY);
    if (raw === 'false') return false;
    if (raw === 'true') return true;
  } catch (err) {
    console.warn('[mascotIconService] Error leyendo preferencia de ícono dinámico:', err);
  }
  // Por defecto activado en Android (cambio automático en segundo plano).
  return activeAdapter.platformOs === 'android';
}

export async function setDynamicIconEnabled(enabled: boolean): Promise<void> {
  try {
    await activeStorage.setItem(FOSI_DYNAMIC_ICON_STORAGE_KEY, enabled ? 'true' : 'false');
  } catch (err) {
    console.warn('[mascotIconService] Error guardando preferencia de ícono dinámico:', err);
  }
}

export async function getMascotIconRuntimeInfo(): Promise<MascotIconRuntimeInfo> {
  const supported = activeAdapter.isSupported();
  const autoBackgroundSupported = activeAdapter.isAutoBackgroundSupported();

  if (!supported) {
    return {
      supported: false,
      autoBackgroundSupported: false,
      platformOs: activeAdapter.platformOs,
      currentDeviceIcon: null,
    };
  }

  try {
    const current = await activeAdapter.getCurrentIconState();
    return {
      supported,
      autoBackgroundSupported,
      platformOs: activeAdapter.platformOs,
      currentDeviceIcon: isMascotMood(current) ? current : 'morning',
    };
  } catch {
    return {
      supported,
      autoBackgroundSupported,
      platformOs: activeAdapter.platformOs,
      currentDeviceIcon: null,
    };
  }
}

/**
 * Sincroniza el estado de lectura de hoy con el controlador nativo del dispositivo.
 * - En Android: guarda `lastReadDate` y `dynamicEnabled` en SharedPreferences, programa
 *   las transiciones en segundo plano y difiere el cambio de alias hasta `onStop` si la app está abierta.
 * - En iOS: no fuerza cambios automáticos para evitar el diálogo modal nativo de Apple;
 *   solo consulta el ícono actual.
 */
export async function syncMascotIconWithDevice(params: {
  hasReadToday: boolean;
  todayIso: string;
  dynamicEnabled: boolean;
}): Promise<{ ok: boolean; resolvedIcon: MascotMood | null }> {
  if (!activeAdapter.isSupported()) {
    return { ok: false, resolvedIcon: null };
  }

  if (!activeAdapter.isAutoBackgroundSupported()) {
    const current = await activeAdapter.getCurrentIconState().catch(() => null);
    return { ok: true, resolvedIcon: isMascotMood(current) ? current : null };
  }

  try {
    const lastReadDate = params.hasReadToday ? params.todayIso : null;
    const resolved = await activeAdapter.syncState(lastReadDate, params.dynamicEnabled);
    return { ok: true, resolvedIcon: isMascotMood(resolved) ? resolved : null };
  } catch (err) {
    console.warn('[mascotIconService] Error sincronizando ícono nativo de Fósi:', err);
    return { ok: false, resolvedIcon: null };
  }
}

/**
 * Aplica manualmente uno de los 5 íconos de Fósi.
 * - En iOS: llama a `UIApplication.setAlternateIconName` (acción explícita del usuario desde Perfil).
 * - En Android: solicita el estado deseado (aplicado al salir a segundo plano).
 */
export async function applyManualMascotIcon(
  mood: MascotMood
): Promise<{ ok: boolean; error: string | null }> {
  if (!activeAdapter.isSupported()) {
    return {
      ok: false,
      error: 'El cambio de ícono nativo solo está disponible en la app instalada en Android o iOS.',
    };
  }

  try {
    const applied = await activeAdapter.setManualIconState(mood);
    if (!applied) {
      return {
        ok: false,
        error: 'Tu dispositivo no permitió cambiar el ícono de la aplicación.',
      };
    }
    return { ok: true, error: null };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'No se pudo aplicar el ícono de Fósi.',
    };
  }
}
