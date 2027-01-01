// @ts-check

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { VERIFIED_FALLBACK_DATA } from '../lib/leetcode-fallback.js';
import {
  CACHE_TTL_SECONDS,
  INTENSITY_COLORS,
  LEETCODE_PROFILE_URL,
  LEETCODE_USERNAME,
  START_YEAR,
  buildYearCalendarGrid,
  computeLanguageBarPct,
  computeMaxCrossYearStreak,
  formatUpdatedTimestamp,
  getIntensityLevel,
  orderBadges,
  selectDefaultYear,
  validateLeetCodePayload
} from '../lib/leetcode-helpers.js';
import {
  buildLeetCodeQuery,
  createCachedLeetCodeService,
  fetchLiveLeetCodeStats,
  normalizeLeetCodePayload
} from '../lib/leetcode-api.js';
import { onRequestGet } from '../functions/api/leetcode.js';
import { GET as vercelGet } from '../api/leetcode.js';
import {
  PROJECT_STATUS_META,
  SELECTED_PROJECTS,
  getProjectStatusMeta,
  isProjectInteractive,
  renderStatusIconSvg
} from '../lib/projects-data.js';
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

// Verify module exports and function types
assert.equal(typeof LEETCODE_USERNAME, 'string');
assert.equal(typeof LEETCODE_PROFILE_URL, 'string');
assert.equal(START_YEAR, 2025);
assert.equal(CACHE_TTL_SECONDS, 21600);
assert.equal(INTENSITY_COLORS.length, 5);
assert.equal(typeof buildYearCalendarGrid, 'function');
assert.equal(typeof computeLanguageBarPct, 'function');
assert.equal(typeof computeMaxCrossYearStreak, 'function');
assert.equal(typeof formatUpdatedTimestamp, 'function');
assert.equal(typeof getIntensityLevel, 'function');
assert.equal(typeof orderBadges, 'function');
assert.equal(typeof selectDefaultYear, 'function');
assert.equal(typeof validateLeetCodePayload, 'function');
assert.equal(typeof buildLeetCodeQuery, 'function');
assert.equal(typeof createCachedLeetCodeService, 'function');
assert.equal(typeof fetchLiveLeetCodeStats, 'function');
assert.equal(typeof normalizeLeetCodePayload, 'function');
assert.equal(typeof onRequestGet, 'function');
assert.equal(typeof vercelGet, 'function');
assert.equal(DEFAULT_THEME_ID, 'aurora-glass');
assert.equal(THEME_STORAGE_KEY, 'portfolio-theme');
assert.equal(THEMES.length, 2);
assert.equal(typeof applyTheme, 'function');
assert.equal(typeof getActiveTheme, 'function');
assert.equal(typeof getStoredTheme, 'function');
assert.equal(typeof isValidTheme, 'function');
assert.equal(typeof saveTheme, 'function');
assert.equal(SELECTED_PROJECTS.length, 3);
assert.equal(typeof PROJECT_STATUS_META, 'object');
assert.equal(typeof getProjectStatusMeta, 'function');
assert.equal(typeof isProjectInteractive, 'function');
assert.equal(typeof renderStatusIconSvg, 'function');

// Validate fallback snapshot against runtime schema contract
const fallbackCheck = validateLeetCodePayload(VERIFIED_FALLBACK_DATA);
assert.equal(fallbackCheck.valid, true, `Fallback invalid: ${fallbackCheck.errors.join(', ')}`);

// Validate static data/leetcode.json if present
const staticPath = path.join(ROOT_DIR, 'data', 'leetcode.json');
if (fs.existsSync(staticPath)) {
  const json = JSON.parse(fs.readFileSync(staticPath, 'utf8'));
  const jsonCheck = validateLeetCodePayload(json);
  assert.equal(jsonCheck.valid, true, `data/leetcode.json invalid: ${jsonCheck.errors.join(', ')}`);
}

// Validate normalized payload contract for both rated & unrated contest profiles
const sampleRated = normalizeLeetCodePayload(
  {
    matchedUser: {
      username: '_shashank_970',
      submitStatsGlobal: {
        acSubmissionNum: [
          { difficulty: 'All', count: 235 },
          { difficulty: 'Easy', count: 163 },
          { difficulty: 'Medium', count: 70 },
          { difficulty: 'Hard', count: 2 }
        ]
      },
      languageProblemCount: [{ languageName: 'Java', problemsSolved: 204 }],
      badges: VERIFIED_FALLBACK_DATA.badges,
      calDefault: { activeYears: [2025, 2026], streak: 24, totalActiveDays: 127, submissionCalendar: '{}' },
      y2025: { streak: 16, totalActiveDays: 1, submissionCalendar: JSON.stringify({ [Date.UTC(2025, 11, 31) / 1000]: 3 }) },
      y2026: { streak: 24, totalActiveDays: 1, submissionCalendar: JSON.stringify({ [Date.UTC(2026, 0, 1) / 1000]: 2 }) },
      y2027: { streak: 0, totalActiveDays: 0, submissionCalendar: '{}' }
    },
    userContestRanking: { rating: 1488.6 }
  },
  { startYear: 2025, currentYear: 2027, fetchedAt: '2027-01-01T12:00:00.000Z' }
);
assert.equal(validateLeetCodePayload(sampleRated).valid, true);
assert.equal(sampleRated.contestRating, 1489);
assert.equal(sampleRated.years['2027'].available, false);

const sampleUnrated = normalizeLeetCodePayload(
  {
    matchedUser: {
      username: '_shashank_970',
      submitStatsGlobal: { acSubmissionNum: [{ difficulty: 'All', count: 1 }] },
      languageProblemCount: [],
      badges: [],
      calDefault: { activeYears: [], streak: 0, totalActiveDays: 0, submissionCalendar: '{}' }
    },
    userContestRanking: null
  },
  { startYear: 2025, currentYear: 2027, fetchedAt: '2027-01-01T12:00:00.000Z' }
);
assert.equal(validateLeetCodePayload(sampleUnrated).valid, true);
assert.equal(sampleUnrated.contestRating, null);

console.log('Typecheck & runtime contract verification passed.');
