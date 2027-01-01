// @ts-check

/**
 * @typedef {'completed' | 'in-progress'} ProjectStatus
 *
 * @typedef {{
 *   status: ProjectStatus,
 *   label: string,
 *   color: string,
 *   icon: 'circle-check' | 'loader-circle',
 *   animated: boolean,
 *   className: string
 * }} ProjectStatusMeta
 *
 * @typedef {{
 *   id: string,
 *   title: string,
 *   icon: string,
 *   status: ProjectStatus,
 *   clickable: boolean,
 *   summary: string | null,
 *   tags: string[],
 *   body: string | null,
 *   liveUrl: string | null,
 *   liveLabel: string | null
 * }} ProjectItem
 */

/** @type {Record<ProjectStatus, ProjectStatusMeta>} */
export const PROJECT_STATUS_META = Object.freeze({
  completed: Object.freeze({
    status: 'completed',
    label: 'Completed',
    color: '#15803D',
    icon: 'circle-check',
    animated: false,
    className: 'status-badge--completed'
  }),
  'in-progress': Object.freeze({
    status: 'in-progress',
    label: 'In Progress',
    color: '#B45309',
    icon: 'loader-circle',
    animated: true,
    className: 'status-badge--in-progress'
  })
});

/** @type {readonly ProjectItem[]} */
export const SELECTED_PROJECTS = Object.freeze([
  Object.freeze({
    id: 'maa-tarini',
    title: 'Maa Tarini',
    icon: 'assets/icon-books.webp',
    status: 'completed',
    clickable: true,
    summary: 'A stationery storefront with print ordering and inventory management.',
    tags: ['React', 'TypeScript', 'PostgreSQL'],
    body: 'I built a storefront where customers can browse stationery and request printing and binding. The shop has separate tools for managing products and stock. A Node.js and Express API handles the data through Prisma, with PostgreSQL for storage.',
    liveUrl: 'https://maa-tarini-stationery.pages.dev/',
    liveLabel: 'Visit storefront'
  }),
  Object.freeze({
    id: 'janasankalp',
    title: 'JanaSankalp',
    icon: 'assets/icon-buildings.webp',
    status: 'completed',
    clickable: true,
    summary: 'A civic reporting project that connects residents and NGOs through local issue reports.',
    tags: ['React', 'Express', 'Cloudinary'],
    body: 'A resident can describe a problem more clearly with a photograph and a location. I designed a reporting flow around those two inputs, with a unique ID to follow each issue and a path for NGOs to escalate unresolved reports to local authorities.',
    liveUrl: null,
    liveLabel: null
  }),
  Object.freeze({
    id: 'untitled',
    title: 'Untitled',
    icon: 'assets/icon-rocket.webp',
    status: 'in-progress',
    clickable: false,
    summary: null,
    tags: [],
    body: null,
    liveUrl: null,
    liveLabel: null
  })
]);

/**
 * Look up display metadata (label, color, icon, animation) for a project status.
 * @param {ProjectStatus} status
 * @returns {ProjectStatusMeta}
 */
export function getProjectStatusMeta(status) {
  return PROJECT_STATUS_META[status] || PROJECT_STATUS_META['in-progress'];
}

/**
 * Whether a project card should open a details modal on interaction.
 * @param {ProjectItem | null | undefined} project
 * @returns {boolean}
 */
export function isProjectInteractive(project) {
  return Boolean(project && project.clickable && project.status === 'completed');
}

/**
 * Return Lucide-equivalent SVG markup for a project status icon.
 * @param {'circle-check' | 'loader-circle'} iconName
 * @returns {string}
 */
export function renderStatusIconSvg(iconName) {
  if (iconName === 'circle-check') {
    return `<svg class="status-badge-icon" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/></svg>`;
  }
  return `<svg class="status-badge-icon status-badge-icon--spin" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a9 9 0 1 1-6.219-8.56"/></svg>`;
}
