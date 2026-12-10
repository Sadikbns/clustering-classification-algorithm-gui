/** Shared Plotly styling. Colours come from the CSS tokens so dark mode works. */
export const PALETTE = ['#48375a', '#829552', '#4c592f', '#6a5680', '#a9ba78', '#444444', '#2f3a1c', '#8d7aa0', '#5f6b3a', '#6b6b6b',
  '#c2cf95', '#5a4570', '#37421f', '#9b8aae', '#7f914f', '#555555', '#b5c48a', '#42315a', '#2c3518', '#7d6a92'];
export const NOISE_COLOR = '#9a9f8e';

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
