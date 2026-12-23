/* DDIA Visual Handbook — core: registry, utils, inline markup, code highlighting */
(function () {
  const DDIA = (window.DDIA = window.DDIA || {});
  DDIA.chapters = {};   // id -> chapter content
  DDIA.widgets = {};    // name -> {title, mount}
  DDIA.errors = [];

  DDIA.chapter = function (c) { DDIA.chapters[c.id] = c; };
  DDIA.widget = function (name, def) { DDIA.widgets[name] = def; };
  DDIA.logError = function (where, err) {
    DDIA.errors.push(where + ': ' + (err && err.stack || err));
    try { console.error(where, err); } catch (e) {}
    const box = document.getElementById('__errors');
    if (box) box.textContent = DDIA.errors.join('\n---\n');
  };
  window.addEventListener('error', (e) => DDIA.logError('window.onerror', e.message + ' @' + e.filename + ':' + e.lineno));
  window.addEventListener('unhandledrejection', (e) => DDIA.logError('unhandledrejection', e.reason));

  /* ---------- DOM helpers ---------- */
  const SVG_NS = 'http://www.w3.org/2000/svg';
  function applyAttrs(n, attrs) {
    for (const k in attrs || {}) {
      const v = attrs[k];
      if (v === false || v == null) continue;
      if (k === 'class') n.setAttribute('class', v);
      else if (k === 'html') n.innerHTML = v;
      else if (k === 'text') n.textContent = v;
      else if (k === 'style' && typeof v === 'object') Object.assign(n.style, v);
      else if (k.startsWith('on') && typeof v === 'function') n.addEventListener(k.slice(2), v);
      else n.setAttribute(k, v === true ? '' : v);
    }
  }
  function addKids(n, kids) {
    for (const k of kids.flat(Infinity)) {
      if (k == null || k === false) continue;
      n.appendChild(k.nodeType ? k : document.createTextNode(String(k)));
    }
  }
  DDIA.el = function (tag, attrs, ...kids) {
    const n = document.createElement(tag);
    applyAttrs(n, attrs); addKids(n, kids); return n;
  };
  DDIA.svg = function (tag, attrs, ...kids) {
    const n = document.createElementNS(SVG_NS, tag);
    applyAttrs(n, attrs); addKids(n, kids); return n;
  };
  DDIA.esc = function (s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  };

  /* ---------- Inline markup: **bold** *em* `code` ---------- */
  DDIA.inline = function (s) {
    let t = DDIA.esc(s);
    const codes = [];
    t = t.replace(/`([^`]+)`/g, (_, c) => { codes.push(c); return '\u0000' + (codes.length - 1) + '\u0000'; });
    t = t.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    t = t.replace(/(^|[^*\w])\*([^*\n]+)\*(?!\w)/g, '$1<em>$2</em>');
    t = t.replace(/\u0000(\d+)\u0000/g, (_, i) => '<code>' + codes[+i] + '</code>');
    return t;
  };
  // strip markup to plain text (for search / word counts)
  DDIA.plain = function (s) { return String(s == null ? '' : s).replace(/[`*]/g, ''); };

  /* ---------- Tiny syntax highlighter ---------- */
  const KW = new Set(('select from where group by order having join left right inner outer on as and or not in is null insert into values update set delete create table index primary key foreign references limit offset union distinct count sum avg min max case when then else end with recursive begin commit rollback abort lock for share exists between like asc desc ' +
    'function return const let var if else for while class import export new this async await def lambda yield try except catch finally throw raise true false none nil self package func struct interface type go chan range map switch default public private static void int long string bool boolean ' +
    'match create merge where return optional unwind call ' + 'message required optional repeated enum record fields namespace').split(/\s+/));
  DDIA.highlight = function (code, lang) {
    lang = (lang || '').toLowerCase();
    const re = /(\/\*[\s\S]*?\*\/|--[^\n]*|\/\/[^\n]*|#[^\n]*|"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'|\b\d+(?:\.\d+)?\b|\b[A-Za-z_][A-Za-z0-9_]*\b)/g;
    const hashComment = ['bash', 'sh', 'python', 'py', 'ruby', 'yaml', 'shell', 'protobuf', 'thrift'].includes(lang);
    const slashComment = !['sql', 'bash', 'sh', 'python', 'py', 'cypher'].includes(lang) || lang === 'cypher';
    const dashComment = ['sql', 'datalog', 'sparql'].includes(lang);
    let out = '', last = 0, m;
    while ((m = re.exec(code))) {
      out += DDIA.esc(code.slice(last, m.index));
      const tok = m[0]; last = m.index + tok.length;
      let cls = null;
      if (tok.startsWith('/*')) cls = 'com';
      else if (tok.startsWith('--')) cls = (dashComment || lang === '' ) ? 'com' : null;
      else if (tok.startsWith('//')) cls = slashComment ? 'com' : null;
      else if (tok.startsWith('#')) cls = hashComment ? 'com' : null;
      else if (tok[0] === '"' || tok[0] === "'") cls = 'str';
      else if (/^\d/.test(tok)) cls = 'num';
      else if (KW.has(tok.toLowerCase()) && (lang === 'sql' || lang === 'cypher' ? true : tok === tok.toLowerCase() || tok === tok.toUpperCase())) cls = 'kw';
      if (cls) out += '<span class="tk-' + cls + '">' + DDIA.esc(tok) + '</span>';
      else if (tok.startsWith('--') || tok.startsWith('//') || tok.startsWith('#')) { out += DDIA.esc(tok); }
      else out += DDIA.esc(tok);
    }
    out += DDIA.esc(code.slice(last));
    return out;
  };

  /* ---------- Misc ---------- */
  DDIA.store = {
    get(k, d) { try { const v = localStorage.getItem('ddia:' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('ddia:' + k, JSON.stringify(v)); } catch (e) {} }
  };
  DDIA.slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  // deterministic PRNG for widgets that need reproducible randomness
  DDIA.rng = function (seed) {
    let a = (seed >>> 0) || 1;
    return function () { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  };
})();
