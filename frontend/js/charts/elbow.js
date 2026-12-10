import { baseLayout, draw, themeVar } from './theme.js';

export function renderElbow(el, data, { currentK } = {}) {
  const accent = themeVar('--accent');
  const orange = '#e8830c';
  const traces = [
    { x: data.ks, y: data.objective, name: data.objective_name, mode: 'lines+markers', line: { color: accent, width: 2.5 }, marker: { size: 7 } },
    { x: data.ks, y: data.silhouette, name: 'Silhouette', yaxis: 'y2', mode: 'lines+markers',
      line: { color: orange, width: 2, dash: 'dot' }, marker: { size: 7, symbol: 'diamond' } },
  ];
  const layout = baseLayout({
    xaxis: { ...baseLayout().xaxis, title: { text: 'Number of clusters (k)' }, dtick: 1 },
    yaxis: { ...baseLayout().yaxis, title: { text: data.objective_name } },
    yaxis2: { overlaying: 'y', side: 'right', title: { text: 'Silhouette' }, showgrid: false, tickfont: { color: orange }, title_font: { color: orange } },
    legend: { orientation: 'h', y: -0.2, font: { color: themeVar('--ink') } },
    margin: { l: 70, r: 60, t: 20, b: 60 },
    shapes: currentK ? [{ type: 'line', x0: currentK, x1: currentK, yref: 'paper', y0: 0, y1: 1, line: { color: themeVar('--ink-soft'), width: 1, dash: 'dash' } }] : [],
    annotations: currentK ? [{ x: currentK, yref: 'paper', y: 1, text: 'current k', showarrow: false, yanchor: 'bottom', font: { size: 11, color: themeVar('--ink-soft') } }] : [],
  });
  return draw(el, traces, layout);
}

export function renderKDistance(el, data, { eps } = {}) {
  const traces = [{ x: data.values.map((_, i) => i + 1), y: data.values, mode: 'lines', name: `${data.min_samples}-NN distance`, line: { color: themeVar('--accent'), width: 2.5 } }];
  const layout = baseLayout({
    xaxis: { ...baseLayout().xaxis, title: { text: 'Points sorted by distance (descending)' } },
    yaxis: { ...baseLayout().yaxis, title: { text: `Distance to ${data.min_samples}th nearest neighbour` } },
    showlegend: false,
    shapes: eps ? [{ type: 'line', xref: 'paper', x0: 0, x1: 1, y0: eps, y1: eps, line: { color: '#e8830c', width: 1.5, dash: 'dash' } }] : [],
    annotations: eps ? [{ xref: 'paper', x: 1, y: eps, text: `eps = ${eps}`, showarrow: false, xanchor: 'right', yanchor: 'bottom', font: { size: 11, color: '#e8830c' } }] : [],
  });
  return draw(el, traces, layout);
}
