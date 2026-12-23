/* Demo chapter exercising every block type. Loaded only by tools/demo.html — not part of the real site. */
DDIA.chapter({
  id: 'ch01', num: 1,
  title: 'Demo chapter',
  tagline: 'One example of every block type the renderer supports.',
  why: 'Use this page as a visual reference when writing real chapters. Every block type is shown with typical options.',
  overview: [
    { t: 'flow', cap: 'Chapter map', cols: 4, rows: 1,
      nodes: [
        { id: 'a', label: 'Reliable', sub: 'keep working', col: 0, row: 0, color: 'green' },
        { id: 'b', label: 'Scalable', sub: 'cope with growth', col: 1, row: 0, color: 'blue' },
        { id: 'c', label: 'Maintainable', sub: 'easy to change', col: 2, row: 0, color: 'purple' },
        { id: 'd', label: 'Good\nsystem', col: 3, row: 0, color: 'amber', shape: 'round' }
      ],
      edges: [{ from: 'a', to: 'd', curve: -30 }, { from: 'b', to: 'd' }, { from: 'c', to: 'd', curve: 30 }] }
  ],
  topics: [
    {
      id: 'text-blocks', title: 'Text-ish blocks',
      tldr: 'Paragraphs, lists, callouts, code, tables, comparisons, cards, steps and bars.',
      points: ['Quick mode shows only this TL;DR, these points and blocks with `q: true`.', 'Read mode shows everything.'],
      blocks: [
        { t: 'p', x: 'A paragraph with **bold**, *emphasis* and `inline code`. Keep paragraphs short — two to four sentences.' },
        { t: 'h', x: 'A sub-heading' },
        { t: 'ul', items: ['First point', 'Second point with **bold**', ['nested a', 'nested b'], 'Third point'] },
        { t: 'ol', items: ['Step one', 'Step two', 'Step three'] },
        { t: 'callout', kind: 'key', x: 'The single most important idea in this topic goes in a **key** callout.', q: true },
        { t: 'callout', kind: 'tip', x: 'A practical tip.' },
        { t: 'callout', kind: 'warn', x: 'A common mistake or pitfall.' },
        { t: 'callout', kind: 'example', title: 'Example', x: 'A concrete scenario: Alice posts a photo, Bob doesn’t see it yet.' },
        { t: 'callout', kind: 'real', x: 'Postgres, MySQL and MongoDB all do this by default.' },
        { t: 'callout', kind: 'interview', x: 'If asked “how would you scale reads?”, start with replicas and talk about replication lag.' },
        { t: 'code', lang: 'sql', cap: 'A SQL snippet', x: "SELECT name, count(*)\nFROM users -- comment\nWHERE age > 30 AND city = 'Berlin'\nGROUP BY name;" },
        { t: 'table', head: ['Level', 'Dirty read', 'Lost update', 'Write skew'], rows: [['Read committed', '✓ prevented', '✗ possible', '✗ possible'], ['Snapshot isolation', '✓ prevented', '⚠ depends', '✗ possible'], ['Serializable', '✓ prevented', '✓ prevented', '✓ prevented']], cap: 'Green = prevented, red = possible', q: true },
        { t: 'compare', left: { title: 'Leader-based', points: ['+ Simple to reason about', '+ No write conflicts', '- Leader is a bottleneck'] }, right: { title: 'Leaderless', points: ['+ No failover', '- Conflicts need resolving', 'Used by Dynamo-style stores'] } },
        { t: 'cards', items: [{ title: 'Hardware faults', x: 'Disks crash, RAM goes bad.' }, { title: 'Software errors', x: 'Bugs that correlate across nodes.' }, { title: 'Human errors', x: 'The leading cause of outages.' }] },
        { t: 'steps', items: [{ title: 'Client writes', x: 'to the leader' }, { title: 'Leader appends to log', x: 'then ships to followers' }, 'Followers apply in order'] },
        { t: 'bars', unit: ' bytes', items: [{ label: 'JSON', value: 81, color: 'red' }, { label: 'MessagePack', value: 66, color: 'amber' }, { label: 'Protocol Buffers', value: 33, color: 'green' }, { label: 'Avro', value: 32, color: 'green' }], cap: 'Same record, different encodings' },
        { t: 'tabs', tabs: [{ label: 'SQL', blocks: [{ t: 'code', lang: 'sql', x: 'SELECT * FROM t;' }] }, { label: 'Cypher', blocks: [{ t: 'code', lang: 'cypher', x: 'MATCH (a)-[:KNOWS]->(b) RETURN b' }] }] },
        { t: 'details', title: 'Go deeper: extra theory (hidden in Quick mode)', blocks: [{ t: 'p', x: 'Longer, optional material goes here.' }] }
      ]
    },
    {
      id: 'diagrams', title: 'Flow and sequence diagrams',
      tldr: 'Grid-based flow diagrams and step-through sequence diagrams.',
      points: ['Flow: place nodes on a col/row grid, connect with edges.', 'Sequence: list actors, then steps in order.'],
      blocks: [
        { t: 'flow', q: true, cap: 'Leader-based replication', cols: 4, rows: 2,
          nodes: [
            { id: 'c', label: 'Client', col: 0, row: 0.5, color: 'teal', shape: 'round' },
            { id: 'l', label: 'Leader', sub: 'accepts writes', col: 1, row: 0.5, color: 'blue' },
            { id: 'f1', label: 'Follower 1', col: 2.2, row: 0, color: 'gray', shape: 'db' },
            { id: 'f2', label: 'Follower 2', col: 2.2, row: 1, color: 'gray', shape: 'db' },
            { id: 'r', label: 'Reads\nany replica', col: 3.2, row: 0.5, color: 'green', w: 120 }
          ],
          groups: [{ label: 'Replicas', nodes: ['f1', 'f2'] }],
          edges: [
            { from: 'c', to: 'l', label: 'write' },
            { from: 'l', to: 'f1', label: 'replication log', color: 'blue' },
            { from: 'l', to: 'f2', style: 'dashed', color: 'blue' },
            { from: 'f1', to: 'r', color: 'green' }, { from: 'f2', to: 'r', color: 'green' }
          ] },
        { t: 'seq', q: true, cap: 'Synchronous replication: leader waits for follower', actors: [{ name: 'Client', color: 'teal' }, { name: 'Leader', color: 'blue' }, 'Follower 1', 'Follower 2'],
          steps: [
            { from: 'Client', to: 'Leader', label: 'write(x=1)' },
            { from: 'Leader', to: 'Follower 1', label: 'replicate', color: 'blue' },
            { from: 'Leader', to: 'Follower 2', label: 'replicate (slow)', color: 'blue', slow: true, dashed: true },
            { from: 'Follower 1', to: 'Leader', label: 'ack', dashed: true },
            { note: 'Leader waits for the sync follower only', over: ['Leader', 'Follower 1'] },
            { from: 'Leader', to: 'Client', label: 'ok', color: 'green' },
            { sep: 'leader crashes' },
            { crash: 'Leader' },
            { from: 'Client', to: 'Leader', label: 'write(x=2)', lost: true, color: 'red' },
            { from: 'Follower 1', to: 'Follower 1', label: 'promote self' }
          ] }
      ]
    },
    {
      id: 'widget', title: 'Interactive widget',
      tldr: 'Widgets are interactive simulations registered by name.',
      points: ['Reference with `{ t: "widget", name: "hello" }`.'],
      blocks: [{ t: 'widget', name: 'hello', cap: 'Try: drag the slider.', q: true }]
    }
  ],
  cheatsheet: { blocks: [{ t: 'table', head: ['Concept', 'One-liner'], rows: [['Replication', 'Copies of data on many nodes'], ['Partitioning', 'Split data across nodes']] }] },
  recall: [{ q: 'What is the difference between replication and partitioning?', a: 'Replication keeps **copies of the same data** on several nodes. Partitioning **splits** the dataset so each node holds a subset.' }, { q: 'Second question?', a: 'Second answer.' }]
});
DDIA.widget('hello', {
  title: 'Hello widget',
  mount(root, ctx) {
    const { ui } = ctx;
    const out = ui.out('Move the slider.');
    const s = ui.slider('Value', { min: 0, max: 100, value: 40, onInput: (v) => out.set(`Value is <b>${v}</b>`, v > 70 ? 'warn' : 'good') });
    root.append(ui.row(s.el, ui.button('Reset', () => s.set(40), 'primary')), out.el);
  }
});
