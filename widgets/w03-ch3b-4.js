/* widgets: btree, columnar, encoding-sizes, compat */

/* =====================================================================
   encoding-sizes — the same record in JSON / MessagePack / Thrift / Protobuf / Avro
   ===================================================================== */
(function () {
  const { el, svg } = DDIA;
  const TE = new TextEncoder();
  const utf8 = (s) => Array.from(TE.encode(s));
  const hex = (b) => b.toString(16).padStart(2, '0');
  // big-endian fixed width
  const be = (n, size) => { n = BigInt.asUintN(size * 8, BigInt(n)); const o = []; for (let i = size - 1; i >= 0; i--) o.push(Number((n >> BigInt(8 * i)) & 0xffn)); return o; };
  // base-128 varint (negative numbers become 10 bytes, like int64 in Protobuf)
  const varint = (n) => { n = BigInt.asUintN(64, BigInt(n)); const o = []; do { let b = Number(n & 0x7fn); n >>= 7n; if (n) b |= 0x80; o.push(b); } while (n); return o; };
  const zigzag = (n) => BigInt.asUintN(64, (BigInt(n) << 1n) ^ (BigInt(n) >> 63n));
  const zvar = (n) => varint(zigzag(n));
  const S = (k, c, b) => ({ k, c, b });          // segment: kind, caption, bytes
  const q = (s) => JSON.stringify(s);

  const KIND = { type: ['blue', 'tag / type'], name: ['red', 'field name'], len: ['amber', 'length / count'], value: ['green', 'value'], misc: ['gray', 'punctuation / end marker'] };

  function encJSON(r, spaced) {
    const out = [], sp = spaced ? ' ' : '';
    const t = (k, s) => out.push(S(k, s, utf8(s)));
    let first = true;
    const field = (name, val) => { if (!first) t('misc', ',' + sp); first = false; t('name', q(name)); t('misc', ':' + sp); val(); };
    t('misc', '{');
    field('userName', () => t('value', q(r.name)));
    if (r.fav !== null) field('favoriteNumber', () => t('value', String(r.fav)));
    field('interests', () => { t('misc', '['); r.ints.forEach((s, i) => { if (i) t('misc', ',' + sp); t('value', q(s)); }); t('misc', ']'); });
    t('misc', '}');
    return out;
  }

  function mpInt(n) {
    n = BigInt(n);
    const sg = (hdr, name, size) => [S('type', name, [hdr]), S('value', String(n), be(n, size))];
    if (n >= 0n) {
      if (n < 128n) return [S('value', 'fixint ' + n, [Number(n)])];
      if (n < 256n) return sg(0xcc, 'uint8', 1);
      if (n < 65536n) return sg(0xcd, 'uint16', 2);
      if (n < 4294967296n) return sg(0xce, 'uint32', 4);
      return sg(0xcf, 'uint64', 8);
    }
    if (n >= -32n) return [S('value', 'fixint ' + n, [Number(BigInt.asUintN(8, n))])];
    if (n >= -128n) return sg(0xd0, 'int8', 1);
    if (n >= -32768n) return sg(0xd1, 'int16', 2);
    if (n >= -2147483648n) return sg(0xd2, 'int32', 4);
    return sg(0xd3, 'int64', 8);
  }
  function encMsgPack(r) {
    const out = [], n = r.fav === null ? 2 : 3;
    out.push(S('type', 'map of ' + n, [0x80 | n]));
    const str = (s, k) => {
      const b = utf8(s), L = b.length;
      const h = L < 32 ? [0xa0 | L] : L < 256 ? [0xd9, L] : L < 65536 ? [0xda, ...be(L, 2)] : [0xdb, ...be(L, 4)];
      out.push(S('len', 'str ' + L, h), S(k, q(s), b));
    };
    str('userName', 'name'); str(r.name, 'value');
    if (r.fav !== null) { str('favoriteNumber', 'name'); out.push(...mpInt(r.fav)); }
    str('interests', 'name');
    const L = r.ints.length;
    out.push(S('type', 'array of ' + L, L < 16 ? [0x90 | L] : [0xdc, ...be(L, 2)]));
    r.ints.forEach((s) => str(s, 'value'));
    return out;
  }
  function encThriftBin(r) {
    const out = [];
    const sBytes = (s, k) => { const b = utf8(s); out.push(S('len', 'len ' + b.length, be(b.length, 4)), S(k, q(s), b)); };
    out.push(S('type', 'string · tag 1', [11, 0, 1])); sBytes(r.name, 'value');
    if (r.fav !== null) out.push(S('type', 'i64 · tag 2', [10, 0, 2]), S('value', String(r.fav), be(r.fav, 8)));
    out.push(S('type', 'list · tag 3', [15, 0, 3]), S('len', 'of string · ' + r.ints.length + ' items', [11, ...be(r.ints.length, 4)]));
    r.ints.forEach((s) => sBytes(s, 'value'));
    out.push(S('misc', 'stop', [0]));
    return out;
  }
  function encThriftCompact(r) {
    const out = []; let prev = 0;
    const hdr = (id, type, cap) => { const d = id - prev; prev = id; out.push(S('type', cap, d >= 1 && d <= 15 ? [(d << 4) | type] : [type, ...zvar(id)])); };
    const sBytes = (s, k) => { const b = utf8(s); out.push(S('len', 'len ' + b.length, varint(b.length)), S(k, q(s), b)); };
    hdr(1, 8, 'tag 1 · string'); sBytes(r.name, 'value');
    if (r.fav !== null) { hdr(2, 6, 'tag 2 · i64'); out.push(S('value', String(r.fav), zvar(r.fav))); }
    hdr(3, 9, 'tag 3 · list');
    const L = r.ints.length;
    out.push(S('len', L + ' × string', L < 15 ? [(L << 4) | 8] : [0xf8, ...varint(L)]));
    r.ints.forEach((s) => sBytes(s, 'value'));
    out.push(S('misc', 'stop', [0]));
    return out;
  }
  function encProto(r) {
    const out = [];
    const sField = (tag, s) => { const b = utf8(s); out.push(S('type', 'tag ' + tag + ' · string', varint((tag << 3) | 2)), S('len', 'len ' + b.length, varint(b.length)), S('value', q(s), b)); };
    sField(1, r.name);
    if (r.fav !== null) out.push(S('type', 'tag 2 · varint', varint((2 << 3) | 0)), S('value', String(r.fav), varint(r.fav)));
    r.ints.forEach((s) => sField(3, s));
    return out;
  }
  function encAvro(r) {
    const out = [];
    const str = (s) => { const b = utf8(s); out.push(S('len', 'len ' + b.length, zvar(b.length)), S('value', q(s), b)); };
    str(r.name);
    if (r.fav === null) out.push(S('type', 'union → null', zvar(0)));
    else out.push(S('type', 'union → long', zvar(1)), S('value', String(r.fav), zvar(r.fav)));
    if (r.ints.length) { out.push(S('len', r.ints.length + ' items', zvar(r.ints.length))); r.ints.forEach(str); }
    out.push(S('misc', r.ints.length ? 'end of array' : 'empty array', [0]));
    return out;
  }

  const FORMATS = [
    { id: 'json', name: 'JSON', color: 'gray', enc: (r) => encJSON(r, false) },
    { id: 'msgpack', name: 'MessagePack', color: 'amber', enc: encMsgPack },
    { id: 'thriftb', name: 'Thrift BinaryProtocol', color: 'purple', enc: encThriftBin },
    { id: 'thriftc', name: 'Thrift CompactProtocol', color: 'purple', enc: encThriftCompact },
    { id: 'proto', name: 'Protocol Buffers', color: 'blue', enc: encProto },
    { id: 'avro', name: 'Avro', color: 'green', enc: encAvro }
  ];
  const total = (segs) => segs.reduce((a, s) => a + s.b.length, 0);
  const BOOK = { json: 81, msgpack: 66, thriftb: 59, thriftc: 34, proto: 33, avro: 32 };

  DDIA.widget('encoding-sizes', {
    title: 'Encoding formats: how many bytes?',
    mount(root, ctx) {
      const ui = ctx.ui;
      let sel = 'proto';
      const tName = ui.text('userName', 'Martin', () => render());
      const tFav = ui.text('favoriteNumber', '1337', () => render());
      const tInts = ui.text('interests (comma-separated)', 'daydreaming, hacking', () => render());
      tName.el.querySelector('input').style.width = '110px'; tName.el.querySelector('input').maxLength = 60;
      tFav.el.querySelector('input').style.width = '120px';
      tInts.el.querySelector('input').style.width = '170px'; tInts.el.querySelector('input').maxLength = 160;
      const reset = ui.button('Reset', () => { tName.set('Martin'); tFav.set('1337'); tInts.set('daydreaming, hacking'); sel = 'proto'; render(); });
      const pill = el('span', { class: 'w-pill green', text: "✓ the book's record", style: { display: 'none' } });
      const chart = ui.canvas(720, 6 * 30 + 4);
      const stripBox = el('div');
      const out = ui.out('');

      root.appendChild(el('div', { class: 'w-note', style: { marginBottom: '8px' }, html: DDIA.inline('Edit the record and watch every format re-encode it **byte by byte**. Click a bar to inspect its bytes. Try an empty favoriteNumber, `5`, or a name like `Zoë` (UTF-8 multi-byte).') }));
      root.appendChild(ui.row(tName.el, tFav.el, tInts.el, reset, pill));
      root.appendChild(ui.stage(chart));
      root.appendChild(stripBox);
      root.appendChild(out.el);

      function parse() {
        const warns = []; let fav = null;
        const fs = tFav.get().trim();
        if (fs !== '') {
          if (/^[+-]?\d+$/.test(fs)) {
            fav = BigInt(fs); const hi = 2n ** 63n - 1n, lo = -(2n ** 63n);
            if (fav > hi) { fav = hi; warns.push('favoriteNumber clamped to the int64 range'); }
            if (fav < lo) { fav = lo; warns.push('favoriteNumber clamped to the int64 range'); }
          } else warns.push('favoriteNumber must be an integer, so it is treated as unset (null)');
        }
        const ints = tInts.get().split(',').map((s) => s.trim()).filter(Boolean).slice(0, 30);
        return { r: { name: tName.get(), fav, ints }, warns };
      }

      const WHY = {
        json: 'Text: every digit is a byte, and the field names, quotes, colons and braces are repeated in **every** record. No schema, human readable.',
        msgpack: (n) => `Same data model as JSON, so the field names still travel in every record: **${n.names} bytes of names** (+${n.hdrs} length bytes). Binary type markers only save a few bytes.`,
        thriftb: 'Field names are gone (replaced by 2-byte **field tags**), but every field still carries a 1-byte type, fixed 4-byte lengths and a fixed 8-byte `i64`.',
        thriftc: 'CompactProtocol packs **type + tag delta into one byte** and uses variable-length (zigzag) integers: 1337 takes 2 bytes instead of 8.',
        proto: 'One byte of `(tag << 3) | wire type` per field, then a varint length or value. A `repeated` field is just the same tag again; an unset field is simply absent.',
        avro: 'No tags, no types, no names: **just the values, in schema order**. It can only be decoded with the writer\'s schema. Strings are a zigzag-varint length + UTF-8 (6 is stored as `0c`). Even `null` needs a 1-byte union branch.'
      };

      function render() {
        const { r, warns } = parse();
        const enc = FORMATS.map((f) => ({ f, segs: f.enc(r) }));
        const sizes = {}; enc.forEach((e) => { sizes[e.f.id] = total(e.segs); });
        const isBook = r.name === 'Martin' && r.fav === 1337n && r.ints.join('|') === 'daydreaming|hacking';
        pill.style.display = isBook ? '' : 'none';
        // chart
        chart.replaceChildren();
        const max = Math.max(...Object.values(sizes)), rowH = 30, barX = 190, barW = 720 - barX - 150;
        enc.forEach(({ f }, i) => {
          const y = 6 + i * rowH, n = sizes[f.id], on = f.id === sel;
          const g = svg('g', { class: 'es-bar', 'data-fmt': f.id, 'data-bytes': n, style: { cursor: 'pointer' }, onclick: () => { sel = f.id; render(); } });
          g.appendChild(svg('rect', { x: 2, y: y - 3, width: 716, height: rowH - 2, rx: 7, style: { fill: on ? 'var(--accent-soft)' : 'transparent', stroke: on ? 'var(--accent)' : 'transparent' } }));
          g.appendChild(ui.t(12, y + 12, f.name, { class: on ? 'bold' : '' }));
          g.appendChild(svg('rect', { x: barX, y: y + 2, width: Math.max(3, (n / max) * barW), height: 20, rx: 4, style: { fill: `var(--c-${f.color}-line)`, stroke: `var(--c-${f.color})`, 'stroke-width': 1 } }));
          g.appendChild(ui.t(barX + Math.max(3, (n / max) * barW) + 8, y + 12, n + ' bytes', { class: 'bold mono' }));
          const pc = Math.round((n / sizes.json) * 100);
          g.appendChild(ui.t(708, y + 12, f.id === 'json' ? 'baseline' : pc + '% of JSON', { anchor: 'end', class: 'small', fill: 'var(--muted)' }));
          chart.appendChild(g);
        });
        // strip
        const cur = enc.find((e) => e.f.id === sel), segs = cur.segs;
        stripBox.replaceChildren(
          el('div', { style: { margin: '10px 0 6px', display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '6px 10px' } },
            el('b', { text: cur.f.name }), el('span', { class: 'w-pill ' + cur.f.color, text: sizes[sel] + ' bytes' }),
            ...Object.values(KIND).map(([c, l]) => el('span', { class: 'w-pill ' + c, text: l, style: { fontSize: '11px' } }))),
          strip(segs));
        // explanation
        const names = enc.find((e) => e.f.id === 'msgpack').segs.filter((s) => s.k === 'name');
        const why = typeof WHY[sel] === 'function' ? WHY[sel]({ names: names.reduce((a, s) => a + s.b.length, 0), hdrs: names.length }) : WHY[sel];
        const spaced = total(encJSON(r, true));
        let html = `**${cur.f.name}: ${sizes[sel]} bytes**` + (sel === 'json' ? '' : ` (${Math.round((1 - sizes[sel] / sizes.json) * 100)}% smaller than JSON)`) + '. ' + why;
        if (isBook) html += ` The book's numbers: JSON 81 (whitespace removed; ${spaced} with spaces), MessagePack 66, Thrift Binary 59, Thrift Compact 34, Protocol Buffers 33, Avro 32.`;
        if (warns.length) html += ' ' + warns.join('; ') + '.';
        out.set(DDIA.inline(html), warns.length ? 'warn' : isBook ? 'good' : '');
      }

      function strip(segs) {
        const wrap = el('div', { style: { display: 'flex', flexWrap: 'wrap', gap: '6px', alignItems: 'flex-start' } });
        segs.forEach((s) => {
          const c = KIND[s.k][0];
          wrap.appendChild(el('div', { class: 'es-seg', 'data-kind': s.k, style: { background: `var(--c-${c}-bg)`, border: `1px solid var(--c-${c}-line)`, borderRadius: '6px', padding: '3px 5px 4px', maxWidth: '100%' } },
            el('div', { style: { display: 'flex', flexWrap: 'wrap', gap: '4px', fontFamily: 'var(--mono)', fontSize: '12.5px', fontWeight: '700', color: `var(--c-${c})` } }, ...s.b.map((x) => el('span', { text: hex(x) }))),
            el('div', { style: { fontSize: '11px', color: 'var(--text-soft)', marginTop: '2px', maxWidth: Math.max(74, s.b.length * 22) + 'px', lineHeight: '1.25', overflowWrap: 'anywhere' }, text: s.c })));
        });
        return wrap;
      }
      render();
    }
  });
})();

