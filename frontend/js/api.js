/** Thin wrapper around the Flask JSON API. Errors carry the server's message. */
async function request(path, options = {}) {
  let response;
  try {
    response = await fetch(`/api${path}`, options);
  } catch {
    throw new Error('Cannot reach the server. Is `python run.py` still running?');
  }
  let body = null;
  try { body = await response.json(); } catch { /* non-JSON error */ }
  if (!response.ok) throw new Error(body?.error || `Request failed (${response.status}).`);
  return body;
}

const post = (path, payload) => request(path, {
  method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
});

export const api = {
  config: () => request('/config'),
  datasets: () => request('/datasets'),
  dataset: (id) => request(`/datasets/${encodeURIComponent(id)}`),
  upload: (file, target) => {
    const form = new FormData();
    form.append('file', file);
    if (target) form.append('target', target);
    return request('/datasets/upload', { method: 'POST', body: form });
  },
  runClustering: (payload) => post('/clustering/run', payload),
  elbow: (payload) => post('/clustering/elbow', payload),
  runClassification: (payload) => post('/classification/run', payload),
};
