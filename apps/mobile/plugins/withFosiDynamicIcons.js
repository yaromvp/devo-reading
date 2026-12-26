const fs = require('fs');
const path = require('path');
const {
  AndroidConfig,
  IOSConfig,
  withAndroidColors,
  withAndroidManifest,
  withDangerousMod,
  withInfoPlist,
  withXcodeProject,
} = require('expo/config-plugins');
const { generateImageAsync } = require('@expo/image-utils');

const FOSI_BACKGROUND_COLOR = '#162B22';
const FOSI_ANDROID_COLOR_NAME = 'fosi_icon_background';
const FOSI_RECEIVER_NAME = 'com.readingdevo.fosiicon.FosiIconReceiver';
const FOSI_UPDATE_ACTION = 'com.readingdevo.fosiicon.ACTION_UPDATE_ICON';

const FOSI_ICON_VARIANTS = [
  {
    mood: 'morning',
    sourceFile: 'fosi-morning.png',
    launcherSourceFile: 'launcher/fosi-launcher-morning.png',
    adaptiveSourceFile: 'adaptive/fosi-adaptive-morning.png',
    androidAliasSuffix: '.FosiIconMorning',
    androidResourceName: 'ic_launcher_fosi_morning',
    androidEnabledByDefault: true,
    iosAlternateIconName: null,
  },
  {
    mood: 'afternoon',
    sourceFile: 'fosi-afternoon.png',
    launcherSourceFile: 'launcher/fosi-launcher-afternoon.png',
    adaptiveSourceFile: 'adaptive/fosi-adaptive-afternoon.png',
    androidAliasSuffix: '.FosiIconAfternoon',
    androidResourceName: 'ic_launcher_fosi_afternoon',
    androidEnabledByDefault: false,
    iosAlternateIconName: 'FosiAfternoon',
  },
  {
    mood: 'evening',
    sourceFile: 'fosi-evening.png',
    launcherSourceFile: 'launcher/fosi-launcher-evening.png',
    adaptiveSourceFile: 'adaptive/fosi-adaptive-evening.png',
    androidAliasSuffix: '.FosiIconEvening',
    androidResourceName: 'ic_launcher_fosi_evening',
    androidEnabledByDefault: false,
    iosAlternateIconName: 'FosiEvening',
  },
  {
    mood: 'late_night',
    sourceFile: 'fosi-late-night.png',
    launcherSourceFile: 'launcher/fosi-launcher-late-night.png',
    adaptiveSourceFile: 'adaptive/fosi-adaptive-late-night.png',
    androidAliasSuffix: '.FosiIconLateNight',
    androidResourceName: 'ic_launcher_fosi_late_night',
    androidEnabledByDefault: false,
    iosAlternateIconName: 'FosiLateNight',
  },
  {
    mood: 'completed',
    sourceFile: 'fosi-completed.png',
    launcherSourceFile: 'launcher/fosi-launcher-completed.png',
    adaptiveSourceFile: 'adaptive/fosi-adaptive-completed.png',
    androidAliasSuffix: '.FosiIconCompleted',
    androidResourceName: 'ic_launcher_fosi_completed',
    androidEnabledByDefault: false,
    iosAlternateIconName: 'FosiCompleted',
  },
];

const ANDROID_DENSITIES = [
  { folder: 'mipmap-mdpi', legacySize: 48, adaptiveSize: 108 },
  { folder: 'mipmap-hdpi', legacySize: 72, adaptiveSize: 162 },
  { folder: 'mipmap-xhdpi', legacySize: 96, adaptiveSize: 216 },
  { folder: 'mipmap-xxhdpi', legacySize: 144, adaptiveSize: 324 },
  { folder: 'mipmap-xxxhdpi', legacySize: 192, adaptiveSize: 432 },
];

const IOS_ALTERNATE_ICON_SPECS = [
  { suffix: '@2x.png', size: 120 },
  { suffix: '@3x.png', size: 180 },
  { suffix: '~ipad@2x.png', size: 152 },
];

function isMainLauncherIntentFilter(intentFilter) {
  const actions = Array.isArray(intentFilter?.action) ? intentFilter.action : [];
  const categories = Array.isArray(intentFilter?.category) ? intentFilter.category : [];
  const hasMain = actions.some((a) => a?.$?.['android:name'] === 'android.intent.action.MAIN');
  const hasLauncher = categories.some(
    (c) => c?.$?.['android:name'] === 'android.intent.category.LAUNCHER'
  );
  return hasMain && hasLauncher;
}

