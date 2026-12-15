import * as Clipboard from 'expo-clipboard';
import * as IntentLauncher from 'expo-intent-launcher';
import { Linking, Platform } from 'react-native';
import { getYapeLaunchUrls, YAPE_DONATION_INFO } from './yapeDonationConfig';

export { getYapeLaunchUrls, YAPE_DONATION_INFO };

export type OpenYapeResult =
  | { status: 'opened_app' }
  | { status: 'web_only'; message: string }
  | { status: 'manual_open'; message: string; canOpenStore: boolean };

/**
 * Copia el número Yape (sin espacios) al portapapeles.
 */
export async function copyYapePhoneNumber(): Promise<boolean> {
  try {
    await Clipboard.setStringAsync(YAPE_DONATION_INFO.phoneNumber);
    return true;
  } catch {
    return false;
  }
}

/**
 * Abre la tienda (Google Play / App Store) solo cuando el usuario lo solicita explícitamente.
 */
export async function openYapeStore(): Promise<boolean> {
  const plan = getYapeLaunchUrls(Platform.OS);
  if (!plan.storeUrl) return false;
  try {
    await Linking.openURL(plan.storeUrl);
    return true;
  } catch {
    return false;
  }
}

async function tryLaunchYapeOnAndroid(packageName: string): Promise<boolean> {
  try {
    // En Android 11+ requiere <queries><package android:name="..." /></queries>
    // (configurado en plugins/withYapeAndroidQueries.js para builds nativos / APK).
    await Promise.resolve(IntentLauncher.openApplication(packageName));
    return true;
  } catch {
    return false;
  }
}

/**
 * Copia el número de Yape y trata de abrir la aplicación Yape directamente.
 * Si no es posible abrirla (p. ej. Android 11+ dentro de Expo Go o Yape no instalado),
 * NO redirige a la fuerza a la tienda: deja el número copiado y muestra un aviso claro.
 */
export async function copyAndOpenYapeApp(): Promise<{
  copied: boolean;
  launch: OpenYapeResult;
}> {
  const copied = await copyYapePhoneNumber();
  const plan = getYapeLaunchUrls(Platform.OS);

  if (Platform.OS === 'web') {
    return {
      copied,
      launch: {
        status: 'web_only',
        message: copied
          ? `Número ${YAPE_DONATION_INFO.formattedPhoneNumber} copiado. Abre Yape en tu celular y pega el número para yapeárselo a ${YAPE_DONATION_INFO.recipientName}.`
          : `Abre Yape en tu celular e ingresa el número ${YAPE_DONATION_INFO.formattedPhoneNumber} (${YAPE_DONATION_INFO.recipientName}).`,
      },
    };
  }

  if (Platform.OS === 'android' && plan.androidPackage) {
    const openedByPackage = await tryLaunchYapeOnAndroid(plan.androidPackage);
    if (openedByPackage) {
      return { copied, launch: { status: 'opened_app' } };
    }
  }

  for (const url of plan.appUrls) {
    try {
      if (Platform.OS === 'ios') {
        const supported = await Linking.canOpenURL(url);
        if (!supported) continue;
      }
      await Linking.openURL(url);
      return { copied, launch: { status: 'opened_app' } };
    } catch {
      // Intenta el siguiente esquema candidato
    }
  }

  return {
    copied,
    launch: {
      status: 'manual_open',
      canOpenStore: Boolean(plan.storeUrl),
      message: copied
        ? `El número ${YAPE_DONATION_INFO.formattedPhoneNumber} ya fue copiado. Abre tu app Yape manualmente y pega el número para yapear a ${YAPE_DONATION_INFO.recipientName}.`
        : `Abre tu app Yape manualmente e ingresa el número ${YAPE_DONATION_INFO.formattedPhoneNumber} (${YAPE_DONATION_INFO.recipientName}).`,
    },
  };
}
