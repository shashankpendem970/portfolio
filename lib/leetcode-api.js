// @ts-check

import {
  CACHE_TTL_MS,
  CACHE_TTL_SECONDS,
  LEETCODE_PROFILE_URL,
  LEETCODE_USERNAME,
  START_YEAR,
  computeMaxCrossYearStreak,
  orderBadges,
  selectDefaultYear,
  validateLeetCodePayload
} from './leetcode-helpers.js';
import { VERIFIED_FALLBACK_DATA } from './leetcode-fallback.js';

const LEETCODE_GRAPHQL_ENDPOINT = 'https://leetcode.com/graphql';

/**
 * Build a single GraphQL query for public LeetCode profile, badges, contest ranking, and yearly calendars.
 * @param {number[]} years
 * @returns {string}
 */
export function buildLeetCodeQuery(years) {
  const safeYears = years.filter((y) => Number.isInteger(y) && y >= 2015 && y <= 2100);
  const calendarFields = safeYears
    .map(
      (y) =>
        `y${y}: userCalendar(year: ${y}) { streak totalActiveDays submissionCalendar }`
    )
    .join('\n      ');

  return `
    query userPublicDashboard($username: String!) {
      matchedUser(username: $username) {
        username
        submitStatsGlobal {
          acSubmissionNum {
            difficulty
            count
          }
        }
        languageProblemCount {
          languageName
          problemsSolved
        }
        badges {
          id
          name
          shortName
          displayName
          icon
          creationDate
        }
        activeBadge {
          id
          displayName
          icon
        }
        calDefault: userCalendar {
          activeYears
          streak
          totalActiveDays
          submissionCalendar
        }
        ${calendarFields}
      }
      userContestRanking(username: $username) {
        rating
        attendedContestsCount
        globalRanking
        topPercentage
      }
    }
  `;
}

/**
 * Convert raw LeetCode epoch-second submissionCalendar JSON into YYYY-MM-DD -> count strictly for `year`.
 * @param {string | undefined | null} rawJson
 * @param {number} year
 * @returns {{ calendar: Record<string, number>, submissions: number, activeDays: number }}
 */
function parseYearSubmissionCalendar(rawJson, year) {
  /** @type {Record<string, number>} */
  const calendar = {};
  let submissions = 0;

  if (!rawJson) {
    return { calendar, submissions: 0, activeDays: 0 };
  }

  /** @type {Record<string, number>} */
  let parsed = {};
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return { calendar, submissions: 0, activeDays: 0 };
  }

  const prefix = `${year}-`;
  for (const [tsKey, rawCount] of Object.entries(parsed)) {
    const count = Number(rawCount) || 0;
    if (count <= 0) continue;
    const tsSec = Number(tsKey);
    if (!Number.isFinite(tsSec)) continue;
    const dateStr = new Date(tsSec * 1000).toISOString().slice(0, 10);
    if (!dateStr.startsWith(prefix)) continue;
    calendar[dateStr] = (calendar[dateStr] || 0) + count;
    submissions += count;
  }

  return {
    calendar,
    submissions,
    activeDays: Object.keys(calendar).length
  };
}

/**
 * Normalize raw LeetCode GraphQL response data into the dashboard contract without fabricating missing data.
 * @param {any} graphqlData
 * @param {{ username?: string, startYear?: number, currentYear?: number, fetchedAt?: string }} [options]
 */
export function normalizeLeetCodePayload(graphqlData, options = {}) {
  const username = options.username || LEETCODE_USERNAME;
  const startYear = options.startYear || START_YEAR;
  const currentYear = options.currentYear || new Date().getUTCFullYear();
  const fetchedAt = options.fetchedAt || new Date().toISOString();

  const mu = graphqlData?.matchedUser;
  if (!mu) {
    throw new Error(`LeetCode user "${username}" not found in GraphQL response`);
  }

  const acList = Array.isArray(mu.submitStatsGlobal?.acSubmissionNum)
    ? mu.submitStatsGlobal.acSubmissionNum
    : [];
  const getDifficultyCount = (diff) => {
    const item = acList.find((x) => x?.difficulty === diff);
    return Number(item?.count) || 0;
  };

  const easy = getDifficultyCount('Easy');
  const medium = getDifficultyCount('Medium');
  const hard = getDifficultyCount('Hard');
  const total = getDifficultyCount('All') || easy + medium + hard;

  const languages = (Array.isArray(mu.languageProblemCount) ? mu.languageProblemCount : [])
    .map((l) => ({
      name: String(l?.languageName || ''),
      count: Number(l?.problemsSolved) || 0
    }))
    .filter((l) => l.name && l.count > 0)
    .sort((a, b) => b.count - a.count);

  const badges = orderBadges(Array.isArray(mu.badges) ? mu.badges : []);

  const activeYears = Array.isArray(mu.calDefault?.activeYears)
    ? mu.calDefault.activeYears.map(Number).filter(Number.isFinite)
    : [];

  const maxYear = Math.max(currentYear, ...activeYears, startYear);
  /** @type {Record<string, { available: boolean, submissions: number | null, activeDays: number | null, streak: number, calendar: Record<string, number> }>} */
  const years = {};
  /** @type {Record<string, Record<string, number>>} */
  const allCalendars = {};
  /** @type {number[]} */
  const yearlyStreaks = [];

  for (let y = startYear; y <= maxYear; y++) {
    const calObj = mu[`y${y}`] || (y === currentYear ? mu.calDefault : null);
    const { calendar, submissions, activeDays } = parseYearSubmissionCalendar(
      calObj?.submissionCalendar,
      y
    );
    const reportedActiveDays = Number(calObj?.totalActiveDays) || 0;
    const streak = Number(calObj?.streak) || 0;
    const hasActivity = activeDays > 0 || reportedActiveDays > 0 || activeYears.includes(y);

    if (hasActivity) {
      years[String(y)] = {
        available: true,
        submissions,
        activeDays: activeDays || reportedActiveDays,
        streak,
        calendar
      };
      allCalendars[String(y)] = calendar;
      yearlyStreaks.push(streak);
    } else {
      years[String(y)] = {
        available: false,
        submissions: null,
        activeDays: null,
        streak: 0,
        calendar: {}
      };
    }
  }

  const crossYearStreak = computeMaxCrossYearStreak(allCalendars);
  const maxStreak = Math.max(
    crossYearStreak,
    Number(mu.calDefault?.streak) || 0,
    ...yearlyStreaks,
    0
  );

  const rawRating = graphqlData?.userContestRanking?.rating;
  const contestRating =
    typeof rawRating === 'number' && Number.isFinite(rawRating)
      ? Math.round(rawRating)
      : null;

  const payload = {
    username: mu.username || username,
    profileUrl: `https://leetcode.com/u/${encodeURIComponent(mu.username || username)}/`,
    solved: { total, easy, medium, hard },
    languages,
    badges,
    contestRating,
    maxStreak,
    defaultYear: selectDefaultYear(years, startYear, maxYear),
    years,
    updatedAt: fetchedAt,
    cacheTtlSeconds: CACHE_TTL_SECONDS,
    source: 'live'
  };

  const validation = validateLeetCodePayload(payload);
  if (!validation.valid) {
    throw new Error(`Normalized LeetCode payload failed validation: ${validation.errors.join(', ')}`);
  }

  return payload;
}

