import { h } from '../utils/dom.js';

export function toast(message, kind = 'info', ttl = 5000) {
  const node = h('div', { class: `toast ${kind}`, role: kind === 'error' ? 'alert' : 'status' }, message);
  document.getElementById('toasts').append(node);
  setTimeout(() => node.remove(), kind === 'error' ? ttl * 1.6 : ttl);
}
