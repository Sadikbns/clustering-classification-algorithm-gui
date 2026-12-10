/** Shared Plotly styling. Colours come from the CSS tokens so dark mode works. */
export const PALETTE = ['#2a44c8', '#e8830c', '#17a37a', '#c23b7a', '#7a5af8', '#0e9aa7', '#a8601a', '#5b7083', '#8fb339', '#d1495b',
  '#3d8fe0', '#b8a100', '#6f3fa6', '#d97a9e', '#2f7d4a', '#8a6d3b', '#4b5fd1', '#e05a2b', '#3a9ca6', '#7d8a2f'];
export const NOISE_COLOR = '#9aa5ad';

export const colorFor = (id) => (id === -1 ? NOISE_COLOR : PALETTE[id % PALETTE.length]);
export const clusterName = (id) => (id === -1 ? 'Noise' : `Cluster ${id + 1}`);

const css = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

export function baseLayout(extra = {}) {
  const ink = css('--ink'), soft = css('--ink-soft'), grid = css('--plot-grid');
  const axis = { gridcolor: grid, zerolinecolor: grid, linecolor: css('--rule-strong'), tickfont: { color: soft }, title: { font: { color: soft } } };
  return {
    paper_bgcolor: 'rgba(0,0,0,0)', plot_bgcolor: 'rgba(0,0,0,0)',
    font: { family: css('--font-body'), color: ink, size: 12 },
    margin: { l: 56, r: 20, t: 36, b: 52 },
    xaxis: { ...axis }, yaxis: { ...axis },
    legend: { bgcolor: 'rgba(0,0,0,0)', font: { color: ink } },
    hoverlabel: { font: { family: css('--font-body') } },
    ...extra,
  };
}

export const PLOT_CONFIG = {
  displaylogo: false, responsive: true,
  modeBarButtonsToRemove: ['lasso2d', 'select2d', 'autoScale2d'],
  toImageButtonOptions: { format: 'png', scale: 2 },
};

export const themeVar = css;

export function draw(el, data, layout, config = {}) {
  return window.Plotly.react(el, data, layout, { ...PLOT_CONFIG, ...config });
}

export function purge(el) {
  if (window.Plotly && el) window.Plotly.purge(el);
}
