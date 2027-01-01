// @ts-check

import { THEMES, applyTheme, getActiveTheme, getStoredTheme } from '../lib/theme-manager.js';

/**
 * Accessible navbar theme switcher with miniature previews, keyboard navigation, and persistence.
 */
export class ThemeSwitcher extends HTMLElement {
  constructor() {
    super();
    this._isOpen = false;
    this._onDocClick = this._handleDocumentClick.bind(this);
    this._onDocKeydown = this._handleDocumentKeydown.bind(this);
    this._onThemeEvent = this._handleThemeChange.bind(this);
    this._onStorage = this._handleStorage.bind(this);
  }

  connectedCallback() {
    // Sync DOM attribute with stored preference if needed without animating initial mount
    const current = getActiveTheme();
    const stored = getStoredTheme();
    if (current !== stored) {
      applyTheme(stored, { animate: false });
    }

    this._render();
    document.addEventListener('click', this._onDocClick);
    document.addEventListener('keydown', this._onDocKeydown);
    window.addEventListener('portfolio-theme-change', this._onThemeEvent);
    window.addEventListener('storage', this._onStorage);
  }

  disconnectedCallback() {
    document.removeEventListener('click', this._onDocClick);
    document.removeEventListener('keydown', this._onDocKeydown);
    window.removeEventListener('portfolio-theme-change', this._onThemeEvent);
    window.removeEventListener('storage', this._onStorage);
  }

  _render() {
    const activeTheme = getActiveTheme();

    const optionsMarkup = THEMES.map((theme) => {
      const checked = theme.id === activeTheme;
      const previewClass =
        theme.id === 'shyra-phoenix' ? 'theme-preview--phoenix' : 'theme-preview--aurora';
      return `
        <button
          type="button"
          class="theme-option"
          role="menuitemradio"
          data-theme-option="${theme.id}"
          aria-checked="${checked ? 'true' : 'false'}"
        >
          <span class="theme-preview ${previewClass}" aria-hidden="true"></span>
          <span class="theme-option-copy">
            <span class="theme-option-title">${theme.name}</span>
            <span class="theme-option-desc">${theme.description}</span>
          </span>
          <span class="theme-option-check" aria-hidden="true">
            <svg viewBox="0 0 18 18" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
              <path d="M3.5 9.5L7.2 13.2L14.5 5.5"/>
            </svg>
          </span>
        </button>
      `;
    }).join('');

    this.innerHTML = `
      <div class="theme-switcher">
        <button
          type="button"
          class="theme-switcher-btn glass-surface"
          data-glass-reactive
          aria-label="Switch theme"
          aria-haspopup="menu"
          aria-expanded="false"
          aria-controls="theme-switcher-menu"
          title="Switch theme"
        >
          <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M12 3a9 9 0 0 0 0 18c1.45 0 2.35-.86 2.35-2.02 0-.6-.25-1.1-.62-1.5-.38-.42-.6-.88-.6-1.48 0-1.12.92-2 2.15-2H17a4 4 0 0 0 4-4c0-3.9-4.03-7-9-7Z"/>
            <circle cx="7.5" cy="10.5" r="1" fill="currentColor" stroke="none"/>
            <circle cx="10.5" cy="7.5" r="1" fill="currentColor" stroke="none"/>
            <circle cx="14.5" cy="7.8" r="1" fill="currentColor" stroke="none"/>
            <circle cx="16.8" cy="10.8" r="1" fill="currentColor" stroke="none"/>
          </svg>
        </button>
        <div
          id="theme-switcher-menu"
          class="theme-dropdown glass-surface"
          data-glass-reactive
          role="menu"
          aria-label="Portfolio themes"
          hidden
        >
          <div class="theme-dropdown-label">Theme</div>
          ${optionsMarkup}
        </div>
      </div>
    `;

    this._bindEvents();
  }

