/* widgets: partitioned-log, windows, idempotency, dataflow-derive (chapters 11 & 12) */
(function () {
  const { el, svg } = DDIA;

  // 32-bit FNV-1a + avalanche finalizer: deterministic, well spread even for keys like user-1, user-2…
  function hash32(s) {
    let h = 0x811c9dc5;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
    h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b) >>> 0; h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35) >>> 0; h ^= h >>> 16;
    return h >>> 0;
  }
  const cv = (c) => `var(--c-${c})`;

  /* ================================================================== */
  /*  partitioned-log                                                    */
  /* ================================================================== */
  const P = 3, CAP = 14;
  const KEYS = ['user-1', 'user-2', 'user-3', 'user-4'], KCOL = ['teal', 'green', 'amber', 'gray'];
  const partOf = (k) => hash32(k) % P;

  DDIA.widget('partitioned-log', {
    title: 'Partitioned log: offsets, consumer groups, replay',
    mount(root, ctx) {
      const { ui } = ctx;
      let log, groups, autoCommit = false, auto = false, nProduced = 0;

      const cname = (g, id) => (g.id === 'A' ? 'C' : 'D') + id;
      const end = (p) => log[p].start + log[p].msgs.length;
      const owner = (g, p) => (g.cons.length ? g.cons[p % g.cons.length] : null);
      const owners = (g) => [0, 1, 2].map((p) => owner(g, p));
      const dups = (g) => g.seen.reduce((a, m) => a + Object.values(m).filter((n) => n > 1).length, 0);
      const processed = (g) => g.seen.reduce((a, m) => a + Object.keys(m).length, 0);
      const lag = (g, p) => end(p) - Math.max(g.pos[p], log[p].start);
      const mkGroup = (id, name, col) => ({ id, name, col, on: false, cons: [], nid: 1, pos: [0, 0, 0], com: [0, 0, 0], seen: [{}, {}, {}], missed: 0 });

      function produce(key) {
        const p = partOf(key), L = log[p], off = L.start + L.msgs.length;
        L.msgs.push({ key, off });
        if (L.msgs.length > CAP) { L.msgs.shift(); L.start++; }   // retention: the log is a bounded ring buffer on disk
        nProduced++;
        return { p, off };
      }
      // consumer-group rebalance: partitions whose owner changed restart from the committed offset
      function rebalance(g, before, graceful) {
        const moves = [];
        for (let p = 0; p < P; p++) {
          const after = owner(g, p);
          if (after === before[p]) continue;
          const oldPos = g.pos[p];
          if (graceful && before[p] != null) g.com[p] = g.pos[p];     // old owner commits when it hands over
          g.pos[p] = g.com[p];
          moves.push({ p, to: after, redo: Math.max(0, oldPos - g.pos[p]) });
        }
        return moves;
      }
      function addConsumer(g) { const b = owners(g); g.cons.push(g.nid++); return rebalance(g, b, true); }
      function crashConsumer(g, id) { const b = owners(g); g.cons = g.cons.filter((c) => c !== id); return rebalance(g, b, false); }
      function poll(g, batch) {
        const reads = [];
        for (let p = 0; p < P; p++) {
          const c = owner(g, p); if (c == null) continue;
          if (g.pos[p] < log[p].start) { g.missed += log[p].start - g.pos[p]; g.pos[p] = log[p].start; }
          const n = Math.min(batch, end(p) - g.pos[p]); if (n <= 0) continue;
          for (let o = g.pos[p]; o < g.pos[p] + n; o++) g.seen[p][o] = (g.seen[p][o] || 0) + 1;
          reads.push({ p, c, from: g.pos[p], to: g.pos[p] + n - 1 });
          g.pos[p] += n;
        }
        if (autoCommit) commit(g);
        return reads;
      }
      function commit(g) { for (let p = 0; p < P; p++) if (owner(g, p) != null) g.com[p] = g.pos[p]; }

      function init() {
        log = [0, 1, 2].map(() => ({ start: 0, msgs: [] }));
        groups = [mkGroup('A', 'billing', 'blue'), mkGroup('B', 'analytics', 'purple')];
        groups[0].on = true; addConsumer(groups[0]); addConsumer(groups[0]);
        ['user-1', 'user-2', 'user-3', 'user-4', 'user-1', 'user-2', 'user-4', 'user-3', 'user-1'].forEach(produce);
        poll(groups[0], 2); commit(groups[0]); poll(groups[0], 1);    // leave one processed-but-uncommitted batch visible
      }

      /* ---------- drawing ---------- */
      const X0 = 78, CW = 36, TOP = 54, W = 720;
      const bx = (p, off) => X0 + (Math.max(log[p].start, Math.min(off, end(p))) - log[p].start) * CW;
      function draw() {
        const ROW = 56 + 22 * groups.filter((g) => g.on).length, H = TOP + P * ROW + 2;
        const s = ui.canvas(W, H);
        s.appendChild(ui.t(4, 11, 'Topic “events”: 3 partitions.  Producer picks partition = hash(key) mod 3', { class: 'bold small' }));
        KEYS.forEach((k, i) => {
          const x = 4 + i * 128;
          s.appendChild(svg('rect', { x, y: 25, width: 12, height: 12, rx: 3, class: 'f-' + KCOL[i] }));
          s.appendChild(ui.t(x + 18, 31, `${k} → P${partOf(k)}`, { class: 'small mono' }));
        });
        for (let p = 0; p < P; p++) {
          const y = TOP + p * ROW, L = log[p];
          s.appendChild(svg('rect', { x: 0, y: y - 8, width: W, height: ROW - 6, rx: 8, class: 'f-plain', style: { fillOpacity: 0.5, strokeDasharray: '3 4' } }));
          s.appendChild(ui.t(8, y + 8, 'P' + p, { class: 'bold' }));
          s.appendChild(ui.t(8, y + 27, 'next #' + end(p), { class: 'small', fill: 'var(--muted)' }));
          for (let i = 0; i < CAP; i++) {
            const x = X0 + i * CW, m = L.msgs[i];
            if (!m) { s.appendChild(svg('rect', { x: x + 1, y: y - 2, width: CW - 2, height: 34, rx: 5, fill: 'none', stroke: 'var(--border-strong)', 'stroke-dasharray': '3 3', opacity: 0.45 })); continue; }
            const dupN = Math.max(0, ...groups.filter((g) => g.on).map((g) => g.seen[p][m.off] || 0));
            s.appendChild(svg('rect', { x: x + 1, y: y - 2, width: CW - 2, height: 34, rx: 5, class: 'f-' + KCOL[KEYS.indexOf(m.key)], style: dupN > 1 ? { stroke: 'var(--c-red)', strokeWidth: 2.5 } : {} }));
            s.appendChild(ui.t(x + CW / 2, y + 10, 'u' + m.key.slice(-1), { anchor: 'middle', class: 'bold' }));
            s.appendChild(ui.t(x + CW / 2, y + 24, '#' + m.off, { anchor: 'middle', class: 'small mono', fill: 'var(--muted)' }));
            if (dupN > 1) {
              s.appendChild(svg('circle', { cx: x + CW - 4, cy: y - 2, r: 8, style: { fill: 'var(--c-red)' } }));
              s.appendChild(ui.t(x + CW - 4, y - 1.5, dupN, { anchor: 'middle', class: 'small bold', fill: 'var(--bg)' }));
            }
          }
          groups.filter((g) => g.on).forEach((g, gi) => {
            const ly = y + 46 + gi * 22, col = cv(g.col), c = owner(g, p);
            const xPos = bx(p, g.pos[p]), xCom = bx(p, g.com[p]);
            s.appendChild(ui.t(70, ly, g.id, { anchor: 'end', class: 'bold', fill: col }));
            s.appendChild(svg('line', { x1: X0, y1: ly, x2: X0 + CAP * CW, y2: ly, stroke: 'var(--border-strong)', 'stroke-width': 1 }));
            if (xPos > xCom) s.appendChild(svg('rect', { x: xCom, y: ly - 4, width: xPos - xCom, height: 8, rx: 3, class: 'f-amber' }));
            s.appendChild(svg('line', { x1: xCom, y1: ly - 7, x2: xCom, y2: ly + 7, style: { stroke: col }, 'stroke-width': 2.2 }));
            s.appendChild(svg('polygon', { points: `${xPos},${ly - 5} ${xPos - 5},${ly + 6} ${xPos + 5},${ly + 6}`, style: { fill: col } }));
            s.appendChild(ui.t(xPos + 9, ly + 1, c == null ? 'no consumer' : cname(g, c), { class: 'small bold', fill: c == null ? 'var(--muted)' : col }));
            s.appendChild(ui.t(W - 6, ly, `${g.id} lag ${lag(g, p)}`, { anchor: 'end', class: 'small mono', fill: lag(g, p) ? col : 'var(--muted)' }));
          });
        }
        return s;
      }

      /* ---------- controls ---------- */
      const say = ui.out('');
      const stage = ui.stage();
      const stats = el('div', { class: 'w-note', style: { marginTop: '8px' } });
      const keyBtn = (k, i) => el('button', { class: 'w-btn', type: 'button', onclick: () => doProduce(k) },
        el('i', { style: { display: 'inline-block', width: '9px', height: '9px', borderRadius: '3px', marginRight: '6px', background: cv(KCOL[i]) } }), k);
      const prodRow = ui.row(el('b', { text: 'Produce:', style: { fontSize: '13.5px' } }), ...KEYS.map(keyBtn),
        ui.button('random key', () => doProduce(KEYS[Math.floor(Math.random() * 4)])));

      const panels = [0, 1].map((gi) => makePanel(gi));
      function makePanel(gi) {
        const g = () => groups[gi];
        const chips = el('span', { style: { display: 'inline-flex', flexWrap: 'wrap', gap: '6px 10px', alignItems: 'center' } });
        const bPoll = ui.button('Poll', () => doPoll(g()), 'primary');
        const bCommit = ui.button('Commit offsets', () => doCommit(g()));
        const bAdd = ui.button('+ Consumer', () => doAdd(g()));
        const bReset = ui.button('Reset offsets to 0 (replay)', () => doRewind(g()));
        const box = el('div', { style: { border: '1px solid var(--border)', borderRadius: '8px', padding: '8px 10px', marginBottom: '8px', background: 'var(--bg-soft)' } },
          ui.row(el('span', { class: 'w-pill ' + (gi ? 'purple' : 'blue'), text: gi ? 'Group B · analytics' : 'Group A · billing' }), chips),
          el('div', { class: 'w-row', style: { marginBottom: 0 } }, bPoll, bCommit, bAdd, bReset));
        return {
          box, refresh() {
            const gg = g(); box.style.display = gg.on ? '' : 'none'; chips.innerHTML = '';
            gg.cons.forEach((id) => {
              const ps = [0, 1, 2].filter((p) => owner(gg, p) === id).map((p) => 'P' + p);
              chips.appendChild(el('span', { style: { display: 'inline-flex', gap: '4px', alignItems: 'center', whiteSpace: 'nowrap' } },
                el('span', { class: 'w-pill ' + gg.col, text: `${cname(gg, id)} ← ${ps.join(' ') || 'idle'}` }),
                el('button', { class: 'w-btn danger', type: 'button', text: 'crash', style: { padding: '0 7px', fontSize: '12px' }, onclick: () => doCrash(gg, id) })));
            });
            if (!gg.cons.length) chips.appendChild(el('span', { class: 'w-note', text: 'no consumers: nothing is being read' }));
            bPoll.disabled = !gg.cons.length; bCommit.disabled = !gg.cons.length; bAdd.disabled = gg.cons.length >= 4;
          }
        };
      }
      const bGroupB = ui.button('+ Add a second consumer group (B)', () => doGroupB());
      const autoT = ui.toggle('auto-commit after each poll', false, (v) => { autoCommit = v; say.set(v ? '<b>Auto-commit on</b>: every poll immediately records its offset, so a crash re-reads nothing, but a crash <i>during</i> processing would now <b>lose</b> that batch (at-most-once). Manual commit after processing gives at-least-once.' : '<b>Manual commit</b>: the offset is recorded only when you press Commit (after processing). A crash in between means re-reading: at-least-once.', ''); });
      const autoR = ui.toggle('auto-run (produce + poll every second)', false, (v) => { auto = v; });
      const bReset = ui.button('Reset', () => { init(); autoT.set(false); autoCommit = false; autoR.set(false); auto = false; render(); say.set('Reset. The log has 9 messages. Group A has read most of them; the amber bar is data processed but <b>not yet committed</b>.', ''); });

      function render() {
        stage.innerHTML = ''; stage.appendChild(draw());
        panels.forEach((p) => p.refresh());
        bGroupB.style.display = groups[1].on ? 'none' : '';
        stats.innerHTML = groups.filter((g) => g.on).map((g) => {
          const tl = [0, 1, 2].reduce((a, p) => a + lag(g, p), 0);
          return `<b style="color:${cv(g.col)}">Group ${g.id}</b>: total lag <b>${tl}</b> · processed <b>${processed(g)}</b> distinct messages · re-processed <b${dups(g) ? ' style="color:var(--c-red)"' : ''}>${dups(g)}</b>${g.missed ? ` · <b style="color:var(--c-red)">${g.missed} missed</b> (deleted by retention)` : ''}`;
        }).join('<br>');
      }

      /* ---------- actions ---------- */
      const rng = DDIA.rng(7);
      function doProduce(key) {
        const r = produce(key); render();
        const gs = groups.filter((g) => g.on), c = gs[0] && owner(gs[0], r.p);
        say.set(`<code>${key}</code> → hash mod ${P} = <b>P${r.p}</b>, appended at <b>offset ${r.off}</b>. Every <code>${key}</code> message lands in P${r.p}, so their order is preserved; across partitions there is <b>no ordering</b> guarantee.` +
          (log[r.p].start && r.off - log[r.p].start === CAP - 1 ? ` Partition full: the oldest message was dropped (the log is a bounded ring buffer).` : '') +
          (c != null ? ` Group A's lag on P${r.p} is now ${lag(groups[0], r.p)}.` : ''), '');
      }
      function doPoll(g, quiet) {
        const reads = poll(g, 2);
        if (quiet) return reads;
        render();
        if (!reads.length) return say.set(`Group ${g.id}: nothing to read, lag is 0 on every partition. The consumer would now wait for new messages (like <code>tail -f</code>).`, '');
        const unc = [0, 1, 2].some((p) => g.pos[p] > g.com[p]);
        say.set(`Group ${g.id} polled: ` + reads.map((r) => `<b>${cname(g, r.c)}</b> read P${r.p} #${r.from}${r.to > r.from ? '–' + r.to : ''}`).join(', ') +
          `. Polling only moves the cursor ▲, <b>nothing is deleted</b>.` + (unc ? ' The amber bar is processed but <b>uncommitted</b>: if the consumer crashes now, the next owner re-reads it.' : ' Offsets are committed.'), unc ? 'warn' : '');
      }
      function doCommit(g) { commit(g); render(); say.set(`Group ${g.id} committed its offsets. The broker stores <b>one number per partition</b> (not one ack per message), which is why log brokers have so little bookkeeping.`, 'good'); }
      function doAdd(g) {
        const moves = addConsumer(g); render();
        const idle = g.cons.length > P;
        say.set(`<b>${cname(g, g.nid - 1)}</b> joined group ${g.id}: partitions are re-assigned round-robin (rebalance). ` + (moves.length ? moves.map((m) => `P${m.p}→${cname(g, m.to)}`).join(', ') + '. ' : '') +
          `Old owners committed their position first, so nothing is re-read.` + (idle ? ` With more consumers than partitions, the extra one sits <b>idle</b>: parallelism is capped by the partition count.` : ''), idle ? 'warn' : '');
      }
      function doCrash(g, id) {
        const moves = crashConsumer(g, id); render();
        const redo = moves.reduce((a, m) => a + m.redo, 0);
        say.set(`<b>${cname(g, id)}</b> crashed without committing. ` + (g.cons.length ? moves.map((m) => `P${m.p} moves to ${cname(g, m.to)}, which resumes at the last <i>committed</i> offset ${g.com[m.p]}`).join('; ') + '.' : 'No consumers are left, so the group stops reading; lag will grow as producers keep writing.') +
          (redo ? ` ${redo} message${redo > 1 ? 's were' : ' was'} already processed but not committed → will be processed <b>a second time</b> (red badge): <b>at-least-once</b>.` : ' Everything was committed, so nothing is processed twice.'), redo ? 'warn' : 'good');
      }
      function doRewind(g) {
        for (let p = 0; p < P; p++) { g.pos[p] = log[p].start; g.com[p] = log[p].start; }
        render();
        say.set(`Group ${g.id} offsets reset to the start of each partition: the whole history is <b>replayed</b> (e.g. to rebuild a search index or fix a bug). This works only because reading never deleted anything. A traditional queue deletes messages after the ack; a log keeps them until retention expires.`, '');
      }
      function doGroupB() {
        const g = groups[1]; g.on = true; addConsumer(g); render();
        say.set('<b>Group B</b> is independent: it has its own offsets (starting at 0), so it sees <i>every</i> message group A sees. Fan-out costs nothing, because consumers never remove messages. Within one group, though, each partition goes to <b>one</b> consumer.', '');
      }
      ctx.interval(() => {
        if (!auto) return;
        const r = produce(KEYS[Math.floor(rng() * 4)]);
        groups.filter((g) => g.on).forEach((g) => doPoll(g, true));
        render();
        say.set(`Auto-run: produced a message to P${r.p}, then each group polled once${autoCommit ? ' and committed' : ' (not committed)'}.`, '');
      }, 1000);

      init();
      root.append(
        el('p', { class: 'w-note', html: DDIA.inline('Send a few messages, **Poll**, then **crash** a consumer *before* it commits. Add a consumer to see partitions move. **Reset offsets** replays history.') }),
        prodRow, panels[0].box, panels[1].box, ui.row(bGroupB, autoT.el, autoR.el, bReset), stage, stats, say.el,
        el('p', { class: 'w-note', style: { marginTop: '8px' }, html: DDIA.inline('Legend: ▲ = consumer position (next offset to read), bar tick = committed offset, **amber bar** = processed but not committed. Compare with an AMQP/JMS-style *queue*: the broker deletes each message after its ack, so a new consumer sees only new messages and nothing can be replayed.') }));
      render();
      say.set('Log has 9 messages. Each key always maps to the same partition. Try <b>crash</b> on C2: its uncommitted batch will be read again by C1.', '');
    }
  });

  /* ================================================================== */
  /*  windows                                                            */
  /* ================================================================== */
  // arrival order = array order; `et` = when it happened (event time), `pt` = when the processor saw it
  const EV = [
    { id: 'e1', u: 'u1', et: 3, pt: 4 }, { id: 'e2', u: 'u2', et: 7, pt: 8 }, { id: 'e3', u: 'u1', et: 12, pt: 13 },
    { id: 'e4', u: 'u1', et: 14, pt: 15 }, { id: 'e5', u: 'u2', et: 9, pt: 17 }, { id: 'e6', u: 'u1', et: 21, pt: 22 },
    { id: 'e7', u: 'u2', et: 26, pt: 27 }, { id: 'e8', u: 'u1', et: 24, pt: 29 }, { id: 'e9', u: 'u2', et: 33, pt: 34 },
    { id: 'e10', u: 'u1', et: 38, pt: 39 }, { id: 'e11', u: 'u2', et: 18, pt: 41 }, { id: 'e12', u: 'u1', et: 44, pt: 45 },
    { id: 'e13', u: 'u2', et: 47, pt: 48 }, { id: 'e14', u: 'u1', et: 52, pt: 53 }
  ];
  const WCOL = ['blue', 'green', 'amber', 'purple', 'teal'];

  // Assign events (each with a timestamp `t`) to windows. Pure function of the timestamps.
  function buildWindows(evs, cfg) {
    const wins = [], add = (start, end, close, members, u) => wins.push({ start, end, close, members, u });
    const groupBy = (keysOf) => {
      const m = new Map();
      evs.forEach((e) => keysOf(e).forEach((k) => { if (!m.has(k)) m.set(k, []); m.get(k).push(e.id); }));
      return m;
    };
    if (cfg.type === 'tumbling') {
      groupBy((e) => [Math.floor(e.t / cfg.size)]).forEach((ids, k) => add(k * cfg.size, (k + 1) * cfg.size, (k + 1) * cfg.size, ids));
    } else if (cfg.type === 'hopping') {
      groupBy((e) => { const ks = []; for (let k = Math.floor((e.t - cfg.size) / cfg.hop) + 1; k <= Math.floor(e.t / cfg.hop); k++) ks.push(k); return ks; })
        .forEach((ids, k) => add(k * cfg.hop, k * cfg.hop + cfg.size, k * cfg.hop + cfg.size, ids));
    } else if (cfg.type === 'sliding') {
      const sorted = evs.slice().sort((a, b) => a.t - b.t);
      sorted.forEach((f) => add(f.t - cfg.size, f.t, f.t, sorted.filter((g) => g.t > f.t - cfg.size && g.t <= f.t).map((g) => g.id)));
    } else {
      ['u1', 'u2'].forEach((u) => {
        const mine = evs.filter((e) => e.u === u).sort((a, b) => a.t - b.t);
        let cur = null;
        mine.forEach((e) => {
          if (cur && e.t - cur.last <= cfg.gap) { cur.ids.push(e.id); cur.last = e.t; }
          else { if (cur) add(cur.first, cur.last + cfg.gap, cur.last + cfg.gap, cur.ids, u); cur = { first: e.t, last: e.t, ids: [e.id] }; }
        });
        if (cur) add(cur.first, cur.last + cfg.gap, cur.last + cfg.gap, cur.ids, u);
      });
    }
    const tm = new Map(evs.map((e) => [e.id, e.t]));
    wins.forEach((w) => w.members.sort((a, b) => tm.get(a) - tm.get(b)));
    return wins.sort((a, b) => a.start - b.start || a.end - b.end);
  }

  // Replay the first `upTo` arrivals through a tiny stream operator with a watermark.
  function simulate(cfg, upTo) {
    let W = -Infinity, maxT = -Infinity;
    const acc = [], dropped = [], corrected = new Set(), info = {};
    EV.slice(0, upTo).forEach((e) => {
      const t = cfg.domain === 'event' ? e.et : e.pt, ev = { id: e.id, u: e.u, t };
      const mine = buildWindows(acc.concat([ev]), cfg).filter((w) => w.members.includes(e.id));
      const late = mine.some((w) => w.close <= W);
      info[e.id] = { late, ooo: t < maxT, t };
      if (late && cfg.policy === 'drop') dropped.push(ev);
      else { acc.push(ev); if (late) corrected.add(e.id); }
      maxT = Math.max(maxT, t);
      W = Math.max(W, maxT - cfg.lateness);
    });
    const wins = buildWindows(acc, cfg).map((w) => Object.assign(w, { closed: w.close <= W, corrected: w.close <= W && w.members.some((id) => corrected.has(id)) }));
    return { wins, acc, dropped, corrected, info, W };
  }

  DDIA.widget('windows', {
    title: 'Stream windows: tumbling, hopping, sliding, session',
    mount(root, ctx) {
      const { ui } = ctx;
      const N = EV.length, TMAX = 60, XA = 62, XB = 704, LANE = 22;
      const cfg = { type: 'tumbling', domain: 'event', size: 10, hop: 5, gap: 8, lateness: 4, policy: 'drop' };
      let step = N, playing = false;
      const xs = (t) => XA + (Math.max(0, Math.min(TMAX, t)) / TMAX) * (XB - XA);

      const stage = ui.stage(), out = ui.out(''), chips = el('div', { style: { display: 'flex', flexWrap: 'wrap', gap: '5px', marginTop: '8px' } });
      const arrive = el('div', { style: { display: 'flex', flexWrap: 'wrap', gap: '5px', alignItems: 'center', marginTop: '8px' } });

      const typeSeg = ui.seg([{ value: 'tumbling', label: 'Tumbling' }, { value: 'hopping', label: 'Hopping' }, { value: 'sliding', label: 'Sliding' }, { value: 'session', label: 'Session' }], cfg.type, (v) => { cfg.type = v; render(); });
      const domSeg = ui.seg([{ value: 'event', label: 'Event time' }, { value: 'processing', label: 'Processing time' }], cfg.domain, (v) => { cfg.domain = v; render(); });
      const sizeSl = ui.slider('window size', { min: 5, max: 30, step: 5, value: cfg.size, fmt: (v) => v + 's', onInput: (v) => { cfg.size = v; if (cfg.hop > v) { cfg.hop = v; hopSl.set(v); } render(); } });
      const hopSl = ui.slider('hop', { min: 5, max: 30, step: 5, value: cfg.hop, fmt: (v) => v + 's', onInput: (v) => { cfg.hop = Math.min(v, cfg.size); hopSl.set(cfg.hop); render(); } });
      const gapSl = ui.slider('inactivity gap', { min: 3, max: 20, step: 1, value: cfg.gap, fmt: (v) => v + 's', onInput: (v) => { cfg.gap = v; render(); } });
      const latSl = ui.slider('watermark lag (allowed lateness)', { min: 0, max: 30, step: 1, value: cfg.lateness, fmt: (v) => v + 's', onInput: (v) => { cfg.lateness = v; render(); } });
      const polSeg = ui.seg([{ value: 'drop', label: 'Drop stragglers' }, { value: 'correct', label: 'Publish corrections' }], cfg.policy, (v) => { cfg.policy = v; render(); });
      const stepSl = ui.slider('events processed', { min: 0, max: N, step: 1, value: N, fmt: (v) => v + '/' + N, onInput: (v) => { step = v; playing = false; playBtn.textContent = '▶ Replay'; render(); } });
      const playBtn = ui.button('▶ Replay', () => {
        if (playing) { playing = false; playBtn.textContent = '▶ Replay'; return; }
        if (step >= N) { step = 0; stepSl.set(0); }
        playing = true; playBtn.textContent = '⏸ Pause'; render();
      }, 'primary');
      ctx.interval(() => {
        if (!playing) return;
        step = Math.min(N, step + 1); stepSl.set(step);
        if (step >= N) { playing = false; playBtn.textContent = '▶ Replay'; }
        render();
      }, 650);

      function render() {
        hopSl.el.style.display = cfg.type === 'hopping' ? '' : 'none';
        sizeSl.el.style.display = cfg.type === 'session' ? 'none' : '';
        gapSl.el.style.display = cfg.type === 'session' ? '' : 'none';
        latSl.el.style.opacity = cfg.domain === 'event' ? 1 : 0.45;
        const sim = simulate(cfg, step), wins = sim.wins;
        // greedy lane packing so overlapping windows stack
        const laneEnd = [];
        wins.forEach((w) => { let l = laneEnd.findIndex((e) => e <= w.start); if (l < 0) { l = laneEnd.length; } laneEnd[l] = w.end; w.lane = l; });
        const H = 142 + Math.max(1, laneEnd.length) * LANE + 26;
        const s = ui.canvas(720, H);
        // user rows
        [['u1', 46], ['u2', 78]].forEach(([u, y]) => {
          s.appendChild(ui.t(8, y, u, { class: 'bold small', fill: 'var(--muted)' }));
          s.appendChild(svg('line', { x1: XA, y1: y, x2: XB, y2: y, stroke: 'var(--border)', 'stroke-dasharray': '2 4' }));
        });
        // axis
        s.appendChild(svg('line', { x1: XA, y1: 104, x2: XB, y2: 104, stroke: 'var(--muted)', 'stroke-width': 1.3 }));
        for (let t = 0; t <= TMAX; t += 10) {
          s.appendChild(svg('line', { x1: xs(t), y1: 100, x2: xs(t), y2: 108, stroke: 'var(--muted)' }));
          s.appendChild(ui.t(xs(t), 119, t, { anchor: 'middle', class: 'small', fill: 'var(--muted)' }));
        }
                // windows
        const y0 = 142;
        wins.forEach((w, i) => {
          const x1 = xs(w.start), x2 = xs(w.end), y = y0 + w.lane * LANE, c = WCOL[i % WCOL.length], wd = x2 - x1;
          s.appendChild(svg('rect', { x: x1, y, width: Math.max(3, wd), height: LANE - 4, rx: 4, class: 'f-' + c, style: w.closed ? { strokeWidth: 1.4 } : { fillOpacity: 0.35, strokeDasharray: '4 3', strokeWidth: 1.4 } }));
          const n = w.members.length, range = (w.u ? w.u + ': ' : '') + `${w.start}–${w.end}`;
          const txt = (wd >= 118 ? `${range} · n=${n}` : wd >= 52 ? `n=${n}` : String(n)) + (w.corrected ? ' ↻' : '');
          if (wd >= 20) s.appendChild(ui.t(x1 + wd / 2, y + (LANE - 4) / 2 + 1, txt, { anchor: 'middle', class: 'small bold', fill: cv(c) }));
          else s.appendChild(ui.t(x2 + 4, y + (LANE - 4) / 2 + 1, txt, { class: 'small bold', fill: cv(c) }));
        });
        // watermark
        if (sim.W > -Infinity && sim.W >= 0 && sim.W <= TMAX) {
          s.appendChild(svg('line', { x1: xs(sim.W), y1: 22, x2: xs(sim.W), y2: H - 24, stroke: 'var(--c-red)', 'stroke-width': 1.6, 'stroke-dasharray': '5 4' }));
          s.appendChild(ui.t(xs(sim.W) + 5, 14, `watermark ${sim.W}s`, { class: 'small bold', fill: 'var(--c-red)' }));
        }
        s.appendChild(ui.t(XA, H - 10, cfg.domain === 'event' ? 'x-axis = event time (s): when it happened' : 'x-axis = processing time (s): when the processor saw it', { class: 'small', fill: 'var(--muted)' }));
        // events
        EV.forEach((e, i) => {
          const arrived = i < step, inf = sim.info[e.id] || {}, y = e.u === 'u1' ? 46 : 78, t = cfg.domain === 'event' ? e.et : e.pt;
          const dropped = sim.dropped.some((d) => d.id === e.id), corr = sim.corrected.has(e.id);
          const cls = !arrived ? 'f-gray' : dropped ? 'f-red' : corr ? 'f-purple' : inf.ooo ? 'f-amber' : 'f-blue';
          const g = svg('g', { opacity: arrived ? 1 : 0.3 });
          if (cfg.domain === 'processing' && e.pt !== e.et) {
            g.appendChild(svg('line', { x1: xs(e.et), y1: y, x2: xs(e.pt), y2: y, stroke: 'var(--c-red)', 'stroke-dasharray': '3 3', 'stroke-width': 1.3 }));
            g.appendChild(svg('circle', { cx: xs(e.et), cy: y, r: 5, fill: 'none', stroke: 'var(--muted)', 'stroke-dasharray': '2 2' }));
          }
          g.appendChild(svg('circle', { cx: xs(t), cy: y, r: 7, class: cls, style: { strokeWidth: 1.6 } }));
          g.appendChild(ui.t(xs(t), y - 16, e.id, { anchor: 'middle', class: 'small', fill: 'var(--text-soft)' }));
          if (dropped) g.appendChild(ui.t(xs(t), y + 1, '×', { anchor: 'middle', class: 'bold', fill: 'var(--c-red)' }));
          s.appendChild(g);
        });
        stage.innerHTML = ''; stage.appendChild(s);

        // chips: windows and arrival order
        chips.innerHTML = '';
        wins.forEach((w, i) => chips.appendChild(el('span', { class: 'w-pill ' + WCOL[i % WCOL.length], style: Object.assign({ fontFamily: 'var(--mono)', fontWeight: 600, fontSize: '11.5px' }, WCOL[i % WCOL.length] === 'teal' ? { background: 'var(--c-teal-bg)', borderColor: 'var(--c-teal-line)', color: 'var(--c-teal)' } : {}), text: `${w.u ? w.u + ' ' : ''}[${w.start},${w.end}) ${w.members.join(' ')} → ${w.members.length}${w.closed ? '' : ' (open)'}${w.corrected ? ' ↻' : ''}` })));
        if (!wins.length) chips.appendChild(el('span', { class: 'w-note', text: 'no events processed yet' }));
        arrive.innerHTML = ''; arrive.appendChild(el('span', { class: 'w-note', text: 'Arrival order:' }));
        EV.forEach((e, i) => {
          const inf = sim.info[e.id] || {}, dropped = sim.dropped.some((d) => d.id === e.id);
          const col = i >= step ? 'gray' : dropped ? 'red' : sim.corrected.has(e.id) ? 'purple' : inf.ooo ? 'amber' : 'blue';
          arrive.appendChild(el('span', { class: 'w-pill ' + col, style: { opacity: i >= step ? 0.4 : 1, fontFamily: 'var(--mono)', fontSize: '11.5px' }, text: `${e.id}@${e.et}` }));
        });
        explainIt(sim);
      }

      function explainIt(sim) {
        const T = cfg.type, intro = {
          tumbling: `**Tumbling ${cfg.size}s**: fixed length, no overlap. Each event is in exactly one window (its timestamp rounded down to a multiple of ${cfg.size}).`,
          hopping: `**Hopping ${cfg.size}s, hop ${cfg.hop}s**: fixed length but windows overlap, so each event is counted in ${Math.ceil(cfg.size / cfg.hop)} windows (smoother curves).`,
          sliding: `**Sliding ${cfg.size}s**: a window ends at every event and covers the events less than ${cfg.size}s before it. Boundaries follow the data, not a fixed grid.`,
          session: `**Session, ${cfg.gap}s gap**: per user, no fixed length. A session ends after ${cfg.gap}s of inactivity, and a late event can bridge two sessions.`
        }[T];
        const late = EV.slice(0, step).filter((e) => sim.dropped.some((d) => d.id === e.id)).map((e) => e.id);
        const corr = [...sim.corrected];
        let msg = DDIA.inline(intro) + ' ', kind = '';
        if (step === 0) return out.set(msg + 'Press <b>Replay</b> (or drag “events processed”) to watch the stream operator receive events in <i>arrival order</i> and close windows as the watermark advances.', '');
        if (cfg.domain === 'processing') {
          const truth = buildWindows(EV.slice(0, step).map((e) => ({ id: e.id, u: e.u, t: e.et })), cfg), now = buildWindows(EV.slice(0, step).map((e) => ({ id: e.id, u: e.u, t: e.pt })), cfg);
          let wrong;
          if (T === 'tumbling' || T === 'hopping') {
            const sig = (ws, id) => ws.filter((w) => w.members.includes(id)).map((w) => w.start).join(',');
            wrong = EV.slice(0, step).filter((e) => sig(truth, e.id) !== sig(now, e.id)).map((e) => e.id);
            msg += `<b>Processing time</b>: events are bucketed by <i>when they arrived</i>, so nothing is ever “late”, but ${wrong.length ? `<b>${wrong.length}</b> event${wrong.length > 1 ? 's' : ''} (${wrong.join(', ')}) land in the wrong window (dashed red line: happened earlier than it was seen)` : 'no event is misplaced here, since every delay stayed inside a single window'}. A backlog after a redeploy would look like a traffic spike.`;
          } else if (T === 'session') {
            const sig = (w) => w.u + ':' + w.members.slice().sort().join(), have = new Set(now.map(sig)), bad = truth.filter((w) => !have.has(sig(w))).length;
            wrong = bad ? [bad] : [];
            msg += `<b>Processing time</b>: bucketed by arrival, ${bad ? `<b>${bad}</b> of the ${truth.length} real sessions come out different (split or glued to other activity)` : 'every real session is recovered here'}: a delayed event looks like a new burst of user activity.`;
          }
          else msg += `<b>Processing time</b>: each window ends at an <i>arrival</i> and counts arrivals, so delayed events are attributed to the wrong neighbours.`;
          kind = wrong && wrong.length ? 'warn' : '';
        } else if (late.length) {
          msg += `<b>Event time</b> + watermark (newest event time − ${cfg.lateness}s): ${late.join(', ')} arrived after ${late.length > 1 ? 'their windows were' : 'its window was'} already closed, so ${late.length > 1 ? 'they were' : 'it was'} <b>dropped</b> (track this as a metric!). Counts are now too low. Increase the watermark lag (higher latency) or publish corrections.`; kind = 'warn';
        } else if (corr.length) {
          msg += `<b>Event time</b>: ${corr.join(', ')} arrived after ${corr.length > 1 ? 'their windows were' : 'its window was'} closed, so the operator <b>published a correction</b> (↻) and may have to retract the earlier output. Results are right but downstream consumers must handle updates.`; kind = 'good';
        } else {
          const oo = EV.slice(0, step).filter((e) => (sim.info[e.id] || {}).ooo).map((e) => e.id);
          msg += `<b>Event time</b>: windows are assigned from when events <i>happened</i>, even for out-of-order arrivals${oo.length ? ' (' + oo.join(', ') + ')' : ''}. A window closes only once the watermark passes its end, so ${cfg.lateness}s of lateness is enough here, at the cost of waiting.`; kind = 'good';
        }
        out.set(msg, kind);
      }

      root.append(
        el('p', { class: 'w-note', html: DDIA.inline('Pick a window type, then press **Replay**: events arrive *out of order* (amber) and some very late (e5, e11). Flip to **Processing time** or change the **watermark lag** to see what happens to the stragglers.') }),
        ui.row(typeSeg.el, domSeg.el), ui.row(sizeSl.el, hopSl.el, gapSl.el), ui.row(latSl.el, polSeg.el), ui.row(stepSl.el, playBtn, ui.button('Reset', () => { Object.assign(cfg, { type: 'tumbling', domain: 'event', size: 10, hop: 5, gap: 8, lateness: 4, policy: 'drop' }); typeSeg.set('tumbling'); domSeg.set('event'); sizeSl.set(10); hopSl.set(5); gapSl.set(8); latSl.set(4); polSeg.set('drop'); step = N; stepSl.set(N); playing = false; playBtn.textContent = '▶ Replay'; render(); })),
        stage, arrive, el('div', { class: 'w-note', style: { marginTop: '8px' }, text: 'Windows (✓ closed = solid, open = dashed, ↻ = corrected after a straggler):' }), chips, out.el,
        el('p', { class: 'w-note', style: { marginTop: '8px' }, text: 'Dots: blue = on time, amber = out of order, red × = dropped straggler, purple = accepted straggler (correction). The label “e5@9” means event e5 happened at t=9.' }));
      render();
    }
  });

  /* ================================================================== */
  /*  idempotency                                                        */
  /* ================================================================== */
  DDIA.widget('idempotency', {
    title: 'Exactly-once effect: retries, idempotency keys & unique constraints',
    mount(root, ctx) {
      const { ui } = ctx;
      const rng = DDIA.rng(2024);
      const hex4 = () => Math.floor(rng() * 65536).toString(16).padStart(4, '0');
      const PRICE = 10, START = 100, MAXROWS = 9, ROWH = 29;
      let mode = 'key', scen = 'http', idSrc = 'client';
      let rows, ledger, memory, intents, cur, phase, shown, gen, busy, offset;

      function reset() {
        gen = (gen || 0) + 1; busy = false;
        rows = []; ledger = []; memory = new Set(); intents = 0; cur = null; phase = 'idle'; offset = 7; shown = 0;
      }
      const LIFE = () => (scen === 'http' ? ['Client', 'Payment server', 'Database'] : ['Log (broker)', 'Consumer', 'Database']);
      const add = (r) => { r.i = rows.length; rows.push(r); return r; };
      const charge = (id, row) => ledger.push({ id, intent: intents, at: row.i, dup: ledger.some((x) => x.intent === intents) });

      // The server/consumer side. `seen(id)` is checked against what is stored; effects land in the ledger.
      function process(id, from, to) {
        const L = scen === 'http' ? ['key', 'txn'] : ['msg id', 'txn: last_offset +'];
        if (mode === 'none') { charge(id, add({ f: from, t: to, k: 'req', l: `debit $${PRICE}` })); return { dup: false, text: '200 OK' }; }
        if (mode === 'key') {
          if (memory.has(id)) { add({ f: from, t: to, k: 'dim', l: `${L[0]} ${id} already seen: skip debit` }); return { dup: true, text: '200 OK (stored result)' }; }
          charge(id, add({ f: from, t: to, k: 'req', l: `new ${L[0]} → debit, remember ${id}` })); memory.add(id); return { dup: false, text: '200 OK' };
        }
        if (memory.has(id)) { add({ f: from, t: to, k: 'dim', l: 'INSERT … → UNIQUE violation, abort txn' }); return { dup: true, text: '200 OK (already processed)' }; }
        charge(id, add({ f: from, t: to, k: 'req', l: scen === 'http' ? `txn: INSERT request + debit $${PRICE}` : `txn: record offset + debit $${PRICE}` })); memory.add(id); return { dup: false, text: '200 OK' };
      }
      function attempt(id, lose) {
        cur.attempts++;
        if (scen === 'http') {
          add({ f: 0, t: 1, k: 'req', l: `POST /pay $${PRICE} · id ${id}` });
          const r = process(id, 1, 2);
          if (lose) { add({ f: 1, t: 0, k: 'lost', l: r.text + ' (lost in the network)' }); add({ at: 0, k: 'note', l: 'timeout: charged or not? unknown' }); }
          else add({ f: 1, t: 0, k: 'ok', l: r.text });
        } else {
          add({ f: 0, t: 1, k: 'req', l: `${cur.attempts > 1 ? 'redeliver' : 'deliver'} ${id} (offset ${cur.off})` });
          process(id, 1, 2);
          if (lose) add({ at: 1, k: 'note', l: '✗ crash before committing the offset' });
          else add({ f: 1, t: 0, k: 'ok', l: `commit offset ${cur.off + 1}` });
        }
        phase = lose ? 'wait' : 'idle';
      }
      function race() {   // two copies of the same request in flight at the same time (double click)
        intents++; cur = { n: intents, id: 'req-' + hex4(), attempts: 1 };
        add({ f: 0, t: 1, k: 'req', l: `POST /pay · id ${cur.id} (copy 1)` }); add({ f: 0, t: 1, k: 'req', l: `POST /pay · id ${cur.id} (copy 2)` });
        const id = cur.id;
        if (mode === 'none') { charge(id, add({ f: 1, t: 2, k: 'req', l: `debit $${PRICE}` })); charge(id, add({ f: 1, t: 2, k: 'req', l: `debit $${PRICE}` })); }
        else if (mode === 'key') { charge(id, add({ f: 1, t: 2, k: 'req', l: `copy 1: key unseen → debit` })); charge(id, add({ f: 1, t: 2, k: 'req', l: 'copy 2: checked before copy 1 wrote → unseen → debit' })); memory.add(id); }
        else { charge(id, add({ f: 1, t: 2, k: 'req', l: `copy 1: txn INSERT request + debit` })); memory.add(id); add({ f: 1, t: 2, k: 'dim', l: 'copy 2: UNIQUE violation, abort txn' }); }
        add({ f: 1, t: 0, k: 'ok', l: '200 OK (both copies)' });
        phase = 'idle';
      }

      const dupCount = () => ledger.filter((x) => x.dup).length;
      function explain(kind) {
        const dups = dupCount();
        if (kind === 'lost') return scen === 'http'
          ? ['The server <b>did charge</b> the card, but the ack was lost. To the client this looks exactly like “request never arrived”, so it cannot know. All it can do is <b>retry</b>: at-least-once delivery.', 'warn']
          : ['The consumer <b>did debit</b> the account but crashed before committing the offset. The broker still thinks the message is unprocessed and will <b>redeliver</b> it: at-least-once delivery.', 'warn'];
        if (kind === 'race') return dups ? ['Two copies arrived together. ' + (mode === 'key' ? 'An application-level <i>check-then-insert</i> races: both copies saw “unseen”, so the card was charged twice. Only a <b>unique constraint</b> enforced by the database is safe here.' : 'Nothing recognised the duplicate: charged twice.'), 'bad']
          : ['The database accepted only the first <code>INSERT</code> of the request id; the second hit the <b>UNIQUE constraint</b> and its transaction aborted, so there is exactly one debit even under concurrency.', 'good'];
        if (!dups) {
          if (cur.attempts === 1) return ['Paid once. ' + (mode === 'none' ? 'There is no protection yet: try <b>Drop the ack</b> (or the crash) and send again.' : 'The server remembered the request id, ready for a retry.'), 'good'];
          return mode === 'unique'
            ? ['Retry arrived with the same id: the <code>INSERT</code> violated the <b>UNIQUE (request_id)</b> constraint, the txn aborted and the debit never happened twice. At-least-once + idempotent = <b>effectively-once</b>.', 'good']
            : [`The retry carried the same id, so the ${scen === 'http' ? 'server' : 'consumer'} recognised it and returned the stored result <b>without debiting again</b>. <b>At-least-once delivery + idempotent processing = effectively-once</b> (exactly-once <i>effect</i>).`, 'good'];
        }
        if (mode === 'none') return ['<b>No protection:</b> the retry is just another payment, so the customer paid twice for one purchase. Retries are necessary, but not safe unless the operation is idempotent.', 'bad'];
        return ['The retry layer generated a <b>fresh id per attempt</b>, so the server cannot tell it is a duplicate and charges again. The id must be created <b>once by the end client</b> (per user action) and passed all the way through: the <b>end-to-end argument</b>. TCP, proxies or the stream processor alone cannot do it.', 'bad'];
      }

      /* ---------- drawing ---------- */
      const stage = ui.stage(), out = ui.out(''), tables = el('div', { style: { display: 'flex', flexWrap: 'wrap', gap: '12px', marginTop: '10px', alignItems: 'flex-start' } });
      const XS = [110, 360, 610];
      function draw() {
        const vis = rows.slice(0, shown).slice(-MAXROWS), top = 56, H = top + MAXROWS * ROWH + 8, s = ui.canvas(720, H);
        ui.markers(s, 'ip');
        LIFE().forEach((n, i) => {
          s.appendChild(svg('line', { x1: XS[i], y1: 38, x2: XS[i], y2: H - 4, stroke: 'var(--border-strong)', 'stroke-dasharray': '4 4' }));
          s.appendChild(svg('rect', { x: XS[i] - 62, y: 6, width: 124, height: 30, rx: 8, class: ['f-teal', 'f-blue', 'f-purple'][i] }));
          s.appendChild(ui.t(XS[i], 21, n, { anchor: 'middle', class: 'bold' }));
        });
        if (!vis.length) s.appendChild(ui.t(360, H / 2, scen === 'http' ? 'Press “Pay $10” to start' : 'Press “Process next message” to start', { anchor: 'middle', fill: 'var(--muted)' }));
        vis.forEach((r, k) => {
          const y = top + k * ROWH + 12, fresh = r.i === shown - 1;
          if (r.k === 'note') {
            const w = 250, bx0 = Math.max(6, XS[r.at] - w / 2); s.appendChild(svg('rect', { x: bx0, y: y - 12, width: w, height: 24, rx: 6, class: 'f-red', style: { opacity: fresh ? 1 : 0.85 } }));
            s.appendChild(ui.t(bx0 + w / 2, y, r.l, { anchor: 'middle', class: 'small bold', fill: 'var(--c-red)' })); return;
          }
          const x1 = XS[r.f], x2 = XS[r.t], dir = Math.sign(x2 - x1), col = { req: 'blue', ok: 'green', lost: 'red', dim: 'gray' }[r.k];
          const ax = x1 + dir * 4, bx = x2 - dir * 4;
          s.appendChild(svg('line', { x1: ax, y1: y + 6, x2: bx, y2: y + 6, style: { stroke: col === 'gray' ? 'var(--muted)' : cv(col), strokeWidth: fresh ? 2.6 : 1.8, strokeDasharray: r.k === 'lost' ? '5 4' : r.k === 'dim' ? '2 3' : 'none' }, 'marker-end': r.k === 'lost' ? null : `url(#ip-${col})` }));
          if (r.k === 'lost') s.appendChild(ui.t((x1 + x2) / 2, y + 6, '✗', { anchor: 'middle', class: 'bold', fill: 'var(--c-red)' }));
          s.appendChild(ui.t((x1 + x2) / 2, y - 4, r.l, { anchor: 'middle', class: 'small', fill: r.k === 'dim' ? 'var(--muted)' : col === 'red' ? 'var(--c-red)' : 'var(--text)' }));
        });
        return s;
      }
      function mkTable(title, head, body, empty) {
        const t = el('table', { style: { borderCollapse: 'collapse', fontSize: '12.5px', fontFamily: 'var(--mono)' } },
          el('thead', {}, el('tr', {}, ...head.map((h) => el('th', { text: h, style: { textAlign: 'left', padding: '2px 10px 2px 0', color: 'var(--muted)', fontWeight: 600 } })))),
          el('tbody', {}, ...body.map((r) => el('tr', { style: r.bad ? { color: 'var(--c-red)', fontWeight: 700 } : {} }, ...r.cells.map((c) => el('td', { text: c, style: { padding: '2px 10px 2px 0' } }))))));
        return el('div', { style: { border: '1px solid var(--border)', borderRadius: '8px', padding: '8px 12px', minWidth: '210px', background: 'var(--bg-soft)' } },
          el('div', { text: title, style: { fontWeight: 700, fontSize: '13px', marginBottom: '4px' } }), body.length ? t : el('div', { class: 'w-note', text: empty }));
      }
      function render() {
        stage.innerHTML = ''; stage.appendChild(draw());
        const led = ledger.filter((x) => x.at < shown);
        const bal = START - PRICE * led.length, bad = led.some((x) => x.dup);
        tables.innerHTML = '';
        tables.appendChild(el('div', { style: { border: '1px solid ' + (bad ? 'var(--c-red-line)' : 'var(--border)'), background: bad ? 'var(--c-red-bg)' : 'var(--bg-soft)', borderRadius: '8px', padding: '8px 14px', minWidth: '150px' } },
          el('div', { class: 'w-note', text: 'Customer balance' }), el('div', { text: '$' + bal, style: { fontSize: '26px', fontWeight: 800, color: bad ? 'var(--c-red)' : 'var(--text)', fontFamily: 'var(--mono)' } }),
          el('div', { text: bad ? '✗ charged more than once' : led.length ? '✓ one charge per payment' : 'no charges yet', style: { fontSize: '12.5px', fontWeight: 700, color: bad ? 'var(--c-red)' : led.length ? 'var(--c-green)' : 'var(--muted)' } })));
        tables.appendChild(mkTable('Ledger (database)', ['#', 'payment', 'request id', 'amount'], led.map((x, i) => ({ bad: x.dup, cells: [i + 1, '#' + x.intent, x.id, '−$' + PRICE + (x.dup ? '  ✗ dup' : '')] })), 'empty'));
        const mem = [...memory].filter((id) => led.some((x) => x.id === id));
        tables.appendChild(mkTable(mode === 'key' ? (scen === 'http' ? 'Idempotency-key store' : 'Processed message ids') : mode === 'unique' ? (scen === 'http' ? 'requests table (UNIQUE request_id)' : 'processed_offsets (UNIQUE offset)') : 'Server memory', ['id'], mem.map((m) => ({ cells: [m] })), mode === 'none' ? 'nothing remembered, so nothing can be deduplicated' : 'empty'));
        // buttons
        const idle = phase === 'idle' && !busy;
        bSend.disabled = !idle; bRetry.disabled = !(phase === 'wait' && !busy); bRace.disabled = !idle || scen !== 'http';
        bSend.textContent = scen === 'http' ? 'Pay $10' : 'Process next message';
        bRetry.textContent = scen === 'http' ? 'Client retries' : 'Restart consumer (re-poll)';
        faultT.el.lastChild.textContent = ' ' + (scen === 'http' ? 'Drop the ack (response lost)' : 'Crash before offset commit');
        idSeg.el.style.display = scen === 'http' ? '' : 'none'; idLab.style.display = idSeg.el.style.display;
      }
      // reveal rows one by one so the exchange reads like a sequence diagram
      function play(done) {
        const token = ++gen; busy = true;
        const stepIt = () => {
          if (token !== gen) return;
          if (shown < rows.length) { shown++; render(); ctx.timeout(stepIt, 380); }
          else { busy = false; render(); done(); }
        };
        stepIt();
      }
      function finish(kind, extra) { const [m, k] = explain(kind); out.set(m + (extra || ''), k); }

      function sendLogic(lose) {
        intents++;
        cur = { n: intents, attempts: 0, off: offset };
        cur.id = scen === 'http' ? 'req-' + hex4() : 'msg-' + offset; if (scen === 'queue') offset++;
        attempt(cur.id, lose);
      }
      function retryLogic(lose) { attempt(scen === 'queue' || idSrc === 'client' ? cur.id : 'req-' + hex4(), lose); }
      function doSend() { const lose = faultT.get(); faultT.set(false); sendLogic(lose); play(() => finish(lose ? 'lost' : 'ok')); }
      function doRetry() { const lose = faultT.get(); faultT.set(false); retryLogic(lose); play(() => finish(lose ? 'lost' : 'ok')); }
      function doRace() { race(); play(() => finish('race')); }
      // (re)play the canonical story with the current settings: first attempt succeeds but the ack is lost, then retry
      function story(animate) {
        reset(); faultT.set(false);
        sendLogic(true); retryLogic(false);
        if (animate) { shown = 0; play(() => finish('ok')); } else { shown = rows.length; render(); finish('ok'); }
      }

      const protSeg = ui.seg([{ value: 'none', label: 'No protection' }, { value: 'key', label: 'Idempotency key' }, { value: 'unique', label: 'DB unique constraint (txn)' }], mode, (v) => { mode = v; story(true); });
      const scenSeg = ui.seg([{ value: 'http', label: 'Lost response → client retry' }, { value: 'queue', label: 'Consumer crash → redelivery' }], scen, (v) => { scen = v; story(true); });
      const idSeg = ui.seg([{ value: 'client', label: 'end client, once per payment' }, { value: 'attempt', label: 'retry layer, new id per attempt' }], idSrc, (v) => { idSrc = v; story(true); });
      const idLab = el('b', { text: 'Request id generated', style: { fontSize: '13.5px', display: 'none' } });
      const faultT = ui.toggle('Drop the ack (response lost)', false, () => {});
      const bSend = ui.button('Pay $10', doSend, 'primary'), bRetry = ui.button('Client retries', doRetry), bRace = ui.button('Race: 2 copies at once', doRace);
      const bReset = ui.button('Reset (replay the story)', () => story(true));

      reset();
      root.append(
        el('p', { class: 'w-note', html: DDIA.inline('The story below replays whenever you change a setting: the response is **lost**, so the client **retries**. Compare the three protections, then try your own sequence with the buttons.') }),
        ui.row(el('b', { text: 'Scenario', style: { fontSize: '13.5px' } }), scenSeg.el), ui.row(el('b', { text: 'Protection', style: { fontSize: '13.5px' } }), protSeg.el),
        ui.row(idLab, idSeg.el), ui.row(faultT.el, bSend, bRetry, bRace, bReset), stage, tables, out.el);
      idLab.style.display = '';
      story(false);
    }
  });

  /* ================================================================== */
  /*  dataflow-derive                                                    */
  /* ================================================================== */
  const NAMES = ['Ana', 'Ben', 'Cai', 'Dee', 'Eli', 'Fay', 'Gus', 'Hal', 'Ivy', 'Jon'], CITIES = ['Paris', 'Berlin', 'Pune', 'Oslo'];
  const VIEWS = {
    search: { label: 'Search index', sub: 'inverted index', col: 'blue' },
    cache: { label: 'Cache', sub: 'key → profile', col: 'teal' },
    stats: { label: 'Analytics', sub: 'counters & histogram', col: 'purple' },
    recs: { label: 'Recommendations', sub: 'people in same city', col: 'amber' }
  };
  const freshState = () => ({ users: new Map(), signups: 0, updates: 0, deletes: 0 });
  // deterministic state transition: the same events in the same order always give the same state
  function applyEv(st, ev) {
    if (ev.type === 'signup') { st.users.set(ev.id, { name: ev.name, city: ev.city }); st.signups++; }
    else if (ev.type === 'update') { const u = st.users.get(ev.id); if (u) st.users.set(ev.id, { name: u.name, city: ev.city }); st.updates++; }
    else { st.users.delete(ev.id); st.deletes++; }
  }
  const fold = (evs) => { const st = freshState(); evs.forEach((e) => applyEv(st, e)); return st; };
  const usersKey = (st) => [...st.users].sort().map(([id, u]) => `${id}:${u.name}:${u.city}`).join('|');
  const evText = (e) => (e.type === 'signup' ? `signup ${e.id} ${e.name}, ${e.city}` : e.type === 'update' ? `update ${e.id} → ${e.city}` : `delete ${e.id}`);
  const cut = (t, n) => (t.length > n ? t.slice(0, n - 1) + '…' : t);
  function viewLines(key, st) {
    const U = [...st.users].sort((a, b) => a[0].localeCompare(b[0], 'en', { numeric: true }));
    if (key === 'search') {
      const m = new Map(); U.forEach(([id, u]) => [u.city.toLowerCase(), u.name.toLowerCase()].forEach((t) => m.set(t, (m.get(t) || []).concat(id))));
      return [...m].sort((a, b) => a[0].localeCompare(b[0])).map(([t, ids]) => `${t} → ${ids.join(' ')}`);
    }
    if (key === 'cache') return U.map(([id, u]) => `${id} → ${u.name}, ${u.city}`);
    if (key === 'stats') {
      const c = {}; U.forEach(([, u]) => { c[u.city] = (c[u.city] || 0) + 1; });
      return [`+${st.signups} ~${st.updates} −${st.deletes}`, `active users: ${U.length}`].concat(Object.keys(c).sort().map((k) => `${k} ${'■'.repeat(c[k])} ${c[k]}`));
    }
    const g = {}; U.forEach(([, u]) => { (g[u.city] = g[u.city] || []).push(u.name); });
    const pairs = []; Object.keys(g).sort().forEach((c) => { for (let i = 0; i < g[c].length; i++) for (let j = i + 1; j < g[c].length; j++) pairs.push(`${g[c][i]} ↔ ${g[c][j]} · ${c}`); });
    return pairs.length ? pairs : ['(no pairs yet)'];
  }

  DDIA.widget('dataflow-derive', {
    title: 'Derived data: one log, many views (vs dual writes)',
    mount(root, ctx) {
      const { ui } = ctx;
      const rng = DDIA.rng(11);
      let mode = 'log', log, db, views, nextUser, failNext;
      const pick = (a) => a[Math.floor(rng() * a.length)];
      const truthUsers = () => (mode === 'log' ? fold(log) : db);
      const mkView = (key, off, st) => ({ key, off, st: st || freshState(), crashed: false, rebuilding: false, announce: null });

      function init() {
        nextUser = 1; failNext = false;
        const seed = [['signup', 'Ana', 'Paris'], ['signup', 'Ben', 'Berlin'], ['signup', 'Cai', 'Paris'], ['signup', 'Dee', 'Oslo']];
        log = []; db = freshState();
        seed.forEach(([type, name, city]) => log.push({ type, id: 'u' + nextUser++, name, city }));
        log.push({ type: 'update', id: 'u2', city: 'Paris' });
        views = {};
        ['search', 'cache', 'stats'].forEach((k) => { views[k] = mkView(k, log.length, fold(log)); });
        if (mode === 'log') {
          log.push({ type: 'delete', id: 'u1' });
          views.search = mkView('search', log.length, fold(log)); views.stats = mkView('stats', log.length, fold(log));
          views.cache = mkView('cache', 4, fold(log.slice(0, 4))); views.cache.crashed = true;   // the cache consumer died two events ago
        } else { db = fold(log); }
      }

      /* ---------- operations ---------- */
      function newEvent(type) {
        const U = [...truthUsers().users.keys()];
        if (type === 'signup') { const id = 'u' + nextUser; const name = NAMES[(nextUser - 1) % NAMES.length]; nextUser++; return { type, id, name, city: pick(CITIES) }; }
        if (!U.length) return null;
        const id = pick(U);
        if (type === 'delete') return { type, id };
        const cur = truthUsers().users.get(id).city; return { type, id, city: pick(CITIES.filter((c) => c !== cur)) };
      }
      function dualWrite(ev) {   // the application itself writes to every system, one after another
        applyEv(db, ev);
        if (failNext) { failNext = false; failT.set(false); return false; }
        Object.values(views).forEach((v) => applyEv(v.st, ev));
        return true;
      }
      function doEvent(type) {
        const ev = newEvent(type);
        if (!ev) return say.set('There is nobody to ' + (type === 'delete' ? 'delete' : 'update') + ' yet: sign someone up first.', 'warn');
        if (mode === 'log') {
          log.push(ev); render();
          return say.set(`Appended <b>#${log.length - 1} ${evText(ev)}</b> to the log: <b>one write, one place, one order</b>. Each consumer applies it independently and in the same order, so search, cache and analytics converge.` + (type === 'delete' ? ' A deletion is just another event; the history is not lost.' : ''), 'good');
        }
        const ok = dualWrite(ev); render();
        say.set(ok ? `The app wrote the database, then the search index, the cache and the analytics store: <b>4 separate writes</b>, each of which can fail on its own. This time they all succeeded.`
          : `The app wrote the database (<b>${evText(ev)}</b>) and then <b>crashed</b> before updating the other systems. Nothing reports an error, yet search, cache and analytics are now <b>inconsistent</b> with the database, and nothing will ever repair it automatically.`, ok ? '' : 'bad');
      }
      function doRace() {
        const U = [...truthUsers().users.keys()]; if (!U.length) return;
        const id = U[U.length - 1], cur = truthUsers().users.get(id).city, cs = CITIES.filter((c) => c !== cur);
        const A = { type: 'update', id, city: cs[0] }, B = { type: 'update', id, city: cs[1] };
        if (mode === 'log') {
          log.push(A, B); render();
          return say.set(`Two clients concurrently set <b>${id}</b> to ${A.city} (A) and ${B.city} (B). The log fixes <b>one total order</b> (A then B); every consumer applies that same order, so all views agree on <b>${B.city}</b>. They could never disagree with each other.`, 'good');
        }
        applyEv(db, A); applyEv(db, B);
        Object.values(views).forEach((v) => { if (v.key === 'search') { applyEv(v.st, B); applyEv(v.st, A); } else { applyEv(v.st, A); applyEv(v.st, B); } });
        render();
        say.set(`Two clients concurrently set <b>${id}</b> to ${A.city} (A) and ${B.city} (B). The database saw A then B (final: <b>${B.city}</b>), but the search index received them as B then A (final: <b>${A.city}</b>). No error occurred, and the two are <b>permanently inconsistent</b>: with dual writes there is no single order of writes.`, 'bad');
      }
      const target = () => views[viewSel.get()];
      function doCrash() { const v = target(); if (!v) return; v.crashed = true; render(); say.set(`<b>${VIEWS[v.key].label}</b> consumer crashed. Writers don't notice: the log keeps accepting events. This view just goes stale (behind by <b>${log.length - v.off}</b> and growing). No distributed transaction aborts, so a faulty consumer can't take down the others.`, 'warn'); }
      function doResume() { const v = target(); if (!v) return; v.crashed = false; v.announce = `<b>${VIEWS[v.key].label}</b> resumed from its stored offset and replayed what it missed. Because processing is deterministic, it is exactly as if it never stopped.`; render(); say.set(`Resuming <b>${VIEWS[v.key].label}</b> from offset ${v.off}: it will replay ${log.length - v.off} event(s) from the log.`, ''); }
      function doRebuild() {
        const v = target(); if (!v) return; v.st = freshState(); v.off = 0; v.crashed = false; v.rebuilding = true;
        v.announce = `<b>${VIEWS[v.key].label}</b> rebuilt from offset 0: ${log.length} events replayed. Same log + same code = same state. This is how you repair a corrupted view, fix a bug or migrate to a new schema.`;
        render(); say.set(`Throwing away <b>${VIEWS[v.key].label}</b> and replaying the log from <b>offset 0</b>…`, '');
      }
      function doAddView() {
        views.recs = mkView('recs', 0); views.recs.rebuilding = true; viewSel.set('recs');
        views.recs.announce = mode === 'log' ? `<b>Recommendations</b> built from scratch by replaying ${log.length} events: <b>no migration</b>, just a new consumer starting at offset 0 of the log. The old views were untouched.` : null;
        render();
        say.set(mode === 'log' ? 'Adding a derived view: start a new consumer at <b>offset 0</b> and let it replay the log…' : 'There is <b>no log</b> to replay: the new view starts <b>empty</b> and only sees future writes. To fill it you would have to dump the whole database and bulk-load it, then hope no write slipped in between.', mode === 'log' ? '' : 'bad');
      }
      // consumers: each applies up to 2 events per tick from its own offset
      ctx.interval(() => {
        if (mode !== 'log') return;
        let changed = false;
        Object.values(views).forEach((v) => {
          if (v.crashed || v.off >= log.length) return;
          for (let i = 0; i < 2 && v.off < log.length; i++) applyEv(v.st, log[v.off++]);
          changed = true;
          if (v.off >= log.length) { v.rebuilding = false; if (v.announce) { say.set(v.announce, 'good'); v.announce = null; } }
        });
        if (changed) render();
      }, 600);

      /* ---------- drawing ---------- */
      const CARD_W = 166, GAP = 14, CARD_Y = 146, CARD_H = 188, W = 720, H = CARD_Y + CARD_H + 26;
      const stage = ui.stage(), say = ui.out('');
      function status(v) {
        const t = truthUsers();
        if (mode === 'dual') return usersKey(v.st) === usersKey(t) ? ['✓ matches the DB', 'green'] : ['✗ differs from the DB', 'red'];
        const behind = log.length - v.off;
        if (v.crashed) return [`✗ down · behind ${behind}`, 'red'];
        if (v.rebuilding) return [`↻ rebuilding ${v.off}/${log.length}`, 'amber'];
        return behind ? [`… behind by ${behind}`, 'amber'] : ['✓ up to date', 'green'];
      }
      function draw() {
        const s = ui.canvas(W, H); ui.markers(s, 'df');
        // application
        s.appendChild(svg('rect', { x: 6, y: 6, width: 124, height: 80, rx: 10, class: 'f-gray' }));
        s.appendChild(ui.t(68, 30, 'Application', { anchor: 'middle', class: 'bold' }));
        s.appendChild(ui.t(68, 50, 'sign up · edit', { anchor: 'middle', class: 'small', fill: 'var(--muted)' }));
        s.appendChild(ui.t(68, 66, 'delete', { anchor: 'middle', class: 'small', fill: 'var(--muted)' }));
        s.appendChild(svg('line', { x1: 132, y1: 46, x2: 168, y2: 46, style: { stroke: 'var(--muted)', strokeWidth: 2 }, 'marker-end': 'url(#df-gray)' }));
        s.appendChild(ui.t(150, 33, 'write', { anchor: 'middle', class: 'small', fill: 'var(--muted)' }));
        // source of truth
        s.appendChild(svg('rect', { x: 170, y: 6, width: 544, height: 80, rx: 10, class: mode === 'log' ? 'f-blue' : 'f-plain' }));
        const keys = Object.keys(views), cardX = (i) => 7 + i * (CARD_W + GAP), cardC = (i) => cardX(i) + CARD_W / 2;
        if (mode === 'log') {
          s.appendChild(ui.t(180, 18, 'Event log: system of record (append-only, one total order)', { class: 'bold small' }));
          s.appendChild(ui.t(706, 18, '+ signup   ~ update   − delete', { anchor: 'end', class: 'small mono', fill: 'var(--muted)' }));
          const start = Math.max(0, log.length - 15), CW = 34, X0 = 182;
          const bx = (off) => X0 + (Math.max(start, Math.min(off, log.length)) - start) * CW;
          for (let i = start; i < log.length; i++) {
            const e = log[i], x = X0 + (i - start) * CW;
            s.appendChild(svg('rect', { x, y: 27, width: CW - 4, height: 24, rx: 4, class: e.type === 'signup' ? 'f-green' : e.type === 'update' ? 'f-amber' : 'f-red' }));
            s.appendChild(ui.t(x + (CW - 4) / 2, 39, (e.type === 'signup' ? '+' : e.type === 'update' ? '~' : '−') + e.id, { anchor: 'middle', class: 'small bold mono' }));
            s.appendChild(ui.t(x + (CW - 4) / 2, 59, i, { anchor: 'middle', class: 'small', fill: 'var(--muted)' }));
          }
          if (start > 0) s.appendChild(ui.t(X0 - 4, 39, '…', { anchor: 'end', class: 'bold', fill: 'var(--muted)' }));
          if (!log.length) s.appendChild(ui.t(442, 39, '(empty)', { anchor: 'middle', fill: 'var(--muted)' }));
          keys.forEach((k, i) => {
            const v = views[k], x = bx(v.off) + (i - (keys.length - 1) / 2) * 3, col = v.crashed ? 'red' : VIEWS[k].col;
            s.appendChild(svg('polygon', { points: `${x},65 ${x - 5},75 ${x + 5},75`, style: { fill: cv(col) } }));
            const down = v.crashed;
            s.appendChild(svg('line', { x1: x, y1: 76, x2: cardC(i), y2: CARD_Y - 2, style: { stroke: cv(col), strokeWidth: 1.8, strokeDasharray: down ? '5 4' : 'none' }, 'marker-end': `url(#df-${col})` }));
            if (down) s.appendChild(ui.t((x + cardC(i)) / 2, (76 + CARD_Y) / 2, '✕', { anchor: 'middle', class: 'bold', fill: 'var(--c-red)' }));
          });
        } else {
          s.appendChild(ui.t(180, 18, 'Database: system of record (current state only, no history)', { class: 'bold small' }));
          const U = [...db.users].sort((a, b) => a[0].localeCompare(b[0], 'en', { numeric: true }));
          U.slice(0, 8).forEach(([id, u], i) => s.appendChild(ui.t(182 + (i % 4) * 134, 40 + Math.floor(i / 4) * 18, `${id} ${u.name} · ${u.city}`, { class: 'small mono' })));
          if (U.length > 8) s.appendChild(ui.t(704, 74, `+${U.length - 8} more`, { anchor: 'end', class: 'small', fill: 'var(--muted)' }));
          if (!U.length) s.appendChild(ui.t(182, 44, '(no rows)', { fill: 'var(--muted)' }));
          keys.forEach((k, i) => {
            const bad = status(views[k])[1] === 'red';
            s.appendChild(svg('line', { x1: 68, y1: 88, x2: cardC(i), y2: CARD_Y - 2, style: { stroke: bad ? 'var(--c-red)' : 'var(--c-amber)', strokeWidth: 1.6, strokeDasharray: '5 4' }, 'marker-end': `url(#df-${bad ? 'red' : 'amber'})` }));
          });
          s.appendChild(ui.t(214, 104, 'dual writes: the app updates every system itself, separately', { class: 'small bold', fill: 'var(--c-amber)' }));
        }
        // cards
        for (let i = 0; i < 4; i++) {
          const k = Object.keys(VIEWS)[i], v = views[k], x = cardX(i);
          if (!v) { s.appendChild(svg('rect', { x, y: CARD_Y, width: CARD_W, height: CARD_H, rx: 10, fill: 'none', stroke: 'var(--border-strong)', 'stroke-dasharray': '5 4' })); s.appendChild(ui.t(x + CARD_W / 2, CARD_Y + CARD_H / 2, '+ add a derived view', { anchor: 'middle', class: 'small', fill: 'var(--muted)' })); continue; }
          const [stTxt, stCol] = status(v), lines = viewLines(k, v.st);
          s.appendChild(svg('rect', { x, y: CARD_Y, width: CARD_W, height: CARD_H, rx: 10, class: 'f-plain', style: { stroke: stCol === 'red' ? 'var(--c-red)' : cv(VIEWS[k].col), strokeWidth: 2 } }));
          s.appendChild(svg('rect', { x, y: CARD_Y, width: CARD_W, height: 28, rx: 10, class: 'f-' + VIEWS[k].col }));
          s.appendChild(svg('rect', { x, y: CARD_Y + 18, width: CARD_W, height: 10, class: 'f-' + VIEWS[k].col, style: { stroke: 'none' } }));
          s.appendChild(ui.t(x + 10, CARD_Y + 15, VIEWS[k].label, { class: 'bold', fill: cv(VIEWS[k].col) }));
          s.appendChild(ui.t(x + 10, CARD_Y + 43, VIEWS[k].sub, { class: 'small', fill: 'var(--muted)' }));
          s.appendChild(ui.t(x + 10, CARD_Y + 62, stTxt, { class: 'small bold', fill: cv(stCol) }));
          lines.slice(0, 6).forEach((l, j) => s.appendChild(ui.t(x + 10, CARD_Y + 84 + j * 16, cut(l, 24), { class: 'small mono' })));
          if (lines.length > 6) s.appendChild(ui.t(x + 10, CARD_Y + 84 + 6 * 16, `+${lines.length - 6} more`, { class: 'small', fill: 'var(--muted)' }));
        }
        s.appendChild(ui.t(6, H - 10, 'Read path: queries are served from a derived view (precomputed on the write path), never by scanning the log.', { class: 'small', fill: 'var(--muted)' }));
        return s;
      }

      /* ---------- controls ---------- */
      const modeSeg = ui.seg([{ value: 'log', label: 'Log + consumers' }, { value: 'dual', label: 'Dual writes' }], mode, (v) => { mode = v; init(); render(); say.set(mode === 'log' ? 'The application appends <b>one</b> event to the log. The cache consumer is down and 2 events behind: stale, while the others are fine.' : 'The application writes to the database <b>and</b> separately to search, cache and analytics. Try <b>crash between writes</b> or the <b>race</b>.', ''); });
      const viewSel = ui.select('view', Object.keys(VIEWS).map((k) => ({ value: k, label: VIEWS[k].label })), 'cache', () => render());
      const bSign = ui.button('+ User signs up', () => doEvent('signup'), 'primary'), bUpd = ui.button('User updates profile', () => doEvent('update')), bDel = ui.button('User deletes account', () => doEvent('delete'));
      const bCrash = ui.button('Crash consumer', doCrash, 'danger'), bRes = ui.button('Resume', doResume), bReb = ui.button('Rebuild from offset 0', doRebuild);
      const bAdd = ui.button('+ Add derived view: Recommendations', doAddView), bAdd2 = ui.button('+ Add derived view: Recommendations', doAddView), bRace = ui.button('Race: two clients edit one user', doRace);
      const failT = ui.toggle('app crashes between the writes', false, (v) => { failNext = v; });
      const bReset = ui.button('Reset', () => { init(); render(); failT.set(false); say.set('Reset.', ''); });
      const logRow = ui.row(el('b', { text: 'Consumers:', style: { fontSize: '13.5px' } }), viewSel.el, bCrash, bRes, bReb, bAdd);
      const dualRow = ui.row(failT.el, bAdd2);

      function render() {
        stage.innerHTML = ''; stage.appendChild(draw());
        logRow.style.display = mode === 'log' ? '' : 'none'; dualRow.style.display = mode === 'dual' ? '' : 'none';
        const v = views[viewSel.get()];
        bCrash.disabled = !v || v.crashed; bRes.disabled = !v || !v.crashed; bReb.disabled = !v;
        bAdd.disabled = bAdd2.disabled = !!views.recs;
      }

      init();
      root.append(
        el('p', { class: 'w-note', html: DDIA.inline('Add events and watch each **consumer** build its own view from the log. **Crash** one, **rebuild** one from offset 0, or add a brand-new view. Then switch to **Dual writes** to see why writing to each system separately goes wrong.') }),
        ui.row(modeSeg.el, bReset), ui.row(bSign, bUpd, bDel, bRace), logRow, dualRow, stage, say.el);
      render();
      say.set('The <b>cache</b> consumer crashed two events ago: it is stale (u1 still exists, u2 still in Berlin) while search and analytics kept up. The log is the single source of truth; every view is a <b>deterministic function</b> of it.', 'warn');
    }
  });
})();
