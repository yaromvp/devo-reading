const { withAndroidManifest } = require('expo/config-plugins');

const YAPE_PACKAGE_NAME = 'com.bcp.innovacxion.yapeapp';

/**
 * Expo Config Plugin que declara <package android:name="com.bcp.innovacxion.yapeapp" />
 * dentro de <queries> en AndroidManifest.xml para permitir abrir Yape en Android 11+ (API 30+).
 */
function withYapeAndroidQueries(config) {
  return withAndroidManifest(config, (modConfig) => {
    const manifest = modConfig.modResults.manifest;
    if (!manifest.queries) {
      manifest.queries = [{}];
    }
    if (!Array.isArray(manifest.queries) || manifest.queries.length === 0) {
      manifest.queries = [{}];
    }

    const firstQueries = manifest.queries[0];
    if (!Array.isArray(firstQueries.package)) {
      firstQueries.package = [];
    }

    const alreadyDeclared = firstQueries.package.some(
      (pkg) => pkg?.$?.['android:name'] === YAPE_PACKAGE_NAME
    );

    if (!alreadyDeclared) {
      firstQueries.package.push({
        $: { 'android:name': YAPE_PACKAGE_NAME },
      });
    }

    return modConfig;
  });
}

module.exports = withYapeAndroidQueries;