/**
 * Fetch live public LeetCode statistics via GraphQL with AbortController timeout.
 * @param {{ username?: string, startYear?: number, currentYear?: number, fetchImpl?: typeof fetch, timeoutMs?: number }} [options]
 */
export async function fetchLiveLeetCodeStats(options = {}) {
  const username = options.username || LEETCODE_USERNAME;
  const startYear = options.startYear || START_YEAR;
  const currentYear = options.currentYear || new Date().getUTCFullYear();
  const fetchImpl = options.fetchImpl || fetch;
  const timeoutMs = options.timeoutMs || 10000;

  const years = [];
  for (let y = startYear; y <= Math.max(startYear, currentYear); y++) {
    years.push(y);
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetchImpl(LEETCODE_GRAPHQL_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Referer: LEETCODE_PROFILE_URL,
        'User-Agent': 'Mozilla/5.0 (compatible; ShashankPortfolio/1.0)'
      },
      body: JSON.stringify({
        query: buildLeetCodeQuery(years),
        variables: { username }
      }),
      signal: controller.signal
    });

    if (!response.ok) {
      throw new Error(`LeetCode GraphQL returned HTTP ${response.status}`);
    }

    const json = await response.json();
    if (Array.isArray(json?.errors) && json.errors.length > 0 && !json?.data?.matchedUser) {
      throw new Error(`LeetCode GraphQL error: ${json.errors[0]?.message || 'Unknown error'}`);
    }

    return normalizeLeetCodePayload(json?.data, {
      username,
      startYear,
      currentYear,
      fetchedAt: new Date().toISOString()
    });
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Create a 6-hour in-memory cached LeetCode service with single-flight deduplication and safe fallback.
 * @param {{
 *   ttlMs?: number,
 *   fetchLive?: typeof fetchLiveLeetCodeStats,
 *   fallback?: typeof VERIFIED_FALLBACK_DATA,
 *   now?: () => number
 * }} [options]
 */
export function createCachedLeetCodeService(options = {}) {
  const ttlMs = options.ttlMs ?? CACHE_TTL_MS;
  const fetchLive = options.fetchLive || fetchLiveLeetCodeStats;
  const fallback = options.fallback || VERIFIED_FALLBACK_DATA;
  const now = options.now || (() => Date.now());

  /** @type {{ data: any, expiresAt: number } | null} */
  let cacheEntry = null;
  /** @type {Promise<{ data: any, cacheStatus: 'HIT' | 'MISS' | 'STALE' | 'FALLBACK' }> | null} */
  let inFlight = null;

  /**
   * Retrieve cached or freshly fetched LeetCode stats.
   * @param {{ username?: string, startYear?: number, currentYear?: number, forceRefresh?: boolean }} [params]
   */
  async function getStats(params = {}) {
    const t = now();
    if (!params.forceRefresh && cacheEntry && t < cacheEntry.expiresAt) {
      return { data: cacheEntry.data, cacheStatus: /** @type {const} */ ('HIT') };
    }

    if (inFlight) {
      return inFlight;
    }

    inFlight = (async () => {
      try {
        const liveData = await fetchLive({
          username: params.username,
          startYear: params.startYear,
          currentYear: params.currentYear
        });
        cacheEntry = {
          data: liveData,
          expiresAt: now() + ttlMs
        };
        return { data: liveData, cacheStatus: /** @type {const} */ ('MISS') };
      } catch (err) {
        if (cacheEntry) {
          return {
            data: { ...cacheEntry.data, stale: true },
            cacheStatus: /** @type {const} */ ('STALE')
          };
        }
        return {
          data: {
            ...fallback,
            fallbackReason: err instanceof Error ? err.message : 'Upstream fetch failed'
          },
          cacheStatus: /** @type {const} */ ('FALLBACK')
        };
      } finally {
        inFlight = null;
      }
    })();

    return inFlight;
  }

  function clearCache() {
    cacheEntry = null;
  }

  return { getStats, clearCache };
}
