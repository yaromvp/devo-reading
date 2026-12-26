import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const htmlPath = path.join(__dirname, 'manual-usuario.html');
const pdfPath = path.join(__dirname, 'Manual_Usuario_Lumbrera.pdf');

function findBrowserExecutable() {
  const candidates = [
    process.env.CHROME_PATH,
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
  ].filter(Boolean);

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  return null;
}

if (!fs.existsSync(htmlPath)) {
  console.error(`No se encontró ${htmlPath}`);
  process.exit(1);
}

const browser = findBrowserExecutable();
if (!browser) {
  console.error(
    'No se encontró Chrome ni Edge. Define CHROME_PATH o imprime manual-usuario.html desde tu navegador.'
  );
  process.exit(1);
}

const fileUrl = pathToFileURL(htmlPath).href;
execFileSync(
  browser,
  [
    '--headless=new',
    '--disable-gpu',
    '--no-first-run',
    '--no-default-browser-check',
    '--print-to-pdf-no-header',
    '--no-pdf-header-footer',
    `--print-to-pdf=${pdfPath}`,
    fileUrl,
  ],
  { stdio: 'inherit' }
);

const stats = fs.statSync(pdfPath);
if (stats.size <= 0) {
  console.error('El PDF generado quedó vacío.');
  process.exit(1);
}

console.log(`PDF generado correctamente (${Math.round(stats.size / 1024)} KB): ${pdfPath}`);
