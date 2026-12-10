import { api } from './api.js';
import { state } from './state.js';
import { mountDatasetPanel } from './ui/datasetPanel.js';
import { toast } from './ui/toast.js';
import { mountClassificationView } from './views/classificationView.js';
import { mountClusteringView } from './views/clusteringView.js';
import { $ } from './utils/dom.js';

function setupDrawer() {
  const toggle = $('#drawer-toggle');
  if (!toggle) return;
  const label = toggle.querySelector('.drawer-toggle-label');
  const isCollapsed = () => document.body.classList.contains('drawer-collapsed');
  let resizeTimer;

  function setCollapsed(collapsed, persist = true) {
    document.body.classList.toggle('drawer-collapsed', collapsed);
    toggle.setAttribute('aria-expanded', String(!collapsed));
    toggle.title = collapsed ? 'Show panel' : 'Hide panel';
    if (label) label.textContent = collapsed ? 'Show panel' : 'Hide panel';
    if (persist) {
      try { localStorage.setItem('drawer-collapsed', collapsed ? '1' : '0'); } catch { /* storage unavailable */ }
    }
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => window.dispatchEvent(new Event('resize')), 350);
  }

  let saved = null;
  try { saved = localStorage.getItem('drawer-collapsed'); } catch { /* storage unavailable */ }
  setCollapsed(saved === '1', false);

  toggle.addEventListener('click', () => setCollapsed(!isCollapsed()));
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && isCollapsed() === false && window.matchMedia('(max-width: 1100px)').matches) setCollapsed(true);
  });
}

async function boot() {
  setupDrawer();
  try {
    state.config = await api.config();
    state.preprocessing.max_rows = state.config.defaults.max_rows;
  } catch (err) {
    document.body.insertAdjacentHTML('beforeend', `<p style="padding:2rem">${err.message}</p>`);
    return;
  }
  const dataset = mountDatasetPanel($('#sidebar'));
  const clustering = mountClusteringView($('#view-clustering'));
  mountClassificationView($('#view-classification'));
  await dataset.init();

  const tabs = { clustering: $('#tab-clustering'), classification: $('#tab-classification') };
  const views = { clustering: $('#view-clustering'), classification: $('#view-classification') };
  for (const [key, tab] of Object.entries(tabs)) {
    tab.addEventListener('click', () => {
      for (const k of Object.keys(tabs)) {
        tabs[k].setAttribute('aria-selected', String(k === key));
        views[k].hidden = k !== key;
      }
      if (key === 'clustering') clustering.redraw();   // Plotly needs a visible container to size itself
    });
  }
}

boot().catch((err) => toast(err.message, 'error'));
