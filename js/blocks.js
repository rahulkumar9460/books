/* DDIA Visual Handbook — block renderers (paragraphs, tables, flow & sequence diagrams, widgets…) */
(function () {
  const { el, svg, inline, esc } = DDIA;
  let uid = 0;
  const COLORS = ['blue', 'green', 'red', 'amber', 'purple', 'teal', 'gray'];
  const colorOf = (c, d) => (COLORS.includes(c) || c === 'plain' ? c : d);

  const R = {}; // block type -> fn(block) => Node

  /* ---------- text-ish blocks ---------- */
  function list(items, tag) {
    const ul = el(tag);
    items.forEach((it) => {
      if (Array.isArray(it)) {
        const last = ul.lastElementChild;
        const nested = list(it, tag);
        if (last) last.appendChild(nested); else ul.appendChild(el('li', {}, nested));
      } else ul.appendChild(el('li', { html: inline(it) }));
    });
    return ul;
  }
  R.p = (b) => el('div', {}, ...String(b.x).split(/\n\n+/).map((t) => el('p', { html: inline(t) })));
  R.h = (b) => el('h4', { class: 'sub', html: inline(b.x) });
  R.ul = (b) => list(b.items, 'ul');
  R.ol = (b) => list(b.items, 'ol');
  R.callout = (b) => {
    const labels = { tip: 'Tip', warn: 'Watch out', gotcha: 'Gotcha', key: 'Key idea', example: 'Example', real: 'In the wild', interview: 'Interview angle', note: 'Note' };
    const k = labels[b.kind] ? b.kind : 'note';
    return el('div', { class: 'callout ' + k },
      el('span', { class: 'ct', text: b.title || labels[k] }),
      el('div', { class: 'cb' }, ...String(b.x).split(/\n\n+/).map((t) => el('p', { html: inline(t) }))));
  };
  R.code = (b) => {
    const wrap = el('div', {},
      el('div', { class: 'code-wrap' },
        b.lang ? el('span', { class: 'code-lang', text: b.lang }) : null,
        el('pre', { class: 'code' }, el('code', { html: DDIA.highlight(String(b.x).replace(/\n$/, ''), b.lang) }))));
    if (b.cap) wrap.appendChild(el('div', { class: 'cap', html: inline(b.cap) }));
    return wrap;
  };
  R.table = (b) => {
    const t = el('table', { class: 'tbl' });
    if (b.head) t.appendChild(el('thead', {}, el('tr', {}, ...b.head.map((h) => el('th', { html: inline(h) })))));
    t.appendChild(el('tbody', {}, ...b.rows.map((r) => el('tr', {}, ...r.map((c) => {
      const s = String(c);
      const cls = /^✓|^✅/.test(s) ? 'yes' : /^✗|^✘|^❌/.test(s) ? 'no' : /^⚠|^~/.test(s) ? 'maybe' : '';
      return el('td', { class: cls, html: inline(s) });
    })))));
    const w = el('div', {}, el('div', { class: 'tbl-wrap' }, t));
    if (b.cap) w.appendChild(el('div', { class: 'cap', html: inline(b.cap) }));
    return w;
  };
  R.compare = (b) => {
    const side = (s, cls) => el('div', { class: cls },
      el('h5', { html: inline(s.title) }),
      s.sub ? el('p', { class: 'sub', html: inline(s.sub) }) : null,
      el('ul', {}, ...(s.points || []).map((p) => {
        const m = /^([+\-−]) (.*)$/.exec(p);
        return el('li', { class: m ? (m[1] === '+' ? 'pro' : 'con') : '', html: inline(m ? m[2] : p) });
      })));
    return el('div', { class: 'compare' }, side(b.left, 'l'), side(b.right, 'r'));
  };
  R.cards = (b) => el('div', { class: 'cards' }, ...b.items.map((c) => el('div', {}, el('h5', { html: inline(c.title) }), el('p', { html: inline(c.x || '') }))));
  R.steps = (b) => el('ol', { class: 'steps' }, ...b.items.map((s) => {
    if (typeof s === 'string') return el('li', { html: inline(s) });
    return el('li', {}, el('b', { class: 'st', html: inline(s.title) }), s.x ? el('span', { class: 'sd', html: inline(s.x) }) : null);
  }));
  R.bars = (b) => {
    const max = b.max || Math.max(...b.items.map((i) => i.value));
    const w = el('div', {}, el('div', { class: 'bars' }, ...b.items.map((i) => el('div', { class: 'row' },
      el('span', { html: inline(i.label) }),
      el('div', { class: 'track' }, el('div', { class: 'fill ' + colorOf(i.color, 'blue'), style: { width: Math.max(1, (i.value / max) * 100) + '%' }, text: i.text != null ? i.text : i.value + (b.unit || '') }))))));
    if (b.cap) w.appendChild(el('div', { class: 'cap', html: inline(b.cap) }));
    return w;
  };
  R.tabs = (b) => {
    const head = el('div', { class: 'tabs-head' });
    const panes = el('div');
    b.tabs.forEach((t, i) => {
      const btn = el('button', { class: i === 0 ? 'on' : '', text: t.label });
      const pane = el('div', { class: 'tab-pane' + (i === 0 ? ' on' : '') });
      renderBlocks(t.blocks, pane);
      btn.addEventListener('click', () => {
        head.querySelectorAll('button').forEach((x) => x.classList.remove('on')); btn.classList.add('on');
        panes.querySelectorAll(':scope > .tab-pane').forEach((x) => x.classList.remove('on')); pane.classList.add('on');
      });
      head.appendChild(btn); panes.appendChild(pane);
    });
    return el('div', {}, head, panes);
  };
  R.details = (b) => {
    const body = el('div', { class: 'dbody' });
    renderBlocks(b.blocks, body);
    return el('details', { class: 'deeper' }, el('summary', { text: b.title || 'Go deeper' }), body);
  };

  /* ---------- Flow diagram (grid layout) ---------- */
  function anchor(n, tx, ty) {
    const dx = tx - n.cx, dy = ty - n.cy;
    if (!dx && !dy) return [n.cx, n.cy];
    const hw = n.w / 2, hh = n.h / 2;
    if (n.shape === 'circle') {
      const k = 1 / Math.sqrt((dx * dx) / (hw * hw) + (dy * dy) / (hh * hh));
      return [n.cx + dx * k, n.cy + dy * k];
    }
    const k = Math.min(dx ? hw / Math.abs(dx) : Infinity, dy ? hh / Math.abs(dy) : Infinity);
    return [n.cx + dx * k, n.cy + dy * k];
  }
  const sidePt = (n, s) => ({ l: [n.cx - n.w / 2, n.cy], r: [n.cx + n.w / 2, n.cy], t: [n.cx, n.cy - n.h / 2], b: [n.cx, n.cy + n.h / 2] }[s]);

  function textLines(g, lines, cx, cy, cls, lh, maxW, size) {
    const n = lines.length;
    lines.forEach((ln, i) => {
      const t = svg('text', { x: cx, y: cy + (i - (n - 1) / 2) * lh, 'text-anchor': 'middle', 'dominant-baseline': 'central', class: cls });
      t.textContent = ln;
      if (size) t.style.fontSize = size + 'px';
      g.appendChild(t);
    });
  }

  R.flow = (b) => {
    const id = 'f' + (++uid);
    const cw = b.cw || 190, rh = b.rh || 92, padX = 26, padY = 36;
    const nodes = {};
    let maxC = 0, maxR = 0;
    (b.nodes || []).forEach((n) => {
      const o = Object.assign({ span: 1, rspan: 1, col: 0, row: 0 }, n);
      o.lines = String(o.label == null ? '' : o.label).split('\n');
      o.sublines = o.sub ? String(o.sub).split('\n') : [];
      o.cx = padX + (o.col + o.span / 2) * cw;
      o.cy = padY + (o.row + o.rspan / 2) * rh;
      o.w = o.w || o.span * cw - 40;
      o.h = o.h || Math.max(o.shape === 'text' ? 20 : 44, 18 + o.lines.length * 17 + o.sublines.length * 14);
      if (o.shape === 'circle') { o.h = Math.max(o.h, 54); o.w = o.w || 70; }
      nodes[o.id] = o;
      maxC = Math.max(maxC, o.col + o.span); maxR = Math.max(maxR, o.row + o.rspan);
    });
    const W = Math.max(b.cols || 0, maxC) * cw + padX * 2;
    const H = Math.max(b.rows || 0, maxR) * rh + padY + 28;
    const s = svg('svg', { viewBox: `0 0 ${W} ${H}`, width: W, role: 'img' });
    s.style.minWidth = Math.min(W, 600) + 'px'; // stay legible on phones; the diagram box scrolls sideways
    const defs = svg('defs');
    COLORS.forEach((c) => defs.appendChild(svg('marker', { id: `${id}-${c}`, viewBox: '0 0 10 10', refX: 9, refY: 5, markerWidth: 7, markerHeight: 7, orient: 'auto-start-reverse', markerUnits: 'userSpaceOnUse' }, svg('path', { d: 'M0,1 L10,5 L0,9 z', class: 'mk ' + c }))));
    s.appendChild(defs);

    // groups
    (b.groups || []).forEach((g) => {
      const ms = (g.nodes || []).map((i) => nodes[i]).filter(Boolean);
      if (!ms.length) return;
      const pad = g.pad == null ? 16 : g.pad;
      const x1 = Math.min(...ms.map((n) => n.cx - n.w / 2)) - pad, x2 = Math.max(...ms.map((n) => n.cx + n.w / 2)) + pad;
      const y1 = Math.min(...ms.map((n) => n.cy - n.h / 2)) - pad - (g.label ? 14 : 0), y2 = Math.max(...ms.map((n) => n.cy + n.h / 2)) + pad;
      const gg = svg('g', { class: 'grp ' + colorOf(g.color, '') }, svg('rect', { x: x1, y: y1, width: x2 - x1, height: y2 - y1, rx: 14 }));
      if (g.label) { const t = svg('text', { x: x1 + 12, y: y1 + 17 }); t.textContent = g.label; gg.appendChild(t); }
      s.appendChild(gg);
    });

    // edges (grouped to separate parallel edges)
    const pairCount = {}, pairIdx = {};
    (b.edges || []).forEach((e) => { const k = [e.from, e.to].sort().join('|'); pairCount[k] = (pairCount[k] || 0) + 1; });
    const labels = [];
    (b.edges || []).forEach((e) => {
      const A = nodes[e.from], B = nodes[e.to];
      if (!A || !B) return;
      const k = [e.from, e.to].sort().join('|');
      const i = pairIdx[k] = (pairIdx[k] || 0) + 1;
      const cnt = pairCount[k];
      let off = cnt > 1 ? (i - 1 - (cnt - 1) / 2) * 20 : 0;
      if (A.id > B.id) off = -off; // keep offsets consistent in canonical direction
      const color = colorOf(e.color, 'gray');
      let p1, p2;
      let tx = B.cx, ty = B.cy, fx = A.cx, fy = A.cy;
      const sides = e.sides || [];
      if (sides[0]) p1 = sidePt(A, sides[0]); else p1 = anchor(A, tx, ty);
      if (sides[1]) p2 = sidePt(B, sides[1]); else p2 = anchor(B, fx, fy);
      const dx = p2[0] - p1[0], dy = p2[1] - p1[1], len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len, ny = dx / len;
      const curve = (e.curve || 0) + (off && !sides.length ? 0 : 0);
      if (off) { p1 = [p1[0] + nx * off, p1[1] + ny * off]; p2 = [p2[0] + nx * off, p2[1] + ny * off]; }
      const cls = 'ed ' + color + (e.style === 'dashed' ? ' dashed' : e.style === 'dotted' ? ' dotted' : '');
      const attrs = { class: cls, 'marker-end': e.arrow === false ? null : `url(#${id}-${color})`, 'marker-start': e.both ? `url(#${id}-${color})` : null };
      let mid;
      if (curve) {
        const cx = (p1[0] + p2[0]) / 2 + nx * curve, cy = (p1[1] + p2[1]) / 2 + ny * curve;
        s.appendChild(svg('path', Object.assign({ d: `M${p1[0]},${p1[1]} Q${cx},${cy} ${p2[0]},${p2[1]}` }, attrs)));
        mid = [(p1[0] + 2 * cx + p2[0]) / 4, (p1[1] + 2 * cy + p2[1]) / 4];
      } else {
        s.appendChild(svg('path', Object.assign({ d: `M${p1[0]},${p1[1]} L${p2[0]},${p2[1]}` }, attrs)));
        mid = [(p1[0] + p2[0]) / 2, (p1[1] + p2[1]) / 2];
      }
      if (e.label) labels.push({ t: e.label, x: mid[0] + (e.dx || 0), y: mid[1] + (e.dy || 0), color });
    });

    // nodes
    Object.values(nodes).forEach((n) => {
      const shape = n.shape || 'rect';
      const g = svg('g', { class: 'nd ' + colorOf(n.color, 'blue') + (shape === 'text' ? ' text' : '') + (n.dashed ? ' dashed' : '') });
      const x = n.cx - n.w / 2, y = n.cy - n.h / 2;
      if (shape === 'circle') g.appendChild(svg('ellipse', { cx: n.cx, cy: n.cy, rx: n.w / 2, ry: n.h / 2 }));
      else if (shape === 'db') {
        const ry = 8, rx = n.w / 2;
        g.appendChild(svg('path', { d: `M${x},${y + ry} A${rx},${ry} 0 0 1 ${x + n.w},${y + ry} L${x + n.w},${y + n.h - ry} A${rx},${ry} 0 0 1 ${x},${y + n.h - ry} Z` }));
        g.appendChild(svg('path', { d: `M${x},${y + ry} A${rx},${ry} 0 0 0 ${x + n.w},${y + ry}`, style: { fill: 'none' } }));
      } else if (shape !== 'text') g.appendChild(svg('rect', { x, y, width: n.w, height: n.h, rx: shape === 'round' ? n.h / 2 : 9 }));
      // text sizing
      const longest = Math.max(...n.lines.map((l) => l.length), 1);
      let fs = 13; const avail = n.w - (shape === 'round' ? 30 : 18);
      if (longest * fs * 0.56 > avail) fs = Math.max(9.5, Math.floor((avail / (longest * 0.56)) * 10) / 10);
      const total = n.lines.length + n.sublines.length;
      const lh = 16;
      const yOff = (shape === 'db' ? 4 : 0);
      const startY = n.cy + yOff - ((n.lines.length * lh + n.sublines.length * 14) / 2) + lh / 2;
      n.lines.forEach((ln, i) => { const t = svg('text', { x: n.cx, y: startY + i * lh, 'text-anchor': 'middle', 'dominant-baseline': 'central', class: 'svg-text' }); t.textContent = ln; t.style.fontSize = fs + 'px'; g.appendChild(t); });
      n.sublines.forEach((ln, i) => { const t = svg('text', { x: n.cx, y: startY + n.lines.length * lh + 2 + i * 14, 'text-anchor': 'middle', 'dominant-baseline': 'central', class: 'svg-sub' }); t.textContent = ln; g.appendChild(t); });
      s.appendChild(g);
    });

    // edge labels on top
    labels.forEach((l) => {
      const w = Math.max(...String(l.t).split('\n').map((x) => x.length)) * 6.2 + 10, lines = String(l.t).split('\n'), h = lines.length * 14 + 4;
      s.appendChild(svg('rect', { x: l.x - w / 2, y: l.y - h / 2, width: w, height: h, rx: 4, class: 'edge-bg', opacity: 0.92 }));
      lines.forEach((ln, i) => { const t = svg('text', { x: l.x, y: l.y + (i - (lines.length - 1) / 2) * 14, 'text-anchor': 'middle', 'dominant-baseline': 'central', class: 'edge-label' }); t.textContent = ln; s.appendChild(t); });
    });
    return figure(s, b);
  };

  function figure(node, b, extra) {
    const f = el('figure', { class: 'fig', style: { margin: 0 } }, el('div', { class: 'diagram' }, node));
    if (extra) f.appendChild(extra);
    if (b.cap) f.appendChild(el('figcaption', { class: 'cap', html: inline(b.cap) }));
    return f;
  }

  /* ---------- Sequence diagram ---------- */
  R.seq = (b) => {
    const id = 's' + (++uid);
    const actors = b.actors.map((a) => (typeof a === 'string' ? { name: a } : a));
    const idx = (x) => (typeof x === 'number' ? x : actors.findIndex((a) => a.name === x));
    const n = actors.length;
    const colW = b.colW || (n <= 2 ? 300 : n === 3 ? 230 : n === 4 ? 190 : n === 5 ? 165 : 145);
    const padX = 20, W = padX * 2 + n * colW;
    const X = (i) => padX + colW * i + colW / 2;
    const head = 46;
    const items = [];
    let y = head + 30;
    const dead = {};
    const steps = b.steps || [];
    steps.forEach((st) => {
      if (st.sep != null) { items.push({ type: 'sep', y: y + 8, st }); y += 38; }
      else if (st.note != null) {
        const lines = String(st.note).split('\n'); const h = lines.length * 15 + 14;
        items.push({ type: 'note', y, h, lines, st }); y += h + 16;
      } else if (st.crash != null) { const i = idx(st.crash); dead[i] = y + 4; items.push({ type: 'crash', y: y + 4, i, st }); y += 30; }
      else if (st.gap) { y += typeof st.gap === 'number' ? st.gap : 20; }
      else {
        const lines = String(st.label || '').split('\n');
        const self = idx(st.from) === idx(st.to);
        const extra = (lines.length - 1) * 14;
        const slant = st.slow ? 20 : 0;
        items.push({ type: self ? 'self' : 'msg', y: y + 14 + extra, lines, st, slant });
        y += (self ? 50 : 40) + extra + slant;
      }
    });
    const H = y + 20;
    const s = svg('svg', { viewBox: `0 0 ${W} ${H}`, width: W, role: 'img', class: 'seq' });
    s.style.minWidth = Math.min(W, 600) + 'px';
    const defs = svg('defs');
    COLORS.forEach((c) => defs.appendChild(svg('marker', { id: `${id}-${c}`, viewBox: '0 0 10 10', refX: 9, refY: 5, markerWidth: 8, markerHeight: 8, orient: 'auto', markerUnits: 'userSpaceOnUse' }, svg('path', { d: 'M0,1 L10,5 L0,9 z', class: 'mk ' + c }))));
    s.appendChild(defs);
    actors.forEach((a, i) => {
      s.appendChild(svg('line', { x1: X(i), x2: X(i), y1: head, y2: dead[i] != null ? dead[i] : H - 8, class: 'lifeline' + (dead[i] != null ? ' dead' : '') }));
      const lines = String(a.name).split('\n');
      const g = svg('g', { class: 'actor ' + colorOf(a.color, '') }, svg('rect', { x: X(i) - (colW - 36) / 2, y: 8, width: colW - 36, height: 34, rx: 9 }));
      lines.forEach((ln, k) => { const t = svg('text', { x: X(i), y: 25 + (k - (lines.length - 1) / 2) * 14, 'text-anchor': 'middle', 'dominant-baseline': 'central' }); t.textContent = ln; if (lines.length > 1) t.style.fontSize = '11.5px'; g.appendChild(t); });
      s.appendChild(g);
    });
    const stepGroups = [];
    items.forEach((it) => {
      const g = svg('g', { class: 'seq-step' });
      const st = it.st;
      if (it.type === 'sep') {
        const w = String(st.sep).length * 7 + 20;
        g.appendChild(svg('g', { class: 'sep' }, svg('line', { x1: 8, x2: W - 8, y1: it.y, y2: it.y }), svg('rect', { x: W / 2 - w / 2, y: it.y - 9, width: w, height: 18, rx: 4 })));
        const t = svg('text', { x: W / 2, y: it.y, 'text-anchor': 'middle', 'dominant-baseline': 'central' }); t.textContent = st.sep; g.lastChild.appendChild(t);
      } else if (it.type === 'note') {
        const over = (Array.isArray(st.over) ? st.over : [st.over == null ? 0 : st.over]).map(idx);
        const x1 = Math.min(...over), x2 = Math.max(...over);
        const mw = Math.max(...it.lines.map((l) => l.length)) * 6.3 + 20;
        const bw = Math.max((x2 - x1) * colW + 110, mw);
        const cx = (X(x1) + X(x2)) / 2;
        const ng = svg('g', { class: 'note ' + colorOf(st.color, '') }, svg('rect', { x: cx - bw / 2, y: it.y, width: bw, height: it.h, rx: 6 }));
        it.lines.forEach((ln, k) => { const t = svg('text', { x: cx, y: it.y + 7 + 7.5 + k * 15, 'text-anchor': 'middle', 'dominant-baseline': 'central' }); t.textContent = ln; ng.appendChild(t); });
        g.appendChild(ng);
      } else if (it.type === 'crash') {
        const t = svg('text', { x: X(it.i), y: it.y, 'text-anchor': 'middle', 'dominant-baseline': 'central' }); t.textContent = '✕';
        g.appendChild(svg('g', { class: 'crash' }, t));
        if (st.label) { const l = svg('text', { x: X(it.i) + 14, y: it.y, class: 'msg-label', 'dominant-baseline': 'central' }); l.textContent = st.label; g.appendChild(l); }
      } else if (it.type === 'self') {
        const i = idx(st.from), x = X(i), c = colorOf(st.color, 'gray');
        const left = i === n - 1 && n > 1; // rightmost actor: loop to the left so nothing is clipped
        const d = left ? -1 : 1;
        g.appendChild(svg('path', { d: `M${x},${it.y - 8} h${34 * d} v24 h${-32 * d}`, class: 'ed ' + c + (st.dashed ? ' dashed' : ''), 'marker-end': `url(#${id}-${c})` }));
        it.lines.forEach((ln, k) => { const t = svg('text', { x: x + 42 * d, y: it.y + 4 + (k - (it.lines.length - 1) / 2) * 14, class: 'msg-label', 'text-anchor': left ? 'end' : 'start', 'dominant-baseline': 'central' }); t.textContent = ln; g.appendChild(t); });
      } else {
        const a = idx(st.from), z = idx(st.to), c = colorOf(st.color, 'gray');
        const dir = z > a ? 1 : -1;
        const x1 = X(a) + dir * 3, x2 = (st.lost ? X(a) + (X(z) - X(a)) * 0.62 : X(z) - dir * 3);
        const y1 = it.y, y2 = it.y + it.slant;
        g.appendChild(svg('path', { d: `M${x1},${y1} L${x2},${y2}`, class: 'ed ' + c + (st.dashed ? ' dashed' : ''), 'marker-end': st.lost ? null : `url(#${id}-${c})` }));
        if (st.lost) { const t = svg('text', { x: x2 + 8 * dir, y: y2, 'text-anchor': 'middle', 'dominant-baseline': 'central', style: { fill: 'var(--c-red)', fontWeight: 800, fontSize: '16px' } }); t.textContent = '✕'; g.appendChild(t); }
        const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
        it.lines.forEach((ln, k) => {
          const t = svg('text', { x: mx, y: my - 9 - (it.lines.length - 1 - k) * 14, 'text-anchor': 'middle', class: 'msg-label' }); t.textContent = ln; g.appendChild(t);
        });
      }
      s.appendChild(g); stepGroups.push(g);
    });

    // step-through controls
    let shown = stepGroups.length;
    const stat = el('span', { class: 'stat' });
    const upd = () => { stepGroups.forEach((g, i) => g.classList.toggle('hidden', i >= shown)); stat.textContent = shown >= stepGroups.length ? 'all steps' : `step ${shown}/${stepGroups.length}`; };
    const stepBtn = el('button', { text: '▶ Step through', onclick: () => { if (shown >= stepGroups.length) shown = 0; shown++; upd(); stepBtn.textContent = shown >= stepGroups.length ? '↺ Replay' : '▶ Next step'; } });
    const allBtn = el('button', { text: 'Show all', onclick: () => { shown = stepGroups.length; upd(); stepBtn.textContent = '▶ Step through'; } });
    upd();
    return figure(s, b, el('div', { class: 'seq-ctl' }, stepBtn, stat, allBtn));
  };

  /* ---------- Interactive widget ---------- */
  R.widget = (b, ctx) => {
    const def = DDIA.widgets[b.name];
    const body = el('div', { class: 'widget-body' });
    const wrap = el('div', { class: 'widget' + (b.q ? ' qw' : '') },
      el('div', { class: 'widget-head' }, el('span', { class: 'wbadge', text: 'Interactive' }), el('span', { class: 'wtitle', text: (def && def.title) || b.title || b.name })),
      body);
    if (!def) { body.appendChild(el('div', { class: 'soon', text: `Visualization “${b.name}” is not loaded.` })); return wrap; }
    try {
      def.mount(body, DDIA.makeWidgetCtx(b.opts || {}, ctx));
    } catch (e) {
      DDIA.logError('widget:' + b.name, e);
      body.appendChild(el('div', { class: 'err-box', text: 'Widget error: ' + e.message }));
    }
    if (b.cap) wrap.appendChild(el('div', { class: 'widget-cap', html: inline(b.cap) }));
    return wrap;
  };

  DDIA.makeWidgetCtx = function (opts, pageCtx) {
    const cleanups = (pageCtx && pageCtx.cleanups) || [];
    return {
      opts, ui: DDIA.ui,
      onCleanup: (fn) => cleanups.push(fn),
      interval: (fn, ms) => { const h = setInterval(fn, ms); cleanups.push(() => clearInterval(h)); return h; },
      timeout: (fn, ms) => { const h = setTimeout(fn, ms); cleanups.push(() => clearTimeout(h)); return h; }
    };
  };

  /* ---------- driver ---------- */
  function renderBlock(b, ctx) {
    const fn = R[b.t];
    let node;
    try {
      if (!fn) throw new Error('unknown block type: ' + b.t);
      node = fn(b, ctx);
    } catch (e) {
      DDIA.logError('block:' + b.t, e);
      node = el('div', { class: 'err-box', text: 'Render error in block “' + b.t + '”: ' + e.message });
    }
    const cls = ['blk'];
    if (b.q) cls.push('q');
    if (b.t === 'details') cls.push('deeper-blk');
    if (b.t === 'widget') { node.classList.add('blk'); if (b.q) node.classList.add('q'); return node; }
    const wrap = el('div', { class: cls.join(' ') });
    wrap.appendChild(node);
    return wrap;
  }
  function renderBlocks(blocks, container, ctx) {
    (blocks || []).forEach((b) => container.appendChild(renderBlock(b, ctx)));
    return container;
  }
  DDIA.renderBlocks = renderBlocks;
  DDIA.renderBlock = renderBlock;
  DDIA.blockTypes = Object.keys(R);
})();
