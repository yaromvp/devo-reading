import { Alert, Platform, Share } from 'react-native';
import * as Clipboard from 'expo-clipboard';

/**
 * Muestra un diálogo de confirmación compatible con iOS, Android y Expo Web.
 * En Web `Alert.alert` es un no-op en react-native-web, por lo que usa `window.confirm`.
 */
export function confirmAction(params: {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  onConfirm: () => void | Promise<void>;
}): void {
  const {
    title,
    message,
    confirmLabel = 'Confirmar',
    cancelLabel = 'Cancelar',
    destructive = false,
    onConfirm,
  } = params;

  if (Platform.OS === 'web' && typeof window !== 'undefined' && typeof window.confirm === 'function') {
    const accepted = window.confirm(`${title}\n\n${message}`);
    if (accepted) {
      void onConfirm();
    }
    return;
  }

  Alert.alert(title, message, [
    { text: cancelLabel, style: 'cancel' },
    {
      text: confirmLabel,
      style: destructive ? 'destructive' : 'default',
      onPress: () => {
        void onConfirm();
      },
    },
  ]);
}

/**
 * Muestra un aviso simple compatible con móvil y Expo Web.
 */
export function showAlertMessage(
  title: string,
  message: string,
  onDismiss?: () => void,
  buttonLabel = 'Aceptar'
): void {
  if (Platform.OS === 'web' && typeof window !== 'undefined' && typeof window.alert === 'function') {
    window.alert(`${title}\n\n${message}`);
    onDismiss?.();
    return;
  }
  Alert.alert(
    title,
    message,
    onDismiss ? [{ text: buttonLabel, onPress: onDismiss }] : undefined
  );
}

/**
 * Comparte un texto usando la hoja nativa en móvil, o lo copia al portapapeles en Web
 * si el navegador no soporta Web Share API.
 */
export async function shareOrCopyMessage(message: string): Promise<'shared' | 'copied'> {
  if (Platform.OS === 'web') {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({ text: message });
        return 'shared';
      } catch {
        // Si el usuario cancela o falla Web Share, hacemos fallback a portapapeles
      }
    }
    await Clipboard.setStringAsync(message);
    return 'copied';
  }

  await Share.share({ message });
  return 'shared';
}
