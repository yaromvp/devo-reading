import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { generateImageAsync } = require('@expo/image-utils');
const { PNG } = require('pngjs');

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const mobileRoot = path.resolve(__dirname, '..');
const mascotDir = path.join(mobileRoot, 'assets', 'mascot');
const launcherDir = path.join(mascotDir, 'launcher');
const adaptiveDir = path.join(mascotDir, 'adaptive');
const imagesDir = path.join(mobileRoot, 'assets', 'images');

// Bosque oscuro de Lumbrera (#162B22)
const FOREST_BG = { r: 22, g: 43, b: 34 };
const GLOW_GOLD = { r: 251, g: 191, b: 36 };
const GLOW_AMBER = { r: 245, g: 158, b: 11 };

const VARIANTS = [
  {
    key: 'morning',
    file: 'fosi-morning.png',
    launcherFile: 'fosi-launcher-morning.png',
    adaptiveFile: 'fosi-adaptive-morning.png',
    keepSmoke: false,
    glowAlpha: 0.30,
    glowRadius: 0.42,
    glowCenterY: 0.46,
  },
  {
    key: 'afternoon',
    file: 'fosi-afternoon.png',
    launcherFile: 'fosi-launcher-afternoon.png',
    adaptiveFile: 'fosi-adaptive-afternoon.png',
    keepSmoke: false,
    glowAlpha: 0.22,
    glowRadius: 0.39,
    glowCenterY: 0.47,
  },
  {
    key: 'evening',
    file: 'fosi-evening.png',
    launcherFile: 'fosi-launcher-evening.png',
    adaptiveFile: 'fosi-adaptive-evening.png',
    keepSmoke: false,
    glowAlpha: 0.14,
    glowRadius: 0.35,
    glowCenterY: 0.50,
  },
  {
    key: 'late-night',
    file: 'fosi-late-night.png',
    launcherFile: 'fosi-launcher-late-night.png',
    adaptiveFile: 'fosi-adaptive-late-night.png',
    keepSmoke: true,
    glowAlpha: 0.11,
    glowRadius: 0.30,
    glowCenterY: 0.56,
  },
  {
    key: 'completed',
    file: 'fosi-completed.png',
    launcherFile: 'fosi-launcher-completed.png',
    adaptiveFile: 'fosi-adaptive-completed.png',
    keepSmoke: false,
    glowAlpha: 0.44,
    glowRadius: 0.45,
    glowCenterY: 0.45,
  },
];

function clampByte(val) {
  return val < 0 ? 0 : val > 255 ? 255 : Math.round(val);
}

/**
 * Clasifica si un píxel alcanzable desde los bordes pertenece al fondo crema
 * o al disco amarillo pastel detrás de la llama.
 */
function isBackgroundOrHaloPixel(r, g, b, keepSmoke) {
  if (keepSmoke) {
    // En late_night el humito es gris neutro suave (r <= 238, r - b <= 14),
    // mientras que el fondo crema (249,248,242) y el halo melocotón alrededor de la brasita
    // (252..255, 238..245, 200..225) tienen r >= 239 y b >= 158.
    // El contorno de la llama tiene b ~ 56, así que queda 100% protegido.
    return r >= 239 && g >= 220 && b >= 158;
  }

  // En los otros 4 estados eliminamos tanto el fondo crema (249,248,242) como el
  // disco amarillo pálido y su borde (253, 236, 168) detrás de la llama.
  // La llama saturada y las estrellas doradas tienen b <= 125.
  return r >= 238 && g >= 218 && b >= 145;
}

/**
 * Recorta el fondo crema (y el disco amarillo pálido en los estados aplicables) usando
 * BFS flood-fill desde los 4 bordes exteriores + suavizado anti-aliased y de-fringing.
 */
