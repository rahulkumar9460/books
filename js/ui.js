/* DDIA Visual Handbook — UI helpers for interactive widgets (DDIA.ui) */
(function () {
  const { el, svg } = DDIA;
  const ui = (DDIA.ui = {});

  // label + range slider. returns {el, get, set}
  ui.slider = function (label, o) {
    o = Object.assign({ min: 0, max: 10, step: 1, value: 5, fmt: (v) => v, onInput() {} }, o);
    const out = el('b', { text: o.fmt(o.value) });
    const inp = el('input', { type: 'range', min: o.min, max: o.max, step: o.step, value: o.value });
    inp.addEventListener('input', () => { out.textContent = o.fmt(+inp.value); o.onInput(+inp.value); });
    return { el: el('label', { class: 'w-ctl' }, label, inp, out), get: () => +inp.value, set: (v) => { inp.value = v; out.textContent = o.fmt(+v); } };
  };
  // button; cls: '', 'primary', 'danger'
  ui.button = function (label, onClick, cls) {
    const b = el('button', { class: 'w-btn' + (cls ? ' ' + cls : ''), type: 'button', text: label });
    b.addEventListener('click', onClick);
    return b;
  };
  // segmented control. options: ['a','b'] or [{value,label}]. returns {el, get, set}
  ui.seg = function (options, value, onChange) {
    const opts = options.map((o) => (typeof o === 'object' ? o : { value: o, label: String(o) }));
    let cur = value == null ? opts[0].value : value;
    const wrap = el('div', { class: 'w-seg' });
    const btns = opts.map((o) => {
      const b = el('button', { type: 'button', text: o.label });
      b.addEventListener('click', () => { cur = o.value; paint(); onChange && onChange(cur); });
      wrap.appendChild(b); return [o, b];
    });
    const paint = () => btns.forEach(([o, b]) => b.classList.toggle('on', o.value === cur));
    paint();
    return { el: wrap, get: () => cur, set: (v) => { cur = v; paint(); } };
  };
  // <select> with label. returns {el, get, set}
  ui.select = function (label, options, value, onChange) {
    const opts = options.map((o) => (typeof o === 'object' ? o : { value: o, label: String(o) }));
    const sel = el('select', {}, ...opts.map((o) => el('option', { value: o.value, text: o.label })));
    if (value != null) sel.value = value;
    sel.addEventListener('change', () => onChange && onChange(sel.value));
    return { el: el('label', { class: 'w-ctl' }, label, sel), get: () => sel.value, set: (v) => { sel.value = v; } };
  };
  // checkbox toggle. returns {el, get, set}
  ui.toggle = function (label, value, onChange) {
    const cb = el('input', { type: 'checkbox' }); cb.checked = !!value;
    cb.addEventListener('change', () => onChange && onChange(cb.checked));
    return { el: el('label', { class: 'w-ctl' }, cb, label), get: () => cb.checked, set: (v) => { cb.checked = !!v; } };
  };
  ui.text = function (label, value, onInput) {
    const inp = el('input', { type: 'text', value: value || '' });
    inp.addEventListener('input', () => onInput && onInput(inp.value));
    return { el: el('label', { class: 'w-ctl' }, label, inp), get: () => inp.value, set: (v) => { inp.value = v; } };
  };
  ui.row = (...kids) => el('div', { class: 'w-row' }, ...kids);
  ui.stage = (...kids) => el('div', { class: 'w-stage' }, ...kids);
  // output / explanation box. kind: '', 'good', 'bad', 'warn'. returns {el, set(html, kind)}
  ui.out = function (html) {
    const d = el('div', { class: 'w-out', html: html || '' });
    return { el: d, set(h, kind) { d.innerHTML = h; d.className = 'w-out' + (kind ? ' ' + kind : ''); } };
  };
  // append-only log. returns {el, add(text, kind), clear()}
  ui.log = function () {
    const d = el('div', { class: 'w-log' });
    return { el: d, add(t, kind) { d.appendChild(el('div', { class: kind ? 'l-' + kind : '', text: t })); d.scrollTop = d.scrollHeight; }, clear() { d.innerHTML = ''; } };
  };
  ui.pill = (text, color) => el('span', { class: 'w-pill ' + (color || ''), text });
  // svg canvas with viewBox; returns the <svg> (class w-svg so text is themed)
  ui.canvas = function (w, h, attrs) {
    const s = svg('svg', Object.assign({ viewBox: `0 0 ${w} ${h}`, class: 'w-svg', role: 'img' }, attrs || {}));
    s.style.maxWidth = w + 'px';
    return s;
  };
  // svg arrow marker defs. call once per canvas: ui.markers(svgEl, 'pfx') then use marker-end="url(#pfx-blue)"
  ui.markers = function (s, prefix) {
    const defs = svg('defs');
    ['blue', 'green', 'red', 'amber', 'purple', 'teal', 'gray'].forEach((c) => defs.appendChild(svg('marker', { id: `${prefix}-${c}`, viewBox: '0 0 10 10', refX: 9, refY: 5, markerWidth: 7, markerHeight: 7, orient: 'auto', markerUnits: 'userSpaceOnUse' }, svg('path', { d: 'M0,1 L10,5 L0,9 z', style: { fill: c === 'gray' ? 'var(--muted)' : `var(--c-${c})` } }))));
    s.appendChild(defs);
    return s;
  };
  // convenience: svg text with content. ui.text(x,y,'hi',{class:'bold', anchor:'middle'})
  ui.t = function (x, y, content, o) {
    o = o || {};
    const t = svg('text', { x, y, 'text-anchor': o.anchor || 'start', 'dominant-baseline': o.baseline || 'central', class: o.class || '' });
    t.textContent = content; if (o.fill) t.style.fill = o.fill; return t;
  };
  ui.sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  ui.clamp = (v, a, b) => Math.max(a, Math.min(b, v));
})();
