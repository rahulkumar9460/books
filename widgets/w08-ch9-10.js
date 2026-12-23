/* widgets: twopc, leader-election, mapreduce */
(function () {
  const { el, svg } = DDIA;
  const cv = (c) => `var(--c-${c})`; // text fill helper (".w-svg text" outranks the t-* classes, so set fill inline)

  /* =====================================================================
     twopc — two-phase commit with failure injection (real state machine)
     ===================================================================== */
  DDIA.widget('twopc', {
    title: 'Two-phase commit: votes, commit point, in doubt',
    mount(root, ctx) {
      const { ui } = ctx;
      const NP = 3, TX = 'tx7', PX = [120, 360, 600], W = 720, H = 384;
      const cfg = { votes: [true, true, true], pCrash: -1, cCrash: 'none' };
      const nm = (a) => a.map((i) => 'P' + (i + 1)).join(', ');
      let S, runH = null;

      const newState = () => ({
        stage: 'ready', // ready → prepareSent → votesIn → decided → finished
        coord: { up: true, decision: null, log: ['BEGIN ' + TX], used: false },
        ps: cfg.votes.map((v) => ({ vote: v, st: 'working', up: true, locks: true, wal: [], got: null, heur: null, secs: 0 })),
        dn: [null, null, null], upm: [null, null, null], fl: [], pUsed: false, msg: '', kind: ''
      });
      const say = (m, k) => { S.msg = m; S.kind = k || ''; };
      const inDoubt = (p) => p.st === 'prepared' && p.got === null;
      const putDn = (i, t, k, lost) => { S.dn[i] = { t, k, lost, fresh: true }; if (!lost) S.fl.push([PX[i] - 14, 104, PX[i] - 14, 208, k]); };
      const putUp = (i, t, k) => { S.upm[i] = { t, k, fresh: true }; S.fl.push([PX[i] + 14, 208, PX[i] + 14, 104, k]); };
      const canNext = () => {
        if (S.stage === 'finished' || !S.coord.up) return false;
        if (S.stage === 'decided') return S.ps.some((p) => p.got === null && p.up) || S.ps.every((p) => p.got !== null);
        return true;
      };

      // participant applies the coordinator's decision (a participant that already guessed alone may now be inconsistent)
      function apply(i) {
        const p = S.ps[i], d = S.coord.decision;
        if (p.st === 'prepared') { p.st = d === 'commit' ? 'committed' : 'aborted'; p.locks = false; p.wal.push(d.toUpperCase()); }
        else if (p.heur && p.heur !== d) p.wal.push('CONFLICT');
        p.got = d;
      }

      function deliver() {
        const c = S.coord, ps = S.ps, word = c.decision === 'commit' ? 'COMMIT' : 'ABORT', col = c.decision === 'commit' ? 'green' : 'red';
        const mid = cfg.cCrash === 'mid' && !c.used;
        const sent = [], lost = [];
        for (let i = 0; i < NP; i++) {
          if (ps[i].got !== null) continue;
          if (!ps[i].up) { putDn(i, word + ' ✕', 'red', true); lost.push(i); continue; }
          apply(i); putDn(i, word, col); putUp(i, 'ACK', 'gray'); sent.push(i);
          if (mid && ps.some((q) => q.got === null)) {
            c.up = false; c.used = true;
            for (let j = i + 1; j < NP; j++) if (ps[j].got === null) putDn(j, word + ' ✕', 'red', true);
            say(`**The coordinator crashes after the commit point**, having told only ${nm(sent)}. The decision (${word}) is safely in its log, but ${nm(ps.map((q, j) => (q.got === null ? j : -1)).filter((j) => j >= 0))} never heard it: they voted YES, so they are **in doubt**, still holding locks. This is the book's Figure 9-10. They cannot abort alone (it might contradict the ${word} that ${nm(sent)} applied) and cannot commit alone (someone may have aborted). They just wait.`, 'bad');
            return;
          }
        }
        if (ps.every((p) => p.got !== null)) { c.log.push('END ' + TX); S.stage = 'finished'; }
        const verb = c.decision === 'commit' ? 'committed' : 'aborted';
        if (S.stage === 'finished') {
          say(c.decision === 'commit'
            ? `**Phase 2: commit.** ${nm(sent)} applied COMMIT, released locks and sent ACKs. The transaction is **committed on every node** ✓. Atomic, thanks to two points of no return: each YES vote, and the coordinator's logged decision.`
            : `**Phase 2: abort.** ${sent.length ? nm(sent) + ' rolled back and released locks. ' : 'Everyone had already rolled back. '}The transaction is **aborted everywhere**, which is still a correct atomic outcome ✓ (one NO, or a coordinator that never reached its commit point, is enough).`, c.decision === 'commit' ? 'good' : 'warn');
        } else {
          say(`**Phase 2.** Decision ${word} sent. ${sent.length ? nm(sent) + ' ' + verb + '. ' : ''}${nm(lost)} is **down**, so the coordinator **retries forever**: there is no going back once the decision is logged. When ${nm(lost)} restarts it must obey (it voted YES, it cannot refuse). Meanwhile it holds its locks.`, 'warn');
        }
      }

      function step() {
        if (!canNext()) return;
        const c = S.coord, ps = S.ps;
        [S.dn, S.upm].forEach((a) => a.forEach((m) => { if (m) m.fresh = false; }));
        S.fl = [];
        if (S.stage === 'ready') {
          ps.forEach((p, i) => putDn(i, 'PREPARE', 'blue'));
          S.stage = 'prepareSent';
          say('**Phase 1: prepare.** The coordinator sends **PREPARE** (tagged with the global transaction id) to every participant: "can you definitely commit?"');
        } else if (S.stage === 'prepareSent') {
          const yes = [], no = [];
          ps.forEach((p, i) => {
            if (p.vote) { p.st = 'prepared'; p.wal.push('PREPARE'); yes.push(i); putUp(i, 'YES', 'green'); }
            else { p.st = 'aborted'; p.locks = false; p.wal.push('ABORT'); p.got = 'abort'; no.push(i); putUp(i, 'NO', 'red'); }
          });
          let crash = '';
          if (cfg.pCrash >= 0 && ps[cfg.pCrash].vote && !S.pUsed) { ps[cfg.pCrash].up = false; S.pUsed = true; crash = ` **P${cfg.pCrash + 1} then crashes**: its promise survives in its on-disk log.`; }
          say(`**Votes.** ${yes.length ? nm(yes) + ' wrote all transaction data plus a PREPARE record to disk and voted **YES**: a promise to commit if asked. They have *surrendered the right to abort*. ' : ''}${no.length ? nm(no) + ' voted **NO** and rolled back locally (allowed: it promised nothing). ' : ''}${crash}`, no.length || crash ? 'warn' : '');
          S.stage = 'votesIn';
        } else if (S.stage === 'votesIn') {
          if (cfg.cCrash === 'beforeLog' && !c.used) {
            c.up = false; c.used = true;
            const yy = ps.map((p, k) => (p.vote ? k : -1)).filter((k) => k >= 0);
            say(`**The coordinator crashes** after collecting the votes but **before writing its decision** (before the commit point). ${yy.length ? `The participants that voted YES (${nm(yy)}) are now **in doubt**: they cannot commit or abort on their own, even after a timeout, and they keep their locks. Only the coordinator's recovery can unblock them.` : 'Everyone voted NO and already rolled back, so nobody is in doubt here. Give someone a YES vote to see the blocking.'}`, yy.length ? 'bad' : 'warn');
            return;
          }
          const ok = ps.every((p) => p.vote);
          c.decision = ok ? 'commit' : 'abort';
          c.log.push((ok ? 'COMMIT ' + TX + ' ◀ commit point' : 'ABORT ' + TX));
          S.stage = 'decided';
          say(ok ? 'All votes are YES, so the coordinator decides **COMMIT** and **writes it to its log on disk**. That write is the **commit point**: before it the transaction could still abort; after it the outcome is irrevocable, even if the coordinator crashes.'
            : 'At least one vote is NO, so the coordinator decides **ABORT** and logs it. 2PC needs a YES from **every** participant: any single NO (or timeout) aborts the whole transaction.', ok ? 'good' : 'warn');
        } else if (S.stage === 'decided') deliver();
      }

      function recoverCoord() {
        const c = S.coord; if (c.up) return;
        stopRun(); c.up = true; S.fl = [];
        if (c.decision === null) {
          c.decision = 'abort'; c.log.push('recovery: no COMMIT → ABORT'); S.stage = 'decided';
          say('The coordinator restarts and **reads its log: no commit record for tx7**, so it aborts (presumed abort). Next step it sends ABORT; the in-doubt participants finally learn the outcome. Note the cost: every participant voted YES, yet the transaction aborted, and they all sat blocked until now.', 'warn');
        } else {
          say(`The coordinator restarts and **reads its log: it finds ${c.decision.toUpperCase()} ${TX}**. The decision survived the crash, so it keeps sending it to whoever has not received it. This is why the decision must hit disk *before* any participant is told.`, 'good');
        }
      }
      function restartParticipants() {
        const dead = S.ps.map((p, i) => (p.up ? -1 : i)).filter((i) => i >= 0); if (!dead.length) return;
        stopRun();
        dead.forEach((i) => { S.ps[i].up = true; S.ps[i].wal.push('restart'); });
        say(`Restarted ${nm(dead)}. Replaying its on-disk log, a PREPARE record with no outcome means "I voted YES, I must wait for the coordinator" (in doubt). ${S.coord.up ? 'The coordinator\'s next retry delivers the decision.' : 'But the coordinator is down too, so it stays blocked.'}`, S.coord.up ? '' : 'bad');
      }
      function heuristic(choice) {
        const c = S.coord, hit = [];
        S.ps.forEach((p, i) => { if (inDoubt(p) && p.up && !c.up) { p.st = choice === 'commit' ? 'committed' : 'aborted'; p.locks = false; p.heur = choice; p.wal.push('FORCED ' + choice.toUpperCase()); hit.push(i); } });
        if (!hit.length) return;
        const truth = c.decision || 'abort';
        const mixed = S.ps.some((p) => p.st === 'committed') && S.ps.some((p) => p.st === 'aborted');
        say(`**Heuristic decision** (the XA "escape hatch"): an admin forced ${nm(hit)} to ${choice.toUpperCase()} without hearing from the coordinator. Locks are released, but ${choice === truth && !mixed ? 'this only works out by luck: the participants could not know the outcome. ' : `the coordinator ${c.decision ? 'had logged ' + c.decision.toUpperCase() : 'will presume ABORT on recovery'}, so **atomicity is now broken**: some nodes committed, others aborted. `}"Heuristic" is a euphemism for *probably violating atomicity*.`, choice === truth && !mixed ? 'warn' : 'bad');
      }

      /* ---------- drawing ---------- */
      const cvs = ui.canvas(W, H); ui.markers(cvs, 'tp'); cvs.style.margin = '0 auto';
      const dyn = svg('g'), flyG = svg('g', { 'pointer-events': 'none' });
      cvs.append(dyn, flyG);

      function render() {
        const c = S.coord, ps = S.ps, g = dyn;
        g.replaceChildren();
        const add = (n) => (g.appendChild(n), n);
        const tx = (x, y, s, o) => add(ui.t(x, y, s, o));
        const pill = (x, y, w, h, text, cls, fill) => { add(svg('rect', { x, y, width: w, height: h, rx: h / 2, class: cls })); tx(x + w / 2, y + h / 2, text, { anchor: 'middle', class: 'small bold', fill }); };

        // coordinator container
        add(svg('rect', { x: 14, y: 10, width: 692, height: 94, rx: 12, class: c.up ? 'f-blue' : 'f-red', 'stroke-width': c.up ? 1.6 : 2.4, 'stroke-dasharray': c.up ? null : '6 4' }));
        tx(30, 30, 'Coordinator (transaction manager)', { class: 'bold' });
        tx(30, 54, c.up ? ({ ready: 'about to start 2PC', prepareSent: 'waiting for votes', votesIn: 'all votes received', decided: 'sending ' + (c.decision || '').toUpperCase(), finished: 'finished' })[S.stage] : '✖ CRASHED', { class: 'small bold', fill: c.up ? 'var(--text-soft)' : cv('red') });
        tx(30, 78, 'decision: ' + (c.decision ? c.decision.toUpperCase() + ' (on disk)' : 'not made yet'), { class: 'small', fill: c.decision ? cv(c.decision === 'commit' ? 'green' : 'red') : 'var(--muted)' });
        const s1 = S.stage === 'ready' ? 'f-gray' : S.stage === 'prepareSent' || S.stage === 'votesIn' ? 'f-amber' : 'f-green';
        const s2 = S.stage === 'ready' || S.stage === 'prepareSent' || S.stage === 'votesIn' ? 'f-gray' : S.stage === 'decided' ? 'f-amber' : 'f-green';
        pill(262, 18, 200, 30, 'Phase 1: prepare / vote', s1); pill(262, 58, 200, 30, 'Phase 2: commit / abort', s2);
        tx(490, 26, 'coordinator log (disk)', { class: 'small', fill: 'var(--muted)' });
        c.log.slice(-3).forEach((l, k) => tx(490, 46 + k * 19, l, { class: 'small mono', fill: /^COMMIT/.test(l) ? cv('green') : /ABORT/.test(l) ? cv('red') : 'var(--text-soft)' }));

        // links
        const link = (x1, y1, x2, y2, m, lx, anchor) => {
          if (!m) { add(svg('line', { x1, y1, x2, y2, class: 's-gray', 'stroke-opacity': 0.25, 'stroke-dasharray': '3 4' })); return; }
          const k = m.lost ? 'red' : m.k, lg = add(svg('g', { opacity: m.fresh ? 1 : 0.5 }));
          lg.appendChild(svg('line', { x1, y1, x2, y2, class: 's-' + k, 'stroke-width': m.fresh ? 2.4 : 1.4, 'stroke-dasharray': m.lost ? '5 4' : null, 'marker-end': `url(#tp-${k})` }));
          const w = m.t.length * 6.8 + 14, x = anchor === 'end' ? lx - w : lx;
          lg.appendChild(svg('rect', { x, y: 146, width: w, height: 20, rx: 10, class: 'f-' + k }));
          lg.appendChild(ui.t(x + w / 2, 156, m.t, { anchor: 'middle', class: 'small bold', fill: cv(k === 'gray' ? 'gray' : k) }));
        };
        ps.forEach((p, i) => {
          link(PX[i] - 14, 104, PX[i] - 14, 207, S.dn[i], PX[i] - 22, 'end');
          link(PX[i] + 14, 207, PX[i] + 14, 105, S.upm[i], PX[i] + 22, 'start');
        });

        // participants
        ps.forEach((p, i) => {
          const x = PX[i] - 106, y = 210, w = 212, h = 152;
          const doubt = inDoubt(p) && !c.up;
          let cls = 'f-plain', lab = 'executing; holds row locks', lc = 'var(--text-soft)';
          if (!p.up) { cls = 'f-gray'; lab = p.st === 'prepared' ? '✖ CRASHED (voted YES)' : '✖ CRASHED'; lc = cv('red'); }
          else if (p.st === 'committed') { cls = 'f-green'; lab = 'COMMITTED' + (p.heur ? ' (alone!)' : ''); lc = cv('green'); }
          else if (p.st === 'aborted') { cls = 'f-red'; lab = 'ABORTED' + (p.vote ? (p.heur ? ' (alone!)' : '') : ' (voted NO)'); lc = cv('red'); }
          else if (doubt) { cls = 'f-red'; lab = 'IN DOUBT: blocked'; lc = cv('red'); }
          else if (p.st === 'prepared') { cls = 'f-amber'; lab = 'PREPARED (voted YES)'; lc = cv('amber'); }
          add(svg('rect', { x, y, width: w, height: h, rx: 11, class: cls, 'stroke-width': doubt ? 2.6 : 1.4, 'stroke-dasharray': p.up ? null : '6 4' }));
          tx(x + 12, y + 19, 'P' + (i + 1), { class: 'bold' });
          tx(x + w - 12, y + 19, 'votes ' + (p.vote ? 'YES' : 'NO'), { anchor: 'end', class: 'small bold', fill: cv(p.vote ? 'green' : 'red') });
          add(svg('rect', { x: x + 10, y: y + 32, width: w - 20, height: 24, rx: 12, class: 'f-plain' }));
          tx(x + w / 2, y + 44, lab, { anchor: 'middle', class: 'small bold', fill: lc });
          const wl = p.wal.join('›'); tx(x + 12, y + 74, 'log: ' + (wl ? (wl.length > 23 ? '…' + wl.slice(-22) : wl) : '(data writes only)'), { class: 'small mono', fill: 'var(--text-soft)' });
          const held = p.locks, lcol = held ? (doubt ? 'red' : 'amber') : 'green';
          add(svg('rect', { x: x + 12, y: y + 94, width: 13, height: 10, rx: 2, class: 'f-' + lcol }));
          add(svg('path', { d: `M${x + 15},${y + 94} v-3 a3.5,3.5 0 0 1 7,0 v3`, fill: 'none', 'stroke-width': 1.6, class: 's-' + lcol }));
          tx(x + 32, y + 100, held ? (doubt ? `locks held ${p.secs}s while in doubt` : 'row locks held') : 'locks released', { class: 'small bold', fill: cv(lcol) });
          tx(x + 12, y + 124, p.heur ? 'decided alone: ' + p.heur.toUpperCase() + ' (heuristic)' : 'decision received: ' + (p.got ? p.got.toUpperCase() : p.st === 'aborted' ? '(not needed)' : '—'), { class: 'small', fill: p.heur ? cv('red') : 'var(--muted)' });
          if (doubt) tx(x + 12, y + 141, 'other txns touching its rows wait', { class: 'small', fill: cv('red') });
        });
        const bad = ps.some((p) => p.st === 'committed') && ps.some((p) => p.st === 'aborted');
        if (bad) tx(W / 2, H - 8, '✗ ATOMICITY VIOLATED: some nodes committed, others aborted', { anchor: 'middle', class: 'bold', fill: cv('red') });

        // controls + text
        nextB.disabled = !canNext();
        runB.disabled = !canNext();
        recC.disabled = c.up;
        recP.disabled = ps.every((p) => p.up);
        const idl = ps.some((p) => inDoubt(p) && p.up) && !c.up;
        hA.disabled = !idl; hC.disabled = !idl;
        let extra = '';
        const doubtN = ps.map((p, i) => (inDoubt(p) && p.up && !c.up ? i : -1)).filter((i) => i >= 0);
        if (!c.up) extra = `<br><b>Blocked.</b> ${doubtN.length ? nm(doubtN) + ' in doubt, locks held. ' : ''}Press <b>Recover coordinator</b> to continue.`;
        else if (S.stage === 'decided' && !canNext() && ps.some((p) => p.got === null)) extra = '<br><b>Waiting</b> for a crashed participant: press <b>Restart crashed participant</b>.';
        else if (S.stage === 'finished') extra = '<br>Change a vote or failure option, or press <b>Reset</b>, to try another run.';
        out.set(DDIA.inline(S.msg) + extra, !c.up ? 'bad' : S.kind);
      }
      function launch() {
        S.fl.splice(0).forEach(([x1, y1, x2, y2, k]) => {
          const d = svg('circle', { r: 6, cx: 0, cy: 0, class: 'f-' + k });
          d.style.transform = `translate(${x1}px,${y1}px)`; flyG.appendChild(d); d.getBoundingClientRect();
          d.style.transition = 'transform .6s ease-in-out'; d.style.transform = `translate(${x2}px,${y2}px)`;
          ctx.timeout(() => d.remove(), 700);
        });
      }
      const update = () => { render(); launch(); };
      function stopRun() { if (runH) { clearInterval(runH); runH = null; runB.textContent = 'Run to end'; } }
      function reset() {
        stopRun(); S = newState(); flyG.replaceChildren();
        say('Per-node transactions are open: each participant has done its reads and writes and holds **row locks**. Nothing is committed yet. Press **Next step** to start 2PC. Goal: all nodes commit, or none does.');
        render();
      }

      /* ---------- controls ---------- */
      const out = ui.out('');
      const nextB = ui.button('Next step', () => { stopRun(); step(); update(); }, 'primary');
      const runB = ui.button('Run to end', () => {
        if (runH) { stopRun(); return; }
        if (!canNext()) return;
        runB.textContent = 'Pause'; step(); update();
        runH = ctx.interval(() => { if (!canNext()) { stopRun(); render(); return; } step(); update(); if (!canNext()) stopRun(); }, 1100);
      });
      const recC = ui.button('Recover coordinator', () => { recoverCoord(); update(); });
      const recP = ui.button('Restart crashed participant', () => { restartParticipants(); update(); });
      const hA = ui.button('Admin: force ABORT in-doubt', () => { heuristic('abort'); update(); }, 'danger');
      const hC = ui.button('Admin: force COMMIT in-doubt', () => { heuristic('commit'); update(); }, 'danger');
      const rstB = ui.button('Reset', reset);
      const segs = [0, 1, 2].map((i) => ui.seg([{ value: true, label: 'YES' }, { value: false, label: 'NO' }], true, (v) => { cfg.votes[i] = v; reset(); }));
      const selP = ui.select('Participant crash', [{ value: '-1', label: 'none' }, { value: '0', label: 'P1, after voting YES' }, { value: '1', label: 'P2, after voting YES' }, { value: '2', label: 'P3, after voting YES' }], '-1', (v) => { cfg.pCrash = +v; reset(); });
      const selC = ui.select('Coordinator crash', [{ value: 'none', label: 'none' }, { value: 'beforeLog', label: 'after votes, before commit point' }, { value: 'mid', label: 'after commit point, mid-send (Fig 9-10)' }], 'none', (v) => { cfg.cCrash = v; reset(); });

      root.append(
        el('p', { class: 'w-note', html: DDIA.inline('Press **Next step** to walk through both phases. Then pick a failure (e.g. *coordinator crash after votes*) and watch the participants get stuck **in doubt**, holding locks, until the coordinator recovers.') }),
        ui.row(...segs.map((s, i) => el('label', { class: 'w-ctl' }, 'P' + (i + 1) + ' votes', s.el)), selP.el, selC.el),
        ui.stage(cvs),
        ui.row(nextB, runB, rstB, recC, recP), ui.row(hA, hC),
        out.el,
        el('p', { class: 'w-note', html: DDIA.inline('Not to be confused with **2PL** (two-phase *locking*, a serializability technique). 2PC is a **blocking** atomic commit protocol: a single crashed coordinator freezes every participant that voted YES. Fault-tolerant **consensus** (majority quorums, elected leaders, see the next widget) removes that single point of failure; nonblocking atomic commit would need a *perfect failure detector*, which timeouts cannot provide.') })
      );
      ctx.interval(() => { let ch = false; S.ps.forEach((p) => { if (inDoubt(p) && p.up && !S.coord.up) { p.secs++; ch = true; } }); if (ch) render(); }, 1000);
      reset();
    }
  });

  /* =====================================================================
     leader-election — Raft-style terms, votes, majority, partitions
     ===================================================================== */
  DDIA.widget('leader-election', {
    title: 'Leader election with epochs (terms) and quorums',
    mount(root, ctx) {
      const { ui } = ctx;
      const N = 5, MAJ = 3, HB = 2, TLO = 7, THI = 13, TFIX = 10, W = 720, H = 376;
      const POS = [0, 1, 2, 3, 4].map((i) => { const a = ((-90 + 72 * i) * Math.PI) / 180; return { x: 360 + 245 * Math.cos(a), y: 176 + 112 * Math.sin(a) }; });
      const nm = (i) => 'N' + (i + 1);
      const cfg = { random: true, tickMs: 450, running: true, visible: true, sel: -1 };
      let rnd, S, loopH = null, pend = [];

      const newTimeout = () => (cfg.random ? TLO + Math.floor(rnd() * (THI - TLO + 1)) : TFIX);
      function init() {
        rnd = DDIA.rng(11);
        const nodes = [...Array(N)].map((_, i) => ({ id: i, term: 1, role: i === 0 ? 'leader' : 'follower', votedFor: 0, up: true, side: false, elapsed: Math.floor(rnd() * 3), timeout: 0, votes: new Set(), hb: 0, ackCur: new Set([i]), lastAck: N }));
        nodes.forEach((n) => { n.timeout = newTimeout(); });
        S = { nodes, msgs: [], now: 0, nextId: 1, last: 'Cluster started. **N1** is leader of **term 1**: all five nodes voted for it.', lastKind: 'good', best: -1, pending: null };
        pend = []; dotG.replaceChildren(); log.clear();
      }
      const connected = (a, b) => S.nodes[a].side === S.nodes[b].side;
      // pri: higher priority events win the "last event" headline for a tick
      function note(text, kind, pri) {
        log.add(`[t=${S.now}] ${DDIA.plain(text)}`, kind);
        if (log.el.childNodes.length > 90) log.el.removeChild(log.el.firstChild);
        if (pri >= S.best) { S.best = pri; S.pending = { text, kind }; }
      }
      function act(text, kind) { log.add(`[t=${S.now}] ${DDIA.plain(text)}`, kind); S.last = text; S.lastKind = kind || ''; }

      function send(from, to, type, p) {
        if (!S.nodes[from].up || !connected(from, to)) return;
        const m = Object.assign({ id: S.nextId++, from, to, type, at: S.now + 1 }, p);
        S.msgs.push(m);
        const a = POS[from], b = POS[to], dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1, ox = (-dy / len) * 5, oy = (dx / len) * 5;
        const big = type === 'rv' || (type === 'vote') || (type === 'aer' && !m.ok);
        const cls = type === 'rv' ? 'f-amber' : type === 'vote' ? (m.granted ? 'f-green' : 'f-red') : type === 'ae' ? 'f-blue' : m.ok ? 'f-gray' : 'f-red';
        const d = svg('circle', { r: big ? 6 : type === 'ae' ? 4.2 : 3.4, class: cls, 'stroke-width': 1.4 });
        d.style.transform = `translate(${a.x + ox}px,${a.y + oy}px)`; dotG.appendChild(d); m.el = d;
        pend.push([d, b.x + ox, b.y + oy]);
      }
      function flush(ms) {
        if (!pend.length) return;
        dotG.getBoundingClientRect();
        pend.forEach(([d, x, y]) => { d.style.transition = `transform ${ms}ms linear`; d.style.transform = `translate(${x}px,${y}px)`; });
        pend = [];
      }

      function stepUp(n, t, src) { // saw a higher term: adopt it and become follower (a leader/candidate "steps down")
        if (t <= n.term) return;
        const was = n.role, oldT = n.term;
        n.term = t; n.votedFor = -1; n.role = 'follower'; n.votes = new Set(); n.elapsed = 0; n.timeout = newTimeout();
        if (was === 'leader') note(`**${nm(n.id)} (old leader) sees the higher term ${t} and steps down** to follower. The higher epoch always prevails.${src === 'rv' && t - oldT > 1 ? ' A node that was cut off kept raising its term, so on rejoining it disrupts a healthy leader (real systems add a Pre-Vote phase to avoid this).' : ''}`, 'warn', 4);
        else if (was === 'candidate') note(`${nm(n.id)} sees term ${t} and abandons its candidacy.`, '', 3);
      }
      function becomeLeader(n) {
        n.role = 'leader'; n.hb = 0; n.ackCur = new Set([n.id]); n.lastAck = null; n.votes = new Set([...n.votes]);
        note(`**${nm(n.id)} wins term ${n.term}** with ${n.votes.size} of ${N} votes (majority = ${MAJ}) and becomes leader.`, 'good', 6);
        beat(n, true);
      }
      function beat(n, first) {
        if (!first) { n.lastAck = n.ackCur.size; }
        n.ackCur = new Set([n.id]); n.hb = 0;
        for (let j = 0; j < N; j++) if (j !== n.id) send(n.id, j, 'ae', { term: n.term });
      }
      function startElection(n) {
        n.term++; n.role = 'candidate'; n.votedFor = n.id; n.votes = new Set([n.id]); n.elapsed = 0; n.timeout = newTimeout();
        note(`**${nm(n.id)} times out** (no heartbeat), becomes **candidate**, increments its term to **${n.term}**, votes for itself and asks the others for votes.`, 'warn', 4);
        for (let j = 0; j < N; j++) if (j !== n.id) send(n.id, j, 'rv', { term: n.term });
      }
      function deliver(m) {
        if (m.el) m.el.remove();
        const to = S.nodes[m.to];
        if (!to.up || !connected(m.from, m.to)) return;
        if (m.type === 'rv') {
          stepUp(to, m.term, 'rv');
          let grant = false;
          if (m.term === to.term && (to.votedFor === -1 || to.votedFor === m.from)) { grant = true; to.votedFor = m.from; to.elapsed = 0; }
          if (grant) note(`${nm(to.id)} grants its single vote of term ${m.term} to ${nm(m.from)}.`, '', 2);
          else note(`${nm(to.id)} refuses ${nm(m.from)}: ${m.term < to.term ? `its term ${m.term} is older than ${to.term}` : `already voted for ${nm(to.votedFor)} in term ${to.term}`}.`, 'warn', 1);
          send(to.id, m.from, 'vote', { term: to.term, granted: grant });
        } else if (m.type === 'vote') {
          stepUp(to, m.term);
          if (to.role === 'candidate' && m.term === to.term && m.granted) { to.votes.add(m.from); if (to.votes.size >= MAJ) becomeLeader(to); }
        } else if (m.type === 'ae') {
          if (m.term < to.term) { note(`${nm(to.id)} rejects a heartbeat from ${nm(m.from)}: stale term ${m.term} < ${to.term}.`, 'warn', 3); send(to.id, m.from, 'aer', { term: to.term, ok: false }); }
          else { stepUp(to, m.term); to.role = 'follower'; to.elapsed = 0; send(to.id, m.from, 'aer', { term: to.term, ok: true }); }
        } else if (m.type === 'aer') {
          if (m.term > to.term) stepUp(to, m.term);
          else if (to.role === 'leader' && m.ok && m.term === to.term) to.ackCur.add(m.from);
        }
      }
      function tick() {
        S.now++; S.best = -1; S.pending = null;
        const due = S.msgs.filter((m) => m.at <= S.now); S.msgs = S.msgs.filter((m) => m.at > S.now);
        due.forEach(deliver);
        S.nodes.forEach((n) => {
          if (!n.up) return;
          if (n.role === 'leader') { n.hb++; if (n.hb >= HB) beat(n, false); }
          else { n.elapsed++; if (n.elapsed >= n.timeout) startElection(n); }
        });
        if (S.pending) { S.last = S.pending.text; S.lastKind = S.pending.kind; S.lastT = S.now; }
        flush(cfg.tickMs);
      }

      /* ---------- user actions ---------- */
      const leaderNow = () => S.nodes.filter((n) => n.up && n.role === 'leader').sort((a, b) => b.term - a.term)[0];
      const kill = (i) => { const n = S.nodes[i]; if (!n.up) return; n.up = false; act(`**${nm(i)} crashed**${n.role === 'leader' ? ` (it was leader of term ${n.term}): followers will notice only when their timers run out` : ''}.`, 'bad'); };
      const revive = (i) => { const n = S.nodes[i]; if (n.up) return; n.up = true; n.role = 'follower'; n.elapsed = 0; n.timeout = newTimeout(); n.votes = new Set(); act(`**${nm(i)} restarted** as a follower (it remembers its term ${n.term} and its vote, which are stored on disk).`, 'good'); };
      const sideNames = () => { const a = S.nodes.filter((n) => !n.side).map((n) => nm(n.id)), b = S.nodes.filter((n) => n.side).map((n) => nm(n.id)); return `{${a.join(', ')}} | {${b.join(', ')}}`; };
      function describe() {
        const ns = S.nodes, up = ns.filter((n) => n.up);
        const groups = [false, true].map((s) => up.filter((n) => n.side === s));
        const leaders = up.filter((n) => n.role === 'leader'), cands = up.filter((n) => n.role === 'candidate');
        const split = ns.some((n) => n.side);
        if (up.length < MAJ) return [`Only **${up.length} of ${N}** nodes ${up.length === 1 ? 'is' : 'are'} alive and a majority needs **${MAJ}**: no leader can be elected, and a sitting leader could not decide anything. Safety is kept, **availability is lost**.`, 'bad'];
        if (!groups.some((g) => g.length >= MAJ)) return [`The network is split ${sideNames()}: **neither side has ${MAJ} live nodes**, so nobody can collect a majority. Isolated nodes keep timing out and raising their term, but can never win.`, 'bad'];
        if (leaders.length >= 2) {
          const L = leaders.sort((a, b) => a.term - b.term);
          return [`**${L.map((n) => `${nm(n.id)} (term ${n.term})`).join(' and ')} both think they lead.** Not a contradiction: the higher epoch prevails, and the stale one cannot reach a quorum of acks, so it cannot decide anything. It steps down the moment it hears the higher term.`, 'warn'];
        }
        if (leaders.length === 1) {
          const L = leaders[0], side = up.filter((n) => n.side === L.side).length;
          if (side < MAJ || (L.lastAck != null && L.lastAck < MAJ)) return [`**${nm(L.id)}** still believes it leads term ${L.term}, but ${side < MAJ ? `only ${side} of ${N} nodes can even hear it` : `only ${L.lastAck} of ${N} nodes ack its heartbeats`}: **no quorum, it cannot decide anything**. The majority side will elect a new leader with a higher term.`, 'warn'];
          const lone = split && cands.length ? ` ${cands.map((n) => nm(n.id)).join(', ')} is cut off and keeps climbing terms (now ${Math.max(...cands.map((n) => n.term))}) without ever getting ${MAJ} votes.` : '';
          return [`**${nm(L.id)} is leader of term ${L.term}** and has a quorum (${L.lastAck != null ? L.lastAck + '/' + N + ' acks' : side + '/' + N + ' nodes reachable'}). Every heartbeat (blue dots) resets the followers' election timers (bars), so nobody starts an election.${lone}`, 'good'];
        }
        if (cands.length) {
          const same = cands.filter((n) => n.term === cands[0].term);
          if (same.length >= 2) return [`**Split vote:** ${same.length === 2 ? same.map((n) => nm(n.id)).join(' and ') + ' are both' : same.slice(0, -1).map((n) => nm(n.id)).join(', ') + ' and ' + nm(same[same.length - 1].id) + ' are all'} candidates in term ${same[0].term}; each already voted for itself, so ${same.length === 2 ? 'neither' : 'none of them'} can reach ${MAJ}. ${cfg.random ? 'Randomised timeouts make them retry at different moments, so one wins soon.' : 'Timeouts are identical, so they collide again and again. Turn on **Randomised election timeouts**.'}`, 'warn'];
          const c = cands[0];
          return [`**Election in progress:** ${nm(c.id)} is a candidate in term ${c.term} with ${c.votes.size} of ${MAJ} votes needed. Each node grants only one vote per term, first come first served.`, 'warn'];
        }
        return ['**No leader right now.** Followers are waiting for their randomised election timeouts to expire (watch the bars fill up).', 'warn'];
      }

      /* ---------- drawing (static structure, updated in place) ---------- */
      const cvs = ui.canvas(W, H); cvs.style.margin = '0 auto';
      const linkG = svg('g'), dotG = svg('g', { 'pointer-events': 'none' }), nodeG = svg('g');
      cvs.append(linkG, dotG, nodeG);
      const LK = {};
      for (let a = 0; a < N; a++) for (let b = a + 1; b < N; b++) {
        const line = svg('line', { x1: POS[a].x, y1: POS[a].y, x2: POS[b].x, y2: POS[b].y, 'stroke-width': 1.2 });
        const x = ui.t((POS[a].x + POS[b].x) / 2, (POS[a].y + POS[b].y) / 2, '✕', { anchor: 'middle', class: 'bold', fill: cv('red') });
        const bg = svg('circle', { cx: (POS[a].x + POS[b].x) / 2, cy: (POS[a].y + POS[b].y) / 2, r: 9, class: 'f-red' });
        linkG.append(line, bg, x); LK[a + '-' + b] = { line, x, bg };
      }
      const tickT = ui.t(10, 14, '', { class: 'small mono', fill: 'var(--muted)' });
      const legend = ui.t(W - 10, 14, 'bars: election timer (followers) / heartbeat timer (leader)', { anchor: 'end', class: 'small', fill: 'var(--muted)' });
      cvs.append(tickT, legend);
      const NE = POS.map((p, i) => {
        const g = svg('g', { transform: `translate(${p.x},${p.y})`, style: { cursor: 'pointer' } });
        const iso = svg('circle', { r: 40, fill: 'none', class: 's-red', 'stroke-width': 2, 'stroke-dasharray': '4 4' });
        const sel = svg('circle', { r: 36.5, fill: 'none', 'stroke-width': 2.6 }); sel.style.stroke = 'var(--accent)';
        const circ = svg('circle', { r: 32 });
        const name = ui.t(0, -8, nm(i), { anchor: 'middle', class: 'bold' });
        const role = ui.t(0, 9, '', { anchor: 'middle', class: 'small' });
        const termBg = svg('rect', { x: -28, y: 36, width: 56, height: 17, rx: 8.5, class: 'f-plain' });
        const term = ui.t(0, 44.5, '', { anchor: 'middle', class: 'small bold mono' });
        const barBg = svg('rect', { x: -30, y: 58, width: 60, height: 5, rx: 2.5, class: 'f-plain' });
        const bar = svg('rect', { x: -30, y: 58, width: 0, height: 5, rx: 2.5, class: 'f-gray' });
        const subBg = svg('rect', { x: -66, y: 67, width: 132, height: 15, rx: 4 }); subBg.style.fill = 'var(--bg)'; subBg.style.fillOpacity = 0.92;
        const sub = ui.t(0, 74.5, '', { anchor: 'middle', class: 'small' });
        g.append(iso, sel, circ, name, role, termBg, term, barBg, bar, subBg, sub);
        g.addEventListener('click', () => { cfg.sel = cfg.sel === i ? -1 : i; render(); });
        nodeG.appendChild(g);
        return { g, iso, sel, circ, role, term, bar, sub };
      });

      function render() {
        S.nodes.forEach((n, i) => {
          const e = NE[i], dead = !n.up, leader = !dead && n.role === 'leader';
          e.g.setAttribute('opacity', dead ? 0.55 : 1);
          e.circ.setAttribute('class', dead ? 'f-gray' : leader ? 'f-blue' : n.role === 'candidate' ? 'f-amber' : 'f-plain');
          e.circ.setAttribute('stroke-width', leader ? 3.4 : 1.6);
          e.circ.setAttribute('stroke-dasharray', dead ? '4 3' : '');
          e.iso.style.display = n.side ? '' : 'none';
          e.sel.style.display = cfg.sel === i ? '' : 'none';
          e.role.textContent = dead ? 'crashed' : leader ? '★ leader' : n.role;
          e.role.style.fill = dead ? cv('red') : leader ? cv('blue') : n.role === 'candidate' ? cv('amber') : 'var(--text-soft)';
          e.term.textContent = 'term ' + n.term;
          const frac = dead ? 0 : leader ? n.hb / HB : Math.min(1, n.elapsed / n.timeout);
          e.bar.setAttribute('width', 60 * frac);
          e.bar.setAttribute('class', leader ? 'f-blue' : frac > 0.75 ? 'f-amber' : 'f-gray');
          let sub = 'vote: ' + (n.votedFor < 0 ? '—' : nm(n.votedFor)), sc = 'var(--muted)';
          if (n.role === 'candidate' && !dead) { sub = `votes ${n.votes.size}/${MAJ} needed`; sc = cv('amber'); }
          else if (leader) { sub = n.lastAck == null ? 'quorum: ?' : `acks ${n.lastAck}/${N}${n.lastAck < MAJ ? ' ✗ no quorum' : ''}`; sc = n.lastAck != null && n.lastAck < MAJ ? cv('red') : cv('blue'); }
          else if (dead) sub = 'vote: ' + (n.votedFor < 0 ? '—' : nm(n.votedFor)) + ' (on disk)';
          e.sub.textContent = sub; e.sub.style.fill = sc;
        });
        for (let a = 0; a < N; a++) for (let b = a + 1; b < N; b++) {
          const L = LK[a + '-' + b], cut = S.nodes[a].side !== S.nodes[b].side, alive = S.nodes[a].up && S.nodes[b].up;
          L.line.setAttribute('class', cut ? 's-red' : 's-gray');
          L.line.setAttribute('stroke-dasharray', cut ? '5 4' : alive ? '' : '2 4');
          L.line.setAttribute('stroke-opacity', cut ? 0.7 : alive ? 0.3 : 0.15);
          L.x.style.display = cut ? '' : 'none'; L.bg.style.display = cut ? '' : 'none';
        }
        tickT.textContent = `tick ${S.now} · quorum = ${MAJ} of ${N}`;
        const [d, kind] = describe();
        out.set(`<b>Last event${S.lastT ? ' (t=' + S.lastT + ')' : ''}:</b> ${DDIA.inline(S.last)}<br>${DDIA.inline(d)}`, kind);
        const L = leaderNow(), s = cfg.sel >= 0 ? S.nodes[cfg.sel] : null;
        killL.disabled = !L; reviveAll.disabled = S.nodes.every((n) => n.up); healB.disabled = !S.nodes.some((n) => n.side);
        selLab.textContent = s ? `Selected ${nm(cfg.sel)}:` : 'Click a node to select it:';
        crashSel.disabled = !s; isoSel.disabled = !s;
        crashSel.textContent = s && !s.up ? 'Restart ' + nm(cfg.sel) : s ? 'Crash ' + nm(cfg.sel) : 'Crash node';
        isoSel.textContent = s && s.side ? 'Reconnect ' + nm(cfg.sel) : s ? 'Isolate ' + nm(cfg.sel) : 'Isolate node';
        runB.textContent = cfg.running ? 'Pause' : 'Auto-run';
      }
      const step1 = () => { tick(); render(); };

      /* ---------- controls ---------- */
      const out = ui.out(''), log = ui.log();
      log.el.style.maxHeight = '120px';
      const runB = ui.button('Pause', () => { cfg.running = !cfg.running; render(); }, 'primary');
      const stepB = ui.button('Step (1 tick)', () => { cfg.running = false; step1(); });
      const spd = ui.seg([{ value: 900, label: 'Slow' }, { value: 450, label: 'Normal' }, { value: 180, label: 'Fast' }], 450, (v) => { cfg.tickMs = v; setLoop(); });
      const rndT = ui.toggle('Randomised election timeouts', true, (v) => { cfg.random = v; S.nodes.forEach((n) => { n.timeout = newTimeout(); }); act(v ? 'Election timeouts are random again (7–13 ticks), so candidates rarely collide.' : 'All election timeouts are now identical (10 ticks): expect repeated split votes after a leader failure.', v ? 'good' : 'warn'); render(); });
      const killL = ui.button('Kill leader', () => { const L = leaderNow(); if (L) kill(L.id); render(); }, 'danger');
      const reviveAll = ui.button('Restart all crashed', () => { S.nodes.forEach((n) => revive(n.id)); render(); });
      const selLab = el('span', { class: 'w-note', text: '' });
      const crashSel = ui.button('Crash node', () => { if (cfg.sel < 0) return; S.nodes[cfg.sel].up ? kill(cfg.sel) : revive(cfg.sel); render(); });
      const isoSel = ui.button('Isolate node', () => { if (cfg.sel < 0) return; const n = S.nodes[cfg.sel]; n.side = !n.side; act(n.side ? `**${nm(n.id)} is cut off** from the others (network partition): it can still run, but cannot reach anyone.` : `**${nm(n.id)} reconnects** to the cluster.`, n.side ? 'bad' : 'good'); render(); });
      const splitB = ui.button('Split 2 | 3', () => {
        S.nodes.forEach((n) => { n.side = false; });
        const L = leaderNow() || S.nodes.find((n) => n.up) || S.nodes[0];
        S.nodes[L.id].side = true; S.nodes[(L.id + 1) % N].side = true;
        act(`**Network partition ${sideNames()}.** The old leader ${nm(L.id)} is in the minority side.`, 'bad'); render();
      }, 'danger');
      const healB = ui.button('Heal network', () => { S.nodes.forEach((n) => { n.side = false; }); act('**Network healed.** Everyone can talk again: stale terms will be corrected.', 'good'); render(); });
      const rstB = ui.button('Reset', () => { cfg.sel = -1; cfg.running = true; rndT.set(true); cfg.random = true; init(); render(); });

      function setLoop() { if (loopH) clearInterval(loopH); loopH = ctx.interval(() => { if (cfg.running && cfg.visible) step1(); }, cfg.tickMs); }
      if ('IntersectionObserver' in window) { const io = new IntersectionObserver((es) => { cfg.visible = es[es.length - 1].isIntersecting; }); io.observe(root); ctx.onCleanup(() => io.disconnect()); }

      root.append(
        el('p', { class: 'w-note', html: DDIA.inline('Blue dots are heartbeats that keep followers calm. Press **Kill leader**: a randomised timeout fires, a node bumps the **term** and asks for votes; **3 of 5** wins. Then try **Split 2 | 3** and watch only the majority side elect.') }),
        ui.row(runB, stepB, spd.el, rndT.el),
        ui.row(killL, reviveAll, splitB, healB, rstB),
        ui.row(selLab, crashSel, isoSel),
        ui.stage(cvs), out.el, log.el,
        el('p', { class: 'w-note', html: DDIA.inline('Epoch numbers (**term** in Raft, *ballot* in Paxos, *view* in VSR) are totally ordered: a node accepts only the highest epoch it has seen and grants **one vote per term**. Quorums for electing and for deciding must overlap, so a stale leader can never decide anything. Cost: with `n = 5` you survive 2 failures; if a majority is unreachable the system stops (CP), and a flaky link can cause needless elections.') })
      );
      init(); setLoop(); render();
    }
  });

  /* =====================================================================
     mapreduce — word count: splits → map → partition+sort (shuffle) → reduce
     ===================================================================== */
  const tokenize = (s) => s.toLowerCase().match(/[\p{L}\p{N}]+(?:['’][\p{L}\p{N}]+)*/gu) || [];
  const fnv = (s) => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); } return h >>> 0; };
  const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
  const splitLines = (lines, M) => [...Array(M)].map((_, i) => lines.slice(Math.floor((i * lines.length) / M), Math.floor(((i + 1) * lines.length) / M)));
  const mapTask = (lines) => { const o = []; lines.forEach((l) => tokenize(l).forEach((w) => o.push([w, 1]))); return o; };
  const combine = (pairs) => { const m = new Map(); pairs.forEach(([k, v]) => m.set(k, (m.get(k) || 0) + v)); return [...m]; };
  const partitionSorted = (pairs, R) => { const ps = [...Array(R)].map(() => []); pairs.forEach((p) => ps[fnv(p[0]) % R].push(p)); ps.forEach((a) => a.sort((x, y) => cmp(x[0], y[0]))); return ps; };
  const mergeRuns = (runs) => { // k-way merge of sorted runs (what a reducer does with the files it fetched)
    const ix = runs.map(() => 0), out = [];
    for (;;) { let b = -1; runs.forEach((r, i) => { if (ix[i] < r.length && (b < 0 || cmp(r[ix[i]][0], runs[b][ix[b]][0]) < 0)) b = i; }); if (b < 0) break; out.push(runs[b][ix[b]++]); }
    return out;
  };
  const reduceTask = (merged) => { // input is sorted, so equal keys are adjacent: one call per key
    const gs = []; merged.forEach(([k, v]) => { const g = gs[gs.length - 1]; if (g && g.key === k) g.vals.push(v); else gs.push({ key: k, vals: [v] }); });
    return gs.map((g) => ({ key: g.key, vals: g.vals, sum: g.vals.reduce((a, b) => a + b, 0) }));
  };
  function planJob(text, M, R, comb) {
    const lines = text.split('\n').map((s) => s.trim()).filter(Boolean);
    const splits = splitLines(lines, M), mapOut = splits.map(mapTask);
    const shuffled = mapOut.map((p) => partitionSorted(comb ? combine(p) : p, R));
    const reducerIn = [...Array(R)].map((_, r) => mergeRuns(shuffled.map((s) => s[r])));
    const groups = reducerIn.map(reduceTask);
    const total = mapOut.reduce((a, p) => a + p.length, 0);
    return { lines, splits, mapOut, shuffled, reducerIn, groups, total, withComb: mapOut.reduce((a, p) => a + combine(p).length, 0), keys: groups.reduce((a, g) => a + g.length, 0), sum: groups.reduce((a, g) => a + g.reduce((x, y) => x + y.sum, 0), 0) };
  }
  const MR_CSS = `.mr-grid{display:grid;grid-template-columns:minmax(0,1fr) 148px minmax(0,1fr);gap:10px;align-items:start;margin-top:10px}
.mr-col{display:flex;flex-direction:column;gap:8px;min-width:0}.mr-ttl{font-size:11px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:var(--muted)}
.mr-box{border:1px solid var(--border-strong);border-radius:10px;background:var(--bg-elev);padding:7px 9px;font-size:12.5px;min-width:0;border-left-width:4px}
.mr-h{display:flex;justify-content:space-between;align-items:baseline;gap:6px;font-weight:700;font-size:13px;margin-bottom:5px;flex-wrap:wrap}.mr-h small{font-weight:500;color:var(--muted);font-size:11px}
.mr-line{font-family:var(--mono);font-size:12px;color:var(--text-soft);overflow-wrap:anywhere;line-height:1.5}.mr-dim{color:var(--muted);font-size:12px}
.mr-chips{display:flex;flex-wrap:wrap;gap:3px}.mr-chip{font-family:var(--mono);font-size:11.5px;padding:0 5px;border-radius:5px;border:1px solid var(--border-strong);background:var(--bg-soft);white-space:nowrap}
.mr-part{display:flex;gap:6px;align-items:flex-start;margin-top:4px}.mr-tag{font-size:11px;font-weight:700;padding:0 6px;border-radius:99px;border:1px solid;white-space:nowrap;margin-top:1px}
.mr-c-blue{background:var(--c-blue-bg);border-color:var(--c-blue-line);color:var(--c-blue)}.mr-c-purple{background:var(--c-purple-bg);border-color:var(--c-purple-line);color:var(--c-purple)}.mr-c-teal{background:var(--c-teal-bg);border-color:var(--c-teal-line);color:var(--c-teal)}.mr-c-amber{background:var(--c-amber-bg);border-color:var(--c-amber-line);color:var(--c-amber)}
.mr-b-blue{border-left-color:var(--c-blue)}.mr-b-purple{border-left-color:var(--c-purple)}.mr-b-teal{border-left-color:var(--c-teal)}.mr-b-amber{border-left-color:var(--c-amber)}.mr-b-gray{border-left-color:var(--muted)}
.mr-mid{display:flex;flex-direction:column;gap:8px;align-items:stretch;font-size:12px;color:var(--text-soft);text-align:center}
.mr-badge{padding:4px 8px;border-radius:8px;background:var(--accent-soft);color:var(--accent-text);font-weight:700;font-size:12px}
.mr-mat{border-collapse:collapse;margin:0 auto;font-family:var(--mono);font-size:12px}.mr-mat td,.mr-mat th{border:1px solid var(--border);padding:2px 7px;min-width:28px}.mr-mat th{font-weight:700;background:var(--bg-soft)}
.mr-hash{font-family:var(--mono);font-size:11.5px;text-align:left;line-height:1.55}
.mr-stages{display:flex;flex-wrap:wrap;gap:6px}.mr-stages button{border:1px solid var(--border-strong);background:var(--bg-soft);border-radius:99px;padding:3px 11px;font-size:12.5px;font-weight:600;color:var(--muted);cursor:pointer}
.mr-stages button.done{color:var(--c-green);border-color:var(--c-green-line)}.mr-stages button.on{background:var(--accent);border-color:var(--accent);color:#fff}
.mr-ta{width:100%;font:13px var(--mono);padding:7px 9px;border:1px solid var(--border-strong);border-radius:8px;background:var(--bg);color:var(--text);resize:vertical}
.mr-bars{display:grid;gap:4px;margin-top:10px}.mr-bar{display:grid;grid-template-columns:190px 1fr 34px;gap:8px;align-items:center;font-size:12px;color:var(--muted)}.mr-bar.on{color:var(--text);font-weight:700}
.mr-bt{height:10px;border-radius:99px;background:var(--bg-soft);border:1px solid var(--border);overflow:hidden}.mr-bt i{display:block;height:100%;background:var(--c-gray-line)}.mr-bar.on .mr-bt i{background:var(--c-green)}
.mr-fx{animation:mr-in .4s ease-out both}@keyframes mr-in{from{opacity:0;transform:translateX(-22px)}to{opacity:1;transform:none}}
@media (max-width:640px){.mr-grid{grid-template-columns:1fr}.mr-bar{grid-template-columns:120px 1fr 30px}}`;
  DDIA.widget('mapreduce', {
    title: 'MapReduce: map, shuffle (partition + sort), reduce',
    mount(root, ctx) {
      const { ui } = ctx;
      const STAGES = ['Input splits', 'Map', 'Shuffle', 'Reduce', 'Output'], COL = ['blue', 'purple', 'teal', 'amber'], CAP = 40;
      const DEFAULT = ['the cat sat on the mat and the cat purred', 'the dog sat on the log and the dog barked', 'the cat and the dog sat on the mat', 'the dog chased the cat'].join('\n');
      let stage = 0, nM = 3, nR = 3, comb = false, fails = {}, rot = { m: 0, r: 0 }, failNote = '', anim = false;
      root.appendChild(el('style', { text: MR_CSS }));
      const ta = el('textarea', { class: 'mr-ta', rows: 4, maxlength: 480, spellcheck: 'false' }); ta.value = DEFAULT;
      const out = ui.out(''), grid = el('div', { class: 'mr-grid' }), bars = el('div', { class: 'mr-bars' }), tracker = el('div', { class: 'mr-stages' });
      const dim = (t) => el('div', { class: 'mr-dim', text: t });
      const chip = (p, color, k) => el('span', { class: 'mr-chip mr-c-' + color + (anim && k >= 0 ? ' mr-fx' : ''), style: anim && k >= 0 ? { animationDelay: Math.min(k, 30) * 14 + 'ms' } : {}, text: `(${p[0]}, ${p[1]})` });
      const chips = (arr, color) => el('div', { class: 'mr-chips' }, ...arr.slice(0, CAP).map((p, k) => chip(p, color, k)), arr.length > CAP ? el('span', { class: 'mr-dim', text: `+${arr.length - CAP} more` }) : null);
      const badge = (key) => (fails[key] ? el('small', { text: `attempt ${fails[key]} ✓ (attempt ${fails[key] - 1} failed, output discarded)`, style: { color: 'var(--c-amber)', fontWeight: '700' } }) : null);
      const pad = (r) => String(r).padStart(5, '0');

      function render() {
        const P = planJob(ta.value, nM, nR, comb);
        tracker.replaceChildren(...STAGES.map((s, i) => el('button', { type: 'button', class: i === stage ? 'on' : i < stage ? 'done' : '', text: `${i + 1}. ${s}`, onclick: () => { stage = i; failNote = ''; anim = true; render(); anim = false; } })));
        // mapper column
        const mappers = P.splits.map((sp, i) => {
          let body;
          if (stage === 0) body = sp.length ? sp.map((l) => el('div', { class: 'mr-line', text: l })) : [dim('empty split: no input for this mapper')];
          else if (stage === 1) body = P.mapOut[i].length ? [dim('map(line) emits (word, 1) for each word:'), chips(P.mapOut[i], 'blue')] : [dim('nothing to emit')];
          else if (stage === 2) body = [dim(comb ? 'combiner pre-sums locally, then partition by hash(key) mod R and sort:' : 'partition by hash(key) mod R, sort each partition:'), ...P.shuffled[i].map((arr, r) => el('div', { class: 'mr-part' }, el('span', { class: 'mr-tag mr-c-' + COL[r], text: 'R' + (r + 1) }), arr.length ? chips(arr, COL[r]) : dim('no keys')))];
          else body = [dim(`done: ${nR} sorted partition file${nR > 1 ? 's' : ''} on local disk; reducers have fetched them`)];
          return el('div', { class: 'mr-box mr-b-gray' }, el('div', { class: 'mr-h' }, el('span', { text: 'Mapper ' + (i + 1) }), el('small', { text: `machine ${'ABCD'[i]} · holds replica of block ${i + 1}` }), badge('m' + i)), ...body);
        });
        // reducer column
        const reducers = P.groups.map((gs, r) => {
          let body;
          if (stage < 2) body = [dim('idle: once mappers finish, fetches partition ' + (r + 1) + ' from every mapper')];
          else if (stage === 2) body = [dim(`fetched its partition from each mapper, merged (sorted by key):`), P.reducerIn[r].length ? chips(P.reducerIn[r], COL[r]) : dim('no keys hash here')];
          else if (stage === 3) body = gs.length ? gs.slice(0, 24).map((g) => el('div', { class: 'mr-line' }, el('b', { text: g.key }), ` : ${g.vals.length > 8 ? '1+1+…+1 (' + g.vals.length + ' values)' : g.vals.join('+')} = `, el('b', { text: g.sum, style: { color: 'var(--c-' + COL[r] + ')' } }))).concat(gs.length > 24 ? [dim(`+${gs.length - 24} more keys`)] : []) : [dim('reducer is never called: no key hashes here')];
          else body = [el('div', { class: 'mr-line', style: { fontWeight: '700' }, text: 'part-r-' + pad(r) }), ...(gs.length ? gs.slice(0, 24).map((g) => el('div', { class: 'mr-line', text: `${g.key}\t${g.sum}`.replace('\t', '    ') })) : [dim('(empty file)')]), gs.length > 24 ? dim(`+${gs.length - 24} more lines`) : null];
          return el('div', { class: 'mr-box mr-b-' + COL[r] }, el('div', { class: 'mr-h' }, el('span', { text: 'Reducer ' + (r + 1) }), el('small', { text: stage >= 2 ? `${P.reducerIn[r].length} pair${P.reducerIn[r].length === 1 ? '' : 's'} · ${gs.length} key${gs.length === 1 ? '' : 's'}` : '' }), badge('r' + r)), ...body);
        });
        // middle column
        const mid = [el('div', { class: 'mr-badge', text: `${stage + 1}. ${STAGES[stage]}` })];
        const caps = ['code moves to the data', 'map(record) → (key, value)*', '', 'reduce(key, values) → output', 'one sorted file per reducer'];
        if (stage === 2) {
          mid.push(dim('pairs sent mapper → reducer'), el('table', { class: 'mr-mat' }, el('tr', {}, el('th', { text: '' }), ...COL.slice(0, nR).map((c, r) => el('th', { class: 'mr-c-' + c, text: 'R' + (r + 1) }))), ...P.shuffled.map((row, m) => el('tr', {}, el('th', { text: 'M' + (m + 1) }), ...row.map((a) => el('td', { text: a.length }))))));
          const ks = [...new Set(P.mapOut.flat().map((p) => p[0]))].slice(0, 4);
          mid.push(el('div', { class: 'mr-hash' }, ...ks.map((k) => el('div', { text: `h(${k.length > 7 ? k.slice(0, 6) + '…' : k}) mod ${nR} = ${fnv(k) % nR}` }))));
        } else mid.push(el('div', { class: 'mr-glyph', style: { fontSize: '22px', color: 'var(--muted)' }, text: stage === 4 ? '✓' : '→' }), dim(caps[stage]));
        grid.replaceChildren(el('div', { class: 'mr-col' }, el('div', { class: 'mr-ttl', text: 'Map tasks' }), ...mappers), el('div', { class: 'mr-mid' }, ...mid), el('div', { class: 'mr-col' }, el('div', { class: 'mr-ttl', text: 'Reduce tasks' }), ...reducers));
        // volume bars
        const bar = (label, n, on) => el('div', { class: 'mr-bar' + (on ? ' on' : '') }, el('span', { text: label }), el('div', { class: 'mr-bt' }, el('i', { style: { width: (P.total ? (100 * n) / P.total : 0) + '%' } })), el('b', { text: n }));
        bars.replaceChildren(bar('pairs shuffled, no combiner', P.total, !comb), bar('pairs shuffled, with combiner', P.withComb, comb));
        backB.disabled = stage === 0; nextB.disabled = stage === 4; failB.disabled = stage < 1 || stage > 3 || !P.total;
        // narration
        let t, kind = '';
        if (!P.total) { t = 'No words found: type some text above. Every line is one input record.'; kind = 'warn'; }
        else if (failNote) { t = failNote; kind = 'warn'; }
        else if (stage === 0) t = `**Input splits.** The ${P.lines.length} line${P.lines.length > 1 ? 's' : ''} (${P.total} words) are divided among **${nM} map tasks**, one split each. The scheduler tries to run each mapper on a machine that already stores a replica of its block: **the code moves to the data**, not the data to the code.`;
        else if (stage === 1) t = `**Map.** The mapper is called once per record (line) and emits any number of \`(key, value)\` pairs, here \`(word, 1)\`. It keeps no state between records. ${P.total} pairs in total, in input order.`;
        else if (stage === 2) { t = `**Shuffle.** Each mapper splits its output by \`hash(key) mod ${nR}\` and sorts every partition (like an SSTable). Each reducer then downloads its partition from **every** mapper and merge-sorts the runs, so equal keys become adjacent. Same key, same reducer, always. (Nothing random: the name is misleading.) ${comb ? `**Combiner on:** mappers pre-sum locally, so only **${P.withComb}** pairs cross the network instead of **${P.total}** (${Math.round((100 * (P.total - P.withComb)) / P.total)}% less). Safe here because addition is associative.` : 'Turn on **Combiner** to see how much network traffic map-side pre-aggregation saves.'}`; }
        else if (stage === 3) t = `**Reduce.** The reducer is called **once per key** with an iterator over all its values (sorted input means only one key's values are in memory at a time). Here it just adds them up. ${P.keys} distinct words across ${nR} reducers; a skewed hot key would overload one reducer.`;
        else { t = `**Output.** Each reducer writes its own sorted file (\`part-r-00000\`…) to the distributed filesystem. Check: counts add up to **${P.sum}** = words in the input ${P.sum === P.total ? '✓' : '✗'}. A task's output only becomes visible when the task **succeeds**, and mappers/reducers are deterministic with immutable input, so a failed task is simply re-run.`; kind = P.sum === P.total ? 'good' : 'bad'; }
        out.set(DDIA.inline(t), kind);
      }
      const go = (s) => { stage = Math.max(0, Math.min(4, s)); failNote = ''; anim = true; render(); anim = false; };
      const resetFails = () => { fails = {}; failNote = ''; };
      const backB = ui.button('◀ Back', () => go(stage - 1));
      const nextB = ui.button('Next stage ▶', () => go(stage + 1), 'primary');
      const failB = ui.button('Crash a task and retry', () => {
        const kind = stage === 3 ? 'r' : 'm', n = kind === 'm' ? nM : nR, idx = rot[kind]++ % n, key = kind + idx;
        const P = planJob(ta.value, nM, nR, comb);
        const again = kind === 'm' ? JSON.stringify(mapTask(P.splits[idx])) === JSON.stringify(P.mapOut[idx]) : JSON.stringify(reduceTask(P.reducerIn[idx])) === JSON.stringify(P.groups[idx]);
        fails[key] = (fails[key] || 1) + 1;
        failNote = `**${kind === 'm' ? 'Mapper' : 'Reducer'} ${idx + 1} crashed** halfway. Its partial output was **discarded** (nobody downstream ever saw it) and the scheduler re-ran the task on the same input, maybe on another machine holding a replica. Attempt ${fails[key]} produced byte-identical output: **${again ? 'identical ✓' : 'DIFFERENT ✗'}** (checked). That is why batch jobs may retry freely: inputs are immutable and tasks have no side effects.`;
        render();
      });
      const rstB = ui.button('Reset', () => { ta.value = DEFAULT; mS.set(3); rS.set(3); nM = 3; nR = 3; comb = false; combT.set(false); stage = 0; resetFails(); render(); });
      const mS = ui.slider('Mappers', { min: 1, max: 4, step: 1, value: 3, onInput: (v) => { nM = v; resetFails(); render(); } });
      const rS = ui.slider('Reducers', { min: 1, max: 4, step: 1, value: 3, onInput: (v) => { nR = v; resetFails(); render(); } });
      const combT = ui.toggle('Combiner (map-side pre-aggregation)', false, (v) => { comb = v; render(); });
      ta.addEventListener('input', () => { resetFails(); render(); });

      root.append(
        el('p', { class: 'w-note', html: DDIA.inline('Edit the text (one record per line), then press **Next stage** to follow it through map, shuffle, reduce. Colours show which reducer each word is routed to.') }),
        ta,
        ui.row(mS.el, rS.el, combT.el),
        tracker,
        ui.row(backB, nextB, failB, rstB),
        grid, bars, out.el
      );
      render();
    }
  });
})();
