// @ts-check

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { VERIFIED_FALLBACK_DATA } from '../lib/leetcode-fallback.js';
import {
  CACHE_TTL_MS,
  CACHE_TTL_SECONDS,
  INTENSITY_COLORS,
  buildYearCalendarGrid,
  computeLanguageBarPct,
  computeMaxCrossYearStreak,
  getIntensityLevel,
  orderBadges,
  selectDefaultYear,
  validateLeetCodePayload
} from '../lib/leetcode-helpers.js';
import { createCachedLeetCodeService, normalizeLeetCodePayload } from '../lib/leetcode-api.js';
import { createPagesHandler } from '../functions/api/leetcode.js';
import { createVercelHandler } from '../api/leetcode.js';
import { createPortfolioServer } from '../server.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');

test('VERIFIED_FALLBACK_DATA preserves exact reference stats and valid calendars', () => {
  assert.equal(VERIFIED_FALLBACK_DATA.username, '_shashank_970');
  assert.equal(VERIFIED_FALLBACK_DATA.profileUrl, 'https://leetcode.com/u/_shashank_970/');
  assert.deepEqual(VERIFIED_FALLBACK_DATA.solved, { total: 235, easy: 163, medium: 70, hard: 2 });
  assert.deepEqual(VERIFIED_FALLBACK_DATA.languages, [
    { name: 'Java', count: 204 },
    { name: 'Python3', count: 40 },
    { name: 'MySQL', count: 10 }
  ]);
  assert.equal(VERIFIED_FALLBACK_DATA.contestRating, 1400);
  assert.equal(VERIFIED_FALLBACK_DATA.maxStreak, 40);
  assert.equal(VERIFIED_FALLBACK_DATA.badges.length, 3);
  assert.equal(VERIFIED_FALLBACK_DATA.years['2025'].submissions, 251);
  assert.equal(VERIFIED_FALLBACK_DATA.years['2025'].activeDays, 70);
  assert.equal(VERIFIED_FALLBACK_DATA.years['2026'].submissions, 341);
  assert.equal(VERIFIED_FALLBACK_DATA.years['2026'].activeDays, 127);
  assert.equal(VERIFIED_FALLBACK_DATA.years['2027'].available, false);
  assert.equal(validateLeetCodePayload(VERIFIED_FALLBACK_DATA).valid, true);
});

test('computeMaxCrossYearStreak accurately computes 40-day streak across 2025-2026', () => {
  const streak = computeMaxCrossYearStreak({
    2025: VERIFIED_FALLBACK_DATA.years['2025'].calendar,
    2026: VERIFIED_FALLBACK_DATA.years['2026'].calendar
  });
  assert.equal(streak, 40);
});

test('buildYearCalendarGrid produces exact 365/366 day cells and 12 month labels', () => {
  const grid2026 = buildYearCalendarGrid(2026, VERIFIED_FALLBACK_DATA.years['2026'].calendar);
  assert.equal(grid2026.cells.length, 365);
  assert.equal(grid2026.months.length, 12);
  assert.equal(grid2026.months[0].label, 'Jan');
  assert.equal(grid2026.months[0].weekIndex, 0);

  const grid2024 = buildYearCalendarGrid(2024, {});
  assert.equal(grid2024.cells.length, 366);
});

test('intensity levels and language percentages match reference bounds', () => {
  assert.equal(INTENSITY_COLORS.length, 5);
  assert.equal(getIntensityLevel(0), 0);
  assert.equal(getIntensityLevel(1), 1);
  assert.equal(getIntensityLevel(2), 2);
  assert.equal(getIntensityLevel(4), 3);
  assert.equal(getIntensityLevel(5), 4);
  assert.ok(Math.abs(computeLanguageBarPct(204, 235) - 86.8085) < 0.01);
  assert.equal(computeLanguageBarPct(10, 0), 0);
});

test('orderBadges centers the highest-milestone badge (100 Days Badge 2026)', () => {
  const ordered = orderBadges([
    { id: '10429992', displayName: '100 Days Badge 2026', creationDate: '2026-06-20', icon: '/100.png' },
    { id: '9726153', displayName: '50 Days Badge 2026', creationDate: '2026-03-09', icon: '/50-26.png' },
    { id: '8868271', displayName: '50 Days Badge 2025', creationDate: '2025-12-05', icon: '/50-25.png' }
  ]);
  assert.equal(ordered.length, 3);
  assert.equal(ordered[1].displayName, '100 Days Badge 2026');
  assert.equal(ordered[1].featured, true);
  assert.equal(ordered[1].localIcon, 'assets/badges/100-days-2026.png');
});

