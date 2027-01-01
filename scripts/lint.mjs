// @ts-check

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');

const JS_DIRS = ['api', 'components', 'functions', 'lib', 'scripts', 'tests'];
const ROOT_JS = ['liquid.js', 'server.mjs'];
const CSS_FILES = [
  'glass.css',
  'components/leetcode-dashboard.css',
  'components/theme-switcher.css',
  'themes/shyra-phoenix.css'
];
const JSON_FILES = ['package.json', 'data/leetcode.json'];

/** @type {string[]} */
const errors = [];

function collectJsFiles(dirRel) {
  const fullDir = path.join(ROOT_DIR, dirRel);
  if (!fs.existsSync(fullDir)) return [];
  /** @type {string[]} */
  const out = [];
  for (const entry of fs.readdirSync(fullDir, { withFileTypes: true })) {
    const rel = path.join(dirRel, entry.name);
    if (entry.isDirectory()) {
      out.push(...collectJsFiles(rel));
    } else if (entry.name.endsWith('.js') || entry.name.endsWith('.mjs')) {
      out.push(rel);
    }
  }
  return out;
}

// 1. JS syntax check via node --check
const jsFiles = [...ROOT_JS, ...JS_DIRS.flatMap(collectJsFiles)];
for (const rel of jsFiles) {
  const abs = path.join(ROOT_DIR, rel);
  if (!fs.existsSync(abs)) {
    errors.push(`Missing JS file: ${rel}`);
    continue;
  }
  try {
    execFileSync(process.execPath, ['--check', abs], { stdio: 'pipe' });
  } catch (err) {
    errors.push(`Syntax error in ${rel}: ${err.stderr?.toString() || err.message}`);
  }
}

// 2. CSS brace balance & basic integrity check
for (const rel of CSS_FILES) {
  const abs = path.join(ROOT_DIR, rel);
  const css = fs.readFileSync(abs, 'utf8');
  let depth = 0;
  for (const ch of css) {
    if (ch === '{') depth += 1;
    else if (ch === '}') depth -= 1;
    if (depth < 0) {
      errors.push(`Unmatched '}' in ${rel}`);
      break;
    }
  }
  if (depth !== 0) {
    errors.push(`Unbalanced braces (${depth}) in ${rel}`);
  }
}

// 3. JSON validation
for (const rel of JSON_FILES) {
  const abs = path.join(ROOT_DIR, rel);
  try {
    JSON.parse(fs.readFileSync(abs, 'utf8'));
  } catch (err) {
    errors.push(`Invalid JSON in ${rel}: ${err.message}`);
  }
}

// 4. HTML checks (no iframes, valid local asset paths, section order)
const htmlPath = path.join(ROOT_DIR, 'index.html');
const html = fs.readFileSync(htmlPath, 'utf8');

if (/<iframe\b/i.test(html)) {
  errors.push('index.html must not contain <iframe>');
}
if (!html.includes('<leetcode-dashboard')) {
  errors.push('index.html must render <leetcode-dashboard>');
}
if (!html.includes('<theme-switcher')) {
  errors.push('index.html must render <theme-switcher>');
}
if (!html.includes('portfolio-theme')) {
  errors.push('index.html must include initial portfolio-theme no-FOUC script');
}
if (html.includes('liquid-glass')) {
  errors.push('index.html must not reference removed liquid-glass theme');
}

// 5. Verify strict theme scoping in themes/shyra-phoenix.css
const phoenixCss = fs.readFileSync(path.join(ROOT_DIR, 'themes/shyra-phoenix.css'), 'utf8');
const strippedCss = phoenixCss.replace(/\/\*[\s\S]*?\*\//g, '');
let cursor = 0;
let braceLevel = 0;
let keyframesDepth = -1;
let headerBuf = '';
while (cursor < strippedCss.length) {
  const ch = strippedCss[cursor++];
  if (ch === '{') {
    const header = headerBuf.trim();
    headerBuf = '';
    if (header.startsWith('@keyframes')) {
      keyframesDepth = braceLevel;
    } else if (header && !header.startsWith('@') && keyframesDepth === -1) {
      const selectors = header.split(',').map((s) => s.trim()).filter(Boolean);
      for (const sel of selectors) {
        if (!sel.startsWith('[data-theme="shyra-phoenix"]') && !sel.startsWith('[data-theme-transitioning="true"]')) {
          errors.push(`Unscoped selector in themes/shyra-phoenix.css: ${sel}`);
        }
      }
    }
    braceLevel += 1;
  } else if (ch === '}') {
    braceLevel -= 1;
    if (braceLevel === keyframesDepth) {
      keyframesDepth = -1;
    }
    headerBuf = '';
  } else if (braceLevel === 0 || ch !== ';') {
    headerBuf += ch;
    if (ch === ';') headerBuf = '';
  }
}

const skillsIdx = html.indexOf('id="skills"');
const psIdx = html.indexOf('id="problem-solving"');
const projIdx = html.indexOf('id="projects"');
if (!(skillsIdx !== -1 && psIdx !== -1 && projIdx !== -1 && skillsIdx < psIdx && psIdx < projIdx)) {
  errors.push('Section placement error: Problem Solving must appear after Skills and before Projects');
}

const assetRefs = [...html.matchAll(/(?:href|src)="([^"]+)"/g)].map((m) => m[1]);
for (const ref of assetRefs) {
  if (
    ref.startsWith('#') ||
    ref.startsWith('http://') ||
    ref.startsWith('https://') ||
    ref.startsWith('mailto:') ||
    ref.startsWith('tel:') ||
    ref.startsWith('data:')
  ) {
    continue;
  }
  const cleanRef = ref.split('?')[0].split('#')[0];
  const resolved = path.join(ROOT_DIR, cleanRef);
  if (!fs.existsSync(resolved)) {
    errors.push(`Missing local asset referenced in index.html: ${ref}`);
  }
}

if (errors.length > 0) {
  console.error('Lint failed:\n' + errors.map((e) => ` - ${e}`).join('\n'));
  process.exit(1);
}

console.log(`Lint passed: checked ${jsFiles.length} JS/MJS files, ${CSS_FILES.length} CSS files, ${JSON_FILES.length} JSON files, and index.html.`);