/* =====================================================================
   compat — schema evolution: backward vs forward compatibility
   ===================================================================== */
(function () {
  const { el } = DDIA;
  const fld = (id, name, tag, type, req, aliases) => ({ id, name, tag, type, req, aliases: aliases || [] });
  const base = () => [fld('user', 'userName', 1, 'string', true), fld('fav', 'favoriteNumber', 2, 'int', false), fld('ints', 'interests', 3, 'string[]', false)];
  const CHANGES = {
    addOpt: { label: 'Add an optional field (has a default)', apply: (f) => f.concat(fld('email', 'email', 4, 'string', false)) },
    addReq: { label: 'Add a required field (no default)', apply: (f) => f.concat(fld('email', 'email', 4, 'string', true)) },
    rmOpt: { label: 'Remove an optional field (favoriteNumber)', apply: (f) => f.filter((x) => x.id !== 'fav') },
    rmReq: { label: 'Remove a required field (userName)', apply: (f) => f.filter((x) => x.id !== 'user') },
    rename: { label: 'Rename a field (userName → fullName)', apply: (f, o) => f.map((x) => (x.id === 'user' ? Object.assign({}, x, { name: 'fullName', aliases: o.alias ? ['userName'] : [] }) : x)) },
    widen: { label: 'Widen a type (favoriteNumber int32 → int64)', apply: (f) => f.map((x) => (x.id === 'fav' ? Object.assign({}, x, { type: 'long' }) : x)) },
    reuse: { label: 'Drop favoriteNumber, reuse its tag 2 for a new field `age`', apply: (f) => f.filter((x) => x.id !== 'fav').concat(fld('age', 'age', 2, 'int', false)) }
  };
  const sample = (f) => ({ user: 'Martin', fav: f.type === 'long' ? 5000000000 : 1337, ints: ['daydreaming', 'hacking'], email: 'martin@example.com', age: 34 })[f.id];
  const dflt = (f) => (f.type === 'string[]' ? [] : null);
  const wireOf = (type) => (type === 'int' || type === 'long' ? 'varint' : 'length-delimited');
  const show = (v) => (Array.isArray(v) ? '[' + v.map((x) => JSON.stringify(x)).join(', ') + ']' : v === null ? 'null' : JSON.stringify(v));

  const TY = { tag: { string: 'string', int: 'int32', long: 'int64', 'string[]': 'string' }, avro: { string: 'string', int: 'int', long: 'long', 'string[]': 'array<string>' } };
  function lineOf(f, fmt) {
    if (fmt === 'tag') return `${f.req ? 'required' : f.type === 'string[]' ? 'repeated' : 'optional'} ${TY.tag[f.type]} ${f.name} = ${f.tag};`;
    const t = TY.avro[f.type], al = f.aliases.length ? `  // alias: ${f.aliases.join(', ')}` : '';
    if (f.req) return `${t} ${f.name};${al}`;
    return (f.type === 'string[]' ? `${t} ${f.name} = [];` : `union { null, ${t} } ${f.name} = null;`) + al;
  }

  // ---- real (mini) decoders ----
  function encodeTagged(fields) {
    const e = [];
    fields.forEach((f) => { const v = sample(f); (f.type === 'string[]' ? v : [v]).forEach((x) => e.push({ tag: f.tag, wt: wireOf(f.type), id: f.id, name: f.name, type: f.type, v: x })); });
    return e;
  }
  function decodeTagged(reader, entries) {
    const rec = {}, notes = []; let status = 'ok';
    const worsen = (s) => { if (s === 'fail' || status === 'ok') status = s; };
    entries.forEach((e) => {
      const rf = reader.find((x) => x.tag === e.tag);
      if (!rf) { if (!notes.some((n) => n.key === 'u' + e.tag)) notes.push({ key: 'u' + e.tag, k: 'ok', t: `tag ${e.tag} (“${e.name}”) is unknown to the reader, so it is skipped (the type annotation says how many bytes to skip)` }); return; }
      if (wireOf(rf.type) !== e.wt) { notes.push({ k: 'bad', t: `tag ${e.tag}: data is ${e.wt} but the reader expects ${wireOf(rf.type)}: parse error` }); worsen('fail'); return; }
      let v = e.v, bad = false;
      if (rf.type === 'int' && e.type === 'long') {
        const t = Number(BigInt.asIntN(32, BigInt(v)));
        if (t !== v) { notes.push({ k: 'bad', t: `${v} does not fit in a 32-bit int: silently truncated to ${t}` }); worsen('corrupt'); v = t; bad = true; }
      } else if (rf.type === 'long' && e.type === 'int') notes.push({ k: 'ok', t: 'old 32-bit value is read into a 64-bit variable: the parser fills the missing bits with zeros' });
      if (rf.id !== e.id) { notes.push({ k: 'bad', t: `tag ${e.tag} meant “${e.name}” to the writer but means “${rf.name}” to the reader: the value ${show(v)} is silently misread` }); worsen('corrupt'); bad = true; }
      if (rf.type === 'string[]') (rec[rf.name] = rec[rf.name] || { v: [], bad }).v.push(v); else rec[rf.name] = { v, bad };
    });
    reader.forEach((rf) => {
      if (rec[rf.name]) return;
      if (rf.req) { notes.push({ k: 'bad', t: `required field “${rf.name}” (tag ${rf.tag}) is missing in the data: the check fails` }); worsen('fail'); }
      else { rec[rf.name] = { v: dflt(rf), def: true }; notes.push({ k: 'ok', t: `“${rf.name}” (tag ${rf.tag}) is absent: optional, so the default ${show(dflt(rf))} is used` }); }
    });
    return { status, notes, rec, order: reader.map((f) => f.name) };
  }
  function decodeAvro(writer, reader, values) {
    const rec = {}, notes = [], handled = new Set(); let status = 'ok';
    writer.forEach((w, i) => {
      const r = reader.find((x) => x.name === w.name || x.aliases.includes(w.name));
      if (r) handled.add(r.name);
      if (!r) { notes.push({ k: 'ok', t: `writer field “${w.name}” does not exist in the reader schema: ignored` }); return; }
      if (w.type === 'long' && r.type === 'int') { notes.push({ k: 'bad', t: `writer’s “${w.name}” is long but the reader’s “${r.name}” is int: schema resolution fails (can’t narrow)` }); status = 'fail'; return; }
      if (w.type === 'int' && r.type === 'long') notes.push({ k: 'ok', t: `“${w.name}”: int is promoted to long by schema resolution` });
      if (r.name !== w.name) notes.push({ k: 'ok', t: `writer’s “${w.name}” matched to reader’s “${r.name}” through its alias` });
      rec[r.name] = { v: values[i] };
    });
    reader.forEach((r) => {
      if (handled.has(r.name)) return;
      if (!r.req) { rec[r.name] = { v: dflt(r), def: true }; notes.push({ k: 'ok', t: `reader field “${r.name}” is not in the writer’s data: filled from its default ${show(dflt(r))}` }); }
      else { notes.push({ k: 'bad', t: `reader field “${r.name}” is not in the writer’s data and has no default: resolution fails` }); status = 'fail'; }
    });
    return { status, notes, rec, order: reader.map((f) => f.name) };
  }

  const WHY = {
    addOpt: { tag: 'New field = **new tag**, and it must be optional or have a default. Old code skips the unknown tag (forward ✓); new code fills the default for old records (backward ✓).', avro: 'You may only add a field **that has a default**. New reader + old data: the default fills the gap (backward ✓). Old reader + new data: the extra field is ignored (forward ✓).' },
    addReq: { tag: 'A new **required** field can never be present in data written before the change, so new code reading old data fails its required check. Every field added after the initial deployment must be optional or have a default.', avro: 'A field **without a default** breaks backward compatibility: the new reader finds nothing to fill it with. (Old readers simply ignore the new field.)' },
    rmOpt: { tag: 'You can only remove an **optional** field, and you must never reuse its tag. New code ignores the old tag (backward ✓); old code sees the field missing and uses its optional default (forward ✓).', avro: 'The field has a default, so removing it is safe both ways: old readers fall back to the default, new readers ignore the field in old data.' },
    rmReq: { tag: 'A **required** field can never be removed: old code still insists on it and fails on every record written by new code (forward ✗).', avro: 'Removing a field **without a default** breaks forward compatibility: old readers expect it and find nothing to substitute.' },
    rename: { tag: 'Encoded data never contains field names, only tags, so renaming is free in both directions. (Just keep the tag!)', avro: 'Avro matches fields **by name**. A reader-side `alias` lets a new reader match old data (backward ✓), but old readers have no idea what “fullName” is (forward ✗). Without the alias even backward breaks.' },
    widen: { tag: 'New code can read old 32-bit data by zero-filling. But old code reading a new 64-bit value into a 32-bit variable **truncates** it, with no error.', avro: 'Avro can promote int → long (backward ✓), but cannot narrow long → int, so an old int reader fails on new long data (forward ✗, though at least loudly).' },
    reuse: { tag: 'Never reuse a tag. Old records still carry tag 2 as “favoriteNumber”; the new schema reads those bytes as “age”, and vice versa. Types match, so **nothing fails; the data is just wrong**.', avro: 'Avro has no tags to reuse: fields are matched by name, so dropping a field and adding a different one (both with defaults) is safe in both directions.' }
  };

  DDIA.widget('compat', {
    title: 'Schema evolution: backward & forward compatibility',
    mount(root, ctx) {
      const ui = ctx.ui;
      let fmt = 'tag', change = 'addReq', alias = false;
      const selChange = ui.select('Schema change:', Object.keys(CHANGES).map((k) => ({ value: k, label: CHANGES[k].label.replace(/`/g, '') })), change, (v) => { change = v; render(); });
      const segFmt = ui.seg([{ value: 'tag', label: 'Protocol Buffers / Thrift' }, { value: 'avro', label: 'Avro' }], fmt, (v) => { fmt = v; render(); });
      const tgAlias = ui.toggle('reader schema has an alias for the old name', alias, (v) => { alias = v; render(); });
      const schemas = el('div', { class: 'w-grid', style: { gridTemplateColumns: 'repeat(auto-fit,minmax(270px,1fr))', marginBottom: '10px' } });
      const results = el('div', { class: 'w-grid', style: { gridTemplateColumns: 'repeat(auto-fit,minmax(300px,1fr))' } });
      const out = ui.out('');

      root.appendChild(el('div', { class: 'w-note', style: { marginBottom: '8px' }, html: DDIA.inline('Pick a schema change and an encoding. **Backward** = new code reads old data. **Forward** = old code reads new data. A rolling upgrade needs **both**.') }));
      const bReset = ui.button('Reset', () => { change = 'addReq'; fmt = 'tag'; alias = false; selChange.set(change); segFmt.set(fmt); tgAlias.set(false); render(); });
      root.appendChild(ui.row(selChange.el, segFmt.el, tgAlias.el, bReset));
      root.appendChild(schemas); root.appendChild(results); root.appendChild(out.el);

      const card = (color, ...kids) => el('div', { style: { border: `1px solid var(--c-${color}-line)`, background: 'var(--bg-soft)', borderRadius: '10px', padding: '9px 12px', minWidth: '0' } }, ...kids);
      const mono = { fontFamily: 'var(--mono)', fontSize: '12.5px', lineHeight: '1.6', overflowWrap: 'anywhere' };

      function schemaCard(title, fields, other, isNew) {
        const kids = fields.map((f) => {
          const o = other.find((x) => x.id === f.id), t = lineOf(f, fmt);
          const st = !o ? (isNew ? 'add' : 'del') : lineOf(o, fmt) !== t ? 'chg' : '';
          const c = { add: 'green', del: 'red', chg: 'amber' }[st];
          return el('div', { style: Object.assign({ padding: '0 6px', borderRadius: '4px', whiteSpace: 'pre-wrap' }, mono, c ? { background: `var(--c-${c}-bg)`, color: `var(--c-${c})` } : {}), text: (st === 'add' ? '+ ' : st === 'del' ? '− ' : st === 'chg' ? '~ ' : '  ') + t });
        });
        return card('gray', el('div', { style: { fontWeight: '700', fontSize: '13px', marginBottom: '4px' }, text: title }), ...kids);
      }
      function resultCard(title, sub, wire, res) {
        const color = res.status === 'ok' ? 'green' : 'red';
        const badge = res.status === 'ok' ? '✓ compatible' : res.status === 'corrupt' ? '✗ silent corruption' : '✗ breaks';
        const rec = res.order.filter((n) => res.rec[n]).map((n) => {
          const r = res.rec[n];
          return el('div', { style: Object.assign({ color: r.bad ? 'var(--c-red)' : r.def ? 'var(--muted)' : 'var(--text)' }, mono), text: `${n} = ${show(r.v)}${r.def ? '  (default)' : ''}${r.bad ? '  ← wrong!' : ''}` });
        });
        return card(color,
          el('div', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' } }, el('b', { text: title }), el('span', { class: 'w-pill ' + color, 'data-status': res.status, text: badge })),
          el('div', { class: 'w-note', text: sub }),
          el('div', { style: Object.assign({ margin: '6px 0', padding: '4px 8px', borderRadius: '6px', background: 'var(--code-bg)', border: '1px solid var(--border)' }, mono), text: 'on the wire: ' + wire }),
          ...res.notes.map((n) => el('div', { style: { fontSize: '13px', color: n.k === 'bad' ? 'var(--c-red)' : 'var(--text-soft)', display: 'flex', gap: '6px' } }, el('span', { text: n.k === 'bad' ? '✗' : '✓', style: { color: n.k === 'bad' ? 'var(--c-red)' : 'var(--c-green)', fontWeight: '700' } }), el('span', { text: n.t }))),
          res.status === 'fail' ? null : el('div', { style: { fontSize: '12px', color: 'var(--muted)', margin: '6px 0 2px' }, text: 'what the reader ends up with:' }),
          res.status === 'fail' ? el('div', { style: { fontSize: '12.5px', color: 'var(--c-red)', marginTop: '6px', fontWeight: '600' }, text: 'Decoding fails: the record cannot be read.' }) : el('div', {}, ...rec));
      }

      function render() {
        tgAlias.el.style.display = change === 'rename' && fmt === 'avro' ? '' : 'none';
        const v1 = base(), v2 = CHANGES[change].apply(base(), { alias });
        schemas.replaceChildren(schemaCard('Old schema (v1)', v1, v2, false), schemaCard('New schema (v2)', v2, v1, true));
        let bRes, fRes, bWire, fWire;
        if (fmt === 'tag') {
          const oldE = encodeTagged(v1), newE = encodeTagged(v2);
          bWire = oldE.map((e) => `${e.tag}:${show(e.v)}`).join('  '); fWire = newE.map((e) => `${e.tag}:${show(e.v)}`).join('  ');
          bRes = decodeTagged(v2, oldE); fRes = decodeTagged(v1, newE);
        } else {
          const oldV = v1.map(sample), newV = v2.map(sample);
          bWire = oldV.map(show).join(' · '); fWire = newV.map(show).join(' · ');
          bRes = decodeAvro(v1, v2, oldV); fRes = decodeAvro(v2, v1, newV);
        }
        const wnote = fmt === 'tag' ? ' (tag:value pairs)' : ' (values only, no tags or names)';
        results.replaceChildren(
          resultCard('Backward compatibility', 'NEW code reads data written by OLD code' + wnote, bWire, bRes),
          resultCard('Forward compatibility', 'OLD code reads data written by NEW code' + wnote, fWire, fRes));
        const ok = bRes.status === 'ok' && fRes.status === 'ok';
        const tag = (s) => (s.status === 'ok' ? '✓' : '✗');
        const head = ok ? '**Safe for rolling upgrades:** backward ✓ and forward ✓.' : `**Not safe:** backward ${tag(bRes)}, forward ${tag(fRes)}.` + (bRes.status === 'corrupt' || fRes.status === 'corrupt' ? ' Worse, it fails *silently*.' : '');
        out.set(DDIA.inline(head + ' ' + WHY[change][fmt]), ok ? 'good' : 'bad');
      }
      render();
    }
  });
})();

/* =====================================================================
   btree — B-tree pages, search path, page splits
   ===================================================================== */
(function () {
  const { el, svg } = DDIA;
  const CW = 30, PH = 32, PADX = 4, GAP = 10, LVL = 80, MAXW = 900, CAP = 40;

  // ---- pure B-tree logic (no DOM) ----
  function makeTree(max) {
    let seq = 0;
    const T = { max, mk: (keys, kids) => ({ id: ++seq, keys, kids: kids || [] }) };
    T.root = T.mk([]);
    return T;
  }
  const isLeaf = (n) => n.kids.length === 0;
  const slot = (n, key) => { let i = 0; while (i < n.keys.length && key > n.keys[i]) i++; return i; };
  function search(T, key) {
    const path = []; let n = T.root;
    for (;;) {
      const i = slot(n, key), hit = i < n.keys.length && n.keys[i] === key;
      path.push({ n, i, hit });
      if (hit) return { found: true, path };
      if (isLeaf(n)) return { found: false, path };
      n = n.kids[i];
    }
  }
  // insert; returns an event describing every page that was written and every split
  function insert(T, key) {
    const path = []; let n = T.root;
    while (!isLeaf(n)) { const i = slot(n, key); path.push({ n, i }); n = n.kids[i]; }
    const leaf = n; leaf.keys.splice(slot(leaf, key), 0, key);
    const ev = { leaf, splits: [], grew: false, written: new Set([leaf.id]), pivots: new Set(), fresh: new Set() };
    let cur = leaf;
    while (cur.keys.length > T.max) {
      const full = cur.keys.slice(), mid = cur.keys.length >> 1, median = cur.keys[mid];
      const right = T.mk(cur.keys.splice(mid + 1), cur.kids.length ? cur.kids.splice(mid + 1) : []);
      cur.keys.pop();
      const sp = { full, left: cur, right, median, wasLeaf: isLeaf(right), parent: null };
      ev.pivots.add(median); ev.fresh.add(right.id); ev.written.add(cur.id).add(right.id);
      if (!path.length) {
        T.root = T.mk([median], [cur, right]); ev.grew = true; sp.parent = T.root; sp.newRoot = true;
        ev.written.add(T.root.id); ev.fresh.add(T.root.id); ev.splits.push(sp); break;
      }
      const p = path.pop();
      p.n.keys.splice(p.i, 0, median); p.n.kids.splice(p.i + 1, 0, right);
      sp.parent = p.n; ev.written.add(p.n.id); ev.splits.push(sp);
      cur = p.n;
    }
    return ev;
  }
  const stats = (T) => {
    let pages = 0, keys = 0; const depths = new Set();
    (function w(n, d) { pages++; keys += n.keys.length; if (isLeaf(n)) depths.add(d); else n.kids.forEach((k) => w(k, d + 1)); })(T.root, 1);
    return { pages, keys, height: Math.max(...depths), balanced: depths.size === 1 };
  };
  const fmt = (n) => '[' + n.keys.join(' | ') + ']';
  const pg = (n) => `page ${fmt(n)}`;

  function layout(T) {
    const pos = new Map(); let cursor = 0, levels = 1;
    (function walk(n, d) {
      levels = Math.max(levels, d + 1);
      const w = Math.max(1, n.keys.length) * CW + 2 * PADX;
      if (isLeaf(n)) { pos.set(n, { x: cursor, w, d }); cursor += w + GAP; return; }
      n.kids.forEach((k) => walk(k, d + 1));
      const a = pos.get(n.kids[0]), b = pos.get(n.kids[n.kids.length - 1]);
      pos.set(n, { x: (a.x + a.w / 2 + b.x + b.w / 2) / 2 - w / 2, w, d });
    })(T.root, 0);
    return { pos, width: cursor - GAP, levels };
  }

  DDIA.widget('btree', {
    title: 'B-tree: pages, splits and search',
    mount(root, ctx) {
      const ui = ctx.ui;
      const SEED = [40, 20, 60, 10, 30, 50, 70, 5, 15, 25, 35, 45, 55, 65];
      let max = 3, T, keys, wal, hl = { pages: new Map(), key: null, pivots: new Set(), path: null }, run = 0, timer = null;

      const segMax = ui.seg([{ value: 3, label: '3 keys / page' }, { value: 4, label: '4 keys / page' }], 3, (v) => { max = v; build(keys.slice(), true); });
      const tKey = ui.text('key', '', () => {});
      const inp = tKey.el.querySelector('input'); inp.style.width = '64px'; inp.maxLength = 3; inp.placeholder = '1-999'; inp.setAttribute('inputmode', 'numeric');
      const bIns = ui.button('Insert', () => doInsert(readKey()), 'primary');
      const bRnd = ui.button('Insert random', () => doInsert(randomKey()));
      const bSea = ui.button('Search', () => doSearch(readKey()));
      const bReset = ui.button('Reset', () => { max = segMax.get(); build(SEED.slice(), false); });
      inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') doInsert(readKey()); });
      const canvas = ui.canvas(720, 2 * LVL + 20);
      const pills = el('div', { style: { display: 'flex', flexWrap: 'wrap', gap: '6px', margin: '8px 0 0' } });
      const walEl = el('div', { class: 'w-note', style: { marginTop: '8px', fontFamily: 'var(--mono)', fontSize: '12px' } });
      const out = ui.out('');

      root.appendChild(el('div', { class: 'w-note', style: { marginBottom: '8px' }, html: DDIA.inline('Insert keys and watch a full page **split in two**, pushing its middle key up. Then **search** to see the root-to-leaf path: one page read per level.') }));
      root.appendChild(ui.row(segMax.el, tKey.el, bIns, bRnd, bSea, bReset));
      root.appendChild(ui.stage(canvas)); root.appendChild(pills); root.appendChild(walEl); root.appendChild(out.el);

      function readKey() { const v = inp.value.trim(); return /^\d{1,3}$/.test(v) && +v > 0 ? +v : null; }
      function randomKey() { for (let i = 0; i < 300; i++) { const k = 1 + Math.floor(Math.random() * 99); if (!keys.includes(k)) return k; } return null; }
      function cancel() { run++; if (timer) clearTimeout(timer); timer = null; }

      function build(list, quiet) {
        cancel(); let dropped = 0;
        for (;;) {
          T = makeTree(max); keys = []; wal = [];
          list.forEach((k) => { insert(T, k); keys.push(k); wal.push('+' + k); });
          if (layout(T).width <= MAXW || list.length < 2) break;
          list.pop(); dropped++;
        }
        hl = { pages: new Map(), key: null, pivots: new Set(), path: null };
        render();
        const s = stats(T);
        out.set(DDIA.inline(quiet ? `Rebuilt with **max ${max} keys per page** (a page can hold up to ${max + 1} child pointers): the same ${keys.length} keys give a tree of height ${s.height}. Real pages hold hundreds of keys.` + (dropped ? ` (${dropped} of the latest keys were dropped to fit the canvas.)` : '') : `A tree with ${keys.length} keys: height ${s.height}, ${s.pages} pages. Every page holds at most ${max} keys, so a full page must split. Try inserting **${max === 3 ? 27 : 62}**: it lands in a full leaf. Then search for it.`));
      }

      function doInsert(k) {
        cancel();
        if (k === null) { out.set(DDIA.inline('Enter a whole number from **1 to 999** (or press *Insert random*).'), 'warn'); return; }
        if (keys.includes(k)) { out.set(DDIA.inline(`Key **${k}** is already in the tree: in a real index this would update its value in the leaf page (one page rewrite), not add a key.`), 'warn'); return; }
        if (keys.length >= CAP) { out.set(DDIA.inline('This demo holds at most ' + CAP + ' keys. Press *Reset*.'), 'warn'); return; }
        const ev = insert(T, k); keys.push(k);
        if (layout(T).width > MAXW) { keys.pop(); const list = keys.slice(); hl = { pages: new Map(), key: null, pivots: new Set(), path: null }; T = makeTree(max); keys = []; list.forEach((x) => { insert(T, x); keys.push(x); }); out.set(DDIA.inline('The canvas is full: the tree is too wide to draw legibly. Press *Reset* to start over.'), 'warn'); render(); return; }
        wal.push('+' + k);
        const pages = new Map(); ev.written.forEach((id) => pages.set(id, 'amber'));
        hl = { pages, key: k, pivots: ev.pivots, path: null };
        render();
        inp.value = '';
        if (!ev.splits.length) {
          out.set(DDIA.inline(`Key **${k}** goes into leaf ${pg(ev.leaf)}. It had free space, so **only that one page is rewritten** (after a WAL record). No split.`), 'good');
          return;
        }
        const parts = ev.splits.map((s, i) => {
          const where = s.newRoot ? 'the **root** overflowed' : s.wasLeaf ? 'the leaf was full, so it overflows' : 'the parent overflowed too';
          return `${i ? 'Then ' : ''}${where}: [${s.full.join(' | ')}] splits into [${s.left.keys.join(' | ')}] and [${s.right.keys.join(' | ')}], and the middle key **${s.median}** is pushed up into ${s.newRoot ? 'a **new root**' : 'the parent page ' + fmt(s.parent)}.`;
        });
        const s = stats(T);
        out.set(DDIA.inline(`Inserting **${k}**: ` + parts.join(' ') + (ev.grew ? ` The root split, so the **tree grew one level** (now height ${s.height}); all leaves are still at the same depth.` : ` Pages written: ${ev.written.size} (vs 1 without a split), which is why the WAL must record it first.`)), 'warn');
      }

      function doSearch(k) {
        cancel();
        if (k === null) { out.set(DDIA.inline('Enter a key from 1 to 999 to search for.'), 'warn'); return; }
        const r = search(T, k), id = ++run; let step = 0;
        const tick = () => {
          if (id !== run) return;
          const p = r.path[step], last = step === r.path.length - 1;
          const pages = new Map(); r.path.slice(0, step + 1).forEach((q) => pages.set(q.n.id, 'amber'));
          if (last) pages.set(p.n.id, r.found ? 'green' : 'red');
          hl = { pages, key: last && r.found ? k : null, pivots: new Set(), path: r.path.slice(0, step) };
          render();
          const n = p.n, cmp = p.hit ? `found **${k}** in this page` : n.keys.length === 0 ? 'empty page' : p.i === 0 ? `${k} < ${n.keys[0]}` : p.i === n.keys.length ? `${k} > ${n.keys[n.keys.length - 1]}` : `${n.keys[p.i - 1]} < ${k} < ${n.keys[p.i]}`;
          if (!last) {
            out.set(DDIA.inline(`Read ${pg(n)} (disk read #${step + 1}): ${cmp}, so follow child pointer #${p.i + 1}.`));
            step++; timer = ctx.timeout(tick, 550);
          } else if (r.found) {
            out.set(DDIA.inline(`Read ${pg(n)} (disk read #${step + 1}): ${cmp}. **Found ${k} after reading ${r.path.length} page${r.path.length > 1 ? 's' : ''}**, one per level. A tree with n keys has depth O(log n); real pages have hundreds of children, so 3-4 levels hold terabytes.`), 'good');
          } else {
            out.set(DDIA.inline(`Read leaf ${pg(n)} (disk read #${step + 1}): ${cmp}, and a leaf has no children. **${k} is not in the tree** (${r.path.length} page reads to find out).`), 'bad');
          }
        };
        tick();
      }

      function render() {
        const L = layout(T), W = Math.max(720, L.width + 24), H = Math.max(2, L.levels) * LVL + 20, ox = (W - L.width) / 2;
        canvas.setAttribute('viewBox', `0 0 ${W} ${H}`); canvas.style.maxWidth = W + 'px';
        canvas.replaceChildren();
        const edges = svg('g'), pagesG = svg('g'); canvas.append(edges, pagesG);
        (function draw(n) {
          const p = L.pos.get(n), x = ox + p.x, y = 10 + p.d * LVL, st = hl.pages.get(n.id);
          const g = svg('g', { 'data-page': n.id });
          g.appendChild(svg('rect', { x, y, width: p.w, height: PH, rx: 6, class: st ? 'f-' + st : 'f-blue', 'stroke-width': st ? 2 : 1 }));
          n.keys.forEach((k, i) => {
            const cx = x + PADX + i * CW;
            if (i) g.appendChild(svg('line', { x1: cx, y1: y + 4, x2: cx, y2: y + PH - 4, style: { stroke: 'var(--border-strong)' } }));
            const mark = k === hl.key ? 'green' : hl.pivots.has(k) ? 'purple' : null;
            if (mark) g.appendChild(svg('rect', { x: cx + 1, y: y + 2, width: CW - 2, height: PH - 4, rx: 4, class: 'f-' + mark }));
            g.appendChild(ui.t(cx + CW / 2, y + PH / 2 + 1, k, { anchor: 'middle', class: 'bold' })).style.fontSize = '13.5px';
          });
          if (!isLeaf(n)) n.kids.forEach((c, i) => {
            const cp = L.pos.get(c), bx = x + PADX + i * CW, cx = ox + cp.x + cp.w / 2, cy = 10 + cp.d * LVL;
            const on = !!(hl.path && hl.path.some((q) => q.n === n && q.i === i));
            edges.appendChild(svg('line', { x1: bx, y1: y + PH, x2: cx, y2: cy, class: on ? 's-amber' : 's-gray', 'stroke-width': on ? 2.4 : 1.2 }));
            g.appendChild(svg('circle', { cx: bx, cy: y + PH, r: 2.6, class: on ? 'f-amber' : 'f-plain' }));
            draw(c);
          });
          pagesG.appendChild(g);
        })(T.root);
        if (!keys.length) canvas.appendChild(ui.t(W / 2, H / 2, 'empty tree', { anchor: 'middle' }));
        const s = stats(T);
        pills.replaceChildren(
          el('span', { class: 'w-pill blue', text: 'height ' + s.height + (s.height > 1 ? ' levels' : ' level') }),
          el('span', { class: 'w-pill', text: s.pages + ' page' + (s.pages > 1 ? 's' : '') }),
          el('span', { class: 'w-pill', text: s.keys + ' keys' }),
          el('span', { class: 'w-pill ' + (s.balanced ? 'green' : 'red'), text: s.balanced ? 'all leaves at depth ' + s.height + ' (balanced)' : 'unbalanced!' }),
          el('span', { class: 'w-pill gray', text: 'max ' + max + ' keys → up to ' + (max + 1) + ' children / page' }));
        walEl.textContent = 'WAL (append-only, written BEFORE the pages): ' + (wal.length > 10 ? '… ' : '') + wal.slice(-10).join('  ');
      }
      build(SEED.slice(), false);
    }
  });
})();

/* =====================================================================
   columnar — row store vs column store, bitmap + run-length compression
   ===================================================================== */
(function () {
  const { el, svg } = DDIA;
  const COLS = ['sale_id', 'date_key', 'product_sk', 'store_sk', 'quantity', 'net_price'];
  const ROWS = [
    [1, 140102, 69, 4, 1, 14.99], [2, 140102, 31, 2, 1, 2.49], [3, 140102, 69, 5, 3, 14.99], [4, 140102, 74, 3, 5, 0.99],
    [5, 140102, 31, 3, 3, 2.49], [6, 140102, 30, 4, 6, 3.99], [7, 140103, 31, 3, 2, 2.49], [8, 140103, 29, 1, 1, 1.49],
    [9, 140103, 69, 5, 1, 14.99], [10, 140103, 30, 4, 2, 3.99], [11, 140103, 31, 1, 4, 2.49], [12, 140103, 68, 5, 1, 9.49]
  ];
  const ci = (n) => COLS.indexOf(n);
  const QUERIES = {
    sum31: { sql: 'SELECT SUM(quantity) FROM fact_sales WHERE product_sk = 31', cols: ['product_sk', 'quantity'], filter: (r) => r[ci('product_sk')] === 31, agg: (rs) => 'SUM(quantity) = ' + rs.reduce((a, r) => a + r[ci('quantity')], 0) },
    sum31s3: { sql: 'SELECT SUM(quantity) FROM fact_sales WHERE product_sk = 31 AND store_sk = 3', cols: ['product_sk', 'store_sk', 'quantity'], filter: (r) => r[ci('product_sk')] === 31 && r[ci('store_sk')] === 3, agg: (rs) => 'SUM(quantity) = ' + rs.reduce((a, r) => a + r[ci('quantity')], 0) },
    avg: { sql: 'SELECT AVG(net_price) FROM fact_sales', cols: ['net_price'], filter: () => true, agg: (rs) => 'AVG(net_price) = ' + (rs.reduce((a, r) => a + r[ci('net_price')], 0) / rs.length).toFixed(2), noMark: true },
    point: { sql: 'SELECT * FROM fact_sales WHERE sale_id = 7', cols: COLS, filter: (r) => r[0] === 7, agg: (rs) => 'returns 1 row: ' + rs.map((r) => '(' + r.join(', ') + ')').join(''), point: true }
  };
  // bitmap -> run lengths, starting with a run of zeros; the trailing run of zeros is implied (as in the book)
  function rle(bits) {
    const runs = []; let cur = 0, n = 0;
    bits.forEach((b) => { if (b === cur) n++; else { runs.push(n); cur = b; n = 1; } });
    if (cur === 1) runs.push(n);
    return runs;
  }

  DDIA.widget('columnar', {
    title: 'Row store vs column store',
    mount(root, ctx) {
      const ui = ctx.ui;
      let layoutMode = 'col', qid = 'sum31', sorted = false, tab = 'layout', cname = 'product_sk', picked = new Set();
      const segTab = ui.seg([{ value: 'layout', label: 'Layout & queries' }, { value: 'compress', label: 'Compression' }], tab, (v) => { tab = v; render(); });
      const segLay = ui.seg([{ value: 'row', label: 'Row store' }, { value: 'col', label: 'Column store' }], layoutMode, (v) => { layoutMode = v; render(); });
      const selQ = ui.select('Query:', [{ value: 'sum31', label: 'SUM(quantity) WHERE product_sk = 31' }, { value: 'sum31s3', label: '… WHERE product_sk = 31 AND store_sk = 3' }, { value: 'avg', label: 'AVG(net_price)' }, { value: 'point', label: 'SELECT * WHERE sale_id = 7' }], qid, (v) => { qid = v; render(); });
      const segCol = ui.seg(['product_sk', 'store_sk', 'quantity'], cname, (v) => { cname = v; picked = new Set(); render(); });
      const tgSort = ui.toggle('rows sorted by product_sk', sorted, (v) => { sorted = v; picked = new Set(); render(); });
      const bReset = ui.button('Reset', () => { tab = 'layout'; layoutMode = 'col'; qid = 'sum31'; sorted = false; cname = 'product_sk'; picked = new Set(); segTab.set(tab); segLay.set(layoutMode); selQ.set(qid); tgSort.set(false); segCol.set(cname); render(); });
      const rowA = ui.row(segTab.el, tgSort.el, bReset);
      const rowB = ui.row(segLay.el, selQ.el);
      const rowC = ui.row(el('span', { class: 'w-note', text: 'Column to encode:' }), segCol.el, el('span', { class: 'w-note', text: 'click a bitmap to OR it in' }));
      const sqlEl = el('div', { style: { fontFamily: 'var(--mono)', fontSize: '12.5px', background: 'var(--code-bg)', border: '1px solid var(--border)', borderRadius: '8px', padding: '6px 10px', marginBottom: '8px', overflowWrap: 'anywhere' } });
      const canvas = ui.canvas(720, 300);
      const pills = el('div', { style: { display: 'flex', flexWrap: 'wrap', gap: '6px', margin: '8px 0 0' } });
      const out = ui.out('');

      root.appendChild(el('div', { class: 'w-note', style: { marginBottom: '8px' }, html: DDIA.inline('A data-warehouse fact table. Pick a **query** and a **storage layout**: green cells are what the query needs, amber cells are loaded for nothing, grey cells are never read.') }));
      root.append(rowA, rowB, rowC, sqlEl, ui.stage(canvas), pills, out.el);

      const rows = () => (sorted ? ROWS.slice().sort((a, b) => a[2] - b[2] || a[0] - b[0]) : ROWS);

      function drawLayout() {
        const data = rows(), N = data.length, C = COLS.length, q = QUERIES[qid];
        const x0 = 20, cw = 104, y0 = 52, rh = 22, H = y0 + N * rh + 16;
        canvas.setAttribute('viewBox', `0 0 720 ${H}`); canvas.replaceChildren();
        const isCol = layoutMode === 'col';
        canvas.appendChild(ui.t(x0, 12, isCol ? 'COLUMN STORE: one file per column, every file in the same row order' : 'ROW STORE: one file, each row stored contiguously, rows back to back', { class: 'bold small', fill: 'var(--muted)' }));
        const used = new Set(q.cols.map(ci));
        COLS.forEach((c, j) => canvas.appendChild(ui.t(x0 + j * cw + cw / 2 - 2, 34, c, { anchor: 'middle', class: 'bold small mono', fill: used.has(j) ? 'var(--c-green)' : 'var(--muted)' })));
        // physical grouping boxes
        if (isCol) COLS.forEach((c, j) => canvas.appendChild(svg('rect', { x: x0 + j * cw - 2, y: y0 - 4, width: cw, height: N * rh + 4, rx: 7, fill: 'none', style: { stroke: used.has(j) || q.point ? 'var(--c-green-line)' : 'var(--border-strong)' }, 'stroke-dasharray': '4 3' })));
        else data.forEach((r, i) => canvas.appendChild(svg('rect', { x: x0 - 2, y: y0 + i * rh - 3, width: C * cw, height: rh - 1, rx: 6, fill: 'none', style: { stroke: 'var(--border-strong)' } })));
        let read = 0, needed = 0;
        data.forEach((r, i) => {
          const match = q.filter(r), isPt = q.point && match;
          const rowRead = isCol ? false : q.point ? match : true;
          COLS.forEach((c, j) => {
            const colRead = isCol ? (q.point ? match : used.has(j)) : rowRead;
            const need = used.has(j) && (q.point ? match : true);
            if (colRead) read++; if (need && colRead) needed++;
            const cls = need ? 'f-green' : colRead ? 'f-amber' : 'f-plain';
            const v = j === 5 ? r[j].toFixed(2) : r[j];
            canvas.appendChild(svg('rect', { x: x0 + j * cw + 2, y: y0 + i * rh - 1, width: cw - 6, height: rh - 5, rx: 4, class: cls, style: colRead ? {} : { opacity: '.5' } }));
            canvas.appendChild(ui.t(x0 + j * cw + cw / 2 - 1, y0 + i * rh + 7, v, { anchor: 'middle', class: 'small mono', fill: colRead ? '' : 'var(--muted)' }));
          });
          if (!q.noMark && match && !isPt) canvas.appendChild(ui.t(x0 + C * cw + 8, y0 + i * rh + 7, '✓', { class: 'bold', fill: 'var(--c-green)' }));
          if (isPt) canvas.appendChild(ui.t(x0 + C * cw + 8, y0 + i * rh + 7, '← 1 row', { class: 'bold small', fill: 'var(--c-green)' }));
        });
        return { N, C, read, needed, q, used };
      }

      function layoutText(st) {
        const total = st.N * st.C, pct = Math.round((st.read / total) * 100), q = st.q;
        const wide = q.cols.length; // % of a 100-column table
        const result = q.agg(rows().filter(q.filter));
        let places, html, kind;
        if (q.point) {
          places = layoutMode === 'row' ? 1 : st.C;
          if (layoutMode === 'row') { html = `**Row store:** an index finds the row, then **one contiguous read** returns all ${st.C} values together. Point lookups of whole rows (OLTP) are exactly what row stores are built for.`; kind = 'good'; }
          else { html = `**Column store:** the 7th value must be fetched from **${st.C} different column files**, ${st.C} separate reads, and then stitched together. Reassembling whole rows is the column store's weak spot.`; kind = 'warn'; }
        } else if (layoutMode === 'row') {
          places = 1;
          html = `**Row store:** to use ${q.cols.length} column${q.cols.length > 1 ? 's' : ''}, every row is loaded **in full**: ${st.read} cells read, only ${st.needed} used (${100 - Math.round((st.needed / st.read) * 100)}% thrown away). With a real 100-column fact table that waste is ~${100 - wide}%.`; kind = 'bad';
        } else {
          places = q.cols.length;
          html = `**Column store:** only the ${q.cols.length} needed column file${q.cols.length > 1 ? 's are' : ' is'} read, and the other ${st.C - q.cols.length} are never touched: **${pct}% of the data**. With a real 100-column fact table it would be ~${wide}%.`; kind = 'good';
        }
        return { places, html: html + ` Result: \`${result}\`.`, kind, pct };
      }

      function drawCompress() {
        const d = rows(), N = d.length, j = ci(cname), vals = d.map((r) => r[j]);
        const distinct = [...new Set(vals)].sort((a, b) => a - b);
        const bx = 160, bw = 24, rx = bx + N * bw + 16, y0 = 60, rh = 30, H = y0 + distinct.length * rh + 42;
        canvas.setAttribute('viewBox', `0 0 720 ${H}`); canvas.replaceChildren();
        canvas.appendChild(ui.t(10, 14, `column ${cname} (${N} values, ${distinct.length} distinct)`, { class: 'bold small', fill: 'var(--muted)' }));
        canvas.appendChild(ui.t(rx, 14, 'run-length encoded (zeros, ones, zeros…)', { class: 'bold small', fill: 'var(--muted)' }));
        canvas.appendChild(ui.t(10, 38, 'row order →', { class: 'small', fill: 'var(--muted)' }));
        vals.forEach((v, i) => {
          canvas.appendChild(svg('rect', { x: bx + i * bw + 1, y: 28, width: bw - 2, height: 20, rx: 4, class: 'f-gray' }));
          canvas.appendChild(ui.t(bx + i * bw + bw / 2, 38, v, { anchor: 'middle', class: 'small mono' }));
        });
        let runsTotal = 0;
        const sel = [];
        distinct.forEach((v, k) => {
          const y = y0 + k * rh, bits = vals.map((x) => (x === v ? 1 : 0)), on = picked.has(v), runs = rle(bits);
          runsTotal += runs.length; if (on) sel.push(bits);
          const g = svg('g', { 'data-bitmap': v, style: { cursor: 'pointer' }, onclick: () => { if (picked.has(v)) picked.delete(v); else picked.add(v); render(); } });
          g.appendChild(svg('rect', { x: 2, y: y - 3, width: 716, height: rh - 2, rx: 6, style: { fill: on ? 'var(--accent-soft)' : 'transparent', stroke: on ? 'var(--accent)' : 'transparent' } }));
          g.appendChild(ui.t(10, y + 12, `${cname} = ${v}`, { class: 'bold mono small' }));
          bits.forEach((b, i) => {
            g.appendChild(svg('rect', { x: bx + i * bw + 1, y: y + 2, width: bw - 2, height: 20, rx: 4, class: b ? 'f-blue' : 'f-plain', style: b ? {} : { opacity: '.6' } }));
            g.appendChild(ui.t(bx + i * bw + bw / 2, y + 12, b, { anchor: 'middle', class: 'small mono', fill: b ? '' : 'var(--muted)' }));
          });
          g.appendChild(ui.t(rx, y + 12, runs.join(', '), { class: 'bold mono small', fill: 'var(--c-purple)' }));
          canvas.appendChild(g);
        });
        const yR = y0 + distinct.length * rh + 8;
        if (sel.length) {
          const orb = vals.map((_, i) => (sel.some((b) => b[i]) ? 1 : 0));
          canvas.appendChild(ui.t(10, yR + 12, `OR of ${sel.length} bitmap${sel.length > 1 ? 's' : ''}`, { class: 'bold small', fill: 'var(--c-green)' }));
          orb.forEach((b, i) => {
            canvas.appendChild(svg('rect', { x: bx + i * bw + 1, y: yR + 2, width: bw - 2, height: 20, rx: 4, class: b ? 'f-green' : 'f-plain', style: b ? {} : { opacity: '.6' } }));
            canvas.appendChild(ui.t(bx + i * bw + bw / 2, yR + 12, b, { anchor: 'middle', class: 'small mono', fill: b ? '' : 'var(--muted)' }));
          });
          canvas.appendChild(ui.t(rx, yR + 12, `${orb.filter(Boolean).length} matching row${orb.filter(Boolean).length === 1 ? '' : 's'}`, { class: 'bold small', fill: 'var(--c-green)' }));
        } else canvas.appendChild(ui.t(10, yR + 12, 'Click one or more bitmaps above to combine them with a bitwise OR.', { class: 'small', fill: 'var(--muted)' }));
        return { N, distinct, runsTotal, vals, sel };
      }
      function runsFor(sortedFlag) {
        const d = sortedFlag ? ROWS.slice().sort((a, b) => a[2] - b[2] || a[0] - b[0]) : ROWS, j = ci(cname), vals = d.map((r) => r[j]);
        return [...new Set(vals)].reduce((a, v) => a + rle(vals.map((x) => (x === v ? 1 : 0))).length, 0);
      }

      function render() {
        const showL = tab === 'layout';
        rowB.style.display = showL ? '' : 'none'; rowC.style.display = showL ? 'none' : ''; sqlEl.style.display = showL ? '' : 'none';
        if (showL) {
          const st = drawLayout(), t = layoutText(st), total = st.N * st.C;
          sqlEl.textContent = st.q.sql;
          pills.replaceChildren(
            el('span', { class: 'w-pill ' + (t.pct > 50 ? 'red' : 'green'), text: `data read: ${st.read} of ${total} cells (${t.pct}%)` }),
            el('span', { class: 'w-pill', text: `useful: ${st.needed}` }),
            el('span', { class: 'w-pill ' + (t.places > 2 ? 'amber' : 'gray'), text: layoutMode === 'row' ? '1 contiguous region' : `${t.places} separate file${t.places > 1 ? 's' : ''} touched` }));
          out.set(DDIA.inline(t.html), t.kind);
        } else {
          const s = drawCompress(), runsNow = s.runsTotal, other = runsFor(!sorted);
          const u = sorted ? other : runsNow, so = sorted ? runsNow : other;
          pills.replaceChildren(
            el('span', { class: 'w-pill', text: `${s.N} values → ${s.distinct.length} bitmaps × ${s.N} bits` }),
            el('span', { class: 'w-pill purple', text: `RLE numbers: ${runsNow} (${sorted ? 'sorted' : 'unsorted'})` }),
            el('span', { class: 'w-pill ' + (so < u ? 'green' : 'gray'), text: `unsorted ${u} vs sorted ${so}` }));
          const orn = s.sel.length ? ` The OR of ${s.sel.length} bitmap${s.sel.length > 1 ? 's' : ''} answers \`WHERE ${cname} IN (${[...picked].sort((a, b) => a - b).join(', ')})\` with one cheap bitwise operation; \`AND\` works the same way for \`product_sk = 31 AND store_sk = 3\`.` : '';
          const first = cname === 'product_sk';
          const tail = sorted ? (first ? 'Sorted by `product_sk`, equal values sit together, so each bitmap is just a couple of runs; with billions of rows that is a few KB.' : `Only the **first** sort column compresses this well: \`${cname}\` is still jumbled inside the sorted rows. Switch to \`product_sk\`.`) : 'Turn on *sorted* and watch the runs collapse: the first sort column compresses best.';
          out.set(DDIA.inline(`**Bitmap encoding:** one bitmap per distinct value (1 = this row has the value). Most bitmaps are sparse, so they are **run-length encoded**: for example \`9, 1\` means 9 zeros, one 1, then zeros to the end. ` + tail + orn), sorted && first && so < u ? 'good' : '');
        }
      }
      render();
    }
  });
})();
