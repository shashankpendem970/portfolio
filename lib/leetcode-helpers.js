// @ts-check

export const LEETCODE_USERNAME = '_shashank_970';
export const LEETCODE_PROFILE_URL = 'https://leetcode.com/u/_shashank_970/';
export const START_YEAR = 2025;
export const CACHE_TTL_SECONDS = 21600; // 6 hours
export const CACHE_TTL_MS = CACHE_TTL_SECONDS * 1000;

export const INTENSITY_COLORS = Object.freeze([
  '#dcebf9', // 0 submissions
  '#a3d4ff', // 1 submission (lightest active)
  '#60aff6', // 2 submissions (or level 2)
  '#3187e1', // 3-4 submissions
  '#1059b4'  // 5+ submissions
]);

export const LOCAL_BADGE_ICONS = Object.freeze({
  '8868271': 'assets/badges/50-days-2025.png',
  '10429992': 'assets/badges/100-days-2026.png',
  '9726153': 'assets/badges/50-days-2026.png',
  '50 Days Badge 2025': 'assets/badges/50-days-2025.png',
  '100 Days Badge 2026': 'assets/badges/100-days-2026.png',
  '50 Days Badge 2026': 'assets/badges/50-days-2026.png'
});

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/**
 * Map a daily submission count to an intensity tier (0..4).
 * @param {number} count
 * @returns {number}
 */
export function getIntensityLevel(count) {
  const n = Number(count) || 0;
  if (n <= 0) return 0;
  if (n === 1) return 1;
  if (n === 2) return 2;
  if (n <= 4) return 3;
  return 4;
}

/**
 * Parse a calendar object (either YYYY-MM-DD keys or epoch-second keys) into UTC day timestamps (ms).
 * @param {Record<string, number>} calendarMap
 * @returns {Set<number>}
 */
function extractActiveUtcDays(calendarMap) {
  const days = new Set();
  if (!calendarMap || typeof calendarMap !== 'object') return days;

  for (const [key, value] of Object.entries(calendarMap)) {
    if (!(Number(value) > 0)) continue;
    if (/^\d{4}-\d{2}-\d{2}$/.test(key)) {
      const [y, m, d] = key.split('-').map(Number);
      days.add(Date.UTC(y, m - 1, d));
    } else if (/^\d+$/.test(key)) {
      const dt = new Date(Number(key) * 1000);
      days.add(Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth(), dt.getUTCDate()));
    }
  }
  return days;
}

/**
 * Compute the longest streak of consecutive UTC days with >=1 submission across all provided calendars.
 * @param {Record<string, Record<string, number>> | Array<Record<string, number>>} calendarsByYear
 * @returns {number}
 */
export function computeMaxCrossYearStreak(calendarsByYear) {
  const allDays = new Set();
  const list = Array.isArray(calendarsByYear)
    ? calendarsByYear
    : Object.values(calendarsByYear || {});

  for (const cal of list) {
    for (const dayMs of extractActiveUtcDays(cal)) {
      allDays.add(dayMs);
    }
  }

  if (allDays.size === 0) return 0;
  const sorted = [...allDays].sort((a, b) => a - b);
  const DAY_MS = 86400000;
  let best = 1;
  let current = 1;

  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i] - sorted[i - 1] === DAY_MS) {
      current += 1;
      if (current > best) best = current;
    } else {
      current = 1;
    }
  }
  return best;
}

/**
 * Build a full UTC calendar grid (365/366 days + month column headers) for a given year.
 * @param {number} year
 * @param {Record<string, number>} calendarMap
 * @returns {{
 *   year: number,
 *   weekCount: number,
 *   cells: Array<{ date: string, count: number, level: number, dayOfWeek: number, weekIndex: number }>,
 *   months: Array<{ label: string, weekIndex: number }>
 * }}
 */
