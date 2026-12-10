import { baseLayout, draw, themeVar } from './theme.js';

export function renderDendrogram(el, dendro, { k } = {}) {
  const x = [], y = [];
  dendro.icoord.forEach((ic, i) => {
    x.push(...ic, null);
    y.push(...dendro.dcoord[i], null);
  });
  const tickvals = dendro.labels.map((_, i) => 5 + 10 * i);
  const layout = baseLayout({
    showlegend: false,
    xaxis: { ...baseLayout().xaxis, tickvals, ticktext: dendro.labels, showgrid: false, tickangle: -60,
      title: { text: dendro.truncated ? 'Samples (numbers in brackets are collapsed groups)' : 'Samples' } },
    yaxis: { ...baseLayout().yaxis, title: { text: 'Merge / split height' } },
    margin: { l: 60, r: 20, t: 24, b: 80 },
    shapes: dendro.cut_height != null ? [{ type: 'line', xref: 'paper', x0: 0, x1: 1, y0: dendro.cut_height, y1: dendro.cut_height,
      line: { color: '#d1495b', width: 1.5, dash: 'dash' } }] : [],
    annotations: dendro.cut_height != null ? [{ xref: 'paper', x: 1, y: dendro.cut_height, xanchor: 'right', yanchor: 'bottom',
      text: `cut → k = ${k}`, showarrow: false, font: { size: 11, color: '#d1495b' } }] : [],
  });
  return draw(el, [{ x, y, mode: 'lines', type: 'scatter', hoverinfo: 'skip', line: { color: themeVar('--accent'), width: 1.6 } }], layout);
}
