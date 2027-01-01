// @ts-check

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  DEFAULT_THEME_ID,
  THEME_STORAGE_KEY,
  THEMES,
  applyTheme,
  getActiveTheme,
  getStoredTheme,
  isValidTheme,
  saveTheme
} from '../lib/theme-manager.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');

test('theme registry preserves aurora-glass as default and exposes shyra-phoenix only', () => {
  assert.equal(DEFAULT_THEME_ID, 'aurora-glass');
  assert.equal(THEME_STORAGE_KEY, 'portfolio-theme');
  assert.deepEqual(
    THEMES.map((t) => t.id),
    ['aurora-glass', 'shyra-phoenix']
  );
  assert.equal(isValidTheme('aurora-glass'), true);
  assert.equal(isValidTheme('shyra-phoenix'), true);
  assert.equal(isValidTheme('liquid-glass'), false);
  assert.equal(isValidTheme(null), false);
});

test('getStoredTheme and saveTheme persist safely and fall back obsolete liquid-glass to aurora-glass', () => {
  const map = new Map();
  const mockStorage = /** @type {Storage} */ ({
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    key(i) {
      return [...map.keys()][i] ?? null;
    },
    getItem(k) {
      return map.has(k) ? map.get(k) : null;
    },
    setItem(k, v) {
      map.set(k, String(v));
    },
    removeItem(k) {
      map.delete(k);
    }
  });

  assert.equal(getStoredTheme(mockStorage), 'aurora-glass');
  assert.equal(saveTheme('shyra-phoenix', mockStorage), true);
  assert.equal(getStoredTheme(mockStorage), 'shyra-phoenix');

  // Obsolete or invalid themes must be rejected and safely fall back to aurora-glass
  assert.equal(saveTheme('liquid-glass', mockStorage), false);
  assert.equal(getStoredTheme(mockStorage), 'shyra-phoenix');

  mockStorage.setItem(THEME_STORAGE_KEY, 'liquid-glass');
  assert.equal(getStoredTheme(mockStorage), 'aurora-glass');

  const throwingStorage = /** @type {Storage} */ ({
    getItem() {
      throw new Error('SecurityError');
    },
    setItem() {
      throw new Error('QuotaExceededError');
    }
  });
  assert.equal(getStoredTheme(throwingStorage), 'aurora-glass');
  assert.equal(saveTheme('shyra-phoenix', throwingStorage), false);
  assert.equal(getStoredTheme(null), 'aurora-glass');
});

test('applyTheme updates document attribute, persists storage, and avoids leaking invalid values', () => {
  const attrs = new Map();
  const metaAttrs = new Map();
  const mockDoc = /** @type {Document} */ (
    /** @type {unknown} */ ({
      documentElement: {
        setAttribute(k, v) {
          attrs.set(k, v);
        },
        getAttribute(k) {
          return attrs.get(k) ?? null;
        },
        removeAttribute(k) {
          attrs.delete(k);
        }
      },
      querySelector(sel) {
        if (sel === 'meta[name="theme-color"]') {
          return {
            setAttribute(k, v) {
              metaAttrs.set(k, v);
            }
          };
        }
        return null;
      }
    })
  );

  const store = new Map();
  const mockStorage = /** @type {Storage} */ (
    /** @type {unknown} */ ({
      getItem: (k) => store.get(k) ?? null,
      setItem: (k, v) => store.set(k, v)
    })
  );

  assert.equal(getActiveTheme(mockDoc), 'aurora-glass');
  const applied = applyTheme('shyra-phoenix', { doc: mockDoc, storage: mockStorage, animate: false });
  assert.equal(applied, 'shyra-phoenix');
  assert.equal(getActiveTheme(mockDoc), 'shyra-phoenix');
  assert.equal(store.get(THEME_STORAGE_KEY), 'shyra-phoenix');
  assert.equal(metaAttrs.get('content'), '#050505');

  const fallbackApplied = applyTheme('liquid-glass', { doc: mockDoc, storage: mockStorage, animate: false });
  assert.equal(fallbackApplied, 'aurora-glass');
  assert.equal(getActiveTheme(mockDoc), 'aurora-glass');
  assert.equal(metaAttrs.get('content'), '#DCEEFF');
});

test('themes/shyra-phoenix.css strictly scopes every selector to shyra-phoenix theme attributes', () => {
  const css = fs.readFileSync(path.join(ROOT_DIR, 'themes', 'shyra-phoenix.css'), 'utf8');
  const stripped = css.replace(/\/\*[\s\S]*?\*\//g, '');
  let idx = 0;
  let depth = 0;
  let keyframesDepth = -1;
  let buf = '';

  while (idx < stripped.length) {
    const ch = stripped[idx++];
    if (ch === '{') {
      const header = buf.trim();
      buf = '';
      if (header.startsWith('@keyframes')) {
        keyframesDepth = depth;
      } else if (header && !header.startsWith('@') && keyframesDepth === -1) {
        for (const sel of header.split(',').map((s) => s.trim()).filter(Boolean)) {
          assert.ok(
            sel.startsWith('[data-theme="shyra-phoenix"]') ||
              sel.startsWith('[data-theme-transitioning="true"]'),
            `Unscoped CSS selector found: ${sel}`
          );
        }
      }
      depth += 1;
    } else if (ch === '}') {
      depth -= 1;
      if (depth === keyframesDepth) {
        keyframesDepth = -1;
      }
      buf = '';
    } else if (depth === 0 || ch !== ';') {
      buf += ch;
      if (ch === ';') buf = '';
    }
  }
  assert.equal(depth, 0);
});

test('phoenix WebP emblem and preserved original logo exist on disk', () => {
  const phoenixPath = path.join(ROOT_DIR, 'assets', 'shyra-phoenix.webp');
  const buf = fs.readFileSync(phoenixPath);
  assert.ok(buf.length > 5000, 'shyra-phoenix.webp unexpectedly small');
  assert.equal(buf.subarray(0, 4).toString('ascii'), 'RIFF');
  assert.equal(buf.subarray(8, 12).toString('ascii'), 'WEBP');

  const origPath = path.join(ROOT_DIR, 'assets', 'shyra-logo-original.jpg');
  assert.equal(fs.existsSync(origPath), true);
});