export function buildYearCalendarGrid(year, calendarMap) {
  const safeMap = calendarMap && typeof calendarMap === 'object' ? calendarMap : {};
  const jan1 = new Date(Date.UTC(year, 0, 1));
  const jan1Dow = jan1.getUTCDay(); // 0=Sun..6=Sat
  const isLeap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  const totalDays = isLeap ? 366 : 365;

  /** @type {Array<{ date: string, count: number, level: number, dayOfWeek: number, weekIndex: number }>} */
  const cells = [];
  /** @type {Array<{ label: string, weekIndex: number }>} */
  const months = [];

  for (let dayIdx = 0; dayIdx < totalDays; dayIdx++) {
    const dt = new Date(Date.UTC(year, 0, 1 + dayIdx));
    const dateStr = dt.toISOString().slice(0, 10);
    const dayOfWeek = dt.getUTCDay();
    const weekIndex = Math.floor((dayIdx + jan1Dow) / 7);
    const count = Number(safeMap[dateStr]) || 0;
    const level = getIntensityLevel(count);

    if (dt.getUTCDate() === 1) {
      months.push({
        label: MONTH_NAMES[dt.getUTCMonth()],
        weekIndex
      });
    }

    cells.push({
      date: dateStr,
      count,
      level,
      dayOfWeek,
      weekIndex
    });
  }

  const weekCount = cells.length > 0 ? cells[cells.length - 1].weekIndex + 1 : 53;
  return { year, weekCount, cells, months };
}

/**
 * Select the highest year in [startYear..currentYear] with available data, else currentYear.
 * @param {Record<string, { available?: boolean }>} yearsMap
 * @param {number} startYear
 * @param {number} currentYear
 * @returns {number}
 */
export function selectDefaultYear(yearsMap, startYear = START_YEAR, currentYear = new Date().getUTCFullYear()) {
  const safeEnd = Math.max(startYear, currentYear);
  for (let y = safeEnd; y >= startYear; y--) {
    const info = yearsMap?.[String(y)];
    if (info && info.available) return y;
  }
  return safeEnd;
}

/**
 * Extract numeric milestone from a badge display name (e.g. "100 Days Badge 2026" -> 100).
 * @param {string} name
 * @returns {number}
 */
function parseBadgeMilestone(name) {
  const m = String(name || '').match(/(\d+)\s*Days?/i);
  return m ? Number(m[1]) : 0;
}

/**
 * Order badges with the highest-milestone / newest badge featured in the center of the top 3.
 * Resolves local badge icons when known and preserves remote URLs for newly earned badges.
 * @param {Array<{ id?: string, name?: string, shortName?: string, displayName?: string, icon?: string, localIcon?: string, creationDate?: string }>} rawBadges
 * @returns {Array<{ id: string, name: string, displayName: string, creationDate: string, icon: string, localIcon: string | null, featured: boolean }>}
 */
export function orderBadges(rawBadges) {
  if (!Array.isArray(rawBadges) || rawBadges.length === 0) return [];

  const normalized = rawBadges.map((b) => {
    const displayName = String(b.displayName || b.shortName || b.name || 'LeetCode Badge');
    const id = String(b.id || displayName);
    const localIcon = b.localIcon || LOCAL_BADGE_ICONS[id] || LOCAL_BADGE_ICONS[displayName] || null;
    let icon = String(b.icon || localIcon || '');
    if (icon.startsWith('/')) {
      icon = 'https://leetcode.com' + icon;
    }
    return {
      id,
      name: String(b.name || 'Badge'),
      displayName,
      creationDate: String(b.creationDate || ''),
      icon: localIcon || icon,
      localIcon,
      featured: false
    };
  });

  // Sort to find featured badge: highest day milestone, then newest creationDate
  const ranked = [...normalized].sort((a, b) => {
    const diffDays = parseBadgeMilestone(b.displayName) - parseBadgeMilestone(a.displayName);
    if (diffDays !== 0) return diffDays;
    return b.creationDate.localeCompare(a.creationDate);
  });

  const featuredId = ranked[0].id;
  const featuredItem = { ...ranked[0], featured: true };
  const others = normalized
    .filter((b) => b.id !== featuredId)
    .sort((a, b) => a.creationDate.localeCompare(b.creationDate));

  if (others.length >= 2) {
    // Place [olderSide, featured, newerSide, ...rest]
    return [others[0], featuredItem, others[1], ...others.slice(2)];
  }
  if (others.length === 1) {
    return [others[0], featuredItem];
  }
  return [featuredItem];
}

