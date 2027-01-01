// @ts-check

export const THEME_STORAGE_KEY = 'portfolio-theme';
export const DEFAULT_THEME_ID = 'aurora-glass';

/**
 * @typedef {{
 *   id: 'aurora-glass' | 'shyra-phoenix',
 *   name: string,
 *   description: string,
 *   themeColor: string
 * }} ThemeDefinition
 */

/** @type {readonly ThemeDefinition[]} */
export const THEMES = Object.freeze([
  Object.freeze({
    id: 'aurora-glass',
    name: 'Aurora Glass',
    description: 'Light frosted aurora glass',
    themeColor: '#DCEEFF'
  }),
  Object.freeze({
    id: 'shyra-phoenix',
    name: 'SHYRA Phoenix',
    description: 'Dark obsidian & phoenix fire',
    themeColor: '#050505'
  })
]);

const TRANSITION_ATTR = 'data-theme-transitioning';
const TRANSITION_MS = 440;

/** @type {ReturnType<typeof setTimeout> | null} */
let transitionTimer = null;

/**
 * Check whether a string corresponds to a registered portfolio theme ID.
 * @param {unknown} themeId
 * @returns {themeId is 'aurora-glass' | 'shyra-phoenix'}
 */
export function isValidTheme(themeId) {
  return typeof themeId === 'string' && THEMES.some((t) => t.id === themeId);
}

/**
 * Safely resolve browser storage without throwing in restricted contexts.
 * @param {Storage | null | undefined} explicitStorage
 * @param {Window | typeof globalThis | undefined} win
 * @returns {Storage | null}
 */
function resolveStorage(explicitStorage, win) {
  if (explicitStorage !== undefined) return explicitStorage;
  try {
    return win && 'localStorage' in win ? win.localStorage : null;
  } catch {
    return null;
  }
}

/**
 * Read the persisted theme preference from storage, falling back to DEFAULT_THEME_ID.
 * Obsolete theme IDs (such as 'liquid-glass') safely fall back to 'aurora-glass'.
 * @param {Storage | null} [storage]
 * @returns {'aurora-glass' | 'shyra-phoenix'}
 */
export function getStoredTheme(storage) {
  try {
    const store = resolveStorage(storage, typeof window !== 'undefined' ? window : undefined);
    if (!store) return DEFAULT_THEME_ID;
    const saved = store.getItem(THEME_STORAGE_KEY);
    return isValidTheme(saved) ? saved : DEFAULT_THEME_ID;
  } catch {
    return DEFAULT_THEME_ID;
  }
}

/**
 * Persist a valid theme ID into storage without throwing if storage is unavailable.
 * @param {string} themeId
 * @param {Storage | null} [storage]
 * @returns {boolean}
 */
export function saveTheme(themeId, storage) {
  if (!isValidTheme(themeId)) return false;
  try {
    const store = resolveStorage(storage, typeof window !== 'undefined' ? window : undefined);
    if (!store) return false;
    store.setItem(THEME_STORAGE_KEY, themeId);
    return true;
  } catch {
    return false;
  }
}

/**
 * Read the active theme ID from the document root element.
 * @param {Document} [doc]
 * @returns {'aurora-glass' | 'shyra-phoenix'}
 */
export function getActiveTheme(doc = typeof document !== 'undefined' ? document : undefined) {
  const attr = doc?.documentElement?.getAttribute('data-theme');
  return isValidTheme(attr) ? attr : DEFAULT_THEME_ID;
}

/**
 * Apply a theme to the document, optionally animating the transition, persisting preference,
 * updating theme-color meta, and dispatching `portfolio-theme-change`.
 * @param {string} themeId
 * @param {{
 *   doc?: Document,
 *   storage?: Storage | null,
 *   animate?: boolean,
 *   win?: Window & typeof globalThis
 * }} [options]
 * @returns {'aurora-glass' | 'shyra-phoenix'}
 */
export function applyTheme(themeId, options = {}) {
  const doc = options.doc || (typeof document !== 'undefined' ? document : undefined);
  const win = options.win || (typeof window !== 'undefined' ? window : undefined);
  const resolvedId = isValidTheme(themeId) ? themeId : DEFAULT_THEME_ID;
  const themeMeta = THEMES.find((t) => t.id === resolvedId) || THEMES[0];

  if (doc?.documentElement) {
    const root = doc.documentElement;
    const reducedMotion = Boolean(win?.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);

    if (options.animate && !reducedMotion) {
      if (transitionTimer !== null) {
        clearTimeout(transitionTimer);
      }
      root.setAttribute(TRANSITION_ATTR, 'true');
      transitionTimer = setTimeout(() => {
        root.removeAttribute(TRANSITION_ATTR);
        transitionTimer = null;
      }, TRANSITION_MS);
    }

    root.setAttribute('data-theme', resolvedId);

    const metaTheme = typeof doc.querySelector === 'function'
      ? doc.querySelector('meta[name="theme-color"]')
      : null;
    if (metaTheme) {
      metaTheme.setAttribute('content', themeMeta.themeColor);
    }
  }

  saveTheme(resolvedId, resolveStorage(options.storage, win));

  if (win && typeof win.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
    win.dispatchEvent(
      new CustomEvent('portfolio-theme-change', {
        detail: { theme: resolvedId }
      })
    );
  }

  return resolvedId;
}
