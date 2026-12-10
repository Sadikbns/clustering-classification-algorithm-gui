export function num(value, digits = 3) {
  if (value == null || Number.isNaN(value)) return '—';
  const abs = Math.abs(value);
  if (abs !== 0 && (abs >= 1e5 || abs < 1e-3)) return value.toExponential(2);
  return Number(value).toFixed(digits).replace(/\.?0+$/, (m) => (digits > 0 && m === '.' ? '' : m));
}
export const fixed = (value, digits = 3) => (value == null ? '—' : Number(value).toFixed(digits));
export const percent = (value, digits = 1) => (value == null ? '—' : `${(value * 100).toFixed(digits)}%`);
export const ms = (value) => (value < 1000 ? `${Math.round(value)} ms` : `${(value / 1000).toFixed(2)} s`);
export const plural = (n, word) => `${n} ${n === 1 ? word : word.endsWith('s') ? `${word}es` : `${word}s`}`;
