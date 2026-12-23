/* widgets: anomalies, mvcc, timeouts */
(function () {
  const { el, svg } = DDIA;
  const cut = (s, n) => (s.length > n ? s.slice(0, n - 1) + '…' : s);
  const uniq = (a) => a.filter((x, i) => a.indexOf(x) === i);
  const fmtV = (v) => (v === undefined ? '∅' : v === true ? 'on call' : v === false ? 'off call' : String(v));

  /* =====================================================================
     anomalies — a tiny transaction engine + two-transaction schedules.
     Each isolation level is just a handful of rules; outcomes fall out of the engine.
     ===================================================================== */
  const LEVELS = {
    ru:   { label: 'Read uncommitted',   read: 'dirty' },
    rc:   { label: 'Read committed',     read: 'cur' },
    si:   { label: 'Snapshot isolation', read: 'snap' },
    s2pl: { label: 'Serializable (2PL)', read: 'cur', rlocks: true },
    ssi:  { label: 'Serializable (SSI)', read: 'snap', track: true, ww: true }
  };
  const SHORT = { ru: 'Read uncomm.', rc: 'Read comm.', si: 'Snapshot', s2pl: 'Serial. 2PL', ssi: 'Serial. SSI' };

  /** Run one schedule under one isolation level; returns the trace + final verdict. */
  function simulate(sc, lv, opt) {
    const L = LEVELS[lv], ww = L.ww || (lv === 'si' && opt.detect);
    const store = {}; let seq = 0;
    const init = sc.init(opt.fix);
    Object.keys(init).forEach((k) => { store[k] = [{ v: init[k], ts: 0 }]; });
    const latest = (k) => (store[k] ? store[k][store[k].length - 1].v : undefined);
    const latestTs = (k) => (store[k] ? store[k][store[k].length - 1].ts : -1);
    const atSnap = (k, s) => { const a = store[k] || []; for (let i = a.length - 1; i >= 0; i--) if (a[i].ts <= s) return a[i].v; return undefined; };
    const all = [], trace = [], T = {};
    const mk = (lane) => { const t = { lane, name: 'T' + lane, st: 'new', snap: 0, cts: -1, pend: {}, locks: [], loc: {}, reads: [], sir: [], wrote: {}, inn: new Set(), out: new Set(), blocked: null, deferred: [], auto: false }; all.push(t); T[lane] = t; return t; };
    mk(1); mk(2);
    const act = (tx) => all.filter((o) => o !== tx && o.st === 'active');
    const dbMap = () => { const m = {}; Object.keys(store).forEach((k) => { if (latest(k) !== undefined) m[k] = latest(k); }); return m; };
    const snapDb = () => ({
      rows: Object.keys(store).filter((k) => latest(k) !== undefined).map((k) => [k, latest(k)]),
      pend: [1, 2].filter((l) => T[l].st === 'active' && Object.keys(T[l].pend).length).map((l) => [l, Object.assign({}, T[l].pend)]),
      locks: [1, 2].filter((l) => T[l].st === 'active' && T[l].locks.length).map((l) => [l, uniq(T[l].locks.map((x) => (x.t === 'P' ? 'P(' + x.pred.short + ')' : x.t + ' ' + x.key)))])
    });
    const db0 = snapDb();
    const emit = (tx, text, res, kind, note, extra) => trace.push(Object.assign({ lane: tx.lane, text, res, kind, note: note || '', db: snapDb() }, extra));

    const valOf = (tx, k, mode) => {
      if (k in tx.pend) return { v: tx.pend[k] };
      if (mode === 'dirty') { const o = act(tx).find((x) => k in x.pend); if (o) return { v: o.pend[k], dirty: o }; }
      return { v: mode === 'snap' ? atSnap(k, tx.snap) : latest(k) };
    };
    const keysView = (tx, mode) => { const s = new Set(Object.keys(store)); Object.keys(tx.pend).forEach((k) => s.add(k)); if (mode === 'dirty') act(tx).forEach((o) => Object.keys(o.pend).forEach((k) => s.add(k))); return [...s]; };
    const matching = (tx, p, mode) => { let dirty = null; const ks = keysView(tx, mode).filter((k) => { const r = valOf(tx, k, mode); if (p.test(k, r.v)) { if (r.dirty) dirty = r.dirty; return true; } return false; }); return { ks, dirty }; };

    // lock manager (row locks X/S + predicate locks P)
    const holds = (o, t, k) => o.locks.some((l) => l.t === t && l.key === k);
    const bX = (tx, k, ov, nv) => act(tx).filter((o) => o.locks.some((l) => (l.t === 'P' ? l.pred.test(k, ov) || l.pred.test(k, nv) : l.key === k)));
    const bS = (tx, k) => act(tx).filter((o) => holds(o, 'X', k));
    const bP = (tx, p) => act(tx).filter((o) => o.locks.some((l) => l.t === 'X' && (p.test(l.key, latest(l.key)) || (l.key in o.pend && p.test(l.key, o.pend[l.key])))));
    const lockOn = (tx, t, key, pred) => { if (!tx.locks.some((l) => l.t === t && l.key === key && l.pred === pred)) tx.locks.push({ t, key, pred }); };
    const cycles = (tx) => { const seen = new Set(); const go = (t) => (t.blocked ? t.blocked.by : []).some((b) => b === tx || (!seen.has(b) && (seen.add(b), go(b)))); return go(tx); };

    // SSI: track read -> write dependencies between concurrent transactions
    const conc = (tx, u) => u.st === 'active' || (u.st === 'committed' && u.cts > tx.snap);
    const hit = (r, k, ov, nv) => (r.key !== undefined ? r.key === k : r.pred.test(k, ov) || r.pred.test(k, nv));
    const edge = (reader, writer) => { reader.out.add(writer); writer.inn.add(reader); };
    const onRead = (tx, r) => { tx.sir.push(r); all.forEach((u) => { if (u !== tx && conc(tx, u) && Object.keys(u.wrote).some((k) => hit(r, k, u.wrote[k].old, u.wrote[k].nv))) edge(tx, u); }); };
    const onWrite = (tx, k, ov, nv) => all.forEach((v) => { if (v !== tx && conc(tx, v) && v.sir.some((r) => hit(r, k, ov, nv))) edge(v, tx); });

    function exec(tx, s) {
      const mode = s.lock ? 'cur' : L.read;
      let text = '';
      const W = (b, what, why) => ({ r: 'wait', by: b, text, res: '⏳ waits for ' + b.map((x) => x.name).join(', ') + ' (' + what + ')', kind: 'wait', note: why });
      const rowLockWhy = 'Row lock: the first transaction to lock the row keeps it until it commits or aborts; the other one must wait (this is how dirty writes are prevented).';
      switch (s.op) {
        case 'begin':
          tx.st = 'active'; tx.snap = seq;
          return { r: 'ok', text: 'BEGIN', res: L.read === 'snap' ? 'snapshot taken (commit #' + seq + ')' : 'started', kind: 'dim' };
        case 'get': {
          text = 'SELECT ' + s.key + (s.lock ? ' FOR UPDATE' : '');
          if (s.lock) { const b = bX(tx, s.key, latest(s.key), latest(s.key)); if (b.length) return W(b, 'lock on ' + s.key, rowLockWhy); lockOn(tx, 'X', s.key); }
          else if (L.rlocks) { const b = bS(tx, s.key); if (b.length) return W(b, 'lock on ' + s.key, 'Two-phase locking: readers wait for writers (and writers for readers) until the other side commits.'); lockOn(tx, 'S', s.key); }
          const r = valOf(tx, s.key, mode);
          tx.loc[s.as] = r.v; tx.reads.push({ key: s.key, v: r.v, dirty: !!r.dirty });
          if (L.track && !s.lock) onRead(tx, { key: s.key });
          let note = '';
          const hidden = act(tx).find((o) => s.key in o.pend);
          if (r.dirty) note = 'DIRTY READ: ' + r.dirty.name + "'s uncommitted write is visible, and it may still roll back.";
          else if (mode === 'snap' && !(s.key in tx.pend) && latest(s.key) !== r.v) note = tx.name + "'s snapshot predates a later commit, so it still returns " + fmtV(r.v) + ' (not ' + fmtV(latest(s.key)) + ').';
          else if (hidden && !(s.key in tx.pend)) note = hidden.name + "'s uncommitted write is invisible: only committed data is returned.";
          else if (s.lock) note = 'Locking read: takes the row lock and reads the latest committed value.';
          return { r: 'ok', text, res: '→ ' + fmtV(r.v), kind: r.dirty ? 'bad' : 'read', note };
        }
        case 'rows': {
          const p = s.pred; text = 'SELECT ' + p.short + (s.lock ? ' FOR UPDATE' : '');
          let note = '';
          if (s.lock) {
            const ks = matching(tx, p, 'cur').ks; let b = [];
            ks.forEach((k) => { b = b.concat(bX(tx, k, latest(k), latest(k))); });
            b = uniq(b); if (b.length) return W(b, 'locks ' + ks.join(','), rowLockWhy);
            ks.forEach((k) => lockOn(tx, 'X', k));
            note = ks.length ? 'FOR UPDATE locks every row the query returns (' + ks.join(', ') + '), then reads the latest committed data.' : 'FOR UPDATE found no rows, so there is nothing to lock: a phantom can still slip in.';
          } else if (L.rlocks) {
            const b = bP(tx, p); if (b.length) return W(b, 'predicate lock', 'Two-phase locking: the query takes a shared predicate lock on everything matching it; writers touching that range must wait.');
            lockOn(tx, 'P', undefined, p);
          }
          const m = matching(tx, p, mode), n = m.ks.length;
          tx.loc[s.as] = n; tx.reads.push({ pred: p, n, dirty: !!m.dirty });
          if (L.track && !s.lock) onRead(tx, { pred: p });
          const nCur = matching(tx, p, 'cur').ks.length;
          if (!note && mode === 'snap' && nCur !== n) note = tx.name + "'s snapshot predates a later commit, so the query still sees " + n + ' (not ' + nCur + ').';
          if (!note && m.dirty) note = 'DIRTY READ: uncommitted data of ' + m.dirty.name + ' is visible.';
          return { r: 'ok', text, res: '→ ' + n + (n === 1 ? ' row' : ' rows'), kind: m.dirty ? 'bad' : 'read', note };
        }
        case 'put': {
          const k = s.key, ov = latest(k), atomic = s.delta != null;
          const nv = atomic ? ov + s.delta : typeof s.val === 'function' ? s.val(tx.loc) : s.val;
          text = s.sql || 'UPDATE ' + k + ' = ' + (atomic ? k + ' + ' + s.delta : nv) + (s.cas ? ' WHERE ' + k + ' = ' + s.cas(tx.loc) : '');
          if (s.when && !s.when(tx.loc)) return { r: 'skip', text, res: s.skip(tx.loc), kind: 'dim', note: tx.name + ' re-checks its condition against what it read and backs off.' };
          const b = bX(tx, k, ov, nv);
          if (b.length) return W(b, 'lock on ' + k, b.some((o) => o.locks.some((l) => l.t === 'P')) || L.rlocks ? 'Two-phase locking: the write conflicts with a lock another transaction holds on what it read.' : rowLockWhy);
          lockOn(tx, 'X', k);
          if (ww && latestTs(k) > tx.snap) return { r: 'abort', text, res: '✗ aborted: concurrent update', kind: 'bad', note: 'The database sees that ' + k + ' was changed by a transaction that committed after ' + tx.name + "'s snapshot (lost-update detection) and aborts " + tx.name + '; the app retries.' };
          if (s.cas && latest(k) !== s.cas(tx.loc)) return { r: 'abort', text, res: '0 rows matched → app retries', kind: 'bad', note: 'Compare-and-set: ' + k + ' is now ' + latest(k) + ", not the " + s.cas(tx.loc) + ' ' + tx.name + ' read, so the update has no effect. The app notices and retries.' };
          tx.pend[k] = nv; tx.wrote[k] = { old: ov, nv };
          if (L.track) onWrite(tx, k, ov, nv);
          return { r: 'ok', text, res: '✓ 1 row (uncommitted)', kind: 'write', note: atomic ? 'Atomic update: the lock is taken first, then the *current* value is read and incremented in one statement, so no increment can be lost.' : '' };
        }
        case 'commit': {
          text = 'COMMIT';
          const early = [...tx.out].filter((o) => o.st === 'committed');
          if (L.track && tx.inn.size && early.length) return { r: 'abort', text, res: '✗ aborted: serialization failure', kind: 'bad', note: 'SSI: ' + tx.name + ' read data that ' + early[0].name + ' has since changed (already committed), while ' + [...tx.inn][0].name + ' read data that ' + tx.name + ' changed. That cycle cannot be serialized, so ' + tx.name + ' is aborted and retried.' };
          seq++;
          Object.keys(tx.pend).forEach((k) => { (store[k] = store[k] || []).push({ v: tx.pend[k], ts: seq }); });
          tx.cts = seq; tx.st = 'committed'; tx.locks = [];
          return { r: 'ok', text, res: '✓ committed', kind: 'commit', note: '' };
        }
        default:
          tx.st = 'aborted'; tx.pend = {}; tx.locks = [];
          return { r: 'ok', text: 'ROLLBACK', res: 'rolled back, writes discarded', kind: 'dim', note: '' };
      }
    }

    let waking = false, again = false;
    function attempt(tx, s, resumed, wasBlocked) {
      const r = exec(tx, s);
      if (r.r === 'wait') {
        tx.blocked = { s, by: r.by };
        if (!wasBlocked) emit(tx, r.text, r.res, 'wait', r.note);
        if (cycles(tx)) {
          tx.blocked = null; tx.deferred = []; tx.st = 'aborted'; tx.auto = true; tx.pend = {}; tx.locks = [];
          emit(tx, 'DEADLOCK', '✗ deadlock → ' + tx.name + ' aborted', 'bad', 'The two transactions wait for each other forever. The database detects the cycle and aborts one of them; the app retries it.');
          wake();
        }
        return;
      }
      tx.blocked = null;
      if (r.r === 'abort') { tx.st = 'aborted'; tx.auto = true; tx.pend = {}; tx.locks = []; tx.deferred = []; }
      emit(tx, (resumed ? '▶ ' : '') + r.text, r.res, r.kind, r.note);
      if (tx.st !== 'active') wake();
    }
    function drain(t) { while (t.st === 'active' && !t.blocked && t.deferred.length) attempt(t, t.deferred.shift(), false, false); }
    function wake() {
      if (waking) { again = true; return; }
      waking = true;
      do {
        again = false;
        [1, 2].forEach((l) => { const t = T[l]; if (t.st === 'active' && t.blocked) { const s = t.blocked.s; t.blocked = { s, by: [] }; attempt(t, s, true, true); drain(t); } });
      } while (again);
      waking = false;
    }

    sc.steps(opt.fix).forEach((s) => {
      const t = T[s.l];
      if (t.st === 'aborted') return;
      if (t.blocked) t.deferred.push(s); else attempt(t, s, false, false);
    });
    [1, 2].forEach((l) => {
      if (T[l].st === 'aborted' && T[l].auto) {
        emit(T[l], '↻ ' + T[l].name + ' retried by the app', '', 'retry', 'The application retries the aborted transaction from the start, with a fresh snapshot.');
        const nt = mk(l);
        sc.steps(opt.fix).filter((s) => s.l === l).forEach((s) => { if (nt.st !== 'aborted') attempt(nt, s, false, false); });
      }
    });
    const db = dbMap(), c = { db, T, all };
    return { trace, db0, db, chk: sc.check(c), inv: sc.inv(db, c) };
  }

  /* ---- schedules (the app code is fixed; only the isolation level varies) ---- */
  const B = (l) => ({ l, op: 'begin' }), C = (l) => ({ l, op: 'commit' }), A = (l) => ({ l, op: 'abort' });
  const G = (l, key, as, o) => Object.assign({ l, op: 'get', key, as }, o);
  const Rw = (l, pred, as, o) => Object.assign({ l, op: 'rows', pred, as }, o);
  const P = (l, key, val, o) => Object.assign({ l, op: 'put', key, val }, o);
  const doctors = { short: 'on_call doctors', test: (k, v) => (k === 'alice' || k === 'bob') && v === true };
  const booked = { short: 'bookings @ noon', test: (k, v) => k.slice(0, 3) === 'bk:' && v === 'noon' };
  const FIXES = { none: 'none (naive app code)', atomic: 'atomic UPDATE x = x + 1', lock: 'SELECT … FOR UPDATE', cas: 'compare-and-set (WHERE x = old)', materialize: 'materialise the conflict (lock a slot row)' };
  const SC = {
    dirty: {
      label: 'Dirty read', who: ['writes x, then rolls back', 'reads x'], fixes: ['none'],
      init: () => ({ x: 2 }),
      steps: () => [B(1), B(2), P(1, 'x', 3), G(2, 'x', 'v'), A(1), C(2)],
      check: (c) => { const d = c.all.map((t) => t.reads.find((r) => r.dirty)).find(Boolean); return d ? { bad: true, msg: 'T2 read x = ' + d.v + ', a value T1 then rolled back: data that never officially existed.' } : { bad: false, msg: 'T2 only ever saw the committed x = 2, never T1’s uncommitted 3.' }; },
      inv: (db) => ({ text: 'committed x = ' + db.x, ok: true }),
      hint: 'Fix: use read committed or stronger (so uncommitted writes are never returned).'
    },
    skew: {
      label: 'Read skew', who: ['Alice reads both accounts', 'transfers $100 acct2 → acct1'], fixes: ['none'],
      init: () => ({ acct1: 500, acct2: 500 }),
      steps: () => [B(1), G(1, 'acct1', 'a'), B(2), P(2, 'acct1', 600), P(2, 'acct2', 400), C(2), G(1, 'acct2', 'b'), C(1)],
      check: (c) => { const l = c.T[1].loc, sum = l.a + l.b; return sum === 1000 || isNaN(sum) ? { bad: false, msg: 'Alice saw ' + l.a + ' + ' + l.b + ' = $1000: one consistent state.' } : { bad: true, msg: 'Alice saw ' + l.a + ' + ' + l.b + ' = $' + sum + ': $100 “vanished” because she read acct1 before and acct2 after the transfer.' }; },
      inv: (db, c) => { const l = c.T[1].loc, s = l.a + l.b; return { text: 'Alice’s total = $' + s, ok: s === 1000 }; },
      hint: 'Fix: snapshot isolation. Every query of the transaction reads the same consistent snapshot (essential for backups and analytics).'
    },
    lost: {
      label: 'Lost update', who: ['x = x + 1 (read-modify-write)', 'x = x + 1 (read-modify-write)'], fixes: ['none', 'atomic', 'lock', 'cas'],
      init: () => ({ x: 42 }),
      steps: (fix) => fix === 'atomic' ? [B(1), B(2), P(1, 'x', null, { delta: 1 }), P(2, 'x', null, { delta: 1 }), C(1), C(2)]
        : fix === 'lock' ? [B(1), B(2), G(1, 'x', 'a', { lock: true }), G(2, 'x', 'a', { lock: true }), P(1, 'x', (l) => l.a + 1), C(1), P(2, 'x', (l) => l.a + 1), C(2)]
        : fix === 'cas' ? [B(1), B(2), G(1, 'x', 'a'), G(2, 'x', 'a'), P(1, 'x', (l) => l.a + 1, { cas: (l) => l.a }), C(1), P(2, 'x', (l) => l.a + 1, { cas: (l) => l.a }), C(2)]
        : [B(1), B(2), G(1, 'x', 'a'), G(2, 'x', 'a'), P(1, 'x', (l) => l.a + 1), C(1), P(2, 'x', (l) => l.a + 1), C(2)],
      check: (c) => (c.db.x === 44 ? { bad: false, msg: 'Both increments counted: x = 44.' } : { bad: true, msg: 'x ended as ' + c.db.x + ' instead of 44: the second write clobbered the first increment.' }),
      inv: (db) => ({ text: 'x = ' + db.x + ' (expect 44)', ok: db.x === 44 }),
      hint: 'Fix: atomic UPDATE, SELECT … FOR UPDATE, compare-and-set, or a database that detects lost updates (PostgreSQL / Oracle / SQL Server; not MySQL/InnoDB).'
    },
    wskew: {
      label: 'Write skew', who: ['Alice goes off call', 'Bob goes off call'], fixes: ['none', 'lock'],
      init: () => ({ alice: true, bob: true }),
      steps: (fix) => { const lk = fix === 'lock', sk = (l) => 'n = ' + l.n + ' → stays on call'; return [B(1), B(2), Rw(1, doctors, 'n', { lock: lk }), Rw(2, doctors, 'n', { lock: lk }),
        P(1, 'alice', false, { when: (l) => l.n >= 2, sql: 'UPDATE alice SET on_call=false', skip: sk }), P(2, 'bob', false, { when: (l) => l.n >= 2, sql: 'UPDATE bob SET on_call=false', skip: sk }), C(1), C(2)]; },
      check: (c) => { const n = (c.db.alice === true) + (c.db.bob === true); return n === 0 ? { bad: true, msg: 'Alice and Bob each saw 2 doctors on call, each went off call: 0 doctors on call. Different rows were updated, so no write-write conflict was ever noticed.' } : { bad: false, msg: 'The rule “≥ 1 doctor on call” holds (' + n + ' on call).' }; },
      inv: (db) => { const n = (db.alice === true) + (db.bob === true); return { text: n + ' on call (need ≥ 1)', ok: n >= 1 }; },
      hint: 'Fix: SELECT … FOR UPDATE on the rows you depend on, or serializable isolation.'
    },
    phantom: {
      label: 'Phantom', who: ['books room 123 at noon', 'books room 123 at noon'], fixes: ['none', 'materialize'],
      init: (fix) => (fix === 'materialize' ? { slot: 'free' } : {}),
      steps: (fix) => { const m = fix === 'materialize', sk = (l) => 'n = ' + l.n + ' → slot taken, no insert'; return [B(1), B(2)].concat(m ? [G(1, 'slot', 's', { lock: true }), G(2, 'slot', 's', { lock: true })] : [],
        [Rw(1, booked, 'n', { lock: m }), Rw(2, booked, 'n', { lock: m }), P(1, 'bk:alice', 'noon', { when: (l) => l.n === 0, sql: 'INSERT booking(alice, noon)', skip: sk }), P(2, 'bk:bob', 'noon', { when: (l) => l.n === 0, sql: 'INSERT booking(bob, noon)', skip: sk }), C(1), C(2)]); },
      check: (c) => { const n = Object.keys(c.db).filter((k) => k.slice(0, 3) === 'bk:').length; return n > 1 ? { bad: true, msg: 'Both checks found no booking, both inserted one: room 123 is double-booked. The conflicting row did not exist yet, so there was nothing to lock.' } : { bad: false, msg: n + ' booking for the slot: no double-booking.' }; },
      inv: (db) => { const n = Object.keys(db).filter((k) => k.slice(0, 3) === 'bk:').length; return { text: n + ' booking(s) (max 1)', ok: n <= 1 }; },
      hint: 'FOR UPDATE cannot lock rows that do not exist yet. Fix: materialise the conflict (lock a row per room+slot), a unique constraint, or serializable isolation.'
    }
  };

  DDIA.widget('anomalies', {
    title: 'Race-condition lab: what does each isolation level prevent?',
    mount(root, ctx) {
      const { ui } = ctx;
      const DEF = { an: 'wskew', lv: 'si', fix: 'none', detect: false };
      const S = Object.assign({ step: 0 }, DEF);
      let run;
      const X = [8, 252], BW = 236, DX = 498, DW = 214, RH = 40, Y0 = 46;
      const cv = ui.canvas(720, 300);
      const out = ui.out('');
      const anSel = ui.select('Anomaly', Object.keys(SC).map((k) => ({ value: k, label: SC[k].label })), S.an, (v) => { S.an = v; if (!SC[v].fixes.includes(S.fix)) S.fix = 'none'; recompute(); });
      const lvSeg = ui.seg(Object.keys(LEVELS).map((k) => ({ value: k, label: LEVELS[k].label })), S.lv, (v) => { S.lv = v; recompute(); });
      const fixSel = el('select'); const fixLbl = el('label', { class: 'w-ctl' }, 'App code', fixSel);
      fixSel.addEventListener('change', () => { S.fix = fixSel.value; recompute(); });
      const det = ui.toggle('SI engine detects lost updates (PostgreSQL-style)', false, (v) => { S.detect = v; recompute(); });
      const matrix = el('table', { class: 'tbl' });
      const bBack = ui.button('◀ Back', () => { S.step = Math.max(0, S.step - 1); render(); });
      const bNext = ui.button('Step ▶', () => { S.step = Math.min(run.trace.length, S.step + 1); render(); }, 'primary');
      const bAll = ui.button('Run all ⏭', () => { S.step = run.trace.length; render(); });
      const bRestart = ui.button('⏮ Replay', () => { S.step = 0; render(); });
      const bReset = ui.button('Reset', () => { Object.assign(S, DEF); anSel.set(S.an); lvSeg.set(S.lv); det.set(false); recompute(); });

      function recompute() {
        fixSel.innerHTML = '';
        SC[S.an].fixes.forEach((f) => fixSel.appendChild(el('option', { value: f, text: FIXES[f] })));
        fixSel.value = S.fix; fixLbl.style.display = SC[S.an].fixes.length > 1 ? '' : 'none';
        det.el.style.display = S.lv === 'si' ? '' : 'none';
        run = simulate(SC[S.an], S.lv, S);
        S.step = run.trace.length;
        render();
      }

      function draw() {
        const tr = run.trace, n = tr.length, sc = SC[S.an];
        const H = Math.max(Y0 + n * RH + 8, 270);
        cv.setAttribute('viewBox', '0 0 720 ' + H); cv.replaceChildren();
        [0, 1].forEach((i) => {
          cv.appendChild(ui.t(X[i] + BW / 2, 14, 'T' + (i + 1) + ' · ' + sc.who[i], { anchor: 'middle', class: 'bold small ' + (i ? 't-purple' : 't-blue') }));
          cv.appendChild(svg('line', { x1: X[i] + BW / 2, x2: X[i] + BW / 2, y1: 28, y2: H - 6, class: 's-gray', 'stroke-dasharray': '3 4', opacity: 0.35 }));
        });
        const cls = { dim: 'f-gray', read: 'f-plain', write: 'f-blue', commit: 'f-green', wait: 'f-amber', bad: 'f-red', retry: 'f-amber' };
        const rc = { bad: 't-red', wait: 't-amber', commit: 't-green' };
        tr.slice(0, S.step).forEach((e, i) => {
          const y = Y0 + i * RH, g = svg('g', { style: { cursor: 'pointer' }, onclick: () => { S.step = i + 1; render(); } });
          if (e.kind === 'retry') {
            g.appendChild(svg('rect', { x: X[0], y, width: X[1] + BW - X[0], height: RH - 7, rx: 6, class: 'f-amber', 'stroke-dasharray': '4 3', style: { strokeWidth: i === S.step - 1 ? 2.2 : 1 } }));
            g.appendChild(ui.t(X[0] + (X[1] + BW - X[0]) / 2, y + (RH - 7) / 2, e.text, { anchor: 'middle', class: 'bold small t-amber' }));
          } else {
            const x = X[e.lane - 1];
            g.appendChild(svg('rect', { x, y, width: BW, height: RH - 7, rx: 6, class: cls[e.kind] || 'f-plain', style: { strokeWidth: i === S.step - 1 ? 2.4 : 1 } }));
            g.appendChild(ui.t(x + 9, y + 11, cut(e.text, 36), { class: 'bold small' }));
            g.appendChild(ui.t(x + 9, y + 24, cut(e.res, 40), { class: 'small ' + (rc[e.kind] || 't-soft') }));
          }
          cv.appendChild(g);
        });
        // database panel
        const cur = S.step ? tr[S.step - 1].db : run.db0, prev = S.step > 1 ? tr[S.step - 2].db : run.db0, fin = S.step === n;
        const pm = {}; prev.rows.forEach(([k, v]) => { pm[k] = v; });
        const lines = [];
        cur.rows.forEach(([k, v]) => lines.push({ t: k + ' = ' + fmtV(v), c: pm[k] !== v ? 't-green bold' : 't-main' }));
        if (!cur.rows.length) lines.push({ t: '(no rows yet)', c: 't-soft' });
        cur.pend.forEach(([l, w]) => Object.keys(w).forEach((k) => lines.push({ t: 'T' + l + ' pending: ' + k + ' = ' + fmtV(w[k]), c: 't-amber' })));
        cur.locks.forEach(([l, ls]) => lines.push({ t: cut('T' + l + ' locks: ' + ls.join(', '), 34), c: 't-soft' }));
        const ph = 34 + lines.length * 17 + (fin ? 40 : 6);
        cv.appendChild(svg('rect', { x: DX, y: Y0 - 4, width: DW, height: ph, rx: 8, class: 'f-plain' }));
        cv.appendChild(ui.t(DX + 10, Y0 + 10, 'Database (committed)', { class: 'bold small t-soft' }));
        lines.forEach((l, i) => cv.appendChild(ui.t(DX + 10, Y0 + 32 + i * 17, l.t, { class: 'small mono ' + l.c })));
        if (fin) {
          const y = Y0 + 32 + lines.length * 17 + 2;
          cv.appendChild(svg('rect', { x: DX + 6, y, width: DW - 12, height: 30, rx: 6, class: run.inv.ok ? 'f-green' : 'f-red' }));
          cv.appendChild(ui.t(DX + DW / 2, y + 15, cut((run.inv.ok ? '✓ ' : '✗ ') + run.inv.text, 30), { anchor: 'middle', class: 'bold small ' + (run.inv.ok ? 't-green' : 't-red') }));
        }
      }

      function drawMatrix() {
        matrix.innerHTML = '';
        matrix.appendChild(el('thead', {}, el('tr', {}, el('th', { text: 'anomaly ↓  /  isolation →' }), ...Object.keys(LEVELS).map((k) => el('th', { text: SHORT[k], style: { textAlign: 'center' } })))));
        const tb = el('tbody');
        Object.keys(SC).forEach((a) => {
          const tr = el('tr', {}, el('td', { text: SC[a].label }));
          Object.keys(LEVELS).forEach((lv) => {
            const r = a === S.an && lv === S.lv ? run : simulate(SC[a], lv, { fix: a === S.an ? S.fix : 'none', detect: S.detect });
            const sel = a === S.an && lv === S.lv;
            tr.appendChild(el('td', { class: r.chk.bad ? 'no' : 'yes', text: r.chk.bad ? '✗ occurs' : '✓ safe', style: { textAlign: 'center', cursor: 'pointer', outline: sel ? '2px solid var(--accent)' : 'none', outlineOffset: '-2px', fontSize: '13px', padding: '6px 8px' }, onclick: () => { S.an = a; S.lv = lv; if (!SC[a].fixes.includes(S.fix)) S.fix = 'none'; anSel.set(a); lvSeg.set(lv); recompute(); } }));
          });
          tb.appendChild(tr);
        });
        matrix.appendChild(tb);
      }

      function describe(e) {
        const kind = e.kind === 'bad' ? 'bad' : e.kind === 'wait' ? 'warn' : '';
        out.set('<b>' + (e.kind === 'retry' ? '' : 'T' + e.lane + ' ') + '</b><code>' + DDIA.esc(e.text) + '</code> ' + DDIA.esc(e.res) + (e.note ? '<br>' + DDIA.inline(e.note) : ''), kind);
      }
      function render() {
        const n = run.trace.length;
        draw();
        bBack.disabled = S.step === 0; bNext.disabled = S.step === n; bAll.disabled = S.step === n;
        if (S.step === 0) out.set('Press <b>Step ▶</b> to play the two transactions one statement at a time, or <b>Run all</b> for the outcome.', '');
        else if (S.step < n) describe(run.trace[S.step - 1]);
        else {
          const c = run.chk, sc = SC[S.an], why = uniq(run.trace.slice().sort((x, y) => (x.kind === 'wait' || x.kind === 'bad' ? 0 : 1) - (y.kind === 'wait' || y.kind === 'bad' ? 0 : 1)).map((e) => e.note).filter(Boolean)).slice(0, 2).map((x) => DDIA.inline(x));
          if (c.bad) out.set('<b>✗ ' + sc.label + ' occurs under ' + LEVELS[S.lv].label + '.</b> ' + DDIA.inline(c.msg) + '<br>' + DDIA.inline(sc.hint), 'bad');
          else out.set('<b>✓ ' + sc.label + ' is prevented under ' + LEVELS[S.lv].label + '.</b> ' + DDIA.inline(c.msg) + (why.length ? '<br>How: ' + why.join(' ') : ''), 'good');
        }
        drawMatrix();
      }

      root.appendChild(el('p', { class: 'w-note', html: DDIA.inline('Pick an **anomaly** and an **isolation level**: the two transactions play out against a small engine that implements that level’s rules. Click any ✓/✗ cell below to jump to it, or click a box in the timeline.') }));
      root.appendChild(ui.row(anSel.el, fixLbl, det.el));
      root.appendChild(ui.row(lvSeg.el));
      root.appendChild(ui.stage(cv));
      root.appendChild(ui.row(bRestart, bBack, bNext, bAll, bReset)).style.marginTop = '10px';
      root.appendChild(out.el);
      root.appendChild(el('div', { class: 'tbl-wrap', style: { marginTop: '12px' } }, matrix));
      root.appendChild(el('p', { class: 'w-note', style: { marginTop: '6px' }, text: 'Table is computed by running every anomaly under every level with the engine above (the selected anomaly uses your “App code” choice).' }));
      recompute();
    }
  });

  /* =====================================================================
     mvcc — row versions tagged with created_by / deleted_by, visibility evaluated per version
     ===================================================================== */
  const mvStatus = (s, t) => (s.tx[t] ? s.tx[t].st : 'committed'); // old txids (e.g. 3) committed long ago
  const mvActive = (s) => Object.keys(s.tx).map(Number).filter((t) => s.tx[t].st === 'active');
  const mvReader = (s, v) => (v === 'new' ? { id: s.next, snap: mvActive(s) } : { id: v, snap: s.tx[v].snap });
  /** The book's rules: can reader R see the effects of transaction t? */
  function mvSeen(s, R, t) {
    if (t === R.id) return [true, 'my own write'];
    if (R.snap.includes(t)) return [false, 'txn ' + t + ' was in progress when I started (rule 1)'];
    if (mvStatus(s, t) === 'aborted') return [false, 'txn ' + t + ' aborted (rule 2)'];
    if (t > R.id) return [false, 'txn ' + t + ' started after me (rule 3)'];
    if (mvStatus(s, t) === 'active') return [false, 'txn ' + t + ' is still in progress'];
    return [true, 'txn ' + t + ' committed before my snapshot'];
  }
  function mvRowVis(s, R, r) {
    const c = mvSeen(s, R, r.cb);
    if (!c[0]) return { vis: false, why: 'created_by: ' + c[1] };
    if (r.db == null) return { vis: true, why: 'created_by: ' + c[1] + '; deleted_by is empty' };
    const d = mvSeen(s, R, r.db);
    return d[0] ? { vis: false, why: 'deleted_by: ' + d[1] + ' → gone for me' } : { vis: true, why: 'created_by ok; but deleted_by ' + r.db + ' is invisible to me: ' + d[1] };
  }
  function mvBegin(s) { const id = s.next++; s.tx[id] = { st: 'active', snap: mvActive(s), wait: null }; return id; }
  function mvSettle(s, d) { // transaction d finished: wake writers that were waiting for its row locks
    const msgs = [];
    mvActive(s).forEach((t) => {
      const w = s.tx[t].wait;
      if (!w || w.on !== d) return;
      s.tx[t].wait = null;
      if (mvStatus(s, d) === 'aborted') msgs.push('T' + t + ' resumes: ' + mvWrite(s, t, w.acct, w.delta).msg);
      else { s.tx[t].st = 'aborted'; msgs.push('T' + t + ' aborted: T' + d + ' committed a change to the row it was waiting for (“could not serialize access due to concurrent update”).'); mvSettle(s, t); }
    });
    return msgs;
  }
  function mvWrite(s, t, acct, delta) { // delta = null → DELETE
    const R = mvReader(s, t), me = 'T' + t;
    const v = s.rows.find((r) => r.id === acct && mvRowVis(s, R, r).vis);
    if (!v) return { msg: me + ' cannot see account ' + acct + ' (it is deleted, or its creator is invisible to ' + me + ').', kind: 'warn' };
    if (v.db != null && mvStatus(s, v.db) !== 'aborted') {
      if (mvStatus(s, v.db) === 'active') { s.tx[t].wait = { acct, delta, on: v.db }; return { msg: me + ' wants to change account ' + acct + ', but T' + v.db + ' already marked that version `deleted_by = ' + v.db + '` and holds the row’s write lock. **Writers block writers**: ' + me + ' waits until T' + v.db + ' commits or aborts.', kind: 'warn' }; }
      s.tx[t].st = 'aborted'; mvSettle(s, t);
      return { msg: 'T' + v.db + ' committed a change to this row after ' + me + '’s snapshot, so ' + me + ' is aborted (“could not serialize access due to concurrent update”): snapshot isolation catches the lost update. Retry in a new transaction.', kind: 'bad' };
    }
    v.db = t;
    if (delta === null) return { msg: me + ' DELETE: the row is not removed, only marked `deleted_by = ' + t + '`.', kind: '' };
    s.rows.push({ id: acct, bal: v.bal + delta, cb: t, db: null });
    return { msg: me + ' runs UPDATE, which is internally a delete + create: the $' + v.bal + ' version gets `deleted_by = ' + t + '` and a new $' + (v.bal + delta) + ' version is inserted with `created_by = ' + t + '`. Nobody was blocked or overwritten.', kind: '' };
  }
  function mvFresh() {
    const s = { next: 12, tx: {}, rows: [{ id: 1, bal: 500, cb: 3, db: null }, { id: 2, bal: 500, cb: 3, db: null }], cur: 12, acct: 2 };
    mvBegin(s); mvBegin(s); mvWrite(s, 13, 2, -100); s.cur = 12;
    return s;
  }

  DDIA.widget('mvcc', {
    title: 'MVCC: which row versions can this transaction see?',
    mount(root, ctx) {
      const { ui } = ctx;
      let s = mvFresh();
      const txBar = el('div', { class: 'w-seg' }), info = el('div', { class: 'w-note' }), tbl = el('table', { class: 'tbl' });
      const out = ui.out(''), log = ui.log();
      const say = (html, kind, line) => { out.set(html, kind); if (line) log.add(line, kind === 'bad' ? 'bad' : kind === 'warn' ? 'warn' : ''); };
      const accSel = ui.seg([{ value: 1, label: 'account 1' }, { value: 2, label: 'account 2' }], 2, (v) => { s.acct = v; });
      const curTx = () => (s.cur !== 'new' ? s.tx[s.cur] : null);
      const live = () => { const t = curTx(); return t && t.st === 'active' && !t.wait; };
      const total = (R) => { const rows = s.rows.filter((r) => mvRowVis(s, R, r).vis).sort((a, b) => a.id - b.id); return { rows, sum: rows.reduce((a, r) => a + r.bal, 0), txt: rows.map((r) => 'acct ' + r.id + ' = $' + r.bal).join(', ') || '(no rows)' }; };
      const after = (msgs) => msgs.forEach((m) => { log.add(m, 'warn'); });

      const bBegin = ui.button('Begin txn', () => { const id = mvBegin(s); s.cur = id; const R = mvReader(s, id); say('<b>T' + id + ' begins</b> with txid ' + id + '. Its snapshot remembers which transactions are in progress right now: <code>{' + R.snap.join(', ') + '}</code>. Everything those do later (even if they commit) stays invisible to T' + id + '.', '', 'T' + id + ' begin, snapshot {' + R.snap.join(',') + '}'); render(); }, 'primary');
      const upd = (delta, label) => ui.button(label, () => { const r = mvWrite(s, s.cur, s.acct, delta); say(DDIA.inline(r.msg), r.kind, 'T' + s.cur + ' ' + label + ' acct ' + s.acct); render(); });
      const bDec = upd(-100, '− $100'), bInc = upd(100, '+ $100'), bDel = upd(null, 'DELETE');
      const bCommit = ui.button('Commit', () => { const t = s.cur; s.tx[t].st = 'committed'; const m = mvSettle(s, t); say('<b>T' + t + ' commits.</b> Its versions are now visible to every transaction that starts <i>after</i> this point; transactions already running (their snapshot lists T' + t + ' as in progress) still ignore them.' + (m.length ? '<br>' + DDIA.inline(m.join(' ')) : ''), 'good', 'T' + t + ' commit'); render(); }, 'primary');
      const bAbort = ui.button('Abort', () => { const t = s.cur; s.tx[t].st = 'aborted'; s.tx[t].wait = null; const m = mvSettle(s, t); say('<b>T' + t + ' aborts.</b> Nothing is undone in place: the versions it created simply stay invisible (rule 2) until garbage collection removes them.' + (m.length ? '<br>' + DDIA.inline(m.join(' ')) : ''), 'warn', 'T' + t + ' abort'); render(); }, 'danger');
      const bRead = ui.button('Read all accounts', () => {
        const mine = total(mvReader(s, s.cur)), now = total(mvReader(s, 'new')), who = s.cur === 'new' ? 'A new transaction' : 'T' + s.cur;
        const diff = s.cur !== 'new' && mine.txt !== now.txt;
        say('<b>' + who + '</b> reads <code>SELECT * FROM accounts</code> → ' + mine.txt + ' <b>(total $' + mine.sum + ')</b>' + (s.cur === 'new' ? '' : '<br>A transaction starting right now would see: ' + now.txt + ' (total $' + now.sum + ').') + (diff ? '<br><b>They differ:</b> ' + who + ' keeps seeing its own consistent snapshot (repeatable read) while others have moved on. No locks were taken, nobody blocked.' : ''), diff ? 'good' : '', who + ' read: ' + mine.txt);
        render();
      });
      const bGC = ui.button('Garbage-collect', () => { const live2 = mvActive(s).map((t) => mvReader(s, t)).concat([mvReader(s, 'new')]); const n0 = s.rows.length; s.rows = s.rows.filter((r) => !(mvStatus(s, r.cb) === 'aborted' || (r.db != null && mvStatus(s, r.db) === 'committed' && live2.every((R) => mvSeen(s, R, r.db)[0])))); const n = n0 - s.rows.length; say(n ? '<b>Garbage collection removed ' + n + ' version' + (n > 1 ? 's' : '') + '</b>: marked deleted by a committed transaction that every running transaction already treats as finished (or created by an aborted one). Nobody can ever read them again.' : '<b>Nothing to collect.</b> Every old version is still needed by some running transaction: a long-running transaction keeps old versions alive.', n ? 'good' : 'warn', 'GC removed ' + n); render(); });
      const bReset = ui.button('Reset', () => { s = mvFresh(); log.clear(); log.add('T12 begin, snapshot {}'); log.add('T13 begin, snapshot {12}'); log.add('T13 UPDATE acct 2 − $100 (uncommitted)'); accSel.set(2); intro(); render(); });

      function intro() { say('<b>Figure 7-7 state.</b> T13 has deducted $100 from account 2 but has not committed: the $500 version got <code>deleted_by = 13</code>, and a $400 version was created by 13. T12 (selected) ignores both because T13 has a later txid (rule 3, and it is uncommitted anyway), so T12 still sees $500. Try: <b>+ $100</b> on account 1, <b>Commit</b>, then <b>Read</b> as T12 and as a new snapshot.', ''); }

      function render() {
        txBar.innerHTML = '';
        Object.keys(s.tx).map(Number).forEach((t) => {
          const x = s.tx[t], g = x.st === 'active' ? (x.wait ? '⏳' : '●') : x.st === 'committed' ? '✓' : '✗';
          const b = el('button', { type: 'button', class: s.cur === t ? 'on' : '', text: 'T' + t + ' ' + g }); b.addEventListener('click', () => { s.cur = t; render(); }); txBar.appendChild(b);
        });
        const nb = el('button', { type: 'button', class: s.cur === 'new' ? 'on' : '', text: 'new snapshot' }); nb.addEventListener('click', () => { s.cur = 'new'; render(); }); txBar.appendChild(nb);
        const R = mvReader(s, s.cur), ok = live(), t = curTx(), who = s.cur === 'new' ? 'a new transaction' : 'T' + s.cur;
        info.innerHTML = DDIA.inline('Reader **' + who + '**: txid ' + (s.cur === 'new' ? 'next (' + R.id + ')' : R.id) + '; in progress when it started: `{' + R.snap.join(', ') + '}`. It ignores those, any aborted txn and any txid > ' + R.id + '.' + (t && t.wait ? ' **Waiting** for the row lock of T' + t.wait.on + '.' : ''));
        [bDec, bInc, bDel, bCommit].forEach((b) => { b.disabled = !ok; }); bAbort.disabled = !(t && t.st === 'active');
        bRead.disabled = false; bGC.disabled = false;
        tbl.innerHTML = '';
        tbl.appendChild(el('thead', {}, el('tr', {}, ...['acct', 'balance', 'created_by', 'deleted_by', 'visible to ' + who + '?', 'why'].map((h) => el('th', { text: h })))));
        const tb = el('tbody');
        s.rows.map((r, i) => [r, i]).sort((a, b) => a[0].id - b[0].id || a[1] - b[1]).forEach(([r]) => {
          const v = mvRowVis(s, R, r), st = (x) => (x == null ? '—' : x + ' · ' + mvStatus(s, x));
          const tr = el('tr', { style: v.vis ? { background: 'var(--c-green-bg)' } : { opacity: 0.8 } },
            el('td', { text: String(r.id) }), el('td', { text: '$' + r.bal, style: { fontFamily: 'var(--mono)' } }),
            el('td', { text: st(r.cb), style: { whiteSpace: 'nowrap', fontSize: '13px' } }), el('td', { text: st(r.db), style: { whiteSpace: 'nowrap', fontSize: '13px' } }),
            el('td', { class: v.vis ? 'yes' : 'no', text: v.vis ? '✓ visible' : '✗ hidden', style: { whiteSpace: 'nowrap' } }),
            el('td', { text: v.why, style: { fontSize: '12.5px', color: 'var(--text-soft)' } }));
          tb.appendChild(tr);
        });
        tbl.appendChild(tb);
      }

      root.appendChild(el('p', { class: 'w-note', html: DDIA.inline('Start transactions, update or delete rows, commit or abort, and switch the **reader** to see which row *versions* each transaction can see. Visibility is computed per version from `created_by` / `deleted_by`.') }));
      root.appendChild(ui.row(bBegin, el('span', { class: 'w-note', text: 'Acting as:' }), txBar));
      root.appendChild(info);
      root.appendChild(ui.row(accSel.el, bDec, bInc, bDel, bCommit, bAbort, bRead, bGC, bReset));
      root.appendChild(el('div', { class: 'tbl-wrap' }, tbl));
      root.appendChild(el('p', { class: 'w-note', style: { marginTop: '6px' }, html: DDIA.inline('**Visible** ⇔ the creator committed before the reader started (not in its in-progress list, not aborted, not a later txid) **and** the row is not deleted, or the deleter fails those same tests.') }));
      root.appendChild(out.el); root.appendChild(log.el);
      log.add('T12 begin, snapshot {}'); log.add('T13 begin, snapshot {12}'); log.add('T13 UPDATE acct 2 − $100 (uncommitted)');
      intro(); render();
    }
  });

  /* =====================================================================
     timeouts — failure detection with long-tailed round-trip times
     ===================================================================== */
  DDIA.widget('timeouts', {
    title: 'Timeouts: false alarms vs. slow failover',
    mount(root, ctx) {
      const { ui } = ctx;
      const N = 200, PING = 100, TAIL = 60, WIN = 20, DEF = { cong: 35, spikes: 3, to: 150, adapt: false, k: 4, crashed: false };
      const S = Object.assign({}, DEF);
      let seed = 7, samples = [];
      const gen = () => { const r = DDIA.rng(seed); samples = Array.from({ length: N }, () => { const u1 = r() || 1e-9, u2 = r(); return { z: Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2), sp: r(), amp: r() }; }); };
      const rttOf = (x) => 20 * Math.exp((0.2 + 0.7 * S.cong / 100) * x.z) + (x.sp < S.spikes / 100 ? 80 + x.amp * (600 + 14 * S.cong) : 0);
      const stats = (a) => { const m = a.reduce((p, v) => p + v, 0) / a.length; return { m, sd: Math.sqrt(a.reduce((p, v) => p + (v - m) * (v - m), 0) / a.length) }; };
      const cv = ui.canvas(720, 330), out = ui.out('');
      const rows = () => {
        const rtt = samples.map(rttOf);
        const to = rtt.map((_, i) => { if (!S.adapt || i < 5) return S.to; const st = stats(rtt.slice(Math.max(0, i - WIN), i)); return ui.clamp(st.m + S.k * st.sd, 20, 5000); });
        return { rtt, to, bad: rtt.map((v, i) => v > to[i]) };
      };
      const sl = (label, o) => ui.slider(label, Object.assign({ onInput: (v) => { o.set(v); render(); } }, o.cfg));
      const mk = (label, key, cfg) => { const o = { set: (v) => { S[key] = v; }, cfg }; const w = sl(label, o); return w; };
      const cong = mk('Network congestion', 'cong', { min: 0, max: 100, step: 5, value: S.cong, fmt: (v) => v + '%' });
      const spk = mk('Queueing spikes', 'spikes', { min: 0, max: 15, step: 1, value: S.spikes, fmt: (v) => v + '% of pings' });
      const tmo = mk('Timeout', 'to', { min: 20, max: 2000, step: 10, value: S.to, fmt: (v) => v + ' ms' });
      const kk = mk('k (σ multiplier)', 'k', { min: 1, max: 10, step: 1, value: S.k, fmt: (v) => 'k=' + v });
      const ad = ui.toggle('Adaptive timeout = mean + k·σ of recent RTTs', false, (v) => { S.adapt = v; render(); });
      const bCrash = ui.button('Crash the node ✖', () => { S.crashed = !S.crashed; render(); }, 'danger');
      const bSeed = ui.button('Resample', () => { seed += 1; gen(); render(); });
      const bReset = ui.button('Reset', () => { Object.assign(S, DEF); cong.set(S.cong); spk.set(S.spikes); tmo.set(S.to); kk.set(S.k); ad.set(false); seed = 7; gen(); render(); });

      function render() {
        const d = rows(), fp = d.bad.filter(Boolean).length, sorted = d.rtt.slice().sort((a, b) => a - b);
        const q = (p) => sorted[Math.min(N - 1, Math.floor(p * N))];
        const tEnd = d.to[N - 1], avgT = d.to.reduce((a, b) => a + b, 0) / N, detect = PING + tEnd;
        tmo.el.style.opacity = S.adapt ? 0.4 : 1; tmo.el.querySelector('input').disabled = S.adapt; kk.el.style.display = S.adapt ? '' : 'none';
        bCrash.textContent = S.crashed ? 'Revive the node ✓' : 'Crash the node ✖';
        cv.replaceChildren(); ui.markers(cv, 'to');
        // --- top: RTT of each ping (log scale) with the timeout line
        const x0 = 56, x1 = 712, yb = 150, yt = 26, lo = 10, hi = 3000, slots = N + TAIL, sw = (x1 - x0) / slots;
        const Y = (v) => yb - ui.clamp(Math.log(v / lo) / Math.log(hi / lo), 0, 1) * (yb - yt), Xs = (i) => x0 + i * sw;
        cv.appendChild(ui.t(x0, 10, 'Round-trip time of each heartbeat ping (log scale, one ping every ' + PING + ' ms)', { class: 'bold small t-soft' }));
        [10, 100, 1000].forEach((v) => { cv.appendChild(svg('line', { x1: x0, x2: x1, y1: Y(v), y2: Y(v), class: 's-gray', opacity: 0.25 })); cv.appendChild(ui.t(x0 - 6, Y(v), v + ' ms', { anchor: 'end', class: 'small t-soft' })); });
        d.rtt.forEach((v, i) => cv.appendChild(svg('rect', { x: Xs(i), y: Y(v), width: Math.max(1.2, sw - 0.8), height: yb - Y(v), style: { fill: d.bad[i] ? 'var(--c-red)' : 'var(--c-blue-line)' } })));
        const pts = d.to.map((v, i) => Xs(i) + ',' + Y(v)).join(' ');
        cv.appendChild(svg('polyline', { points: S.adapt ? pts : Xs(0) + ',' + Y(S.to) + ' ' + Xs(N) + ',' + Y(S.to), fill: 'none', class: 's-amber', 'stroke-width': 2, 'stroke-dasharray': '5 3' }));
        cv.appendChild(ui.t(x0 + 4, Y(S.adapt ? tEnd : S.to) - 8, S.adapt ? 'adaptive timeout' : 'timeout ' + S.to + ' ms', { class: 'bold small t-amber' }));
        if (S.crashed) {
          const cx = Xs(N), dx = Xs(N + (detect) / PING);
          cv.appendChild(svg('line', { x1: cx, x2: cx, y1: yt, y2: yb, class: 's-red', 'stroke-width': 2 }));
          cv.appendChild(ui.t(cx - 4, yt + 4, 'node crashes ✖', { anchor: 'end', class: 'bold small t-red' }));
          cv.appendChild(svg('line', { x1: cx, x2: Math.min(dx, x1), y1: yb - 12, y2: yb - 12, class: 's-red', 'stroke-width': 2, 'marker-end': 'url(#to-red)' }));
          cv.appendChild(ui.t(cx + 6, yb - 44, 'declared dead after', { class: 'small t-red' }));
          cv.appendChild(ui.t(cx + 6, yb - 29, Math.round(detect) + ' ms', { class: 'bold small t-red' }));
        }
        // --- bottom: trade-off curves over static timeouts
        const cx0 = 56, cx1 = 590, cy0 = 292, cy1 = 196, tl = 20, th = 3000;
        const XT = (t) => cx0 + (Math.log(t / tl) / Math.log(th / tl)) * (cx1 - cx0);
        const fpAt = (t) => d.rtt.filter((v) => v > t).length / N;
        cv.appendChild(ui.t(x0, 178, 'Trade-off for a fixed timeout (same pings): false-alarm rate falls, failover time rises', { class: 'bold small t-soft' }));
        cv.appendChild(svg('rect', { x: cx0, y: cy1, width: cx1 - cx0, height: cy0 - cy1, fill: 'none', class: 's-gray', opacity: 0.35 }));
        const fpPts = [], dtPts = [];
        for (let i = 0; i <= 60; i++) { const t = tl * Math.pow(th / tl, i / 60); fpPts.push(XT(t) + ',' + (cy0 - fpAt(t) * (cy0 - cy1))); dtPts.push(XT(t) + ',' + (cy0 - ((t + PING) / (th + PING)) * (cy0 - cy1))); }
        cv.appendChild(svg('polyline', { points: fpPts.join(' '), fill: 'none', class: 's-red', 'stroke-width': 2.2 }));
        cv.appendChild(svg('polyline', { points: dtPts.join(' '), fill: 'none', class: 's-blue', 'stroke-width': 2.2 }));
        [20, 100, 500, 3000].forEach((t) => { cv.appendChild(ui.t(XT(t), cy0 + 10, t + ' ms', { anchor: 'middle', class: 'small t-soft' })); });
        cv.appendChild(ui.t(cx1 + 6, cy1 + 4, '100% false alarms', { class: 'small t-red' }));
        cv.appendChild(ui.t(cx1 + 6, cy0 - 4, '0%', { class: 'small t-red' }));
        cv.appendChild(ui.t(cx1 + 6, cy1 + 28, 'crash detected', { class: 'small t-blue' }));
        cv.appendChild(ui.t(cx1 + 6, cy1 + 42, 'after ~timeout', { class: 'small t-blue' }));
        const mx = XT(ui.clamp(S.adapt ? avgT : S.to, tl, th)), myf = cy0 - (fp / N) * (cy0 - cy1);
        cv.appendChild(svg('line', { x1: mx, x2: mx, y1: cy1, y2: cy0, class: 's-amber', 'stroke-dasharray': '4 3' }));
        cv.appendChild(svg('circle', { cx: mx, cy: myf, r: 5.5, class: 'f-red', 'stroke-width': 2 }));
        cv.appendChild(ui.t(cx0 + 150, cy1 + 14, '● now: ' + fp + ' false alarm' + (fp === 1 ? '' : 's') + ' (' + (fp / N * 100).toFixed(1) + '%), crash noticed after ~' + Math.round(detect) + ' ms', { class: 'bold small t-main', fill: undefined }));
        cv.lastChild.style.stroke = 'var(--bg)'; cv.lastChild.style.strokeWidth = '4px'; cv.lastChild.style.paintOrder = 'stroke';
        // --- text
        const pct = fp / N * 100;
        let kind = '', msg;
        if (pct > 5) { kind = 'bad'; msg = '<b>Too jumpy.</b> ' + fp + ' of ' + N + ' pings exceeded the timeout, so a perfectly healthy node would have been declared dead ' + fp + ' times. Each time its work moves to other nodes, adding load, which makes them slower, which causes more false alarms: a <b>cascading failure</b>.'; }
        else if (fp > 0) { kind = 'warn'; msg = '<b>' + fp + ' false alarm' + (fp > 1 ? 's' : '') + '</b> in ' + N + ' pings: a healthy node was declared dead (a failover, maybe a duplicated action) because a delay spike beat the timeout. A real crash takes about <b>' + Math.round(detect) + ' ms</b> to notice.'; }
        else if (detect > 1000) { kind = 'warn'; msg = '<b>No false alarms, but slow.</b> A real crash goes unnoticed for about <b>' + Math.round(detect) + ' ms</b>: users wait or see errors the whole time.'; }
        else { kind = 'good'; msg = '<b>No false alarms and fast failover (' + Math.round(detect) + ' ms)</b>, for this particular delay distribution. Increase congestion or queueing spikes and watch the balance break.'; }
        out.set(msg + '<br><span style="font-size:13px">RTT p50 = ' + Math.round(q(0.5)) + ' ms, p99 = ' + Math.round(q(0.99)) + ' ms, max = ' + Math.round(sorted[N - 1]) + ' ms. ' + (S.adapt ? 'The adaptive timeout follows mean + k·σ of the last ' + WIN + ' RTTs: tight when the network is calm (fast failover), loose right after spikes; a larger k means fewer false alarms but slower detection. TCP retransmission timers work like this; Phi-accrual detectors (Akka, Cassandra) go further and output a suspicion level instead of yes/no.' : 'There is no “correct” timeout: in an asynchronous network you can only choose it experimentally.') + '</span>', kind);
      }

      root.appendChild(el('p', { class: 'w-note', html: DDIA.inline('Drag the **timeout** and watch healthy heartbeats turn red (false alarms), then **crash the node** to see how long a real failure takes to detect.') }));
      root.appendChild(ui.row(cong.el, spk.el, tmo.el));
      root.appendChild(ui.row(ad.el, kk.el, bCrash, bSeed, bReset));
      root.appendChild(ui.stage(cv)); root.appendChild(out.el);
      gen(); render();
    }
  });
})();
