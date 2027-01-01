// @ts-check

import { createCachedLeetCodeService } from '../lib/leetcode-api.js';
import { CACHE_TTL_SECONDS, LEETCODE_USERNAME } from '../lib/leetcode-helpers.js';

const defaultService = createCachedLeetCodeService();

/**
 * Create a Vercel Web-standard GET handler backed by the 6-hour cached LeetCode service.
 * @param {ReturnType<typeof createCachedLeetCodeService>} [service]
 */
export function createVercelHandler(service = defaultService) {
  /**
   * @param {Request} request
   */
  return async function GET(request) {
    const reqUrl = new URL(request.url);
    const username = reqUrl.searchParams.get('username') || LEETCODE_USERNAME;
    const forceRefresh = reqUrl.searchParams.get('refresh') === '1';

    const { data, cacheStatus } = await service.getStats({ username, forceRefresh });
    const isLive = cacheStatus === 'MISS' || cacheStatus === 'HIT';
    const cacheControl = isLive
      ? `public, s-maxage=${CACHE_TTL_SECONDS}, max-age=3600, stale-while-revalidate=3600`
      : 'public, max-age=300';

    return new Response(JSON.stringify(data), {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': cacheControl,
        'X-LeetCode-Cache': cacheStatus
      }
    });
  };
}

export const GET = createVercelHandler();