/**
 * Transforma el AndroidManifest en memoria para declarar los 5 `<activity-alias>` de Fósi,
 * mover el intent MAIN/LAUNCHER fuera de MainActivity (evitando íconos duplicados),
 * solicitar RECEIVE_BOOT_COMPLETED y registrar `FosiIconReceiver`.
 */
function applyFosiAndroidManifest(manifest) {
  if (!manifest['uses-permission']) {
    manifest['uses-permission'] = [];
  }
  const hasBootPerm = manifest['uses-permission'].some(
    (perm) => perm?.$?.['android:name'] === 'android.permission.RECEIVE_BOOT_COMPLETED'
  );
  if (!hasBootPerm) {
    manifest['uses-permission'].push({
      $: { 'android:name': 'android.permission.RECEIVE_BOOT_COMPLETED' },
    });
  }

  const application = manifest.application?.[0];
  if (!application) {
    return manifest;
  }

  // 1. Mantener MainActivity exportada y con deep links, pero sin MAIN/LAUNCHER directo
  const activities = Array.isArray(application.activity) ? application.activity : [];
  const mainActivity = activities.find((act) => {
    const name = act?.$?.['android:name'] ?? '';
    return name === '.MainActivity' || name.endsWith('.MainActivity');
  });

  if (mainActivity) {
    mainActivity.$['android:exported'] = 'true';
    if (Array.isArray(mainActivity['intent-filter'])) {
      mainActivity['intent-filter'] = mainActivity['intent-filter'].filter(
        (filter) => !isMainLauncherIntentFilter(filter)
      );
    }
  }

  const targetActivityName = mainActivity?.$?.['android:name'] || '.MainActivity';

  // 2. Upsert de los 5 `<activity-alias>`
  const existingAliases = Array.isArray(application['activity-alias'])
    ? application['activity-alias']
    : [];
  const managedSuffixes = new Set(FOSI_ICON_VARIANTS.map((v) => v.androidAliasSuffix));
  const preservedAliases = existingAliases.filter(
    (alias) => !managedSuffixes.has(alias?.$?.['android:name'])
  );

  const fosiAliases = FOSI_ICON_VARIANTS.map((variant) => ({
    $: {
      'android:name': variant.androidAliasSuffix,
      'android:enabled': variant.androidEnabledByDefault ? 'true' : 'false',
      'android:exported': 'true',
      'android:icon': `@mipmap/${variant.androidResourceName}`,
      'android:roundIcon': `@mipmap/${variant.androidResourceName}`,
      'android:label': '@string/app_name',
      'android:targetActivity': targetActivityName,
    },
    'intent-filter': [
      {
        action: [{ $: { 'android:name': 'android.intent.action.MAIN' } }],
        category: [{ $: { 'android:name': 'android.intent.category.LAUNCHER' } }],
      },
    ],
  }));

  application['activity-alias'] = [...preservedAliases, ...fosiAliases];

  // 3. Upsert del BroadcastReceiver de Fósi (alarmas + boot + cambios de hora/zona)
  const existingReceivers = Array.isArray(application.receiver) ? application.receiver : [];
  const preservedReceivers = existingReceivers.filter(
    (receiver) => receiver?.$?.['android:name'] !== FOSI_RECEIVER_NAME
  );

  const fosiReceiver = {
    $: {
      'android:name': FOSI_RECEIVER_NAME,
      'android:enabled': 'true',
      'android:exported': 'false',
    },
    'intent-filter': [
      {
        action: [
          { $: { 'android:name': FOSI_UPDATE_ACTION } },
          { $: { 'android:name': 'android.intent.action.BOOT_COMPLETED' } },
          { $: { 'android:name': 'android.intent.action.TIME_SET' } },
          { $: { 'android:name': 'android.intent.action.TIMEZONE_CHANGED' } },
          { $: { 'android:name': 'android.intent.action.MY_PACKAGE_REPLACED' } },
        ],
      },
    ],
  };

  application.receiver = [...preservedReceivers, fosiReceiver];

  return manifest;
}

/**
 * Declara `CFBundleAlternateIcons` en `Info.plist` para iPhone y iPad.
 */
