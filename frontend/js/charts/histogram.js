import { baseLayout, clusterName, draw, PALETTE, themeVar } from './theme.js';

/** Cluster sizes, stacked by the true class, so purity is visible at a glance. */
export function renderSizes(el, run) {
  const ids = Object.keys(run.sizes).map(Number).sort((a, b) => a - b);
  const classes = run.class_names;
  const traces = classes.map((cls, c) => ({
    type: 'bar', name: String(cls),
    x: ids.map(clusterName),
    y: ids.map((id) => run.labels.reduce((n, l, i) => n + (l === id && run.true_labels[i] === c ? 1 : 0), 0)),
    marker: { color: PALETTE[c % PALETTE.length], line: { color: themeVar('--surface'), width: 1 } },
    hovertemplate: `${cls}: %{y}<extra></extra>`,
  }));
  const layout = baseLayout({
    barmode: 'stack',
    xaxis: { ...baseLayout().xaxis, title: { text: 'Cluster' }, type: 'category' },
    yaxis: { ...baseLayout().yaxis, title: { text: 'Points' } },
    legend: { orientation: 'h', y: -0.25, title: { text: 'True class: ' }, font: { color: themeVar('--ink') } },
    margin: { l: 56, r: 20, t: 20, b: 80 },
  });
  return draw(el, traces, layout);
}