/**
 * Compute language progress percentage relative to total problems solved (matching reference proportions).
 * @param {number} count
 * @param {number} totalSolved
 * @returns {number}
 */
export function computeLanguageBarPct(count, totalSolved) {
  if (!(totalSolved > 0) || !(count > 0)) return 0;
  return Math.min(100, (count / totalSolved) * 100);
}

/**
 * Format an ISO timestamp into a concise, readable date/time string.
 * @param {string} isoString
 * @returns {string}
 */
export function formatUpdatedTimestamp(isoString) {
  if (!isoString) return 'Unavailable';
  const dt = new Date(isoString);
  if (Number.isNaN(dt.getTime())) return 'Unavailable';
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit'
  }).format(dt);
}

/**
 * Validate a LeetCode dashboard payload against the component's runtime data contract.
 * @param {unknown} payload
 * @returns {{ valid: boolean, errors: string[] }}
 */
export function validateLeetCodePayload(payload) {
  /** @type {string[]} */
  const errors = [];
  if (!payload || typeof payload !== 'object') {
    return { valid: false, errors: ['Payload must be an object'] };
  }

  /** @type {any} */
  const p = payload;
  if (typeof p.username !== 'string' || !p.username.trim()) errors.push('Missing username');
  if (typeof p.profileUrl !== 'string' || !p.profileUrl.startsWith('https://')) errors.push('Invalid profileUrl');

  if (!p.solved || typeof p.solved !== 'object') {
    errors.push('Missing solved object');
  } else {
    for (const k of ['total', 'easy', 'medium', 'hard']) {
      if (typeof p.solved[k] !== 'number' || !Number.isFinite(p.solved[k]) || p.solved[k] < 0) {
        errors.push(`Invalid solved.${k}`);
      }
    }
  }

  if (!Array.isArray(p.languages)) {
    errors.push('languages must be an array');
  } else {
    p.languages.forEach((lang, i) => {
      if (!lang || typeof lang.name !== 'string' || typeof lang.count !== 'number' || lang.count < 0) {
        errors.push(`Invalid languages[${i}]`);
      }
    });
  }

  if (!Array.isArray(p.badges)) {
    errors.push('badges must be an array');
  } else {
    p.badges.forEach((badge, i) => {
      if (!badge || typeof badge.displayName !== 'string' || typeof badge.icon !== 'string') {
        errors.push(`Invalid badges[${i}]`);
      }
    });
  }

  if (p.contestRating !== null && (typeof p.contestRating !== 'number' || !Number.isFinite(p.contestRating))) {
    errors.push('contestRating must be a finite number or null');
  }

  if (typeof p.maxStreak !== 'number' || !Number.isFinite(p.maxStreak) || p.maxStreak < 0) {
    errors.push('Invalid maxStreak');
  }

  if (!p.years || typeof p.years !== 'object' || Object.keys(p.years).length === 0) {
    errors.push('years must be a non-empty object');
  } else {
    for (const [yr, info] of Object.entries(p.years)) {
      if (!/^\d{4}$/.test(yr) || !info || typeof info !== 'object') {
        errors.push(`Invalid year key ${yr}`);
        continue;
      }
      if (typeof info.available !== 'boolean') errors.push(`years[${yr}].available must be boolean`);
      if (info.submissions !== null && typeof info.submissions !== 'number') {
        errors.push(`years[${yr}].submissions must be number or null`);
      }
      if (info.activeDays !== null && typeof info.activeDays !== 'number') {
        errors.push(`years[${yr}].activeDays must be number or null`);
      }
      if (!info.calendar || typeof info.calendar !== 'object') {
        errors.push(`years[${yr}].calendar must be an object`);
      }
    }
  }

  if (typeof p.updatedAt !== 'string' || Number.isNaN(new Date(p.updatedAt).getTime())) {
    errors.push('Invalid updatedAt ISO string');
  }

  return { valid: errors.length === 0, errors };
}