function cutoutTransparentPng(srcPng, keepSmoke) {
  const { width, height, data } = srcPng;
  const total = width * height;
  const out = new PNG({ width, height });
  out.data.set(data);

  const bgMask = new Uint8Array(total);
  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;

  const tryEnqueue = (x, y) => {
    const idx = y * width + x;
    if (bgMask[idx]) return;
    const off = idx * 4;
    if (data[off + 3] < 20 || isBackgroundOrHaloPixel(data[off], data[off + 1], data[off + 2], keepSmoke)) {
      bgMask[idx] = 1;
      queue[tail++] = idx;
    }
  };

  for (let x = 0; x < width; x++) {
    tryEnqueue(x, 0);
    tryEnqueue(x, height - 1);
  }
  for (let y = 0; y < height; y++) {
    tryEnqueue(0, y);
    tryEnqueue(width - 1, y);
  }

  while (head < tail) {
    const idx = queue[head++];
    const x = idx % width;
    const y = (idx - x) / width;

    // Vecindad de 8 direcciones para cruzar esquinas diagonales de rayos/chispas
    if (x > 0) tryEnqueue(x - 1, y);
    if (x + 1 < width) tryEnqueue(x + 1, y);
    if (y > 0) tryEnqueue(x, y - 1);
    if (y + 1 < height) tryEnqueue(x, y + 1);
    if (x > 0 && y > 0) tryEnqueue(x - 1, y - 1);
    if (x + 1 < width && y > 0) tryEnqueue(x + 1, y - 1);
    if (x > 0 && y + 1 < height) tryEnqueue(x - 1, y + 1);
    if (x + 1 < width && y + 1 < height) tryEnqueue(x + 1, y + 1);
  }

  // En los estados con halo circular (morning/afternoon/evening/completed), limpiar también
  // pequeños bolsillos de halo amarillo pálido atrapados detrás de rayos/estrellas en la zona superior
  // (fuera del rostro/cuerpo central de Fósi)
  if (!keepSmoke) {
    for (let y = 260; y < 480; y++) {
      for (let x = 260; x < 764; x++) {
        const idx = y * width + x;
        if (bgMask[idx]) continue;
        // Proteger el cuerpo central de la llama (donde el interior es amarillo claro pero x está en 460..580 y > 370)
        const distFromFaceCenter = Math.hypot(x - 512, y - 540);
        if (distFromFaceCenter < 185) continue;
        const off = idx * 4;
        const r = data[off];
        const g = data[off + 1];
        const b = data[off + 2];
        if (r >= 244 && g >= 224 && b >= 152) {
          bgMask[idx] = 1;
        }
      }
    }
  }

  // Poner alpha=0 en todo píxel clasificado como fondo/halo
  for (let idx = 0; idx < total; idx++) {
    if (bgMask[idx]) {
      out.data[idx * 4 + 3] = 0;
    }
  }

  // Anti-aliasing y de-fringing en la frontera de 2 píxeles adyacente al fondo
  const edgeDist = new Uint8Array(total);
  edgeDist.fill(255);
  for (let idx = 0; idx < total; idx++) {
    if (bgMask[idx]) {
      edgeDist[idx] = 0;
    }
  }

  for (let step = 1; step <= 2; step++) {
    const prevStep = step - 1;
    for (let y = 1; y < height - 1; y++) {
      for (let x = 1; x < width - 1; x++) {
        const idx = y * width + x;
        if (edgeDist[idx] !== 255) continue;
        if (
          edgeDist[idx - 1] === prevStep ||
          edgeDist[idx + 1] === prevStep ||
          edgeDist[idx - width] === prevStep ||
          edgeDist[idx + width] === prevStep
        ) {
          edgeDist[idx] = step;
        }
      }
    }
  }

  const softThreshold = keepSmoke ? 46 : 74;
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const idx = y * width + x;
      if (edgeDist[idx] !== 1 && edgeDist[idx] !== 2) continue;

      // Promediar el color del fondo vecino inmediato
      let bgR = 0;
      let bgG = 0;
      let bgB = 0;
      let bgCount = 0;
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || nx >= width || ny < 0 || ny >= height) continue;
          const nIdx = ny * width + nx;
          if (bgMask[nIdx]) {
            const nOff = nIdx * 4;
            bgR += data[nOff];
            bgG += data[nOff + 1];
            bgB += data[nOff + 2];
            bgCount++;
          }
        }
      }
      if (bgCount === 0) continue;
      bgR /= bgCount;
      bgG /= bgCount;
      bgB /= bgCount;

      const off = idx * 4;
      const r = data[off];
      const g = data[off + 1];
      const b = data[off + 2];
      const dist = Math.hypot(r - bgR, g - bgG, b - bgB);

      if (dist < softThreshold) {
        const alpha = Math.max(0, Math.min(1, (dist - 10) / (softThreshold - 10)));
        out.data[off + 3] = clampByte(alpha * 255);

        // Un-premultiply suave del tinte de fondo para eliminar halo claro en modo oscuro
        if (alpha > 0.14) {
          out.data[off] = clampByte((r - (1 - alpha) * bgR) / alpha);
          out.data[off + 1] = clampByte((g - (1 - alpha) * bgG) / alpha);
          out.data[off + 2] = clampByte((b - (1 - alpha) * bgB) / alpha);
        }
      } else if (edgeDist[idx] === 1 && r > 90 && g > 140 && b > 105 && r < 210 && b < 190) {
        // Borde anti-aliased del cuenco/hojitas verdes mezclado con fondo crema
        out.data[off + 3] = clampByte(out.data[off + 3] * 0.55);
      }
    }
  }

  return out;
}

