/* widgets: replication-lag, quorum, conflict — Chapter 5 (Replication) */
(function () {
  const { el, svg } = DDIA;
  const H = (s) => DDIA.inline(s);

  /* =====================================================================
     replication-lag — leader + 2 followers, async / semi-sync / sync,
     replication lag anomalies, failover.
     Logic: every node has a real log of entry ids; the leader ships entries
     as messages with a delay; followers apply them in order and ack; a write
     is acknowledged to the client only when the nodes required by the mode
     have acked. Failover promotes the live follower with the longest log;
     entries missing from it are lost.
     ===================================================================== */
  DDIA.widget('replication-lag', {
    title: 'Replication lag, failover & read anomalies',
    mount(root, ctx) {
      const { ui } = ctx;
      const TICK = 50, DETECT = 1500;
      let T = 0, st = null;
      const sec = (ms) => (ms / 1000).toFixed(1) + 's';

      /* ---------- controls ---------- */
      const mode = ui.seg([{ value: 'async', label: 'Asynchronous' }, { value: 'semi', label: 'Semi-sync (1 sync follower)' }, { value: 'sync', label: 'Synchronous' }], 'async', () => onMode());
      const d1 = ui.slider('Delay to follower 1', { min: 0.1, max: 6, step: 0.1, value: 1, fmt: (v) => v.toFixed(1) + 's' });
      const d2 = ui.slider('Delay to follower 2', { min: 0.1, max: 6, step: 0.1, value: 3, fmt: (v) => v.toFixed(1) + 's' });
      const bWA = ui.button('Alice posts a comment', () => write('alice'), 'primary');
      const bWB = ui.button('Bob posts a comment', () => write('bob'));
      const bRL = ui.button('Alice reads leader', () => read(-1));
      const bR1 = ui.button('Alice reads follower 1', () => read(0));
      const bR2 = ui.button('Alice reads follower 2', () => read(1));
      const bCL = ui.button('', () => toggle(L()), 'danger');
      const bC1 = ui.button('', () => toggle(folls()[0]), 'danger');
      const bC2 = ui.button('', () => toggle(folls()[1]), 'danger');
      const fixRyw = ui.toggle('Read-your-writes (go to leader if replica is behind)', false, () => fixNote('ryw'));
      const fixMono = ui.toggle('Monotonic reads (pin Alice to one follower)', false, () => fixNote('mono'));
      const stage = ui.stage();
      const strip = el('div', { class: 'w-row', style: { marginTop: '8px', marginBottom: '0' } });
      const out = ui.out();
      const log = ui.log();

      root.appendChild(el('div', { class: 'w-note', style: { marginBottom: '10px' }, html: H('Alice posts a comment and immediately reads from **follower 2**. Then try **Crash leader** right after a write, in each replication mode.') }));
      const lab = (t) => el('span', { class: 'w-note', style: { minWidth: '52px' }, text: t });
      root.appendChild(ui.row(mode.el));
      root.appendChild(ui.row(d1.el, d2.el));
      root.appendChild(ui.row(lab('Write'), bWA, bWB, ui.button('Reset', init)));
      root.appendChild(ui.row(lab('Read'), bRL, bR1, bR2));
      root.appendChild(ui.row(lab('Faults'), bCL, bC1, bC2));
      root.appendChild(ui.row(lab('Fixes'), fixRyw.el, fixMono.el));
      root.appendChild(stage); root.appendChild(strip); root.appendChild(out.el); root.appendChild(log.el);

      /* ---------- model ---------- */
      const L = () => st.nodes[st.leader];
      const folls = () => st.nodes.filter((_, i) => i !== st.leader);
      const delayOf = (n) => 1000 * (folls().indexOf(n) === 1 ? d2.get() : d1.get());
      const nm = (n) => 'node ' + n.id;
      const lbl = (id) => (st.writes[id].by === 'alice' ? 'A' : 'B') + id;
      const lbls = (ids) => ids.map(lbl).join(', ');
      const syncSet = () => {                       // nodes whose ack the leader waits for (null = nobody can ack)
        const up = folls().filter((f) => f.up), m = mode.get();
        if (m === 'async') return [];
        if (m === 'semi') return up.length ? [up[0]] : null;
        return folls();
      };

      function init() {
        T = 0;
        st = { nodes: ['A', 'B', 'C'].map((id) => ({ id, up: true, log: [] })), leader: 0, msgs: [], nextId: 1, writes: {}, ackedPos: { A: 0, B: 0, C: 0 }, nextSend: { A: 3, B: 3, C: 3 }, lastArr: { A: 0, B: 0, C: 0 }, seen: new Set(), lastW: 0, failoverAt: null, stuck: false, flashUntil: 0, readFlash: null };
        for (let k = 0; k < 2; k++) { const id = st.nextId++; st.writes[id] = { id, by: 'bob', acked: true, lost: false }; st.nodes.forEach((n) => n.log.push(id)); }
        st.nodes.forEach((n) => { st.ackedPos[n.id] = 2; });
        log.clear();
        write('bob', true);
        out.set(H(MODE_TXT[mode.get()] + ' Bob just posted **B3**; watch it travel to the followers.'), '');
        render();
      }

      function pump() {
        if (!L().up) return;
        folls().forEach((n) => {
          if (!n.up) return;
          while (st.nextSend[n.id] <= L().log.length) {
            const k = st.nextSend[n.id]++, dur = delayOf(n);
            const arr = Math.max(T + dur, st.lastArr[n.id] + 250);
            st.lastArr[n.id] = arr;
            st.msgs.push({ kind: 'log', from: L().id, to: n.id, k, id: L().log[k - 1], t0: arr - dur, t1: arr });
          }
        });
      }

      function checkCommits() {
        if (!L().up) return;
        const ss = syncSet();
        L().log.forEach((id, i) => {
          const w = st.writes[id];
          if (w.acked || !(ss && ss.every((n) => n.up && st.ackedPos[n.id] >= i + 1))) return;
          w.acked = true;
          log.add(`${sec(T)}  "ok" sent to ${w.by === 'alice' ? 'Alice' : 'Bob'} for ${lbl(id)}` + (ss.length ? ` (after ${ss.map(nm).join(' + ')} confirmed)` : ' (immediately)'), 'good');
        });
      }

      // align a live non-leader node with the leader's log (discard diverged entries, restart catch-up)
      function attach(n) {
        const l = L().log; let p = 0;
        while (p < n.log.length && p < l.length && n.log[p] === l[p]) p++;
        const dropped = n.log.length - p; n.log.length = p;
        st.msgs = st.msgs.filter((m) => m.to !== n.id && m.from !== n.id);
        st.nextSend[n.id] = p + 1; st.ackedPos[n.id] = p; st.lastArr[n.id] = T;
        return dropped;
      }

      function deliver(m) {
        const r = st.nodes.find((n) => n.id === m.to);
        if (!r.up || !L().up) return;
        if (m.kind === 'log') {
          if (L().id !== m.from || r.log.length !== m.k - 1) return;
          r.log.push(m.id);
          st.msgs.push({ kind: 'ack', from: r.id, to: m.from, k: m.k, t0: T, t1: T + Math.max(150, delayOf(r) / 2) });
        } else if (L().id === r.id) {
          st.ackedPos[m.from] = Math.max(st.ackedPos[m.from], m.k);
          checkCommits();
        }
      }

      function doFailover() {
        st.failoverAt = null;
        const old = L(), cands = st.nodes.filter((n, i) => i !== st.leader && n.up);
        if (!cands.length) {
          st.stuck = true;
          log.add(`${sec(T)}  no live follower to promote — the cluster is down`, 'bad');
          out.set(H('**No follower is alive**, so nobody can be promoted: the database is unavailable until a node comes back.'), 'bad');
          return;
        }
        const best = cands.reduce((a, b) => (b.log.length > a.log.length ? b : a));
        const lost = old.log.filter((id) => !best.log.includes(id));
        lost.forEach((id) => { st.writes[id].lost = true; });
        st.leader = st.nodes.indexOf(best); st.stuck = false;
        folls().forEach((n) => { if (n.up) attach(n); });
        pump(); checkCommits();
        const acked = lost.filter((id) => st.writes[id].acked);
        log.add(`${sec(T)}  failover: ${nm(best)} promoted (log length ${best.log.length})` + (lost.length ? `; LOST ${lbls(lost)}` : ''), lost.length ? 'bad' : 'good');
        if (acked.length) out.set(H(`**Failover.** ${nm(best)} had the longest log, so it becomes leader. But **${lbls(acked)}** existed only on the old leader: the client was already told "ok", yet the write is **gone**. When ${nm(old)} returns it must throw those entries away (the book: “discarded writes may violate clients’ durability expectations”).`), 'bad');
        else if (lost.length) out.set(H(`**Failover.** ${nm(best)} is the new leader. ${lbls(lost)} ${lost.length > 1 ? 'were' : 'was'} never acknowledged (the client was still waiting), so no promise was broken — but the write is gone.`), 'warn');
        else out.set(H(`**Failover.** ${nm(best)} had the longest log and becomes leader — **nothing lost**: ` + (mode.get() === 'async' ? 'the followers happened to have caught up. Try again: write, then crash the leader before the delay elapses.' : 'every acknowledged write was already on a surviving follower.')), 'good');
      }

      /* ---------- actions ---------- */
      function write(by, quiet) {
        if (!L().up) return;
        const id = st.nextId++, who = by === 'alice' ? 'Alice' : 'Bob';
        st.writes[id] = { id, by, acked: false, lost: false };
        L().log.push(id); if (by === 'alice') st.lastW = id;
        st.flashUntil = T + 600;
        log.add(`${sec(T)}  ${who} writes ${lbl(id)} → ${nm(L())}`);
        pump(); checkCommits();
        if (!quiet) {
          const w = st.writes[id], ss = syncSet();
          if (w.acked) out.set(H(`${who} posts **${lbl(id)}**. The leader appends it and answers "ok" **immediately** (async). The followers receive it later (follower 1 in ${sec(delayOf(folls()[0]))}, follower 2 in ${sec(delayOf(folls()[1]))}): until then a read from them is **stale**, and if the leader dies now the write is lost.`), 'warn');
          else out.set(H(`${who} posts **${lbl(id)}**, but the client keeps **waiting**: the leader needs ` + (ss ? ss.map(nm).join(' and ') + ' to confirm' : 'a follower to confirm (none is alive)') + `. That wait is the price of synchronous replication.`), 'warn');
        }
        render();
      }

      function read(slot) {
        let n = slot < 0 ? L() : folls()[slot];
        if (!n.up) return;
        const route = [];
        if (slot >= 0 && fixMono.get()) {
          const p = folls().find((f) => f.up);
          if (p && p !== n) { route.push(`monotonic-reads fix: Alice is pinned to ${nm(p)}, so her request went there`); n = p; }
        }
        const lw = st.lastW && !st.writes[st.lastW].lost ? st.lastW : 0;
        if (fixRyw.get() && lw && !n.log.includes(lw)) {
          const h = L().up ? L() : st.nodes.find((x) => x.up && x.log.includes(lw));
          if (h) { route.push(`read-your-writes fix: ${nm(n)} is behind Alice’s last write ${lbl(lw)}, so the read was routed to ${nm(h)}`); n = h; }
        }
        const ids = n.log.slice();
        const ref = L().up ? L().log : st.nodes.filter((x) => x.up).reduce((a, b) => (b.log.length > a.log.length ? b : a)).log;
        const missing = ref.filter((id) => !ids.includes(id));
        const gone = [...st.seen].filter((id) => !st.writes[id].lost && !ids.includes(id));
        const flags = [];
        if (missing.length && n !== L()) flags.push(`**Stale read**: ${nm(n)} is ${missing.length} write${missing.length > 1 ? 's' : ''} behind the leader (missing ${lbls(missing)}).`);
        if (lw && !ids.includes(lw)) flags.push(`**Read-your-writes violated**: Alice’s own comment ${lbl(lw)} is missing — to her it looks like her post vanished.`);
        if (gone.length) flags.push(`**Monotonic reads violated**: Alice already saw ${lbls(gone)}, but this replica doesn’t have ${gone.length > 1 ? 'them' : 'it'} — she sees time move backwards.`);
        ids.forEach((id) => st.seen.add(id));
        st.readFlash = { id: n.id, until: T + 1200 };
        const head = `Alice read **${nm(n)}** (${n === L() ? 'leader' : 'follower ' + (folls().indexOf(n) + 1)}) and got [${lbls(ids)}].`;
        const rt = route.length ? ' *' + route.join('; ') + '.* ' : '';
        log.add(`${sec(T)}  Alice reads ${nm(n)} → [${ids.map(lbl).join(' ')}]` + (flags.length ? '  ✗ anomaly' : ''), flags.length ? 'bad' : '');
        if (flags.length) out.set(H(head + rt) + '<br>' + flags.map(H).join('<br>'), 'bad');
        else out.set(H(head + rt + ' Fresh: it matches the leader' + (n === L() ? '.' : ' — this follower had already caught up. Read again right after a write to catch it lagging.')), 'good');
        render();
      }

      function toggle(n) {
        if (n.up) {
          n.up = false; st.msgs = st.msgs.filter((m) => m.from !== n.id && m.to !== n.id);
          if (n === L()) {
            st.failoverAt = T + DETECT;
            log.add(`${sec(T)}  ${nm(n)} (leader) crashed`, 'bad');
            out.set(H(`**Leader ${n.id} crashed.** Replication messages still in flight died with it. Followers can only notice by **timeout** (the book suggests ~30 s; shortened here), so for a moment there is **no leader** and writes are rejected. Then the most up-to-date follower is promoted.`), 'warn');
          } else {
            const m = mode.get();
            log.add(`${sec(T)}  ${nm(n)} (follower) crashed`, 'warn');
            out.set(H(`**${nm(n)} crashed.** ` + (m === 'async' ? 'The leader keeps accepting writes — async replication never waits for followers. When the node returns it uses **catch-up recovery**: it asks for everything after its last log position.' : m === 'semi' ? 'The leader still has one live follower to wait for; if this was the sync follower, the other follower takes over that role.' : '**Every** follower must ack in synchronous mode, so writes now **block** until it returns: one node outage grinds the whole system to a halt.')), m === 'sync' ? 'bad' : 'warn');
          }
        } else {
          n.up = true;
          if (n === L()) {
            st.failoverAt = null; st.stuck = false;
            folls().forEach((f) => { if (f.up) attach(f); });
            pump(); checkCommits();
            log.add(`${sec(T)}  ${nm(n)} (leader) is back before failover happened`, 'good');
            out.set(H(`${nm(n)} came back before the failover timeout, so it simply stays leader. Followers resume from their log positions.`), 'good');
          } else if (L().up) {
            const dropped = attach(n); pump(); checkCommits();
            log.add(`${sec(T)}  ${nm(n)} rejoined as follower` + (dropped ? `, discarded ${dropped} diverged entr${dropped > 1 ? 'ies' : 'y'}` : ''), dropped ? 'warn' : 'good');
            out.set(H(dropped ? `**${nm(n)} rejoins as a follower.** It had ${dropped} entr${dropped > 1 ? 'ies' : 'y'} the new leader never saw: they are **discarded** (red chips) — this is the old leader’s un-replicated tail. It then catches up from the new leader’s log.` : `**${nm(n)} is back.** Catch-up recovery: it knows its last processed log position, asks the leader for everything after it, and replays the missing entries.`), dropped ? 'warn' : 'good');
          } else {
            if (st.stuck || st.failoverAt == null) st.failoverAt = T + 300;
            out.set(H(`${nm(n)} is back; with the leader still down it can now be elected.`), 'warn');
          }
        }
        render();
      }

      function onMode() { if (!st) return; checkCommits(); pump(); out.set(H(MODE_TXT[mode.get()]), mode.get() === 'async' ? 'warn' : 'good'); render(); }
      function fixNote(k) {
        out.set(k === 'ryw'
          ? H(fixRyw.get() ? '**Read-your-writes on.** Alice remembers the log position of her last write; if the replica she is about to read has not reached it, the read goes to the leader instead (book: “remember the timestamp of the most recent write”).' : 'Read-your-writes off: Alice may read a follower that has not seen her own write yet.')
          : H(fixMono.get() ? '**Monotonic reads on.** Alice always reads from the same follower (chosen by user, not at random), so she never moves from a fresh replica to a staler one — unless that replica fails and she is re-routed.' : 'Monotonic reads off: reads alternate between followers with different lag, so Alice can see time go backwards.'), fixRyw.get() || fixMono.get() ? 'good' : '');
      }

      /* ---------- time ---------- */
      function tick() {
        T += TICK;
        let changed = false;
        if (st.failoverAt != null && T >= st.failoverAt) { doFailover(); changed = true; }
        const due = st.msgs.filter((m) => m.t1 <= T).sort((a, b) => a.t1 - b.t1);
        if (due.length) { st.msgs = st.msgs.filter((m) => m.t1 > T); due.forEach(deliver); changed = true; }
        if (changed || st.msgs.length || st.failoverAt != null || T <= Math.max(st.flashUntil, st.readFlash ? st.readFlash.until : 0) + TICK) render();
      }

      /* ---------- drawing ---------- */
      const BOX = { l: { x: 20, y: 118, w: 250, h: 112 }, f: [{ x: 450, y: 12, w: 250, h: 112 }, { x: 450, y: 206, w: 250, h: 112 }] };
      const PORT = [{ a: [270, 160], b: [450, 68] }, { a: [270, 190], b: [450, 262] }];
      function drawNode(s, n, b, isLeader) {
        const ldr = L(), diverged = (id) => n !== ldr && !ldr.log.includes(id);
        const cls = !n.up ? 'f-gray' : isLeader ? 'f-blue' : 'f-plain';
        s.appendChild(svg('rect', { x: b.x, y: b.y, width: b.w, height: b.h, rx: 12, class: cls, 'stroke-width': isLeader ? 2 : 1.5, 'stroke-dasharray': n.up ? null : '6 4' }));
        if (st.readFlash && st.readFlash.id === n.id && T < st.readFlash.until) s.appendChild(svg('rect', { x: b.x - 3, y: b.y - 3, width: b.w + 6, height: b.h + 6, rx: 14, class: 's-teal', fill: 'none', 'stroke-width': 3.5 }));
        s.appendChild(ui.t(b.x + 12, b.y + 18, 'Node ' + n.id, { class: 'bold' }));
        const tag = !n.up ? 'DOWN' : isLeader ? 'LEADER' : 'follower ' + (folls().indexOf(n) + 1);
        const tw = tag.length * 7 + 14;
        s.appendChild(svg('rect', { x: b.x + b.w - tw - 10, y: b.y + 7, width: tw, height: 20, rx: 10, class: !n.up ? 'f-red' : isLeader ? 'f-blue' : 'f-gray' }));
        s.appendChild(ui.t(b.x + b.w - tw / 2 - 10, b.y + 17, tag, { anchor: 'middle', class: 'bold small ' + (!n.up ? 't-red' : isLeader ? 't-blue' : 't-soft') }));
        const long = n.log.length > 8, shown = long ? n.log.slice(-7) : n.log;
        let x = b.x + 12; const y = b.y + 38;
        if (long) { s.appendChild(ui.t(x + 9, y + 11, '…', { anchor: 'middle', class: 'bold' })); x += 24; }
        const g = svg('g', { opacity: n.up ? 1 : 0.55 });
        shown.forEach((id) => {
          const w = st.writes[id];
          g.appendChild(svg('rect', { x, y, width: 26, height: 22, rx: 5, class: diverged(id) ? 'f-red' : w.acked ? 'f-green' : 'f-amber' }));
          g.appendChild(ui.t(x + 13, y + 11.5, lbl(id), { anchor: 'middle', class: 'small bold mono' }));
          x += 28;
        });
        s.appendChild(g);
        s.appendChild(ui.t(b.x + 12, b.y + 78, 'log position ' + n.log.length, { class: 'small mono t-soft' }));
        let info = '', icls = 't-soft';
        if (!n.up) { info = isLeader && st.failoverAt != null ? 'failover in ' + sec(Math.max(0, st.failoverAt - T)) : isLeader && st.stuck ? 'no one to promote' : 'offline'; icls = 't-red'; }
        else if (isLeader) { const p = L().log.filter((id) => !st.writes[id].acked).length; info = p ? `waiting for ack: ${p} write${p > 1 ? 's' : ''}` : 'all writes acknowledged'; icls = p ? 't-amber' : 't-green'; }
        else if (ldr.up) { const lag = ldr.log.length - n.log.length; info = lag > 0 ? `lag: ${lag} entr${lag > 1 ? 'ies' : 'y'} behind` : 'in sync with leader'; icls = lag > 0 ? 't-amber' : 't-green'; if (n.log.some(diverged)) { info = 'has entries the leader lacks'; icls = 't-red'; } }
        s.appendChild(ui.t(b.x + 12, b.y + 98, info, { class: 'small bold ' + icls }));
      }

      function render() {
        const s = ui.canvas(720, 330); ui.markers(s, 'rl');
        const ldr = L(), fl = folls(), ss = syncSet() || [];
        // client box + write arrow
        s.appendChild(svg('rect', { x: 20, y: 10, width: 250, height: 58, rx: 12, class: 'f-teal' }));
        s.appendChild(ui.t(145, 28, 'Clients', { anchor: 'middle', class: 'bold' }));
        s.appendChild(ui.t(145, 49, 'Alice (writes + reads) · Bob (writes)', { anchor: 'middle', class: 'small t-soft' }));
        const hot = T < st.flashUntil;
        s.appendChild(svg('line', { x1: 145, y1: 70, x2: 145, y2: 114, class: hot ? 's-blue' : 's-gray', 'stroke-width': hot ? 3 : 1.5, 'marker-end': `url(#rl-${hot ? 'blue' : 'gray'})` }));
        s.appendChild(ui.t(155, 92, 'writes → leader', { class: 'small t-soft' }));
        // links
        fl.forEach((n, k) => {
          const P = PORT[k], isSync = ss.includes(n), col = isSync ? 'purple' : 'gray';
          s.appendChild(svg('line', { x1: P.a[0], y1: P.a[1], x2: P.b[0] - 3, y2: P.b[1], class: 's-' + col, 'stroke-width': isSync ? 2 : 1.5, 'stroke-dasharray': isSync ? null : '5 4', 'marker-end': `url(#rl-${col})` }));
          s.appendChild(ui.t((P.a[0] + P.b[0]) / 2 - 8, (P.a[1] + P.b[1]) / 2 + (k === 0 ? 30 : -30), `${isSync ? 'sync' : 'async'} · ${sec(delayOf(n))}`, { anchor: 'middle', class: 'small bold ' + (isSync ? 't-purple' : 't-soft') }));
        });
        drawNode(s, ldr, BOX.l, true);
        fl.forEach((n, k) => drawNode(s, n, BOX.f[k], false));
        // messages in flight
        st.msgs.forEach((m) => {
          if (T < m.t0) return;
          const k = fl.findIndex((n) => n.id === (m.kind === 'log' ? m.to : m.from)); if (k < 0) return;
          const P = PORT[k], p = ui.clamp((T - m.t0) / Math.max(1, m.t1 - m.t0), 0, 1), q = m.kind === 'log' ? p : 1 - p;
          const x = P.a[0] + (P.b[0] - P.a[0]) * q, y = P.a[1] + (P.b[1] - P.a[1]) * q + (m.kind === 'ack' ? 16 : (m.k % 2 ? -11 : 11));
          if (m.kind === 'log') { s.appendChild(svg('rect', { x: x - 15, y: y - 10, width: 30, height: 20, rx: 6, class: 'f-amber' })); s.appendChild(ui.t(x, y + 0.5, lbl(m.id), { anchor: 'middle', class: 'small bold mono t-amber' })); }
          else { s.appendChild(svg('circle', { cx: x, cy: y, r: 7, class: 'f-green' })); s.appendChild(ui.t(x, y + 0.5, '✓', { anchor: 'middle', class: 'small bold t-green' })); }
        });
        stage.innerHTML = ''; stage.appendChild(s);
        // status strip
        strip.innerHTML = '';
        const lostIds = Object.values(st.writes).filter((w) => w.lost);
        strip.appendChild(ui.pill('Alice’s last write: ' + (st.lastW ? lbl(st.lastW) : 'none yet'), 'blue'));
        strip.appendChild(ui.pill('Alice has seen: ' + ([...st.seen].filter((id) => !st.writes[id].lost).map(lbl).join(' ') || 'nothing yet'), 'blue'));
        strip.appendChild(ui.pill(lostIds.length ? 'lost writes: ' + lostIds.map((w) => lbl(w.id)).join(' ') : 'lost writes: none', lostIds.length ? 'red' : 'green'));
        strip.appendChild(el('span', { class: 'w-note', text: 'chips: green = acknowledged, amber = waiting for ack, red = lost/diverged' }));
        // buttons
        const lu = ldr.up;
        bWA.disabled = bWB.disabled = !lu; bRL.disabled = !lu;
        bR1.disabled = !fl[0].up; bR2.disabled = !fl[1].up;
        const cap = (b, n, name) => { b.textContent = (n.up ? 'Crash ' : 'Revive ') + name + ' (' + n.id + ')'; b.className = 'w-btn' + (n.up ? ' danger' : ''); };
        cap(bCL, ldr, 'leader'); cap(bC1, fl[0], 'follower 1'); cap(bC2, fl[1], 'follower 2');
      }

      const MODE_TXT = {
        async: '**Asynchronous.** The leader says “ok” as soon as it has written locally and ships the log in the background. Fast and never blocked by a slow follower — but writes not yet replicated are lost if the leader dies.',
        semi: '**Semi-synchronous.** The leader waits for **one** follower (the sync follower, purple link) before saying “ok”, so every acknowledged write lives on at least two nodes. If the sync follower fails, another follower is made synchronous.',
        sync: '**Fully synchronous.** The leader waits for **every** follower. Nothing acknowledged can be lost — but one dead or slow follower stops all writes.'
      };

      init();
      ctx.interval(tick, TICK);
    }
  });

  /* =====================================================================
     quorum — leaderless (Dynamo-style) replication.
     n home replicas each store (version, value). A write is applied on the
     replicas that are reachable and fast ("up"); it succeeds if >= w acked.
     A read asks r replicas and keeps the highest version. Overlap, stale
     reads, read repair, anti-entropy, sloppy quorum + hinted handoff are all
     computed from the real per-node state.
     ===================================================================== */
  DDIA.widget('quorum', {
    title: 'Quorum explorer: n, w, r',
    mount(root, ctx) {
      const { ui } = ctx;
      const MAXN = 7, XN = 3;
      const VALS = ['apple', 'banana', 'cherry', 'date', 'elder', 'fig', 'grape', 'honey', 'iris', 'jade'];
      const valFor = (v) => VALS[(v - 1) % VALS.length];
      const rnd = DDIA.rng(2024);
      let S;
      const N = (i) => 'node ' + (i + 1);
      const names = (a) => a.map(N).join(', ');

      const nSl = ui.slider('n (replicas)', { min: 3, max: 7, value: 3, onInput: (v) => onN(v) });
      const wSl = ui.slider('w (write acks)', { min: 1, max: 3, value: 2, onInput: () => paint() });
      const rSl = ui.slider('r (nodes read)', { min: 1, max: 3, value: 2, onInput: () => paint() });
      const readMode = ui.seg([{ value: 'random', label: 'Read random nodes' }, { value: 'worst', label: 'Read the unluckiest nodes' }], 'random');
      const repair = ui.toggle('Read repair', false, () => out.set(H(repair.get() ? '**Read repair on.** When a read sees a stale reply, the client writes the newest value back to that replica (only to replicas it actually queried).' : 'Read repair off: stale replicas stay stale until anti-entropy or a later write fixes them.'), ''));
      const sloppyT = ui.toggle('Sloppy quorum', false, () => { out.set(H(sloppyT.get() ? '**Sloppy quorum on.** If too few home nodes are reachable, the write goes to other reachable nodes (grey “fallback” nodes below) that hold a **hint**. Try: take two nodes down, then Write.' : 'Sloppy quorum off: only the n home nodes count, so a write needs w of *them*.'), ''); paint(); });
      const bW = ui.button('Write', () => doWrite(false), 'primary');
      const bR = ui.button('Read', doRead, 'primary');
      const bAE = ui.button('Run anti-entropy', antiEntropy);
      const bHH = ui.button('Hinted handoff', handoff);
      const pills = el('div', { class: 'w-row', style: { marginBottom: '8px' } });
      const stage = ui.stage();
      const out = ui.out();

      root.appendChild(el('div', { class: 'w-note', style: { marginBottom: '10px' }, html: H('Click a node to cycle **up → slow → down**, press **Write**, then **Read**. Lower `r` or `w` until a read comes back stale.') }));
      root.appendChild(ui.row(nSl.el, wSl.el, rSl.el));
      root.appendChild(ui.row(readMode.el, repair.el, sloppyT.el));
      root.appendChild(ui.row(bW, bR, bAE, bHH, ui.button('Reset', init)));
      root.appendChild(pills); root.appendChild(stage);
      root.appendChild(el('div', { class: 'w-note', style: { marginTop: '6px' }, html: H('Node colour: **green** = holds the latest acknowledged write, **red** = stale. Dashed = slow (misses writes but still answers reads). **W** = acked the last write, **R** = in the last read set.') }));
      root.appendChild(out.el);

      function onN(v) {
        [wSl, rSl].forEach((s) => { s.el.querySelector('input').max = v; });
        const m = Math.floor(v / 2) + 1; wSl.set(m); rSl.set(m);
        init();
      }

      function init() {
        const n = nSl.get();
        S = { nodes: Array.from({ length: MAXN }, () => ({ ver: 1, val: valFor(1), health: 'up' })), extras: Array.from({ length: XN }, () => ({ hints: [] })), attempt: 1, committed: 1, cw: 1, lastW: [], lastR: null, op: null };
        S.nodes[n - 1].health = 'slow';
        doWrite(true);
        out.set(H(`Node ${n} is **slow**: it missed the latest write (v2) and still holds v1 (red). With n = ${n}, w = ${wSl.get()}, r = ${rSl.get()}, press **Read** a few times. Then set w and r to 1 and try again.`), '');
        paint();
      }

      function cycle(i) {
        const nd = S.nodes[i], n = nSl.get(), w = wSl.get(), r = rSl.get();
        nd.health = { up: 'slow', slow: 'down', down: 'up' }[nd.health];
        S.op = null;
        out.set(H(nd.health === 'slow' ? `**${N(i)} is slow**: alive but writes sent to it arrive too late, so it will **miss** them and go stale. It still answers reads — with whatever it has.`
          : nd.health === 'down' ? `**${N(i)} is down**: it neither gets writes nor answers reads. Writes tolerate **n − w = ${n - w}** down node${n - w === 1 ? '' : 's'}, reads tolerate **n − r = ${n - r}**.`
          : `**${N(i)} is up again.** It kept its old data (v${nd.ver}), so reading it can return a stale value until read repair, anti-entropy or hinted handoff updates it.`), nd.health === 'down' ? 'warn' : '');
        paint();
      }

      function doWrite(quiet) {
        const n = nSl.get(), w = wSl.get(), r = rSl.get(), sloppy = sloppyT.get();
        const ver = ++S.attempt, val = valFor(ver), reached = [], missed = [], hinted = [];
        for (let i = 0; i < n; i++) (S.nodes[i].health === 'up' ? reached : missed).push(i);
        reached.forEach((i) => { S.nodes[i].ver = ver; S.nodes[i].val = val; });
        let acks = reached.length;
        if (sloppy && acks < w) {
          for (let x = 0; x < XN && acks < w && x < missed.length; x++) {
            S.extras[x].hints = S.extras[x].hints.filter((h) => h.target !== missed[x]);
            S.extras[x].hints.push({ target: missed[x], ver, val });
            hinted.push({ x, target: missed[x] }); acks++;
          }
        }
        const ok = acks >= w;
        if (ok) { S.committed = ver; S.cw = w; }
        S.lastW = reached.slice(); S.lastR = null;
        S.op = { type: 'write', ver, reached, missed, hinted, ok };
        if (!quiet) {
          const lead = `**Write v${ver} “${val}”** was sent to all ${n} home nodes; ${reached.length} acked`;
          const q = w + r > n ? `Because w + r = ${w + r} > n = ${n}, any read of ${r} nodes must touch at least one node holding v${ver}.` : `But w + r = ${w + r} ≤ n = ${n}: a read of ${r} node${r > 1 ? 's' : ''} can miss every fresh node.`;
          if (ok && hinted.length) out.set(H(`${lead}, only ${reached.length} < w = ${w}. **Sloppy quorum:** the client also wrote to ${hinted.length} fallback node${hinted.length > 1 ? 's' : ''} that ${hinted.length > 1 ? 'hold hints' : 'holds a hint'} for ${names(hinted.map((h) => h.target))}, so the write **succeeds** — but the value now lives partly *outside* the home nodes. Even though w + r = ${w + r} ${w + r > n ? '> n' : '≤ n'}, a read can miss it until **hinted handoff** delivers the hints.`), 'warn');
          else if (ok) out.set(H(`${lead} (needed w = ${w}) → success. ${missed.length ? names(missed) + ' missed it and ' + (missed.length > 1 ? 'hold' : 'holds') + ' an older version.' : 'Every replica has it.'} ${q}`), w + r > n ? 'good' : 'warn');
          else out.set(H(`${lead}, but w = ${w} are required → the write **fails** and the client gets an error. It is **not rolled back**: ${reached.length ? names(reached) + ' keep' + (reached.length > 1 ? '' : 's') + ' v' + ver + ', so a later read may or may not return it' : 'no replica applied it'}. Fix: bring nodes up, lower w, or enable sloppy quorum.`), 'bad');
        }
        paint();
      }

      function doRead() {
        const n = nSl.get(), w = wSl.get(), r = rSl.get(), sloppy = sloppyT.get();
        const cand = [];
        for (let i = 0; i < n; i++) if (S.nodes[i].health !== 'down') cand.push({ home: true, i, ver: S.nodes[i].ver, val: S.nodes[i].val });
        if (sloppy && cand.length < r) S.extras.forEach((e, x) => { if (e.hints.length) { const h = e.hints.reduce((a, b) => (b.ver > a.ver ? b : a)); cand.push({ home: false, x, ver: h.ver, val: h.val }); } });
        S.lastR = null;
        if (cand.length < r) {
          S.op = { type: 'read', pick: null };
          out.set(H(`Only **${cand.length}** replica${cand.length === 1 ? '' : 's'} can answer but r = ${r} are required → the read **fails** with an error. That is the availability cost of a large r (reads tolerate n − r = ${n - r} down nodes).`), 'bad');
          return paint();
        }
        let pick;
        if (readMode.get() === 'worst') pick = cand.slice().sort((a, b) => a.ver - b.ver).slice(0, r);
        else { const pool = cand.slice(); pick = []; while (pick.length < r) pick.push(pool.splice(Math.floor(rnd() * pool.length), 1)[0]); }
        const res = pick.reduce((a, b) => (b.ver > a.ver ? b : a));
        const nm = (p) => (p.home ? N(p.i) : 'fallback ' + (p.x + 1));
        const holders = pick.filter((p) => p.ver >= S.committed);
        const stale = res.ver < S.committed;
        const repaired = [];
        if (repair.get()) pick.forEach((p) => { if (p.home && p.ver < res.ver) { S.nodes[p.i].ver = res.ver; S.nodes[p.i].val = res.val; repaired.push(p.i); } });
        S.lastR = pick; S.op = { type: 'read', pick };
        const replies = pick.map((p) => `${nm(p)} → v${p.ver}`).join(', ');
        let msg = `Read asked ${pick.map(nm).join(', ')}: ${replies}. The client keeps the highest version: **v${res.ver} “${res.val}”**. `;
        if (!stale) msg += `✓ **Up to date** — v${S.committed} is the latest acknowledged write and ${holders.length} node${holders.length > 1 ? 's' : ''} in the read set hold${holders.length > 1 ? '' : 's'} it (the read/write **overlap**).` + (S.cw + r <= n ? ` Lucky: that write was acked with w = ${S.cw}, and ${S.cw} + r = ${S.cw + r} ≤ n = ${n} guarantees nothing — switch to “unluckiest nodes”.` : '');
        else {
          const hintOnly = S.extras.some((e) => e.hints.some((h) => h.ver >= S.committed));
          msg += `✗ **Stale read!** The latest acknowledged write is v${S.committed} “${valFor(S.committed)}”, but none of the nodes asked has it. ` + (S.cw + r <= n ? `That write was acknowledged with w = ${S.cw}; ${S.cw} + r = ${S.cw + r} ≤ n = ${n}, so the read set and the write set need not overlap.` : hintOnly ? `The write went to fallback nodes (sloppy quorum), outside the home nodes we read: no overlap guarantee until hinted handoff completes.` : 'The fresh copies are on nodes outside this read set.');
        }
        if (repaired.length) msg += ` **Read repair:** v${res.ver} written back to ${names(repaired)}.`;
        out.set(H(msg), stale ? 'bad' : 'good');
        paint();
      }

      function antiEntropy() {
        const n = nSl.get(); let best = null, fixed = [];
        for (let i = 0; i < n; i++) if (S.nodes[i].health !== 'down' && (!best || S.nodes[i].ver > best.ver)) best = S.nodes[i];
        if (best) for (let i = 0; i < n; i++) { const nd = S.nodes[i]; if (nd.health !== 'down' && nd.ver < best.ver) { nd.ver = best.ver; nd.val = best.val; fixed.push(i); } }
        S.op = null;
        out.set(H(fixed.length ? `**Anti-entropy:** a background process compared replicas and copied v${best.ver} to ${names(fixed)} — in no particular order and possibly long after the write. Down nodes can’t be fixed until they return.` : 'Anti-entropy found nothing to copy: all reachable replicas already agree.'), fixed.length ? 'good' : '');
        paint();
      }

      function handoff() {
        const n = nSl.get(), done = [], pending = [];
        S.extras.forEach((e) => { e.hints = e.hints.filter((h) => {
          const nd = S.nodes[h.target];
          if (h.target < n && nd.health === 'up') { if (h.ver > nd.ver) { nd.ver = h.ver; nd.val = h.val; } done.push(h.target); return false; }
          pending.push(h.target); return true;
        }); });
        S.op = null;
        out.set(H(done.length ? `**Hinted handoff:** the fallback nodes sent their stored writes home to ${names([...new Set(done)])}. Those replicas are fresh again, and the normal quorum guarantee is restored` + (pending.length ? `; hints for ${names([...new Set(pending)])} wait until those nodes are up.` : '.') : `Nothing delivered: the target node${pending.length > 1 ? 's' : ''} ${names([...new Set(pending)])} must be **up** first.`), done.length ? 'good' : 'warn');
        paint();
      }

      function paint() {
        const n = nSl.get(), w = wSl.get(), r = rSl.get(), sloppy = sloppyT.get(), ok = w + r > n;
        const home = S.nodes.slice(0, n), up = home.filter((x) => x.health === 'up').length, ans = home.filter((x) => x.health !== 'down').length;
        const canW = up + (sloppy ? Math.min(XN, n - up) : 0) >= w;
        pills.innerHTML = '';
        pills.appendChild(ui.pill(`w + r = ${w + r} ${ok ? '>' : '≤'} n = ${n}`, ok ? 'green' : 'red'));
        pills.appendChild(ui.pill(ok ? 'read set always overlaps write set' : 'a read can miss the latest write', ok ? 'green' : 'red'));
        pills.appendChild(ui.pill(`write tolerates n − w = ${n - w} down`, 'blue'));
        pills.appendChild(ui.pill(`read tolerates n − r = ${n - r} down`, 'blue'));
        pills.appendChild(ui.pill(`now: ${canW ? 'can' : 'cannot'} write (${up} up, need ${w}) · ${ans >= r ? 'can' : 'cannot'} read (${ans} answering, need ${r})`, canW && ans >= r ? 'gray' : 'amber'));
        if (S.lastR) { const k = S.lastR.filter((p) => p.ver >= S.committed).length; pills.appendChild(ui.pill(k ? `last read ∩ latest write: ${k} node${k > 1 ? 's' : ''}` : 'last read ∩ latest write: none', k ? 'green' : 'red')); }
        bHH.disabled = !(sloppy && S.extras.some((e) => e.hints.length));
        bHH.style.display = sloppy ? '' : 'none';
        drawStage(n, sloppy);
      }

      function drawStage(n, sloppy) {
        const gap = 8, nodeW = Math.min(184, Math.floor((688 - (n - 1) * gap) / n)), x0 = (720 - (n * nodeW + (n - 1) * gap)) / 2;
        const NY = 108, NH = 112, XY = NY + NH + 44, H2 = sloppy ? XY + 64 + 14 : NY + NH + 22;
        const s = ui.canvas(720, H2); ui.markers(s, 'qm');
        const cx = (i) => x0 + i * (nodeW + gap) + nodeW / 2, op = S.op;
        s.appendChild(svg('rect', { x: 300, y: 8, width: 120, height: 38, rx: 10, class: 'f-teal' }));
        s.appendChild(ui.t(360, 27, 'Client', { anchor: 'middle', class: 'bold' }));
        if (op && op.type === 'write') for (let i = 0; i < n; i++) {
          const got = op.reached.includes(i), fx = cx(i);
          s.appendChild(svg('line', { x1: 360, y1: 47, x2: fx, y2: NY - 4, class: got ? 's-blue' : 's-red', 'stroke-width': 1.6, 'stroke-dasharray': got ? null : '4 4', 'marker-end': got ? 'url(#qm-blue)' : null }));
          if (!got) s.appendChild(ui.t(360 + (fx - 360) * 0.62, 47 + (NY - 51) * 0.62, '✕', { anchor: 'middle', class: 'bold t-red' }));
        }
        if (op && op.type === 'read' && op.pick) op.pick.forEach((p) => { if (p.home) s.appendChild(svg('line', { x1: 360, y1: 47, x2: cx(p.i), y2: NY - 4, class: 's-teal', 'stroke-width': 1.8, 'marker-end': 'url(#qm-teal)' })); });
        s.appendChild(ui.t(436, 27, op ? (op.type === 'write' ? `write v${op.ver}: ${op.reached.length + op.hinted.length}/${wSl.get()} acks ${op.ok ? '✓' : '✗'}` : op.pick ? `read: asked ${op.pick.length}` : 'read failed') : '', { class: 'small bold ' + (op && (op.type === 'write' ? (op.ok ? 't-green' : 't-red') : 't-teal')) }));
        for (let i = 0; i < n; i++) {
          const nd = S.nodes[i], x = x0 + i * (nodeW + gap), down = nd.health === 'down', fresh = nd.ver >= S.committed;
          const g = svg('g', { style: { cursor: 'pointer' }, role: 'button', tabindex: 0, 'aria-label': `${N(i)}: ${nd.health}, version ${nd.ver}. Activate to change.`, onclick: () => cycle(i), onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); cycle(i); } } });
          g.appendChild(svg('rect', { x, y: NY, width: nodeW, height: NH, rx: 12, class: down ? 'f-gray' : fresh ? 'f-green' : 'f-red', 'stroke-width': 1.8, 'stroke-dasharray': nd.health === 'slow' ? '6 3' : null }));
          if (S.lastR && S.lastR.some((p) => p.home && p.i === i)) g.appendChild(svg('rect', { x: x - 3, y: NY - 3, width: nodeW + 6, height: NH + 6, rx: 14, class: 's-teal', fill: 'none', 'stroke-width': 3.2 }));
          g.appendChild(ui.t(cx(i), NY + 16, N(i).replace('node', 'Node'), { anchor: 'middle', class: 'bold' }));
          const v = ui.t(cx(i), NY + 45, 'v' + nd.ver, { anchor: 'middle', class: 'bold ' + (down ? 't-gray' : '') }); v.style.fontSize = '22px'; g.appendChild(v);
          g.appendChild(ui.t(cx(i), NY + 70, nd.val, { anchor: 'middle', class: 'small mono ' + (down ? 't-gray' : 't-soft') }));
          g.appendChild(ui.t(cx(i), NY + 93, nd.health === 'up' ? '● up' : nd.health === 'slow' ? '◐ slow' : '✕ down', { anchor: 'middle', class: 'small bold ' + (nd.health === 'up' ? 't-green' : nd.health === 'slow' ? 't-amber' : 't-red') }));
          s.appendChild(g);
          if (S.lastW.includes(i)) { s.appendChild(svg('circle', { cx: x + 16, cy: NY + NH, r: 9, class: 'f-blue' })); s.appendChild(ui.t(x + 16, NY + NH + 0.5, 'W', { anchor: 'middle', class: 'small bold t-blue' })); }
          if (S.lastR && S.lastR.some((p) => p.home && p.i === i)) { s.appendChild(svg('circle', { cx: x + nodeW - 16, cy: NY + NH, r: 9, class: 'f-teal' })); s.appendChild(ui.t(x + nodeW - 16, NY + NH + 0.5, 'R', { anchor: 'middle', class: 'small bold t-teal' })); }
        }
        if (sloppy) {
          const ex0 = (720 - (XN * nodeW + (XN - 1) * gap)) / 2;
          s.appendChild(ui.t(360, XY - 14, 'Fallback nodes — not home nodes for this key; they hold hints for writes meant for unreachable nodes', { anchor: 'middle', class: 'small t-soft' }));
          S.extras.forEach((e, x) => {
            const bx = ex0 + x * (nodeW + gap), used = op && op.type === 'write' && op.hinted.some((h) => h.x === x), rd = S.lastR && S.lastR.some((p) => !p.home && p.x === x);
            s.appendChild(svg('rect', { x: bx, y: XY, width: nodeW, height: 64, rx: 10, class: e.hints.length ? 'f-purple' : 'f-plain', 'stroke-width': used || rd ? 3 : 1.5, 'stroke-dasharray': e.hints.length ? null : '4 3' }));
            s.appendChild(ui.t(bx + nodeW / 2, XY + 14, 'Fallback ' + (x + 1), { anchor: 'middle', class: 'small bold' }));
            if (!e.hints.length) s.appendChild(ui.t(bx + nodeW / 2, XY + 40, 'no hints', { anchor: 'middle', class: 'small t-gray' }));
            e.hints.slice(0, 2).forEach((h, k) => s.appendChild(ui.t(bx + nodeW / 2, XY + 32 + k * 15, `hint → N${h.target + 1} · v${h.ver}`, { anchor: 'middle', class: 'small mono t-purple' })));
          });
        }
        stage.innerHTML = ''; stage.appendChild(s);
      }

      init();
    }
  });

  /* =====================================================================
     conflict — two replicas accept writes concurrently (multi-leader /
     leaderless). The client always reads a replica's value(s), changes the
     cart, and writes it back there. Every version carries a real version
     vector (used as an oracle in all modes, shown in "Version vectors").
       LWW:      keep the highest timestamp, drop the rest
       Merge:    union of the conflicting carts (tombstones optional)
       Version vectors: drop versions dominated by another, keep concurrent
                 ones as siblings, client merges siblings on its next write.
     ===================================================================== */
  DDIA.widget('conflict', {
    title: 'Write conflicts: LWW, merging, version vectors',
    mount(root, ctx) {
      const { ui } = ctx;
      const ITEMS = ['bread', 'milk', 'eggs', 'flour', 'ham', 'bacon'];
      let S;
      const f1 = (x) => x.toFixed(1) + 's';
      const cmpSt = (a, b) => a[0] - b[0] || a[1] - b[1];
      const join = (a, b) => a.map((x, k) => Math.max(x, b[k]));
      const vvCmp = (a, b) => { const le = a.every((x, k) => x <= b[k]), ge = b.every((x, k) => x <= a[k]); return le && ge ? 'same' : le ? 'before' : ge ? 'after' : 'concurrent'; };
      const vvStr = (v) => `{R1:${v[0]}, R2:${v[1]}}`;
      const live = (v) => ITEMS.filter((k) => v.items[k] && v.items[k].live);
      const show = (v) => '`{' + (live(v).join(', ') || 'empty') + '}`';
      const who = (v) => (v.by < 0 ? 'the merged value' : `R${v.by + 1}’s write`);
      function mergeItems(maps) {
        const o = {};
        maps.forEach((m) => Object.keys(m).forEach((k) => { if (!o[k] || cmpSt(m[k].st, o[k].st) > 0) o[k] = m[k]; }));
        return o;
      }
      const mergeGone = (gs) => { const o = {}; gs.forEach((g) => Object.keys(g).forEach((k) => { if (!o[k] || cmpSt(g[k], o[k]) > 0) o[k] = g[k]; })); return o; };

      const strat = ui.seg([{ value: 'lww', label: 'Last write wins' }, { value: 'merge', label: 'Keep both & merge' }, { value: 'vv', label: 'Version vectors' }], 'lww', () => { init(); });
      const skew = ui.slider('R2 clock skew', { min: -6, max: 6, step: 1, value: 0, fmt: (v) => (v > 0 ? '+' : '') + v + 's', onInput: () => { paint(); } });
      const tomb = ui.toggle('Tombstones for deletes', false, () => out.set(H(tomb.get() ? '**Tombstones on.** Removing an item leaves a marker (†) with a version stamp, so a merge can tell “removed” from “never seen”.' : 'Tombstones off: removing an item just deletes it — a merge cannot tell it from an item the other replica has never heard of.'), ''));
      const itemSel = ui.select('Item', ITEMS, 'milk', () => paint());
      const bAdd = [0, 1].map((i) => ui.button(`R${i + 1}: add item`, () => act(i, 'add'), 'primary'));
      const bRem = [0, 1].map((i) => ui.button(`R${i + 1}: remove item`, () => act(i, 'remove'), 'danger'));
      const bSync = ui.button('⇄ Sync replicas', sync);
      const bMerge = ui.button('Client merges siblings', mergeSib);
      const stage = ui.stage();
      const out = ui.out();
      const log = ui.log();

      root.appendChild(el('div', { class: 'w-note', style: { marginBottom: '10px' }, html: H('Two replicas of a shopping cart accept writes independently. **Add milk on R1, add eggs on R2, then Sync** — and see what each strategy does to the other write.') }));
      root.appendChild(ui.row(strat.el));
      root.appendChild(ui.row(skew.el, tomb.el));
      root.appendChild(ui.row(itemSel.el, bAdd[0], bAdd[1], bRem[0], bRem[1]));
      root.appendChild(ui.row(bSync, bMerge, ui.button('Reset', () => init())));
      root.appendChild(stage); root.appendChild(out.el); root.appendChild(log.el);

      function init() {
        const seed = { items: { bread: { live: true, st: [1, 0] } }, vv: [1, 0], ts: 8, trueT: 8, gone: {}, by: 0 };
        S = { T: 10, lost: 0, rep: [{ vers: [seed] }, { vers: [seed] }] };
        itemSel.set('milk'); log.clear(); log.add('t=10s  both replicas hold {bread} (written at R1 earlier, already replicated)', 'dim');
        const m = strat.get();
        out.set(H(m === 'lww' ? '**Last write wins:** every write gets a timestamp; on sync the highest timestamp survives and the other write is thrown away — even though both clients were told “ok”.'
          : m === 'merge' ? '**Keep both & merge:** nothing is thrown away; when the replicas meet, the application merges the conflicting carts (set union). Deletes are the tricky part — see the tombstone toggle.'
          : '**Version vectors:** each version records how many writes it has seen from each replica. Comparing two vectors tells “happened-before” (safe overwrite) from “concurrent” (keep both as siblings).'), '');
        paint();
      }

      const view = (i) => { const vs = S.rep[i].vers; return { items: mergeItems(vs.map((v) => v.items)), n: vs.length }; };
      const liveView = (i) => ITEMS.filter((k) => view(i).items[k] && view(i).items[k].live);

      function write(i, op, item) {
        const base = S.rep[i].vers;
        const items = mergeItems(base.map((v) => v.items)), gone = mergeGone(base.map((v) => v.gone));
        const back = base.length > 1 ? ITEMS.filter((k) => items[k] && items[k].live && base.some((v) => v.gone[k] && cmpSt(v.gone[k], items[k].st) > 0)) : [];
        const c = 1 + Math.max(0, ...Object.values(items).map((e) => e.st[0]), ...Object.values(gone).map((g) => g[0]));
        if (op === 'add') items[item] = { live: true, st: [c, i] };
        else if (op === 'remove') { if (tomb.get()) items[item] = { live: false, st: [c, i] }; else delete items[item]; gone[item] = [c, i]; }
        const vv = base.reduce((a, v) => join(a, v.vv), [0, 0]); vv[i]++;
        const trueT = S.T, ts = trueT + (i === 1 ? skew.get() : 0);
        const nv = { items, vv, ts, trueT, gone, by: i };
        S.rep[i].vers = [nv]; S.T += 2;
        return { base, nv, ts, trueT, back };
      }

      function act(i, op) {
        const item = itemSel.get(), r = write(i, op, item), m = strat.get();
        log.add(`t=${S.T - 2}s  R${i + 1}: ${op} ${item}  → ${show(r.nv).replace(/`/g, '')}` + (m === 'lww' ? `  (timestamp ${f1(r.ts)})` : m === 'vv' ? `  vv ${vvStr(r.nv.vv)}` : ''));
        const sib = r.base.length > 1 ? ` The client first saw **${r.base.length} siblings** and merged them.` : '';
        const skewNote = m === 'lww' && i === 1 && skew.get() ? ` R2’s clock is ${Math.abs(skew.get())}s ${skew.get() < 0 ? 'behind' : 'ahead'}, so true time ${f1(r.trueT)} is stamped **${f1(r.ts)}**.` : '';
        out.set(H(`**R${i + 1}: ${op} ${item}.** The client read ${r.base.map(show).join(' + ')} and wrote ${show(r.nv)}.${sib}` + (m === 'lww' ? ` Timestamp **${f1(r.ts)}**.${skewNote}` : m === 'vv' ? ` New version vector **${vvStr(r.nv.vv)}**.` : '') + ' The other replica has not seen it yet.' + (r.back.length ? ` ✗ **${r.back.join(', ')} reappeared**: it was removed in one sibling, but a union of siblings cannot tell “removed” from “never seen” — deletes need **tombstones**.` : '')), r.back.length ? 'bad' : '');
        if (op === 'add') { const rest = ITEMS.find((k) => !liveView(0).includes(k) && !liveView(1).includes(k)); if (rest) itemSel.set(rest); }
        paint();
      }

      function mergeSib() {
        const i = S.rep[0].vers.length > 1 ? 0 : 1;
        if (S.rep[i].vers.length < 2) return;
        const r = write(i, 'merge');
        log.add(`t=${S.T - 2}s  R${i + 1}: client merges siblings → ${show(r.nv).replace(/`/g, '')}  vv ${vvStr(r.nv.vv)}`);
        out.set(H(`**A client read ${r.base.length} siblings from R${i + 1}** (${r.base.map(show).join(' + ')}), merged them into ${show(r.nv)} and wrote it back with a version vector that covers both → it **supersedes** them (new vector ${vvStr(r.nv.vv)}). Sync to spread it.` + (r.back.length ? ` ✗ But **${r.back.join(', ')} reappeared**: a union cannot tell “removed” from “never seen” — enable **tombstones**.` : '')), r.back.length ? 'bad' : 'good');
        paint();
      }

      function sync() {
        const m = strat.get(), pool = [];
        [...S.rep[0].vers, ...S.rep[1].vers].forEach((v) => { if (!pool.includes(v) && !pool.some((o) => vvCmp(o.vv, v.vv) === 'same')) pool.push(v); });
        const notes = []; let kind = 'good', keep = pool;
        if (pool.length === 1) notes.push('Both replicas already hold the same value — nothing to reconcile.');
        else if (m === 'lww') {
          const win = pool.reduce((a, b) => (b.ts > a.ts || (b.ts === a.ts && b.by > a.by) ? b : a));
          keep = [win];
          pool.filter((v) => v !== win).forEach((d) => {
            const rel = vvCmp(d.vv, win.vv), lostItems = live(d).filter((k) => !live(win).includes(k));
            if (rel === 'before') notes.push(`${who(d)} ${show(d)} happened **before** ${who(win)} (which had seen it) → a safe overwrite, nothing lost.`);
            else if (!lostItems.length) notes.push(`${who(d)} is discarded, but it carried nothing the winner lacks.`);
            else {
              S.lost++; kind = 'bad';
              notes.push(`✗ **${who(d)} ${show(d)} is silently discarded** — ${lostItems.join(', ')} gone for good. ` + (rel === 'concurrent' ? 'The writes were **concurrent** (neither had seen the other); LWW picks by timestamp (' + f1(win.ts) + ' beats ' + f1(d.ts) + '), yet both clients were told “ok”.' : 'It had **seen** the winner (causally later!), but its timestamp is smaller because of clock skew, so a *newer* write lost.') + (d.trueT > win.trueT ? ` In real time it was the **later** write (t=${d.trueT}s vs t=${win.trueT}s): the skewed clock made the older write win.` : ''));
            }
          });
        } else if (m === 'merge') {
          const items = mergeItems(pool.map((v) => v.items)), gone = mergeGone(pool.map((v) => v.gone));
          const mv = { items, vv: pool.reduce((a, v) => join(a, v.vv), [0, 0]), ts: Math.max(...pool.map((v) => v.ts)), trueT: Math.max(...pool.map((v) => v.trueT)), gone, by: -1 };
          keep = [mv];
          notes.push(`Siblings ${pool.map(show).join(' and ')} → merged by **union** into ${show(mv)}. Nothing was dropped.`);
          const back = live(mv).filter((k) => pool.some((v) => v.gone[k] && cmpSt(v.gone[k], items[k].st) > 0));
          if (back.length) { kind = 'bad'; notes.push(`✗ **${back.join(', ')} came back from the dead:** it was removed on one replica, but the other replica still has it and a plain union cannot tell “removed” from “never seen”. Turn on **tombstones**.`); }
          else if (Object.keys(items).some((k) => !items[k].live)) notes.push('A **tombstone** (†) beat the older “add”, so the removal survived the merge.');
        } else {
          keep = pool.filter((v) => !pool.some((o) => o !== v && vvCmp(v.vv, o.vv) === 'before'));
          pool.filter((v) => !keep.includes(v)).forEach((d) => { const w = keep.find((o) => vvCmp(d.vv, o.vv) === 'before'); notes.push(`${vvStr(d.vv)} ≤ ${vvStr(w.vv)} → ${show(d)} **happened before** ${show(w)} (the later version had already seen it): safely overwritten, no data lost.`); });
          if (keep.length > 1) { kind = 'warn'; notes.push(`${keep.map((v) => vvStr(v.vv)).join(' vs ')}: neither vector is ≤ the other → the writes are **concurrent**. Both are kept as **siblings**; the next client write will merge them.`); }
          else if (!notes.length) notes.push('All versions are causally ordered.');
        }
        S.rep[0].vers = keep.slice(); S.rep[1].vers = keep.slice();
        log.add(`t=${S.T}s  sync → ${keep.length > 1 ? keep.length + ' siblings: ' + keep.map((v) => show(v).replace(/`/g, '')).join(' | ') : show(keep[0]).replace(/`/g, '')}`, kind === 'bad' ? 'bad' : kind === 'warn' ? 'warn' : '');
        out.set(notes.map((x) => H(x)).join('<br>'), kind);
        paint();
      }

      /* ---------- drawing (HTML panels) ---------- */
      const chip = (name, liveFlag) => el('span', { text: liveFlag ? name : name + ' †', style: { display: 'inline-block', margin: '2px 5px 2px 0', padding: '1px 9px', borderRadius: '99px', fontSize: '13px', fontWeight: 700, border: '1px solid ' + (liveFlag ? 'var(--c-blue-line)' : 'var(--c-red-line)'), background: liveFlag ? 'var(--c-blue-bg)' : 'var(--c-red-bg)', color: liveFlag ? 'var(--c-blue)' : 'var(--c-red)', textDecoration: liveFlag ? 'none' : 'line-through' } });
      function card(v, k, total) {
        const m = strat.get(), names = ITEMS.filter((n) => v.items[n]);
        const meta = m === 'lww' ? `timestamp ${f1(v.ts)}` : m === 'vv' ? 'version vector ' + vvStr(v.vv) : v.by < 0 ? 'merged value' : 'written at R' + (v.by + 1);
        return el('div', { style: { border: '1px solid ' + (total > 1 ? 'var(--c-amber-line)' : 'var(--border-strong)'), background: total > 1 ? 'var(--c-amber-bg)' : 'var(--bg-soft)', borderRadius: '9px', padding: '7px 10px', marginTop: '7px' } },
          total > 1 ? el('div', { class: 'w-note', style: { fontWeight: 700, color: 'var(--c-amber)' }, text: `sibling ${k + 1} of ${total}` }) : null,
          el('div', { style: { minHeight: '30px' } }, names.length ? names.map((n) => chip(n, v.items[n].live)) : el('span', { class: 'w-note', text: 'empty cart' })),
          el('div', { style: { fontFamily: 'var(--mono)', fontSize: '12px', color: 'var(--muted)' }, text: meta }));
      }
      function panel(i) {
        const vs = S.rep[i].vers, clock = S.T + (i === 1 ? skew.get() : 0);
        return el('div', { style: { border: '1px solid var(--border-strong)', borderRadius: '12px', background: 'var(--bg-elev)', padding: '10px 12px', minWidth: 0 } },
          el('div', { style: { display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'baseline', columnGap: '8px' } }, el('b', { style: { whiteSpace: 'nowrap' }, text: 'Replica ' + (i + 1) }), el('span', { class: 'w-note', style: { whiteSpace: 'nowrap' }, text: 'clock ' + f1(clock) })),
          ...vs.map((v, k) => card(v, k, vs.length)));
      }
      function paint() {
        const m = strat.get(), same = JSON.stringify(S.rep[0].vers.map((v) => v.vv).sort()) === JSON.stringify(S.rep[1].vers.map((v) => v.vv).sort());
        stage.innerHTML = '';
        stage.appendChild(el('div', { style: { display: 'grid', gridTemplateColumns: 'minmax(0,1fr) 84px minmax(0,1fr)', gap: '8px', alignItems: 'start' } },
          panel(0),
          el('div', { style: { textAlign: 'center', paddingTop: '8px' } }, el('div', { style: { fontSize: '26px', color: 'var(--muted)' }, text: '⇄' }), el('div', { class: 'w-note', text: 'true time' }), el('div', { style: { fontFamily: 'var(--mono)', fontWeight: 700 }, text: f1(S.T) }), el('div', { style: { marginTop: '8px' } }, ui.pill(same ? 'in sync' : 'diverged', same ? 'green' : 'amber')), m === 'lww' ? el('div', { style: { marginTop: '8px' } }, ui.pill('lost: ' + S.lost, S.lost ? 'red' : 'gray')) : null),
          panel(1)));
        const item = itemSel.get();
        [0, 1].forEach((i) => { const l = liveView(i).includes(item); bAdd[i].disabled = l; bRem[i].disabled = !l; bAdd[i].textContent = `R${i + 1}: add ${item}`; bRem[i].textContent = `R${i + 1}: remove ${item}`; });
        bMerge.disabled = !(S.rep[0].vers.length > 1 || S.rep[1].vers.length > 1);
        bMerge.style.display = m === 'vv' ? '' : 'none';
        tomb.el.style.opacity = m === 'lww' ? 0.45 : 1;
        skew.el.style.opacity = m === 'lww' ? 1 : 0.45;
      }

      init();
    }
  });
})();
