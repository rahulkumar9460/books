# Authoring guide — chapter content

You are writing **one chapter file** (`content/chNN.js`) for a visual study site for *Designing Data-Intensive Applications*.
The site is static HTML/JS (no build step). Your file is a single `DDIA.chapter({...})` call. A renderer (already built) turns it into the page.

## The product (read this first)

- Audience: a working software engineer who wants to **learn quickly and revise efficiently** to become a better engineer / ace system-design interviews. NOT an academic.
- Two reading modes, switchable by the reader:
  - **Quick mode** = per topic: `tldr` + `points` + only blocks marked `q: true`. Must be enough to refresh the idea in ~60 seconds.
  - **Read mode** = everything: a clear, *topic-wise, detailed-but-not-theoretical* explanation with examples, diagrams, trade-offs.
- Style: friendly, direct, concrete. Short paragraphs (2–4 sentences). Prefer a diagram, table or worked example over a paragraph of theory. Explain *why* it exists, *how* it works, *what it costs*, *where it's used*, *how it fails*.
- **Write in your own words.** Do not copy sentences from the book. Cover the book's ideas faithfully (and keep its famous examples where they teach well: Twitter timelines, Alice/Bob replication lag, on-call doctors write skew, etc.) but compress hard. Cut history, citations, and minor digressions unless they teach a decision.
- **Cover EVERY section of the chapter.** Every `##` heading in the chapter text must be represented (usually one topic per `##`; very short neighbours may be merged into one topic, but nothing may be silently dropped). The `#`-level headings in the text are groupings — use them as natural order and mention them in topic titles or the chapter `overview`.
- Real-world anchors help retention: name real systems (PostgreSQL, MySQL, Cassandra, Kafka, DynamoDB, Spark, Raft/etcd/ZooKeeper, Kafka Streams, Flink…) in `real` callouts — but only where accurate.

## File skeleton

```js
DDIA.chapter({
  id: 'ch05',            // must equal the file name (without .js)
  num: 5,
  title: 'Replication',
  tagline: 'Keeping copies of the same data on several machines',   // ≤ 120 chars
  why: '2–3 sentences: why an engineer should care; what problems this chapter solves.',
  overview: [ /* blocks — usually ONE `flow` "chapter map" diagram connecting the chapter's big ideas */ ],
  topics: [
    {
      id: 'leaders-and-followers',      // kebab-case, unique in chapter
      title: 'Leaders and followers',
      tldr: 'One or two sentences (≤ 220 chars). The thing to remember.',
      points: ['3–6 crisp bullets (each ≤ ~25 words). Quick-mode "key points".'],
      blocks: [ /* Read-mode content; mark the best 1–3 blocks q:true so Quick mode shows them */ ]
    },
    /*__NEXT_TOPICS__*/
  ],
  cheatsheet: { title: 'Replication cheat sheet', blocks: [ /* 1–3 blocks: summary table(s), decision guide, formulas */ ] },
  recall: [ { q: 'Question…?', a: 'Short answer (1–3 sentences, markup allowed).' } /* 10–14 cards */ ]
});
```

Inline markup in any text string: `**bold**`, `*italic*`, `` `code` ``. No HTML. Use `\n\n` inside `p`/`callout` text for a paragraph break. Plain unicode is fine (→ ≥ ≠ ✓ ✗ ½ µs).

## Block types (the only ones that exist)

Every block is an object with `t` (type). Any block may carry `q: true` (also show in Quick mode).

