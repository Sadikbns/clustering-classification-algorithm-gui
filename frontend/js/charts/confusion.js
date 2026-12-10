import { baseLayout, draw, themeVar } from './theme.js';

/** Heatmap with the count printed in every cell. */
export function renderConfusion(el, { labels, matrix }) {
  const max = Math.max(...matrix.flat(), 1);
  const annotations = [];
  matrix.forEach((row, i) => row.forEach((v, j) => annotations.push({
    x: labels[j], y: labels[i], text: String(v), showarrow: false,
    font: { size: 13, color: v / max > 0.5 ? '#ffffff' : themeVar('--ink') },
  })));
  const trace = {
    type: 'heatmap', z: matrix, x: labels, y: labels, showscale: false, xgap: 2, ygap: 2,
    colorscale: [[0, themeVar('--sunken')], [1, themeVar('--accent')]],
    hovertemplate: 'actual %{y}<br>predicted %{x}<br>count %{z}<extra></extra>',
  };
  const layout = baseLayout({
    xaxis: { ...baseLayout().xaxis, title: { text: 'Predicted' }, type: 'category' },
    yaxis: { ...baseLayout().yaxis, title: { text: 'Actual' }, type: 'category', autorange: 'reversed' },
    margin: { l: 100, r: 10, t: 10, b: 70 },
    annotations,
  });
  return draw(el, [trace], layout);
}
