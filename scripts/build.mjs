// @ts-check

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const DIST_DIR = path.join(ROOT_DIR, 'dist');

const COPY_FILES = [
  'index.html',
  'glass.css',
  'liquid.js',
  'shashank.webp',
  'waves.webp'
];

const COPY_DIRS = [
  'assets',
  'components',
  'data',
  'lib',
  'themes',
  'functions',
  'api'
];

function copyRecursive(src, dest) {
  const stat = fs.statSync(src);
  if (stat.isDirectory()) {
    fs.mkdirSync(dest, { recursive: true });
    for (const entry of fs.readdirSync(src)) {
      if (entry === '.DS_Store') continue;
      copyRecursive(path.join(src, entry), path.join(dest, entry));
    }
  } else {
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(src, dest);
  }
}

fs.rmSync(DIST_DIR, { recursive: true, force: true });
fs.mkdirSync(DIST_DIR, { recursive: true });

for (const file of COPY_FILES) {
  const src = path.join(ROOT_DIR, file);
  if (!fs.existsSync(src)) {
    throw new Error(`Missing required build file: ${file}`);
  }
  copyRecursive(src, path.join(DIST_DIR, file));
}

for (const dir of COPY_DIRS) {
  const src = path.join(ROOT_DIR, dir);
  if (!fs.existsSync(src)) {
    throw new Error(`Missing required build directory: ${dir}`);
  }
  copyRecursive(src, path.join(DIST_DIR, dir));
}

const requiredOutputs = [
  'dist/index.html',
  'dist/glass.css',
  'dist/liquid.js',
  'dist/components/leetcode-dashboard.js',
  'dist/components/leetcode-dashboard.css',
  'dist/components/theme-switcher.js',
  'dist/components/theme-switcher.css',
  'dist/components/selected-projects.js',
  'dist/themes/shyra-phoenix.css',
  'dist/lib/theme-manager.js',
  'dist/lib/projects-data.js',
  'dist/assets/icon-rocket.webp',
  'dist/assets/shyra-phoenix.webp',
  'dist/assets/shyra-logo-original.jpg',
  'dist/lib/leetcode-helpers.js',
  'dist/lib/leetcode-fallback.js',
  'dist/lib/leetcode-api.js',
  'dist/data/leetcode.json',
  'dist/assets/badges/50-days-2025.png',
  'dist/assets/badges/100-days-2026.png',
  'dist/assets/badges/50-days-2026.png',
  'dist/functions/api/leetcode.js',
  'dist/api/leetcode.js'
];

for (const rel of requiredOutputs) {
  if (!fs.existsSync(path.join(ROOT_DIR, rel))) {
    throw new Error(`Build verification failed: missing ${rel}`);
  }
}

console.log(`Production build verified in ${DIST_DIR} (${requiredOutputs.length} core artifacts checked).`);
