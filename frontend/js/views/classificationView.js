import { api } from '../api.js';
import { renderModelComparison } from '../charts/compare.js';
import { renderConfusion } from '../charts/confusion.js';
import { on, state } from '../state.js';
import { buildParamForm } from '../ui/paramForm.js';
import { toast } from '../ui/toast.js';
import { clear, h, setBusy } from '../utils/dom.js';
import { fixed, ms, percent } from '../utils/format.js';

export function mountClassificationView(root) {
  const models = state.config.classification;
  const forms = {}, checks = {};
  const warnHost = h('div', { class: 'notices' });
  const results = h('div', { class: 'stack' });
  const testPct = Math.round(state.config.defaults.test_size * 100);

  const cvChk = h('input', { type: 'checkbox', onchange: () => { cvK.disabled = !cvChk.checked; } });
  const cvK = h('input', { class: 'control', type: 'number', min: 2, max: 20, value: 5, disabled: true, style: 'width:4.5rem', 'aria-label': 'Number of folds' });

  const modelBlocks = models.map((m) => {
    forms[m.key] = buildParamForm(m.params);
    checks[m.key] = h('input', { type: 'checkbox', checked: true, onchange: updateNotes });
    return h('div', { class: 'panel', style: 'box-shadow:none' },
      h('label', { class: 'check', style: 'font-weight:600' }, checks[m.key], m.label),
      h('p', { class: 'muted', style: 'margin:.3rem 0 .6rem' }, m.description),
      m.scaling_note && m.key !== 'multinomial_nb' && h('p', { class: 'hint muted', style: 'margin-bottom:.5rem' }, m.scaling_note),
      h('details', {}, h('summary', {}, 'Parameters'), h('div', { style: 'margin-top:.6rem' }, forms[m.key].element)));
  });

  let serverWarnings = [];
  function updateNotes() {
    const mnb = models.find((m) => m.key === 'multinomial_nb');
    clear(warnHost, serverWarnings.map((w) => h('div', { class: 'notice notice-warn' }, w)));
    if (mnb && checks.multinomial_nb.checked) {
      warnHost.append(h('div', { class: 'notice notice-warn', role: 'note' }, h('b', {}, 'Warning: '), mnb.scaling_note));
    }
  }

  const runBtn = h('button', { class: 'btn btn-primary', onclick: run }, 'Train and evaluate');

  async function run() {
    const selected = models.filter((m) => checks[m.key].checked).map((m) => ({ name: m.key, params: forms[m.key].values() }));
    if (!selected.length) return toast('Select at least one classifier.', 'error');
    setBusy(runBtn, true, 'Training…');
    try {
      const data = await api.runClassification({
        dataset: state.datasetId, models: selected, preprocessing: state.preprocessing,
        cv: { enabled: cvChk.checked, k: Number(cvK.value) || 5 },
      });
      render(data);
    } catch (err) {
      clear(results, h('div', { class: 'notice notice-error', role: 'alert' }, err.message));
      toast(err.message, 'error');
    } finally { setBusy(runBtn, false); }
  }

  function render(data) {
    const rs = data.results;
    const hasCv = rs.some((r) => r.cv);
    const best = (key) => Math.max(...rs.map((r) => r[key]));
    const cell = (r, key) => h('td', { class: rs.length > 1 && r[key] === best(key) ? 'best' : '' }, fixed(r[key]));
    const compareEl = h('div', { class: 'plot plot-small', style: 'height:320px' });

    const summary = h('section', { class: 'panel' },
      h('header', {}, h('h2', {}, 'Model comparison'),
        h('span', { class: 'muted' }, `${data.train_size} train / ${data.test_size} test rows (${100 - testPct}/${testPct} split) · macro-averaged`)),
      h('div', { class: 'table-wrap' }, h('table', { class: 'data-table' },
        h('thead', {}, h('tr', {}, h('th', {}, 'Model'), h('th', {}, 'Accuracy'), h('th', {}, 'Precision'), h('th', {}, 'Recall'), h('th', {}, 'F1'),
          hasCv && h('th', {}, `CV accuracy (${rs.find((r) => r.cv).cv.folds}-fold)`), hasCv && h('th', {}, 'CV F1'), h('th', {}, 'Time'))),
        h('tbody', {}, rs.map((r) => h('tr', {}, h('td', {}, r.label),
          cell(r, 'accuracy'), cell(r, 'precision'), cell(r, 'recall'), cell(r, 'f1'),
          hasCv && h('td', {}, r.cv ? `${percent(r.cv.accuracy.mean)} ± ${percent(r.cv.accuracy.std)}` : '—'),
          hasCv && h('td', {}, r.cv ? `${fixed(r.cv.f1.mean)} ± ${fixed(r.cv.f1.std)}` : '—'),
          h('td', {}, ms(r.elapsed_ms))))))),
      h('div', { class: 'stage', style: 'margin-top:1rem' }, compareEl));

    const cards = rs.map((r) => {
      const cm = h('div', { class: 'plot plot-small', style: 'height:300px' });
      const card = h('section', { class: 'panel' },
        h('header', {}, h('h3', {}, r.label), h('span', { class: 'muted' }, `accuracy ${percent(r.accuracy)}`)),
        r.warnings.map((w) => h('div', { class: 'notice notice-warn', style: 'margin-bottom:.6rem' }, w)),
        h('div', { class: 'stage' }, cm),
        h('div', { class: 'table-wrap', style: 'margin-top:.75rem' }, h('table', { class: 'data-table' },
          h('thead', {}, h('tr', {}, h('th', {}, 'Class'), h('th', {}, 'Precision'), h('th', {}, 'Recall'), h('th', {}, 'F1'), h('th', {}, 'Support'))),
          h('tbody', {}, r.per_class.map((c) => h('tr', {}, h('td', {}, c.class), h('td', {}, fixed(c.precision)), h('td', {}, fixed(c.recall)),
            h('td', {}, fixed(c.f1)), h('td', {}, c.support)))))));
      return { card, cm, r };
    });

    serverWarnings = data.warnings;
    updateNotes();
    clear(results, summary, h('div', { class: 'grid-compare', style: 'grid-template-columns:repeat(auto-fit,minmax(380px,1fr))' }, cards.map((c) => c.card)));
    renderModelComparison(compareEl, rs);
    cards.forEach((c) => renderConfusion(c.cm, c.r.confusion));
  }

  clear(root, h('div', { class: 'stack' },
    h('section', { class: 'panel' },
      h('header', {}, h('h2', {}, 'Classifiers'), h('span', { class: 'muted' }, `Supervised — ${100 - testPct}% train / ${testPct}% test, stratified`)),
      h('div', { class: 'stack' },
        h('div', { class: 'grid-compare', style: 'grid-template-columns:repeat(auto-fit,minmax(260px,1fr))' }, modelBlocks),
        h('div', { class: 'row' },
          h('label', { class: 'check' }, cvChk, 'Also run k-fold cross-validation'),
          h('label', { class: 'check' }, 'Folds', cvK)),
        h('div', { class: 'row' }, runBtn,
          h('span', { class: 'muted' }, 'Preprocessing is fitted on the training rows only, so the test set stays unseen.')))),
    warnHost, results));

  updateNotes();
  clear(results, h('section', { class: 'panel' }, h('div', { class: 'empty', style: 'min-height:180px' },
    h('div', {}, h('h3', {}, 'No evaluation yet'), h('p', {}, 'Pick one or more classifiers and press “Train and evaluate”.')))));

  on('dataset:changed', () => {
    serverWarnings = [];
    updateNotes();
    clear(results, h('section', { class: 'panel' }, h('div', { class: 'empty', style: 'min-height:180px' },
      h('div', {}, h('h3', {}, 'No evaluation yet'), h('p', {}, 'Dataset changed. Press “Train and evaluate” to run the classifiers on it.')))));
  });
}