  _bindEvents() {
    const trigger = this.querySelector('.theme-switcher-btn');
    const menu = this.querySelector('.theme-dropdown');
    const options = [...this.querySelectorAll('.theme-option')];

    if (!trigger || !menu) return;

    trigger.addEventListener('click', (e) => {
      e.stopPropagation();
      if (this._isOpen) {
        this._closeMenu();
      } else {
        this._openMenu({ focusSelected: false });
      }
    });

    trigger.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        if (!this._isOpen) {
          this._openMenu({ focusSelected: true });
        } else {
          const target =
            e.key === 'ArrowUp'
              ? options[options.length - 1]
              : menu.querySelector('.theme-option[aria-checked="true"]') || options[0];
          /** @type {HTMLElement | null} */ (target)?.focus({ preventScroll: true });
        }
      } else if ((e.key === 'Enter' || e.key === ' ') && !this._isOpen) {
        e.preventDefault();
        this._openMenu({ focusSelected: true });
      }
    });

    options.forEach((opt, idx) => {
      opt.addEventListener('click', () => {
        const themeId = opt.getAttribute('data-theme-option');
        if (themeId) {
          applyTheme(themeId, { animate: true });
          this._syncSelection(themeId);
        }
        this._closeMenu({ restoreFocus: true });
      });

      opt.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          /** @type {HTMLElement} */ (options[(idx + 1) % options.length])?.focus({ preventScroll: true });
        } else if (e.key === 'ArrowUp') {
          e.preventDefault();
          /** @type {HTMLElement} */ (options[(idx - 1 + options.length) % options.length])?.focus({ preventScroll: true });
        } else if (e.key === 'Home') {
          e.preventDefault();
          /** @type {HTMLElement} */ (options[0])?.focus({ preventScroll: true });
        } else if (e.key === 'End') {
          e.preventDefault();
          /** @type {HTMLElement} */ (options[options.length - 1])?.focus({ preventScroll: true });
        } else if (e.key === 'Tab') {
          this._closeMenu();
        }
      });
    });
  }

  /**
   * @param {{ focusSelected?: boolean }} [opts]
   */
  _openMenu(opts = {}) {
    const trigger = this.querySelector('.theme-switcher-btn');
    const menu = this.querySelector('.theme-dropdown');
    if (!trigger || !menu) return;

    this._isOpen = true;
    trigger.setAttribute('aria-expanded', 'true');
    menu.removeAttribute('hidden');

    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!prefersReduced) {
      menu.classList.add('is-entering');
      requestAnimationFrame(() => {
        menu.classList.remove('is-entering');
      });
    }

    if (opts.focusSelected) {
      const active =
        menu.querySelector('.theme-option[aria-checked="true"]') ||
        menu.querySelector('.theme-option');
      /** @type {HTMLElement | null} */ (active)?.focus({ preventScroll: true });
    }
  }

  /**
   * @param {{ restoreFocus?: boolean }} [opts]
   */
  _closeMenu(opts = {}) {
    if (!this._isOpen) return;
    const trigger = this.querySelector('.theme-switcher-btn');
    const menu = this.querySelector('.theme-dropdown');
    if (!trigger || !menu) return;

    this._isOpen = false;
    trigger.setAttribute('aria-expanded', 'false');
    menu.setAttribute('hidden', '');
    menu.classList.remove('is-entering');

    if (opts.restoreFocus) {
      /** @type {HTMLElement} */ (trigger).focus({ preventScroll: true });
    }
  }

  /**
   * @param {string} themeId
   */
  _syncSelection(themeId) {
    this.querySelectorAll('.theme-option').forEach((opt) => {
      const match = opt.getAttribute('data-theme-option') === themeId;
      opt.setAttribute('aria-checked', match ? 'true' : 'false');
    });
  }

  /**
   * @param {MouseEvent} e
   */
  _handleDocumentClick(e) {
    if (!this._isOpen) return;
    if (!this.contains(/** @type {Node} */ (e.target))) {
      this._closeMenu();
    }
  }

  /**
   * @param {KeyboardEvent} e
   */
  _handleDocumentKeydown(e) {
    if (e.key === 'Escape' && this._isOpen) {
      e.preventDefault();
      this._closeMenu({ restoreFocus: true });
    }
  }

  /**
   * @param {Event} e
   */
  _handleThemeChange(e) {
    const theme = /** @type {CustomEvent<{ theme: string }>} */ (e).detail?.theme;
    if (theme) this._syncSelection(theme);
  }

  /**
   * @param {StorageEvent} e
   */
  _handleStorage(e) {
    if (e.key === 'portfolio-theme') {
      const next = getStoredTheme();
      applyTheme(next, { animate: false });
      this._syncSelection(next);
    }
  }
}

if (!customElements.get('theme-switcher')) {
  customElements.define('theme-switcher', ThemeSwitcher);
}
