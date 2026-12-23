/* DDIA Visual Handbook — app shell: routing, theme, modes, sidebar, search, revise */
(function () {
  const { el, svg, inline, store } = DDIA;
  let book; // set in boot (book.js loads after this file)
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));

  const state = {
    mode: store.get('mode', 'read'),
    done: new Set(store.get('done', [])),
    known: new Set(store.get('known', [])),
    ctx: { cleanups: [] },
    chapter: null
  };
  const chNum = (n) => String(n).padStart(2, '0');
  const chapterOf = (n) => DDIA.chapters['ch' + chNum(n)];
  const allNums = () => Object.keys(book.chapters).map(Number).sort((a, b) => a - b);
  const partOf = (n) => book.parts.find((p) => p.chapters.includes(n));

  /* ---------- word counting for read-time estimates ---------- */
  function blockText(b) {
    if (b == null) return '';
    if (typeof b === 'string') return b;
    if (Array.isArray(b)) return b.map(blockText).join(' ');
    let s = '';
    for (const k of ['x', 'title', 'sub', 'cap', 'label', 'note']) if (typeof b[k] === 'string') s += ' ' + b[k];
    for (const k of ['items', 'head', 'rows', 'points', 'blocks', 'tabs', 'left', 'right', 'steps']) if (b[k]) s += ' ' + blockText(b[k]);
    return DDIA.plain(s);
  }
  const words = (s) => (s.match(/\S+/g) || []).length;
  function chapterStats(ch) {
    let q = 0, r = 0;
    (ch.topics || []).forEach((t) => {
      const base = words(DDIA.plain(t.tldr || '')) + words(DDIA.plain((t.points || []).join(' ')));
      let qb = 0, rb = 0;
      (t.blocks || []).forEach((b) => { const w = words(blockText(b)); rb += w; if (b.q) qb += w; });
      q += base + qb * 0.6; r += base + rb;
    });
    return { topics: (ch.topics || []).length, quick: Math.max(2, Math.round(q / 200)), read: Math.max(5, Math.round(r / 200)) };
  }

  /* ---------- theme & mode ---------- */
  function setTheme(t) {
    document.documentElement.setAttribute('data-theme', t);
    store.set('theme', t);
    const b = $('#theme-btn'); if (b) b.innerHTML = t === 'dark' ? ICON.sun : ICON.moon;
    if (b) b.title = t === 'dark' ? 'Switch to light theme' : 'Switch to dark theme';
  }
  function setMode(m) {
    state.mode = m; store.set('mode', m);
    document.body.classList.toggle('mode-quick', m === 'quick');
    document.body.classList.toggle('mode-read', m === 'read');
    $$('#mode-seg button').forEach((b) => b.classList.toggle('on', b.dataset.m === m));
  }
  const ICON = {
    sun: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>',
    moon: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>',
    menu: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M3 6h18M3 12h18M3 18h18"/></svg>',
    search: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/></svg>',
    bolt: '<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M13 2L4 14h6l-1 8 9-12h-6z"/></svg>',
    book: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5a2 2 0 0 1 2-2h13v18H6a2 2 0 0 1-2-2z"/><path d="M4 19a2 2 0 0 1 2-2h13"/></svg>'
  };

  /* ---------- shell ---------- */
  function buildShell() {
    const app = $('#app');
    app.innerHTML = '';
    const topbar = el('header', { class: 'topbar' },
      el('button', { class: 'icon-btn menu-btn', id: 'menu-btn', html: ICON.menu, title: 'Menu', onclick: () => document.body.classList.toggle('nav-open') }),
      el('a', { class: 'brand', href: '#/' }, el('span', { class: 'brand-mark', text: 'D' }), el('span', {}, 'DDIA ', el('small', { text: 'visual handbook' }))),
      el('span', { class: 'spacer' }),
      el('a', { class: 'nav-link hide-sm', href: '#/revise', id: 'nl-revise', text: 'Revise' }),
      el('a', { class: 'nav-link hide-sm', href: '#/cheatsheet', id: 'nl-cheat', text: 'Cheat sheets' }),
      el('div', { class: 'seg', id: 'mode-seg', title: 'Quick = key points & diagrams. Read = full explanations.' },
        el('button', { 'data-m': 'quick', html: ICON.bolt + ' Quick', onclick: () => setMode('quick') }),
        el('button', { 'data-m': 'read', html: ICON.book + ' Read', onclick: () => setMode('read') })),
      el('button', { class: 'search-btn', onclick: openSearch, html: ICON.search + '<span>Search</span><kbd>/</kbd>' }),
      el('button', { class: 'icon-btn', id: 'theme-btn', onclick: () => setTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark') }));
    const sidebar = el('nav', { class: 'sidebar', id: 'sidebar' });
    const main = el('main', { class: 'main' }, el('div', { class: 'page', id: 'page' }));
    app.append(topbar, sidebar, main, el('div', { class: 'scrim', onclick: () => document.body.classList.remove('nav-open') }));
    document.body.appendChild(el('pre', { id: '__errors', style: { display: 'none' } }));
    buildSidebar();
    buildSearch();
  }

  function buildSidebar() {
    const sb = $('#sidebar'); sb.innerHTML = '';
    book.parts.forEach((p) => {
      sb.appendChild(el('div', { class: 'side-part', text: `Part ${['I', 'II', 'III'][p.n - 1]} · ${p.title}` }));
      p.chapters.forEach((n) => {
        const meta = book.chapters[n], ch = chapterOf(n);
        const wrap = el('div', { class: 'side-ch', 'data-n': n },
          el('a', { href: `#/ch/${chNum(n)}` }, el('span', { class: 'side-num', text: n }), el('span', { text: meta.title })));
        if (ch) {
          wrap.appendChild(el('div', { class: 'side-topics' }, ...(ch.topics || []).map((t) =>
            el('a', { href: `#/ch/${chNum(n)}/${t.id}`, 'data-t': t.id, 'data-key': `${ch.id}/${t.id}` }, el('i', { class: 'tick' }), el('span', { text: t.title })))));
        }
        sb.appendChild(wrap);
      });
    });
    sb.appendChild(el('div', { class: 'side-bottom' },
      el('a', { class: 'side-link', href: '#/revise', 'data-r': 'revise', text: '🧠  Revise · flashcards' }),
      el('a', { class: 'side-link', href: '#/cheatsheet', 'data-r': 'cheatsheet', text: '📋  Cheat sheets' }),
      el('a', { class: 'side-link', href: '#/lab', 'data-r': 'lab', text: '🔬  Visual lab' })));
    refreshSidebar();
  }
  function refreshSidebar(route) {
    route = route || state.route || {};
    $$('.side-ch').forEach((w) => {
      const n = +w.dataset.n, ch = chapterOf(n);
      w.classList.toggle('active', route.page === 'ch' && route.n === n);
      const total = ch ? (ch.topics || []).length : 0;
      const done = ch ? (ch.topics || []).filter((t) => state.done.has(`${ch.id}/${t.id}`)).length : 0;
      w.classList.toggle('done', total > 0 && done === total);
    });
    $$('.side-topics a').forEach((a) => a.classList.toggle('done', state.done.has(a.dataset.key)));
    $$('.side-link').forEach((a) => a.classList.toggle('on', a.dataset.r === route.page));
    $('#nl-revise') && $('#nl-revise').classList.toggle('on', route.page === 'revise');
    $('#nl-cheat') && $('#nl-cheat').classList.toggle('on', route.page === 'cheatsheet');
  }

  /* ---------- router ---------- */
  function parseHash() {
    const h = (location.hash || '#/').replace(/^#\/?/, '');
    const p = h.split('/').filter(Boolean);
    if (!p.length) return { page: 'home' };
    if (p[0] === 'ch' && p[1]) return { page: 'ch', n: parseInt(p[1], 10), topic: p[2] };
    if (p[0] === 'revise') return { page: 'revise', n: p[1] ? parseInt(p[1], 10) : 0 };
    if (p[0] === 'cheatsheet') return { page: 'cheatsheet' };
    if (p[0] === 'lab') return { page: 'lab', name: p[1] };
    return { page: 'home' };
  }
  let lastKey = '';
  function route() {
    const r = parseHash();
    const key = r.page + ':' + (r.n || '') + ':' + (r.name || '');
    const prev = state.route; state.route = r;
    document.body.classList.remove('nav-open');
    if (key === lastKey && r.page === 'ch') { scrollToTopic(r.topic); refreshSidebar(r); return; }
    lastKey = key;
    state.ctx.cleanups.splice(0).forEach((f) => { try { f(); } catch (e) {} });
    window.removeEventListener('scroll', onScroll);
    const page = $('#page'); page.innerHTML = ''; page.className = 'page';
    try {
      ({ home: pageHome, ch: pageChapter, revise: pageRevise, cheatsheet: pageCheat, lab: pageLab }[r.page] || pageHome)(page, r);
    } catch (e) { DDIA.logError('route', e); page.appendChild(el('div', { class: 'err-box', text: String(e && e.stack || e) })); }
    refreshSidebar(r);
    if (r.page === 'ch' && r.topic) requestAnimationFrame(() => scrollToTopic(r.topic, true));
    else window.scrollTo(0, 0);
    document.title = (r.page === 'ch' && book.chapters[r.n] ? `Ch ${r.n} · ${book.chapters[r.n].title} — ` : '') + 'DDIA Visual Handbook';
  }
  function scrollToTopic(id, instant) {
    if (!id) { return; }
    const t = document.getElementById('t-' + id);
    if (t) t.scrollIntoView({ behavior: instant ? 'instant' : 'smooth', block: 'start' });
  }

  /* ---------- pages ---------- */
  function progressOf(n) {
    const ch = chapterOf(n); if (!ch) return { done: 0, total: 0 };
    const total = (ch.topics || []).length;
    return { total, done: (ch.topics || []).filter((t) => state.done.has(`${ch.id}/${t.id}`)).length };
  }

  function pageHome(page) {
    const nums = allNums();
    let tot = 0, dn = 0; nums.forEach((n) => { const p = progressOf(n); tot += p.total; dn += p.done; });
    const last = store.get('last', 1);
    page.appendChild(el('section', { class: 'hero' },
      el('span', { class: 'eyebrow', text: 'Visual study guide · 12 chapters' }),
      el('h1', {}, 'Designing Data-Intensive Applications, ', el('span', { text: 'made quick to learn & easy to revise' })),
      el('p', { class: 'lead', text: 'Every chapter of Kleppmann’s book, distilled into topic-by-topic explanations, diagrams and interactive simulations. No login, no fluff — just the ideas you need to design better systems.' }),
      el('div', { class: 'btn-row' },
        el('a', { class: 'btn primary', href: `#/ch/${chNum(last)}`, text: dn ? `Continue · Chapter ${last} →` : 'Start with Chapter 1 →' }),
        el('a', { class: 'btn', href: '#/revise', text: '🧠 Revise with flashcards' }),
        el('a', { class: 'btn', href: '#/cheatsheet', text: '📋 Cheat sheets' }))));
    page.appendChild(el('div', { class: 'mode-explain' },
      el('div', { class: 'mode-card' }, el('h3', { html: ICON.bolt + ' Quick mode' }), el('p', { text: 'TL;DRs, key points and the one diagram that matters per topic. Ideal for revision before an interview or design review.' })),
      el('div', { class: 'mode-card' }, el('h3', { html: ICON.book + ' Read mode' }), el('p', { text: 'Full walkthroughs with examples, trade-offs, comparisons and interactive simulations. Switch any time from the top bar.' })),
      el('div', { class: 'mode-card' }, el('h3', { text: '☾ Light & dark' }), el('p', { text: 'Toggle the theme at the top right. Your mode, theme and progress are remembered in this browser.' }))));
    if (tot) page.appendChild(el('div', { style: { margin: '24px 0 0' } }, el('div', { class: 'cap', style: { textAlign: 'left', marginBottom: '6px' }, text: `${dn} of ${tot} topics completed` }), el('div', { class: 'bar' }, el('i', { style: { width: (dn / tot) * 100 + '%' } }))));
    book.parts.forEach((p) => {
      const blk = el('section', { class: 'part-block' }, el('h2', { text: `Part ${['I', 'II', 'III'][p.n - 1]} · ${p.title}` }), el('p', { text: p.blurb }));
      const grid = el('div', { class: 'ch-grid' });
      p.chapters.forEach((n) => {
        const ch = chapterOf(n), meta = book.chapters[n], pr = progressOf(n);
        const st = ch ? chapterStats(ch) : null;
        grid.appendChild(el('a', { class: 'ch-card', href: `#/ch/${chNum(n)}` },
          el('span', { class: 'num', text: 'Chapter ' + n }),
          el('h3', { text: meta.title }),
          el('p', { text: ch ? ch.tagline : 'Coming soon' }),
          pr.total ? el('div', { class: 'bar' }, el('i', { style: { width: (pr.done / pr.total) * 100 + '%' } })) : null,
          el('div', { class: 'meta' }, el('span', { text: st ? `${st.topics} topics` : '—' }), el('span', { text: st ? `⚡ ${st.quick} min · 📖 ${st.read} min` : '' }))));
      });
      blk.appendChild(grid); page.appendChild(blk);
    });
  }

  function pageChapter(page, r) {
    const n = r.n, meta = book.chapters[n];
    if (!meta) { page.appendChild(el('div', { class: 'soon', text: 'Chapter not found.' })); return; }
    store.set('last', n);
    const ch = chapterOf(n);
    state.chapter = ch;
    const part = partOf(n);
    if (!ch) { page.appendChild(el('div', { class: 'soon', text: `Chapter ${n}: ${meta.title} — content is not available yet.` })); return; }
    const st = chapterStats(ch);
    const head = el('header', { class: 'ch-head' },
      el('div', { class: 'eyebrow', text: `Part ${['I', 'II', 'III'][part.n - 1]} · Chapter ${n}` }),
      el('h1', { text: ch.title || meta.title }),
      el('p', { class: 'tagline', text: ch.tagline || '' }),
      el('div', { class: 'ch-stats' }, el('span', { class: 'chip', html: `${ICON.bolt} Quick ≈ ${st.quick} min` }), el('span', { class: 'chip', html: `${ICON.book} Read ≈ ${st.read} min` }), el('span', { class: 'chip', text: `${st.topics} topics` })));
    page.appendChild(head);
    if (ch.why) page.appendChild(el('div', { class: 'why' }, el('h4', { text: 'Why it matters' }), el('p', { html: inline(ch.why) })));
    if (ch.overview) { const o = el('div'); DDIA.renderBlocks(ch.overview.map((b) => Object.assign({}, b, { q: true })), o, state.ctx); page.appendChild(o); }
    page.appendChild(el('ol', { class: 'toc-inline' }, ...(ch.topics || []).map((t) => el('li', {}, el('a', { href: `#/ch/${chNum(n)}/${t.id}`, text: t.title })))));

    (ch.topics || []).forEach((t, i) => page.appendChild(renderTopic(ch, t, i)));

    if (ch.cheatsheet) {
      const cs = el('section', { class: 'cheat', id: 't-cheatsheet' }, el('h2', { text: ch.cheatsheet.title || 'Chapter cheat sheet' }), el('p', { class: 'sub', text: 'Everything to remember, on one screen.' }));
      DDIA.renderBlocks(ch.cheatsheet.blocks.map((b) => Object.assign({}, b, { q: true })), cs, state.ctx);
      page.appendChild(cs);
    }
    if (ch.recall && ch.recall.length) {
      const rc = el('section', { class: 'recall', id: 't-recall' }, el('h2', { text: 'Test yourself' }), el('p', { class: 'sub', text: 'Try answering out loud before you open each one.' }));
      ch.recall.forEach((qa) => rc.appendChild(el('details', { class: 'qa' }, el('summary', { html: inline(qa.q) }), el('div', { class: 'ans' }, ...String(qa.a).split(/\n\n+/).map((t) => el('p', { html: inline(t) }))))));
      rc.appendChild(el('div', { style: { marginTop: '12px' } }, el('a', { class: 'btn small', href: `#/revise/${chNum(n)}`, text: '🧠 Flashcards for this chapter' })));
      page.appendChild(rc);
    }
    const prev = book.chapters[n - 1], next = book.chapters[n + 1];
    page.appendChild(el('div', { class: 'pager' },
      prev ? el('a', { class: 'prev', href: `#/ch/${chNum(n - 1)}` }, el('small', { text: '← Previous' }), el('b', { text: `${n - 1}. ${prev.title}` })) : el('span'),
      next ? el('a', { class: 'next', href: `#/ch/${chNum(n + 1)}` }, el('small', { text: 'Next →' }), el('b', { text: `${n + 1}. ${next.title}` })) : null));
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
  }

  function renderTopic(ch, t, i) {
    const key = `${ch.id}/${t.id}`;
    const sec = el('section', { class: 'topic' + (state.done.has(key) ? ' is-done' : ''), id: 't-' + t.id, 'data-key': key });
    sec.appendChild(el('div', { class: 'topic-head' }, el('span', { class: 'tno', text: `${ch.num || ''}.${i + 1}` }), el('h2', { text: t.title }), el('a', { class: 'anchor', href: `#/ch/${chNum(ch.num)}/${t.id}`, text: '#' })));
    if (t.tldr) sec.appendChild(el('div', { class: 'tldr', html: inline(t.tldr) }));
    if (t.points && t.points.length) sec.appendChild(el('div', { class: 'points-wrap' }, el('div', { class: 'points-title' }), el('ul', { class: 'points' }, ...t.points.map((p) => el('li', { html: inline(p) })))));
    const body = el('div', { class: 'topic-body' });
    DDIA.renderBlocks(t.blocks || [], body, state.ctx);
    sec.appendChild(body);
    const expand = el('button', { class: 'expand-btn', text: 'Show full explanation ↓' });
    expand.addEventListener('click', () => { const on = sec.classList.toggle('expanded'); expand.textContent = on ? 'Show less ↑' : 'Show full explanation ↓'; });
    const hasMore = (t.blocks || []).some((b) => !b.q);
    const done = el('button', { class: 'done-btn' });
    const paint = () => { const d = state.done.has(key); sec.classList.toggle('is-done', d); done.textContent = d ? '✓ Done' : 'Mark as done'; };
    done.addEventListener('click', () => { state.done.has(key) ? state.done.delete(key) : state.done.add(key); store.set('done', [...state.done]); paint(); refreshSidebar(); });
    paint();
    sec.appendChild(el('div', { class: 'topic-foot' }, hasMore ? expand : null, done));
    return sec;
  }

  // scrollspy: highlight current topic in sidebar
  let spyTick = false;
  function onScroll() {
    if (spyTick) return; spyTick = true;
    requestAnimationFrame(() => {
      spyTick = false;
      const secs = $$('.topic'); let cur = null;
      for (const s of secs) { if (s.getBoundingClientRect().top < 140) cur = s.id.slice(2); else break; }
      $$('.side-topics a').forEach((a) => a.classList.toggle('cur', a.dataset.t === cur));
      const c = $('.side-topics a.cur'); if (c) { const sb = $('#sidebar'); const r = c.getBoundingClientRect(), sr = sb.getBoundingClientRect(); if (r.top < sr.top + 20 || r.bottom > sr.bottom - 20) sb.scrollTop += r.top - sr.top - sr.height / 2; }
    });
  }

  /* ---------- Cheat sheets page ---------- */
  function pageCheat(page) {
    page.classList.add('wide');
    page.appendChild(el('div', { class: 'ch-head' }, el('div', { class: 'eyebrow', text: 'Revision' }), el('h1', { text: 'Cheat sheets' }), el('p', { class: 'tagline', text: 'The whole book in one scroll: each chapter’s topics in one line, plus its summary tables.' })));
    allNums().forEach((n) => {
      const ch = chapterOf(n); if (!ch) return;
      const sec = el('section', { class: 'cheat' }, el('h2', {}, el('a', { href: `#/ch/${chNum(n)}`, text: `${n}. ${ch.title}` })));
      sec.appendChild(el('p', { class: 'sub', text: ch.tagline || '' }));
      sec.appendChild(el('ul', { class: 'points' }, ...(ch.topics || []).map((t) => el('li', { html: `<strong><a href="#/ch/${chNum(n)}/${t.id}">${DDIA.esc(t.title)}</a></strong> — ${inline(t.tldr || '')}` }))));
      if (ch.cheatsheet) DDIA.renderBlocks(ch.cheatsheet.blocks.map((b) => Object.assign({}, b, { q: true })), sec, state.ctx);
      page.appendChild(sec); sec.style.marginTop = '28px';
    });
  }

  /* ---------- Revise (flashcards) ---------- */
  function pageRevise(page, r) {
    page.appendChild(el('div', { class: 'ch-head' }, el('div', { class: 'eyebrow', text: 'Revision' }), el('h1', { text: 'Flashcards' }), el('p', { class: 'tagline', text: 'Active recall beats re-reading. Flip, answer, mark what you know.' })));
    const wrap = el('div', { class: 'fc-wrap' }); page.appendChild(wrap);
    let filter = r.n || 0, hideKnown = true, deck = [], i = 0, flip = false;
    const cardsFor = (n) => { const out = []; allNums().forEach((k) => { if (n && n !== k) return; const ch = chapterOf(k); if (ch) (ch.recall || []).forEach((qa, j) => out.push({ qa, key: `${ch.id}:${j}`, n: k })); }); return out; };
    const build = () => { deck = cardsFor(filter).filter((c) => !hideKnown || !state.known.has(c.key)); i = 0; flip = false; draw(); };
    const sel = el('select', {}, el('option', { value: 0, text: 'All chapters' }), ...allNums().map((k) => el('option', { value: k, text: `Ch ${k} · ${book.chapters[k].title}` })));
    sel.value = filter; sel.addEventListener('change', () => { filter = +sel.value; build(); });
    const hk = el('input', { type: 'checkbox' }); hk.checked = hideKnown; hk.addEventListener('change', () => { hideKnown = hk.checked; build(); });
    const shuf = el('button', { class: 'btn small', text: '🔀 Shuffle', onclick: () => { deck.sort(() => Math.random() - 0.5); i = 0; flip = false; draw(); } });
    const reset = el('button', { class: 'btn small', text: 'Reset progress', onclick: () => { cardsFor(filter).forEach((c) => state.known.delete(c.key)); store.set('known', [...state.known]); build(); } });
    wrap.appendChild(el('div', { class: 'fc-top' }, sel, el('label', { class: 'w-ctl' }, hk, 'Hide cards I know'), shuf, reset));
    const area = el('div'); wrap.appendChild(area);
    function draw() {
      area.innerHTML = '';
      const total = cardsFor(filter).length, kn = cardsFor(filter).filter((c) => state.known.has(c.key)).length;
      if (!total) { area.appendChild(el('div', { class: 'soon', text: 'No flashcards available for this selection yet.' })); return; }
      if (!deck.length) { area.appendChild(el('div', { class: 'soon' }, el('h3', { text: '🎉 You know them all!' }), el('p', { text: `${kn}/${total} cards marked as known. Untick “Hide cards I know” or reset progress to go again.` }))); return; }
      const c = deck[i];
      const card = el('div', { class: 'fc-card' + (flip ? ' flip' : '') }, el('div', { class: 'fc-inner' },
        el('div', { class: 'fc-face front' }, el('span', { class: 'tag', text: `Ch ${c.n} · question` }), el('div', { class: 'q', html: inline(c.qa.q) })),
        el('div', { class: 'fc-face back' }, el('span', { class: 'tag', text: 'Answer' }), el('div', { class: 'a' }, ...String(c.qa.a).split(/\n\n+/).map((t) => el('p', { html: inline(t) }))))));
      card.addEventListener('click', () => { flip = !flip; card.classList.toggle('flip', flip); });
      area.append(el('div', { class: 'fc-prog', text: `Card ${i + 1} of ${deck.length} · ${kn}/${total} known` }), card, el('div', { class: 'fc-hint', text: 'Click card or press Space to flip · ← → to navigate · 1 = again · 2 = got it' }),
        el('div', { class: 'fc-actions' },
          el('button', { class: 'btn', text: '← Prev', onclick: () => go(-1) }),
          el('button', { class: 'btn', text: '↺ Again', onclick: again }),
          el('button', { class: 'btn primary', text: '✓ Got it', onclick: gotIt }),
          el('button', { class: 'btn', text: 'Next →', onclick: () => go(1) })));
    }
    function go(d) { if (!deck.length) return; i = (i + d + deck.length) % deck.length; flip = false; draw(); }
    function again() { if (!deck.length) return; const c = deck.splice(i, 1)[0]; deck.push(c); i = Math.min(i, deck.length - 1); flip = false; draw(); }
    function gotIt() { if (!deck.length) return; const c = deck[i]; state.known.add(c.key); store.set('known', [...state.known]); if (hideKnown) { deck.splice(i, 1); if (i >= deck.length) i = 0; } else i = (i + 1) % deck.length; flip = false; draw(); }
    const key = (e) => {
      if (state.route.page !== 'revise' || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return;
      if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); flip = !flip; const c = $('.fc-card'); c && c.classList.toggle('flip', flip); }
      else if (e.key === 'ArrowRight') go(1); else if (e.key === 'ArrowLeft') go(-1);
      else if (e.key === '1') again(); else if (e.key === '2') gotIt();
    };
    document.addEventListener('keydown', key); state.ctx.cleanups.push(() => document.removeEventListener('keydown', key));
    build();
  }

  /* ---------- Visual lab ---------- */
  function pageLab(page, r) {
    page.classList.add('wide');
    const names = Object.keys(DDIA.widgets).sort();
    page.appendChild(el('div', { class: 'ch-head' }, el('div', { class: 'eyebrow', text: 'Playground' }), el('h1', { text: 'Visual lab' }), el('p', { class: 'tagline', text: `${names.length} interactive simulations from across the book. Open any of them standalone.` })));
    const list = el('div', { class: 'lab-list' }); page.appendChild(list);
    (r.name ? [r.name] : names).forEach((name) => {
      const item = el('div', { class: 'lab-item' }, el('h3', {}, el('a', { href: `#/lab/${name}`, text: name }), el('span', { text: DDIA.widgets[name] ? '' : 'not registered' })));
      DDIA.renderBlocks([{ t: 'widget', name, q: true }], item, state.ctx);
      list.appendChild(item);
    });
  }

  /* ---------- Search ---------- */
  let sIndex = null, sSel = 0, sRes = [];
  function indexAll() {
    sIndex = [];
    allNums().forEach((n) => {
      const ch = chapterOf(n); if (!ch) return;
      sIndex.push({ n, id: '', title: ch.title, ctx: `Chapter ${n}`, text: (ch.tagline || '') + ' ' + (ch.why || ''), snippet: ch.tagline || '', href: `#/ch/${chNum(n)}` });
      (ch.topics || []).forEach((t) => {
        const txt = DDIA.plain([t.tldr, (t.points || []).join(' '), blockText(t.blocks)].join(' '));
        sIndex.push({ n, id: t.id, title: t.title, ctx: `Ch ${n} · ${ch.title}`, text: txt, snippet: DDIA.plain(t.tldr || ''), href: `#/ch/${chNum(n)}/${t.id}` });
      });
    });
  }
  function buildSearch() {
    const input = el('input', { type: 'text', placeholder: 'Search topics, e.g. “quorum”, “write skew”, “LSM”…', autocomplete: 'off', spellcheck: 'false' });
    const res = el('div', { class: 'search-res' });
    const ov = el('div', { class: 'search-ov', id: 'search-ov', onclick: (e) => { if (e.target === ov) closeSearch(); } }, el('div', { class: 'search-box' }, input, res));
    document.body.appendChild(ov);
    const run = () => {
      if (!sIndex) indexAll();
      const q = input.value.trim().toLowerCase(); res.innerHTML = '';
      if (!q) { sRes = sIndex.filter((x) => x.id).slice(0, 8); }
      else {
        const toks = q.split(/\s+/);
        sRes = sIndex.map((x) => {
          const t = x.title.toLowerCase(), b = x.text.toLowerCase(); let sc = 0;
          for (const k of toks) { const inT = t.includes(k), inB = b.includes(k); if (!inT && !inB) return null; sc += (inT ? 10 : 0) + (inB ? 2 + Math.min(3, b.split(k).length - 1) * 0.5 : 0); }
          return { x, sc: sc + (x.id ? 0.5 : 0) };
        }).filter(Boolean).sort((a, b) => b.sc - a.sc).slice(0, 12).map((o) => o.x);
      }
      sSel = 0;
      if (!sRes.length) { res.appendChild(el('div', { class: 'search-empty', text: 'No matches' })); return; }
      sRes.forEach((x, k) => {
        const a = el('a', { href: x.href, class: k === 0 ? 'sel' : '', onclick: closeSearch }, el('span', { class: 'sr-t', text: x.title }), el('span', { class: 'sr-c', text: x.ctx }), x.snippet ? el('span', { class: 'sr-s', text: x.snippet.length > 130 ? x.snippet.slice(0, 127) + '…' : x.snippet }) : null);
        res.appendChild(a);
      });
    };
    input.addEventListener('input', run);
    input.addEventListener('keydown', (e) => {
      const items = $$('a', res);
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); sSel = (sSel + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length; items.forEach((a, k) => a.classList.toggle('sel', k === sSel)); items[sSel] && items[sSel].scrollIntoView({ block: 'nearest' }); }
      else if (e.key === 'Enter' && items[sSel]) { e.preventDefault(); location.hash = items[sSel].getAttribute('href'); closeSearch(); }
      else if (e.key === 'Escape') closeSearch();
    });
    ov._input = input; ov._run = run;
  }
  function openSearch() { const ov = $('#search-ov'); ov.classList.add('open'); ov._input.value = ''; ov._run(); setTimeout(() => ov._input.focus(), 10); }
  function closeSearch() { $('#search-ov').classList.remove('open'); }

  /* ---------- boot ---------- */
  document.addEventListener('keydown', (e) => {
    if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
    if ((e.key === 'k' && (e.metaKey || e.ctrlKey)) || e.key === '/') { e.preventDefault(); openSearch(); }
    else if (e.key === 'Escape') closeSearch();
    else if (e.key === 'm' && !e.metaKey && !e.ctrlKey) setMode(state.mode === 'quick' ? 'read' : 'quick');
    else if (e.key === 't' && !e.metaKey && !e.ctrlKey) setTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark');
  });
  window.addEventListener('hashchange', route);
  DDIA.boot = function () {
    book = DDIA.book;
    buildShell();
    setTheme(document.documentElement.dataset.theme || 'light');
    setMode(state.mode);
    route();
  };
  window.addEventListener('DOMContentLoaded', () => DDIA.boot());
})();