/**
 * Encuentra la caja delimitadora real de píxeles visibles (alpha >= 24).
 */
function findAlphaBounds(png) {
  let minX = png.width;
  let minY = png.height;
  let maxX = 0;
  let maxY = 0;

  for (let y = 0; y < png.height; y++) {
    for (let x = 0; x < png.width; x++) {
      const a = png.data[(y * png.width + x) * 4 + 3];
      if (a >= 24) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  return { minX, minY, maxX, maxY };
}

/**
 * Escala un recorte RGBA usando muestreo bilineal con alfa premultiplicado (cero halos).
 */
function blitResampledCrop(srcPng, crop, dstPng, dstX, dstY, dstW, dstH) {
  const cropW = crop.maxX - crop.minX + 1;
  const cropH = crop.maxY - crop.minY + 1;

  for (let y = 0; y < dstH; y++) {
    const outY = dstY + y;
    if (outY < 0 || outY >= dstPng.height) continue;

    const srcFy = crop.minY + ((y + 0.5) * cropH) / dstH - 0.5;
    const y0 = Math.max(0, Math.min(srcPng.height - 1, Math.floor(srcFy)));
    const y1 = Math.max(0, Math.min(srcPng.height - 1, y0 + 1));
    const wy = Math.max(0, Math.min(1, srcFy - y0));

    for (let x = 0; x < dstW; x++) {
      const outX = dstX + x;
      if (outX < 0 || outX >= dstPng.width) continue;

      const srcFx = crop.minX + ((x + 0.5) * cropW) / dstW - 0.5;
      const x0 = Math.max(0, Math.min(srcPng.width - 1, Math.floor(srcFx)));
      const x1 = Math.max(0, Math.min(srcPng.width - 1, x0 + 1));
      const wx = Math.max(0, Math.min(1, srcFx - x0));

      const w00 = (1 - wx) * (1 - wy);
      const w10 = wx * (1 - wy);
      const w01 = (1 - wx) * wy;
      const w11 = wx * wy;

      const i00 = (y0 * srcPng.width + x0) * 4;
      const i10 = (y0 * srcPng.width + x1) * 4;
      const i01 = (y1 * srcPng.width + x0) * 4;
      const i11 = (y1 * srcPng.width + x1) * 4;

      const a00 = srcPng.data[i00 + 3] / 255;
      const a10 = srcPng.data[i10 + 3] / 255;
      const a01 = srcPng.data[i01 + 3] / 255;
      const a11 = srcPng.data[i11 + 3] / 255;

      const srcA = a00 * w00 + a10 * w10 + a01 * w01 + a11 * w11;
      if (srcA <= 0.001) continue;

      const pr =
        srcPng.data[i00] * a00 * w00 +
        srcPng.data[i10] * a10 * w10 +
        srcPng.data[i01] * a01 * w01 +
        srcPng.data[i11] * a11 * w11;
      const pg =
        srcPng.data[i00 + 1] * a00 * w00 +
        srcPng.data[i10 + 1] * a10 * w10 +
        srcPng.data[i01 + 1] * a01 * w01 +
        srcPng.data[i11 + 1] * a11 * w11;
      const pb =
        srcPng.data[i00 + 2] * a00 * w00 +
        srcPng.data[i10 + 2] * a10 * w10 +
        srcPng.data[i01 + 2] * a01 * w01 +
        srcPng.data[i11 + 2] * a11 * w11;

      const srcR = pr / srcA;
      const srcG = pg / srcA;
      const srcB = pb / srcA;

      // Porter-Duff source-over sobre dstPng
      const outOff = (outY * dstPng.width + outX) * 4;
      const dstA = dstPng.data[outOff + 3] / 255;
      const outA = srcA + dstA * (1 - srcA);
      if (outA <= 0.001) continue;

      dstPng.data[outOff] = clampByte((srcR * srcA + dstPng.data[outOff] * dstA * (1 - srcA)) / outA);
      dstPng.data[outOff + 1] = clampByte((srcG * srcA + dstPng.data[outOff + 1] * dstA * (1 - srcA)) / outA);
      dstPng.data[outOff + 2] = clampByte((srcB * srcA + dstPng.data[outOff + 2] * dstA * (1 - srcA)) / outA);
      dstPng.data[outOff + 3] = clampByte(outA * 255);
    }
  }
}

/**
 * Crea un lienzo con fondo opcional (#162B22 o transparente) y un resplandor dorado radial suave.
 */
function createGlowCanvas(size, opaqueForestBg, glowAlpha, glowRadiusRatio, glowCenterY) {
  const canvas = new PNG({ width: size, height: size });
  const cx = size * 0.5;
  const cy = size * glowCenterY;
  const maxR = size * glowRadiusRatio;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const off = (y * size + x) * 4;
      const dist = Math.hypot(x - cx, y - cy);
      const t = Math.max(0, 1 - dist / maxR);
      const ga = glowAlpha * Math.pow(t, 2.15);

      const gr = GLOW_GOLD.r * t + GLOW_AMBER.r * (1 - t);
      const gg = GLOW_GOLD.g * t + GLOW_AMBER.g * (1 - t);
      const gb = GLOW_GOLD.b * t + GLOW_AMBER.b * (1 - t);

      if (opaqueForestBg) {
        canvas.data[off] = clampByte(gr * ga + FOREST_BG.r * (1 - ga));
        canvas.data[off + 1] = clampByte(gg * ga + FOREST_BG.g * (1 - ga));
        canvas.data[off + 2] = clampByte(gb * ga + FOREST_BG.b * (1 - ga));
        canvas.data[off + 3] = 255;
      } else {
        canvas.data[off] = clampByte(gr);
        canvas.data[off + 1] = clampByte(gg);
        canvas.data[off + 2] = clampByte(gb);
        canvas.data[off + 3] = clampByte(ga * 255);
      }
    }
  }

  return canvas;
}

