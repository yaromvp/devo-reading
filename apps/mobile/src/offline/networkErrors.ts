let currentOnlineState = true;

/**
 * Actualiza el estado de red conocido desde `OfflineContext` (`expo-network` / Web `online`/`offline`).
 */
export function setGlobalOnlineState(isOnline: boolean): void {
  currentOnlineState = isOnline;
}

/**
 * Devuelve la última conectividad conocida para que los servicios puedan decidir
 * de inmediato si operar contra caché/cola local sin esperar timeouts largos.
 */
export function getGlobalOnlineState(): boolean {
  return currentOnlineState;
}

/**
 * Clasifica si un error devuelto por Supabase / fetch corresponde a falta de red o timeout
 * (y por lo tanto debe activar el modo offline / reintento sin perder datos).
 */
export function isLikelyNetworkError(error: unknown): boolean {
  if (!error) return false;

  if (!currentOnlineState) {
    return true;
  }

  let message = '';
  let status: number | undefined;

  if (typeof error === 'string') {
    message = error;
  } else if (typeof error === 'object') {
    const record = error as Record<string, unknown>;
    if (typeof record.message === 'string') {
      message = record.message;
    }
    if (typeof record.details === 'string' && !message) {
      message = record.details;
    }
    if (typeof record.status === 'number') {
      status = record.status;
    }
  }

  if (status === 0) return true;

  const lower = message.toLowerCase();
  return (
    lower.includes('network request failed') ||
    lower.includes('failed to fetch') ||
    lower.includes('fetch failed') ||
    lower.includes('networkerror') ||
    lower.includes('network error') ||
    lower.includes('the internet connection appears to be offline') ||
    lower.includes('not connected to the internet') ||
    lower.includes('unable to resolve host') ||
    lower.includes('econnrefused') ||
    lower.includes('enotfound') ||
    lower.includes('etimedout') ||
    lower.includes('timed out') ||
    lower.includes('aborterror') ||
    lower.includes('load failed') ||
    lower.includes('socket hang up')
  );
}
