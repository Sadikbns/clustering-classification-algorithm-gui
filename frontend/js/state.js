/** Shared app state and a minimal event bus. */
export const state = {
  config: null,
  datasets: [],
  datasetId: null,
  summary: null,
  preprocessing: { missing: 'impute', encoding: 'onehot', scaling: 'standard', max_rows: 1500, seed: 42 },
};

export const bus = new EventTarget();
export const emit = (name, detail) => bus.dispatchEvent(new CustomEvent(name, { detail }));
export const on = (name, fn) => bus.addEventListener(name, (e) => fn(e.detail));
