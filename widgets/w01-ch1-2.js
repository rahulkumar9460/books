/* widgets: percentiles, fanout, doc-vs-rel, graph-traverse */
(function () {
  const { el, svg } = DDIA;

  /* ---------- shared formatting helpers ---------- */
  const fmtMs = (v) => (v < 10 ? v.toFixed(1) + ' ms' : v < 1000 ? Math.round(v) + ' ms' : (v / 1000).toFixed(2) + ' s');
  const fmtN = (n) => {
    const a = Math.abs(n);
    if (a >= 1e9) return +(n / 1e9).toPrecision(3) + 'B';
    if (a >= 1e6) return +(n / 1e6).toPrecision(3) + 'M';
    if (a >= 1e3) return +(n / 1e3).toPrecision(3) + 'k';
    return String(Math.round(n));
  };
  const clearNode = (n) => { while (n.firstChild) n.removeChild(n.firstChild); };
  const heading = (text) => el('div', { style: { fontWeight: '700', fontSize: '14px', margin: '16px 0 6px' }, text });
  const say = (o, md, kind) => o.set(DDIA.inline(md), kind);
  const intro = (md) => el('p', { class: 'w-note', style: { margin: '0 0 10px' }, html: DDIA.inline(md) });

  /* =====================================================================
     percentiles — mean vs percentiles, then tail-latency amplification
     ===================================================================== */
  DDIA.widget('percentiles', {
    title: 'Percentiles & tail-latency amplification',
    mount(root, ctx) {
      const { ui } = ctx;
      const N = 1000, CALL_REQS = 200, MAX_CALLS = 100;
      const D = { prob: 2, mult: 10, calls: 100, slow: 1 };
      const S = Object.assign({ sel: -1 }, D);

      // fixed random numbers => sliders move the *same* sample smoothly (a real simulation, not a formula)
      const rnd = DDIA.rng(2024);
      const Z = [], U = [], V = [];
      for (let i = 0; i < N; i++) {
        const a = Math.max(rnd(), 1e-9), b = rnd();
        Z.push(Math.sqrt(-2 * Math.log(a)) * Math.cos(2 * Math.PI * b)); // standard normal (Box-Muller)
        U.push(rnd()); V.push(rnd());
      }
      const CU = new Float32Array(CALL_REQS * MAX_CALLS);
      for (let i = 0; i < CU.length; i++) CU[i] = rnd();

      function stats() {
        const rows = Z.map((z, i) => {
          const out = U[i] < S.prob / 100;
          return { t: 80 * Math.exp(0.32 * z) * (out ? S.mult * (0.75 + 0.5 * V[i]) : 1), out }; // log-normal, median 80 ms
        });
        const sorted = rows.map((r) => r.t).sort((a, b) => a - b);
        const pct = (q) => sorted[Math.min(N - 1, Math.ceil(q * N) - 1)];
        const mean = sorted.reduce((a, b) => a + b, 0) / N;
        return { rows, mean, p50: pct(0.5), p95: pct(0.95), p99: pct(0.99), p999: pct(0.999), nOut: rows.filter((r) => r.out).length, aboveMean: sorted.filter((t) => t > mean).length };
      }

      /* ---- Part 1: histogram ---- */
      const W = 720, H = 258, X0 = 20, X1 = 700, BASE = 214, TOP = 96;
      const LO = Math.log10(20), BINS = 48, TICKS = [20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000, 50000];
      let HI = Math.log10(5000);
      const sx = (v) => X0 + ((Math.log10(Math.max(v, 1)) - LO) / (HI - LO)) * (X1 - X0);
      const hist = ui.canvas(W, H);
      const pills = el('div', { class: 'w-row', style: { marginTop: '8px', marginBottom: '0' } });
      const out1 = ui.out('');
      const pslow = ui.slider('slow outliers', { min: 0, max: 20, step: 0.5, value: D.prob, fmt: (v) => v + '%', onInput: (v) => { S.prob = v; renderHist(); } });
      const pmult = ui.slider('outlier multiplier', { min: 2, max: 50, step: 1, value: D.mult, fmt: (v) => '×' + v, onInput: (v) => { S.mult = v; renderHist(); } });

      function renderHist() {
        const st = stats();
        clearNode(hist);
        const need = Math.max(...st.rows.map((r) => r.t)) * 1.05;
        HI = Math.log10(TICKS.find((t) => t >= Math.max(need, 500)) || 50000);
        const bins = Array.from({ length: BINS }, () => [0, 0]); // [normal, outlier]
        st.rows.forEach((r) => {
          const b = ui.clamp(Math.floor(((Math.log10(r.t) - LO) / (HI - LO)) * BINS), 0, BINS - 1);
          bins[b][r.out ? 1 : 0]++;
        });
        const maxC = Math.max(1, ...bins.map((b) => b[0] + b[1]));
        const bw = (X1 - X0) / BINS, scale = (BASE - TOP) / maxC;
        hist.appendChild(svg('line', { x1: X0, x2: X1, y1: BASE, y2: BASE, class: 's-gray', 'stroke-width': 1 }));
        bins.forEach((b, i) => {
          const h0 = b[0] * scale, h1 = b[1] * scale;
          if (h0 > 0) hist.appendChild(svg('rect', { x: X0 + i * bw + 1, y: BASE - h0, width: bw - 2, height: h0, rx: 1.5, class: 'f-blue', style: { fill: 'var(--c-blue-line)', stroke: 'var(--c-blue)' } }));
          if (h1 > 0) hist.appendChild(svg('rect', { x: X0 + i * bw + 1, y: BASE - h0 - h1, width: bw - 2, height: h1, rx: 1.5, class: 'f-red', style: { fill: 'var(--c-red-line)', stroke: 'var(--c-red)' } }));
        });
        TICKS.filter((v) => Math.log10(v) <= HI + 1e-9).forEach((v) => {
          hist.appendChild(svg('line', { x1: sx(v), x2: sx(v), y1: BASE, y2: BASE + 4, class: 's-gray' }));
          hist.appendChild(ui.t(sx(v), BASE + 15, v >= 1000 ? v / 1000 + ' s' : v + ' ms', { anchor: 'middle', class: 'small t-gray' }));
        });
        hist.appendChild(ui.t(X1, H - 7, 'response time, log scale →', { anchor: 'end', class: 'small t-gray' }));
        hist.appendChild(ui.t(X0, H - 7, '■ normal requests', { class: 'small t-blue' }));
        hist.appendChild(ui.t(X0 + 120, H - 7, '■ slow outliers', { class: 'small t-red' }));
        const marks = [['mean', st.mean, 'purple', true], ['p50', st.p50, 'green'], ['p95', st.p95, 'amber'], ['p99', st.p99, 'red'], ['p99.9', st.p999, 'red']].sort((a, b) => a[1] - b[1]);
        marks.forEach(([name, v, c, dash], i) => {
          const x = sx(v), ly = 12 + i * 14, right = x > 560;
          hist.appendChild(svg('line', { x1: x, x2: x, y1: ly + 6, y2: BASE, class: 's-' + c, 'stroke-width': 2, 'stroke-dasharray': dash ? '5 3' : null }));
          hist.appendChild(ui.t(right ? x - 5 : x + 5, ly, name + ' ' + fmtMs(v), { anchor: right ? 'end' : 'start', class: 'small bold t-' + c }));
        });
        clearNode(pills);
        pills.append(ui.pill('mean ' + fmtMs(st.mean), 'purple'), ui.pill('p50 ' + fmtMs(st.p50), 'green'), ui.pill('p95 ' + fmtMs(st.p95), 'amber'), ui.pill('p99 ' + fmtMs(st.p99), 'red'), ui.pill('p99.9 ' + fmtMs(st.p999), 'red'),
          el('span', { class: 'w-note', text: `${st.nOut} of ${N} requests are slow outliers` }));
        const ratio = st.p99 / st.p50;
        if (S.prob === 0) say(out1, `No outliers: the mean (${fmtMs(st.mean)}) and median (${fmtMs(st.p50)}) agree and p99 is only **${ratio.toFixed(1)}×** the median. Now raise **slow outliers** and watch the red tail appear.`);
        else say(out1, `The **mean is ${fmtMs(st.mean)}**, yet **${Math.round((st.aboveMean / N) * 100)}%** of requests are slower than that, and 1 in 100 takes **${fmtMs(st.p99)}** or more (p99 = ${ratio.toFixed(1)}× the median). The mean doesn't say how many users actually saw a delay, so use *percentiles*: p50 is what a typical user sees, p95/p99/p99.9 are the *tail latencies* users remember.`, ratio > 3 ? 'warn' : '');
      }

      /* ---- Part 2: tail-latency amplification ---- */
      const GW = 720, COLS = 25, ROWS = 8, PITCH = 24, GX = (GW - COLS * PITCH + 4) / 2, GH = ROWS * PITCH + 78;
      const grid = ui.canvas(GW, GH);
      const bigNum = el('div', { style: { fontSize: '34px', fontWeight: '800', fontFamily: 'var(--mono)', lineHeight: '1.1', minWidth: '150px' } });
      const barFill = el('div', { style: { height: '100%', borderRadius: '99px', background: 'var(--c-red)', transition: 'width .25s' } });
      const bar = el('div', { style: { flex: '1 1 200px', height: '16px', borderRadius: '99px', background: 'var(--bg-soft)', border: '1px solid var(--border-strong)', overflow: 'hidden' } }, barFill);
      const sub = el('div', { class: 'w-note' });
      const out2 = ui.out('');
      const scalls = ui.slider('backend calls per user request', { min: 1, max: MAX_CALLS, step: 1, value: D.calls, fmt: (v) => v, onInput: (v) => { S.calls = v; renderGrid(); } });
      const sslow = ui.slider('slow calls', { min: 0.1, max: 10, step: 0.1, value: D.slow, fmt: (v) => v.toFixed(1) + '%', onInput: (v) => { S.slow = v; renderGrid(); } });

      const isSlowReq = (r) => { for (let c = 0; c < S.calls; c++) if (CU[r * MAX_CALLS + c] < S.slow / 100) return true; return false; };

      function renderGrid() {
        const p = S.slow / 100, theory = 1 - Math.pow(1 - p, S.calls);
        let nSlow = 0; const flags = [];
        for (let r = 0; r < CALL_REQS; r++) { const f = isSlowReq(r); flags.push(f); if (f) nSlow++; }
        if (S.sel < 0 || S.sel >= CALL_REQS) S.sel = Math.max(0, flags.indexOf(true));
        const pctT = theory * 100;
        bigNum.textContent = (pctT < 10 ? pctT.toFixed(1) : Math.round(pctT)) + '%';
        bigNum.style.color = theory >= 0.5 ? 'var(--c-red)' : theory >= 0.1 ? 'var(--c-amber)' : 'var(--c-green)';
        barFill.style.width = Math.max(1, pctT) + '%';
        sub.innerHTML = DDIA.inline(`P(user request is slow) = 1 − (1 − ${p})^${S.calls}  ·  simulated below: **${nSlow} of ${CALL_REQS}** requests`);
        clearNode(grid);
        flags.forEach((f, i) => {
          const x = GX + (i % COLS) * PITCH, y = 4 + Math.floor(i / COLS) * PITCH;
          const rect = svg('rect', { x, y, width: PITCH - 4, height: PITCH - 4, rx: 4, class: f ? 'f-red' : 'f-green', style: { cursor: 'pointer' }, 'stroke-width': i === S.sel ? 3 : 1, role: 'button', 'aria-label': 'inspect request ' + (i + 1) });
          if (i === S.sel) rect.style.stroke = 'var(--text)';
          rect.addEventListener('click', () => { S.sel = i; renderGrid(); });
          grid.appendChild(rect);
        });
        const sy = ROWS * PITCH + 24;
        grid.appendChild(ui.t(GX, sy - 12, `Request #${S.sel + 1} fans out to ${S.calls} backend call${S.calls > 1 ? 's' : ''} (click any square above to inspect another):`, { class: 'small t-soft' }));
        const pw = Math.min(18, 700 / S.calls), x0 = (GW - pw * S.calls) / 2;
        let hits = 0;
        for (let c = 0; c < S.calls; c++) {
          const slow = CU[S.sel * MAX_CALLS + c] < p; if (slow) hits++;
          grid.appendChild(svg('rect', { x: x0 + c * pw + 0.5, y: sy, width: Math.max(1, pw - 1), height: 22, rx: pw > 6 ? 2 : 0, class: slow ? 'f-red' : 'f-gray' }));
        }
        grid.appendChild(ui.t(GW / 2, sy + 36, hits ? `${hits} slow call${hits > 1 ? 's' : ''} → this user request must wait for the slowest one` : 'all calls were fast → this user request is fast', { anchor: 'middle', class: 'small bold ' + (hits ? 't-red' : 't-green') }));
        const msg = S.calls === 1
          ? `With a single call, **${S.slow}%** of user requests are slow, exactly the per-call rate. Now raise the number of backend calls.`
          : `Even if each call is slow only **${S.slow}%** of the time, a user request that waits for **${S.calls}** calls hits at least one slow call **${pctT.toFixed(1)}%** of the time. One slow call makes the whole request slow, even when calls run in parallel. This is *tail latency amplification*.`;
        say(out2, S.calls === 100 && S.slow === 1 ? msg + ' (The classic case: with 100 backend calls, **63%** of user requests hit at least one p99 call.)' : msg, theory >= 0.5 ? 'bad' : theory >= 0.1 ? 'warn' : '');
      }

      function reset() { pslow.set(D.prob); pmult.set(D.mult); scalls.set(D.calls); sslow.set(D.slow); Object.assign(S, D, { sel: -1 }); renderHist(); renderGrid(); }

      root.append(
        intro('Drag **slow outliers** to fatten the tail of the histogram and compare the mean with p50/p95/p99/p99.9. Then, below, raise the **backend calls** per request.'),
        ui.row(pslow.el, pmult.el, ui.button('Reset', reset)),
        ui.stage(hist), pills, out1.el,
        heading('Tail-latency amplification: one user request, many backend calls'),
        ui.row(scalls.el, sslow.el, ui.button('1 call', () => { scalls.set(1); S.calls = 1; renderGrid(); }), ui.button('10', () => { scalls.set(10); S.calls = 10; renderGrid(); }), ui.button('100 calls, 1% slow', () => { scalls.set(100); sslow.set(1); S.calls = 100; S.slow = 1; renderGrid(); }, 'primary')),
        el('div', { class: 'w-row', style: { alignItems: 'center', gap: '14px', marginBottom: '6px' } }, bigNum, bar),
        sub, el('div', { style: { height: '8px' } }),
        ui.stage(grid), out2.el
      );
      renderHist(); renderGrid();
    }
  });

  /* =====================================================================
     fanout — Twitter home timelines: fan-out on read vs on write vs hybrid
     ===================================================================== */
  DDIA.widget('fanout', {
    title: 'Twitter timelines: fan-out on read vs write',
    mount(root, ctx) {
      const { ui } = ctx;
      const D = { F: 75, tw: 4600, rd: 300000, celeb: false, rate: 1 };
      const S = Object.assign({}, D);
      const CELEB = 30e6, CAP = 1e6, K = 2, DEADLINE = 5; // followers of a celebrity; assumed cache-write capacity (writes/s); celebs followed per reader; Twitter's 5 s goal

      // pure cost model: operations per second (one row insert / one lookup = 1 op)
      function model() {
        const cr = S.celeb ? S.rate / 60 : 0;                    // celebrity tweets per second
        const a = { w: S.tw + cr, r: S.rd * S.F, t: 1 / CAP };    // 1: insert once; each read looks up all F people you follow
        const b = { w: S.tw * S.F + cr * CELEB, r: S.rd, t: (S.celeb ? CELEB : S.F) / CAP };            // 2: insert into every follower's cache; read = 1 cache lookup
        const c = { w: S.tw * S.F + cr, r: S.rd * (1 + (S.celeb ? K : 0)), t: (S.celeb ? 1 : S.F) / CAP }; // hybrid: celebs are merged in at read time
        [a, b, c].forEach((x) => { x.total = x.w + x.r; });
        return [a, b, c];
      }

      const W = 720, RH = 130;
      const cv = ui.canvas(W, RH * 3 + 20); ui.markers(cv, 'fo');
      const cv2 = ui.canvas(W, 148);
      const out = ui.out('');
      const sF = ui.slider('avg followers', { min: 1, max: 500, step: 1, value: D.F, fmt: (v) => v, onInput: (v) => { S.F = v; render(); } });
      const sT = ui.slider('tweets/sec', { min: 500, max: 12000, step: 100, value: D.tw, fmt: fmtN, onInput: (v) => { S.tw = v; render(); } });
      const sR = ui.slider('timeline reads/sec', { min: 10000, max: 600000, step: 10000, value: D.rd, fmt: fmtN, onInput: (v) => { S.rd = v; render(); } });
      const tC = ui.toggle('a celebrity with 30M followers tweets', D.celeb, (v) => { S.celeb = v; render(); });
      const sC = ui.slider('celebrity tweets/min', { min: 1, max: 60, step: 1, value: D.rate, fmt: (v) => v, onInput: (v) => { S.rate = v; render(); } });

      const T = (x, y, s, o) => cv.appendChild(ui.t(x, y, s, o));
      const box = (g, x, y, w, h, cls, label, tcls, dash) => {
        g.appendChild(svg('rect', { x, y, width: w, height: h, rx: 5, class: cls, 'stroke-dasharray': dash ? '4 3' : null }));
        if (label) g.appendChild(ui.t(x + w / 2, y + h / 2, label, { anchor: 'middle', class: 'small ' + (tcls || '') }));
      };
      const arrow = (g, x1, y1, x2, y2, color, dash) => g.appendChild(svg('line', { x1, y1, x2, y2, class: 's-' + color, 'stroke-width': 1.4, 'stroke-dasharray': dash ? '4 3' : null, 'marker-end': `url(#fo-${color})` }));

      function drawRow(i, d, info) {
        const y0 = 4 + i * RH, cy = y0 + 66, g = svg('g');
        cv.appendChild(g);
        g.appendChild(svg('rect', { x: 2, y: y0, width: W - 4, height: RH - 6, rx: 8, style: { fill: 'var(--bg-soft)', stroke: info.best ? 'var(--c-green-line)' : 'var(--border)' } }));
        g.appendChild(ui.t(14, y0 + 15, info.name, { class: 'bold' }));
        g.appendChild(ui.t(14 + info.name.length * 7.6 + 8, y0 + 15, info.desc, { class: 'small t-gray' }));
        const bd = info.badge;
        g.appendChild(ui.t(W - 14, y0 + 15, fmtN(d.total) + ' ops/s' + (bd ? '   ' + bd[0] : ''), { anchor: 'end', class: 'bold ' + (bd ? bd[1] : 't-main') }));
        g.appendChild(ui.t(14, y0 + 33, 'WRITE path', { class: 'small t-gray' }));
        g.appendChild(ui.t(380, y0 + 33, 'READ path', { class: 'small t-gray' }));
        const n = Math.min(4, Math.max(1, Math.round(S.F))), th = 9, gap = 4, top = cy - (n * (th + gap) - gap) / 2;
        // WRITE path
        box(g, 14, cy - 14, 80, 28, 'f-blue', 'post tweet', 't-blue');
        if (info.kind === 'read') {
          box(g, 170, cy - 14, 100, 28, 'f-gray', 'tweets table', 't-soft');
          arrow(g, 96, cy, 168, cy, 'blue');
          g.appendChild(ui.t(282, cy, '1 insert', { class: 'small bold t-main' }));
        } else {
          for (let k = 0; k < n; k++) { box(g, 170, top + k * (th + gap), 80, th, 'f-green'); arrow(g, 96, cy, 168, top + k * (th + gap) + th / 2, 'blue'); }
          g.appendChild(ui.t(260, cy - 9, `× ${fmtN(S.F)} inserts`, { class: 'small bold t-main' }));
          g.appendChild(ui.t(260, cy + 5, 'into caches', { class: 'small t-gray' }));
          if (S.celeb) g.appendChild(info.kind === 'hybrid' ? ui.t(260, cy + 24, 'celeb: 1 insert', { class: 'small bold t-purple' }) : ui.t(260, cy + 24, 'celeb: 30M inserts!', { class: 'small bold t-red' }));
        }
        // READ path
        box(g, 612, cy - 14, 88, 28, 'f-teal', 'read timeline', 't-teal');
        if (info.kind === 'read') {
          for (let k = 0; k < n; k++) { box(g, 380, top + k * (th + gap), 100, th, 'f-gray'); arrow(g, 482, top + k * (th + gap) + th / 2, 610, cy, 'teal'); }
          g.appendChild(ui.t(656, cy + 28, `${fmtN(S.F)} lookups + merge`, { anchor: 'middle', class: 'small bold t-main' }));
        } else {
          const extra = info.kind === 'hybrid' && S.celeb;
          box(g, 380, cy - 14, 130, 28, 'f-green', 'home timeline cache', 't-green');
          arrow(g, 512, cy, 610, cy, 'teal');
          if (extra) for (let k = 0; k < K; k++) { box(g, 380 + k * 68, cy + 19, 62, 12, 'f-purple', 'celeb', 't-purple', true); arrow(g, 380 + k * 68 + 62, cy + 25, 610, cy + 10, 'purple', true); }
          g.appendChild(ui.t(656, cy + 28, extra ? `${K + 1} lookups + merge` : '1 cache read', { anchor: 'middle', class: 'small bold t-main' }));
        }
        // cost bar: writes (amber) + reads (blue), common scale across rows
        const by = y0 + RH - 22, bw = 500, ww = (d.w / info.max) * bw, rw = (d.r / info.max) * bw;
        g.appendChild(svg('rect', { x: 14, y: by, width: Math.max(ww, 1), height: 10, rx: 2, style: { fill: 'var(--c-amber)' } }));
        g.appendChild(svg('rect', { x: 14 + ww, y: by, width: Math.max(rw, 1), height: 10, rx: 2, style: { fill: 'var(--c-blue)' } }));
        g.appendChild(ui.t(530, by + 5, `writes ${fmtN(d.w)} + reads ${fmtN(d.r)}`, { class: 'small t-soft' }));
      }

      function render() {
        const [a, b, c] = model();
        const max = Math.max(a.total, b.total, c.total, 1);
        const fmtT = (x) => (x >= 1 ? x.toFixed(1) + ' s' : x >= 1e-3 ? (x * 1e3).toFixed(x < 0.01 ? 1 : 0) + ' ms' : Math.max(x * 1e6, 1).toFixed(0) + ' µs');
        clearNode(cv); ui.markers(cv, 'fo');
        const best = a.total < b.total ? 0 : 1;
        const rows = [
          [a, { name: '1  Fan-out on read', desc: '- merge at read time', kind: 'read', best: best === 0 && !S.celeb, badge: best === 0 && !S.celeb ? ['✓ cheapest', 't-green'] : null }],
          [b, { name: '2  Fan-out on write', desc: '- precompute timelines', kind: 'write', best: best === 1 && !S.celeb, badge: best === 1 && !S.celeb ? ['✓ cheapest', 't-green'] : S.celeb && b.t > DEADLINE ? ['✗ ' + fmtT(b.t) + ' burst', 't-red'] : null }],
          [c, { name: '3  Hybrid', desc: '- celebrities merged at read', kind: 'hybrid', best: S.celeb, badge: S.celeb ? ['✓ no burst', 't-green'] : null }]
        ];
        rows.forEach(([d, info], i) => drawRow(i, d, Object.assign(info, { max })));
        const ly = RH * 3 + 10;
        cv.append(svg('rect', { x: 14, y: ly - 5, width: 10, height: 10, rx: 2, style: { fill: 'var(--c-amber)' } }), ui.t(30, ly, 'writes/sec', { class: 'small t-soft' }),
          svg('rect', { x: 110, y: ly - 5, width: 10, height: 10, rx: 2, style: { fill: 'var(--c-blue)' } }), ui.t(126, ly, 'timeline reads/sec', { class: 'small t-soft' }),
          ui.t(260, ly, 'bars share one scale · 1 op = one row insert or lookup', { class: 'small t-gray' }));

        // delivery-time panel
        clearNode(cv2);
        const tmax = Math.max(a.t, b.t, c.t), scale = Math.max(DEADLINE * 1.25, tmax * 1.08), bx0 = 230, bx1 = 640, sx = (s) => bx0 + (s / scale) * (bx1 - bx0);
        cv2.appendChild(ui.t(12, 14, `Time to deliver ONE ${S.celeb ? 'celebrity tweet (30M followers)' : `tweet (${fmtN(S.F)} followers)`} to every timeline`, { class: 'bold' }));
        [['1 Fan-out on read', a, 'blue'], ['2 Fan-out on write', b, 'blue'], ['3 Hybrid', c, 'blue']].forEach(([nm, d, col], i) => {
          const y = 36 + i * 28, miss = d.t > DEADLINE;
          cv2.appendChild(ui.t(12, y + 8, nm, { class: 'small bold' }));
          cv2.appendChild(svg('rect', { x: bx0, y, width: bx1 - bx0, height: 16, rx: 4, class: 'f-gray', style: { fill: 'var(--bg-soft)', stroke: 'var(--border)' } }));
          cv2.appendChild(svg('rect', { x: bx0, y, width: Math.max(2, sx(d.t) - bx0), height: 16, rx: 4, style: { fill: miss ? 'var(--c-red)' : 'var(--c-green)' } }));
          cv2.appendChild(ui.t(bx1 + 8, y + 8, fmtT(d.t) + (miss ? '  ✗' : ''), { class: 'small bold ' + (miss ? 't-red' : 't-green') }));
        });
        cv2.appendChild(svg('line', { x1: sx(DEADLINE), x2: sx(DEADLINE), y1: 28, y2: 122, class: 's-red', 'stroke-width': 1.6, 'stroke-dasharray': '5 3' }));
        cv2.appendChild(ui.t(sx(DEADLINE), 135, `${DEADLINE} s target`, { anchor: 'middle', class: 'small bold t-red' }));
        cv2.appendChild(ui.t(12, 135, `assumes ${fmtN(CAP)} cache writes/s`, { class: 'small t-gray' }));
        sC.el.style.opacity = S.celeb ? 1 : 0.45; sC.el.querySelector('input').disabled = !S.celeb;

        // explanation
        const ratio = Math.max(a.total, b.total) / Math.min(a.total, b.total);
        let msg, kind = '';
        if (S.celeb) {
          msg = `A celebrity tweet is fanned out to **30 million** caches: **${fmtT(b.t)}** at ${fmtN(CAP)} writes/s, versus Twitter's ${DEADLINE} s goal, and everyone else's tweets queue behind it. The **hybrid** skips fan-out for celebrities and merges their tweets in at read time (like approach 1): **${fmtN(c.total)}** vs **${fmtN(b.total)}** ops/s in total, but a steady load with **no 30M-write burst**. You pay a few extra lookups per read to avoid it.`;
          kind = b.t > DEADLINE ? 'bad' : 'warn';
          if (b.t <= DEADLINE) msg += ' (Raise the celebrity rate: at this load the burst is still survivable.)';
        } else if (b.total < a.total) {
          msg = `Fan-out on write wins: **${fmtN(b.total)}** vs **${fmtN(a.total)}** ops/s (**${ratio.toFixed(0)}×** cheaper). Reads (${fmtN(S.rd)}/s) outnumber tweets (${fmtN(S.tw)}/s) **${(S.rd / S.tw).toFixed(0)}:1**, so it pays to do more work at write time and make each read a single cache lookup. This is why Twitter switched from approach 1 to 2.`;
          kind = 'good';
        } else if (a.total < b.total) {
          msg = `Fan-out on read wins here: **${fmtN(a.total)}** vs **${fmtN(b.total)}** ops/s. Timeline reads (${fmtN(S.rd)}/s) don't outnumber tweets (${fmtN(S.tw)}/s), so precomputing a copy for each of ${fmtN(S.F)} followers is wasted work. The break-even is simply reads/sec = tweets/sec.`;
          kind = 'warn';
        } else msg = 'Tie: with **1** follower, both approaches do the same work. Increase followers to see the fan-out cost.';
        if (!S.celeb) msg += ' Now tick the **celebrity** box: the *average* hides users with 30M+ followers.';
        say(out, msg, kind);
      }

      function reset() { sF.set(D.F); sT.set(D.tw); sR.set(D.rd); tC.set(D.celeb); sC.set(D.rate); Object.assign(S, D); render(); }
      root.append(
        intro('Move the **load parameters** (book defaults: ~75 followers, 4.6k tweets/s, 300k reads/s), then tick the **celebrity** box to see why Twitter ended up with a hybrid.'),
        ui.row(sF.el, sT.el, sR.el),
        ui.row(tC.el, sC.el, ui.button('Peak: 12k tweets/s', () => { sT.set(12000); S.tw = 12000; render(); }), ui.button('Reset', reset)),
        ui.stage(cv), el('div', { style: { height: '8px' } }), ui.stage(cv2), out.el
      );
      render();
    }
  });

  /* =====================================================================
     doc-vs-rel — object-relational mismatch & many-to-many (Bill Gates résumé)
     ===================================================================== */
  DDIA.widget('doc-vs-rel', {
    title: 'Relational vs document model: one résumé, two shapes',
    mount(root, ctx) {
      const { ui } = ctx;
      const REG = [['us:91', 'Greater Seattle Area'], ['us:31', 'San Francisco Bay Area'], ['gb:12', 'Greater London']];
      const ORG0 = [[1, 'Microsoft'], [2, 'Bill & Melinda Gates Foundation'], [3, 'Apple']];
      const USR = [[251, 'Bill', 'Gates', 'us:91'], [252, 'Ada', 'Chen', 'us:91'], [253, 'Raj', 'Mehta', 'us:31'], [254, 'Lena', 'Voss', 'us:31'], [255, 'Omar', 'Haddad', 'gb:12'], [256, 'Sofia', 'Rossi', 'gb:12']];
      const POS = [[1, 251, 'Co-chair', 2], [2, 251, 'Co-founder, Chairman', 1], [3, 252, 'Software Engineer', 1], [4, 253, 'Engineering Manager', 1], [5, 254, 'Product Designer', 3], [6, 255, 'Intern', 3], [7, 255, 'Program Manager', 1], [8, 256, 'Grants Lead', 2]];
      const EDU = [[1, 251, 'Harvard University', 1973, 1975], [2, 251, 'Lakeside School, Seattle', null, null], [3, 252, 'MIT', 2012, 2016], [4, 254, 'RISD', 2010, 2014], [5, 256, 'LSE', 2009, 2012]];
      const OPS = [['load', 'Load one profile'], ['list', 'List everyone at Microsoft'], ['rename', 'Rename an organisation'], ['schema', 'Add a field']];
      const fresh = () => ({ model: 'rel', ref: false, crash: false, op: null, orgs: ORG0.map((o) => o.slice()), emb: Object.fromEntries(POS.map((p) => [p[0], ORG0.find((o) => o[0] === p[3])[1]])), schema: false, written: new Set(), res: {}, note: '' });
      let S = fresh();
      const pl = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
      const orgName = (id) => S.orgs.find((o) => o[0] === id)[1];
      const usersAt = (oid) => USR.filter((u) => POS.some((p) => p[1] === u[0] && p[3] === oid));
      const stale = (p) => !S.ref && S.emb[p[0]] !== orgName(p[3]);

      const css = el('style', { text: `
        .dvr-grid{display:grid;grid-template-columns:minmax(0,5fr) minmax(0,6fr);gap:10px;align-items:start}@media (max-width:640px){.dvr-grid{grid-template-columns:minmax(0,1fr)}}
        .dvr-col{display:grid;gap:10px}
        .dvr-tbl{border:1px solid var(--border);border-radius:8px;padding:7px 8px 4px;background:var(--bg);overflow-x:auto}
        .dvr-cap{font:700 12.5px var(--mono);color:var(--text-soft);margin:0 0 3px}
        .dvr-t{width:100%;border-collapse:collapse;font:11.5px/1.4 var(--mono)}
        .dvr-t th{text-align:left;font-weight:700;color:var(--muted);padding:2px 6px 2px 3px;border-bottom:1px solid var(--border-strong);white-space:nowrap}
        .dvr-t td{padding:2px 6px 2px 3px;border-bottom:1px solid var(--border);white-space:nowrap;color:var(--text-soft)}
        .dvr-t tr.amber td{background:var(--c-amber-bg);color:var(--text)} .dvr-t tr.blue td{background:var(--c-blue-bg);color:var(--text)} .dvr-t tr.red td{background:var(--c-red-bg);color:var(--text)}
        .dvr-doc{font:12px/1.55 var(--mono);margin:0;padding:9px 12px;border:1px solid var(--border);border-radius:8px;background:var(--code-bg);overflow-x:auto;white-space:pre;color:var(--text-soft);transition:background .2s}
        .dvr-doc.amber{background:var(--c-amber-bg);border-color:var(--c-amber-line);color:var(--text)}
        .dvr-doc .m{border-radius:3px;padding:0 2px;font-weight:700}
        .dvr-doc .m.green{background:var(--c-green-bg);color:var(--c-green)} .dvr-doc .m.blue{background:var(--c-blue-bg);color:var(--c-blue)} .dvr-doc .m.red{background:var(--c-red-bg);color:var(--c-red)} .dvr-doc .m.amber{background:var(--c-amber-bg);color:var(--c-amber)}
        .dvr-sc{width:100%;border-collapse:collapse;font-size:13px;margin-top:10px}
        .dvr-sc th,.dvr-sc td{border:1px solid var(--border);padding:5px 8px;vertical-align:top;text-align:left}
        .dvr-sc th{background:var(--bg-soft);color:var(--text-soft)} .dvr-sc th.on{background:var(--accent-soft);color:var(--accent-text)} .dvr-sc td.on{background:color-mix(in srgb,var(--accent-soft) 45%,transparent)}
        .dvr-sc td.none{color:var(--muted)}` });

      /* ----- relational view ----- */
      function mark() {
        const m = { users: new Set(), pos: new Set(), edu: new Set(), reg: new Set(), org: new Set(), cls: 'amber' };
        if (S.op === 'load') { m.users.add(251); m.reg.add('us:91'); POS.filter((p) => p[1] === 251).forEach((p) => { m.pos.add(p[0]); m.org.add(p[3]); }); EDU.filter((e) => e[1] === 251).forEach((e) => m.edu.add(e[0])); }
        else if (S.op === 'list') { m.org.add(1); POS.filter((p) => p[3] === 1).forEach((p) => { m.pos.add(p[0]); m.users.add(p[1]); }); }
        else if (S.op === 'rename') { m.org.add(1); m.cls = 'blue'; }
        return m;
      }
      function table(name, cols, rows, cls) {
        return el('div', { class: 'dvr-tbl' }, el('div', { class: 'dvr-cap', text: name }),
          el('table', { class: 'dvr-t' }, el('thead', {}, el('tr', {}, ...cols.map((c) => el('th', { text: c })))),
            el('tbody', {}, ...rows.map((r) => el('tr', { class: cls(r) || '' }, ...r.map((v) => el('td', { text: v == null ? 'NULL' : v })))))));
      }
      function relView() {
        const m = mark(), c = (set, i) => (set.has(i) ? m.cls : '');
        return el('div', { class: 'dvr-grid' },
          el('div', { class: 'dvr-col' },
            table('users', ['user_id', 'first_name', 'last_name', 'region_id'].concat(S.schema ? ['headline'] : []), USR.map((u) => (S.schema ? u.concat([null]) : u)), (r) => (S.schema && S.op === 'schema' ? 'amber' : c(m.users, r[0]))),
            table('regions', ['region_id', 'name'], REG, (r) => c(m.reg, r[0])),
            table('organizations', ['org_id', 'name'], S.orgs, (r) => c(m.org, r[0]))),
          el('div', { class: 'dvr-col' },
            table('positions', ['position_id', 'user_id', 'job_title', 'org_id'], POS, (r) => c(m.pos, r[0])),
            table('education', ['edu_id', 'user_id', 'school_name', 'start', 'end'], EDU, (r) => c(m.edu, r[0]))));
      }

      /* ----- document view ----- */
      function docView() {
        const orgNode = (p, compact) => {
          if (S.ref) return el('span', { class: 'm ' + (S.op === 'list' && p[3] === 1 ? 'green' : S.op === 'rename' && p[3] === 1 ? 'blue' : ''), text: compact ? `org ${p[3]}` : `"org_id": ${p[3]}` });
          const cls = stale(p) ? 'red' : S.written.has(p[0]) ? 'blue' : S.op === 'list' && p[3] === 1 ? 'green' : '';
          return el('span', { class: 'm ' + cls, text: S.emb[p[0]] });
        };
        const b = USR[0], bp = POS.filter((p) => p[1] === 251), be = EDU.filter((e) => e[1] === 251);
        const pre = el('pre', { class: 'dvr-doc' + (S.op === 'load' || S.op === 'list' ? ' amber' : '') });
        const L = (...parts) => pre.append(...parts.flat(), '\n');
        L('{'); L(`  "user_id": ${b[0]}, "first_name": "${b[1]}", "last_name": "${b[2]}", "region_id": "${b[3]}",`);
        if (S.schema) L('  ', el('span', { class: 'm green', text: '"headline": "Philanthropist"' }), ',');
        L('  "positions": [');
        bp.forEach((p, i) => L(`    {"job_title": "${p[2]}", `, S.ref ? orgNode(p) : ['"organization": "', orgNode(p), '"'], '}' + (i < bp.length - 1 ? ',' : '')));
        L('  ],'); L('  "education": [');
        be.forEach((e, i) => L(`    {"school_name": "${e[2]}", "start": ${e[3]}, "end": ${e[4]}}` + (i < be.length - 1 ? ',' : '')));
        L('  ]'); pre.append('}');
        const list = el('pre', { class: 'dvr-doc' + (S.op === 'list' ? ' amber' : '') });
        USR.slice(1).forEach((u) => {
          list.append(`#${u[0]} ${u[1]} ${u[2]} · [`);
          POS.filter((p) => p[1] === u[0]).forEach((p, i) => { list.append((i ? ', ' : '') + p[2] + ' @ '); list.append(orgNode(p, true)); });
          list.append('] · education: ' + (EDU.filter((e) => e[1] === u[0]).map((e) => e[2]).join(', ') || '-') + '\n');
        });
        const cap = (t) => el('div', { class: 'dvr-cap', style: { margin: '0 0 3px' }, text: t });
        const kids = [el('div', {}, cap('users collection: one self-contained JSON document per profile'), pre), el('div', {}, cap('…other documents in the same collection (abridged)'), list)];
        if (S.ref) kids.push(table('organizations (separate collection)', ['org_id', 'name'], S.orgs, (r) => (S.op === 'rename' && r[0] === 1 ? 'blue' : '')));
        return el('div', { class: 'dvr-col' }, ...kids);
      }

      /* ----- costs (pure) + explanation ----- */
      function costs(op, did) {
        const n1 = usersAt(1).length;
        const nWrite = did ? did.n : POS.filter((p) => stale(p) || S.emb[p[0]] !== orgName(p[3])).length;
        if (op === 'load') return { rel: '5 tables read, **4 joins**', emb: '**1 read**', ref: '1 + 2 follow-up = **3 reads**' };
        if (op === 'list') return { rel: '2 tables, **1 join** (index on org_id)', emb: `**${USR.length} docs scanned** (or add an index)`, ref: `**${USR.length} docs scanned** (or add an index)` };
        if (op === 'rename') return { rel: '**1 write**', emb: did ? (did.crashed ? `**${did.done} of ${did.n} writes**, then crashed!` : `**${pl(did.done, 'write')}**`) : `**${pl(nWrite, 'write')}**`, ref: '**1 write**' };
        return { rel: '1 migration (**ALTER TABLE**)', emb: '**no migration**; code handles missing field', ref: '**no migration**; code handles missing field' };
      }
      function explain() {
        const k = S.model === 'rel' ? 'rel' : S.ref ? 'ref' : 'emb', n1 = usersAt(1).length;
        const T = {
          none: ['Pick an operation above to compare the two models. Same data, two shapes.', ''],
          'load.rel': ['The résumé is **shredded** across tables: `users` by primary key, then `positions` and `education` by `user_id`, then **joins** to `regions` and `organizations` to turn IDs into names: **5 tables, 4 joins**. Reassembling one profile needs several queries or a messy multi-way join.', 'warn'],
          'load.emb': ['**One read** returns the whole profile: positions, education, everything. The one-to-many relationships form a *tree*, and JSON stores that tree in one contiguous blob. That is **locality**: no joins needed when you always load the whole profile.', 'good'],
          'load.ref': ['The tree still comes back in one read, but the organisation is now an **ID**, and a document database has no join: the **application** makes extra queries (1 + 2 = **3 reads**). You gained cheap renames and moved the join into your code.', 'warn'],
          'list.rel': [`Easy: \`positions\` is indexed by \`org_id\`, then one **join** to \`users\` gives ${n1} people. A *many-to-many* relationship (people ↔ organisations) is what the relational model is built for.`, 'good'],
          'list.emb': [`Organisations are just strings inside each document, so there is no place to start from: the database scans **all ${USR.length} documents** (or maintains a secondary index on a nested field) to find the ${n1} people. The more *many-to-many* your data, the less the document model fits.`, 'warn'],
          'list.ref': [`Documents hold \`org_id\`, but finding who points at org 1 still means scanning **all ${USR.length} documents** (or building an index). Without joins, many-to-many is awkward from the organisation side.`, 'warn'],
          'schema.rel': ['**Schema-on-write**: the database enforces the structure. Adding a column is a **migration** (`ALTER TABLE users ADD COLUMN headline`), existing rows get `NULL`, and bigger changes (e.g. splitting `name` into first/last) need an `UPDATE` over every row.', ''],
          'schema.emb': ['**Schema-on-read**: nothing to migrate. New documents just include `headline`; old ones simply lack it, so the **reading code** must cope (`if (user.headline) …`). The structure is implicit, enforced by the application, like dynamic vs static typing.', 'good'],
          'schema.ref': ['**Schema-on-read**: nothing to migrate. New documents just include `headline`; old ones lack it, so the reading code must cope. Flexible when records are heterogeneous, but the schema still exists, just implicitly.', 'good']
        };
        let key = S.op ? S.op + '.' + k : 'none';
        if (S.op === 'rename') {
          if (S.note) return [S.note, S.noteKind];
          return ['Rename the organisation: pick a model and press the button.', ''];
        }
        return T[key];
      }

      /* ----- actions ----- */
      function run(op) {
        S.op = op; S.written = new Set(); S.note = ''; S.noteKind = '';
        let did = null;
        if (op === 'schema') S.schema = true;
        if (op === 'rename') {
          const org = S.orgs[0], mixed = POS.some((p) => p[3] === 1 && S.emb[p[0]] !== org[1]);
          const target = mixed ? org[1] : org[1] === 'Microsoft' ? 'Microsoft Corp.' : 'Microsoft';
          org[1] = target;                                              // relational / by-reference: one row changes
          const todo = POS.filter((p) => p[3] === 1 && S.emb[p[0]] !== target);
          const limit = S.crash && todo.length > 1 ? Math.floor(todo.length / 2) : todo.length;
          todo.slice(0, limit).forEach((p) => { S.emb[p[0]] = target; S.written.add(p[0]); });  // embedded copies: one write per document
          did = { n: todo.length, done: limit, crashed: limit < todo.length, repair: mixed };
          const left = todo.length - limit, k = S.model === 'rel' ? 'rel' : S.ref ? 'ref' : 'emb';
          if (k === 'emb' && did.crashed) { S.note = `**Crashed after ${limit} of ${todo.length} writes.** ${pl(left, 'document')} still ${left > 1 ? 'say' : 'says'} the old name (red) while the others say "${target}": the copies now **disagree**. Untick the crash box and press *Rename* again to finish the job. That is the risk of duplicated (denormalised) data.`; S.noteKind = 'bad'; }
          else if (k === 'emb' && mixed) { S.note = `**Re-run finished the job**: the remaining ${pl(todo.length, 'document')} ${todo.length > 1 ? 'were' : 'was'} rewritten (blue) and all copies agree again. With no transaction across documents, multi-document updates must be **re-runnable**; a single normalised row never needs this.`; S.noteKind = 'good'; }
          else if (k === 'emb') { S.note = `Every document stores its own copy of the name, so **${pl(todo.length, 'document')}** had to be rewritten (blue), and a crash halfway would leave them inconsistent (tick the box and try). Normalisation stores the name once and refers to it by ID.`; S.noteKind = 'warn'; }
          else if (k === 'ref') { S.note = 'Documents hold `org_id`, so renaming is **1 write** here too. The price is paid on **reads**: every profile load now needs follow-up queries.'; S.noteKind = 'good'; }
          else { S.note = `**1 write**: only the \`organizations\` row changes (blue). Every position refers to it by \`org_id\`, which has no human meaning so it never needs to change. Duplicated names (embedded copies) would have meant ${todo.length || usersAt(1).length} writes${S.crash ? ', and a crash could leave them inconsistent' : ''}.`; S.noteKind = 'good'; }
        }
        S.res[op] = costs(op, did);
        render();
      }

      /* ----- chrome ----- */
      const stage = ui.stage(); stage.style.padding = '10px';
      const score = el('div');
      const out = ui.out('');
      const segModel = ui.seg([{ value: 'rel', label: 'Relational (normalised)' }, { value: 'doc', label: 'Document (JSON)' }], 'rel', (v) => { S.model = v; render(); });
      const tRef = ui.toggle('store organisation as a reference (id), not embedded text', false, (v) => { S.ref = v; render(); });
      const tCrash = ui.toggle('rename crashes halfway', false, (v) => { S.crash = v; });
      const btns = OPS.map(([id, label]) => ui.button(label, () => run(id), id === 'load' ? 'primary' : ''));

      function render() {
        segModel.set(S.model);
        tRef.el.style.display = S.model === 'doc' ? '' : 'none';
        clearNode(stage); stage.appendChild(S.model === 'rel' ? relView() : docView());
        const active = S.model === 'rel' ? 'rel' : S.ref ? 'ref' : 'emb';
        clearNode(score);
        const th = (k, t) => el('th', { class: k === active ? 'on' : '', text: t });
        score.appendChild(el('table', { class: 'dvr-sc' },
          el('thead', {}, el('tr', {}, el('th', { text: 'Operation (cost)' }), th('rel', 'Relational'), th('emb', 'Document, embedded'), th('ref', 'Document, by reference'))),
          el('tbody', {}, ...OPS.map(([id, label]) => el('tr', {}, el('td', { text: label }),
            ...['rel', 'emb', 'ref'].map((k) => (S.res[id] ? el('td', { class: k === active ? 'on' : '', html: DDIA.inline(S.res[id][k]) }) : el('td', { class: 'none' + (k === active ? ' on' : ''), text: '-' }))))))));
        const [msg, kind] = explain(); say(out, msg, kind);
      }
      function reset() { S = fresh(); tRef.set(false); tCrash.set(false); run('load'); }

      root.append(css,
        intro('Same résumé data, two shapes. Switch the **model**, then run each operation and watch what gets read (amber) or written (blue); the table at the bottom keeps score.'),
        ui.row(segModel.el, tRef.el),
        ui.row(...btns, tCrash.el, ui.button('Reset', reset)),
        stage, out.el, score);
      run('load');
    }
  });

  /* =====================================================================
     graph-traverse — property graph (Figure 2-5) and a Cypher query, traversed step by step
     ===================================================================== */
  DDIA.widget('graph-traverse', {
    title: 'Property graph & Cypher: who emigrated from the US to Europe?',
    mount(root, ctx) {
      const { ui } = ctx;
      const NW = 112, NH = 34;
      // vertices: [id, name, type, x, y]   (Figure 2-5)
      const NODES = [['na', 'North America', 'continent', 80, 44], ['us', 'United States', 'country', 80, 114], ['id', 'Idaho', 'state', 80, 184],
        ['eu', 'Europe', 'continent', 440, 44], ['uk', 'United Kingdom', 'country', 290, 114], ['en', 'England', 'country', 290, 184], ['lo', 'London', 'city', 290, 254],
        ['fr', 'France', 'country', 610, 114], ['bu', 'Burgundy', 'région', 610, 184], ['co', "Côte-d'Or", 'département', 610, 254], ['be', 'Beaune', 'city', 610, 324],
        ['lu', 'Lucy', 'person', 140, 336], ['al', 'Alain', 'person', 412, 352]].map(([id, name, type, x, y]) => ({ id, name, type, x, y, person: type === 'person' }));
      const N = Object.fromEntries(NODES.map((n) => [n.id, n]));
      const EDGES = [['id', 'us'], ['us', 'na'], ['lo', 'en'], ['en', 'uk'], ['uk', 'eu'], ['be', 'co'], ['co', 'bu'], ['bu', 'fr'], ['fr', 'eu']].map(([a, b]) => [a, b, 'WITHIN'])
        .concat([['lu', 'id', 'BORN_IN'], ['al', 'be', 'BORN_IN'], ['lu', 'lo', 'LIVES_IN'], ['al', 'lo', 'LIVES_IN'], ['lu', 'al', 'MARRIED']])
        .map(([from, to, l], i) => ({ i, from, to, l }));
      const LOCS = NODES.filter((n) => !n.person).map((n) => n.name).sort();
      const names = (ids) => ids.map((id) => N[id].name);
      const list = (ids) => names(ids).map((n) => `**${n}**`).join(', ');

      // ---- the query engine: really walks the graph backwards from the two Location vertices, emitting one step per hop ----
      function plan(bornName, liveName) {
        const steps = [], sets = {};
        [{ k: 'born', label: 'BORN_IN', name: bornName, col: 'blue', verb: 'born in' }, { k: 'live', label: 'LIVES_IN', name: liveName, col: 'purple', verb: 'living in' }].forEach((g) => {
          const start = NODES.find((n) => !n.person && n.name === g.name);
          steps.push({ title: `Find “${g.name}”`, add: [[start.id, g.col]], edges: [], text: `Look up the **Location** vertex named “${g.name}” (an index on \`name\` finds it directly; no need to scan every person). Now work *backwards* from it to find everything located within it (people ${g.verb} it).` });
          const seen = new Set([start.id]); let front = [start.id], hop = 0;
          for (;;) {
            const es = EDGES.filter((e) => e.l === 'WITHIN' && front.includes(e.to) && !seen.has(e.from));
            if (!es.length) break;
            front = [...new Set(es.map((e) => e.from))]; front.forEach((x) => seen.add(x)); hop++;
            steps.push({ title: `Follow incoming WITHIN, hop ${hop}`, add: front.map((id) => [id, g.col]), edges: es.map((e) => [e.i, g.col]), text: `Follow **incoming** \`WITHIN\` edges: ${es.map((e) => `**${N[e.from].name}** is within ${N[e.to].name}`).join('; ')}.` + (hop === 1 && g.k === 'born' ? ' This repeated hop is `:WITHIN*0..`, "zero or more times", like `*` in a regex.' : '') });
          }
          const pe = EDGES.filter((e) => e.l === g.label && seen.has(e.to)), ppl = [...new Set(pe.map((e) => e.from))];
          sets[g.k] = ppl;
          steps.push({ title: `Follow incoming ${g.label}`, add: ppl.map((id) => [id, g.col]), edges: pe.map((e) => [e.i, g.col]), warn: !ppl.length,
            text: `No more \`WITHIN\` edges: **${seen.size}** location${seen.size > 1 ? 's' : ''} qualif${seen.size > 1 ? 'y' : 'ies'} (the start itself counts: zero hops). Follow incoming \`${g.label}\` edges into them: ` + (ppl.length ? `people ${g.verb} ${g.name}: ${list(ppl)}.` : `**nobody** is ${g.verb} ${g.name}.`) + (g.k === 'live' && hop > 1 ? ` The number of \`WITHIN\` hops varies by branch (${g.name} needed ${hop}), which is why SQL needs a recursive CTE.` : '') });
        });
        const both = sets.born.filter((p) => sets.live.includes(p));
        steps.push({ title: 'Intersect', add: both.map((id) => [id, 'hit']), edges: [], warn: !both.length, good: both.length > 0,
          text: both.length ? `Keep people in **both** sets: born in ${bornName} ∩ living in ${liveName} = ${list(both)}. That is what \`RETURN person.name\` yields. This is one possible execution plan; you could instead scan all people first. A declarative query leaves that choice to the query optimizer.` : `Born in ${bornName} ∩ living in ${liveName} is **empty**: no one satisfies both patterns. (Try the default: United States → Europe.)` });
        return steps;
      }

      const S = { born: 'United States', live: 'Europe', steps: [], i: 0, playing: false };
      const cv = ui.canvas(720, 392); ui.markers(cv, 'gt');
      const out = ui.out('');
      const code = el('pre', { class: 'code', style: { fontSize: '12.5px', padding: '10px 12px', margin: '10px 0 0' } });
      const stat = el('span', { class: 'w-note', style: { fontFamily: 'var(--mono)' } });
      const selBorn = ui.select('born in', LOCS, S.born, (v) => { S.born = v; restart(); });
      const selLive = ui.select('lives in', LOCS, S.live, (v) => { S.live = v; restart(); });
      const bStep = ui.button('Step ▶', () => step(), 'primary');
      const bPlay = ui.button('Auto-play', () => { if (S.i >= S.steps.length) S.i = 0; S.playing = !S.playing; paint(); });
      const bBack = ui.button('◀ Back', () => { S.playing = false; S.i = Math.max(0, S.i - 1); paint(); });

      function restart() { S.steps = plan(S.born, S.live); S.i = 0; S.playing = false; paint(); }
      function step() { if (S.i < S.steps.length) S.i++; if (S.i >= S.steps.length) S.playing = false; paint(); }
      ctx.interval(() => { if (S.playing) step(); }, 1100);

      function endpoints(a, b) {
        const dx = b.x - a.x, dy = b.y - a.y, k = (w, h) => Math.min(Math.abs(dx) > 1e-6 ? w / 2 / Math.abs(dx) : 1e9, Math.abs(dy) > 1e-6 ? h / 2 / Math.abs(dy) : 1e9);
        const ta = k(NW + 4, NH + 4), tb = k(NW + 10, NH + 10);
        return { x1: a.x + dx * ta, y1: a.y + dy * ta, x2: b.x - dx * tb, y2: b.y - dy * tb };
      }

      function paint() {
        // cumulative highlight state after S.i steps; the newest step is drawn heavier
        const nc = {}, ec = {}, nowN = new Set(), nowE = new Set();
        S.steps.slice(0, S.i).forEach((st, k) => {
          const last = k === S.i - 1;
          st.add.forEach(([id, c]) => { nc[id] = c; if (last) nowN.add(id); });
          st.edges.forEach(([ei, c]) => { ec[ei] = c; if (last) nowE.add(ei); });
        });
        clearNode(cv); ui.markers(cv, 'gt');
        EDGES.forEach((e) => {
          const p = endpoints(N[e.from], N[e.to]), c = ec[e.i], hot = nowE.has(e.i);
          cv.appendChild(svg('line', Object.assign({ class: c ? 's-' + c : 's-gray', 'stroke-width': c ? (hot ? 3.4 : 2.2) : 1.3, 'stroke-opacity': c ? 1 : 0.65, 'marker-end': `url(#gt-${c || 'gray'})` }, { x1: p.x1, y1: p.y1, x2: p.x2, y2: p.y2 })));
          if (e.l !== 'WITHIN') {
            const t = ui.t((p.x1 + p.x2) / 2 + (e.l === 'MARRIED' ? 0 : -2), (p.y1 + p.y2) / 2 - (e.l === 'MARRIED' ? 9 : 0), e.l, { anchor: 'middle', class: 'small bold ' + (c ? 't-' + c : 't-soft') });
            t.style.paintOrder = 'stroke'; t.style.stroke = 'var(--bg-elev)'; t.style.strokeWidth = '4px';
            cv.appendChild(t);
          }
        });
        NODES.forEach((n) => {
          const c = nc[n.id], f = c === 'hit' ? 'f-green' : c ? 'f-' + c : n.person ? 'f-teal' : 'f-gray';
          cv.appendChild(svg('rect', { x: n.x - NW / 2, y: n.y - NH / 2, width: NW, height: NH, rx: 8, class: f, 'stroke-width': nowN.has(n.id) ? 3.5 : c ? 2.2 : 1.2 }));
          cv.appendChild(ui.t(n.x, n.y - 6, n.name, { anchor: 'middle', class: 'bold' + (c ? ' t-' + (c === 'hit' ? 'green' : c) : '') }));
          cv.appendChild(ui.t(n.x, n.y + 9, n.type, { anchor: 'middle', class: 'small t-gray' }));
        });
        cv.appendChild(ui.t(14, 380, 'Plain arrows are WITHIN edges (child → parent). Blue: reached from “born in”, purple: from “lives in”, green: the answer.', { class: 'small t-gray' }));

        // cypher + counters + narration
        code.innerHTML = DDIA.highlight(`MATCH\n  (person) -[:BORN_IN]->  () -[:WITHIN*0..]-> (a:Location {name:'${S.born}'}),\n  (person) -[:LIVES_IN]-> () -[:WITHIN*0..]-> (b:Location {name:'${S.live}'})\nRETURN person.name`, 'cypher');
        const total = S.steps.length, st = S.i > 0 ? S.steps[S.i - 1] : null;
        stat.textContent = `step ${S.i}/${total} · vertices touched: ${Object.keys(nc).length} of ${NODES.length} · edges followed: ${Object.keys(ec).length}`;
        bStep.disabled = S.i >= total; bBack.disabled = S.i === 0; bPlay.textContent = S.playing ? 'Pause' : S.i >= total ? 'Replay' : 'Auto-play';
        if (!st) say(out, `Query: people **born in ${S.born}** who now **live in ${S.live}**. Press **Step** to run it. The query only describes the *pattern*; below, the widget walks the graph the way a database could: **starting from the two Location vertices and working backwards**.`, '');
        else say(out, `**${S.i}/${total} · ${st.title}.** ${st.text}`, st.good ? 'good' : st.warn ? 'warn' : '');
      }

      const reset = () => { selBorn.set('United States'); selLive.set('Europe'); S.born = 'United States'; S.live = 'Europe'; restart(); };
      root.append(
        intro('Pick a birthplace and a residence, then **Step** through the traversal. Nothing is scanned: edges are followed from vertex to vertex. Default = the book\'s example (born in the US, lives in Europe).'),
        ui.row(selBorn.el, selLive.el, bBack, bStep, bPlay, ui.button('Reset', reset), stat),
        ui.stage(cv), code,
        el('div', { class: 'w-note', style: { marginTop: '6px' }, html: DDIA.inline('4 lines of Cypher. The same query as SQL needs `WITH RECURSIVE` (Example 2-5): about **30 lines**, because the number of `WITHIN` joins is not fixed in advance.') }),
        out.el);
      restart();
    }
  });

})();
