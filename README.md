# DDIA Visual Handbook

A visual, topic-by-topic study guide for *Designing Data-Intensive Applications* (all 12 chapters).
No login, no build step, no network: open **`index.html`** in a browser.

[Live link](https://rahulkumar9460.github.io/books/)

- **Quick mode** (⚡) — TL;DR, key points and the main diagram per topic. For revision.
- **Read mode** (📖) — full explanations, examples, trade-offs and interactive simulations.
- **Light / dark theme** — toggle at the top right (or press `t`). `m` toggles Quick/Read, `/` or Cmd/Ctrl-K searches.
- **Revise** — flashcards for every chapter. **Cheat sheets** — the whole book in one scroll. **Visual lab** — every interactive simulation.
- Progress ("Mark as done"), mode, theme and flashcard state are stored in your browser's localStorage only.

## Layout

```
index.html        entry point
css/style.css     themes + components
js/               core (registry, markup), ui (widget helpers), blocks (renderers), app (router, pages)
content/chNN.js   one file per chapter (topics, diagrams, cheat sheet, flashcards)
widgets/*.js      interactive simulations (30)
tools/            validate.js (schema check), shot.sh / probe.sh (headless-Chrome screenshots & interaction probes), demo.html
AUTHORING.md      how chapter content is written (schema + style)
WIDGETS.md        how widgets are written
```

Validate content: `node tools/validate.js content/ch05.js`.
