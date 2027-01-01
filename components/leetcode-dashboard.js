// @ts-check

import {
  CACHE_TTL_MS,
  INTENSITY_COLORS,
  LEETCODE_PROFILE_URL,
  LEETCODE_USERNAME,
  START_YEAR,
  buildYearCalendarGrid,
  computeLanguageBarPct,
  formatUpdatedTimestamp,
  selectDefaultYear,
  validateLeetCodePayload
} from '../lib/leetcode-helpers.js';
import { VERIFIED_FALLBACK_DATA } from '../lib/leetcode-fallback.js';

const STORAGE_KEY_PREFIX = 'lc_dashboard_cache_v1_';
const DONUT_RADIUS = 102;
const DONUT_CIRCUMFERENCE = 2 * Math.PI * DONUT_RADIUS;

const LANG_ICONS = Object.freeze({
  Java: `<svg viewBox="0 0 46 46" width="28" height="28" fill="none" stroke-width="3" stroke-linecap="round" aria-hidden="true">
    <path stroke="#e45622" d="M23 1C28 10 4 11 18 21M30 8Q15 16 23 22"/>
    <path stroke="#3170a0" d="M4 24Q19 29 34 24L31 35Q20 41 9 35Z M35 25Q47 23 37 32M3 40Q19 46 37 40"/>
  </svg>`,
  Python3: `<svg viewBox="0 0 44 44" width="28" height="28" aria-hidden="true">
    <path fill="#346eac" d="M11 12V6Q11 1 22 1T33 6V17Q33 22 28 22H15Q9 22 9 31H6Q0 31 0 21T6 12H22V10H11Z"/>
    <circle cx="17" cy="6" r="2" fill="#ffffff"/>
    <g transform="rotate(180 22 22)">
      <path fill="#ffc333" d="M11 12V6Q11 1 22 1T33 6V17Q33 22 28 22H15Q9 22 9 31H6Q0 31 0 21T6 12H22V10H11Z"/>
      <circle cx="17" cy="6" r="2" fill="#ffffff"/>
    </g>
  </svg>`,
  MySQL: `<svg viewBox="0 0 44 46" width="28" height="28" aria-hidden="true">
    <path fill="#108999" d="M3 8V36C3 46 41 46 41 36V8Z"/>
    <ellipse cx="22" cy="8" rx="19" ry="7" fill="#38b5c1"/>
    <path stroke="#ffffff" stroke-width="2" fill="none" d="M3 17C3 26 41 26 41 17M3 26C3 35 41 35 41 26"/>
  </svg>`
});

/**
 * Escape HTML special characters for safe template interpolation.
 * @param {unknown} str
 * @returns {string}
 */
function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Reusable native Web Component rendering live + cached LeetCode problem-solving telemetry.
 */
export class LeetCodeDashboard extends HTMLElement {
  constructor() {
    super();
    /** @type {any} */
    this._data = structuredClone(VERIFIED_FALLBACK_DATA);
    this._selectedYear = this._data.defaultYear || 2026;
    this._selectedBadgeId =
      this._data.badges.find((b) => b.featured)?.id || this._data.badges[0]?.id || null;
    this._inView = false;
    this._hasAnimatedCounters = false;
    /** @type {IntersectionObserver | null} */
    this._observer = null;
    /** @type {number | null} */
    this._refreshTimer = null;
    this._onVisibilityChange = this._handleVisibilityChange.bind(this);
  }

  get username() {
    return this.getAttribute('username') || LEETCODE_USERNAME;
  }

  get profileUrl() {
    return this.getAttribute('profile-url') || LEETCODE_PROFILE_URL;
  }

  get endpoint() {
    return this.getAttribute('endpoint') || '/api/leetcode';
  }

  get staticFallback() {
    return this.getAttribute('static-fallback') || 'data/leetcode.json';
  }

  get startYear() {
    return Number(this.getAttribute('start-year')) || START_YEAR;
  }

  get cacheTtlMs() {
    return Number(this.getAttribute('cache-ttl-ms')) || CACHE_TTL_MS;
  }