function applyFosiIosInfoPlist(infoPlist) {
  const alternateIcons = {};
  for (const variant of FOSI_ICON_VARIANTS) {
    if (!variant.iosAlternateIconName) continue;
    alternateIcons[variant.iosAlternateIconName] = {
      CFBundleIconFiles: [variant.iosAlternateIconName],
      UIPrerenderedIcon: false,
    };
  }

  for (const key of ['CFBundleIcons', 'CFBundleIcons~ipad']) {
    const existing = infoPlist[key] && typeof infoPlist[key] === 'object' ? infoPlist[key] : {};
    const existingAlternates =
      existing.CFBundleAlternateIcons && typeof existing.CFBundleAlternateIcons === 'object'
        ? existing.CFBundleAlternateIcons
        : {};
    infoPlist[key] = {
      ...existing,
      CFBundleAlternateIcons: {
        ...existingAlternates,
        ...alternateIcons,
      },
    };
  }

  return infoPlist;
}

function getIosAlternateIconFilenames() {
  const names = [];
  for (const variant of FOSI_ICON_VARIANTS) {
    if (!variant.iosAlternateIconName) continue;
    for (const spec of IOS_ALTERNATE_ICON_SPECS) {
      names.push(`${variant.iosAlternateIconName}${spec.suffix}`);
    }
  }
  return names;
}

function withFosiAndroidColors(config) {
  return withAndroidColors(config, (modConfig) => {
    modConfig.modResults = AndroidConfig.Colors.assignColorValue(modConfig.modResults, {
      name: FOSI_ANDROID_COLOR_NAME,
      value: FOSI_BACKGROUND_COLOR,
    });
    modConfig.modResults = AndroidConfig.Colors.assignColorValue(modConfig.modResults, {
      name: 'splashscreen_background',
      value: FOSI_BACKGROUND_COLOR,
    });
    return modConfig;
  });
}

function withFosiAndroidResources(config) {
  return withDangerousMod(config, [
    'android',
    async (modConfig) => {
      const projectRoot = modConfig.modRequest.projectRoot;
      const resDir = path.join(modConfig.modRequest.platformProjectRoot, 'app', 'src', 'main', 'res');
      const anydpiDir = path.join(resDir, 'mipmap-anydpi-v26');
      fs.mkdirSync(anydpiDir, { recursive: true });

      for (const variant of FOSI_ICON_VARIANTS) {
        const legacySrcPath = path.join(projectRoot, 'assets', 'mascot', variant.launcherSourceFile);
        const adaptiveSrcPath = path.join(projectRoot, 'assets', 'mascot', variant.adaptiveSourceFile);
        if (!fs.existsSync(legacySrcPath)) {
          throw new Error(
            `[withFosiDynamicIcons] No se encontró el asset launcher de Fósi requerido: ${legacySrcPath}`
          );
        }
        if (!fs.existsSync(adaptiveSrcPath)) {
          throw new Error(
            `[withFosiDynamicIcons] No se encontró el asset adaptativo de Fósi requerido: ${adaptiveSrcPath}`
          );
        }

        // Generar densidades legacy (opaco #162B22) + foreground adaptativo (transparente + resplandor)
        for (const density of ANDROID_DENSITIES) {
          const densityDir = path.join(resDir, density.folder);
          fs.mkdirSync(densityDir, { recursive: true });

          const [legacyImg, adaptiveImg] = await Promise.all([
            generateImageAsync(
              { projectRoot, cacheType: 'fosi-android-legacy-v2' },
              {
                src: legacySrcPath,
                width: density.legacySize,
                height: density.legacySize,
                resizeMode: 'cover',
                backgroundColor: FOSI_BACKGROUND_COLOR,
                removeTransparency: true,
              }
            ),
            generateImageAsync(
              { projectRoot, cacheType: 'fosi-android-adaptive-v2' },
              {
                src: adaptiveSrcPath,
                width: density.adaptiveSize,
                height: density.adaptiveSize,
                resizeMode: 'contain',
                backgroundColor: 'transparent',
                removeTransparency: false,
              }
            ),
          ]);

          fs.writeFileSync(
            path.join(densityDir, `${variant.androidResourceName}.png`),
            legacyImg.source
          );
          fs.writeFileSync(
            path.join(densityDir, `${variant.androidResourceName}_foreground.png`),
            adaptiveImg.source
          );
        }

        // Generar XML de adaptive icon (API 26+)
        const adaptiveXml = [
          '<?xml version="1.0" encoding="utf-8"?>',
          '<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">',
          `  <background android:drawable="@color/${FOSI_ANDROID_COLOR_NAME}" />`,
          `  <foreground android:drawable="@mipmap/${variant.androidResourceName}_foreground" />`,
          '</adaptive-icon>',
          '',
        ].join('\n');

        fs.writeFileSync(path.join(anydpiDir, `${variant.androidResourceName}.xml`), adaptiveXml, 'utf8');
      }

      return modConfig;
    },
  ]);
}

