// @ts-check

import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createCachedLeetCodeService } from './lib/leetcode-api.js';
import { CACHE_TTL_SECONDS, LEETCODE_USERNAME } from './lib/leetcode-helpers.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const MIME_TYPES = Object.freeze({
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon'
});

/**
 * Create a local Node HTTP server that serves static portfolio assets and /api/leetcode with 6-hour caching.
 * @param {{ rootDir?: string, service?: ReturnType<typeof createCachedLeetCodeService> }} [options]
 */
export function createPortfolioServer(options = {}) {
  const rootDir = path.resolve(options.rootDir || __dirname);
  const service = options.service || createCachedLeetCodeService();

  return http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url || '/', 'http://127.0.0.1');
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Method Not Allowed');
        return;
      }

      if (url.pathname === '/api/leetcode') {
        const username = url.searchParams.get('username') || LEETCODE_USERNAME;
        const forceRefresh = url.searchParams.get('refresh') === '1';
        const { data, cacheStatus } = await service.getStats({ username, forceRefresh });
        const isLive = cacheStatus === 'MISS' || cacheStatus === 'HIT';
        const cacheControl = isLive
          ? `public, max-age=${CACHE_TTL_SECONDS}, s-maxage=${CACHE_TTL_SECONDS}, stale-while-revalidate=3600`
          : 'public, max-age=300';

        const body = JSON.stringify(data);
        res.writeHead(200, {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': cacheControl,
          'X-LeetCode-Cache': cacheStatus
        });
        res.end(req.method === 'HEAD' ? undefined : body);
        return;
      }

      const relPath = url.pathname === '/' ? 'index.html' : decodeURIComponent(url.pathname).replace(/^\/+/, '');
      const resolvedPath = path.resolve(rootDir, relPath);

      if (!resolvedPath.startsWith(rootDir + path.sep) && resolvedPath !== rootDir) {
        res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Forbidden');
        return;
      }

      let filePath = resolvedPath;
      if (fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) {
        filePath = path.join(filePath, 'index.html');
      }

      if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Not Found');
        return;
      }

      const ext = path.extname(filePath).toLowerCase();
      const contentType = MIME_TYPES[ext] || 'application/octet-stream';
      const content = fs.readFileSync(filePath);
      res.writeHead(200, {
        'Content-Type': contentType,
        'Cache-Control': 'no-cache'
      });
      res.end(req.method === 'HEAD' ? undefined : content);
    } catch (err) {
      res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: err instanceof Error ? err.message : 'Internal server error' }));
    }
  });
}

const isEntry = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isEntry) {
  const host = process.env.HOST || '127.0.0.1';
  const port = Number(process.env.PORT || 8000);
  const server = createPortfolioServer();
  server.listen(port, host, () => {
    console.log(`Serving Shashank-Portfolio on http://${host}:${port}/`);
  });
}
