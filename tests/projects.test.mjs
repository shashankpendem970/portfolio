// @ts-check

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  PROJECT_STATUS_META,
  SELECTED_PROJECTS,
  getProjectStatusMeta,
  isProjectInteractive,
  renderStatusIconSvg
} from '../lib/projects-data.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');

test('SELECTED_PROJECTS enforces exact order and omits TrustBridge', () => {
  assert.deepEqual(
    SELECTED_PROJECTS.map((p) => p.title),
    ['Maa Tarini', 'JanaSankalp', 'Untitled']
  );
  assert.equal(
    SELECTED_PROJECTS.some((p) => p.title.toLowerCase().includes('trustbridge')),
    false
  );
});

test('completed and in-progress status metadata match required icons, colors, and animation', () => {
  const completed = getProjectStatusMeta('completed');
  assert.equal(completed.label, 'Completed');
  assert.equal(completed.color, '#15803D');
  assert.equal(completed.icon, 'circle-check');
  assert.equal(completed.animated, false);
  assert.equal(PROJECT_STATUS_META.completed, completed);

  const inProgress = getProjectStatusMeta('in-progress');
  assert.equal(inProgress.label, 'In Progress');
  assert.equal(inProgress.color, '#B45309');
  assert.equal(inProgress.icon, 'loader-circle');
  assert.equal(inProgress.animated, true);

  const checkSvg = renderStatusIconSvg('circle-check');
  assert.ok(checkSvg.includes('<svg') && !checkSvg.includes('status-badge-icon--spin'));

  const loaderSvg = renderStatusIconSvg('loader-circle');
  assert.ok(loaderSvg.includes('<svg') && loaderSvg.includes('status-badge-icon--spin'));
});

test('Maa Tarini and JanaSankalp are interactive completed projects while Untitled stays non-clickable', () => {
  const [maaTarini, janaSankalp, untitled] = SELECTED_PROJECTS;

  assert.equal(isProjectInteractive(maaTarini), true);
  assert.equal(maaTarini.icon, 'assets/icon-books.webp');
  assert.equal(maaTarini.liveUrl, 'https://maa-tarini-stationery.pages.dev/');

  assert.equal(isProjectInteractive(janaSankalp), true);
  assert.equal(janaSankalp.icon, 'assets/icon-buildings.webp');

  assert.equal(isProjectInteractive(untitled), false);
  assert.equal(untitled.icon, 'assets/icon-rocket.webp');
  assert.equal(untitled.status, 'in-progress');
  assert.equal(untitled.clickable, false);
  assert.equal(untitled.summary, null);
  assert.equal(untitled.body, null);
  assert.equal(untitled.liveUrl, null);
  assert.deepEqual(untitled.tags, []);
});

test('assets/icon-rocket.webp exists and is a valid WebP image', () => {
  const rocketPath = path.join(ROOT_DIR, 'assets', 'icon-rocket.webp');
  const buf = fs.readFileSync(rocketPath);
  assert.ok(buf.length > 5000, 'icon-rocket.webp unexpectedly small');
  assert.equal(buf.subarray(0, 4).toString('ascii'), 'RIFF');
  assert.equal(buf.subarray(8, 12).toString('ascii'), 'WEBP');
});