test('normalizeLeetCodePayload never fabricates missing contest rating or future year activity', () => {
  const normalized = normalizeLeetCodePayload(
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
        badges: [],
        calDefault: { activeYears: [2025, 2026], streak: 24, totalActiveDays: 127, submissionCalendar: '{}' },
        y2025: { streak: 16, totalActiveDays: 1, submissionCalendar: JSON.stringify({ [Date.UTC(2025, 5, 1) / 1000]: 4 }) },
        y2026: { streak: 24, totalActiveDays: 1, submissionCalendar: JSON.stringify({ [Date.UTC(2026, 5, 1) / 1000]: 5 }) },
        y2027: { streak: 0, totalActiveDays: 0, submissionCalendar: '{}' }
      },
      userContestRanking: null
    },
    { startYear: 2025, currentYear: 2027, fetchedAt: '2027-01-01T00:00:00.000Z' }
  );

  assert.equal(normalized.contestRating, null);
  assert.equal(normalized.years['2027'].available, false);
  assert.equal(normalized.years['2027'].submissions, null);
  assert.equal(normalized.years['2027'].activeDays, null);
  assert.equal(selectDefaultYear(normalized.years, 2025, 2027), 2026);
});

test('createCachedLeetCodeService caches for 6 hours, deduplicates, and falls back safely', async () => {
  let clock = 1_000_000;
  let fetchCount = 0;
  let shouldFail = false;

  const service = createCachedLeetCodeService({
    ttlMs: CACHE_TTL_MS,
    now: () => clock,
    fetchLive: async () => {
      fetchCount += 1;
      if (shouldFail) throw new Error('Simulated upstream outage');
      return {
        ...VERIFIED_FALLBACK_DATA,
        source: 'live',
        updatedAt: new Date(clock).toISOString()
      };
    }
  });

  const first = await service.getStats();
  assert.equal(first.cacheStatus, 'MISS');
  assert.equal(fetchCount, 1);

  clock += 60_000; // +1 min (< 6h)
  const second = await service.getStats();
  assert.equal(second.cacheStatus, 'HIT');
  assert.equal(fetchCount, 1);

  clock += CACHE_TTL_MS + 1; // > 6h
  shouldFail = true;
  const stale = await service.getStats();
  assert.equal(stale.cacheStatus, 'STALE');
  assert.equal(stale.data.stale, true);

  service.clearCache();
  const fallback = await service.getStats();
  assert.equal(fallback.cacheStatus, 'FALLBACK');
  assert.equal(fallback.data.source, 'fallback');
});

test('Cloudflare Pages, Vercel, and local HTTP server return 6h cache headers and JSON', async () => {
  const mockLiveService = createCachedLeetCodeService({
    fetchLive: async () => ({
      ...VERIFIED_FALLBACK_DATA,
      source: 'live',
      updatedAt: '2027-01-01T12:00:00.000Z'
    })
  });

  // Cloudflare Pages Function with mock Edge cache
  const store = new Map();
  const mockCache = {
    async match(req) {
      return store.get(req.url) || undefined;
    },
    async put(req, res) {
      store.set(req.url, res);
    }
  };
  const pagesHandler = createPagesHandler({ service: mockLiveService, getCache: () => /** @type {any} */ (mockCache) });
  const cfRes1 = await pagesHandler({ request: new Request('https://example.pages.dev/api/leetcode') });
  assert.equal(cfRes1.status, 200);
  assert.equal(cfRes1.headers.get('X-LeetCode-Cache'), 'MISS');
  assert.match(cfRes1.headers.get('Cache-Control') || '', new RegExp(`max-age=${CACHE_TTL_SECONDS}`));

  const cfRes2 = await pagesHandler({ request: new Request('https://example.pages.dev/api/leetcode') });
  assert.equal(cfRes2.headers.get('X-LeetCode-Cache'), 'HIT');

  // Vercel Function
  const vercelHandler = createVercelHandler(mockLiveService);
  const vRes = await vercelHandler(new Request('https://example.vercel.app/api/leetcode'));
  assert.equal(vRes.status, 200);
  assert.match(vRes.headers.get('Cache-Control') || '', new RegExp(`s-maxage=${CACHE_TTL_SECONDS}`));

  // Local HTTP Server
  const server = createPortfolioServer({ rootDir: ROOT_DIR, service: mockLiveService });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    const addr = server.address();
    const port = typeof addr === 'object' && addr ? addr.port : 0;
    const apiRes = await fetch(`http://127.0.0.1:${port}/api/leetcode`);
    assert.equal(apiRes.status, 200);
    assert.match(apiRes.headers.get('Cache-Control') || '', new RegExp(`max-age=${CACHE_TTL_SECONDS}`));
    const payload = await apiRes.json();
    assert.equal(validateLeetCodePayload(payload).valid, true);

    const htmlRes = await fetch(`http://127.0.0.1:${port}/`);
    assert.equal(htmlRes.status, 200);
    const htmlBody = await htmlRes.text();
    assert.ok(htmlBody.includes('<leetcode-dashboard'));
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('all 3 extracted badge PNG files exist and are valid PNGs', () => {
  for (const name of ['50-days-2025.png', '100-days-2026.png', '50-days-2026.png']) {
    const buf = fs.readFileSync(path.join(ROOT_DIR, 'assets', 'badges', name));
    assert.ok(buf.length > 1000, `${name} unexpectedly small`);
    assert.equal(buf.subarray(0, 4).toString('hex'), '89504e47', `${name} is not a PNG`);
  }
});
