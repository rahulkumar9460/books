/* widgets: partition-strategies, rebalance, secondary-index  (Chapter 6 — Partitioning) */
(function () {
  const { el, svg } = DDIA;

  /* ---------- shared helpers: real hashing, tiny utils ---------- */
  const TWO32 = 4294967296;
  // 32-bit FNV-1a followed by the murmur3 finalizer (so even the low bits are well mixed for `mod N`)
  function hash32(s) {
    let h = 0x811c9dc5;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
    h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16;
    return h >>> 0;
  }
  const hex = (n, d) => n.toString(16).toUpperCase().padStart(d, '0');
  const pct = (a, b) => (b ? Math.round((100 * a) / b) : 0);
  const clear = (n) => { while (n.firstChild) n.removeChild(n.firstChild); };
  const span = (a, b) => { const o = []; for (let i = a; i <= b; i++) o.push(i); return o; };
  const I = (s) => DDIA.inline(s);
  const cv = (c) => `var(--c-${c})`;
  const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

  /* =====================================================================
     partition-strategies
     ===================================================================== */
  const LAST = ('Smith Johnson Williams Brown Jones Garcia Miller Davis Martinez Anderson Taylor Thomas Moore Jackson Martin Lee Thompson White Harris Clark Lewis Robinson Walker Young Allen King Wright Scott Torres Nguyen Hill Flores Green Adams Nelson Baker Hall Rivera Campbell Mitchell Carter Roberts Patel Kim Evans Edwards Collins Stewart Sanchez Morris Rogers Reed Cook Morgan Bell Murphy Bailey Cooper Richardson Cox Howard Ward Peterson Gray James Watson Brooks Kelly Sanders Price Bennett Wood Barnes Ross Henderson Coleman Jenkins Perry Powell Long Patterson Hughes Washington Butler Simmons Foster Bryant Alexander Russell Griffin Hayes').split(' ');
  const FIRST = 'Anna Ben Chloe Dan Eve Finn Grace Hugo Iris Jack Kai Lena Max Nora Omar Pia Quinn Ravi Sara Tom Uma Vic Wes Xena Yuri Zoe'.split(' ');
  const pad2 = (n) => String(n).padStart(2, '0');
  const hms = (sec) => { const t = 37800 + sec; return `${pad2(Math.floor(t / 3600))}:${pad2(Math.floor((t % 3600) / 60))}:${pad2(t % 60)}`; };
  const letter = (k) => Math.max(0, Math.min(25, k.charCodeAt(0) - 65));
  const DAY = 14;
  // A "key set" knows how to generate keys, how key-range partitioning maps them, and what its range scan is.
  const KS = {
    names: {
      hot: 'Star, Nova',
      gen: (r) => LAST[Math.floor(r() * LAST.length)] + ', ' + FIRST[Math.floor(r() * FIRST.length)],
      range: (k, P) => Math.floor((letter(k) * P) / 26),
      rlabel: (p, P) => { const a = Math.ceil((p * 26) / P), b = Math.ceil(((p + 1) * 26) / P) - 1; return a === b ? String.fromCharCode(65 + a) : String.fromCharCode(65 + a) + '–' + String.fromCharCode(65 + b); },
      scan: { label: 'J → M', hit: (k) => letter(k) >= 9 && letter(k) <= 12, parts: (P) => span(Math.floor((9 * P) / 26), Math.floor((12 * P) / 26)) }
    },
    timestamps: {
      hot: '2025-03-14 10:30:00',
      gen: (r, st) => { st.t += 1 + Math.floor(r() * 2); return '2025-03-14 ' + hms(st.t); },
      range: (k, P) => Math.max(0, Math.min(P - 1, +k.slice(8, 10) - (DAY - (P - 1)))),
      rlabel: (p, P) => (p === P - 1 ? 'today' : 'Mar ' + (DAY - (P - 1 - p))),
      scan: { label: '10:30:10 → 10:30:25', hit: (k) => k.slice(11, 19) >= '10:30:10' && k.slice(11, 19) <= '10:30:25', parts: (P) => [P - 1] }
    },
    uuids: {
      hot: '7c1e5a90-3b2d-4f68-9a01-d4e8b6f2c371',
      gen: (r) => { const q = () => Math.floor(r() * 65536).toString(16).padStart(4, '0'); return q() + q() + '-' + q() + '-4' + q().slice(1) + '-' + q() + '-' + q() + q() + q(); },
      range: (k, P) => Math.floor((parseInt(k[0], 16) * P) / 16),
      rlabel: (p, P) => { const a = Math.ceil((p * 16) / P), b = Math.ceil(((p + 1) * 16) / P) - 1; return a === b ? a.toString(16) : a.toString(16) + '–' + b.toString(16); },
      scan: { label: '4… → 7…', hit: (k) => { const d = parseInt(k[0], 16); return d >= 4 && d <= 7; }, parts: (P) => span(Math.floor((4 * P) / 16), Math.floor((7 * P) / 16)) }
    }
  };
  // deterministic write stream: the same (set, n, celebrity, salt) always yields the same keys
  function genStream(set, n, celeb, salt) {
    const k = KS[set], r = DDIA.rng(set === 'names' ? 11 : set === 'uuids' ? 23 : 37), st = { t: 0 }, out = [];
    for (let i = 0; i < n; i++) {
      let key = k.gen(r, st);
      const sfx = pad2(Math.floor(r() * 100));
      const hot = celeb && i % 2 === 1; // exactly 50% of the writes hit the one hot key
      if (hot) key = salt ? k.hot + '#' + sfx : k.hot;
      out.push({ key, hot });
    }
    return out;
  }
  const partOf = (set, mode, key, P) => (mode === 'hash' ? Math.min(P - 1, Math.floor((hash32(key) / TWO32) * P)) : KS[set].range(key, P));

  DDIA.widget('partition-strategies', {
    title: 'Key-range vs hash partitioning',
    mount(root, ctx) {
      const { ui } = ctx;
      const DEF = { set: 'timestamps', mode: 'range', P: 5, n: 60, celeb: false, salt: false, focus: 'dist' };
      const S = Object.assign({}, DEF);
      const MAXN = 300;

      const setSeg = ui.seg([{ value: 'names', label: 'Names A–Z' }, { value: 'timestamps', label: 'Timestamps (in order)' }, { value: 'uuids', label: 'Random UUIDs' }], S.set, (v) => { S.set = v; render(); });
      const modeSeg = ui.seg([{ value: 'range', label: 'Key range' }, { value: 'hash', label: 'Hash of key' }], S.mode, (v) => { S.mode = v; render(); });
      const pSl = ui.slider('Partitions', { min: 3, max: 8, step: 1, value: S.P, onInput: (v) => { S.P = v; render(); } });
      const celeb = ui.toggle('Celebrity key (50% of writes hit one key)', S.celeb, (v) => { S.celeb = v; if (!v) { S.salt = false; salt.set(false); } render(); });
      const salt = ui.toggle('Salt the hot key (+2-digit suffix)', S.salt, (v) => { S.salt = v; render(); });
      const insertBtn = ui.button('Insert 20 keys', () => { S.n = Math.min(MAXN, S.n + 20); S.focus = 'dist'; render(); }, 'primary');
      const scanBtn = ui.button('Range scan', () => { S.focus = 'scan'; render(); });
      const resetBtn = ui.button('Reset', () => {
        Object.assign(S, DEF); setSeg.set(S.set); modeSeg.set(S.mode); pSl.set(S.P); celeb.set(false); salt.set(false); render();
      });
      const svgEl = ui.canvas(720, 284);
      const chips = el('div', { class: 'w-row', style: { marginTop: '8px', marginBottom: '0', gap: '6px' } });
      const out = ui.out('');

      root.appendChild(el('div', { class: 'w-note', style: { marginBottom: '10px' }, html: I('Press **Insert 20 keys**, then flip **Key range ↔ Hash** and switch the key set. Try a **range scan** and the **celebrity key**.') }));
      root.appendChild(ui.row(setSeg.el, modeSeg.el, pSl.el));
      root.appendChild(ui.row(celeb.el, salt.el));
      root.appendChild(ui.row(insertBtn, scanBtn, resetBtn));
      root.appendChild(ui.stage(svgEl));
      root.appendChild(chips);
      root.appendChild(out.el);
      root.appendChild(el('div', { class: 'w-note', style: { marginTop: '8px' }, html: I('Cassandra compromise: a compound key `(user_id, timestamp)` hashes only the first column and sorts by the rest, so one user\'s updates stay together and range-scannable.') }));

      function compute() {
        const stream = genStream(S.set, S.n, S.celeb, S.salt);
        const parts = stream.map((e) => partOf(S.set, S.mode, e.key, S.P));
        const counts = new Array(S.P).fill(0); parts.forEach((p) => counts[p]++);
        const max = Math.max(...counts);
        return { stream, parts, counts, total: S.n, max, hi: counts.indexOf(max), ratio: max / (S.n / S.P) };
      }
      function scanCompute(c) {
        const sc = KS[S.set].scan, seen = new Map();
        c.stream.forEach((e, i) => { if (!seen.has(e.key)) seen.set(e.key, c.parts[i]); });
        const hits = new Array(S.P).fill(0);
        seen.forEach((p, k) => { if (sc.hit(k)) hits[p]++; });
        return { hits, touched: S.mode === 'range' ? sc.parts(S.P) : span(0, S.P - 1), found: hits.reduce((a, b) => a + b, 0) };
      }
      function rangeLabel(p) {
        if (S.mode === 'range') return KS[S.set].rlabel(p, S.P);
        const lo = Math.ceil((p * TWO32) / S.P), hi = Math.ceil(((p + 1) * TWO32) / S.P) - 1;
        return hex(Math.floor(lo / 65536), 4) + '–' + hex(Math.floor(hi / 65536), 4);
      }

      function draw(c, sc) {
        const s = svgEl; clear(s);
        const P = S.P, x0 = 30, plotW = 660, colW = plotW / P, maxH = 150, base = 212, top = base - maxH;
        const scale = maxH / Math.max(c.max, 1), fair = c.total / P, bw = Math.min(70, colW * 0.62);
        s.appendChild(ui.t(x0, 14, `Writes per partition · ${c.total} writes · ${S.mode === 'range' ? 'key-range' : 'hash'} partitioning`, { class: 'bold' }));
        s.appendChild(svg('line', { x1: 540, x2: 566, y1: 14, y2: 14, class: 's-gray', 'stroke-width': 1.5, 'stroke-dasharray': '5 4' }));
        s.appendChild(ui.t(572, 14, `fair share ${Math.round(100 / P)}%`, { class: 'small', fill: 'var(--muted)' }));
        for (let p = 0; p < P; p++) {
          const cx = x0 + colW * (p + 0.5), n = c.counts[p], h = n * scale;
          const queried = S.focus === 'scan' && sc.touched.includes(p);
          if (queried) s.appendChild(svg('rect', { x: cx - colW / 2 + 3, y: top - 22, width: colW - 6, height: base - top + 84, rx: 8, class: 'f-amber', opacity: 0.55 }));
          const hotBar = P > 1 && n >= 2 * fair && n > 0;
          s.appendChild(svg('rect', { x: cx - bw / 2, y: base - Math.max(h, 2), width: bw, height: Math.max(h, 2), rx: 4, class: hotBar ? 'f-red' : 'f-blue', 'stroke-width': 1.4 }));
          s.appendChild(ui.t(cx, base - Math.max(h, 2) - 9, `${n} · ${pct(n, c.total)}%`, { anchor: 'middle', class: 'small bold', fill: hotBar ? cv('red') : 'var(--text)' }));
          s.appendChild(ui.t(cx, base + 15, 'P' + (p + 1), { anchor: 'middle', class: 'bold' }));
          s.appendChild(ui.t(cx, base + 32, rangeLabel(p), { anchor: 'middle', class: 'small mono', fill: 'var(--text-soft)' }));
          if (S.focus === 'scan') {
            const msg = queried ? `${sc.hits[p]} found` : 'skipped';
            s.appendChild(ui.t(cx, base + 50, msg, { anchor: 'middle', class: 'small bold', fill: queried ? (sc.hits[p] ? cv('green') : cv('amber')) : 'var(--muted)' }));
          }
        }
        s.appendChild(svg('line', { x1: x0, x2: x0 + plotW, y1: base, y2: base, class: 's-gray', 'stroke-width': 1 }));
        // fair-share reference line, drawn only in the gaps between bars so it never strikes through a label
        const fy = base - fair * scale;
        for (let p = 0; p <= P; p++) {
          const a = p === 0 ? x0 : x0 + colW * (p - 0.5) + bw / 2, b = p === P ? x0 + plotW : x0 + colW * (p + 0.5) - bw / 2;
          s.appendChild(svg('line', { x1: a, x2: b, y1: fy, y2: fy, class: 's-gray', 'stroke-width': 1.3, 'stroke-dasharray': '5 4' }));
        }
      }

      function explainDist(c) {
        const P = S.P, hot = 'P' + (c.hi + 1), share = pct(c.max, c.total), fair = Math.round(100 / P), hk = KS[S.set].hot;
        let kind = c.ratio >= 2.2 ? 'bad' : c.ratio >= 1.6 ? 'warn' : 'good', t;
        if (S.celeb) {
          if (!S.salt) { kind = 'bad'; t = `**Celebrity key.** Half of all writes go to the same key (\`${hk}\`), so whichever partition owns it, ${hot}, takes **${share}%** of the load (fair share ${fair}%). Hashing cannot help: the hash of two identical keys is identical. Most databases leave this to the application, so try **salting** the hot key.`; }
          else {
            const K = new Set(span(0, 99).map((i) => partOf(S.set, S.mode, hk + '#' + pad2(i), P))).size;
            if (S.mode === 'hash') t = `**Salted.** The hot key is split into 100 keys (\`${hk}#00\` … \`#99\`) that hash to **${K} different partitions**, so the hottest partition now carries ${share}% (fair share ${fair}%). The price: reading that key means **100 lookups across ${K} partitions plus a merge**, and you must remember which keys are salted, so only do it for the few known-hot keys.`;
            else { kind = 'bad'; t = `**Salted, but still hot.** Under key-range partitioning \`${hk}#00\` … \`#99\` sort right next to each other, so all 100 variants still land in ${plural(K, 'partition')} (${hot} carries ${share}%). A suffix only helps when the variants end up in different partitions, for example with **hash** partitioning.`; }
          }
        } else if (S.set === 'timestamps') {
          t = S.mode === 'range'
            ? `**Hot spot.** Keys arrive in time order, so every write falls into the newest range (today, P${P}): **${share}%** of all writes hit one node while the other ${P - 1} sit idle. Fix: lead the key with something else (e.g. the sensor name), at the cost of one range query per sensor.`
            : `**Hash spreads the writes** evenly (hottest ${hot} = ${share}%, fair share ${fair}%) even though the keys arrive in strict time order. The cost: time-adjacent keys are now scattered, so a time-range query must ask every partition (try **Range scan**).`;
        } else if (S.set === 'names') {
          t = S.mode === 'range'
            ? `Fixed letter ranges, but real names are not evenly spread over the alphabet: ${hot} takes **${share}%** (fair ${fair}%). That is why key-range databases choose boundaries to fit the data, like the encyclopedia volume that holds T, U, V, X, Y and Z together.`
            : `Hashing the key spreads even a lumpy alphabet evenly (hottest ${hot} = ${share}%, fair ${fair}%), but \`Jones\` and \`Jackson\` are no longer neighbours, so the sort order is lost.`;
        } else {
          t = `Random UUIDs spread evenly under **both** schemes (hottest ${hot} = ${share}%, fair ${fair}%). With uniformly random keys there is no hot spot to avoid. The difference only shows up for ordered keys and range scans.`;
        }
        return [t, kind];
      }
      function explainScan(c, sc) {
        const P = S.P, lab = KS[S.set].scan.label, spread = sc.hits.filter(Boolean).length;
        if (S.mode === 'range') {
          const list = sc.touched.map((p) => 'P' + (p + 1)).join(', ');
          return [`**Range scan ${lab} on key-range partitions:** the keys are sorted and each partition owns a contiguous range, so only **${plural(sc.touched.length, 'partition')}** (${list}) of ${P} are read, as one sequential scan. ${sc.found} keys found.` + (S.set === 'timestamps' ? ' But note that this is the very partition that takes all the writes.' : ''), 'good'];
        }
        return [`**Range scan ${lab} on hash partitions:** neighbouring keys have unrelated hashes, so there is no way to know where they live. The query goes to **all ${P} partitions** (scatter/gather) and the results are merged: ${sc.found} keys found, spread over ${plural(spread, 'partition')}. Sort order is gone. (MongoDB with hash sharding does exactly this.)`, 'bad'];
      }

      function render() {
        const c = compute(), sc = scanCompute(c);
        celeb.el.querySelector('input').checked = S.celeb;
        const sIn = salt.el.querySelector('input'); sIn.disabled = !S.celeb; salt.el.style.opacity = S.celeb ? 1 : 0.5;
        insertBtn.disabled = S.n >= MAXN;
        scanBtn.textContent = 'Range scan ' + KS[S.set].scan.label;
        draw(c, sc);
        clear(chips);
        chips.appendChild(el('span', { class: 'w-note', text: 'Latest writes:' }));
        c.stream.slice(-6).forEach((e, j) => {
          const i = c.stream.length - 6 + j, h = hash32(e.key);
          const label = `${e.key.length > 22 ? e.key.slice(0, 20) + '…' : e.key}${S.mode === 'hash' ? ' · 0x' + hex(h, 8) : ''} → P${c.parts[i] + 1}`;
          chips.appendChild(el('span', { class: 'w-pill ' + (e.hot ? 'red' : ''), style: { fontFamily: 'var(--mono)', fontWeight: 500, fontSize: '11.5px' }, text: label }));
        });
        const [t, kind] = S.focus === 'scan' ? explainScan(c, sc) : explainDist(c);
        out.set(I(t) + (S.n >= MAXN ? ' <span class="w-note">(300 writes reached, press Reset to start over)</span>' : ''), kind);
      }
      render();
    }
  });

  /* =====================================================================
     rebalance
     ===================================================================== */
  DDIA.widget('rebalance', {
    title: 'Rebalancing: hash mod N vs fixed partitions',
    mount(root, ctx) {
      const { ui } = ctx;
      const NK = 60, NP = 24, MAXN = 8, N0 = 3;
      const keys = Array.from({ length: NK }, (_, i) => 'user:' + (4000 + i * 13));
      const H = keys.map(hash32);                                   // real 32-bit hash of every key
      const PART = H.map((h) => Math.floor((h / TWO32) * NP));       // key -> partition: fixed forever
      const COLS = ['blue', 'green', 'amber', 'purple', 'teal', 'gray', 'blue', 'green'];
      let S, strat = 'mod';

      const cnt = (pn, N) => { const c = new Array(N).fill(0); pn.forEach((n) => c[n]++); return c; };
      function fixedAdd(pn, N) { // new node id = N steals whole partitions from the fullest nodes
        const out = pn.slice(), c = cnt(out, N + 1), target = Math.floor(NP / (N + 1));
        while (c[N] < target) {
          let d = 0; for (let n = 1; n < N; n++) if (c[n] > c[d]) d = n;
          let p = NP - 1; while (out[p] !== d) p--;
          out[p] = N; c[d]--; c[N]++;
        }
        return out;
      }
      function fixedRemove(pn, N) { // node N-1 leaves; its partitions go to the least loaded survivors
        const out = pn.slice(), c = cnt(out, N);
        for (let p = 0; p < NP; p++) if (out[p] === N - 1) { let r = 0; for (let n = 1; n < N - 1; n++) if (c[n] < c[r]) r = n; out[p] = r; c[r]++; }
        return out;
      }
      function init() {
        const pn = Array.from({ length: NP }, (_, p) => p % N0), mod = H.map((h) => h % N0), fix = PART.map((p) => pn[p]);
        S = { N: N0, mod, fix, pn, prev: { mod: mod.slice(), fix: fix.slice() }, pnPrev: pn.slice(), last: null };
      }
      function change(dir) {
        const from = S.N, to = from + dir;
        if (to < 1 || to > MAXN) return;
        const prev = { mod: S.mod.slice(), fix: S.fix.slice() }, pnPrev = S.pn.slice();
        S.pn = dir > 0 ? fixedAdd(S.pn, from) : fixedRemove(S.pn, from);
        S.N = to; S.mod = H.map((h) => h % to); S.fix = PART.map((p) => S.pn[p]); S.prev = prev; S.pnPrev = pnPrev;
        const mm = S.mod.filter((n, i) => n !== prev.mod[i]).length, fm = S.fix.filter((n, i) => n !== prev.fix[i]).length;
        S.last = { dir, from, to, mm, fm, moved: S.pn.map((n, p) => (n !== pnPrev[p] ? p : -1)).filter((p) => p >= 0) };
        hist.el.style.display = '';
        hist.add(`${from} → ${to} nodes · hash mod N moved ${mm}/${NK} (${pct(mm, NK)}%) · fixed partitions moved ${fm}/${NK} (${pct(fm, NK)}%)`, 'dim');
        render();
      }

      const stratSeg = ui.seg([{ value: 'mod', label: 'hash mod N' }, { value: 'fixed', label: 'Fixed number of partitions (24)' }], strat, (v) => { strat = v; render(); });
      const addBtn = ui.button('+ Add node', () => change(1), 'primary');
      const remBtn = ui.button('− Remove node', () => change(-1), 'danger');
      const resetBtn = ui.button('Reset', () => { init(); hist.clear(); hist.el.style.display = 'none'; render(); });
      const pills = el('div', { class: 'w-row', style: { marginTop: '8px', marginBottom: '0' } });
      const svgEl = ui.canvas(720, 290);
      const out = ui.out('');
      const hist = ui.log();
      hist.el.style.maxHeight = '110px'; hist.el.style.display = 'none';

      root.appendChild(el('div', { class: 'w-note', style: { marginBottom: '10px' }, html: I('Pick a strategy, then press **+ Add node** a few times (and **− Remove node**). Red dots are the keys that had to move to a different node.') }));
      root.appendChild(ui.row(stratSeg.el, addBtn, remBtn, resetBtn));
      root.appendChild(ui.stage(svgEl));
      root.appendChild(pills);
      root.appendChild(out.el);
      root.appendChild(hist.el);
      root.appendChild(el('div', { class: 'w-note', style: { marginTop: '8px' }, html: I('Not shown: **dynamic partitioning** (split a partition when it exceeds a size, 10 GB by default in HBase) and Cassandra\'s **fixed partitions per node** (256 by default). Many systems keep a human in the loop for rebalancing, because automatic moves plus automatic failure detection can cascade.') }));

      function explain() {
        const L = S.last;
        if (!L) return [I(`**Start:** ${N0} nodes, ${NK} keys. Under *hash mod N* a key lives on node \`hash(key) mod N\`; under *fixed partitions* it lives in one of ${NP} partitions (a slice of the hash range) and the partitions are spread over the nodes. Now change the cluster size and compare how much data moves.`), ''];
        const { from, to, mm, fm } = L, minShare = Math.round(100 / Math.max(from, to));
        if (strat === 'mod') {
          const th = L.dir > 0 ? Math.round((100 * from) / to) : Math.round((100 * to) / from);
          const why = L.dir > 0 ? `a key stays only if \`h mod ${from} = h mod ${to}\`, which holds for about 1 in ${to} keys` : `a key stays only if \`h mod ${from} = h mod ${to}\`, which holds for about 1 in ${from} keys`;
          return [I(`**hash mod N:** the modulus changed from ${from} to ${to}, so \`hash(key) mod N\` changes for most keys: **${mm} of ${NK} keys (${pct(mm, NK)}%) had to move**, although a ${L.dir > 0 ? 'new node only needs' : 'departed node only held'} its fair share, ~${minShare}%. Theory: ${why}, so ≈ ${th}% move.`), pct(mm, NK) >= minShare + 20 ? 'bad' : 'warn'];
        }
        const parts = L.moved.map((p) => 'p' + p).join(', ');
        const lead = L.dir > 0
          ? `Node ${to - 1} joined and **stole ${plural(L.moved.length, 'whole partition')}** (${parts}) from the existing nodes until the load was even again.`
          : `Node ${from - 1} left; its **${plural(L.moved.length, 'partition')}** (${parts}) were handed to the least-loaded survivors.`;
        return [I(`**Fixed partitions:** ${lead} The key → partition assignment never changes, only partition → node. **${fm} of ${NK} keys (${pct(fm, NK)}%) moved**, about the fair share of ~${minShare}% (the exact number varies, as 60 keys don't split perfectly). While the data is copied, the old assignment keeps serving reads and writes.`), 'good'];
      }

      function render() {
        const s = svgEl; clear(s);
        const N = S.N, sk = strat === 'mod' ? 'mod' : 'fix', asg = S[sk], prev = S.prev[sk], mv = asg.map((n, i) => n !== prev[i]), L = S.last;
        // top band: formula example (mod) or partition strip (fixed)
        if (strat === 'mod') {
          s.appendChild(svg('rect', { x: 36, y: 8, width: 648, height: 52, rx: 8, class: 'f-gray' }));
          s.appendChild(ui.t(52, 24, `node = hash(key) mod N      with N = ${N}`, { class: 'bold' }));
          const e = L ? Math.max(0, mv.indexOf(true)) : 0, h = H[e];
          const ex = L ? `hash("${keys[e]}") = ${h.toLocaleString('en-US')}  →  mod ${L.from} = ${h % L.from}  →  mod ${L.to} = ${h % L.to}${h % L.from !== h % L.to ? '   (moved)' : ''}` : `hash("${keys[e]}") = ${h.toLocaleString('en-US')}  →  mod ${N} = ${h % N}  →  node ${h % N}`;
          s.appendChild(ui.t(52, 45, ex, { class: 'small mono', fill: 'var(--text-soft)' }));
        } else {
          s.appendChild(ui.t(36, 12, `${NP} fixed partitions (number = partition, colour = owning node, red outline = moved)`, { class: 'small bold', fill: 'var(--text-soft)' }));
          const cw = 648 / NP;
          for (let p = 0; p < NP; p++) {
            const moved = S.pn[p] !== S.pnPrev[p], c = COLS[S.pn[p]];
            s.appendChild(svg('rect', { x: 36 + p * cw + 1, y: 22, width: cw - 2, height: 28, rx: 4, class: 'f-' + c, style: moved ? { stroke: cv('red'), strokeWidth: 2.6 } : {} }));
            s.appendChild(ui.t(36 + p * cw + cw / 2, 36, p, { anchor: 'middle', class: 'small bold', fill: cv(c) }));
          }
          s.appendChild(ui.t(36, 64, 'key → partition = ⌊hash × 24 / 2³²⌋ is fixed; only partition → node changes', { class: 'small', fill: 'var(--muted)' }));
        }
        // nodes with their keys (dots)
        const gap = 10, bw = Math.min(190, (680 - gap * (N - 1)) / N), nx0 = (720 - (bw * N + gap * (N - 1))) / 2, y0 = 84, bh = 122;
        for (let n = 0; n < N; n++) {
          const x = nx0 + n * (bw + gap), c = COLS[n];
          const stay = [], arr = []; keys.forEach((_, i) => { if (asg[i] === n) (mv[i] ? arr : stay).push(i); });
          const outN = mv.filter((m, i) => m && prev[i] === n).length;
          s.appendChild(svg('rect', { x, y: y0, width: bw, height: bh, rx: 8, class: 'f-plain' }));
          s.appendChild(svg('rect', { x, y: y0, width: bw, height: 36, rx: 8, class: 'f-' + c }));
          s.appendChild(ui.t(x + 8, y0 + 12, 'Node ' + n, { class: 'bold', fill: cv(c) }));
          s.appendChild(ui.t(x + bw - 8, y0 + 12, plural(stay.length + arr.length, 'key'), { anchor: 'end', class: 'small', fill: 'var(--text-soft)' }));
          s.appendChild(ui.t(x + 8, y0 + 27, bw >= 120 ? `+${arr.length} in · −${outN} out` : `+${arr.length} −${outN}`, { class: 'small bold', fill: arr.length || outN ? cv('red') : 'var(--muted)' }));
          const cols = Math.max(1, Math.floor((bw - 12) / 14));
          stay.concat(arr).forEach((i, j) => {
            const cx = x + 12 + (j % cols) * 14, cy = y0 + 52 + Math.floor(j / cols) * 14;
            s.appendChild(svg('circle', { cx, cy, r: 5, style: mv[i] ? { fill: cv('red'), stroke: 'var(--text)', strokeWidth: 1 } : { fill: cv(c), opacity: 0.8 } }));
          });
        }
        // comparison bars for the last change
        s.appendChild(ui.t(36, 226, L ? `Keys moved by the last change (${L.from} → ${L.to} nodes)` : 'Keys moved by the last change (press + Add node or − Remove node)', { class: 'small bold', fill: 'var(--text-soft)' }));
        [['mod', 'hash mod N', L && L.mm, 'red'], ['fixed', 'fixed partitions', L && L.fm, 'green']].forEach(([k, label, m, c], r) => {
          const y = 240 + r * 22;
          s.appendChild(ui.t(36, y + 8, label, { class: 'small' + (strat === k ? ' bold' : ''), fill: strat === k ? 'var(--text)' : 'var(--text-soft)' }));
          s.appendChild(svg('rect', { x: 150, y, width: 380, height: 16, rx: 4, class: 'f-gray' }));
          if (m) s.appendChild(svg('rect', { x: 150, y, width: Math.max(3, (380 * m) / NK), height: 16, rx: 4, style: { fill: cv(c), opacity: 0.85 } }));
          s.appendChild(ui.t(540, y + 8, L ? `${pct(m, NK)}%  (${m}/${NK} keys)` : '–', { class: 'small bold' }));
        });
        // pills + explanation
        const sizes = new Array(N).fill(0); asg.forEach((n) => sizes[n]++);
        const moved = mv.filter(Boolean).length;
        clear(pills);
        pills.appendChild(ui.pill(`moved: ${moved} of ${NK} keys (${pct(moved, NK)}%)`, moved ? 'red' : 'gray'));
        pills.appendChild(ui.pill(`${plural(N, 'node')}`, 'blue'));
        pills.appendChild(ui.pill(`keys per node: ${Math.min(...sizes)}–${Math.max(...sizes)}`, 'gray'));
        addBtn.disabled = N >= MAXN; remBtn.disabled = N <= 1;
        const [t, kind] = explain(); out.set(t, kind);
      }
      init(); render();
    }
  });

  /* =====================================================================
     secondary-index
     ===================================================================== */
  const COLOURS = ['red', 'blue', 'black', 'silver', 'white'];
  const MAKE_SEQ = ['Audi', 'Toyota', 'BMW', 'Ford', 'Volvo', 'Honda'];
  const SWATCH = { red: cv('red'), blue: cv('blue'), black: '#222831', silver: '#bcc3cf', white: '#ffffff' };
  const IDX_LABEL = ['colour a–r', 'colour s–z', 'make a–f', 'make g–z'];
  const docPart = (id) => Math.min(2, Math.floor(id / 300));
  const idxPart = (f, t) => (f === 'colour' ? (t[0] <= 'r' ? 0 : 1) : t[0].toLowerCase() <= 'f' ? 2 : 3);
  const QUERIES = [
    { label: 'colour = red', terms: [['colour', 'red']] },
    { label: 'colour = silver', terms: [['colour', 'silver']] },
    { label: 'make = BMW', terms: [['make', 'BMW']] },
    { label: 'make = Toyota', terms: [['make', 'Toyota']] },
    { label: 'colour = red AND make = BMW', terms: [['colour', 'red'], ['make', 'BMW']] }
  ];
  const matches = (c, terms) => terms.every(([f, t]) => c[f] === t);
  function wrapIds(prefix, ids, max) {
    const lines = []; let cur = prefix;
    ids.forEach((id, i) => {
      const piece = (i ? ', ' : '') + id;
      if (i && cur.length + piece.length > max) { lines.push(cur + ','); cur = '    ' + id; } else cur += piece;
    });
    lines.push(cur); return lines;
  }

  DDIA.widget('secondary-index', {
    title: 'Partitioned secondary indexes (local vs global)',
    mount(root, ctx) {
      const { ui } = ctx;
      const INIT = [[129, 'silver', 'Audi'], [191, 'red', 'Honda'], [214, 'black', 'BMW'], [262, 'blue', 'Toyota'], [306, 'red', 'Audi'], [417, 'white', 'Ford'], [515, 'blue', 'Honda'], [577, 'black', 'Toyota'], [640, 'white', 'BMW'], [712, 'red', 'BMW'], [768, 'red', 'Volvo'], [893, 'silver', 'Ford']];
      const S = { mode: 'local', async: true, q: 0, colour: 'red' };
      let cars, op, stats, nIns, epoch = 0, rnd, lastLat;
      const lat = () => (rnd() < 0.15 ? 70 + Math.floor(rnd() * 70) : 6 + Math.floor(rnd() * 16));
      function init() {
        cars = INIT.map(([id, colour, make]) => ({ id, colour, make, idxDone: true, fresh: false }));
        op = null; nIns = 0; epoch++; rnd = DDIA.rng(2024);
        stats = { read: { local: null, global: null }, write: { local: null, global: null } };
      }

      const modeSeg = ui.seg([{ value: 'local', label: 'Document-partitioned (local) index' }, { value: 'global', label: 'Term-partitioned (global) index' }], S.mode, (v) => {
        S.mode = v;
        if (op && op.type === 'read') runRead(); else { op = null; modeIntro(); }
        render();
      });
      const asyncT = ui.toggle('Update the global index asynchronously', S.async, (v) => { S.async = v; render(); });
      const qSel = ui.select('Query', QUERIES.map((q, i) => ({ value: i, label: q.label })), 0, (v) => { S.q = +v; });
      const runBtn = ui.button('Run query', () => { runRead(); render(); }, 'primary');
      const colSel = ui.select('New car colour', COLOURS, 'red', (v) => { S.colour = v; });
      const insBtn = ui.button('Insert car', () => { runWrite(); render(); });
      const applyBtn = ui.button('Apply pending index updates', () => { cars.forEach((c) => { c.idxDone = true; }); if (op && op.type === 'write') msg(`Index updates delivered: the global index has caught up with car **#${op.car.id}**.`, 'good'); render(); });
      const resetBtn = ui.button('Reset', () => { init(); modeIntro(); render(); });
      const svgEl = ui.canvas(720, 420);
      const pills = el('div', { class: 'w-row', style: { marginTop: '8px', marginBottom: '0' } });
      const out = ui.out('');
      const tbl = el('table', { class: 'tbl', style: { fontSize: '13.5px' } });
      const INTRO = I('Cars are partitioned by **ID** (0–299, 300–599, 600–899). Press **Run query** to search by colour or make, press **Insert car**, then switch between the two index types and repeat.');
      const msg = (t, kind) => out.set(I(t), kind);
      const modeIntro = () => msg(S.mode === 'local'
        ? '**Document-partitioned (local) index.** Each partition indexes only its own documents, so `colour:red` appears in *every* partition that holds a red car (here all three). A write touches one partition; a read by colour has to ask all of them.'
        : '**Term-partitioned (global) index.** One index covers all documents but is itself partitioned by *term* (colour a–r, colour s–z, make a–f, make g–z), so `colour:red` lives in exactly one place. A read can go to one index partition; a write must also update the index partition of each of its terms.', '');

      root.appendChild(el('div', { class: 'w-note', style: { marginBottom: '10px' }, html: INTRO }));
      root.appendChild(ui.row(modeSeg.el, asyncT.el, resetBtn));
      root.appendChild(ui.row(qSel.el, runBtn, colSel.el, insBtn, applyBtn));
      root.appendChild(ui.stage(svgEl));
      root.appendChild(pills);
      root.appendChild(out.el);
      root.appendChild(el('div', { class: 'tbl-wrap', style: { marginTop: '10px' } }, tbl));

      function runRead() {
        const q = QUERIES[S.q], ids = cars.filter((c) => matches(c, q.terms)).map((c) => c.id);
        if (S.mode === 'local') {
          const per = [0, 1, 2].map((p) => ({ ids: cars.filter((c) => docPart(c.id) === p && matches(c, q.terms)).map((c) => c.id), ms: lat() }));
          op = { type: 'read', mode: 'local', q, per, ids, ms: Math.max(...per.map((x) => x.ms)) };
          stats.read.local = '**3** of 3 partitions (scatter/gather)';
        } else {
          const ixParts = [...new Set(q.terms.map(([f, t]) => idxPart(f, t)))], inIdx = cars.filter((c) => c.idxDone && matches(c, q.terms));
          const got = inIdx.map((c) => c.id), stale = cars.filter((c) => !c.idxDone && matches(c, q.terms)).map((c) => c.id);
          const docParts = [...new Set(got.map(docPart))].sort(), ixMs = Math.max(...ixParts.map(() => lat()));
          const docMs = {}; docParts.forEach((p) => { docMs[p] = lat(); });
          op = { type: 'read', mode: 'global', q, ixParts, ixMs, ids: got, stale, docParts, docMs, ms: ixMs + Math.max(0, ...Object.values(docMs)) };
          stats.read.global = `**${ixParts.length}** index partition${ixParts.length > 1 ? 's' : ''}` + (docParts.length ? ` (+ ${plural(got.length, 'lookup')} by ID)` : '');
        }
        explainRead();
      }
      function explainRead() {
        const o = op, idl = o.ids.length ? o.ids.map((i) => '#' + i).join(', ') : 'no cars';
        if (o.mode === 'local') {
          msg(`**Scatter/gather.** Cars are partitioned by ID, so \`${o.q.label}\` can match cars in *any* partition. The query went to **all 3 partitions** in parallel (each consulted its own local index${o.q.terms.length > 1 ? ' and intersected both indexes locally' : ''}) and the answers were merged: ${idl}. Latency = the **slowest** of the three (${o.per.map((x) => x.ms).join(', ')} ms → **${o.ms} ms**): tail-latency amplification.`, 'warn');
        } else {
          const where = o.ixParts.map((i) => `*${IDX_LABEL[i]}*`).join(' and ');
          let t = `**One index partition per term.** ${o.q.terms.length > 1 ? `\`${o.q.label}\` needs ${where}; their ID lists are intersected` : `\`${o.q.label}\` lives on index partition ${where}`}, which returned ${idl} in ${o.ixMs} ms. The documents are then fetched by ID (${o.docParts.length ? plural(o.docParts.length, 'partition') : 'none'}), no scan of every partition.`;
          if (o.stale.length) t += ` **But the index is behind:** ${o.stale.length > 1 ? 'cars' : 'car'} #${o.stale.join(', #')} ${o.stale.length > 1 ? 'match' : 'matches'}, yet ${o.stale.length > 1 ? 'their index entries are' : 'its index entry is'} still in flight, so the query missed ${o.stale.length > 1 ? 'them' : 'it'}. Asynchronous global indexes (e.g. DynamoDB GSIs) can lag. Run the query again in a moment.`;
          msg(t, o.stale.length ? 'warn' : 'good');
        }
      }
      function runWrite() {
        const added = cars.filter((c) => c.fresh).length;
        if (added >= 8) { msg('Eight new cars are enough for the demo: press **Reset** to start over.', 'warn'); return; }
        const p = Math.floor(rnd() * 3); let id; do { id = p * 300 + Math.floor(rnd() * 300); } while (cars.some((c) => c.id === id));
        const car = { id, colour: S.colour, make: MAKE_SEQ[nIns++ % MAKE_SEQ.length], fresh: true, idxDone: !(S.mode === 'global' && S.async) };
        cars.push(car);
        const dp = docPart(id), ixParts = [idxPart('colour', car.colour), idxPart('make', car.make)];
        op = { type: 'write', mode: S.mode, car, dp, ixParts, pending: !car.idxDone };
        if (S.mode === 'local') {
          stats.write.local = '**1** partition (doc + its local index)';
          msg(`**Single-partition write.** New ${car.colour} ${car.make} #${id} belongs to partition ${dp}, and that partition updates the document **and** its own local index entries (\`colour:${car.colour}\`, \`make:${car.make}\`) together. Cheap and always consistent, but reads will pay for it.`, 'good');
        } else {
          stats.write.global = '**3** partitions (doc + 2 index partitions)';
          if (car.idxDone) msg(`**Multi-partition write.** Car #${id} goes to document partition ${dp}, and its terms live elsewhere: \`colour:${car.colour}\` on index partition *${IDX_LABEL[ixParts[0]]}*, \`make:${car.make}\` on *${IDX_LABEL[ixParts[1]]}*. Keeping all three in step atomically needs a **distributed transaction**, which not every database supports.`, 'warn');
          else {
            msg(`**Document written, index entries still in flight.** Car #${id} is in partition ${dp}; updates for *${IDX_LABEL[ixParts[0]]}* and *${IDX_LABEL[ixParts[1]]}* arrive asynchronously. Run the query now and this car will be **missing** from the global index, a stale read. It catches up in a moment (or press Apply).`, 'warn');
            const my = epoch;
            ctx.timeout(() => {
              if (my !== epoch || car.idxDone) return;
              car.idxDone = true;
              if (op && op.type === 'write' && op.car === car) msg(`Index updates delivered: the global index has now caught up with car **#${id}**.`, 'good');
              render();
            }, 3000);
          }
        }
      }

      function draw() {
        const s = svgEl; clear(s);
        const local = S.mode === 'local', cw = 216, gap = 33, X = (p) => 3 + p * (cw + gap);
        const byP = [0, 1, 2].map((p) => cars.filter((c) => docPart(c.id) === p).sort((a, b) => a.id - b.id));
        const read = op && op.type === 'read' && op.mode === S.mode ? op : null, wr = op && op.type === 'write' && op.mode === S.mode ? op : null;
        const hit = new Set(read ? read.ids : []), stale = new Set(read && read.stale ? read.stale : []);
        const carsEnd = 38 + Math.max(...byP.map((a) => a.length)) * 19;
        for (let p = 0; p < 3; p++) {
          const x = X(p); let touched = false, tag = '', slow = false;
          if (read && local) { touched = true; tag = read.per[p].ms + ' ms'; slow = read.per[p].ms === read.ms; }
          if (read && !local && read.docParts.includes(p)) { touched = true; tag = read.docMs[p] + ' ms'; }
          if (wr && wr.dp === p) { touched = true; tag = 'written'; }
          s.appendChild(svg('rect', { x, y: 4, width: cw, height: 26, rx: 6, class: touched ? 'f-amber' : 'f-gray', 'stroke-width': touched ? 2 : 1 }));
          s.appendChild(ui.t(x + 10, 17, 'Partition ' + p, { class: 'bold' }));
          s.appendChild(ui.t(x + cw - 10, 17, `${p * 300}–${p * 300 + 299}`, { anchor: 'end', class: 'small', fill: 'var(--text-soft)' }));
          if (tag) s.appendChild(ui.t(x + 88, 17, tag, { class: 'small bold', fill: slow ? cv('red') : cv('amber') }));
          byP[p].forEach((c, i) => {
            const y = 44 + i * 19;
            const flag = hit.has(c.id) ? 'f-green' : stale.has(c.id) ? 'f-red' : wr && wr.car === c ? 'f-blue' : '';
            if (flag) s.appendChild(svg('rect', { x: x + 2, y: y - 9, width: cw - 4, height: 18, rx: 4, class: flag, opacity: 0.85, 'stroke-dasharray': stale.has(c.id) ? '4 3' : null }));
            s.appendChild(ui.t(x + 8, y, '#' + c.id, { class: 'small bold mono' }));
            s.appendChild(svg('circle', { cx: x + 58, cy: y, r: 5, style: { fill: SWATCH[c.colour], stroke: 'var(--text-soft)', strokeWidth: 1 } }));
            s.appendChild(ui.t(x + 68, y, c.colour, { class: 'small' }));
            s.appendChild(ui.t(x + 110, y, c.make, { class: 'small', fill: 'var(--text-soft)' }));
            if (c.fresh) s.appendChild(ui.t(x + cw - 8, y, !c.idxDone && !local ? 'pending' : 'new', { anchor: 'end', class: 'small bold', fill: !c.idxDone && !local ? cv('amber') : cv('green') }));
          });
        }
        // index area
        let bottom;
        const boxes = [], qT = (f, t) => read && read.q.terms.some(([ff, tt]) => ff === f && tt === t);
        if (local) {
          for (let p = 0; p < 3; p++) {
            const entries = [];
            ['colour', 'make'].forEach((f) => [...new Set(byP[p].map((c) => c[f]))].sort().forEach((t) => {
              const ids = byP[p].filter((c) => c[f] === t).map((c) => c.id);
              entries.push({ lines: wrapIds(`${f}:${t} → `, ids, 29).map((tx) => ({ tx })), hl: qT(f, t) ? 'f-amber' : wr && wr.dp === p && wr.car[f] === t ? 'f-green' : '' });
            }));
            boxes.push({ x: X(p), w: cw, head: 'local index (this partition only)', tag: '', touched: !!read || !!(wr && wr.dp === p), entries });
          }
          bottom = carsEnd + 8;
        } else {
          s.appendChild(ui.t(3, carsEnd + 14, 'Global index: partitioned by term, stored separately from the documents', { class: 'small bold', fill: 'var(--text-soft)' }));
          for (let i = 0; i < 4; i++) {
            const f = i < 2 ? 'colour' : 'make', entries = [];
            [...new Set(cars.filter((c) => idxPart(f, c[f]) === i).map((c) => c[f]))].sort().forEach((t) => {
              const done = cars.filter((c) => c[f] === t && c.idxDone).map((c) => c.id).sort((a, b) => a - b), pend = cars.filter((c) => c[f] === t && !c.idxDone).map((c) => c.id).sort((a, b) => a - b);
              const lines = (done.length ? wrapIds(`${t} → `, done, 22) : [`${t} → –`]).map((tx) => ({ tx }));
              if (pend.length) lines.push({ tx: '  + ' + pend.join(', ') + ' pending', c: cv('amber') });
              entries.push({ lines, hl: qT(f, t) ? 'f-amber' : wr && wr.car[f] === t ? (wr.pending ? 'f-amber' : 'f-green') : '' });
            });
            const rt = read && read.ixParts.includes(i), wt = wr && wr.ixParts.includes(i);
            boxes.push({ x: 3 + i * 180, w: 168, head: IDX_LABEL[i], tag: rt ? read.ixMs + ' ms' : wt ? (wr.pending ? 'pending' : 'written') : '', touched: rt || wt, entries });
          }
          bottom = carsEnd + 24;
        }
        const lines = Math.max(...boxes.map((b) => b.entries.reduce((a, e) => a + e.lines.length, 0)), 1), bh = 26 + lines * 13.5 + 8;
        boxes.forEach((b) => {
          s.appendChild(svg('rect', { x: b.x, y: bottom, width: b.w, height: bh, rx: 6, class: b.touched ? 'f-amber' : 'f-plain', 'stroke-width': b.touched ? 2 : 1, opacity: b.touched ? 0.5 : 1 }));
          s.appendChild(ui.t(b.x + 8, bottom + 12, b.head, { class: 'small bold', fill: 'var(--text-soft)' }));
          if (b.tag) s.appendChild(ui.t(b.x + b.w - 8, bottom + 12, b.tag, { anchor: 'end', class: 'small bold', fill: cv('amber') }));
          let y = bottom + 31;
          b.entries.forEach((e) => {
            if (e.hl) s.appendChild(svg('rect', { x: b.x + 3, y: y - 8, width: b.w - 6, height: e.lines.length * 13.5, rx: 3, class: e.hl, opacity: 0.9 }));
            e.lines.forEach((l) => { s.appendChild(ui.t(b.x + 8, y, l.tx, { class: 'small mono', fill: l.c })); y += 13.5; });
          });
        });
        const H = bottom + bh + 6;
        s.setAttribute('viewBox', `0 0 720 ${H}`);
      }

      function renderTable() {
        const rows = [
          ['Read by colour / make', stats.read.local || '*run a query*', stats.read.global || '*run a query*'],
          ['Write one car', stats.write.local || '*insert a car*', stats.write.global || '*insert a car*'],
          ['Index freshness', 'Always in sync (same partition as the document)', 'Often **asynchronous**, so it can lag behind the data'],
          ['Used by', 'MongoDB, Cassandra, Elasticsearch, SolrCloud, VoltDB, Riak', 'DynamoDB global secondary indexes, Riak search, Oracle global indexes']
        ];
        clear(tbl);
        const th = (t, on) => el('th', { text: t, style: on ? { color: 'var(--accent-text)' } : {} });
        tbl.appendChild(el('thead', {}, el('tr', {}, th('', false), th('Local (document-partitioned)', S.mode === 'local'), th('Global (term-partitioned)', S.mode === 'global'))));
        tbl.appendChild(el('tbody', {}, ...rows.map((r) => el('tr', {}, el('td', { text: r[0] }), el('td', { html: I(r[1]) }), el('td', { html: I(r[2]) })))));
      }

      function render() {
        asyncT.el.querySelector('input').disabled = S.mode !== 'global'; asyncT.el.style.opacity = S.mode === 'global' ? 1 : 0.5;
        const pending = cars.filter((c) => !c.idxDone).length;
        applyBtn.style.display = pending && S.mode === 'global' ? '' : 'none';
        insBtn.disabled = cars.filter((c) => c.fresh).length >= 8;
        draw(); renderTable();
        clear(pills);
        const r = stats.read[S.mode], w = stats.write[S.mode];
        pills.appendChild(ui.pill(r ? 'last read: ' + DDIA.plain(r) : 'last read: –', r ? (S.mode === 'local' ? 'amber' : 'green') : 'gray'));
        pills.appendChild(ui.pill(w ? 'last write: ' + DDIA.plain(w) : 'last write: –', w ? (S.mode === 'local' ? 'green' : 'amber') : 'gray'));
        if (pending && S.mode === 'global') pills.appendChild(ui.pill(plural(pending, 'index update') + ' in flight', 'amber'));
      }
      init(); modeIntro(); render();
    }
  });
})();