| `t` | Fields | Notes |
|---|---|---|
| `p` | `x` | paragraph(s) |
| `h` | `x` | small sub-heading inside a topic (use sparingly) |
| `ul` / `ol` | `items: [string \| [nested strings]]` | |
| `callout` | `kind`, `x`, `title?` | kinds: `key` (the core idea), `tip`, `warn` (pitfall), `gotcha`, `example` (concrete scenario), `real` (real systems), `interview` (how to use this in a design discussion), `note` |
| `code` | `lang`, `x`, `cap?` | ≤ ~20 lines. langs: sql, cypher, sparql, datalog, js, python, bash, json, protobuf, java, go, text |
| `table` | `head: [..]`, `rows: [[..]]`, `cap?` | cell starting with `✓` is green, `✗` red, `⚠` or `~` amber. Each row must have as many cells as `head`. Great for comparisons / decision guides |
| `compare` | `left:{title, sub?, points:[..]}`, `right:{…}` | two columns. A point starting `"+ "` renders as a pro, `"- "` as a con |
| `cards` | `items:[{title, x}]` | 2–4 small parallel ideas |
| `steps` | `items:[string \| {title, x}]` | numbered walkthrough (e.g. a protocol) |
| `bars` | `items:[{label, value, color?, text?}]`, `unit?`, `max?`, `cap?` | simple horizontal bar chart for numbers |
| `tabs` | `tabs:[{label, blocks:[…]}]` | e.g. SQL vs Cypher vs SPARQL, or approach A vs B |
| `details` | `title?`, `blocks:[…]` | collapsible "Go deeper"; **hidden in Quick mode** — put optional theory here |
| `flow` | see below | grid-layout diagram |
| `seq` | see below | sequence diagram with step-through button |
| `widget` | `name`, `cap?` | interactive simulation, by registered name (see "Widgets" below) |

### `flow` diagram (the workhorse)

```js
{ t: 'flow', cap: 'Caption shown under the diagram', q: true,
  nodes: [
    { id: 'c',  label: 'Client',   col: 0, row: 0.5, color: 'teal', shape: 'round' },
    { id: 'l',  label: 'Leader',   sub: 'accepts writes', col: 1, row: 0.5, color: 'blue' },
    { id: 'f1', label: 'Follower 1', col: 2, row: 0, color: 'gray', shape: 'db' },
  ],
  edges: [
    { from: 'c', to: 'l', label: 'write' },
    { from: 'l', to: 'f1', label: 'replication log', color: 'blue', style: 'dashed' },
  ],
  groups: [{ label: 'Datacenter A', nodes: ['l', 'f1'], color: 'blue' }]   // optional dashed boxes
}
```

- **Grid**: each cell is 190×92 px. `col`/`row` can be fractional (1.5). `span` (cols) / `rspan` (rows) make a node wider/taller. A diagram is best at **≤ 5 columns and ≤ 4 rows**; keep ≤ 9 nodes.
- Node: `id`, `label` (use `\n` for a 2nd line; **≤ 18 chars per line**), `sub` (small grey second text), `color`, `shape`, `dashed`, `w`/`h` (override size px).
- `color`: `blue` (main component / leader), `green` (good / committed / fresh), `red` (failure / bad / stale), `amber` (pending / warning / in-flight), `purple` (alternative / secondary), `teal` (clients / external), `gray` (neutral / passive), `plain`.
- `shape`: `rect` (default), `round` (pill; clients, events), `db` (cylinder; stores), `circle`, `text` (label only, no box).
- Edge: `from`, `to`, `label?` (≤ ~24 chars; `\n` ok), `color?`, `style?: 'dashed'|'dotted'`, `both?: true` (arrows both ends), `arrow?: false`, `curve?: ±px` (bend to avoid crossing a node), `sides?: ['r','l']` (force exit/entry side: l r t b), `dx/dy` (nudge label). Two edges between the same pair are automatically separated.
- Edges are straight lines between node borders. A line that would cross a third node triggers a validator warning — fix with `curve`, `sides`, or by re-placing nodes (put connected nodes in neighbouring cells).
- Use flow for: architectures, data paths, topologies (ring/star/all-to-all), timelines as boxes, state machines, comparisons laid side by side, partition layouts.

### `seq` diagram (time flows downward; use for protocols and anomalies)

```js
{ t: 'seq', cap: '…', q: true,
  actors: [{ name: 'Client', color: 'teal' }, { name: 'Leader', color: 'blue' }, 'Follower 1'],   // 2–5 actors
  steps: [
    { from: 'Client', to: 'Leader', label: 'write(x=1)' },
    { from: 'Leader', to: 'Follower 1', label: 'replicate', color: 'blue', slow: true, dashed: true },
    { from: 'Follower 1', to: 'Follower 1', label: 'apply locally' },              // self message
    { note: 'Leader waits for the sync follower', over: ['Leader', 'Follower 1'], color: 'amber' },
    { sep: 'network partition' },                                                  // divider with label
    { crash: 'Leader' },                                                           // ✕ on the lifeline, lifeline ends
    { from: 'Client', to: 'Leader', label: 'write(x=2)', lost: true, color: 'red' } // message lost in transit
  ] }
```
Message options: `color`, `dashed` (use for replies/acks), `slow` (slants downward = network delay), `lost`. Labels ≤ ~28 chars and must fit above the arrow (`\n` for two lines). ≤ 14 steps. The reader gets a "Step through" button automatically.
Use seq for: replication flows, anomalies (T1/T2 interleavings), 2PC, consensus rounds, read-your-writes, lost updates, CDC pipelines.

