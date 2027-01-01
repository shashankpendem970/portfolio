// @ts-check

import { createCachedLeetCodeService } from '../../lib/leetcode-api.js';
import { CACHE_TTL_SECONDS, LEETCODE_USERNAME } from '../../lib/leetcode-helpers.js';

const defaultService = createCachedLeetCodeService();

/**
 * Build a Cloudflare Pages Function GET handler with 6-hour edge caching and safe fallback.
 * @param {{ service?: ReturnType<typeof createCachedLeetCodeService>, getCache?: () => Cache | undefined }} [deps]
 */
export function createPagesHandler(deps = {}) {
  const service = deps.service || defaultService;
  const getCache =
    deps.getCache ||
    (() => (typeof caches !== 'undefined' && caches.default ? caches.default : undefined));

  /**
   * @param {{ request: Request, waitUntil?: (promise: Promise<unknown>) => void }} context
   */
  return async function onRequestGet(context) {
    const reqUrl = new URL(context.request.url);
    const username = reqUrl.searchParams.get('username') || LEETCODE_USERNAME;
    const forceRefresh = reqUrl.searchParams.get('refresh') === '1';
    const cacheKey = new Request(`${reqUrl.origin}/api/leetcode?username=${encodeURIComponent(username)}`);
    const edgeCache = getCache();

    if (!forceRefresh && edgeCache) {
      const cached = await edgeCache.match(cacheKey);
      if (cached) {
        const hitResp = new Response(cached.body, cached);
        hitResp.headers.set('X-LeetCode-Cache', 'HIT');
        return hitResp;
      }
    }

    const { data, cacheStatus } = await service.getStats({ username, forceRefresh });
    const isLive = cacheStatus === 'MISS' || cacheStatus === 'HIT';
    const cacheControl = isLive
      ? `public, max-age=${CACHE_TTL_SECONDS}, s-maxage=${CACHE_TTL_SECONDS}, stale-while-revalidate=3600`
      : 'public, max-age=300';

    const response = new Response(JSON.stringify(data), {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': cacheControl,
        'X-LeetCode-Cache': cacheStatus
      }
    });

    if (isLive && edgeCache) {
      const putPromise = edgeCache.put(cacheKey, response.clone());
      if (typeof context.waitUntil === 'function') {
        context.waitUntil(putPromise);
      } else {
        await putPromise;
      }
    }

    return response;
  };
}

export const onRequestGet = createPagesHandler();
