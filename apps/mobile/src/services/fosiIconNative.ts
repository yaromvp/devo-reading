import { requireOptionalNativeModule } from 'expo-modules-core';
import { isMascotMood, type MascotMood } from '@reading-devo/shared';

interface FosiIconNativeModule {
  isSupported(): boolean;
  isAutoBackgroundSupported(): boolean;
  getCurrentIconState(): Promise<string | null>;
  syncState(lastReadDate: string | null, dynamicEnabled: boolean): Promise<string>;
  setManualIconState(mood: string): Promise<boolean>;
}

const nativeModule = requireOptionalNativeModule<FosiIconNativeModule>('FosiIcon');

export function isFosiIconSupported(): boolean {
  if (!nativeModule) return false;
  try {
    return Boolean(nativeModule.isSupported());
  } catch {
    return false;
  }
}

export function isFosiAutoBackgroundSupported(): boolean {
  if (!nativeModule) return false;
  try {
    return Boolean(nativeModule.isAutoBackgroundSupported());
  } catch {
    return false;
  }
}

export async function getCurrentNativeFosiIconState(): Promise<MascotMood | null> {
  if (!nativeModule) return null;
  try {
    const value = await nativeModule.getCurrentIconState();
    return isMascotMood(value) ? value : null;
  } catch {
    return null;
  }
}

export async function syncNativeFosiIconState(
  lastReadDate: string | null,
  dynamicEnabled: boolean
): Promise<MascotMood | null> {
  if (!nativeModule) return null;
  const resolved = await nativeModule.syncState(lastReadDate, dynamicEnabled);
  return isMascotMood(resolved) ? resolved : null;
}

export async function setManualNativeFosiIconState(mood: MascotMood): Promise<boolean> {
  if (!nativeModule) return false;
  return nativeModule.setManualIconState(mood);
}
