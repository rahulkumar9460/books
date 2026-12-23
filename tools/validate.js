#!/usr/bin/env node
/* Validate a chapter content file against the schema in AUTHORING.md.
   usage: node tools/validate.js content/ch05.js [more files…]
   Exit code 1 if there are errors. Warnings are advisory but should be fixed when cheap. */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const WIDGETS = JSON.parse(fs.readFileSync(path.join(__dirname, 'widget-names.json'), 'utf8'));
const COLORS = ['blue', 'green', 'red', 'amber', 'purple', 'teal', 'gray', 'plain'];
const CALLOUTS = ['tip', 'warn', 'gotcha', 'key', 'example', 'real', 'interview', 'note'];
const BLOCKS = ['p', 'h', 'ul', 'ol', 'callout', 'code', 'table', 'compare', 'cards', 'steps', 'bars', 'tabs', 'details', 'flow', 'seq', 'widget'];

let errors = 0, warns = 0;
function mk(file) {
  return {
    err: (where, msg) => { errors++; console.log(`  ERROR  ${where}: ${msg}`); },
    warn: (where, msg) => { warns++; console.log(`  warn   ${where}: ${msg}`); }
  };
}
const words = (s) => (String(s).match(/\S+/g) || []).length;

function checkFlow(b, w, L) {
  const nodes = b.nodes || [], edges = b.edges || [];
  if (!nodes.length) return L.err(w, 'flow has no nodes');
  const cw = b.cw || 190, rh = b.rh || 92;
  const ids = new Map();
  const rects = [];
  const cells = new Map();
  nodes.forEach((n, i) => {
    if (!n.id) L.err(w, `node #${i} has no id`);
    if (ids.has(n.id)) L.err(w, `duplicate node id "${n.id}"`);
    if (typeof n.col !== 'number' || typeof n.row !== 'number') L.err(w, `node "${n.id}" needs numeric col and row`);
    if (n.label == null) L.err(w, `node "${n.id}" has no label`);
    if (n.color && !COLORS.includes(n.color)) L.err(w, `node "${n.id}": unknown color "${n.color}"`);
    if (n.shape && !['rect', 'round', 'db', 'circle', 'text'].includes(n.shape)) L.err(w, `node "${n.id}": unknown shape "${n.shape}"`);
    const span = n.span || 1, rspan = n.rspan || 1;
    const lines = String(n.label).split('\n'), sub = n.sub ? String(n.sub).split('\n') : [];
    const width = n.w || span * cw - 40;
    const height = n.h || Math.max(n.shape === 'text' ? 20 : 44, 18 + lines.length * 17 + sub.length * 14);
    const cx = 26 + ((n.col || 0) + span / 2) * cw, cy = 36 + ((n.row || 0) + rspan / 2) * rh;
    const longest = Math.max(...lines.map((l) => l.length), 1);
    if (longest * 13 * 0.56 > width - 18 && longest * 9.5 * 0.56 > width - 18) L.warn(w, `node "${n.id}" label "${lines.find((l) => l.length === longest)}" is too long for its box (use \\n, shorter text, or span:2)`);
    const r = { id: n.id, x1: cx - width / 2, x2: cx + width / 2, y1: cy - height / 2, y2: cy + height / 2, cx, cy };
    ids.set(n.id, r); rects.push(r);
    const key = `${n.col},${n.row}`;
    if (cells.has(key)) L.warn(w, `nodes "${cells.get(key)}" and "${n.id}" share cell (${key})`);
    cells.set(key, n.id);
  });
  for (let i = 0; i < rects.length; i++) for (let j = i + 1; j < rects.length; j++) {
    const a = rects[i], c = rects[j];
    if (a.x1 < c.x2 - 2 && c.x1 < a.x2 - 2 && a.y1 < c.y2 - 2 && c.y1 < a.y2 - 2) L.err(w, `nodes "${a.id}" and "${c.id}" overlap — move one to another col/row`);
  }
  (b.groups || []).forEach((g) => (g.nodes || []).forEach((id) => { if (!ids.has(id)) L.err(w, `group "${g.label}" references unknown node "${id}"`); }));
  edges.forEach((e, i) => {
    if (!ids.has(e.from)) L.err(w, `edge #${i}: unknown from "${e.from}"`);
    if (!ids.has(e.to)) L.err(w, `edge #${i}: unknown to "${e.to}"`);
    if (e.color && !COLORS.includes(e.color)) L.err(w, `edge #${i}: unknown color "${e.color}"`);
    if (e.label && Math.max(...String(e.label).split('\n').map((x) => x.length)) > 26) L.warn(w, `edge label "${e.label}" is long; use \\n or shorten`);
    const A = ids.get(e.from), B = ids.get(e.to);
    if (A && B && !e.curve && !e.sides) {
      // does the straight segment cross another node?
      rects.forEach((r) => {
        if (r === A || r === B) return;
        if (segHitsRect(A.cx, A.cy, B.cx, B.cy, r.x1 + 3, r.y1 + 3, r.x2 - 3, r.y2 - 3)) L.warn(w, `edge ${e.from}→${e.to} passes through node "${r.id}" (add curve:±40, or reposition)`);
      });
    }
  });
  const W = Math.max(b.cols || 0, ...nodes.map((n) => (n.col || 0) + (n.span || 1))) * cw + 52;
  if (W > 1000) L.warn(w, `diagram is ${W}px wide natively; it will be scaled down on screens — keep to ≤ 5 columns of 190px`);
}
function segHitsRect(x1, y1, x2, y2, rx1, ry1, rx2, ry2) {
  let t0 = 0, t1 = 1; const dx = x2 - x1, dy = y2 - y1;
  const p = [-dx, dx, -dy, dy], q = [x1 - rx1, rx2 - x1, y1 - ry1, ry2 - y1];
  for (let i = 0; i < 4; i++) {
    if (p[i] === 0) { if (q[i] < 0) return false; }
    else { const t = q[i] / p[i]; if (p[i] < 0) { if (t > t1) return false; if (t > t0) t0 = t; } else { if (t < t0) return false; if (t < t1) t1 = t; } }
  }
  return true;
}