function composeCenteredOnCanvas(cutoutPng, sharedCrop, targetCanvas, fillRatio) {
  const cropW = sharedCrop.maxX - sharedCrop.minX + 1;
  const cropH = sharedCrop.maxY - sharedCrop.minY + 1;
  const maxDim = Math.max(cropW, cropH);
  const scale = (targetCanvas.width * fillRatio) / maxDim;
  const dstW = Math.round(cropW * scale);
  const dstH = Math.round(cropH * scale);
  const dstX = Math.round((targetCanvas.width - dstW) / 2);
  const dstY = Math.round((targetCanvas.height - dstH) / 2);

  blitResampledCrop(cutoutPng, sharedCrop, targetCanvas, dstX, dstY, dstW, dstH);
  return targetCanvas;
}

async function loadAs1024Png(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === '.png') {
    const raw = PNG.sync.read(fs.readFileSync(filePath));
    if (raw.width === 1024 && raw.height === 1024) {
      return raw;
    }
  }
  const normalized = await generateImageAsync(
    { projectRoot: mobileRoot, cacheType: `fosi-src-${Date.now()}` },
    {
      src: filePath,
      width: 1024,
      height: 1024,
      resizeMode: 'cover',
    }
  );
  return PNG.sync.read(normalized.source);
}

