import { baseLayout, draw, PALETTE, themeVar } from './theme.js';

const METRICS = [['accuracy', 'Accuracy'], ['precision', 'Precision'], ['recall', 'Recall'], ['f1', 'F1']];

export function renderModelComparison(el, results) {
  const traces = METRICS.map(([key, label], i) => ({
    type: 'bar', name: label, x: results.map((r) => r.label), y: results.map((r) => r[key]),
    marker: { color: PALETTE[i] }, text: results.map((r) => r[key].toFixed(2)), textposition: 'outside', cliponaxis: false,
    hovertemplate: `${label}: %{y:.3f}<extra></extra>`,
  }));
  const layout = baseLayout({
    barmode: 'group',
    yaxis: { ...baseLayout().yaxis, range: [0, 1.12], title: { text: 'Score (test set)' } },
    legend: { orientation: 'h', y: -0.18, font: { color: themeVar('--ink') } },
    margin: { l: 56, r: 10, t: 16, b: 70 },
  });
  return draw(el, traces, layout);
}