function checkSeq(b, w, L) {
  const actors = (b.actors || []).map((a) => (typeof a === 'string' ? a : a.name));
  if (actors.length < 2) L.err(w, 'seq needs at least 2 actors');
  if (actors.length > 6) L.warn(w, 'seq has more than 6 actors; it will get cramped');
  const colW = actors.length <= 2 ? 300 : actors.length === 3 ? 230 : actors.length === 4 ? 190 : actors.length === 5 ? 165 : 145;
  const idx = (x) => (typeof x === 'number' ? x : actors.indexOf(x));
  if (!(b.steps || []).length) L.err(w, 'seq has no steps');
  (b.steps || []).forEach((s, i) => {
    const sw = `${w} step #${i}`;
    if (s.sep != null || s.gap) return;
    if (s.note != null) {
      [].concat(s.over == null ? [0] : s.over).forEach((o) => { if (idx(o) < 0) L.err(sw, `note over unknown actor "${o}"`); });
      return;
    }
    if (s.crash != null) { if (idx(s.crash) < 0) L.err(sw, `crash of unknown actor "${s.crash}"`); return; }
    if (idx(s.from) < 0) L.err(sw, `unknown actor in from: "${s.from}"`);
    if (idx(s.to) < 0) L.err(sw, `unknown actor in to: "${s.to}"`);
    if (s.label == null) L.err(sw, 'message has no label');
    const span = Math.abs(idx(s.to) - idx(s.from));
    if (span > 0 && s.label && Math.max(...String(s.label).split('\n').map((x) => x.length)) * 6.6 > span * colW - 10) L.warn(sw, `label "${s.label}" is wider than the arrow; shorten or use \\n`);
  });
}