function withFosiAndroidManifestMod(config) {
  return withAndroidManifest(config, (modConfig) => {
    applyFosiAndroidManifest(modConfig.modResults.manifest);
    return modConfig;
  });
}

function withFosiIosResources(config) {
  return withDangerousMod(config, [
    'ios',
    async (modConfig) => {
      const projectRoot = modConfig.modRequest.projectRoot;
      const iosProjectName = modConfig.modRequest.projectName || 'Lumbrera';
      const targetDir = path.join(
        modConfig.modRequest.platformProjectRoot,
        iosProjectName,
        'FosiAlternateIcons'
      );
      fs.mkdirSync(targetDir, { recursive: true });

      for (const variant of FOSI_ICON_VARIANTS) {
        if (!variant.iosAlternateIconName) continue;
        const srcPath = path.join(projectRoot, 'assets', 'mascot', variant.launcherSourceFile);
        if (!fs.existsSync(srcPath)) {
          throw new Error(
            `[withFosiDynamicIcons] No se encontró el asset launcher iOS de Fósi requerido: ${srcPath}`
          );
        }

        for (const spec of IOS_ALTERNATE_ICON_SPECS) {
          const generated = await generateImageAsync(
            { projectRoot, cacheType: 'fosi-ios-alternate-v2' },
            {
              src: srcPath,
              width: spec.size,
              height: spec.size,
              resizeMode: 'cover',
              backgroundColor: FOSI_BACKGROUND_COLOR,
              removeTransparency: true,
            }
          );

          const outFile = path.join(targetDir, `${variant.iosAlternateIconName}${spec.suffix}`);
          fs.writeFileSync(outFile, generated.source);
        }
      }

      return modConfig;
    },
  ]);
}

function withFosiIosXcodeProject(config) {
  return withXcodeProject(config, (modConfig) => {
    const project = modConfig.modResults;
    const iosProjectName = modConfig.modRequest.projectName || 'Lumbrera';
    const groupPath = `${iosProjectName}/FosiAlternateIcons`;

    IOSConfig.XcodeUtils.ensureGroupRecursively(project, groupPath);

    for (const filename of getIosAlternateIconFilenames()) {
      const relativeFilepath = `${groupPath}/${filename}`;
      if (!project.hasFile(relativeFilepath)) {
        IOSConfig.XcodeUtils.addResourceFileToGroup({
          filepath: relativeFilepath,
          groupName: groupPath,
          project,
          isBuildFile: true,
          verbose: false,
        });
      }
    }

    return modConfig;
  });
}

function withFosiIosInfoPlistMod(config) {
  return withInfoPlist(config, (modConfig) => {
    applyFosiIosInfoPlist(modConfig.modResults);
    return modConfig;
  });
}

function withFosiDynamicIcons(config) {
  let nextConfig = withFosiAndroidColors(config);
  nextConfig = withFosiAndroidResources(nextConfig);
  nextConfig = withFosiAndroidManifestMod(nextConfig);
  nextConfig = withFosiIosResources(nextConfig);
  nextConfig = withFosiIosXcodeProject(nextConfig);
  nextConfig = withFosiIosInfoPlistMod(nextConfig);
  return nextConfig;
}

module.exports = withFosiDynamicIcons;
module.exports.FOSI_BACKGROUND_COLOR = FOSI_BACKGROUND_COLOR;
module.exports.FOSI_ICON_VARIANTS = FOSI_ICON_VARIANTS;
module.exports.applyFosiAndroidManifest = applyFosiAndroidManifest;
module.exports.applyFosiIosInfoPlist = applyFosiIosInfoPlist;
module.exports.getIosAlternateIconFilenames = getIosAlternateIconFilenames;