### Interactive widgets

Interactive simulations are built by other people in parallel and registered by name. **Use only the names assigned to your chapter** (listed in your task). Place each `{ t: 'widget', name: '…', cap: 'Try: …', q: true }` right after the topic text that introduces the concept. `cap` = one line telling the reader what to try ("Raise w until reads can't miss the latest write"). Widgets are hidden in Quick mode unless `q: true` — set `q: true` on the widget that best captures the topic.
If a widget isn't loaded yet you'll see a placeholder box in screenshots; that's expected.

## What a great topic looks like (target 150–450 words of Read-mode detail)

1. 1–2 short paragraphs: what problem this solves and the core idea (no history lessons).
2. **A visual** (flow / seq / table / compare / widget). Almost every topic should have one; put the best one `q: true`.
3. A concrete example (`callout kind:'example'`, or a worked mini-scenario) with real numbers/names.
4. Trade-offs: a `compare`, `table` or short `ul` ("+ / −").
5. One of: `callout real` (who does this), `callout warn`/`gotcha` (how it bites in production), `callout interview` (how to talk about it in a design discussion).
6. Optional deeper material → `details` block (collapsed; hidden in Quick mode).

Keep Quick mode excellent: its content is `tldr` + `points` + the `q:true` blocks. A reader who only reads those must still get the main idea and the key trade-off.

`overview`: one `flow` (chapter map: the big concepts and how they relate/answer each other), optionally a short `callout key` "The one idea of this chapter". It shows in both modes.

`cheatsheet.blocks`: what you'd want on a single page the night before an interview: a decision/comparison `table`, key numbers/formulas, a "which one should I pick when" guide. 1–3 blocks.

`recall`: 10–14 flashcards mixing *define*, *why*, *compare*, *what-goes-wrong*, and *scenario* questions ("A user updates their profile and immediately sees the old one. What happened and how do you fix it?"). Answers ≤ 3 sentences.

## Workflow & tools

Work in `/Users/rsablaniya/rahul/ddia-site/`. **Only create/edit your own file** `content/chNN.js` (other agents are editing other files at the same time; don't touch `js/`, `css/`, `tools/`, `index.html`, other chapters, or widgets). Do not run any git commands.

1. Read the entire chapter text (path in your task) before writing. Make a topic list that maps 1:1 onto the text's `##` sections.
2. Write the file in pieces so no single tool call is gigantic: `Write` the skeleton + first 2–3 topics ending with the marker comment `/*__NEXT_TOPICS__*/`, then repeatedly `Edit` that marker → `next topics … /*__NEXT_TOPICS__*/`; at the end replace the marker with nothing and add `cheatsheet` + `recall`. The file must stay valid JS at all times you validate.
3. Validate: `node tools/validate.js content/chNN.js` — fix **all errors**, and fix warnings when cheap (diagram overlaps/clipping, long labels, missing q blocks).
4. Look at it. Render and view the screenshot (use the `Read` tool on the PNG):
   `tools/shot.sh "index.html#/ch/NN" <scratchpad>/chNN.png 1280 6000 light read`
   Long pages: crop a window out of the tall PNG: `sips -c 1500 1280 --cropOffset <y> 0 in.png --out part.png` (y = pixel offset from top; repeat for different y). Also check Quick mode (`… dark quick`) once and the dark theme once. The script prints `NO JS ERRORS` or the error text.
   Look for: diagram nodes overlapping or text overflowing boxes, labels colliding with edges, edges crossing nodes, seq labels wider than arrows, empty/ugly topics. Fix them.
5. Finish with a short report: topics list, diagram count, widgets used, anything in the book you deliberately merged or skipped.

Scratch files (screenshots etc.) go in the scratchpad directory given in your task, never in the site folder.

## Reference

`tools/demo.html` renders `content/_demo.js`, which uses every block type with typical options — open it with `tools/shot.sh "tools/demo.html#/ch/01" <png> 1280 5800 light read` to see what each block looks like.