  connectedCallback() {
    const cached = this._readLocalCache();
    if (cached) {
      this._data = cached;
      this._selectedYear = selectDefaultYear(
        this._data.years,
        this.startYear,
        new Date().getUTCFullYear()
      );
      this._selectedBadgeId =
        this._data.badges.find((b) => b.featured)?.id || this._data.badges[0]?.id || null;
    }

    this._render();
    this._setupObserver();
    this._loadFreshDataIfNeeded();

    document.addEventListener('visibilitychange', this._onVisibilityChange);
    this._refreshTimer = window.setInterval(() => {
      this._loadFreshDataIfNeeded();
    }, Math.min(this.cacheTtlMs, 3600000));
  }

  disconnectedCallback() {
    if (this._observer) {
      this._observer.disconnect();
      this._observer = null;
    }
    if (this._refreshTimer !== null) {
      clearInterval(this._refreshTimer);
      this._refreshTimer = null;
    }
    document.removeEventListener('visibilitychange', this._onVisibilityChange);
  }

  _handleVisibilityChange() {
    if (!document.hidden) {
      this._loadFreshDataIfNeeded();
    }
  }

  _storageKey() {
    return STORAGE_KEY_PREFIX + this.username;
  }

  _readLocalCache() {
    try {
      const raw = window.localStorage.getItem(this._storageKey());
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed.savedAt !== 'number') return null;
      if (Date.now() - parsed.savedAt > this.cacheTtlMs) return null;
      const check = validateLeetCodePayload(parsed.data);
      return check.valid ? parsed.data : null;
    } catch {
      return null;
    }
  }

  /**
   * @param {any} data
   */
  _writeLocalCache(data) {
    try {
      window.localStorage.setItem(
        this._storageKey(),
        JSON.stringify({ savedAt: Date.now(), data })
      );
    } catch {
      // Ignore storage quota / private mode failures
    }
  }

  async _loadFreshDataIfNeeded() {
    const cached = this._readLocalCache();
    if (cached && cached.source === 'live') {
      return;
    }

    const candidates = [
      `${this.endpoint}?username=${encodeURIComponent(this.username)}`,
      this.staticFallback
    ].filter(Boolean);

    for (const url of candidates) {
      try {
        const resp = await fetch(url, { headers: { Accept: 'application/json' } });
        if (!resp.ok) continue;
        const json = await resp.json();
        const check = validateLeetCodePayload(json);
        if (!check.valid) continue;

        this._data = json;
        if (json.source === 'live') {
          this._writeLocalCache(json);
        }

        const currentYear = new Date().getUTCFullYear();
        if (!this._data.years[String(this._selectedYear)]) {
          this._selectedYear = selectDefaultYear(this._data.years, this.startYear, currentYear);
        }
        if (!this._data.badges.some((b) => b.id === this._selectedBadgeId)) {
          this._selectedBadgeId =
            this._data.badges.find((b) => b.featured)?.id || this._data.badges[0]?.id || null;
        }
        this._render();
        return;
      } catch {
        // Try next candidate
      }
    }
  }

  _setupObserver() {
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced || !('IntersectionObserver' in window)) {
      this._inView = true;
      this._applyAnimatedState(true);
      return;
    }

    this._observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            this._inView = true;
            this._applyAnimatedState(false);
            this._observer?.disconnect();
            this._observer = null;
            break;
          }
        }
      },
      { threshold: 0.14 }
    );
    this._observer.observe(this);
  }

  /**
   * @param {boolean} instant
   */
  _applyAnimatedState(instant) {
    const card = this.querySelector('.lc-card');
    if (!card) return;
    card.classList.add('lc-in-view');

    const { easy, medium, hard, total } = this._data.solved;
    const sum = total > 0 ? total : easy + medium + hard;
    const segs = [
      { key: 'easy', val: easy },
      { key: 'medium', val: medium },
      { key: 'hard', val: hard }
    ];

    let offset = 0;
    for (const seg of segs) {
      const el = card.querySelector(`[data-arc="${seg.key}"]`);
      if (!el) continue;
      const len = sum > 0 ? (seg.val / sum) * DONUT_CIRCUMFERENCE : 0;
      el.setAttribute('stroke-dasharray', `${len.toFixed(2)} ${DONUT_CIRCUMFERENCE.toFixed(2)}`);
      el.setAttribute('stroke-dashoffset', `${(-offset).toFixed(2)}`);
      offset += len;
    }

    if (!this._hasAnimatedCounters && !instant) {
      this._hasAnimatedCounters = true;
      const totalEl = card.querySelector('[data-count-total]');
      if (totalEl) {
        this._animateNumber(totalEl, sum, 720);
      }
    }
  }

  /**
   * @param {Element} el
   * @param {number} target
   * @param {number} duration
   */
  _animateNumber(el, target, duration) {
    const start = performance.now();
    const tick = (now) => {
      const progress = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      el.textContent = String(Math.round(target * eased));
      if (progress < 1) {
        requestAnimationFrame(tick);
      } else {
        el.textContent = String(target);
      }
    };
    requestAnimationFrame(tick);
  }

  _getYearList() {
    const currentYear = new Date().getUTCFullYear();
    const keys = Object.keys(this._data.years || {})
      .map(Number)
      .filter(Number.isFinite);
    const maxYear = Math.max(currentYear, ...keys, this.startYear);
    /** @type {number[]} */
    const list = [];
    for (let y = this.startYear; y <= maxYear; y++) {
      list.push(y);
    }
    return list;
  }

  _renderDonutSvg() {
    const { easy, medium, hard, total } = this._data.solved;
    const sum = total > 0 ? total : easy + medium + hard;
    const segs = [
      { key: 'easy', val: easy, color: '#26c5b5' },
      { key: 'medium', val: medium, color: '#ffb73b' },
      { key: 'hard', val: hard, color: '#fb7163' }
    ];

    let offset = 0;
    const arcs = segs
      .map((s) => {
        const len = this._inView && sum > 0 ? (s.val / sum) * DONUT_CIRCUMFERENCE : 0;
        const dashOffset = this._inView ? -offset : 0;
        offset += sum > 0 ? (s.val / sum) * DONUT_CIRCUMFERENCE : 0;
        return `<circle
          class="lc-donut-arc"
          data-arc="${s.key}"
          cx="140"
          cy="140"
          r="${DONUT_RADIUS}"
          stroke="${s.color}"
          stroke-dasharray="${len.toFixed(2)} ${DONUT_CIRCUMFERENCE.toFixed(2)}"
          stroke-dashoffset="${dashOffset.toFixed(2)}"
          transform="rotate(-90 140 140)"
        />`;
      })
      .join('');

    return `
      <div class="lc-donut-box">
        <svg class="lc-donut-svg" viewBox="0 0 280 280" role="img" aria-label="${sum} problems solved: ${easy} easy, ${medium} medium, ${hard} hard">
          <circle class="lc-donut-track" cx="140" cy="140" r="${DONUT_RADIUS}" />
          ${arcs}
        </svg>
        <div class="lc-donut-center">
          <span class="lc-solved-total" data-count-total>${sum}</span>
          <span class="lc-solved-label">Solved</span>
        </div>
      </div>
    `;
  }

  _renderHeatmapBody(year) {
    const yearInfo = this._data.years?.[String(year)];
    if (!yearInfo || !yearInfo.available) {
      return `<div class="lc-heatmap-empty">${year} activity unavailable</div>`;
    }

    const grid = buildYearCalendarGrid(year, yearInfo.calendar);
    const cellW = 11.5;
    const cellH = 14.5;
    const colStep = 14.2;
    const rowStep = 17.5;
    const padX = 2;
    const padY = 4;
    const svgW = padX * 2 + grid.weekCount * colStep;
    const svgH = padY + 7 * rowStep + 22;

    const rects = grid.cells
      .map((cell) => {
        const x = (padX + cell.weekIndex * colStep).toFixed(1);
        const y = (padY + cell.dayOfWeek * rowStep).toFixed(1);
        const fill = INTENSITY_COLORS[cell.level];
        const label = `${cell.date}: ${cell.count} submission${cell.count === 1 ? '' : 's'}`;
        return `<rect
          class="lc-heat-cell"
          x="${x}"
          y="${y}"
          width="${cellW}"
          height="${cellH}"
          rx="3"
          fill="${fill}"
          tabindex="0"
          data-date="${cell.date}"
          data-count="${cell.count}"
          data-level="${cell.level}"
          aria-label="${esc(label)}"
        ><title>${esc(label)}</title></rect>`;
      })
      .join('');

    const monthLabels = grid.months
      .map((m) => {
        const x = (padX + m.weekIndex * colStep).toFixed(1);
        const y = (padY + 7 * rowStep + 14).toFixed(1);
        return `<text class="lc-heat-month" x="${x}" y="${y}">${esc(m.label)}</text>`;
      })
      .join('');

    const legendSwatches = INTENSITY_COLORS.map(
      (col, idx) => `<span class="lc-legend-swatch" data-level="${idx}" style="background:${col}"></span>`
    ).join('');

    return `
      <div class="lc-heatmap-scroll">
        <svg class="lc-heatmap-svg" viewBox="0 0 ${svgW.toFixed(1)} ${svgH.toFixed(1)}" role="img" aria-label="Submission heatmap for ${year}">
          ${rects}
          ${monthLabels}
        </svg>
      </div>
      <div class="lc-heatmap-legend" aria-hidden="true">
        <span>Less</span>
        ${legendSwatches}
        <span>More</span>
      </div>
    `;
  }

  _renderLanguages() {
    const total = this._data.solved?.total || 1;
    const langs = this._data.languages || [];

    return langs
      .map((lang) => {
        const pct = computeLanguageBarPct(lang.count, total);
        const lower = lang.name.toLowerCase();
        const modifier = lower.includes('java')
          ? 'java'
          : lower.includes('python')
            ? 'python'
            : lower.includes('mysql') || lower.includes('sql')
              ? 'mysql'
              : 'default';

        const iconSvg =
          LANG_ICONS[lang.name] ||
          `<svg viewBox="0 0 32 32" width="26" height="26" aria-hidden="true"><circle cx="16" cy="16" r="12" fill="#2563eb" opacity="0.2"/><circle cx="16" cy="16" r="6" fill="#2563eb"/></svg>`;

        return `
          <div class="lc-lang-row">
            <span class="lc-lang-icon">${iconSvg}</span>
            <span class="lc-lang-name">${esc(lang.name)}</span>
            <div class="lc-bar-track" aria-hidden="true">
              <div class="lc-bar-fill lc-bar-fill--${modifier}" style="--bar-pct: ${pct.toFixed(2)}%;"></div>
            </div>
            <span class="lc-lang-count">${lang.count}</span>
          </div>
        `;
      })
      .join('');
  }

  _renderBadges() {
    const badges = this._data.badges || [];
    if (badges.length === 0) {
      return '<p class="lc-badge-date">No public badges earned yet.</p>';
    }

    const activeBadge =
      badges.find((b) => b.id === this._selectedBadgeId) ||
      badges.find((b) => b.featured) ||
      badges[0];

    const buttons = badges
      .map((badge) => {
        const isSelected = badge.id === activeBadge.id;
        const classes = ['lc-badge-btn'];
        if (badge.featured) classes.push('is-featured');
        if (isSelected) classes.push('is-selected');

        const imgSrc = badge.localIcon || badge.icon;
        return `
          <button
            type="button"
            class="${classes.join(' ')}"
            data-badge-id="${esc(badge.id)}"
            aria-pressed="${isSelected ? 'true' : 'false'}"
            aria-label="${esc(badge.displayName)}"
          >
            <img src="${esc(imgSrc)}" alt="${esc(badge.displayName)}" loading="lazy" decoding="async">
          </button>
        `;
      })
      .join('');

    const earnedDate = activeBadge.creationDate
      ? `Earned ${activeBadge.creationDate}`
      : '';

    return `
      <div class="lc-badges-stage">${buttons}</div>
      <p class="lc-badge-caption" data-badge-caption>${esc(activeBadge.displayName)}</p>
      <p class="lc-badge-date" data-badge-date>${esc(earnedDate)}</p>
    `;
  }

  _render() {
    const d = this._data;
    const years = this._getYearList();
    const activeYearInfo = d.years?.[String(this._selectedYear)] || {
      available: false,
      submissions: null,
      activeDays: null
    };

    const contestVal =
      typeof d.contestRating === 'number' && Number.isFinite(d.contestRating)
        ? d.contestRating.toLocaleString('en-US')
        : '—';
    const contestMeta =
      typeof d.contestRating === 'number' ? '' : '<span class="lc-stat-meta">Unrated</span>';

    const streakVal = `${d.maxStreak} days`;
    const submissionsVal =
      activeYearInfo.available && typeof activeYearInfo.submissions === 'number'
        ? activeYearInfo.submissions.toLocaleString('en-US')
        : '—';
    const activeDaysVal =
      activeYearInfo.available && typeof activeYearInfo.activeDays === 'number'
        ? activeYearInfo.activeDays.toLocaleString('en-US')
        : '—';

    const updatedHuman = formatUpdatedTimestamp(d.updatedAt);
    const isFallback = d.source !== 'live';

    const yearButtons = years
      .map((y) => {
        const active = y === this._selectedYear;
        return `<button type="button" class="lc-year-btn" data-year="${y}" aria-pressed="${active ? 'true' : 'false'}" aria-label="Show ${y} activity">${y}</button>`;
      })
      .join('');

    this.innerHTML = `
      <div class="lc-card glass-surface${this._inView ? ' lc-in-view' : ''}" data-glass-reactive>
        <div class="lc-header">
          <div class="lc-brand">
            <svg class="lc-brand-mark" viewBox="0 0 96 100" fill="none" stroke-width="11" stroke-linecap="round" aria-hidden="true">
              <path d="M56 8L19 46Q8 58 20 70L38 87" stroke="#101622"/>
              <path d="M38 87Q50 98 65 83L75 73M46 19Q58 14 73 32M48 55H87" stroke="#efa713"/>
            </svg>
            <div class="lc-brand-meta">
              <h3 class="lc-title">LeetCode</h3>
              <p class="lc-handle">${esc(d.username || this.username)}</p>
            </div>
          </div>

          <div class="lc-header-actions">
            <span class="lc-updated-pill" title="Last successful statistics update">
              <span class="lc-status-dot${isFallback ? ' is-fallback' : ''}" aria-hidden="true"></span>
              <span>Updated <time datetime="${esc(d.updatedAt)}">${esc(updatedHuman)}</time></span>
            </span>
            <a class="lc-profile-btn" href="${esc(d.profileUrl || this.profileUrl)}" target="_blank" rel="noopener noreferrer">
              <span>View profile</span>
              <svg viewBox="0 0 18 18" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M4.5 13.5L13.5 4.5M6.5 4.5H13.5V11.5"/>
              </svg>
            </a>
          </div>
        </div>

        <div class="lc-upper-grid">
          <div class="lc-solved-wrap">
            ${this._renderDonutSvg()}
            <div class="lc-diff-list">
              <div class="lc-diff-item" tabindex="0" data-diff="easy">
                <span class="lc-diff-name"><span class="lc-diff-dot lc-diff-dot--easy" aria-hidden="true"></span>Easy</span>
                <span class="lc-diff-count">${d.solved.easy}</span>
              </div>
              <div class="lc-diff-item" tabindex="0" data-diff="medium">
                <span class="lc-diff-name"><span class="lc-diff-dot lc-diff-dot--medium" aria-hidden="true"></span>Medium</span>
                <span class="lc-diff-count">${d.solved.medium}</span>
              </div>
              <div class="lc-diff-item" tabindex="0" data-diff="hard">
                <span class="lc-diff-name"><span class="lc-diff-dot lc-diff-dot--hard" aria-hidden="true"></span>Hard</span>
                <span class="lc-diff-count">${d.solved.hard}</span>
              </div>
            </div>
          </div>

          <div class="lc-v-divider" aria-hidden="true"></div>

          <div class="lc-heatmap-section">
            <div class="lc-heatmap-header">
              <h4 class="lc-panel-title">Submission activity</h4>
              <div class="lc-year-tabs" role="group" aria-label="Select submission year">
                ${yearButtons}
              </div>
            </div>
            <div class="lc-heatmap-container" data-heatmap-container>
              ${this._renderHeatmapBody(this._selectedYear)}
            </div>
            <div class="lc-tooltip" role="status" aria-live="polite" data-lc-tooltip></div>
          </div>
        </div>

        <div class="lc-mid-grid">
          <div>
            <h4 class="lc-panel-title">Languages</h4>
            <div class="lc-languages-list">
              ${this._renderLanguages()}
            </div>
          </div>

          <div class="lc-v-divider" aria-hidden="true"></div>

          <div>
            <div class="lc-badges-header">
              <h4 class="lc-panel-title">Achievement badges</h4>
              <span class="lc-badges-count">${d.badges.length} earned</span>
            </div>
            <div data-badges-container>
              ${this._renderBadges()}
            </div>
          </div>
        </div>

        <div class="lc-stats-grid">
          <div class="lc-stat-card">
            <span class="lc-stat-label">Contest rating</span>
            <div class="lc-stat-row">
              <strong class="lc-stat-value">${esc(contestVal)}</strong>
              ${contestMeta}
            </div>
          </div>

          <div class="lc-stat-card">
            <span class="lc-stat-label">Maximum streak</span>
            <div class="lc-stat-row">
              <strong class="lc-stat-value">${esc(streakVal)}</strong>
            </div>
          </div>

          <div class="lc-stat-card">
            <span class="lc-stat-label">Submissions</span>
            <div class="lc-stat-row">
              <strong class="lc-stat-value" data-stat-submissions>${esc(submissionsVal)}</strong>
              <span class="lc-stat-meta" data-stat-year-sub>${this._selectedYear}</span>
            </div>
          </div>

          <div class="lc-stat-card">
            <span class="lc-stat-label">Active days</span>
            <div class="lc-stat-row">
              <strong class="lc-stat-value" data-stat-active-days>${esc(activeDaysVal)}</strong>
              <span class="lc-stat-meta" data-stat-year-act>${this._selectedYear}</span>
            </div>
          </div>
        </div>
      </div>
    `;

    this._bindInteractions();
    if (this._inView) {
      this._applyAnimatedState(true);
    }
  }

  _bindInteractions() {
    const card = this.querySelector('.lc-card');
    if (!card) return;

    // Cursor-reactive glass sheen
    if (window.matchMedia('(pointer: fine)').matches) {
      card.addEventListener(
        'pointermove',
        (e) => {
          const rect = card.getBoundingClientRect();
          const x = ((e.clientX - rect.left) / rect.width) * 100;
          const y = ((e.clientY - rect.top) / rect.height) * 100;
          /** @type {HTMLElement} */ (card).style.setProperty('--mx', `${x.toFixed(1)}%`);
          /** @type {HTMLElement} */ (card).style.setProperty('--my', `${y.toFixed(1)}%`);
        },
        { passive: true }
      );
    }

    // Difficulty legend -> highlight donut arc
    card.querySelectorAll('.lc-diff-item').forEach((item) => {
      const key = item.getAttribute('data-diff');
      const activate = () => {
        card.querySelectorAll('.lc-donut-arc').forEach((arc) => {
          const match = arc.getAttribute('data-arc') === key;
          arc.classList.toggle('is-active', match);
          arc.classList.toggle('is-dimmed', !match);
        });
      };
      const reset = () => {
        card.querySelectorAll('.lc-donut-arc').forEach((arc) => {
          arc.classList.remove('is-active', 'is-dimmed');
        });
      };
      item.addEventListener('pointerenter', activate);
      item.addEventListener('focus', activate);
      item.addEventListener('pointerleave', reset);
      item.addEventListener('blur', reset);
    });

    // Year selector buttons
    const yearBtns = [...card.querySelectorAll('.lc-year-btn')];
    yearBtns.forEach((btn, idx) => {
      btn.addEventListener('click', () => {
        const yr = Number(btn.getAttribute('data-year'));
        this._selectYear(yr);
      });
      btn.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowRight') {
          e.preventDefault();
          const next = yearBtns[(idx + 1) % yearBtns.length];
          next?.focus();
          next?.click();
        } else if (e.key === 'ArrowLeft') {
          e.preventDefault();
          const prev = yearBtns[(idx - 1 + yearBtns.length) % yearBtns.length];
          prev?.focus();
          prev?.click();
        }
      });
    });

    // Badges interactive selection
    card.querySelectorAll('.lc-badge-btn').forEach((btn) => {
      const badgeId = btn.getAttribute('data-badge-id');
      const selectBadge = () => {
        if (!badgeId) return;
        this._selectedBadgeId = badgeId;
        const badge = this._data.badges.find((b) => b.id === badgeId);
        card.querySelectorAll('.lc-badge-btn').forEach((other) => {
          const active = other.getAttribute('data-badge-id') === badgeId;
          other.classList.toggle('is-selected', active);
          other.setAttribute('aria-pressed', active ? 'true' : 'false');
        });
        const cap = card.querySelector('[data-badge-caption]');
        const dt = card.querySelector('[data-badge-date]');
        if (cap && badge) cap.textContent = badge.displayName;
        if (dt && badge) dt.textContent = badge.creationDate ? `Earned ${badge.creationDate}` : '';
      };
      btn.addEventListener('click', selectBadge);
      btn.addEventListener('pointerenter', selectBadge);
    });

    this._bindHeatmapTooltips();
  }

  /**
   * @param {number} year
   */
  _selectYear(year) {
    if (!Number.isFinite(year) || this._selectedYear === year) return;
    this._selectedYear = year;

    const card = this.querySelector('.lc-card');
    if (!card) return;

    card.querySelectorAll('.lc-year-btn').forEach((btn) => {
      const active = Number(btn.getAttribute('data-year')) === year;
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });

    const container = card.querySelector('[data-heatmap-container]');
    if (container) {
      container.innerHTML = this._renderHeatmapBody(year);
      this._bindHeatmapTooltips();
    }

    const info = this._data.years?.[String(year)];
    const subEl = card.querySelector('[data-stat-submissions]');
    const actEl = card.querySelector('[data-stat-active-days]');
    const yrSubEl = card.querySelector('[data-stat-year-sub]');
    const yrActEl = card.querySelector('[data-stat-year-act]');

    if (subEl) {
      subEl.textContent =
        info?.available && typeof info.submissions === 'number'
          ? info.submissions.toLocaleString('en-US')
          : '—';
    }
    if (actEl) {
      actEl.textContent =
        info?.available && typeof info.activeDays === 'number'
          ? info.activeDays.toLocaleString('en-US')
          : '—';
    }
    if (yrSubEl) yrSubEl.textContent = String(year);
    if (yrActEl) yrActEl.textContent = String(year);
  }

  _bindHeatmapTooltips() {
    const heatmapSection = this.querySelector('.lc-heatmap-section');
    const tooltip = this.querySelector('[data-lc-tooltip]');
    if (!heatmapSection || !tooltip) return;

    const showTooltip = (cell) => {
      const date = cell.getAttribute('data-date');
      const count = Number(cell.getAttribute('data-count')) || 0;
      if (!date) return;

      tooltip.textContent = `${date} · ${count} submission${count === 1 ? '' : 's'}`;
      const secRect = heatmapSection.getBoundingClientRect();
      const cellRect = cell.getBoundingClientRect();
      const rawLeft = cellRect.left - secRect.left + cellRect.width / 2;
      const clampedLeft = Math.max(76, Math.min(secRect.width - 76, rawLeft));
      const top = cellRect.top - secRect.top;

      /** @type {HTMLElement} */ (tooltip).style.left = `${clampedLeft.toFixed(1)}px`;
      /** @type {HTMLElement} */ (tooltip).style.top = `${top.toFixed(1)}px`;
      tooltip.classList.add('is-visible');
    };

    const hideTooltip = () => {
      tooltip.classList.remove('is-visible');
    };

    heatmapSection.querySelectorAll('.lc-heat-cell').forEach((cell) => {
      cell.addEventListener('pointerenter', () => showTooltip(cell));
      cell.addEventListener('focus', () => showTooltip(cell));
      cell.addEventListener('pointerleave', hideTooltip);
      cell.addEventListener('blur', hideTooltip);
    });
  }
}

if (!customElements.get('leetcode-dashboard')) {
  customElements.define('leetcode-dashboard', LeetCodeDashboard);
}
