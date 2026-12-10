import { baseLayout, clusterName, colorFor, draw, PALETTE, themeVar } from './theme.js';

/** 2D / 3D projection of a clustering run. `colorBy` is 'clusters' or 'classes'. */
export function renderScatter(el, run, { dims = 2, colorBy = 'clusters', showCenters = true, size = 6, compact = false, title } = {}) {
  const { coords, labels, true_labels: truth, class_names: classes, explained_variance: ev } = run;
  const values = colorBy === 'classes' ? truth : labels;
  const groups = [...new Set(values)].sort((a, b) => a - b);
  const is3d = dims === 3;
  const pct = (i) => `${(ev[i] * 100).toFixed(1)}%`;

  const traces = groups.map((g) => {
    const idx = [];
    values.forEach((v, i) => { if (v === g) idx.push(i); });
    const noise = colorBy === 'clusters' && g === -1;
    const name = colorBy === 'classes' ? String(classes[g]) : clusterName(g);
    const color = noise ? '#9a9f8e' : PALETTE[g % PALETTE.length];
    const trace = {
      type: is3d ? 'scatter3d' : 'scattergl', mode: 'markers', name: `${name} (${idx.length})`,
      x: idx.map((i) => coords[i][0]), y: idx.map((i) => coords[i][1]),
      text: idx.map((i) => `point ${i}<br>class: ${classes[truth[i]]}<br>cluster: ${labels[i] === -1 ? 'noise' : labels[i] + 1}`),
      hovertemplate: '%{text}<extra></extra>',
      marker: { size: noise ? Math.max(3, size - 2) : size, color, opacity: noise ? 0.55 : 0.85, symbol: noise ? 'x' : 'circle',
        line: is3d ? undefined : { width: 0.5, color: themeVar('--surface') } },
    };
    if (is3d) trace.z = idx.map((i) => coords[i][2]);
    return trace;
  });

  if (showCenters && run.centers && colorBy === 'clusters') {
    const { coords: cc, kind, cluster_ids: ids } = run.centers;
    const t = {
      type: is3d ? 'scatter3d' : 'scatter', mode: 'markers', name: kind === 'medoid' ? 'Medoids' : 'Centroids',
      x: cc.map((c) => c[0]), y: cc.map((c) => c[1]),
      text: ids.map((id) => `${kind} of ${clusterName(id)}`), hovertemplate: '%{text}<extra></extra>',
      marker: { size: size + 8, symbol: kind === 'medoid' ? 'diamond' : (is3d ? 'diamond' : 'star'),
        color: ids.map((id) => colorFor(id)), line: { color: themeVar('--ink'), width: 2 } },
    };
    if (is3d) t.z = cc.map((c) => c[2]);
    traces.push(t);
  }

  const axisTitle = (i) => `PC${i + 1} (${pct(i)})`;
  const layout = baseLayout({
    title: title ? { text: title, font: { size: 13 }, x: 0.02 } : undefined,
    showlegend: !compact,
    margin: compact ? { l: 36, r: 10, t: 30, b: 34 } : { l: 56, r: 10, t: 20, b: 52 },
    legend: { orientation: 'h', y: -0.15, bgcolor: 'rgba(0,0,0,0)', font: { color: themeVar('--ink') } },
  });
  if (is3d) {
    const ax = (i) => ({ title: { text: axisTitle(i) }, gridcolor: themeVar('--plot-grid'), color: themeVar('--ink-soft'), backgroundcolor: 'rgba(0,0,0,0)' });
    layout.scene = { xaxis: ax(0), yaxis: ax(1), zaxis: ax(2), bgcolor: 'rgba(0,0,0,0)' };
    layout.margin = { l: 0, r: 0, t: 10, b: 0 };
  } else {
    layout.xaxis.title = { text: axisTitle(0) };
    layout.yaxis.title = { text: axisTitle(1) };
  }
  return draw(el, traces, layout);
}
