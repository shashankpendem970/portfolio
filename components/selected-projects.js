// @ts-check

import {
  SELECTED_PROJECTS,
  getProjectStatusMeta,
  isProjectInteractive,
  renderStatusIconSvg
} from '../lib/projects-data.js';

/**
 * Escape HTML special characters for safe template rendering.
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
 * Populate and open the shared #project-modal for a completed project.
 * @param {import('../lib/projects-data.js').ProjectItem} data
 */
function openProjectModal(data) {
  const projectModal = /** @type {HTMLDialogElement | null} */ (document.getElementById('project-modal'));
  const modalIcon = /** @type {HTMLImageElement | null} */ (document.getElementById('modal-icon'));
  const modalTitle = document.getElementById('modal-title');
  const modalSummary = document.getElementById('modal-summary');
  const modalTags = document.getElementById('modal-tags');
  const modalBody = document.getElementById('modal-body');
  const modalLive = /** @type {HTMLAnchorElement | null} */ (document.getElementById('modal-live'));

  if (!projectModal || !modalIcon || !modalTitle || !modalSummary || !modalTags || !modalBody || !modalLive) {
    return;
  }

  modalIcon.src = data.icon;
  modalTitle.textContent = data.title;
  modalSummary.textContent = data.summary || '';
  modalBody.textContent = data.body || '';
  modalTags.innerHTML = data.tags.map((t) => `<span class="modal-tag">${esc(t)}</span>`).join('');

  if (data.liveUrl) {
    modalLive.href = data.liveUrl;
    const labelSpan = modalLive.querySelector('span');
    if (labelSpan) labelSpan.textContent = data.liveLabel || 'Visit live';
    modalLive.style.display = 'inline-flex';
  } else {
    modalLive.style.display = 'none';
  }

  projectModal.showModal();
}

/**
 * Render the Selected Projects grid from SELECTED_PROJECTS and bind interactive modal triggers.
 * @param {HTMLElement | null} container
 */
export function renderSelectedProjects(container = document.getElementById('projects-grid')) {
  if (!container) return;

  container.innerHTML = SELECTED_PROJECTS.map((project) => {
    const meta = getProjectStatusMeta(project.status);
    const interactive = isProjectInteractive(project);
    const iconSvg = renderStatusIconSvg(meta.icon);
    const statusBadge = `
      <span class="project-status ${meta.className}" style="--status-color: ${meta.color};">
        ${iconSvg}
        <span class="status-badge-text">${esc(meta.label)}</span>
      </span>
    `;

    if (interactive) {
      return `
        <button
          class="project-card glass-surface"
          type="button"
          data-project-id="${esc(project.id)}"
          data-glass-reactive
          data-tilt
          aria-label="View details for ${esc(project.title)}"
        >
          <img class="project-icon" src="${esc(project.icon)}" alt="" width="96" height="96" decoding="async">
          <div class="project-meta">
            <h3>${esc(project.title)}</h3>
            ${statusBadge}
            ${project.summary ? `<span class="sr-only">${esc(project.summary)}</span>` : ''}
          </div>
          <span class="card-arrow" aria-hidden="true">
            <svg viewBox="0 0 18 18" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M4.5 13.5L13.5 4.5M6.5 4.5H13.5V11.5"/>
            </svg>
          </span>
        </button>
      `;
    }

    return `
      <article
        class="project-card project-card--static glass-surface"
        data-project-id="${esc(project.id)}"
        data-glass-reactive
        data-tilt
        aria-label="${esc(project.title)} — ${esc(meta.label)}"
      >
        <img class="project-icon" src="${esc(project.icon)}" alt="" width="96" height="96" decoding="async">
        <div class="project-meta">
          <h3>${esc(project.title)}</h3>
          ${statusBadge}
        </div>
      </article>
    `;
  }).join('');

  container.querySelectorAll('button[data-project-id]').forEach((card) => {
    card.addEventListener('click', () => {
      const id = card.getAttribute('data-project-id');
      const data = SELECTED_PROJECTS.find((p) => p.id === id);
      if (data && isProjectInteractive(data)) {
        openProjectModal(data);
      }
    });
  });
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => renderSelectedProjects());
  } else {
    renderSelectedProjects();
  }
}