function checkBlock(b, w, L, stat) {
  if (!b || typeof b !== 'object') return L.err(w, 'block is not an object');
  if (!BLOCKS.includes(b.t)) return L.err(w, `unknown block type "${b.t}" (allowed: ${BLOCKS.join(', ')})`);
  stat.blocks++; if (b.q) stat.q++;
  stat.words += words(JSON.stringify([b.x, b.items, b.rows, b.left, b.right, b.cap]));
  const need = (k) => { if (b[k] == null || b[k] === '') L.err(w, `${b.t} block missing "${k}"`); };
  switch (b.t) {
    case 'p': case 'h': need('x'); if (b.t === 'p' && words(b.x) > 110) L.warn(w, 'paragraph > 110 words — split it or cut'); break;
    case 'ul': case 'ol': if (!Array.isArray(b.items) || !b.items.length) L.err(w, `${b.t} needs items[]`); break;
    case 'callout': need('x'); if (!CALLOUTS.includes(b.kind)) L.err(w, `callout kind "${b.kind}" invalid (allowed: ${CALLOUTS.join(', ')})`); break;
    case 'code': need('x'); if (b.x && b.x.split('\n').length > 22) L.warn(w, 'code block > 22 lines — trim to the essential'); break;
    case 'table':
      if (!Array.isArray(b.rows) || !b.rows.length) { L.err(w, 'table needs rows[]'); break; }
      if (!Array.isArray(b.head)) L.warn(w, 'table without head[]');
      b.rows.forEach((r, i) => { if (!Array.isArray(r)) L.err(w, `row ${i} is not an array`); else if (b.head && r.length !== b.head.length) L.err(w, `row ${i} has ${r.length} cells, head has ${b.head.length}`); });
      break;
    case 'compare': ['left', 'right'].forEach((s) => { if (!b[s] || !b[s].title || !Array.isArray(b[s].points)) L.err(w, `compare.${s} needs {title, points[]}`); }); break;
    case 'cards': if (!Array.isArray(b.items) || !b.items.every((i) => i.title)) L.err(w, 'cards.items need {title, x}'); break;
    case 'steps': if (!Array.isArray(b.items) || !b.items.length) L.err(w, 'steps needs items[]'); break;
    case 'bars': if (!Array.isArray(b.items) || !b.items.every((i) => i.label != null && typeof i.value === 'number')) L.err(w, 'bars.items need {label, value:number}'); break;
    case 'tabs': if (!Array.isArray(b.tabs) || !b.tabs.length) L.err(w, 'tabs needs tabs[]'); else b.tabs.forEach((t, i) => { if (!t.label || !Array.isArray(t.blocks)) L.err(w, `tab ${i} needs {label, blocks[]}`); else t.blocks.forEach((x, j) => checkBlock(x, `${w}>tab${i}[${j}]`, L, stat)); }); break;
    case 'details': if (!Array.isArray(b.blocks)) L.err(w, 'details needs blocks[]'); else b.blocks.forEach((x, j) => checkBlock(x, `${w}>details[${j}]`, L, stat)); break;
    case 'flow': checkFlow(b, w, L); stat.diagrams++; break;
    case 'seq': checkSeq(b, w, L); stat.diagrams++; break;
    case 'widget': need('name'); if (b.name && !WIDGETS.includes(b.name)) L.err(w, `unknown widget "${b.name}" (available: ${WIDGETS.join(', ')})`); stat.widgets++; break;
  }
}

