import AsyncStorage from '@react-native-async-storage/async-storage';

const TOUR_STORAGE_PREFIX = 'lumbrera:onboarding_tour_v1';

interface StorageLike {
  getItem: (key: string) => Promise<string | null>;
  setItem: (key: string, value: string) => Promise<void>;
  removeItem: (key: string) => Promise<void>;
}

let storageImpl: StorageLike = AsyncStorage;
let replayRequested = false;

function buildTourKey(userId: string): string {
  return `${TOUR_STORAGE_PREFIX}:${userId}`;
}

export async function hasCompletedOnboardingTour(userId: string): Promise<boolean> {
  if (!userId) return true;
  try {
    const value = await storageImpl.getItem(buildTourKey(userId));
    return value === '1';
  } catch {
    // Si falla el almacenamiento local, no bloquear al usuario en un bucle infinito de tour
    return true;
  }
}

export async function markOnboardingTourCompleted(userId: string): Promise<void> {
  if (!userId) return;
  try {
    await storageImpl.setItem(buildTourKey(userId), '1');
  } catch {
    // No interrumpir el cierre del recorrido si falla escritura
  }
}

export async function resetOnboardingTour(userId: string): Promise<void> {
  if (!userId) return;
  try {
    await storageImpl.removeItem(buildTourKey(userId));
  } catch {
    // Ignorar error de limpieza
  }
}

export function requestOnboardingTourReplay(): void {
  replayRequested = true;
}

export function consumeOnboardingTourReplay(): boolean {
  if (!replayRequested) return false;
  replayRequested = false;
  return true;
}

export function __setOnboardingTourTestDeps(deps: { storage?: StorageLike }): void {
  if (deps.storage) {
    storageImpl = deps.storage;
  }
}

export function __resetOnboardingTourTestDeps(): void {
  storageImpl = AsyncStorage;
  replayRequested = false;
}