async function main() {
  fs.mkdirSync(mascotDir, { recursive: true });
  fs.mkdirSync(launcherDir, { recursive: true });
  fs.mkdirSync(adaptiveDir, { recursive: true });
  fs.mkdirSync(imagesDir, { recursive: true });

  const argMap = new Map();
  for (const arg of process.argv.slice(2)) {
    const match = arg.match(/^--([^=]+)=(.+)$/);
    if (match) {
      argMap.set(match[1], match[2]);
    }
  }

  // 1. Cargar y recortar los 5 estados a PNG transparente
  const cutouts = [];
  for (const variant of VARIANTS) {
    const inputPath = argMap.get(variant.key) || path.join(mascotDir, variant.file);
    if (!fs.existsSync(inputPath)) {
      throw new Error(`No existe el archivo de entrada para ${variant.key}: ${inputPath}`);
    }
    const rawPng = await loadAs1024Png(inputPath);
    const cutout = cutoutTransparentPng(rawPng, variant.keepSmoke);
    const bounds = findAlphaBounds(cutout);
    cutouts.push({ variant, cutout, bounds });
  }

  // 2. Calcular caja compartida para que el cuenco esmeralda mantenga tamaño/posición consistente
  const sharedCrop = {
    minX: Math.min(...cutouts.map((c) => c.bounds.minX)),
    minY: Math.min(...cutouts.map((c) => c.bounds.minY)),
    maxX: Math.max(...cutouts.map((c) => c.bounds.maxX)),
    maxY: Math.max(...cutouts.map((c) => c.bounds.maxY)),
  };
  console.log('Shared cutout bounds:', sharedCrop);

  // 3. Escribir los 5 PNGs transparentes in-app, los 5 launcher icons (#162B22) y los 5 adaptive foregrounds
  for (const { variant, cutout } of cutouts) {
    // a) In-app transparente (sin glow, sin marco, Fósi ocupa ~90% del lienzo)
    const inAppCanvas = new PNG({ width: 1024, height: 1024 });
    composeCenteredOnCanvas(cutout, sharedCrop, inAppCanvas, 0.90);
    const inAppBuf = PNG.sync.write(inAppCanvas);
    fs.writeFileSync(path.join(mascotDir, variant.file), inAppBuf);

    // b) Launcher opaco (#162B22 + resplandor radial + Fósi grande 82%)
    const launcherCanvas = createGlowCanvas(
      1024,
      true,
      variant.glowAlpha,
      variant.glowRadius,
      variant.glowCenterY
    );
    composeCenteredOnCanvas(cutout, sharedCrop, launcherCanvas, 0.82);
    const launcherBuf = PNG.sync.write(launcherCanvas);
    fs.writeFileSync(path.join(launcherDir, variant.launcherFile), launcherBuf);

    // c) Android Adaptive foreground (transparente + resplandor radial + Fósi 64% en safe zone 108dp)
    const adaptiveCanvas = createGlowCanvas(
      1024,
      false,
      variant.glowAlpha,
      variant.glowRadius * 0.82,
      variant.glowCenterY
    );
    composeCenteredOnCanvas(cutout, sharedCrop, adaptiveCanvas, 0.64);
    const adaptiveBuf = PNG.sync.write(adaptiveCanvas);
    fs.writeFileSync(path.join(adaptiveDir, variant.adaptiveFile), adaptiveBuf);

    console.log(
      `Generated ${variant.key}: in-app=${inAppBuf.length}B, launcher=${launcherBuf.length}B, adaptive=${adaptiveBuf.length}B`
    );
  }

  // 4. Actualizar icon.png, adaptive-icon.png, splash-icon.png y favicon.png desde morning
  const morningLauncherPath = path.join(launcherDir, 'fosi-launcher-morning.png');
  const morningAdaptivePath = path.join(adaptiveDir, 'fosi-adaptive-morning.png');
  const morningCutout = cutouts[0].cutout;

  fs.copyFileSync(morningLauncherPath, path.join(imagesDir, 'icon.png'));
  fs.copyFileSync(morningAdaptivePath, path.join(imagesDir, 'adaptive-icon.png'));

  // Splash icon (transparente con resplandor sutil sobre #162B22, Fósi generosa al 76%)
  const splashCanvas = createGlowCanvas(1024, false, 0.34, 0.44, 0.46);
  composeCenteredOnCanvas(morningCutout, sharedCrop, splashCanvas, 0.76);
  fs.writeFileSync(path.join(imagesDir, 'splash-icon.png'), PNG.sync.write(splashCanvas));

  const faviconImg = await generateImageAsync(
    { projectRoot: mobileRoot, cacheType: `fosi-favicon-${Date.now()}` },
    {
      src: morningLauncherPath,
      width: 48,
      height: 48,
      resizeMode: 'cover',
      removeTransparency: true,
    }
  );
  fs.writeFileSync(path.join(imagesDir, 'favicon.png'), faviconImg.source);

  console.log('Updated assets/images/{icon,adaptive-icon,splash-icon,favicon}.png');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
