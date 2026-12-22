import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { generateImageAsync } = require('@expo/image-utils');

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const mobileRoot = path.resolve(__dirname, '..');
const mascotDir = path.join(mobileRoot, 'assets', 'mascot');
const imagesDir = path.join(mobileRoot, 'assets', 'images');

const BG_COLOR = '#FBF9F4';

/**
 * Normaliza los 5 archivos fuente de Fósi a PNG 1024x1024 y genera los íconos base
 * (`icon.png`, `adaptive-icon.png`, `splash-icon.png`, `favicon.png`) desde `fosi-morning.png`.
 *
 * Uso:
 *   node scripts/prepare-fosi-assets.mjs --morning=... --afternoon=... --evening=... --late-night=... --completed=...
 * O sin flags para regenerar `assets/images/*` desde los PNG ya existentes en `assets/mascot/`.
 */
async function main() {
  fs.mkdirSync(mascotDir, { recursive: true });
  fs.mkdirSync(imagesDir, { recursive: true });

  const argMap = new Map();
  for (const arg of process.argv.slice(2)) {
    const match = arg.match(/^--([^=]+)=(.+)$/);
    if (match) {
      argMap.set(match[1], match[2]);
    }
  }

  const variants = [
    { key: 'morning', file: 'fosi-morning.png' },
    { key: 'afternoon', file: 'fosi-afternoon.png' },
    { key: 'evening', file: 'fosi-evening.png' },
    { key: 'late-night', file: 'fosi-late-night.png' },
    { key: 'completed', file: 'fosi-completed.png' },
  ];

  for (const variant of variants) {
    const inputPath = argMap.get(variant.key);
    const outPath = path.join(mascotDir, variant.file);

    if (inputPath) {
      if (!fs.existsSync(inputPath)) {
        throw new Error(`No existe el archivo de entrada para ${variant.key}: ${inputPath}`);
      }
      const normalized = await generateImageAsync(
        { projectRoot: mobileRoot, cacheType: `fosi-normalize-${Date.now()}` },
        {
          src: inputPath,
          width: 1024,
          height: 1024,
          resizeMode: 'cover',
          backgroundColor: BG_COLOR,
          removeTransparency: true,
        }
      );
      fs.writeFileSync(outPath, normalized.source);
      console.log(`Normalized ${variant.file} (${normalized.source.length} bytes)`);
    } else if (!fs.existsSync(outPath)) {
      throw new Error(`Falta ${outPath}. Pasa --${variant.key}=<ruta> para generarlo.`);
    }
  }

  const morningPath = path.join(mascotDir, 'fosi-morning.png');

  const [iconImg, adaptiveImg, splashImg, faviconImg] = await Promise.all([
    generateImageAsync(
      { projectRoot: mobileRoot, cacheType: `fosi-base-icon-${Date.now()}` },
      {
        src: morningPath,
        width: 1024,
        height: 1024,
        resizeMode: 'cover',
        backgroundColor: BG_COLOR,
        removeTransparency: true,
      }
    ),
    generateImageAsync(
      { projectRoot: mobileRoot, cacheType: `fosi-base-adaptive-${Date.now()}` },
      {
        src: morningPath,
        width: 1024,
        height: 1024,
        resizeMode: 'contain',
        backgroundColor: BG_COLOR,
        removeTransparency: true,
      }
    ),
    generateImageAsync(
      { projectRoot: mobileRoot, cacheType: `fosi-base-splash-${Date.now()}` },
      {
        src: morningPath,
        width: 1024,
        height: 1024,
        resizeMode: 'contain',
        backgroundColor: BG_COLOR,
        removeTransparency: true,
      }
    ),
    generateImageAsync(
      { projectRoot: mobileRoot, cacheType: `fosi-base-favicon-${Date.now()}` },
      {
        src: morningPath,
        width: 48,
        height: 48,
        resizeMode: 'cover',
        backgroundColor: BG_COLOR,
        removeTransparency: true,
      }
    ),
  ]);

  fs.writeFileSync(path.join(imagesDir, 'icon.png'), iconImg.source);
  fs.writeFileSync(path.join(imagesDir, 'adaptive-icon.png'), adaptiveImg.source);
  fs.writeFileSync(path.join(imagesDir, 'splash-icon.png'), splashImg.source);
  fs.writeFileSync(path.join(imagesDir, 'favicon.png'), faviconImg.source);

  console.log('Updated icon.png, adaptive-icon.png, splash-icon.png, favicon.png from fosi-morning.png');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
