import { h } from '../utils/dom.js';

/**
 * Build a form from a parameter schema (served by /api/config).
 * Returns { element, values(), set(key, value), disableOption(key, value, disabled) }.
 */
export function buildParamForm(schema, { onChange } = {}) {
  const inputs = {};
  const fire = () => onChange && onChange(values());

  const fields = schema.map((p) => {
    const id = `p-${p.key}-${Math.random().toString(36).slice(2, 7)}`;
    let control;
    if (p.type === 'select') {
      control = h('select', { id, class: 'control', onchange: fire },
        p.options.map((o) => h('option', { value: o.value, selected: o.value === p.default }, o.label)));
    } else if (p.type === 'bool') {
      control = h('input', { id, type: 'checkbox', checked: !!p.default, onchange: fire });
      inputs[p.key] = { control, p };
      return h('div', { class: 'field' }, h('label', { class: 'check', for: id }, control, p.label),
        p.help && h('span', { class: 'hint' }, p.help));
    } else {
      const number = h('input', { id, type: 'number', class: 'control', value: p.default, min: p.min, max: p.max, step: p.step });
      number.addEventListener('input', fire);
      control = number;
      if (p.type === 'int' && p.max - p.min <= 100) {
        const range = h('input', { type: 'range', min: p.min, max: p.max, step: p.step, value: p.default, 'aria-label': p.label });
        range.addEventListener('input', () => { number.value = range.value; fire(); });
        number.addEventListener('input', () => { range.value = number.value; });
        inputs[p.key] = { control: number, range, p };
        return h('div', { class: 'field' }, h('label', { for: id }, p.label),
          h('div', { class: 'slider-row' }, range, number), p.help && h('span', { class: 'hint' }, p.help));
      }
    }
    inputs[p.key] = { control, p };
    return h('div', { class: 'field' }, h('label', { for: id }, p.label), control,
      p.help && h('span', { class: 'hint' }, p.help));
  });

  function values() {
    const out = {};
    for (const [key, { control, p }] of Object.entries(inputs)) {
      if (p.type === 'bool') out[key] = control.checked;
      else if (p.type === 'int') out[key] = parseInt(control.value, 10);
      else if (p.type === 'float') out[key] = parseFloat(control.value);
      else out[key] = control.value;
    }
    return out;
  }

  return {
    element: h('div', { class: 'param-grid' }, fields),
    values,
    set(key, value) {
      const item = inputs[key];
      if (!item) return;
      if (item.p.type === 'bool') item.control.checked = value; else item.control.value = value;
      if (item.range) item.range.value = value;
    },
    disableOption(key, value, disabled) {
      const item = inputs[key];
      if (!item) return;
      for (const opt of item.control.options) if (opt.value === value) opt.disabled = disabled;
    },
  };
}
