/* widgets: hash-log, lsm, bloom  (Chapter 3 — hash indexes, SSTables & LSM-trees, Bloom filters) */
(function () {
  const { el, svg } = DDIA;

  /* ---------- shared pure helpers (DOM-free) ---------- */
  // FNV-1a 32-bit; the seed perturbs the offset basis so each seed is a different hash function.
  // A murmur-style finaliser at the end makes the low bits well mixed for "mod m".
  function fnv1a(s, seed) {
    let h = (0x811c9dc5 ^ Math.imul(seed, 0x9e3779b1)) >>> 0;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
    h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16;
    return h >>> 0;
  }
  const bloomNew = (m, k) => ({ m, k, bits: new Uint8Array(m) });
  const bloomPos = (b, w) => { const p = []; for (let i = 1; i <= b.k; i++) p.push(fnv1a(w, i) % b.m); return p; };
  const bloomAdd = (b, w) => bloomPos(b, w).forEach((p) => { b.bits[p] = 1; });
  const bloomHas = (b, w) => bloomPos(b, w).every((p) => b.bits[p] === 1);
  // SVG text with theme colour: `.w-svg text` outranks the t-* helper classes, so map t-<colour> to an inline fill
  const TC = { blue: 'var(--c-blue)', green: 'var(--c-green)', red: 'var(--c-red)', amber: 'var(--c-amber)', purple: 'var(--c-purple)', teal: 'var(--c-teal)', gray: 'var(--muted)', soft: 'var(--text-soft)', main: 'var(--text)' };
  function tx(x, y, txt, o) {
    o = Object.assign({}, o); const m = /\bt-(\w+)/.exec(o.class || '');
    if (m && TC[m[1]]) { o.fill = TC[m[1]]; o.class = o.class.replace(m[0], '').trim(); }
    return DDIA.ui.t(x, y, txt, o);
  }
  const clean = (s) => String(s || '').trim().replace(/[\s,=`*<>&"]/g, '');
  const shrink = (w, n) => { const i = w.querySelector('input'); if (i) { i.maxLength = n; i.style.width = (n * 11 + 22) + 'px'; } };

  /* =====================================================================
     hash-log — append-only segments + in-memory hash map (Bitcask)
     ===================================================================== */
  DDIA.widget('hash-log', {
    title: 'Hash index over an append-only log (Bitcask-style)',
    mount(root, ctx) {
      const { ui } = ctx;
      const CAP = 5, SW = 106, SG = 6, X0 = 16, BH = 98, GAP = 8;
      const rnd = DDIA.rng(11);
      const VIDS = ['kitty', 'nyan', 'grumpy', 'maru', 'lolcat'];
      let segs, nextId, hl, fresh, busy, lost, tok = 0;

      const newSeg = () => ({ id: nextId++, recs: [], map: {}, bytes: 0 });
      const active = () => segs[segs.length - 1];
      // append one record ("key,value\n"; a tombstone is a 1-byte marker) to the active segment + update its hash map
      function append(k, v) {
        let a = active(), rolled = false;
        if (a.recs.length >= CAP) { a = newSeg(); segs.push(a); rolled = true; }
        const rec = { k, v, off: a.bytes, len: k.length + (v == null ? 1 : v.length) + 2 };
        a.recs.push(rec); a.map[k] = rec; a.bytes += rec.len;
        return { rec, seg: a, rolled };
      }
      function find(k) { // newest segment first: only the in-memory maps are consulted
        const steps = [];
        for (let i = segs.length - 1; i >= 0; i--) { const rec = segs[i].map[k] || null; steps.push({ seg: segs[i], rec }); if (rec) break; }
        return steps;
      }
      function seed() {
        nextId = 1; segs = [newSeg()]; hl = null; fresh = []; busy = false; lost = false; tok++;
        [['kitty', '1'], ['nyan', '1'], ['kitty', '2'], ['grumpy', '1'], ['maru', '1'], ['kitty', '3'], ['nyan', null], ['maru', '2']].forEach(([k, v]) => append(k, v));
      }
      const mutate = () => { tok++; hl = null; fresh = []; };
      const stats = () => {
        const latest = {}; let total = 0, entries = 0;
        segs.forEach((s) => { entries += Object.keys(s.map).length; s.recs.forEach((r) => { latest[r.k] = r; total++; }); });
        const live = Object.keys(latest).filter((k) => latest[k].v != null).length;
        return { latest, total, live, garbage: total - live, entries };
      };

      /* ---- controls ---- */
      const keyIn = ui.text('key', 'kitty'), valIn = ui.text('value', '4');
      shrink(keyIn.el, 7); shrink(valIn.el, 6);
      const rd = () => ({ k: clean(keyIn.get()), v: clean(valIn.get()) });
      const out = ui.out(''), say = (t, kind) => out.set(DDIA.inline(t), kind);
      const pills = el('div', { class: 'w-row' });
      const stage = ui.stage();

      function doSet(k, v) {
        mutate();
        const r = append(k, v);
        render();
        say(`${r.rolled ? `The active segment was full, so it was closed (immutable from now on) and a new one, **seg-${r.seg.id}**, started. ` : ''}Appended \`${k},${v}\` at byte offset **${r.rec.off}** of seg-${r.seg.id} — a purely **sequential write**, no seeking — and pointed the hash map at it (\`${k} → ${r.rec.off}\`). Any older record for \`${k}\` is now garbage, but it stays in the log until compaction.`, 'good');
      }
      const bSet = ui.button('set', () => { const { k, v } = rd(); if (!k || !v) return say('Type a key and a value first.', 'warn'); doSet(k, v); }, 'primary');
      const bGet = ui.button('get', () => {
        const { k } = rd(); if (!k) return say('Type a key to look up.', 'warn');
        mutate(); const my = tok, steps = find(k); let n = 0;
        hl = { k, steps, shown: 0 };
        const step = () => {
          if (my !== tok) return;
          hl.shown = ++n; render();
          const cur = steps[n - 1];
          if (n < steps.length) {
            say(`Looking up \`${k}\`: **seg-${cur.seg.id}**'s hash map has no entry for it (a RAM check, no disk I/O), so try the next-older segment…`);
            ctx.timeout(step, 520);
          } else if (!cur.rec) say(`\`${k}\` is in **no** segment's hash map, so the answer ("not found") came entirely from RAM — **0 disk seeks**.`, 'warn');
          else if (cur.rec.v == null) say(`The newest record for \`${k}\` (in seg-${cur.seg.id}) is a **tombstone**, so the key counts as deleted. Older values in older segments are ignored until compaction discards them for good.`, 'warn');
          else say(`**get(${k}) = ${cur.rec.v}**. ${steps.length} hash-map lookup${steps.length > 1 ? 's' : ''} in RAM, then exactly **1 disk seek** to byte offset ${cur.rec.off} of seg-${cur.seg.id} (or 0 if the OS page cache has it). Newest segment wins, so you always see the latest value.`, 'good');
        };
        step();
      });
      const bDel = ui.button('delete', () => {
        const { k } = rd(); if (!k) return say('Type a key to delete.', 'warn');
        const st = stats();
        if (!st.latest[k] || st.latest[k].v == null) return say(`\`${k}\` does not exist (or is already deleted).`, 'warn');
        mutate(); const r = append(k, null); render();
        say(`You cannot erase bytes from an append-only file, so a **tombstone** for \`${k}\` was appended to seg-${r.seg.id}. Reads that hit it answer "deleted"; when segments are merged, the tombstone tells the merge to throw away every older value of \`${k}\`.`, 'good');
      }, 'danger');
      const bPlay = ui.button('+1 play of a random video', () => {
        const k = VIDS[Math.floor(rnd() * VIDS.length)], cur = stats().latest[k];
        doSet(k, String((cur && cur.v != null ? +cur.v : 0) + 1));
      });
      const bRoll = ui.button('Roll to new segment', () => {
        mutate(); const old = active(); segs.push(newSeg()); render();
        say(`Closed **seg-${old.id}** (now frozen and immutable — safe to read concurrently and to merge in the background) and started **seg-${active().id}** for new writes.`);
      });
      const bCompact = ui.button('Compact & merge', () => {
        const frozen = segs.slice(0, -1); if (!frozen.length) return;
        mutate();
        const latest = {}; let before = 0;
        frozen.forEach((s) => s.recs.forEach((r) => { latest[r.k] = r; before++; }));
        const keep = []; let tombs = 0;
        frozen.forEach((s) => s.recs.forEach((r) => { if (latest[r.k] === r) { if (r.v == null) tombs++; else keep.push(r); } }));
        const merged = [];
        for (let i = 0; i < keep.length; i += CAP) {
          const sg = newSeg(); keep.slice(i, i + CAP).forEach((r) => { const rec = { k: r.k, v: r.v, off: sg.bytes, len: r.len }; sg.recs.push(rec); sg.map[r.k] = rec; sg.bytes += rec.len; });
          merged.push(sg);
        }
        segs = merged.concat([active()]); fresh = merged.map((s) => s.id); render();
        say(`Merged **${frozen.length}** frozen segment${frozen.length > 1 ? 's' : ''} (${before} records) into ${merged.length ? `**${merged.length}** new one${merged.length > 1 ? 's' : ''}` : '**nothing**'} (${keep.length} records): kept only the newest value per key, dropped ${before - keep.length - tombs} overwritten value${before - keep.length - tombs === 1 ? '' : 's'} and ${tombs} tombstoned key${tombs === 1 ? '' : 's'}. This ran in the background on immutable files; reads switch to the new file at the end and the old files are deleted. Fewer segments → fewer hash maps to check.`, 'good');
      });
      const bCrash = ui.button('Crash & recover', () => {
        mutate(); busy = true; lost = true; segs.forEach((s) => { s.map = {}; }); render();
        say('**Crash!** The hash maps lived only in RAM, so they are gone. The data files are fine (append-only, nothing half-overwritten). Recovery means **re-reading every segment from start to end** to rebuild each map…', 'bad');
        ctx.timeout(() => {
          let n = 0;
          segs.forEach((s) => { s.map = {}; s.recs.forEach((r) => { s.map[r.k] = r; n++; }); });
          lost = false; busy = false; render();
          say(`Rebuilt every hash map by scanning all **${n} records** in ${segs.length} segment${segs.length > 1 ? 's' : ''}, remembering the last offset seen for each key. With huge files that is slow, which is why Bitcask stores a **snapshot of each segment's hash map** on disk to load quickly. (Real files also carry checksums to detect a half-written last record.)`, 'good');
        }, 1000);
      });
      const bRange = ui.button('Range scan k…n', () => {
        mutate(); hl = { all: true, steps: [], shown: 0 }; render();
        say('**Not supported.** A hash map has no key order, so "give me every key between `kitty` and `nyan`" means looking up each possible key one by one (or scanning every file). That is the second limit of hash indexes — the first being that **all keys must fit in RAM**. SSTables (next widget) keep keys sorted and fix both.', 'warn');
      });
      const bReset = ui.button('Reset', () => { seed(); render(); say(INTRO); });
      const actionBtns = [bSet, bGet, bDel, bPlay, bRoll, bCompact, bCrash, bRange];

      /* ---- drawing ---- */
      function render() {
        const st = stats();
        const order = segs.slice().reverse(), H = order.length * (BH + GAP) + GAP;
        const s = ui.canvas(720, H); ui.markers(s, 'hl');
        order.forEach((sg, i) => {
          const by = GAP + i * (BH + GAP), isAct = sg === active();
          const si = hl && hl.steps ? hl.steps.findIndex((x) => x.seg === sg) : -1;
          const stp = si >= 0 && si < hl.shown ? hl.steps[si] : null;
          const bg = stp ? (stp.rec ? (stp.rec.v == null ? 'f-red' : 'f-green') : 'f-gray') : (isAct ? 'f-blue' : 'f-plain');
          s.appendChild(svg('rect', { x: 8, y: by, width: 704, height: BH, rx: 10, class: bg, 'stroke-width': 1.5 }));
          s.appendChild(tx(20, by + 13, 'seg-' + sg.id, { class: 'bold mono' }));
          s.appendChild(tx(82, by + 13, isAct ? 'active: appends go here' : 'frozen: immutable', { class: 'small t-soft' }));
          if (fresh.includes(sg.id)) s.appendChild(tx(250, by + 13, 'new (merged)', { class: 'small bold t-green' }));
          const rightTxt = stp ? (stp.rec ? (stp.rec.v == null ? `tombstone for ${hl.k}: deleted` : `found ${hl.k}: seek to @${stp.rec.off}`) : `${hl.k}: not in this hash map`) : `${sg.recs.length}/${CAP} records · ${sg.bytes} bytes`;
          s.appendChild(tx(704, by + 13, rightTxt, { anchor: 'end', class: 'small bold ' + (stp ? (stp.rec ? (stp.rec.v == null ? 't-red' : 't-green') : 't-gray') : 't-soft') }));
          for (let j = 0; j < CAP; j++) {
            const x = X0 + j * (SW + SG), y = by + 22, r = sg.recs[j];
            if (!r) { if (isAct) s.appendChild(svg('rect', { x, y, width: SW, height: 34, rx: 6, class: 'f-plain', 'stroke-dasharray': '3 3', opacity: 0.6 })); continue; }
            const stale = st.latest[r.k] !== r, hit = stp && stp.rec === r;
            const cls = hit ? (r.v == null ? 'f-red' : 'f-green') : (stale ? 'f-gray' : (r.v == null ? 'f-red' : 'f-plain'));
            const g = svg('g', { opacity: stale && !hit ? 0.5 : 1 });
            g.appendChild(svg('rect', { x, y, width: SW, height: 34, rx: 6, class: cls, 'stroke-width': hit ? 2.5 : 1 }));
            g.appendChild(tx(x + SW / 2, y + 11, `${r.k}=${r.v == null ? '✗ del' : r.v}`, { anchor: 'middle', class: 'bold mono small' }));
            g.appendChild(tx(x + SW / 2, y + 25, `@${r.off} · ${r.len}B`, { anchor: 'middle', class: 'small t-soft' }));
            s.appendChild(g);
          }
          if (lost) { s.appendChild(svg('rect', { x: X0, y: by + 70, width: CAP * (SW + SG) - SG, height: 20, rx: 6, class: 'f-red', 'stroke-dasharray': '4 3' })); s.appendChild(tx(X0 + (CAP * (SW + SG) - SG) / 2, by + 80, 'hash map lost in the crash: rebuilding by re-reading this file…', { anchor: 'middle', class: 'small bold t-red' })); }
          else Object.keys(sg.map).forEach((k) => {
            const r = sg.map[k], j = sg.recs.indexOf(r), x = X0 + j * (SW + SG), cx = x + SW / 2;
            const on = hl && !hl.all && stp && hl.k === k && stp.rec === r;
            s.appendChild(svg('line', { x1: cx, y1: by + 69, x2: cx, y2: by + 58, class: on ? 's-green' : 's-gray', 'stroke-width': on ? 2.5 : 1.5, 'marker-end': `url(#hl-${on ? 'green' : 'gray'})` }));
            s.appendChild(svg('rect', { x, y: by + 70, width: SW, height: 20, rx: 5, class: on ? 'f-green' : (hl && hl.all ? 'f-amber' : 'f-blue'), 'stroke-width': on ? 2.5 : 1 }));
            s.appendChild(tx(cx, by + 80, `${k} → ${r.off}`, { anchor: 'middle', class: 'small mono bold' }));
          });
          s.appendChild(tx(X0 + CAP * (SW + SG) + 4, by + 39, 'on disk', { class: 'small t-gray' }));
          s.appendChild(tx(X0 + CAP * (SW + SG) + 4, by + 80, 'RAM hash map', { class: 'small t-gray' }));
        });
        stage.replaceChildren(s);
        const pct = st.total ? Math.round((100 * st.garbage) / st.total) : 0;
        pills.replaceChildren(ui.pill(`${segs.length} segment${segs.length > 1 ? 's' : ''}`, 'blue'), ui.pill(`${st.total} records on disk`), ui.pill(`${st.live} live keys`, 'green'), ui.pill(`${st.garbage} garbage (${pct}%)`, pct >= 50 ? 'amber' : ''), ui.pill(`${st.entries} entries in RAM maps`, 'purple'));
        bCompact.disabled = busy || segs.length < 2;
        bRoll.disabled = busy || !active().recs.length;
        actionBtns.forEach((b) => { if (b !== bCompact && b !== bRoll) b.disabled = busy; });
        bReset.disabled = busy;
      }

      const INTRO = 'Every `set` is appended to the newest segment; each segment keeps a RAM hash map `key → byte offset`. Try `get kitty` (newest value wins), `get nyan` (tombstone), then **Compact & merge**.';
      seed();
      root.append(
        el('div', { class: 'w-note', html: DDIA.inline('Press **set** on the same key a few times, **get** it, delete it, then **Compact & merge** the frozen segments.'), style: { marginBottom: '10px' } }),
        ui.row(keyIn.el, valIn.el, bSet, bGet, bDel),
        ui.row(bPlay, bRoll, bCompact, bCrash, bRange, bReset),
        stage, pills,
        el('div', { class: 'w-note', style: { marginTop: '6px' }, html: DDIA.inline('Faded record = overwritten (garbage until compaction) · red = tombstone · the arrow is the hash-map pointer (one disk seek).') }),
        out.el);
      render(); say(INTRO);
    }
  });

  /* =====================================================================
     lsm — memtable + WAL → flush → SSTables → merge compaction, with Bloom filters
     ===================================================================== */
  DDIA.widget('lsm', {
    title: 'LSM-tree: memtable, SSTables, compaction, Bloom filters',
    mount(root, ctx) {
      const { ui } = ctx;
      const THRESH = 4, BPK = 5, HASHES = 2, TW = 134, TG = 9, PER_ROW = 5, MAXROWS = 11;
      const POOL = ['ant', 'bee', 'cat', 'dog', 'eel', 'emu', 'fox', 'gnu', 'hen', 'kiwi', 'owl', 'yak'];
      const rnd = DDIA.rng(5);
      let mem, wal, ssts, nextId, st, view, fresh, tok = 0, counter;

      const memSize = () => Object.keys(mem).length;
      function makeSst(entries) {
        const b = bloomNew(Math.max(8, entries.length * BPK), HASHES);
        entries.forEach((e) => bloomAdd(b, e.k));
        return { id: nextId++, entries, bloom: b };
      }
      function bsearch(entries, k) { let lo = 0, hi = entries.length - 1; while (lo <= hi) { const mid = (lo + hi) >> 1; if (entries[mid].k === k) return entries[mid]; if (entries[mid].k < k) lo = mid + 1; else hi = mid - 1; } return null; }
      function flush() {
        const entries = Object.keys(mem).sort().map((k) => ({ k, v: mem[k] }));
        const t = makeSst(entries); ssts.unshift(t);
        st.disk += entries.length; mem = {}; wal = [];
        return t;
      }
      function write(k, v) {
        wal.push({ k, v }); st.disk++; st.user++;
        mem[k] = v;
        return memSize() >= THRESH ? flush() : null;
      }
      // real lookup: memtable, then SSTables newest → oldest. With Bloom filters a file is skipped when the filter says "definitely not here".
      function lookup(k, useBloom) {
        const r = { trace: [], reads: 0, skips: 0, fps: 0, value: undefined, deleted: false, from: null };
        if (Object.prototype.hasOwnProperty.call(mem, k)) {
          r.from = 'mem'; r.deleted = mem[k] == null; r.value = mem[k]; r.trace.push({ id: 'mem', s: r.deleted ? 'tomb' : 'found' }); return r;
        }
        r.trace.push({ id: 'mem', s: 'miss' });
        for (const t of ssts) {
          if (useBloom && !bloomHas(t.bloom, k)) { r.skips++; r.trace.push({ id: t.id, s: 'skip' }); continue; }
          r.reads++;
          const e = bsearch(t.entries, k);
          if (e) { r.from = t.id; r.deleted = e.v == null; r.value = e.v; r.trace.push({ id: t.id, s: r.deleted ? 'tomb' : 'found' }); return r; }
          if (useBloom) r.fps++;
          r.trace.push({ id: t.id, s: useBloom ? 'fp' : 'miss' });
        }
        return r;
      }
      // k-way merge of sorted runs (newest first): smallest key wins, ties go to the newest; tombstones dropped (we merge ALL files)
      function merge(tables) {
        const idx = tables.map(() => 0), outE = []; let dropped = 0, tombs = 0, total = 0;
        tables.forEach((t) => { total += t.entries.length; });
        for (;;) {
          let min = null;
          tables.forEach((t, i) => { const e = t.entries[idx[i]]; if (e && (min === null || e.k < min)) min = e.k; });
          if (min === null) break;
          let win = null;
          tables.forEach((t, i) => { const e = t.entries[idx[i]]; if (e && e.k === min) { if (!win) win = e; else dropped++; idx[i]++; } });
          if (win.v == null) tombs++; else outE.push(win);
        }
        return { out: outE, dropped, tombs, total };
      }
      function seed() {
        mem = {}; wal = []; ssts = []; nextId = 1; view = null; fresh = null; counter = 1; tok++;
        st = { user: 0, disk: 0, gets: 0, reads: 0, skips: 0, fps: 0, last: null };
        [['dog', '1'], ['cat', '1'], ['emu', '1'], ['ant', '1'], ['cat', '2'], ['bee', '1'], ['dog', null], ['fox', '1'], ['ant', '2'], ['gnu', '1']].forEach(([k, v]) => write(k, v));
      }
      const mutate = () => { tok++; view = null; fresh = null; };
      const absentKey = () => { for (let i = 0; i < 200; i++) { let k = ''; for (let j = 0; j < 4; j++) k += String.fromCharCode(97 + Math.floor(rnd() * 26)); if (!lookup(k, false).from) return k; } return 'zzzz'; };

      /* ---- controls ---- */
      const keyIn = ui.text('key', 'cat'), valIn = ui.text('value', '7');
      shrink(keyIn.el, 5); shrink(valIn.el, 5);
      const bloomT = ui.toggle('Bloom filters', false, () => { view = null; tok++; render(); say(bloomT.get() ? 'Bloom filters **on**: every SSTable carries a small in-memory bit array built when it was written. Now try **Get a missing key**.' : 'Bloom filters **off**: a lookup of a missing key has to read every SSTable.'); });
      const out = ui.out(''), say = (t, kind) => out.set(DDIA.inline(t), kind), pills = el('div', { class: 'w-row' }), stage = ui.stage();
      const rd = () => ({ k: clean(keyIn.get()), v: clean(valIn.get()) });

      function afterWrite(k, v, t) {
        const del = v == null;
        const base = `${del ? `**Delete = a write**: a tombstone for \`${k}\` goes` : `Wrote \`${k}=${v}\``} to the **WAL** (sequential append, for crash safety) and into the sorted **memtable** (RAM) — no disk read, no random write.`;
        if (!t) return say(`${base} Memtable: **${memSize()}/${THRESH}** keys. Nothing else touched the disk.`, 'good');
        say(`${base} The memtable reached **${THRESH} keys**, so it was written out as the immutable, already-sorted **${'sst-' + t.id}** in one sequential write, its Bloom filter was built, and the WAL was discarded. A read may now have to check **${ssts.length}** file${ssts.length > 1 ? 's' : ''} → that is why we compact.`, 'good');
      }
      const doWrite = (k, v) => { mutate(); const t = write(k, v); fresh = t ? t.id : null; render(); afterWrite(k, v, t); };
      const bPut = ui.button('Put', () => { const { k, v } = rd(); if (!k || !v) return say('Type a key and a value first.', 'warn'); doWrite(k, v); }, 'primary');
      const bDel = ui.button('Delete', () => { const { k } = rd(); if (!k) return say('Type a key to delete.', 'warn'); doWrite(k, null); }, 'danger');
      const bRand = ui.button('Put random', () => doWrite(POOL[Math.floor(rnd() * POOL.length)], 'v' + counter++));

      function startGet(k, label) {
        mutate(); const my = tok, res = lookup(k, bloomT.get());
        st.gets++; st.reads += res.reads; st.skips += res.skips; st.fps += res.fps; st.last = res.reads;
        view = { k, res, shown: 0 }; let n = 0;
        const step = () => {
          if (my !== tok) return;
          view.shown = ++n; render();
          if (n < res.trace.length) { say(`Checking ${label}… ${res.trace[n - 1].id === 'mem' ? 'not in the memtable (RAM)' : `**sst-${res.trace[n - 1].id}**: ${({ skip: 'Bloom filter says "definitely not here", skipped without touching disk', fp: 'Bloom said "maybe", so it was read — but the key is not there (false positive)', miss: 'read the file (sparse index + block scan): key not there' })[res.trace[n - 1].s]}`}. Next: an older file.`); ctx.timeout(step, 480); }
          else finish(k, res);
        };
        step();
      }
      function finish(k, r) {
        const files = ssts.length, b = bloomT.get();
        const cost = `**${r.reads}** disk read${r.reads === 1 ? '' : 's'} (of ${files} SSTable${files === 1 ? '' : 's'}${b ? `, ${r.skips} skipped by Bloom filter${r.fps ? `, ${r.fps} wasted on a false positive` : ''}` : ''})`;
        if (r.from === 'mem' && !r.deleted) say(`\`${k}\` = **${r.value}**, found in the **memtable** — newest data lives in RAM, so **0 disk reads**.`, 'good');
        else if (r.from && !r.deleted) say(`\`${k}\` = **${r.value}**, found in **sst-${r.from}** after ${cost}. Newest-to-oldest order guarantees the first hit is the latest value.`, 'good');
        else if (r.from) say(`\`${k}\` was **deleted**: the newest entry is a **tombstone** (${r.from === 'mem' ? 'in the memtable' : 'in sst-' + r.from}), so the search stops there and returns "not found" — older files may still hold old values until compaction drops them. Cost: ${cost}.`, 'warn');
        else if (!b) say(`\`${k}\` does not exist, yet to be sure the engine had to look in the memtable and then **every** SSTable: ${cost}. This is the slow case for LSM-trees (read amplification).`, r.reads > 2 ? 'bad' : 'warn');
        else if (!r.reads) say(`\`${k}\` does not exist and every Bloom filter said "**definitely not**": ${cost}. Bloom filters never give false negatives, so skipping is always safe.`, 'good');
        else say(`\`${k}\` does not exist. Bloom filters skipped ${r.skips} file${r.skips === 1 ? '' : 's'}, but ${r.fps} said "maybe" by chance (a **false positive**), costing ${cost}. Still far cheaper than reading everything.`, 'warn');
      }
      const bGet = ui.button('Get', () => { const { k } = rd(); if (!k) return say('Type a key to look up.', 'warn'); startGet(k, `\`${k}\``); });
      const bMiss = ui.button('Get a missing key', () => { const k = absentKey(); keyIn.set(k); startGet(k, `missing key \`${k}\``); });
      const bTest = ui.button('Test 20 missing keys', () => {
        mutate(); let r0 = 0, r1 = 0, fp = 0;
        for (let i = 0; i < 20; i++) { const k = absentKey(), a = lookup(k, false), b = lookup(k, true); r0 += a.reads; r1 += b.reads; fp += b.fps; }
        render();
        say(ssts.length ? `20 lookups of keys that do not exist — **without** Bloom filters: **${r0}** SSTable reads; **with** them: **${r1}** (${fp} false positive${fp === 1 ? '' : 's'}). Same answers, ${r0 ? Math.round(100 * (1 - r1 / r0)) : 0}% fewer disk reads.` : 'There are no SSTables yet — fill the memtable first.', r0 && r1 < r0 ? 'good' : 'warn');
      });
      const bFlush = ui.button('Flush memtable', () => { if (!memSize()) return; mutate(); const t = flush(); fresh = t.id; render(); say(`Flushed early: the memtable's ${t.entries.length} sorted entries became **sst-${t.id}** and the WAL was discarded.`, 'good'); });
      const bCompact = ui.button('Compact', () => {
        if (ssts.length < 2) return; mutate();
        const old = ssts, m = merge(old), t = m.out.length ? makeSst(m.out) : null;
        st.disk += m.out.length; ssts = t ? [t] : []; fresh = t ? t.id : null; render();
        say(`Merge-sorted **${old.length} SSTables** (${m.total} entries) into ${t ? `**sst-${t.id}**` : 'nothing'} (${m.out.length} entries), like the merge step of mergesort: repeatedly take the smallest key; if a key appears in several files the **newest wins** (${m.dropped} older value${m.dropped === 1 ? '' : 's'} discarded) and **${m.tombs} tombstone${m.tombs === 1 ? '' : 's'}** ${m.tombs === 1 ? 'was' : 'were'} dropped for good. Reads now check at most 1 file. The price: those ${m.out.length} entries were rewritten (**write amplification**).`, 'good');
      });
      const bReset = ui.button('Reset', () => { seed(); render(); say(INTRO); });

      /* ---- drawing ---- */
      function render() {
        const stOf = (id) => { if (!view) return null; const i = view.res.trace.findIndex((t) => t.id === id); return i >= 0 && i < view.shown ? view.res.trace[i].s : null; };
        const memKeys = Object.keys(mem).sort(), hk = view && view.k;
        const shown = ssts.slice(0, PER_ROW * 3);
        const rowsOf = []; for (let i = 0; i < shown.length; i += PER_ROW) rowsOf.push(shown.slice(i, i + PER_ROW));
        const tbH = (t) => 44 + Math.min(t.entries.length, MAXROWS + 1) * 16 + 6;
        const TOP = 170; let y = TOP; const rowY = rowsOf.map((r) => { const y0 = y; y += Math.max(...r.map(tbH)) + 10; return y0; });
        const H = Math.max(y, TOP + 70) + 4;
        const s = ui.canvas(720, H); ui.markers(s, 'lsm');
        // memtable
        const ms = stOf('mem'), mcls = ms === 'found' ? 'f-green' : ms === 'tomb' ? 'f-red' : ms === 'miss' ? 'f-amber' : 'f-blue';
        s.appendChild(svg('rect', { x: 8, y: 6, width: 340, height: 118, rx: 10, class: mcls, 'stroke-width': 1.5 }));
        s.appendChild(tx(20, 20, 'Memtable', { class: 'bold' })); s.appendChild(tx(94, 20, `RAM · sorted tree · ${memKeys.length}/${THRESH} keys`, { class: 'small t-soft' }));
        if (ms) s.appendChild(tx(336, 20, ms === 'miss' ? 'not here' : ms === 'tomb' ? 'tombstone!' : 'hit: 0 disk reads', { anchor: 'end', class: 'small bold ' + (ms === 'miss' ? 't-amber' : ms === 'tomb' ? 't-red' : 't-green') }));
        for (let i = 0; i < THRESH; i++) {
          const k = memKeys[i], yy = 30 + i * 22;
          if (k === undefined) { s.appendChild(svg('rect', { x: 18, y: yy, width: 320, height: 19, rx: 5, class: 'f-plain', 'stroke-dasharray': '3 3', opacity: 0.55 })); continue; }
          const hit = ms && ms !== 'miss' && hk === k;
          s.appendChild(svg('rect', { x: 18, y: yy, width: 320, height: 19, rx: 5, class: hit ? 'f-green' : 'f-plain', 'stroke-width': hit ? 2 : 1 }));
          s.appendChild(tx(28, yy + 10, `${k} = ${mem[k] == null ? '✗ tombstone' : mem[k]}`, { class: 'mono small bold' + (mem[k] == null ? ' t-red' : '') }));
        }
        // WAL
        s.appendChild(svg('rect', { x: 364, y: 6, width: 348, height: 118, rx: 10, class: 'f-gray', 'stroke-width': 1.5 }));
        s.appendChild(tx(376, 20, 'Write-ahead log', { class: 'bold' })); s.appendChild(tx(490, 20, `disk · append-only · ${wal.length} entr${wal.length === 1 ? 'y' : 'ies'}`, { class: 'small t-soft' }));
        wal.slice(-4).forEach((e, i) => {
          const yy = 30 + i * 22;
          s.appendChild(svg('rect', { x: 374, y: yy, width: 328, height: 19, rx: 5, class: 'f-plain' }));
          s.appendChild(tx(384, yy + 10, `+ ${e.k} = ${e.v == null ? '✗ tombstone' : e.v}`, { class: 'mono small' + (e.v == null ? ' t-red' : '') }));
        });
        if (!wal.length) s.appendChild(tx(538, 77, 'empty — discarded at last flush', { anchor: 'middle', class: 'small t-gray' }));
        if (wal.length > 4) s.appendChild(tx(702, 20, `(last 4 of ${wal.length})`, { anchor: 'end', class: 'small t-gray' }));
        // flush arrow + disk label
        s.appendChild(svg('line', { x1: 178, y1: 126, x2: 178, y2: 154, class: 's-blue', 'stroke-width': 2, 'marker-end': 'url(#lsm-blue)' }));
        s.appendChild(tx(190, 140, `flush when memtable reaches ${THRESH} keys: one sequential write`, { class: 'small t-soft' }));
        s.appendChild(tx(10, 160, `SSTables on disk · immutable · sorted by key · read order is newest → oldest${ssts.length ? ` · ${ssts.length} file${ssts.length > 1 ? 's' : ''}` : ''}`, { class: 'small bold t-soft' }));
        if (!ssts.length) s.appendChild(tx(360, TOP + 30, 'No SSTables yet: put keys until the memtable fills up.', { anchor: 'middle', class: 't-gray' }));
        rowsOf.forEach((r, ri) => r.forEach((t, ci) => {
          const x = 9 + ci * (TW + TG), y0 = rowY[ri], ts = stOf(t.id), h = tbH(t);
          const cls = ts === 'found' ? 'f-green' : ts === 'tomb' ? 'f-red' : ts === 'miss' || ts === 'fp' ? 'f-amber' : ts === 'skip' ? 'f-gray' : (fresh === t.id ? 'f-green' : 'f-plain');
          const g = svg('g', { opacity: ts === 'skip' ? 0.6 : 1 });
          g.appendChild(svg('rect', { x, y: y0, width: TW, height: h, rx: 8, class: cls, 'stroke-width': ts === 'found' || ts === 'tomb' || fresh === t.id ? 2 : 1, 'stroke-dasharray': ts === 'skip' ? '4 3' : null }));
          g.appendChild(tx(x + 8, y0 + 13, 'sst-' + t.id, { class: 'bold mono' }));
          g.appendChild(tx(x + TW - 8, y0 + 13, t.entries.length + ' keys', { anchor: 'end', class: 'small t-soft' }));
          const msg = ts ? ({ found: 'found: 1 read', tomb: 'tombstone found', miss: 'read: no match', fp: 'false positive!', skip: 'bloom: skipped' })[ts] : (fresh === t.id ? 'new' : `${t.entries[0].k} … ${t.entries[t.entries.length - 1].k}`);
          g.appendChild(tx(x + 8, y0 + 29, msg, { class: 'small bold ' + (ts === 'found' ? 't-green' : ts === 'tomb' ? 't-red' : ts === 'fp' || ts === 'miss' ? 't-amber' : 't-gray') }));
          t.entries.slice(0, MAXROWS).forEach((e, i) => {
            const yy = y0 + 40 + i * 16, hit = (ts === 'found' || ts === 'tomb') && hk === e.k;
            if (hit) g.appendChild(svg('rect', { x: x + 4, y: yy - 1, width: TW - 8, height: 15, rx: 4, class: ts === 'tomb' ? 'f-red' : 'f-green', 'stroke-width': 1.5 }));
            g.appendChild(tx(x + 10, yy + 7, `${e.k} = ${e.v == null ? '✗ del' : e.v}`, { class: 'mono small' + (e.v == null ? ' t-red' : '') }));
          });
          if (t.entries.length > MAXROWS) g.appendChild(tx(x + 10, y0 + 40 + MAXROWS * 16 + 7, `+ ${t.entries.length - MAXROWS} more…`, { class: 'small t-gray' }));
          s.appendChild(g);
        }));
        if (ssts.length > shown.length) s.appendChild(tx(710, 160, `(+${ssts.length - shown.length} older not drawn)`, { anchor: 'end', class: 'small t-gray' }));
        stage.replaceChildren(s);
        const wa = st.user ? (st.disk / st.user).toFixed(1) : '–';
        pills.replaceChildren(ui.pill(`${ssts.length} SSTable${ssts.length === 1 ? '' : 's'} to check`, ssts.length > 3 ? 'amber' : 'blue'), ui.pill(st.last == null ? 'last get: –' : `last get: ${st.last} disk read${st.last === 1 ? '' : 's'}`, st.last ? 'amber' : 'green'), ui.pill(`${st.gets} gets · ${st.reads} reads · ${st.skips} Bloom skips · ${st.fps} false pos.`), ui.pill(`write amplification ${wa}× (${st.disk} disk entries / ${st.user} writes)`, 'purple'));
        bCompact.disabled = ssts.length < 2; bFlush.disabled = !memSize(); bTest.disabled = !ssts.length;
      }

      const INTRO = 'Writes land in the memtable (+ WAL) and are flushed as sorted, immutable SSTables. Try `Get` on `cat`, `dog` (deleted) and `ant`, switch **Bloom filters** on and press **Get a missing key**, then **Compact**.';
      seed();
      root.append(
        el('div', { class: 'w-note', html: DDIA.inline('Press **Put random** until the memtable flushes a few times, **Get a missing key** with and without Bloom filters, then **Compact**.'), style: { marginBottom: '10px' } }),
        ui.row(keyIn.el, valIn.el, bPut, bDel, bGet, bRand),
        ui.row(bMiss, bTest, bFlush, bCompact, bloomT.el, bReset),
        stage, pills, out.el);
      render(); say(INTRO);
    }
  });

  /* =====================================================================
     bloom — real bit array + k seeded FNV-1a hash functions
     ===================================================================== */
  DDIA.widget('bloom', {
    title: 'Bloom filter',
    mount(root, ctx) {
      const { ui } = ctx;
      const COLS = 32, CW = 20, CG = 2, RH = 56, TEST_N = 200;
      const SAMPLE = ['apple', 'banana', 'cherry', 'grape', 'mango', 'lemon', 'melon', 'olive', 'peach', 'plum', 'pear', 'lime', 'fig', 'date', 'papaya', 'guava', 'berry', 'quince', 'orange', 'apricot', 'cherry2', 'coconut', 'pomelo', 'tomato'];
      const r = DDIA.rng(3), testWords = [];
      for (let i = 0; i < TEST_N; i++) testWords.push('x' + Math.floor(r() * 1e9).toString(36));
      let added = [], filter, mark = null, lastQ = 'kiwi';

      const mSl = ui.slider('m (bits)', { min: 16, max: 96, step: 8, value: 48, onInput: () => rebuild() });
      const kSl = ui.slider('k (hashes)', { min: 1, max: 5, step: 1, value: 3, onInput: () => rebuild() });
      const wIn = ui.text('word', 'kiwi');
      shrink(wIn.el, 9);
      const out = ui.out(''), say = (t, kind) => out.set(DDIA.inline(t), kind), stage = ui.stage(), pills = el('div', { class: 'w-row' }), words = el('div', { class: 'w-row' });

      const theory = (n) => { const m = mSl.get(), k = kSl.get(); return n ? Math.pow(1 - Math.exp((-k * n) / m), k) : 0; };
      function build() { filter = bloomNew(mSl.get(), kSl.get()); added.forEach((w) => bloomAdd(filter, w)); }
      function rebuild() {
        build(); mark = lastQ ? queryMark(lastQ) : null; render();
        const n = added.length, k = kSl.get(), m = mSl.get();
        say(`m = **${m}** bits, k = **${k}** hash function${k > 1 ? 's' : ''}, n = **${n}** words → expected false-positive rate **${(100 * theory(n)).toFixed(1)}%**. ${k > (m / Math.max(n, 1)) * Math.LN2 * 1.6 ? 'Too many hashes fill the array quickly: more bits get set per word.' : k < (m / Math.max(n, 1)) * Math.LN2 * 0.5 ? 'Too few hashes: each word leaves too weak a fingerprint.' : 'Near the sweet spot k ≈ (m/n)·ln 2.'} (Changing m or k rebuilds the filter from the words you added — a real filter is built once, when the file is written.)`);
      }
      function queryMark(w) { const pos = bloomPos(filter, w); return { w, mode: 'query', pos: pos.map((p) => ({ p, set: filter.bits[p] === 1 })) }; }
      const posList = (mk) => mk.pos.map((q, i) => `<code>h${i + 1}("${DDIA.esc(mk.w)}") mod ${filter.m}</code> = <b>${q.p}</b> → bit is <b>${q.set ? '1' : '0'}</b>`).join('<br>') + '<br>';
      const word = () => clean(wIn.get()).toLowerCase();

      const bAdd = ui.button('Add word', () => {
        const w = word(); if (!w) return say('Type a word first.', 'warn');
        lastQ = null;
        if (added.includes(w)) { mark = null; render(); return say(`\`${w}\` is already in the set. Adding it again would set the same bits again — nothing changes.`, 'warn'); }
        const pos = bloomPos(filter, w).map((p) => ({ p, set: filter.bits[p] === 1 }));
        pos.forEach(({ p }) => { filter.bits[p] = 1; }); added.push(w);
        mark = { w, mode: 'add', pos }; render();
        const fresh = pos.filter((q, i) => !q.set && pos.findIndex((x) => x.p === q.p) === i).length;
        say(`Added \`${w}\`: its ${pos.length} hash${pos.length > 1 ? 'es' : ''} point at bits ${pos.map((q) => q.p).join(', ')}. **${fresh}** bit${fresh === 1 ? ' was' : 's were'} newly set; the rest were already 1 (set by other words, or by a hash collision within the word). Those shared bits are exactly how false positives are born. Bits set: **${filter.bits.reduce((a, b) => a + b, 0)}/${filter.m}**.`, 'good');
      }, 'primary');
      const check = (w) => {
        if (!w) return say('Type a word to check.', 'warn');
        lastQ = w; mark = queryMark(w); render();
        const all = mark.pos.every((q) => q.set), real = added.includes(w);
        const lines = posList(mark), say2 = (t, kind) => out.set(lines + DDIA.inline(t), kind);
        if (!all) say2(`**Definitely not present.** At least one bit is 0 — had \`${w}\` been added, all its bits would be 1. Bloom filters have **no false negatives**, so a storage engine can safely skip reading that file.`, 'good');
        else if (real) say2(`**Possibly present** — all ${mark.pos.length} bits are 1. (You did add \`${w}\`, so this is a true positive; the filter alone can never be sure, so the engine still reads the file to confirm.)`, '');
        else say2(`**False positive!** \`${w}\` was never added, but every one of its bits was set by *other* words. The filter says "possibly present", so an LSM engine would do a wasted disk read. More bits (m) or a better k reduces this.`, 'bad');
      };
      const bCheck = ui.button('Check word', () => check(word()));
      const bSample = ui.button('Add 5 sample words', () => {
        const todo = SAMPLE.filter((w) => !added.includes(w)).slice(0, 5); if (!todo.length) return say('All sample words are already added — try a smaller m.', 'warn');
        todo.forEach((w) => { added.push(w); bloomAdd(filter, w); }); lastQ = null; mark = null; render();
        say(`Added ${todo.map((w) => '`' + w + '`').join(', ')}. n = **${added.length}** words now; bits set **${filter.bits.reduce((a, b) => a + b, 0)}/${filter.m}**. Watch the measured false-positive rate climb as the array fills up.`, 'good');
      });
      const bFind = ui.button('Find a false positive', () => {
        const hit = testWords.find((w) => !added.includes(w) && bloomHas(filter, w));
        if (!hit) { lastQ = null; mark = null; render(); return say('None of the 200 never-added test words fools the filter right now. Shrink **m**, raise **k**, or add more words to make it leakier.', 'warn'); }
        wIn.set(hit); check(hit);
      });
      const bReset = ui.button('Reset', () => { added = ['apple', 'banana', 'cherry', 'grape', 'mango']; mSl.set(48); kSl.set(3); wIn.set('kiwi'); lastQ = 'kiwi'; build(); mark = queryMark('kiwi'); render(); check('kiwi'); });

      function render() {
        const m = filter.m, rows = Math.ceil(m / COLS), gridH = rows * RH, n = added.length;
        const absent = testWords.filter((w) => !added.includes(w)), fp = absent.filter((w) => bloomHas(filter, w)).length;
        const rate = fp / absent.length, th = theory(n), set = filter.bits.reduce((a, b) => a + b, 0);
        const H = 12 + gridH + 112, s = ui.canvas(720, H);
        const lab = {}; // position -> ring/labels
        if (mark) mark.pos.forEach((q, i) => { (lab[q.p] = lab[q.p] || { names: [], set: q.set }).names.push('h' + (i + 1)); });
        for (let i = 0; i < m; i++) {
          const row = Math.floor(i / COLS), c = i % COLS, x = 8 + c * (CW + CG), y = 12 + row * RH + 20, on = filter.bits[i] === 1;
          s.appendChild(svg('rect', { x, y, width: CW, height: CW, rx: 4, class: on ? 'f-blue' : 'f-plain', 'stroke-width': 1 }));
          if (on) s.appendChild(tx(x + CW / 2, y + CW / 2, '1', { anchor: 'middle', class: 'small bold t-blue' }));
          if (c % 8 === 0) s.appendChild(tx(x + CW / 2, y + CW + 10, String(i), { anchor: 'middle', class: 'small t-gray' }));
          const L = lab[i];
          if (L) {
            const col = mark.mode === 'add' ? (L.set ? 'amber' : 'green') : (L.set ? 'amber' : 'red'); // green = newly set, amber = already 1, red = 0
            s.appendChild(svg('rect', { x: x - 2, y: y - 2, width: CW + 4, height: CW + 4, rx: 5, class: 's-' + col, fill: 'none', 'stroke-width': 2.5 }));
            s.appendChild(tx(x + CW / 2, y - 9, L.names.join(','), { anchor: 'middle', class: 'small bold t-' + col }));
            if (!on) s.appendChild(tx(x + CW / 2, y + CW / 2, '0', { anchor: 'middle', class: 'small bold t-red' }));
          }
        }
        const y0 = 12 + gridH + 10, bx = 118, bw = 400;
        s.appendChild(tx(8, y0 + 6, `Test: ${absent.length} words that were never added. How many does the filter wrongly call "possibly present"?`, { class: 'small t-soft' }));
        [['measured', rate, `${(100 * rate).toFixed(1)}%  (${fp} of ${absent.length})`, 'f-red'], ['theory', th, `${(100 * th).toFixed(1)}%  (1 − e^(−kn/m))^k`, 'f-purple']].forEach(([name, v, txt, cls], i) => {
          const yy = y0 + 24 + i * 28;
          s.appendChild(tx(8, yy + 9, name, { class: 'bold' }));
          s.appendChild(svg('rect', { x: bx, y: yy, width: bw, height: 18, rx: 4, class: 'f-plain' }));
          if (v > 0) s.appendChild(svg('rect', { x: bx, y: yy, width: Math.max(3, bw * Math.min(1, v / 0.4)), height: 18, rx: 4, class: cls, 'stroke-width': 1 }));
          s.appendChild(tx(bx + bw + 8, yy + 9, txt, { class: 'small mono' }));
        });
        s.appendChild(tx(bx, y0 + 24 + 2 * 28 + 4, '0%', { class: 'small t-gray' })); s.appendChild(tx(bx + bw, y0 + 24 + 2 * 28 + 4, 'bar scale: 0–40% (full bar = 40% or more)', { anchor: 'end', class: 'small t-gray' }));
        stage.replaceChildren(s);
        const kopt = n ? (m / n) * Math.LN2 : NaN;
        pills.replaceChildren(ui.pill(`n = ${n} words`, 'blue'), ui.pill(`m = ${m} bits`), ui.pill(`k = ${filter.k} hash${filter.k > 1 ? "es" : ""}`), ui.pill(`${set}/${m} bits set (${Math.round((100 * set) / m)}%)`, set / m > 0.6 ? 'amber' : 'green'), ui.pill(n ? `best k ≈ (m/n)·ln 2 = ${kopt.toFixed(1)}` : 'add words to see best k', 'purple'));
        words.replaceChildren(...(added.length ? added.map((w) => ui.pill(w, 'gray')) : [el('span', { class: 'w-note', text: 'No words added yet.' })]));
      }

      added = ['apple', 'banana', 'cherry', 'grape', 'mango']; build();
      root.append(
        el('div', { class: 'w-note', html: DDIA.inline('Press **Add word** a few times, **Check word** on words you did and did not add, then drag **m** down and **k** up and watch the false-positive rate. Bloom filters cannot delete: clearing a bit could erase other words.'), style: { marginBottom: '10px' } }),
        ui.row(wIn.el, bAdd, bCheck, bSample, bFind, bReset),
        ui.row(mSl.el, kSl.el),
        stage, pills, words, out.el);
      mark = queryMark('kiwi'); render(); check('kiwi');
    }
  });
})();