function validate(file) {
  const L = mk(file);
  console.log(`\n== ${file}`);
  const src = fs.readFileSync(file, 'utf8');
  const got = [];
  const sandbox = { DDIA: { chapter: (c) => got.push(c), widget() {} }, console };
  try { vm.runInNewContext(src, sandbox, { filename: file }); } catch (e) { L.err('load', e.message); return; }
  if (got.length !== 1) return L.err('load', `expected exactly one DDIA.chapter(...) call, found ${got.length}`);
  const c = got[0];
  const base = path.basename(file, '.js');
  if (c.id !== base) L.err('chapter', `id "${c.id}" must equal "${base}"`);
  if (c.num !== parseInt(base.slice(2), 10)) L.err('chapter', `num ${c.num} does not match file name`);
  ['title', 'tagline', 'why'].forEach((k) => { if (!c[k]) L.err('chapter', `missing "${k}"`); });
  if (c.tagline && c.tagline.length > 120) L.warn('chapter', 'tagline > 120 chars');
  if (!Array.isArray(c.topics) || c.topics.length < 3) return L.err('chapter', 'needs topics[] (≥3)');
  const stat = { blocks: 0, q: 0, words: 0, diagrams: 0, widgets: 0 };
  if (!Array.isArray(c.overview) || !c.overview.length) L.warn('chapter', 'no overview[] (add a chapter-map flow diagram)');
  else c.overview.forEach((b, i) => checkBlock(b, `overview[${i}]`, L, stat));
  const seen = new Set();
  c.topics.forEach((t, i) => {
    const w = `topic ${i + 1} (${t.id})`;
    if (!t.id || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(t.id)) L.err(w, 'id must be kebab-case');
    if (seen.has(t.id)) L.err(w, 'duplicate topic id'); seen.add(t.id);
    if (!t.title) L.err(w, 'missing title');
    if (!t.tldr) L.err(w, 'missing tldr'); else if (t.tldr.length > 300) L.warn(w, `tldr is ${t.tldr.length} chars; aim ≤ 220`);
    if (!Array.isArray(t.points) || t.points.length < 3 || t.points.length > 7) L.err(w, `points[] must have 3–7 items (has ${t.points ? t.points.length : 0})`);
    else t.points.forEach((p) => { if (p.length > 230) L.warn(w, `point too long (${p.length} chars): "${p.slice(0, 50)}…"`); });
    if (!Array.isArray(t.blocks) || !t.blocks.length) return L.err(w, 'blocks[] empty');
    const s2 = { blocks: 0, q: 0, words: 0, diagrams: 0, widgets: 0 };
    t.blocks.forEach((b, j) => checkBlock(b, `${w} block[${j}]`, L, s2));
    if (!s2.q) L.warn(w, 'no block has q:true — Quick mode will show only tldr + points (mark the best diagram/table/callout q:true)');
    if (!s2.diagrams && !s2.widgets && !t.blocks.some((b) => b.t === 'table' || b.t === 'compare' || b.t === 'bars')) L.warn(w, 'no visual (flow/seq/widget/table/compare) in this topic');
    if (s2.words < 120) L.warn(w, `only ~${s2.words} words of detail — thin for Read mode`);
    if (s2.words > 900) L.warn(w, `~${s2.words} words — long; move optional theory into a {t:'details'} block`);
    Object.keys(stat).forEach((k) => (stat[k] += s2[k]));
  });
  if (!c.cheatsheet || !Array.isArray(c.cheatsheet.blocks) || !c.cheatsheet.blocks.length) L.err('chapter', 'missing cheatsheet.blocks[]');
  else c.cheatsheet.blocks.forEach((b, i) => checkBlock(b, `cheatsheet[${i}]`, L, { blocks: 0, q: 0, words: 0, diagrams: 0, widgets: 0 }));
  if (!Array.isArray(c.recall) || c.recall.length < 8) L.err('chapter', `recall[] needs ≥ 8 {q,a} cards (has ${c.recall ? c.recall.length : 0})`);
  else c.recall.forEach((r, i) => { if (!r.q || !r.a) L.err(`recall[${i}]`, 'needs q and a'); else if (r.a.length > 600) L.warn(`recall[${i}]`, 'answer > 600 chars; keep flashcards short'); });
  console.log(`  topics=${c.topics.length} blocks=${stat.blocks} quick-blocks=${stat.q} diagrams=${stat.diagrams} widgets=${stat.widgets} ~detail-words=${stat.words}`);
}

const files = process.argv.slice(2);
if (!files.length) { console.log('usage: node tools/validate.js content/chNN.js …'); process.exit(2); }
files.forEach((f) => validate(path.resolve(f)));
console.log(`\n${errors} error(s), ${warns} warning(s)`);
process.exit(errors ? 1 : 0);
