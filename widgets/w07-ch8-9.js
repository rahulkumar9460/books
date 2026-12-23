/* widgets: lease-fencing, clocks, linearizable, lamport  (chapters 8 & 9) */
(function () {
  const { el, svg } = DDIA;
  const f1 = (n) => String(Math.round(n * 10) / 10);
  const f2 = (n) => n.toFixed(2);
  const halo = (t) => { t.style.paintOrder = 'stroke'; t.style.stroke = 'var(--bg)'; t.style.strokeWidth = '3px'; t.style.strokeLinejoin = 'round'; return t; };
  // w-pill has no teal variant, so build one from the theme variables
  const pill = (text, color) => { const p = DDIA.ui.pill(text, color === 'teal' ? '' : color); if (color === 'teal') Object.assign(p.style, { background: 'var(--c-teal-bg)', borderColor: 'var(--c-teal-line)', color: 'var(--c-teal)' }); return p; };

  /* ================================================================
     lease-fencing — process pauses & fencing tokens (Figures 8-4, 8-5)
     ================================================================ */
  // The lock service hands out leases and ever-increasing fencing tokens.
  class LockService {
    constructor() { this.token = 32; this.expires = -Infinity; this.leases = []; }
    acquire(now, len) {
      if (now < this.expires) return null;           // somebody still holds a valid lease
      const token = ++this.token;
      this.expires = now + len;
      this.leases.push({ from: now, to: now + len, token });
      return token;
    }
  }
  // The storage service. With fencing on it remembers the highest token it has processed and rejects lower ones.
  class Storage {
    constructor(fencing) { this.fencing = fencing; this.max = -1; this.file = []; }
    write(w) {
      w.maxBefore = this.max;
      w.stale = w.token < this.max;                   // would this write go back in token order?
      if (this.fencing && w.token < this.max) { w.ok = false; return false; }
      this.max = Math.max(this.max, w.token);
      this.file.push(w); w.ok = true; return true;
    }
  }
  function runLease(L, P, fencing) {
    const lock = new LockService(), store = new Storage(fencing);
    const tok1 = lock.acquire(0, L);
    let t2 = 4, tok2;                                 // client 2 polls the lock service once a second
    while ((tok2 = lock.acquire(t2, L)) === null) t2 += 1;
    const writes = [
      { who: 1, t: 3 + P, token: tok1, data: 'A' },   // C1 checked its lease at t=3, then paused for P seconds
      { who: 2, t: t2 + 2, token: tok2, data: 'B1' }, // C2 updates the file in two steps
      { who: 2, t: t2 + 4, token: tok2, data: 'B2' }
    ].sort((a, b) => a.t - b.t || b.who - a.who);
    writes.forEach((w) => store.write(w));
    return { L, P, fencing, lock, store, t2, tok1, tok2, writes, w1: writes.find((w) => w.who === 1) };
  }
  function leaseVerdict(r) {
    const { L, P, fencing, w1, t2, tok1, tok2, writes } = r;
    const wake = 3 + P;
    const head = `Client 1 checks its lease at t = 3 s (valid, ${L - 3} s left) and then ${P ? 'freezes for **' + f1(P) + ' s**' : 'does **not pause at all**'}. It wakes at t = **${f1(wake)} s** and writes with token ${tok1}. `;
    if (wake < L) return { kind: 'good', html: head + `That is *before* its lease runs out at t = ${L} s, so it really still holds the lock: no harm. Client 2 only gets the lock at t = ${t2} s. **A pause is only dangerous when it outlasts the lease** – drag the pause above ${L - 3} s.` };
    const c2first = writes.find((w) => w.who === 2).t;
    const note = `Meanwhile the lease expired at t = ${L} s, so the lock service gave **token ${tok2}** to client 2 at t = ${t2} s. Client 1 has no way to notice: its check happened *before* the pause. `;
    if (!w1.ok) return { kind: 'good', html: head + note + `The storage has already processed token ${w1.maxBefore}, so it **rejects the write with token ${tok1}** (${tok1} < ${w1.maxBefore}). The stale client is fenced off and the file stays intact. The check must live in the *storage*: a client can't be trusted to check itself.` };
    if (!w1.stale) return { kind: 'warn', html: head + note + `Its write lands at t = ${f1(wake)} s, *before* client 2 wrote anything, so ${fencing ? 'even the fencing check accepts it (token ' + tok1 + ' is still the highest seen)' : 'nothing is corrupted this time'}. Writes are still applied in token order and client 2 simply overwrites it afterwards. Make the pause a little longer to see the damage.` };
    const between = w1.t < writes.filter((w) => w.who === 2).slice(-1)[0].t;
    return { kind: 'bad', html: head + note + `Without fencing the storage accepts it: client 1's stale write ${between ? 'is **interleaved with client 2\'s two-step update** (B1, A, B2)' : '**overwrites client 2\'s finished data**'}. Two clients wrote "exclusively" at once: the file is corrupted and nobody got an error. Turn on **fencing tokens** and run again.` };
  }

  DDIA.widget('lease-fencing', {
    title: 'Process pauses & fencing tokens',
    mount(root, ctx) {
      const { ui } = ctx;
      const TMAX = 36, X0 = 104, X1 = 708, X = (t) => X0 + (t / TMAX) * (X1 - X0);
      const Y = { lock: 58, c1: 118, c2: 178, st: 248 };
      const S = { L: 10, P: 18, fencing: false, now: null, r: null };
      let timer = null;
      const stop = () => { if (timer) { clearInterval(timer); timer = null; } };

      const info = el('div', { class: 'w-row', style: { marginTop: '8px', marginBottom: '0' } });
      const sv = ui.canvas(720, 322); ui.markers(sv, 'lf');
      const g = svg('g'); sv.appendChild(g);
      const out = ui.out('');

      function bar(t0, t1, y, cls, labels) {
        const e = S.now == null ? t1 : Math.min(t1, S.now), x0 = X(t0), x1 = X(e);
        if (x1 - x0 < 1) return;
        g.appendChild(svg('rect', { x: x0, y: y - 11, width: x1 - x0, height: 22, rx: 5, class: cls }));
        const lab = (labels || []).find((s) => s && x1 - x0 > s.length * 6.3 + 10);
        if (lab) g.appendChild(ui.t((x0 + x1) / 2, y, lab, { anchor: 'middle', class: 'small bold' }));
      }
      function draw() {
        const r = S.r, now = S.now, vis = (t) => now == null || t <= now + 1e-9;
        g.replaceChildren();
        [['Lock service', Y.lock], ['Client 1', Y.c1], ['Client 2', Y.c2], ['Storage', Y.st]].forEach(([n, y]) => {
          g.appendChild(svg('rect', { x: X0 - 6, y: y - 25, width: X1 - X0 + 12, height: 50, rx: 8, style: { fill: 'var(--bg-soft)' } }));
          g.appendChild(ui.t(8, y, n, { class: 'bold' }));
        });
        // lease expiry marker
        const xe = X(r.L);
        g.appendChild(svg('line', { x1: xe, x2: xe, y1: 22, y2: 206, class: 's-red', 'stroke-width': 1.5, 'stroke-dasharray': '5 4' }));
        g.appendChild(ui.t(xe, 11, `lease #1 expires (t = ${r.L} s)`, { anchor: xe > 560 ? 'end' : 'middle', class: 'small bold t-red' }));
        // lock service: leases
        r.lock.leases.forEach((l, i) => { if (vis(l.from)) bar(l.from, Math.min(l.to, TMAX), Y.lock, i ? 'f-purple' : 'f-blue', [`C${i + 1}'s lease · token ${l.token}`, `token ${l.token}`]); });
        // client 1
        bar(0, 3, Y.c1, 'f-blue', null);
        if (vis(3)) g.appendChild(ui.t(X(3), Y.c1 + 20, 'lease check ✓', { anchor: 'start', class: 'small t-blue' }));
        if (r.P > 0) bar(3, 3 + r.P, Y.c1, 'f-amber', [`stop-the-world GC pause · ${f1(r.P)} s`, `GC pause · ${f1(r.P)} s`, `${f1(r.P)} s`]);
        // client 2
        bar(4, r.t2, Y.c2, 'f-gray', ['waiting for the lock…', 'waiting']);
        bar(r.t2, Math.min(2 * r.L, TMAX), Y.c2, 'f-purple', null);
        if (vis(r.t2 + 4)) g.appendChild(ui.t(X(r.t2 + 4) + 9, Y.c2 + 20, `holds the lock · token ${r.tok2}`, { class: 'small t-purple' }));
        // writes
        r.writes.forEach((w) => {
          if (!vis(w.t)) return;
          const cy = w.who === 1 ? Y.c1 : Y.c2, col = w.who === 1 ? 'blue' : 'purple', x = X(w.t);
          g.appendChild(svg('line', { x1: x, x2: x, y1: cy + 9, y2: Y.st - 13, class: 's-' + col, 'stroke-width': 1.6, 'marker-end': `url(#lf-${col})` }));
          g.appendChild(svg('circle', { cx: x, cy, r: 5.5, class: 'f-' + col }));
          g.appendChild(ui.t(x, cy - 19, w.data, { anchor: 'middle', class: 'small bold t-' + col }));
          const cls = !w.ok ? 'f-gray' : w.stale ? 'f-red' : 'f-green';
          g.appendChild(svg('circle', { cx: x, cy: Y.st - 2, r: 11, class: cls }));
          g.appendChild(ui.t(x, Y.st - 2, !w.ok ? '✗' : w.stale ? '!' : '✓', { anchor: 'middle', class: 'bold ' + (!w.ok ? 't-gray' : w.stale ? 't-red' : 't-green') }));
          g.appendChild(ui.t(x, Y.st + 20, '#' + w.token, { anchor: 'middle', class: 'small bold ' + (!w.ok ? 't-green' : w.stale ? 't-red' : 't-gray') }));
        });
        // axis + playhead
        g.appendChild(svg('line', { x1: X0, x2: X1, y1: 290, y2: 290, class: 's-gray', 'stroke-width': 1 }));
        for (let t = 0; t <= TMAX; t += 4) { g.appendChild(svg('line', { x1: X(t), x2: X(t), y1: 290, y2: 295, class: 's-gray' })); g.appendChild(ui.t(X(t), 306, String(t), { anchor: 'middle', class: 'small t-gray' })); }
        g.appendChild(ui.t(8, 306, 'time (s)', { class: 'small t-gray' }));
        if (now != null) g.appendChild(svg('line', { x1: X(now), x2: X(now), y1: 22, y2: 290, class: 's-blue', 'stroke-width': 1.5, opacity: 0.7 }));
        // storage state
        const done = r.writes.filter((w) => vis(w.t));
        const okw = done.filter((w) => w.ok), mx = okw.length ? Math.max(...okw.map((w) => w.token)) : null;
        info.replaceChildren(
          el('span', { class: 'w-note', html: 'Storage has seen highest token:' }), ui.pill(mx == null ? '—' : '#' + mx, 'blue'),
          el('span', { class: 'w-note', html: 'file contents (in applied order):' }),
          ...okw.map((w) => ui.pill(`${w.who === 1 ? 'C1' : 'C2'}:${w.data} #${w.token}`, w.stale ? 'red' : w.who === 1 ? 'blue' : 'purple')),
          ...(okw.length ? [] : [el('span', { class: 'w-note', text: '(nothing written yet)' })]),
          ...done.filter((w) => !w.ok).map((w) => ui.pill(`C${w.who}:${w.data} #${w.token} rejected`, 'gray')));
      }
      function recompute() { stop(); S.now = null; S.r = runLease(S.L, S.P, S.fencing); draw(); const v = leaseVerdict(S.r); out.set(v.html.replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/\*([^*]+)\*/g, '<i>$1</i>'), v.kind); }
      function run() {
        stop(); S.now = 0; S.r = runLease(S.L, S.P, S.fencing); out.set('Running the scenario…'); draw();
        timer = ctx.interval(() => { S.now += 0.4; if (S.now >= TMAX) { S.now = null; stop(); recompute(); } else draw(); }, 45);
      }

      const sL = ui.slider('Lease length', { min: 6, max: 20, step: 1, value: S.L, fmt: (v) => v + ' s', onInput: (v) => { S.L = v; recompute(); } });
      const sP = ui.slider('Client 1 GC pause', { min: 0, max: 30, step: 1, value: S.P, fmt: (v) => v + ' s', onInput: (v) => { S.P = v; recompute(); } });
      const sf = ui.seg([{ value: false, label: 'Storage accepts any write' }, { value: true, label: 'Fencing tokens checked' }], false, (v) => { S.fencing = v; recompute(); });
      const reset = () => { S.L = 10; S.P = 18; S.fencing = false; sL.set(10); sP.set(18); sf.set(false); recompute(); };
      root.append(
        el('p', { class: 'w-note', html: 'Client 1 grabs a lease, checks it is valid, then hits a <b>GC pause</b>. Drag the pause past the lease length, then switch on <b>fencing tokens</b> and run it again.' }),
        ui.row(sL.el, sP.el, sf.el),
        ui.row(ui.button('▶ Run scenario', run, 'primary'), ui.button('Pause 4 s (harmless)', () => { S.P = 4; sP.set(4); recompute(); }), ui.button('Pause 18 s (dangerous)', () => { S.P = 18; sP.set(18); recompute(); }), ui.button('Reset', reset)),
        ui.stage(sv), info, out.el,
        el('p', { class: 'w-note', style: { marginTop: '8px' }, html: '<b>#n</b> = fencing token attached to the write. Client 2 updates the file in two steps (B1, B2), so a stale write between them interleaves. With ZooKeeper, <code>zxid</code> or <code>cversion</code> can serve as the token.' }));
      recompute();
    }
  });

  /* ================================================================
     clocks — unreliable clocks & last-write-wins (Figure 8-3), TrueTime
     ================================================================ */
  const cmpVer = (a, b) => a[0] - b[0] || (a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0);
  const fmtUp = (s) => (s >= 7200 ? (s / 3600).toFixed(1) + ' h' : s >= 120 ? (s / 60).toFixed(1) + ' min' : s.toFixed(3) + ' s');
  // resolve the two causally ordered writes under the chosen clock; returns timestamps + winner (1 or 2)
  function resolveLWW(S) {
    if (S.mode === 'tod') {
      const t1 = 42000 + S.skewA, t2 = 42000 + S.gap + S.skewB;       // integer ms (time of day on each node)
      const win = t2 > t1 ? 2 : t2 < t1 ? 1 : 2;                      // tie → node-ID tiebreak (B > A)
      return { l1: (t1 / 1000).toFixed(3), l2: (t2 / 1000).toFixed(3), win, hA: `clock ${S.skewA >= 0 ? '+' : ''}${S.skewA} ms`, hB: `clock ${S.skewB >= 0 ? '+' : ''}${S.skewB} ms`, rule: 'higher timestamp wins', t1, t2 };
    }
    if (S.mode === 'logical') {
      const A = { c: 0 }, B = { c: 0 };
      A.c += 1; const v1 = [A.c, 'A'];                                 // write x=1 at node A
      B.c = Math.max(B.c, v1[0]) + 1; const v2 = [B.c, 'B'];           // client 2 read version v1, so node B jumps past it
      return { l1: `(${v1[0]},A)`, l2: `(${v2[0]},B)`, win: cmpVer(v2, v1) > 0 ? 2 : 1, hA: 'counter → 1', hB: 'counter → 2', rule: 'higher version wins' };
    }
    const u1 = S.up.A, u2 = S.up.B + S.gap / 1000;                      // monotonic: seconds since each machine booted
    return { l1: fmtUp(u1), l2: fmtUp(u2), win: u2 > u1 ? 2 : 1, hA: 'up ' + fmtUp(S.up.A), hB: 'up ' + fmtUp(S.up.B), rule: 'higher "timestamp" wins' };
  }

  DDIA.widget('clocks', {
    title: 'Unreliable clocks & last-write-wins',
    mount(root, ctx) {
      const { ui } = ctx;
      const S = { mode: 'tod', skewA: 4, skewB: 0, gap: 3, eps: 4, resync: 30, up: { A: 259200, B: 551 } };
      const CX = { A: 172, C: 390, B: 608 };
      const sv = ui.canvas(720, 300); ui.markers(sv, 'ck');
      const sv2 = ui.canvas(720, 122);
      const out = ui.out(''), ttOut = ui.out(''), drift = el('span', { class: 'w-note' });
      const modeSeg = ui.seg([{ value: 'tod', label: 'Time-of-day clock (LWW)' }, { value: 'logical', label: 'Logical clock / version' }, { value: 'mono', label: 'Monotonic clock' }], 'tod', (v) => { S.mode = v; render(); });
      const sA = ui.slider('Node A clock skew', { min: -50, max: 50, step: 1, value: S.skewA, fmt: (v) => (v > 0 ? '+' : '') + v + ' ms', onInput: (v) => { S.skewA = v; render(); } });
      const sB = ui.slider('Node B clock skew', { min: -50, max: 50, step: 1, value: S.skewB, fmt: (v) => (v > 0 ? '+' : '') + v + ' ms', onInput: (v) => { S.skewB = v; render(); } });
      const sG = ui.slider('Real gap between the writes', { min: 1, max: 50, step: 1, value: S.gap, fmt: (v) => v + ' ms', onInput: (v) => { S.gap = v; render(); } });
      const sE = ui.slider('Clock uncertainty ±ε', { min: 0, max: 15, step: 1, value: S.eps, fmt: (v) => '±' + v + ' ms', onInput: (v) => { S.eps = v; render(); } });
      const rebA = ui.button('Reboot node A', () => { S.up.A = 12; render(); });
      const rebB = ui.button('Reboot node B', () => { S.up.B = 12; render(); });
      const sel = ui.select('Resync interval', [{ value: 30, label: '30 s' }, { value: 300, label: '5 min' }, { value: 3600, label: '1 hour' }, { value: 86400, label: '1 day' }], 30, (v) => { S.resync = +v; render(); });
      const reset = () => { Object.assign(S, { mode: 'tod', skewA: 4, skewB: 0, gap: 3, eps: 4, resync: 30, up: { A: 259200, B: 551 } }); modeSeg.set('tod'); sA.set(4); sB.set(0); sG.set(3); sE.set(4); sel.set(30); render(); };

      function draw(r) {
        sv.querySelectorAll('.cl').forEach((n) => n.remove());
        const g = svg('g', { class: 'cl' }); sv.appendChild(g);
        const lost = r.win === 1 ? 2 : 0;   // only a causally-later write that gets dropped counts as lost
        const DELAY = 10, tmax = S.gap + DELAY + 4, ppm = Math.min(9, 150 / tmax), yT = (t) => 66 + t * ppm;
        // time axis (zooms with the gap so small gaps stay visible)
        g.appendChild(svg('line', { x1: 44, x2: 44, y1: 62, y2: yT(tmax), class: 's-gray' }));
        g.appendChild(ui.t(8, 50, 'true time (ms)', { class: 'small t-gray' }));
        const tstep = tmax <= 25 ? 5 : tmax <= 50 ? 10 : 20;
        for (let t = 0; t <= tmax; t += tstep) { g.appendChild(svg('line', { x1: 40, x2: 48, y1: yT(t), y2: yT(t), class: 's-gray' })); g.appendChild(ui.t(36, yT(t), String(t), { anchor: 'end', class: 'small t-gray' })); }
        // lifelines + headers
        [['A', 'Node A', 'blue', r.hA], ['C', 'Replica (gets both)', 'gray', ''], ['B', 'Node B', 'purple', r.hB]].forEach(([k, nm, col, sub]) => {
          g.appendChild(svg('line', { x1: CX[k], x2: CX[k], y1: 44, y2: 238, class: 's-gray', 'stroke-dasharray': '3 4', opacity: 0.6 }));
          g.appendChild(svg('rect', { x: CX[k] - 72, y: 6, width: 144, height: 34, rx: 8, class: 'f-' + col }));
          g.appendChild(ui.t(CX[k], 16, nm, { anchor: 'middle', class: 'bold' }));
          g.appendChild(ui.t(CX[k], 31, sub || 'receives & resolves', { anchor: 'middle', class: 'small mono' }));
        });
        const y1 = yT(0), y2 = yT(S.gap), ya = DELAY * ppm;
        [[1, 'A', 'blue', y1, 'write x=1', r.l1], [2, 'B', 'purple', y2, 'write x=2', r.l2]].forEach(([n, k, col, y, lab, ts]) => {
          const isLost = lost === n, x = CX[k];
          g.appendChild(svg('line', { x1: x, y1: y, x2: CX.C, y2: y + ya, class: 's-' + (isLost ? 'red' : col), 'stroke-width': 1.8, 'stroke-dasharray': isLost ? '5 4' : '', 'marker-end': `url(#ck-${isLost ? 'red' : col})` }));
          g.appendChild(svg('circle', { cx: x, cy: y, r: 6.5, class: 'f-' + col }));
          const left = k === 'A', tx = left ? x - 14 : x + 14, an = left ? 'end' : 'start';
          g.appendChild(halo(ui.t(tx, y - 7, lab, { anchor: an, class: 'small bold' })));
          g.appendChild(halo(ui.t(tx, y + 8, 'ts ' + ts, { anchor: an, class: 'small mono ' + (isLost ? 't-red' : '') })));
          if (isLost) g.appendChild(ui.t(CX.C + (left ? -20 : 20), y + ya, '✗', { anchor: 'middle', class: 'bold t-red' }));
        });
        const bad = r.win === 1, bw = 300, bx = CX.C - bw / 2;
        g.appendChild(svg('rect', { x: bx, y: 246, width: bw, height: 46, rx: 8, class: bad ? 'f-red' : 'f-green' }));
        g.appendChild(ui.t(CX.C, 259, `rule: ${r.rule}`, { anchor: 'middle', class: 'small' }));
        g.appendChild(ui.t(CX.C, 278, bad ? 'keeps x=1 · drops x=2 (the LATER write)' : S.mode === 'mono' ? 'keeps x=2 · right answer, by luck' : 'keeps x=2 · correct order', { anchor: 'middle', class: 'bold ' + (bad ? 't-red' : 't-green') }));
      }
      function drawTT() {
        sv2.replaceChildren();
        const e = S.eps, gap = S.gap, ov = gap - e < e;
        const lo = Math.min(-e - 5, -10), hi = Math.max(gap + e + 8, 20), span = hi - lo, X = (t) => 84 + ((t - lo) / span) * 620;
        const g = svg('g'); sv2.appendChild(g);
        if (ov) g.appendChild(svg('rect', { x: X(gap - e), y: 14, width: Math.max(2, X(e) - X(gap - e)), height: 66, class: 'f-amber', opacity: 0.75 }));
        [['write 1', 0, 34, 'blue'], ['write 2', gap, 72, 'purple']].forEach(([n, t, y, col]) => {
          g.appendChild(ui.t(8, y, n, { class: 'bold' }));
          g.appendChild(svg('rect', { x: X(t - e), y: y - 10, width: Math.max(3, X(t + e) - X(t - e)), height: 20, rx: 4, class: 'f-' + col }));
          g.appendChild(svg('circle', { cx: X(t), cy: y, r: 4, class: 'f-' + col, style: { fill: 'var(--text)' } }));
          g.appendChild(ui.t(X(t - e) - 6, y, `[${t - e}, ${t + e}]`, { anchor: 'end', class: 'small mono' }));
        });
        g.appendChild(svg('line', { x1: 84, x2: 704, y1: 94, y2: 94, class: 's-gray' }));
        const step = span <= 40 ? 5 : 10;
        for (let t = Math.ceil(lo / step) * step; t <= hi; t += step) { g.appendChild(svg('line', { x1: X(t), x2: X(t), y1: 94, y2: 99, class: 's-gray' })); g.appendChild(ui.t(X(t), 110, String(t), { anchor: 'middle', class: 'small t-gray' })); }
        g.appendChild(ui.t(8, 110, 'ms', { class: 'small t-gray' }));
      }
      function render() {
        const r = resolveLWW(S);
        draw(r); drawTT();
        rebA.disabled = S.mode !== 'mono'; rebB.disabled = S.mode !== 'mono';
        const d = S.skewA - S.skewB;
        if (S.mode === 'tod') {
          if (r.t1 === r.t2) out.set(`<b>Identical timestamps.</b> Both writes got ${r.l1}, so the database needs an extra tiebreaker (a node ID or a random number) and simply picks one: x=2 is kept here, but with a different tiebreaker it would be lost, even though it clearly happened later. Millisecond-resolution timestamps collide more often than you would think.`, 'warn');
          else if (r.win === 1) out.set(`<b>The later write was silently discarded.</b> Node A's clock runs ${d} ms ahead of B's, so x=1 got timestamp ${r.l1} and x=2 got ${r.l2} even though client 2 wrote x=2 <b>${S.gap} ms after</b> reading x=1. The replica keeps the highest timestamp, so x=2 vanishes without any error. LWW is only right when <b>gap &gt; skew difference</b> (here ${S.gap} &gt; ${d} is false).`, 'bad');
          else out.set(`Correct order <b>this time</b>: x=2 (${r.l2}) beats x=1 (${r.l1}), but only because the gap (${S.gap} ms) is bigger than the skew difference (${d} ms). Push Node A's skew above ${S.gap + S.skewB} ms, or shrink the gap, and the later write disappears. Even NTP only gets you tens of ms over the internet.`, 'warn');
        } else if (S.mode === 'logical') {
          out.set(`<b>Logical clocks follow causality, not time.</b> Client 2 read version ${r.l1}, so node B moved its counter to max(0, 1) + 1 = 2 and stamped x=2 with ${r.l2}, which is higher no matter how the sliders are set. Cost: the counters say nothing about wall-clock time, and truly concurrent writes still need a tie-break or siblings (version vectors).`, 'good');
        } else if (r.win === 1) out.set(`<b>Meaningless comparison.</b> A monotonic clock counts from an arbitrary point (usually boot) and only has meaning <i>on one machine</i>. Comparing node A's ${r.l1} of uptime with node B's ${r.l2} makes x=1 win just because A booted earlier. Try <b>Reboot node A</b>: the result flips for no good reason. Use monotonic clocks for <b>durations</b> (timeouts, response times), never for ordering across nodes.`, 'bad');
        else out.set(`x=2 won here, but only by luck of the boot times (${r.l1} vs ${r.l2}): the comparison itself is meaningless across machines. Press <b>Reboot node B</b> and it flips. A monotonic clock never jumps backwards, which makes it ideal for measuring <b>elapsed time on one node</b>, nothing else.`, 'warn');
        const ov = S.gap - S.eps < S.eps;
        ttOut.set(ov ? `<b>TrueTime-style intervals overlap</b> (gap ${S.gap} ms ≤ 2ε = ${2 * S.eps} ms): we cannot say which write came first. Spanner avoids the problem by <b>waiting out the uncertainty</b> (commit-wait) before a transaction becomes visible, so later intervals never overlap. Needs small ε: GPS/atomic clocks per datacenter give about 7 ms.` : `<b>Intervals don't overlap</b> (gap ${S.gap} ms > 2ε = ${2 * S.eps} ms): write 2 <b>definitely</b> happened after write 1, so timestamps can be trusted for ordering. Widen ε to see when we lose that certainty.`, ov ? 'warn' : 'good');
        const dr = 200e-6 * S.resync;
        drift.innerHTML = `Quartz drift of <b>200 ppm</b> (Google's assumption) × ${S.resync >= 3600 ? S.resync / 3600 + ' h' : S.resync >= 300 ? S.resync / 60 + ' min' : S.resync + ' s'} = up to <b>${dr < 1 ? Math.round(dr * 1000) + ' ms' : f1(dr) + ' s'}</b> of error before the next resync.`;
      }
      root.append(
        el('p', { class: 'w-note', html: 'Client 1 writes <code>x=1</code> via node A; client 2 <b>reads it</b> and then writes <code>x=2</code> via node B (causally later). Make the clocks disagree and see which write survives.' }),
        ui.row(modeSeg.el), ui.row(sA.el, sB.el, sG.el), ui.row(rebA, rebB, ui.button('Reset', reset)),
        ui.stage(sv), out.el,
        el('p', { class: 'w-note', style: { margin: '14px 0 6px' }, html: '<b>Part 2 – a clock reading is an interval, not a point.</b> Same two writes, each timestamp shown as [earliest, latest] like Google TrueTime.' }),
        ui.row(sE.el, sel.el, drift), ui.stage(sv2), ttOut.el);
      render();
    }
  });

  /* ================================================================
     linearizable — the World Cup final (Figures 9-1 … 9-3), CAP
     ================================================================ */
  const NEW = 'Germany won', OLD = 'no result yet';
  // Recency check on the recorded timeline: once a read returned NEW (or the write was acknowledged),
  // every operation that STARTS afterwards must also see NEW.
  function checkLinearizable(ops) {
    const done = ops.filter((o) => o.end != null && !o.err);
    const violations = [];
    done.filter((o) => o.kind === 'r' && o.ret === OLD).forEach((r) => {
      const before = done.filter((x) => x.end <= r.start && (x.kind === 'w' || (x.kind === 'r' && x.ret === NEW)));
      if (before.length) violations.push({ a: before.reduce((m, x) => (x.end > m.end ? x : m)), b: r });
    });
    return violations;
  }

  DDIA.widget('linearizable', {
    title: 'Linearizability: the World Cup final',
    mount(root, ctx) {
      const { ui } = ctx;
      const LAG1 = 0.4;
      let mode = 'eventual', lag2 = 2.5;
      let now, q, ops, rep, cut, spans, stalled, idleUntil, wrote;
      const X0 = 98, X1 = 708;
      const LY = { L: 38, R1: 66, R2: 94, Writer: 144, Alice: 180, Bob: 216 }, AX = 246;
      const sv = ui.canvas(720, 272); ui.markers(sv, 'lin');
      const g = svg('g'); sv.appendChild(g);
      const out = ui.out(''), log = ui.log(), clock = ui.pill('', 'gray'), netPill = ui.pill('', 'green');
      const val = (r) => (rep[r] != null ? NEW : OLD);
      const say = (t, kind) => log.add(`t=${f2(now)}  ${t}`, kind);
      const sched = (at, fn) => { q.push({ at, fn }); q.sort((a, b) => a.at - b.at); };
      const busy = () => q.length > 0 || now < idleUntil;
      const bump = (s) => { idleUntil = Math.max(idleUntil, now + s); };
      function advance(dt) { const tgt = now + dt; while (q.length && q[0].at <= tgt + 1e-9) { const a = q.shift(); now = Math.max(now, a.at); a.fn(); } now = tgt; }
      function reset() {
        now = 2; q = []; ops = []; rep = { L: null, R1: null, R2: null }; cut = false; spans = []; stalled = new Set(); idleUntil = 0; wrote = false;
        log.clear(); say(`every replica says “${OLD}”.`, 'dim'); paint(); refresh();
      }
      function deliver(r) { if (r === 'R2' && cut) { stalled.add(r); say('replication to replica 2 is blocked by the partition (queued)', 'warn'); } else { rep[r] = now; say(`${r === 'R1' ? 'replica 1' : 'replica 2'} applied the write`); } }
      function doWrite() {
        if (wrote) return; wrote = true; bump(2);
        const op = { kind: 'w', who: 'Writer', start: now, proc: null, end: null, ret: null };
        ops.push(op); say(`write “${NEW}” sent to the leader`);
        sched(now + 0.3, () => { rep.L = now; op.proc = now; say('leader applied the write (the value flips here)', 'good'); sched(now + LAG1, () => deliver('R1')); sched(now + lag2, () => deliver('R2')); });
        sched(now + 0.6, () => { op.end = now; op.ret = 'ok'; bump(1.2); say('write acknowledged to the writer'); refresh(); });
        paint(); refresh();
      }
      function doRead(who) {
        if (ops.length >= 14) return; bump(2);
        const r = who === 'Alice' ? 'R1' : 'R2', op = { kind: 'r', who, start: now, proc: null, end: null, ret: null, mode };
        ops.push(op);
        if (mode === 'eventual') {
          say(`${who} reads from ${r === 'R1' ? 'replica 1' : 'replica 2'} (local read)`);
          sched(now + 0.25, () => { op.proc = now; op.ret = val(r); });
          sched(now + 0.5, () => { op.end = now; bump(1.2); say(`${who} got “${op.ret}”`, op.ret === NEW ? 'good' : ''); refresh(); });
        } else if (r === 'R2' && cut) {
          say(`${who}'s replica must ask the leader, but the leader is unreachable…`, 'warn');
          sched(now + 2, () => { op.end = now; op.err = true; bump(1.2); say(`${who}'s read timed out: unavailable`, 'bad'); refresh(); });
        } else {
          say(`${who} reads via the leader`);
          sched(now + 0.5, () => { op.proc = now; op.ret = val('L'); });
          sched(now + 0.8, () => { op.end = now; bump(1.2); say(`${who} got “${op.ret}”`, op.ret === NEW ? 'good' : ''); refresh(); });
        }
        paint(); refresh();
      }
      function setCut(on) {
        if (on === cut) return; cut = on; bump(1.5);
        if (on) { spans.push({ from: now, to: null }); say('network partition: replica 2 is cut off from the leader', 'warn'); }
        else { spans.forEach((s) => { if (s.to == null) s.to = now; }); say('network healed', 'good'); stalled.forEach((r) => sched(now + 0.5, () => deliver(r))); stalled.clear(); }
        syncButtons(); paint(); refresh();
      }
      function scenario(instant) {
        reset(); log.clear(); say('replaying: final whistle → Alice refreshes → Bob refreshes after Alice has finished');
        doWrite(); sched(now + 0.9, () => doRead('Alice')); sched(now + 1.9, () => doRead('Bob'));
        if (instant) { let n = 0; while (q.length && n++ < 2000) advance(0.05); }
        paint(); refresh(); syncButtons();
      }

      /* ---------- drawing ---------- */
      function paint() {
        clock.textContent = `t = ${f1(now)} s`; bA.disabled = bB.disabled = ops.length >= 14;
        netPill.textContent = cut ? 'network: replica 2 cut off' : 'network: healthy'; netPill.className = 'w-pill ' + (cut ? 'red' : 'green');
        g.replaceChildren();
        const maxT = Math.max(10, Math.ceil(now + 1.5)), X = (t) => X0 + (t / maxT) * (X1 - X0);
        Object.entries({ Leader: LY.L, 'Replica 1': LY.R1, 'Replica 2': LY.R2, Writer: LY.Writer, 'Alice (R1)': LY.Alice, 'Bob (R2)': LY.Bob }).forEach(([n, y]) => {
          g.appendChild(svg('rect', { x: X0 - 4, y: y - 14, width: X1 - X0 + 8, height: 28, rx: 6, style: { fill: 'var(--bg-soft)' } }));
          g.appendChild(ui.t(8, y, n, { class: 'bold' }));
        });
        g.appendChild(ui.t(8, 14, 'value held by each replica', { class: 'small t-gray' }));
        g.appendChild(ui.t(8, 124, 'operations: request sent → response received', { class: 'small t-gray' }));
        // replica value lanes
        ['L', 'R1', 'R2'].forEach((r) => {
          const y = LY[r], a = rep[r];
          const seg = (t0, t1, cls, lab) => { const x0 = X(t0), x1 = X(t1); if (x1 - x0 < 1) return; g.appendChild(svg('rect', { x: x0, y: y - 9, width: x1 - x0, height: 18, rx: 4, class: cls })); if (x1 - x0 > lab.length * 6.3 + 8) g.appendChild(ui.t((x0 + x1) / 2, y, lab, { anchor: 'middle', class: 'small' })); };
          seg(0, a == null ? now : a, 'f-gray', OLD); if (a != null) seg(a, now, 'f-green', NEW);
        });
        spans.forEach((s) => { const x0 = X(s.from), x1 = X(s.to == null ? now : s.to); g.appendChild(svg('rect', { x: x0, y: LY.R2 - 14, width: Math.max(2, x1 - x0), height: 28, rx: 4, fill: 'none', class: 's-red', 'stroke-width': 1.8, 'stroke-dasharray': '4 3' })); });
        if (spans.length) g.appendChild(ui.t(X1, 124, 'red dashed box = network partition', { anchor: 'end', class: 'small bold t-red' }));
        if (rep.L != null) { const x = X(rep.L); g.appendChild(svg('line', { x1: x, x2: x, y1: 20, y2: AX, class: 's-green', 'stroke-dasharray': '3 4', opacity: 0.7 })); }
        const viol = checkLinearizable(ops), bad = new Set(viol.map((v) => v.b));
        ops.forEach((o) => {
          const y = LY[o.who], x0 = X(o.start), e = o.end == null ? now : o.end, x1 = Math.max(X(e), x0 + 3);
          const cls = o.err ? 'f-red' : o.end == null ? 'f-amber' : o.kind === 'w' ? 'f-blue' : bad.has(o) ? 'f-red' : o.ret === NEW ? 'f-green' : 'f-gray';
          g.appendChild(svg('rect', { x: x0, y: y - 9, width: x1 - x0, height: 18, rx: 4, class: cls, 'stroke-width': bad.has(o) ? 2.5 : 1.2, 'stroke-dasharray': o.end == null || o.err ? '4 3' : '' }));
          if (o.proc != null) g.appendChild(svg('line', { x1: X(o.proc), x2: X(o.proc), y1: y - 9, y2: y + 9, style: { stroke: 'var(--text)' }, 'stroke-width': 2 }));
          const txt = o.end == null ? 'in flight…' : o.err ? '✗ unavailable' : o.kind === 'w' ? `write(${NEW}) ok` : `read → ${o.ret}`;
          const w = txt.length * 6.3;
          if (o.err && x1 - x0 > w + 12) g.appendChild(ui.t((x0 + x1) / 2, y, txt, { anchor: 'middle', class: 'small bold t-red' }));
          else { const right = x1 + 6 + w < X1 + 6; g.appendChild(halo(ui.t(right ? x1 + 6 : x0 - 6, y, txt, { anchor: right ? 'start' : 'end', class: 'small bold ' + (bad.has(o) || o.err ? 't-red' : '') }))); }
        });
        viol.forEach((v) => {
          const x1 = X(v.a.end), x2 = X(v.b.start), y1 = LY[v.a.who] + 10, y2 = LY[v.b.who] - 10;
          g.appendChild(svg('line', { x1, x2, y1, y2, class: 's-red', 'stroke-width': 2, 'stroke-dasharray': '5 3', 'marker-end': 'url(#lin-red)' }));
        });
        // axis
        g.appendChild(svg('line', { x1: X0, x2: X1, y1: AX, y2: AX, class: 's-gray' }));
        const step = maxT > 20 ? 5 : maxT > 10 ? 2 : 1;
        for (let t = 0; t <= maxT; t += step) { g.appendChild(svg('line', { x1: X(t), x2: X(t), y1: AX, y2: AX + 4, class: 's-gray' })); g.appendChild(ui.t(X(t), AX + 15, String(t), { anchor: 'middle', class: 'small t-gray' })); }
        g.appendChild(ui.t(8, AX + 15, 'time (s)', { class: 'small t-gray' }));
        g.appendChild(svg('line', { x1: X(now), x2: X(now), y1: 20, y2: AX, class: 's-blue', 'stroke-width': 1.3, opacity: 0.6 }));
      }
      function refresh() {
        const v = checkLinearizable(ops), reads = ops.filter((o) => o.kind === 'r' && o.end != null && !o.err), unav = ops.filter((o) => o.err);
        const pend = ops.some((o) => o.end == null), fin = ops.filter((o) => o.end != null).sort((a, b) => a.end - b.end), last = fin[fin.length - 1];
        const full = ops.length >= 14 ? ' <i>(history is full: press Reset.)</i>' : '';
        if (v.length) {
          const { a, b } = v[0], first = a.kind === 'w' ? `The write was acknowledged at t = ${f2(a.end)}` : `${a.who}'s read returned “${NEW}” and finished at t = ${f2(a.end)}`;
          out.set(`<b>✗ Not linearizable.</b> ${first}, yet ${b.who}'s read started later (t = ${f2(b.start)}) and returned “${OLD}”. Once a value has been seen (or acknowledged), every later read must return it too: that is the <b>recency guarantee</b>. This is the Alice-and-Bob problem: Bob reads from a lagging replica.${full}`, 'bad');
        } else if (last && last.err) {
          out.set(`<b>Consistent, but unavailable.</b> ${last.who}'s replica could not reach the leader, so it refuses to answer instead of risking a stale value. This is the <b>CAP</b> trade-off: during a network partition a linearizable system gives up availability. Switch to eventual mode and try again: it answers, but may be stale.${full}`, 'warn');
        } else if (!ops.length) {
          out.set(mode === 'eventual' ? 'Eventual mode: reads are served by the <b>nearest replica</b>, which may lag. Press <b>Write</b>, then read as Alice and then as Bob.' : 'Linearizable mode: every read goes through the <b>leader</b> (one copy of the data). Press <b>Write</b>, then read as Alice and then as Bob.');
        } else if (pend) {
          out.set('Operations in flight… each bar runs from <b>request sent</b> to <b>response received</b>; the black tick is where it took effect.');
        } else if (reads.length < 2 || !reads.some((r) => r.ret === NEW)) {
          const lr = reads[reads.length - 1];
          out.set((lr ? `${lr.who} read “${lr.ret}”. ` : '') + (wrote ? 'Now read as Alice and as Bob (after Alice finishes). Reads that overlap the write may return either value.' : 'Press <b>Write</b> (the final whistle), then read from both replicas.') + full);
        } else {
          out.set((mode === 'lin' ? '<b>✓ Linearizable so far.</b> Every read goes through the leader, so once Alice has seen the result Bob cannot see an older value. The price: an extra network hop per read' + (unav.length ? ' (and during the partition one read was refused)' : ', and no answer if the leader is unreachable') + '.' : '<b>No violation this time</b>, but nothing guarantees it: replica 2 simply caught up in time. Raise replica 2\'s lag, or have Bob read right after Alice, and the recency check fires.') + full, 'good');
        }
      }
      /* ---------- controls ---------- */
      const mseg = ui.seg([{ value: 'eventual', label: 'Eventual (read nearest replica)' }, { value: 'lin', label: 'Linearizable (read via leader)' }], 'eventual', (v) => { mode = v; scenario(true); });
      const sLag = ui.slider('Replica 2 lag', { min: 0.5, max: 6, step: 0.5, value: lag2, fmt: (v) => v + ' s', onInput: (v) => { lag2 = v; } });
      const bW = ui.button('Write: Germany wins', doWrite, 'primary'), bA = ui.button('Alice reads (replica 1)', () => doRead('Alice')), bB = ui.button('Bob reads (replica 2)', () => doRead('Bob'));
      const bC = ui.button('Cut replica 2 off', () => setCut(!cut), 'danger');
      const syncButtons = () => { bW.disabled = wrote; bC.textContent = cut ? 'Heal network' : 'Cut replica 2 off'; };
      const onTick = () => { if (busy()) { advance(0.05); paint(); syncButtons(); } };
      ctx.interval(onTick, 50);
      [bW, bA, bB, bC].forEach((b) => b.addEventListener('click', syncButtons));
      root.append(
        el('p', { class: 'w-note', html: 'Pick a mode (it replays the final), or press <b>Reset</b> and play it yourself: <b>Write</b>, then read as <b>Alice</b>, then as <b>Bob</b>. Try <b>Cut replica 2 off</b> too.' }),
        ui.row(mseg.el, sLag.el), ui.row(bW, bA, bB, bC, ui.button('▶ Replay final', () => scenario(false)), ui.button('Reset', () => { reset(); syncButtons(); })),
        ui.row(clock, netPill),
        ui.stage(sv), out.el, log.el);
      scenario(true);
    }
  });

  /* ================================================================
     lamport — Lamport timestamps, total order, version vectors (Figure 9-8)
     ================================================================ */
  DDIA.widget('lamport', {
    title: 'Lamport timestamps & total order',
    mount(root, ctx) {
      const { ui } = ctx;
      const N = ['A', 'B', 'C'], COL = { A: 'blue', B: 'purple', C: 'teal' }, Y = { A: 44, B: 110, C: 176 }, MAXEV = 22;
      let st, showVV = false;
      const sv = ui.canvas(720, 222); ui.markers(sv, 'lp');
      const g = svg('g'); sv.appendChild(g);
      const out = ui.out(''), flight = el('div', { class: 'w-row' }), order = el('div', { class: 'w-row', style: { gap: '6px 4px' } }), stats = el('div', { class: 'w-note' }), claims = el('div');
      const tsOf = (e) => `(${e.c},${e.node})`, cmpTs = (a, b) => a.c - b.c || N.indexOf(a.node) - N.indexOf(b.node);
      const leq = (a, b) => N.every((k) => a[k] <= b[k]);
      const hb = (a, b) => a !== b && leq(a.vc, b.vc) && N.some((k) => a.vc[k] < b.vc[k]);

      function init() { st = { c: { A: 0, B: 0, C: 0 }, vc: { A: { A: 0, B: 0, C: 0 }, B: { A: 0, B: 0, C: 0 }, C: { A: 0, B: 0, C: 0 } }, events: [], msgs: [], hasClaim: false }; }
      function push(node, kind, extra) {
        const e = Object.assign({ id: st.events.length, node, kind, c: st.c[node], vc: Object.assign({}, st.vc[node]), letter: String.fromCharCode(97 + st.events.length) }, extra);
        st.events.push(e); return e;
      }
      function local(n, claim) {
        st.c[n] += 1; st.vc[n][n] += 1;                                   // rule: increment on every event
        const e = push(n, claim ? 'claim' : 'local', {});
        if (claim) st.hasClaim = true;
        return e;
      }
      function send(n, to) {
        st.c[n] += 1; st.vc[n][n] += 1;
        const e = push(n, 'send', { to });
        st.msgs.push({ id: st.msgs.length, from: n, to, c: st.c[n], vc: Object.assign({}, st.vc[n]), send: e, recv: null });
        return e;
      }
      function deliver(mid) {
        const m = st.msgs[mid]; if (!m || m.recv) return null;
        const before = st.c[m.to];
        st.c[m.to] = Math.max(before, m.c) + 1;                            // rule: max(local, received) + 1
        N.forEach((k) => { st.vc[m.to][k] = Math.max(st.vc[m.to][k], m.vc[k]); }); st.vc[m.to][m.to] += 1;
        const e = push(m.to, 'recv', { from: m.from, mc: m.c, mid });
        m.recv = e; e.before = before; return e;
      }
      const full = () => st.events.length >= MAXEV;

      function doLocal(n) { if (full()) return; const e = local(n); out.set(`Node ${n}: local event <b>${e.letter}</b>. Counter ${e.c - 1} → ${e.c}, timestamp <b>${tsOf(e)}</b>. Every event increments the counter.`); render(); }
      function doSend(n, to) { if (full()) return; const e = send(n, to); out.set(`Node ${n} sends a message to ${to}. Sending is an event, so ${n}'s counter becomes ${e.c} and the message carries <b>${tsOf(e)}</b>. It is now in flight: <b>click it</b> (the ✉ or the button) to deliver it, in any order you like.`); render(); }
      function doDeliver(mid) {
        if (full()) return; const m = st.msgs[mid]; if (!m || m.recv) return;
        const e = deliver(mid), jump = m.c > e.before;
        out.set(`Node ${m.to} receives ${tsOf(m.send)} while its counter is ${e.before}: new counter = max(${e.before}, ${m.c}) + 1 = <b>${e.c}</b> → <b>${tsOf(e)}</b>. ` + (jump ? `The counter <b>jumps forward</b> past the sender's, so the receive is ordered after the send: causality is preserved.` : `Its own counter was already ahead, so it only moves by one; the receive is still ordered after the send.`), jump ? 'good' : '');
        render();
      }
      function doClaim() {
        if (st.events.length > MAXEV - 2) return;
        const a = local('A', true), c = local('C', true), w = cmpTs(a, c) < 0 ? a : c;
        out.set(`Nodes A and C each received a request for username <b>“alice”</b> and neither knows about the other's request: A stamped <b>${tsOf(a)}</b>, C stamped <b>${tsOf(c)}</b>. The total order says <b>node ${w.node}</b> wins, but can node ${w.node} already <i>be sure</i>? See the panel below, then try to make it sure with message round trips (send A→B, deliver, send B→A, deliver…).`, 'warn');
        render();
      }

      function layout() { const n = st.events.length, dx = Math.min(48, (712 - 112) / Math.max(12, n + 1)); return (slot) => 112 + (slot + 0.5) * dx; }
      function render() {
        const X = layout(); g.replaceChildren();
        N.forEach((n) => {
          g.appendChild(svg('line', { x1: 100, x2: 712, y1: Y[n], y2: Y[n], class: 's-' + COL[n], opacity: 0.45, 'stroke-width': 2 }));
          g.appendChild(ui.t(8, Y[n] - 8, 'Node ' + n, { class: 'bold t-' + COL[n] }));
          g.appendChild(ui.t(8, Y[n] + 10, 'counter ' + st.c[n], { class: 'small mono' }));
        });
        st.msgs.forEach((m) => {
          const x1 = X(m.send.id), y1 = Y[m.from], y2 = Y[m.to];
          if (m.recv) { g.appendChild(svg('line', { x1, y1, x2: X(m.recv.id), y2, class: 's-' + COL[m.from], 'stroke-width': 1.8, 'marker-end': `url(#lp-${COL[m.from]})` })); return; }
          const x2 = X(st.events.length);
          g.appendChild(svg('line', { x1, y1, x2, y2, class: 's-amber', 'stroke-width': 1.8, 'stroke-dasharray': '5 4', 'marker-end': 'url(#lp-amber)' }));
          const gx = svg('g', { style: { cursor: 'pointer' }, onclick: () => doDeliver(m.id) }), mx = x1 + (x2 - x1) * 0.78, my = y1 + (y2 - y1) * 0.78;
          gx.appendChild(svg('circle', { cx: mx, cy: my, r: 11, class: 'f-amber' }));
          gx.appendChild(ui.t(mx, my + 1, '✉', { anchor: 'middle', class: 'bold' }));
          g.appendChild(gx);
        });
        st.events.forEach((e) => {
          const x = X(e.id), y = Y[e.node];
          g.appendChild(svg('circle', { cx: x, cy: y, r: 10, class: 'f-' + COL[e.node], 'stroke-width': e.kind === 'claim' ? 3.5 : 1.5 }));
          g.appendChild(ui.t(x, y + 0.5, e.kind === 'claim' ? '★' : e.letter, { anchor: 'middle', class: 'bold small' }));
          g.appendChild(halo(ui.t(x, y + 23, tsOf(e), { anchor: 'middle', class: 'small mono' })));
          if (showVV) g.appendChild(halo(ui.t(x, y + 35, `[${N.map((k) => e.vc[k]).join(',')}]`, { anchor: 'middle', class: 'small mono t-gray' })));
        });
        // in-flight chips
        const fl = st.msgs.filter((m) => !m.recv);
        flight.replaceChildren(el('span', { class: 'w-note', text: fl.length ? 'In flight (click to deliver):' : 'No messages in flight.' }), ...fl.map((m) => { const b = ui.button(`✉ ${m.from}→${m.to}  ${tsOf(m.send)}`, () => doDeliver(m.id)); b.disabled = full(); return b; }));
        // total order
        const ord = st.events.slice().sort(cmpTs);
        order.replaceChildren(el('span', { class: 'w-note', text: 'Total order by (counter, node):' }));
        ord.forEach((e, i) => {
          if (i) { const p = ord[i - 1], sep = !showVV ? '<' : hb(p, e) ? '→' : '∥'; order.appendChild(el('span', { class: 'w-note', title: showVV ? (sep === '→' ? 'causally ordered' : 'concurrent') : '', text: sep, style: { color: sep === '∥' ? 'var(--c-amber)' : '', fontWeight: 800, fontSize: '15px' } })); }
          order.appendChild(pill(`${e.kind === 'claim' ? '★' : e.letter} ${tsOf(e)}`, COL[e.node]));
        });
        // causality statistics (computed from version vectors)
        let caus = 0, conc = 0, wrong = 0;
        for (let i = 0; i < st.events.length; i++) for (let j = i + 1; j < st.events.length; j++) {
          const a = st.events[i], b = st.events[j];
          if (hb(a, b) || hb(b, a)) { caus++; const [x, y] = hb(a, b) ? [a, b] : [b, a]; if (cmpTs(x, y) >= 0) wrong++; } else conc++;
        }
        stats.innerHTML = `Event pairs: <b>${caus}</b> causally related, Lamport order agrees on ${caus - wrong} of them <b>${wrong ? '✗' : '✓'}</b>; <b>${conc}</b> concurrent, but Lamport still ranks them. ${showVV ? '<b>→</b> = causal, <b>∥</b> = concurrent (version vectors can tell).' : 'Turn on version vectors to see which neighbours are really concurrent.'}${full() ? ' <b>Event limit reached: press Reset.</b>' : ''}`;
        // username claims
        claims.replaceChildren();
        const cl = st.events.filter((e) => e.kind === 'claim');
        if (cl.length) {
          const win = cl.slice().sort(cmpTs)[0];
          claims.appendChild(el('div', { class: 'w-note', style: { marginTop: '8px' }, html: `<b>★ Username “alice” claims.</b> Lowest timestamp wins → <b>${tsOf(win)}</b> at node ${win.node}. But can each node decide <i>now</i>? It must have heard from every other node with a counter above its own claim:` }));
          cl.forEach((e) => {
            const miss = N.filter((k) => k !== e.node && !st.events.some((x) => x.node === e.node && x.kind === 'recv' && x.from === k && cmpTs({ c: x.mc, node: k }, e) > 0));
            claims.appendChild(el('div', { class: 'w-row', style: { marginBottom: '2px' } }, pill(`node ${e.node} ${tsOf(e)}`, COL[e.node]), miss.length ? ui.pill('✗ cannot decide yet', 'red') : ui.pill('✓ order is final', 'green'), el('span', { class: 'w-note', text: miss.length ? `no message with a higher timestamp from ${miss.join(' and ')} yet: a claim with a lower timestamp could still be out there` : 'it has heard a later timestamp from every other node' })));
          });
        }
        syncButtons();
      }
      const btns = [];
      const syncButtons = () => btns.forEach((b) => { b.disabled = full(); });
      const rows = N.map((n) => {
        const b1 = ui.button('Local event', () => doLocal(n)), bs = N.filter((k) => k !== n).map((k) => ui.button(`Send → ${k}`, () => doSend(n, k)));
        btns.push(b1, ...bs);
        return ui.row(pill('Node ' + n, COL[n]), b1, ...bs);
      });
      const vvT = ui.toggle('Show version vectors', false, (v) => { showVV = v; render(); });
      const bClaim = ui.button('★ Two nodes claim “alice” concurrently', doClaim);
      const resetAll = () => { init(); script(); };
      function script() {
        local('A'); local('B'); send('A', 'B'); deliver(0); local('C'); send('B', 'C');
        out.set('Preloaded: A sent B a message (B jumped from 1 to <b>3</b>), then B sent one to C which is still <b>in flight</b>. Deliver it (✉) and watch C jump from 1 to <b>5</b>. Or fire more events yourself.');
        render();
      }
      root.append(
        el('p', { class: 'w-note', html: 'Fire events on any node, send messages, then <b>click a ✉ to deliver it</b>. Each event gets a <b>(counter, node)</b> timestamp; the list at the bottom is the resulting <b>total order</b>.' }),
        ...rows, ui.row(vvT.el, bClaim, ui.button('Reset', resetAll)),
        ui.stage(sv), flight, out.el,
        order, stats, claims);
      btns.push(bClaim);
      init(); script();
    }
  });
})();
