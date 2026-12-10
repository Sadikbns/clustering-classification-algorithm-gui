import { api } from '../api.js';
import { renderDendrogram } from '../charts/dendrogram.js';
import { renderElbow, renderKDistance } from '../charts/elbow.js';
import { renderSizes } from '../charts/histogram.js';
import { renderScatter } from '../charts/scatter.js';
import { purge } from '../charts/theme.js';
import { on, state } from '../state.js';
import { buildParamForm } from '../ui/paramForm.js';
import { toast } from '../ui/toast.js';
import { clear, h, setBusy } from '../utils/dom.js';
import { fixed, ms, num, plural } from '../utils/format.js';

// metric columns: key, header, direction (+1 higher is better, -1 lower is better)
const COLUMNS = [
  ['silhouette', 'Silhouette', +1, 3], ['davies_bouldin', 'Davies-Bouldin', -1, 3], ['calinski_harabasz', 'Calinski-Harabasz', +1, 1],
  ['inertia', 'Inertia', 0, 1], ['ari', 'ARI', +1, 3], ['nmi', 'NMI', +1, 3], ['purity', 'Purity', +1, 3],
];

export function mountClusteringView(root) {
  const algos = state.config.clustering;
  const forms = {};
  let current = algos[0].key;
  let runs = [], active = null, counter = 0, view = '2d';
  let colorBy = 'clusters', showCenters = true, pointSize = 6, sideBySide = false, kMax = 10;
  const elbowCache = new Map();

  // ---------- algorithm panel
  const picker = h('div', { class: 'segmented', role: 'group', 'aria-label': 'Algorithm' },
    algos.map((a) => h('button', { type: 'button', dataset: { key: a.key }, onclick: () => select(a.key) }, a.label)));
  const description = h('p', { class: 'muted' });
  const formHost = h('div');
  const runBtn = h('button', { class: 'btn btn-primary', onclick: () => runOne(current, runBtn) }, 'Run algorithm');
  const epsBtn = h('button', { class: 'btn', hidden: true, onclick: () => suggestEps(true),
    title: 'Pick eps at the knee of the k-distance curve for the current min_samples, distance and preprocessing' }, 'Suggest eps');
  const runAllBtn = h('button', { class: 'btn', title: 'Run all five algorithms with the parameters currently set in each form', onclick: runAll }, 'Run all five');
  const notices = h('div', { class: 'notices' });

  for (const a of algos) {
    forms[a.key] = buildParamForm(a.params, { onChange: () => constrain(a.key) });
    forms[a.key].element.hidden = true;
    formHost.append(forms[a.key].element);
  }

  function constrain(key) {
    if (key !== 'agnes') return;
    const f = forms.agnes, ward = f.values().linkage === 'ward';
    if (ward) f.set('metric', 'euclidean');
    for (const m of ['manhattan', 'cosine']) f.disableOption('metric', m, ward);
  }
  constrain('agnes');
  let epsEdited = false;
  forms.dbscan.element.querySelector('input[type=number]').addEventListener('input', () => { epsEdited = true; });

  function select(key) {
    current = key;
    picker.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.key === key)));
    for (const a of algos) forms[a.key].element.hidden = a.key !== key;
    description.textContent = algos.find((a) => a.key === key).description;
    epsBtn.hidden = key !== 'dbscan';
    if (view === 'elbow') drawStage();
    updateViewTabs();
  }

  async function suggestEps(announce) {
    try {
      const data = await api.elbow({ dataset: state.datasetId, algorithm: 'dbscan', params: forms.dbscan.values(), preprocessing: state.preprocessing });
      forms.dbscan.set('eps', data.suggested_eps);
      epsEdited = false;
      if (announce) toast(`eps set to ${data.suggested_eps} (knee of the k-distance curve).`);
    } catch (err) { if (announce) toast(err.message, 'error'); }
  }

  // ---------- stage
  const plot = h('div', { class: 'plot' });
  const busy = h('div', { class: 'busy-overlay', hidden: true }, h('span', { class: 'spinner' }));
  const body = h('div', { class: 'stage-body' }, plot, busy);
  const tabsDefs = [['2d', 'Scatter 2D'], ['3d', 'Scatter 3D'], ['dendro', 'Dendrogram'], ['sizes', 'Cluster sizes'], ['elbow', 'Elbow']];
  const viewTabs = h('div', { class: 'view-tabs', role: 'tablist', 'aria-label': 'Visualisation' },
    tabsDefs.map(([k, l]) => h('button', { role: 'tab', dataset: { view: k }, onclick: () => { view = k; updateViewTabs(); drawStage(); } }, l)));

  const colorSel = h('select', { class: 'control', 'aria-label': 'Colour points by', onchange: () => { colorBy = colorSel.value; drawStage(); } },
    h('option', { value: 'clusters' }, 'Colour: found clusters'), h('option', { value: 'classes' }, 'Colour: true classes'));
  const centersChk = h('input', { type: 'checkbox', checked: true, onchange: () => { showCenters = centersChk.checked; drawStage(); } });
  const sizeRange = h('input', { type: 'range', min: 3, max: 14, value: 6, 'aria-label': 'Point size', oninput: () => { pointSize = Number(sizeRange.value); drawStage(); } });
  const kMaxInput = h('input', { class: 'control', type: 'number', min: 3, max: 20, value: 10, style: 'width:4.5rem', 'aria-label': 'Maximum k', onchange: () => { kMax = Number(kMaxInput.value) || 10; } });
  const scatterControls = h('div', { class: 'stage-controls' }, colorSel,
    h('label', { class: 'check' }, centersChk, 'Centres'), h('label', { class: 'check' }, 'Size', sizeRange));
  const elbowControls = h('div', { class: 'stage-controls', hidden: true },
    h('label', { class: 'check' }, 'Max k', kMaxInput),
    h('button', { class: 'btn btn-small', onclick: () => computeElbow(true) }, 'Compute / refresh'));
  const stage = h('div', { class: 'stage' }, h('div', { class: 'stage-bar' }, viewTabs, scatterControls, elbowControls), body);

  function updateViewTabs() {
    const run = activeRun();
    const isDb = current === 'dbscan';
    viewTabs.querySelectorAll('button').forEach((b) => {
      const k = b.dataset.view;
      b.setAttribute('aria-selected', String(k === view));
      if (k === 'dendro') b.disabled = !run?.dendrogram;
      if (k === 'elbow') b.textContent = isDb ? 'k-distance' : 'Elbow';
      if (['2d', '3d', 'sizes'].includes(k)) b.disabled = !run;
    });
    scatterControls.hidden = !['2d', '3d'].includes(view);
    elbowControls.hidden = view !== 'elbow' || isDb;
  }

  const activeRun = () => runs.find((r) => r.id === active)?.data || null;

  function showEmpty(text) {
    purge(plot);
    clear(plot, h('div', { class: 'empty' }, h('div', {}, h('h3', {}, text.title), h('p', {}, text.body))));
  }

  function drawStage() {
    updateViewTabs();
    const run = activeRun();
    purge(plot);
    clear(plot);
    if (view === 'elbow') return drawElbow();
    if (!run) return showEmpty({ title: 'No clustering yet', body: 'Choose an algorithm, set its parameters and press “Run algorithm”.' });
    if (view === 'dendro' && !run.dendrogram) { view = '2d'; updateViewTabs(); }
    if (view === '2d' || view === '3d') renderScatter(plot, run, { dims: view === '3d' ? 3 : 2, colorBy, showCenters, size: pointSize });
    else if (view === 'dendro') renderDendrogram(plot, run.dendrogram, { k: run.params.k });
    else if (view === 'sizes') renderSizes(plot, run);
  }

  const elbowKey = () => JSON.stringify([state.datasetId, current, { ...forms[current].values(), k: null },
    state.preprocessing, current === 'dbscan' ? 0 : kMax]);

  function drawElbow() {
    const cached = elbowCache.get(elbowKey());
    if (!cached) {
      return clear(plot, h('div', { class: 'empty' }, h('div', { class: 'stack' },
        h('h3', {}, current === 'dbscan' ? 'k-distance curve' : 'Elbow curve'),
        h('p', {}, current === 'dbscan'
          ? 'Shows the distance to each point’s min_samples-th neighbour. A sharp bend suggests a good eps.'
          : 'Runs the algorithm for k = 2…max k and plots the objective and silhouette to help pick k.'),
        h('button', { class: 'btn btn-primary', onclick: () => computeElbow(false) }, 'Compute'))));
    }
    const params = forms[current].values();
    if (cached.kind === 'kdistance') renderKDistance(plot, cached, { eps: params.eps });
    else renderElbow(plot, cached, { currentK: params.k });
  }

  async function computeElbow(force) {
    const key = elbowKey();
    if (!force && elbowCache.has(key)) return drawElbow();
    busy.hidden = false;
    try {
      const data = await api.elbow({ dataset: state.datasetId, algorithm: current, params: forms[current].values(),
        preprocessing: state.preprocessing, k_max: kMax });
      elbowCache.set(key, data);
      drawElbow();
    } catch (err) { toast(err.message, 'error'); } finally { busy.hidden = true; }
  }

  // ---------- results panel + table
  const metricsPanel = h('section', { class: 'panel' });
  const tablePanel = h('section', { class: 'panel' });
  const compareGrid = h('div', { class: 'grid-compare' });

  function renderMetrics() {
    const r = activeRun();
    if (!r) return clear(metricsPanel, h('header', {}, h('h2', {}, 'Metrics')), h('p', { class: 'muted' }, 'Run an algorithm to see its evaluation here.'));
    const m = r.metrics;
    const row = (label, value, hint) => h('div', { title: hint }, h('dt', {}, label), h('dd', {}, value));
    clear(metricsPanel,
      h('header', {}, h('h2', {}, r.algorithm_label), h('span', { class: 'muted' }, ms(r.elapsed_ms))),
      h('div', { class: 'chips', style: 'margin-bottom:.4rem' },
        h('span', { class: 'chip' }, h('b', {}, m.n_clusters), ` ${m.n_clusters === 1 ? 'cluster' : 'clusters'}`),
        m.n_noise > 0 && h('span', { class: 'chip' }, h('b', {}, m.n_noise), ' noise'),
        h('span', { class: 'chip' }, h('b', {}, r.dataset.rows_used), ' rows')),
      h('h3', { class: 'metric-group' }, 'Internal (no labels)'),
      h('dl', { class: 'metric-list' },
        row('Silhouette ↑', fixed(m.silhouette), 'Between −1 and 1. Higher means better separated, more cohesive clusters.'),
        row('Davies-Bouldin ↓', fixed(m.davies_bouldin), 'Lower is better.'),
        row('Calinski-Harabasz ↑', num(m.calinski_harabasz, 1), 'Higher is better.'),
        row('Inertia (WCSS)', num(m.inertia, 1), 'Within-cluster sum of squares, noise excluded.'),
        m.cost != null && row('Medoid cost', num(m.cost, 1), 'Sum of distances to the medoids.')),
      h('h3', { class: 'metric-group' }, 'External (vs. class column)'),
      h('dl', { class: 'metric-list' },
        row('Adjusted Rand ↑', fixed(m.ari), '1 = identical partitions, 0 = random.'),
        row('Normalized MI ↑', fixed(m.nmi), '0 to 1.'),
        row('Purity ↑', fixed(m.purity), 'Share of points in the majority class of their cluster.')),
      h('p', { class: 'muted', style: 'margin-top:.6rem' },
        `PCA keeps ${(r.explained_variance.reduce((a, b) => a + b, 0) * 100).toFixed(0)}% of the variance in 3 components.`));
  }

  function bestIndexes() {
    const best = {};
    for (const [key, , dir] of COLUMNS) {
      if (!dir) continue;
      const vals = runs.map((r) => r.data.metrics[key]);
      const valid = vals.filter((v) => v != null);
      if (valid.length < 2) continue;
      best[key] = dir > 0 ? Math.max(...valid) : Math.min(...valid);
    }
    return best;
  }

  function paramText(r) {
    return Object.entries(r.params).map(([k, v]) => `${k}=${v}`).join(', ');
  }

  function renderTable() {
    if (!runs.length) {
      clear(tablePanel, h('header', {}, h('h2', {}, 'Comparison')),
        h('p', { class: 'muted' }, 'Every run is added here so you can compare algorithms and parameters. The best value in each column is highlighted.'));
      return clear(compareGrid);
    }
    const best = bestIndexes();
    const head = h('tr', {}, h('th', {}, 'Run'), h('th', { style: 'text-align:left' }, 'Parameters'), h('th', {}, 'Clusters'), h('th', {}, 'Noise'),
      COLUMNS.map(([, label, dir]) => h('th', { title: dir > 0 ? 'higher is better' : dir < 0 ? 'lower is better' : '' }, label + (dir > 0 ? ' ↑' : dir < 0 ? ' ↓' : ''))),
      h('th', {}, 'Time'), h('th', {}));
    const rows = runs.map((r) => {
      const m = r.data.metrics;
      return h('tr', { class: r.id === active ? 'active' : '', dataset: { id: r.id }, onclick: () => { active = r.id; refresh(); } },
        h('td', {}, `#${r.n} ${r.data.algorithm_label}`), h('td', { class: 'params' }, paramText(r.data)),
        h('td', {}, m.n_clusters), h('td', {}, m.n_noise),
        COLUMNS.map(([key, , dir, digits]) => h('td', { class: dir && best[key] === m[key] && m[key] != null ? 'best' : '' },
          digits === 1 ? num(m[key], 1) : fixed(m[key], digits))),
        h('td', {}, ms(r.data.elapsed_ms)),
        h('td', {}, h('button', { class: 'btn-link', title: 'Remove this run', 'aria-label': `Remove run ${r.n}`,
          onclick: (e) => { e.stopPropagation(); removeRun(r.id); } }, '✕')));
    });
    clear(tablePanel,
      h('header', {}, h('h2', {}, 'Comparison'),
        h('div', { class: 'row' },
          h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: sideBySide, onchange: (e) => { sideBySide = e.target.checked; renderGrid(); } }), 'Side-by-side scatter plots'),
          h('button', { class: 'btn btn-small', onclick: () => { runs = []; active = null; refresh(); } }, 'Clear runs'))),
      h('div', { class: 'table-wrap' }, h('table', { class: 'data-table' }, h('thead', {}, head), h('tbody', {}, rows))),
      h('p', { class: 'muted', style: 'margin-top:.5rem' }, 'Click a row to inspect that run. Inertia is not comparable across different feature spaces; internal metrics use the distance chosen for each run.'));
    renderGrid();
  }

  function renderGrid() {
    clear(compareGrid);
    compareGrid.hidden = !sideBySide;
    if (!sideBySide) return;
    runs.slice(-6).forEach((r) => {
      const el = h('div', { class: 'stage' }, h('div', { class: 'plot plot-small' }));
      compareGrid.append(el);
      renderScatter(el.firstChild, r.data, { dims: 2, colorBy, showCenters, size: 5, compact: true,
        title: `#${r.n} ${r.data.algorithm_label} — silhouette ${fixed(r.data.metrics.silhouette, 2)}` });
    });
  }

  function refresh() {
    renderMetrics(); renderTable(); drawStage();
    const r = activeRun();
    clear(notices, (r?.warnings || []).map((w) => h('div', { class: 'notice notice-warn' }, w)));
  }

  function removeRun(id) {
    runs = runs.filter((r) => r.id !== id);
    if (active === id) active = runs.length ? runs[runs.length - 1].id : null;
    refresh();
  }

  // ---------- running
  async function runOne(key, button) {
    setBusy(button, true, 'Running…');
    busy.hidden = false;
    try {
      const data = await api.runClustering({ dataset: state.datasetId, algorithm: key,
        params: forms[key].values(), preprocessing: state.preprocessing });
      const id = ++counter;
      runs.push({ id, n: id, data });
      if (runs.length > 12) runs.shift();
      active = id;
      if (view === 'dendro' && !data.dendrogram) view = '2d';
      if (view === 'elbow') view = '2d';
      refresh();
    } catch (err) {
      clear(notices, h('div', { class: 'notice notice-error', role: 'alert' }, err.message));
      toast(err.message, 'error');
    } finally { setBusy(button, false); busy.hidden = true; }
  }

  async function runAll() {
    setBusy(runAllBtn, true, 'Running all…');
    let failed = 0, first = null;
    if (!epsEdited) await suggestEps(false);
    for (const a of algos) {
      try {
        const data = await api.runClustering({ dataset: state.datasetId, algorithm: a.key,
          params: forms[a.key].values(), preprocessing: state.preprocessing });
        const id = ++counter;
        runs.push({ id, n: id, data });
        first = first ?? id;
      } catch (err) { failed++; toast(`${a.label}: ${err.message}`, 'error'); }
    }
    if (runs.length > 12) runs = runs.slice(-12);
    if (first) active = first;
    if (view === 'elbow') view = '2d';
    sideBySide = true;
    refresh();
    setBusy(runAllBtn, false);
    if (!failed) toast('All five algorithms finished.');
  }

  // ---------- assemble
  clear(root, h('div', { class: 'stack' },
    h('section', { class: 'panel' },
      h('header', {}, h('h2', {}, 'Algorithm'), h('span', { class: 'muted' }, 'Unsupervised — the class column is only used for external metrics')),
      h('div', { class: 'stack' }, picker, description, formHost, h('div', { class: 'row' }, runBtn, runAllBtn, epsBtn))),
    notices,
    h('div', { class: 'split' }, stage, metricsPanel),
    tablePanel, compareGrid));

  select(algos[0].key);
  refresh();

  on('dataset:changed', () => {
    runs = []; active = null; elbowCache.clear(); clear(notices); refresh();
    epsEdited = false;
    suggestEps(false);
  });
  return { redraw: () => { drawStage(); renderGrid(); } };
}
