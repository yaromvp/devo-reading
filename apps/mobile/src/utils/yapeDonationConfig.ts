export interface YapeDonationInfo {
  phoneNumber: string;
  formattedPhoneNumber: string;
  recipientName: string;
  androidPackage: string;
  androidStoreUrl: string;
  iosStoreUrl: string;
}

export const YAPE_DONATION_INFO: YapeDonationInfo = {
  phoneNumber: '962970894',
  formattedPhoneNumber: '962 970 894',
  recipientName: 'Yarom Vargas',
  androidPackage: 'com.bcp.innovacxion.yapeapp',
  androidStoreUrl:
    'https://play.google.com/store/apps/details?id=com.bcp.innovacxion.yapeapp',
  iosStoreUrl: 'https://apps.apple.com/pe/app/yape/id1147249919',
};

export interface YapeLaunchPlan {
  androidPackage: string | null;
  appUrls: string[];
  storeUrl: string | null;
}

/**
 * Devuelve el plan de apertura de Yape según plataforma:
 * - Android: paquete para expo-intent-launcher + esquema yape:// + Play Store opcional.
 * - iOS: esquema yape:// + App Store opcional.
 * - Web: sin deep link móvil.
 */
export function getYapeLaunchUrls(platform: string): YapeLaunchPlan {
  if (platform === 'android') {
    return {
      androidPackage: YAPE_DONATION_INFO.androidPackage,
      appUrls: ['yape://'],
      storeUrl: YAPE_DONATION_INFO.androidStoreUrl,
    };
  }

  if (platform === 'ios') {
    return {
      androidPackage: null,
      appUrls: ['yape://'],
      storeUrl: YAPE_DONATION_INFO.iosStoreUrl,
    };
  }

  return {
    androidPackage: null,
    appUrls: [],
    storeUrl: null,
  };
}
