import { api } from '../api.js';
import { emit, state } from '../state.js';
import { clear, h } from '../utils/dom.js';
import { plural } from '../utils/format.js';
import { toast } from './toast.js';

export function mountDatasetPanel(root) {
  const select = h('select', { class: 'control', id: 'dataset-select', 'aria-label': 'Dataset' });
  const info = h('div', { class: 'stack' });
  const fileInput = h('input', { type: 'file', accept: '.csv,.arff,.txt,.data', hidden: true });
  const targetInput = h('input', { class: 'control', id: 'upload-target', placeholder: 'Last column' });
  const uploadBox = h('details', {},
    h('summary', {}, 'Upload your own file'),
    h('div', { class: 'stack', style: 'margin-top:.6rem' },
      h('div', { class: 'field' }, h('label', { for: 'upload-target' }, 'Class column name (optional)'), targetInput,
        h('span', { class: 'hint' }, 'CSV or ARFF with a header. Defaults to the last column.')),
      h('button', { class: 'btn', onclick: () => fileInput.click() }, 'Choose file…'), fileInput));

  const missing = selectField('Missing values', 'missing', [['impute', 'Impute (median / mode)'], ['drop', 'Drop incomplete rows']]);
  const encoding = selectField('Nominal attributes', 'encoding', [['onehot', 'One-hot encoding'], ['ordinal', 'Ordinal codes']]);
  const scaling = selectField('Feature scaling', 'scaling', [['standard', 'Standardize (z-score)'], ['minmax', 'Min-max [0, 1]'], ['none', 'None (raw values)']]);
  const maxRows = h('input', { class: 'control', id: 'max-rows', type: 'number', min: 50, max: 3000, step: 50, value: state.preprocessing.max_rows });
  maxRows.addEventListener('change', () => { state.preprocessing.max_rows = Number(maxRows.value) || 1500; });

  clear(root,
    h('section', { class: 'panel' },
      h('header', {}, h('h2', {}, 'Dataset')),
      h('div', { class: 'stack' }, select, info, uploadBox)),
    h('section', { class: 'panel' },
      h('header', {}, h('h2', {}, 'Preprocessing')),
      h('div', { class: 'stack' }, missing, encoding, scaling,
        h('div', { class: 'field' },
          h('label', { for: 'max-rows' }, 'Max rows (clustering)'), maxRows,
          h('span', { class: 'hint' }, 'Larger datasets are randomly sampled for clustering. Classification always uses every row.')),
        h('p', { class: 'muted' }, 'Constant and empty columns are removed automatically. The class column is never used as a feature.'))));

  function selectField(label, key, options) {
    const el = h('select', { class: 'control', id: `pp-${key}`, onchange: () => { state.preprocessing[key] = el.value; } },
      options.map(([v, l]) => h('option', { value: v, selected: state.preprocessing[key] === v }, l)));
    return h('div', { class: 'field' }, h('label', { for: `pp-${key}` }, label), el);
  }

  async function loadSummary(id) {
    clear(info, h('p', { class: 'muted' }, 'Loading…'));
    try {
      state.datasetId = id;
      state.summary = await api.dataset(id);
      renderInfo(state.summary);
      emit('dataset:changed', state.summary);
    } catch (err) {
      clear(info, h('div', { class: 'notice notice-error' }, err.message));
      toast(err.message, 'error');
    }
  }

  function renderInfo(s) {
    const max = Math.max(...s.classes.map((c) => c.count));
    const preview = h('details', {}, h('summary', {}, 'Preview first rows'),
      h('div', { class: 'table-wrap', style: 'margin-top:.4rem;max-height:220px;overflow:auto' },
        h('table', { class: 'data-table preview-table' },
          h('thead', {}, h('tr', {}, s.preview.columns.map((c) => h('th', {}, c)))),
          h('tbody', {}, s.preview.rows.map((r) => h('tr', {}, r.map((v) => h('td', {}, v == null ? '·' : String(v)))))))));
    clear(info,
      s.description && h('p', { class: 'muted' }, s.description),
      h('div', { class: 'chips' },
        h('span', { class: 'chip' }, h('b', {}, s.rows), ' rows'),
        h('span', { class: 'chip' }, h('b', {}, s.features), ' features'),
        h('span', { class: 'chip' }, h('b', {}, s.numeric_features), ' numeric'),
        h('span', { class: 'chip' }, h('b', {}, s.nominal_features), ' nominal'),
        h('span', { class: 'chip' }, h('b', {}, s.missing_cells), ' missing')),
      h('div', {},
        h('div', { class: 'field-label', style: 'margin-bottom:.3rem' }, `Classes in “${s.target}” (${plural(s.classes.length, 'class')})`),
        h('div', { class: 'bars' }, s.classes.map((c) => h('div', { class: 'bar-row' },
          h('span', { class: 'name', title: c.name }, c.name),
          h('div', { class: 'track' }, h('div', { class: 'fill', style: `width:${(c.count / max) * 100}%` })),
          h('span', { class: 'n' }, c.count))))),
      preview);
  }

  async function refreshList(selectId) {
    state.datasets = await api.datasets();
    clear(select, state.datasets.map((d) => h('option', { value: d.id }, `${d.label} — ${d.rows}×${d.features}`)));
    select.value = selectId || state.datasetId || state.datasets[0].id;
    return select.value;
  }

  select.addEventListener('change', () => loadSummary(select.value));

  fileInput.addEventListener('change', async () => {
    const file = fileInput.files[0];
    if (!file) return;
    try {
      const { id } = await api.upload(file, targetInput.value.trim());
      await refreshList(id);
      await loadSummary(id);
      toast(`Loaded ${file.name}`);
    } catch (err) {
      toast(err.message, 'error');
    }
    fileInput.value = '';
  });

  return { async init() { await loadSummary(await refreshList()); } };
}
