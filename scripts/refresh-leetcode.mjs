// @ts-check

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { fetchLiveLeetCodeStats } from '../lib/leetcode-api.js';
import { LEETCODE_USERNAME, START_YEAR, validateLeetCodePayload } from '../lib/leetcode-helpers.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const OUTPUT_PATH = path.join(ROOT_DIR, 'data', 'leetcode.json');

async function main() {
  const data = await fetchLiveLeetCodeStats({
    username: LEETCODE_USERNAME,
    startYear: START_YEAR,
    currentYear: new Date().getUTCFullYear()
  });

  const validation = validateLeetCodePayload(data);
  if (!validation.valid) {
    throw new Error(`Refusing to write invalid LeetCode JSON: ${validation.errors.join(', ')}`);
  }

  fs.mkdirSync(path.dirname(OUTPUT_PATH), { recursive: true });
  fs.writeFileSync(OUTPUT_PATH, JSON.stringify(data, null, 2) + '\n', 'utf8');
  console.log(
    `Refreshed ${OUTPUT_PATH}: total=${data.solved.total} (E:${data.solved.easy}/M:${data.solved.medium}/H:${data.solved.hard}), maxStreak=${data.maxStreak}, updatedAt=${data.updatedAt}`
  );
}

main().catch((err) => {
  console.error('Failed to refresh LeetCode stats:', err);
  process.exit(1);
});
