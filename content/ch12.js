DDIA.chapter({
  id: 'ch12',
  num: 12,
  title: 'The Future of Data Systems',
  tagline: 'Gluing specialised tools together around a log, keeping the result correct, and building it responsibly',
  why: 'Real applications never fit in one database: you end up with a primary store, a search index, a cache and a warehouse that all have to agree. This chapter pulls the whole book together into one design philosophy: derive everything from an ordered log, make every step idempotent, check integrity end to end, and remember that the data describes real people.',
  overview: [
    {
      t: 'flow', cols: 5, rows: 3, cw: 184,
      cap: 'The book in one picture: a log at the centre, derived views around it, audits closing the loop',
      nodes: [
        { id: 'app', label: 'Users & apps', col: 0, row: 1, color: 'teal', shape: 'round' },
        { id: 'log', label: 'Event log', sub: 'ordered, replayable', col: 1.5, row: 1, color: 'blue', shape: 'db' },
        { id: 'search', label: 'Search index', col: 3, row: 0, color: 'green', shape: 'db' },
        { id: 'cache', label: 'Cache / view', col: 3, row: 1, color: 'green', shape: 'db' },
        { id: 'ml', label: 'Analytics / ML', col: 3, row: 2, color: 'green', shape: 'db' },
        { id: 'read', label: 'Readers, UIs\n& devices', sub: 'query / subscribe', col: 4, row: 1, color: 'teal', shape: 'round', w: 140 },
        { id: 'audit', label: 'Audit job', sub: 're-derive and compare', col: 1.5, row: 2, color: 'purple' }
      ],
      edges: [
        { from: 'app', to: 'log', label: 'write + request ID', color: 'blue' },
        { from: 'log', to: 'search', label: 'derive', color: 'blue' },
        { from: 'log', to: 'cache', color: 'blue' },
        { from: 'log', to: 'ml', color: 'blue' },
        { from: 'search', to: 'read', color: 'green' },
        { from: 'cache', to: 'read', color: 'green' },
        { from: 'ml', to: 'read', color: 'green' },
        { from: 'audit', to: 'log', label: 'replay', style: 'dashed', color: 'purple' },
        { from: 'audit', to: 'ml', label: 'compare', style: 'dashed', color: 'purple' }
      ],
      groups: [{ label: 'Derived views (rebuildable)', nodes: ['search', 'cache', 'ml'], color: 'green' }]
    },
    {
      t: 'callout', kind: 'key', title: 'The one idea of this chapter',
      x: 'Keep **one ordered, durable record of what happened** and treat every other copy of the data as a **derived, rebuildable view**. Make each step deterministic and idempotent, carry a client-generated request ID end to end, check integrity continuously, and accept that a few constraints can be repaired after the fact instead of blocked up front.'
    }
  ],
  topics: [
    {
      id: 'derive-dont-dual-write',
      title: 'Data integration: combining tools by deriving data',
      tldr: 'No single store fits every access pattern, so keep one system of record and derive search, caches and analytics from an ordered stream of its changes. Never let the app write to several stores itself.',
      points: [
        'Every store is tuned for one pattern (OLTP, search, cache, warehouse), so real apps run several copies of the same data.',
        'Decide where data is written first; every other representation is derived from it, in the same order.',
        'Dual writes let two stores see concurrent writes in different orders, so they diverge permanently.',
        'CDC or event sourcing gives one ordering point; deterministic, idempotent consumers make recovery easy.',
        'Versus distributed transactions: log-based derivation is asynchronous and contains failures, but you lose read-your-writes by default.'
      ],
      blocks: [
        { t: 'p', x: 'A database that stores your orders is a poor full-text search engine, and a search index is a poor system of record. So most applications end up with the same data in several places: a primary database, a search index, a cache, a warehouse, maybe a recommender. The hard part is not choosing the tools but **keeping them in sync**.' },
        { t: 'p', x: 'The first question is always: *where is data written first, and what is derived from what?* If the app writes to the database **and** the search index itself (a **dual write**), neither store is in charge of ordering. Two concurrent updates can land in opposite orders in the two stores, and the mismatch never heals.' },
        {
          t: 'seq', q: true, cap: 'Dual write: two clients race, the stores disagree forever',
          actors: [{ name: 'Client 1', color: 'teal' }, { name: 'Client 2', color: 'teal' }, { name: 'Database', color: 'blue' }, { name: 'Search index', color: 'purple' }],
          steps: [
            { from: 'Client 1', to: 'Database', label: 'set title = A' },
            { from: 'Client 2', to: 'Database', label: 'set title = B' },
            { from: 'Client 2', to: 'Search index', label: 'set title = B' },
            { from: 'Client 1', to: 'Search index', label: 'set title = A', slow: true, dashed: true },
            { note: 'DB says B, index says A. Never repaired.', over: ['Database', 'Search index'], color: 'red' }
          ]
        },
        { t: 'p', x: 'The fix is to funnel all input through **one system that decides the order** and derive everything else by replaying that order. This is the same idea as state machine replication from the consensus chapter. It does not matter whether the ordered stream is a CDC feed from the database or an event-sourcing log; what matters is that there is one total order.' },
        {
          t: 'flow', cw: 184, cap: 'Derived data: one write path in, many views out',
          nodes: [
            { id: 'app', label: 'Application', col: 0, row: 1, color: 'teal', shape: 'round' },
            { id: 'db', label: 'System of record', sub: 'e.g. PostgreSQL', col: 1.3, row: 1, color: 'blue', shape: 'db' },
            { id: 'log', label: 'Change log', sub: 'CDC, commit order', col: 2.6, row: 1, color: 'amber' },
            { id: 'si', label: 'Search index', col: 3.9, row: 0, color: 'green', shape: 'db' },
            { id: 'ca', label: 'Cache', col: 3.9, row: 1, color: 'green', shape: 'db' },
            { id: 'wh', label: 'Warehouse', col: 3.9, row: 2, color: 'green', shape: 'db' }
          ],
          edges: [
            { from: 'app', to: 'db', label: 'all writes' },
            { from: 'db', to: 'log', label: 'capture', color: 'blue' },
            { from: 'log', to: 'si', color: 'amber' },
            { from: 'log', to: 'ca', color: 'amber' },
            { from: 'log', to: 'wh', color: 'amber' }
          ]
        },
        { t: 'widget', name: 'dataflow-derive', q: true, cap: 'Try: switch to Dual writes and break one write; then switch to Log + consumers, crash a view, resume it, and add a brand-new view that rebuilds from offset 0.' },
        { t: 'callout', kind: 'example', title: 'Postgres + Elasticsearch', x: 'With dual writes, a failed index call after a successful DB commit leaves a row you can never find. With CDC (for example Debezium into Kafka into an Elasticsearch sink), the database is the only writer; the index is a pure function of the change log, so you can drop it and rebuild it any time.' },
        { t: 'h', x: 'Derived data versus distributed transactions' },
        { t: 'p', x: 'Distributed transactions (2PC/XA) try to solve the same problem: make several systems agree. They differ in mechanism and failure behaviour.' },
        {
          t: 'table', q: true, head: ['', 'Distributed transaction (2PC / XA)', 'Log-based derived data'],
          rows: [
            ['Ordering of writes', 'Locks (mutual exclusion)', 'The log'],
            ['Exactly-once effect', 'Atomic commit', 'Deterministic retry + idempotence'],
            ['Read-your-writes', '✓ linearizable, immediate', '✗ asynchronous, lag by default'],
            ['When a participant is down', '✗ transaction aborts, failure spreads', '✓ log buffers, consumer catches up later'],
            ['Across heterogeneous systems', '⚠ needs XA support everywhere, slow', '✓ any consumer that can read a log']
          ],
          cap: 'Both aim at cross-system consistency; they pay in different currencies.'
        },
        { t: 'callout', kind: 'warn', x: 'Asynchronous derivation means a user may save a change and briefly not see it in the search results or cache. Read-your-writes is useful, so do not just tell people to "live with eventual consistency". Later topics show how to add stronger guarantees on top, such as waiting for the consumer to reach your write.' },
        { t: 'callout', kind: 'interview', x: '"How do you keep Elasticsearch in sync with MySQL?" Say: one writer (the DB), CDC into a log, an idempotent indexer that applies changes in order, and the ability to rebuild the index from a snapshot plus the log. Then name the trade-off: the index lags the DB by a small, bounded delay.' }
      ]
    },
    {
      id: 'limits-of-total-order',
      title: 'The limits of total ordering, and capturing causality',
      tldr: 'One totally ordered log is easy at small scale. Partitions, multiple datacenters, microservices and offline clients all break it, and then causal dependencies must be captured on purpose.',
      points: [
        'A total order means one leader sequencing everything. That is total order broadcast, equivalent to consensus, bounded by one node’s throughput.',
        'It breaks with partitioned logs, a leader per datacenter, per-service state in microservices, and offline-capable clients.',
        'If events are not causally related, their order does not matter; same-key events can share a partition.',
        'Causality can hide across systems: "unfriend" then "send message" may be processed in the wrong order.',
        'Partial fixes: logical timestamps, logging what the user saw (event IDs), conflict resolution. There is no silver bullet.'
      ],
      blocks: [
        { t: 'p', x: 'A single ordered log works nicely while one machine can handle all events; a single-leader database already is one. At larger scale the single sequencer becomes a bottleneck, and several real-world setups produce **no defined order** between events at all.' },
        {
          t: 'cards', q: true,
          items: [
            { title: 'Partitioned log', x: 'Order is defined inside a partition, never between two partitions.' },
            { title: 'Multi-datacenter', x: 'A leader per DC (to avoid cross-DC latency) means events in different DCs are unordered.' },
            { title: 'Microservices and offline clients', x: 'Each service owns its own durable state, and clients apply changes locally first, so there is no shared order between their events.' }
          ]
        },
        { t: 'p', x: 'When two events are **not causally related**, any order is fine. Updates to the same object are easy too: route them all to the same partition. The trouble is causal links that cross systems.' },
        {
          t: 'seq', q: true, cap: 'Lost causality: the ex-partner gets notified',
          actors: [{ name: 'Alice', color: 'teal' }, { name: 'Friends log', color: 'blue' }, { name: 'Messages log', color: 'blue' }, { name: 'Notifier', color: 'purple' }],
          steps: [
            { from: 'Alice', to: 'Friends log', label: 'unfriend(Bob)' },
            { from: 'Alice', to: 'Messages log', label: 'post "rude message"' },
            { from: 'Messages log', to: 'Notifier', label: 'new message' },
            { note: 'No unfriend seen yet, so it notifies Bob', over: ['Messages log', 'Notifier'], color: 'amber' },
            { from: 'Friends log', to: 'Notifier', label: 'unfriend(Bob)', slow: true, dashed: true },
            { note: 'The unfriend happened first, but the notifier saw it second. The notification is already sent.', over: ['Friends log', 'Notifier'], color: 'red' }
          ]
        },
        { t: 'p', x: 'The notification service is effectively a **join** between messages and the friend list, so this is the time-dependence of joins from the stream chapter. There is no clean general answer; these are the starting points:' },
        { t: 'ul', items: ['**Logical timestamps** give a total order without coordination, but receivers must still cope with out-of-order delivery and carry extra metadata.', '**Log what the user saw.** Record an event with a unique ID for the state shown before a decision, and let later events reference that ID (see "reads are events").', '**Conflict resolution** (CRDT-style merging) repairs state when events arrive in odd orders, but it cannot undo an external side effect such as a sent notification.'] },
        { t: 'callout', kind: 'gotcha', x: 'Total order broadcast is equivalent to consensus, and most consensus algorithms assume one node can order the whole stream. Scaling consensus beyond a single node, across datacenters, is still an open research problem. Be suspicious of any design that quietly assumes a global order.' },
        { t: 'callout', kind: 'interview', x: 'Say "ordering is per key, not global" early. Then ask which events actually depend on each other; usually only those need to share a partition, or carry a reference to the event they depend on.' }
      ]
    },
    {
      id: 'batch-stream-derived-state',
      title: 'Batch and stream processing: maintaining state and reprocessing',
      tldr: 'Batch and stream processors are the machinery that keeps derived data current. Because derivation is deterministic, you can replay history into a brand-new view and migrate gradually and reversibly.',
      points: [
        'Goal of integration: right data, right shape, right places. Batch and stream jobs do the consuming, joining, aggregating and writing.',
        'Same principles in both (pure functions, immutable inputs); the real difference is bounded vs unbounded input, and the line is blurring.',
        'Keep derived views asynchronous: failures stay local, whereas synchronous cross-system updates spread failures.',
        'Stream processing gives low-latency updates; batch reprocessing gives new views from old data and lets schemas change freely.',
        'Migrate by running old and new views side by side and shifting traffic gradually; every step is reversible.'
      ],
      blocks: [
        { t: 'p', x: 'Batch and stream processing share most ideas: deterministic functions of their input, treat input as immutable and output as append-only (or replaceable). Streams add managed, fault-tolerant state. The engines are converging too: Spark runs streams as **micro-batches**, while Flink runs batch as bounded streams.' },
        { t: 'p', x: 'Think of a pipeline that derives one thing from another, pushing state changes through functional code into the derived system. That could be a search index, a cache or a trained model. A relational database updates its secondary indexes synchronously inside the write transaction, but across systems the **asynchronous** way is what makes event-log designs robust: a fault in one consumer is contained, whereas a distributed transaction aborts if any participant fails.' },
        { t: 'h', x: 'Reprocessing for application evolution' },
        { t: 'p', x: 'Stream processing reflects new input quickly. Batch reprocessing takes everything that has accumulated and derives a *new view* of it. Without reprocessing you can only make small schema changes, like adding an optional field. With it, you can restructure a dataset into a completely different model.' },
        {
          t: 'flow', q: true, cw: 184, cap: 'Gradual migration: two derived views side by side, shift traffic, drop the old one',
          nodes: [
            { id: 'log', label: 'Event log /\nsource data', col: 0, row: 1, color: 'blue', shape: 'db' },
            { id: 'v1', label: 'View v1', sub: 'old schema', col: 1.5, row: 0, color: 'gray', shape: 'db' },
            { id: 'v2', label: 'View v2', sub: 'new schema, rebuilt', col: 1.5, row: 2, color: 'green', shape: 'db' },
            { id: 'rt', label: 'Traffic split', sub: '95% / 5% → 0% / 100%', col: 3, row: 1, color: 'amber' },
            { id: 'u', label: 'Users', col: 4, row: 1, color: 'teal', shape: 'round', w: 110 }
          ],
          edges: [
            { from: 'log', to: 'v1', label: 'old code', color: 'blue' },
            { from: 'log', to: 'v2', label: 'new code,\nreprocess all', color: 'green' },
            { from: 'v1', to: 'rt', label: '95%' },
            { from: 'v2', to: 'rt', label: '5%, growing', color: 'green' },
            { from: 'rt', to: 'u' }
          ]
        },
        { t: 'callout', kind: 'example', title: 'Dual-gauge railways', x: 'In 19th-century England, tracks of different gauges were converted by adding a **third rail**, so old and new trains could share the line during the transition. A derived view is your third rail: old and new schemas run together, and you can go back at any time.' },
        {
          t: 'compare',
          left: { title: 'Stream processing', sub: 'unbounded input', points: ['+ Low delay: views update as events arrive', '+ Keeps derived state continuously fresh', '- Windows, late events and state to manage'] },
          right: { title: 'Batch reprocessing', sub: 'bounded input', points: ['+ Rebuild a view from all history in one go', '+ Enables schema changes and bug-fix recovery', '- Latency of hours; only for catching up or migrating'] }
        },
        { t: 'callout', kind: 'tip', x: 'Reversibility is the real payoff. Because you always keep a working old view, you can try a risky change on 1% of users, watch it, and abort at no cost. Lower risk means you can ship improvements faster.' },
        { t: 'callout', kind: 'real', x: 'Kafka log replay plus Flink or Kafka Streams for incremental views; Spark or Flink batch jobs to bootstrap or backfill the same views; Apache Beam to write one pipeline that runs on either mode.' },
        { t: 'details', title: 'Go deeper: why secondary indexes are better asynchronous', blocks: [{ t: 'p', x: 'A partitioned store with secondary indexes either writes to several partitions (term-partitioned index) or reads from all of them (document-partitioned index). Either way cross-partition communication is more reliable and scalable when the index is maintained asynchronously, which is exactly the derived-data model.' }] }
      ]
    },
    {
      id: 'lambda-and-unifying',
      title: 'The lambda architecture, and unifying batch with stream',
      tldr: 'Lambda runs a fast approximate stream layer and a slow exact batch layer over the same events, then merges them; the cost is two codebases. Modern engines replay history through the same streaming code instead.',
      points: [
        'Lambda: append immutable events; a stream job gives quick approximate views, a batch job later recomputes the exact ones.',
        'Problems: the same logic written twice, merging two outputs is hard, and a full batch rerun gets expensive so it turns into incremental streaming anyway.',
        'It still popularised the right principles: derive views from immutable events and reprocess when needed.',
        'Unified approach needs: replay of history, exactly-once output, and event-time windowing in one engine.'
      ],
      blocks: [
        { t: 'p', x: 'If batch is good for reprocessing history and streams are good for the latest events, how do you combine them? The **lambda architecture** is one famous answer: record events in an append-only log, then run **two systems in parallel** over it. The stream layer gives a fast, approximate update. Later the batch layer recomputes a corrected version from the same events. The reasoning was that batch is simpler and less buggy, while stream processors were seen as less reliable.' },
        {
          t: 'flow', q: true, cw: 184, cap: 'Lambda: the same events feed two pipelines whose results are merged when you query',
          nodes: [
            { id: 'ev', label: 'Immutable\nevent log', col: 0, row: 1, color: 'blue', shape: 'db' },
            { id: 'ba', label: 'Batch layer', sub: 'Hadoop: exact, slow', col: 1.5, row: 0, color: 'gray' },
            { id: 'sp', label: 'Speed layer', sub: 'fast, approximate', col: 1.5, row: 2, color: 'amber' },
            { id: 'bv', label: 'Batch view', sub: 'hours old, correct', col: 3, row: 0, color: 'gray', shape: 'db' },
            { id: 'rv', label: 'Realtime view', sub: 'recent, approximate', col: 3, row: 2, color: 'amber', shape: 'db' },
            { id: 'mg', label: 'Merge at\nquery time', col: 4, row: 1, color: 'red' }
          ],
          edges: [
            { from: 'ev', to: 'ba' }, { from: 'ev', to: 'sp' },
            { from: 'ba', to: 'bv' }, { from: 'sp', to: 'rv' },
            { from: 'bv', to: 'mg' }, { from: 'rv', to: 'mg' }
          ]
        },
        { t: 'p', x: 'Lambda shaped data systems for the better, mainly by popularising immutable events and views you can rebuild. But in practice it hurts:' },
        { t: 'ul', items: ['**Two codebases for one logic.** Libraries that abstract over batch and stream help, but you still debug, tune and operate two systems.', '**Merging is hard.** Adding two counters is easy. Merging joins, sessionisation or non-time-series output is not.', '**Full reprocessing is expensive**, so the batch layer becomes hourly incremental batches, which brings back stragglers and window boundaries: the very complexity it was meant to avoid.'] },
        { t: 'h', x: 'The unified approach' },
        { t: 'p', x: 'Recent systems let one engine handle both live events and historical replay, which keeps lambda’s benefits without its duplication. Three features make that work:' },
        {
          t: 'table', q: true, head: ['Needed feature', 'Why', 'Examples'],
          rows: [
            ['Replay history through the same engine', 'One code path for live data and backfill', 'Kafka log replay; Flink reading files from HDFS or S3'],
            ['Exactly-once outputs', 'Result equals a fault-free run; partial output of failed tasks is discarded', 'Flink checkpoints, Kafka Streams transactions'],
            ['Event-time windowing', 'Processing time is meaningless when you replay old events', 'Apache Beam on Flink or Google Dataflow']
          ]
        },
        { t: 'callout', kind: 'interview', x: 'If asked about "real-time plus accurate" analytics, do not default to lambda. Propose one streaming pipeline over a replayable log (Kafka), event-time windows with a lateness allowance, and a backfill job that runs the same code over history. Mention lambda only to explain why you avoided it.' },
        { t: 'callout', kind: 'note', x: 'You will also hear "kappa architecture" for the streaming-only variant: keep a long-retention log and reprocess by replaying it through the new version of the same job.' }
      ]
    },
    {
      id: 'composing-storage',
      title: 'Unbundling databases: composing data storage technologies',
      tldr: 'A database’s own features (indexes, materialized views, replication) do the same job as ETL and stream pipelines across systems. Unbundling means building those features from separate tools glued together by an event log.',
      points: [
        'CREATE INDEX = consistent snapshot, scan and sort, catch up on the backlog, then stay in sync. New replicas and CDC bootstrap work the same way.',
        'Org-wide dataflow looks like one giant database: stream jobs are triggers and view maintenance, derived stores are index types.',
        'Federated databases unify reads (PostgreSQL foreign data wrappers); unbundling unifies writes (CDC + log).',
        'Log-based integration is loosely coupled: a slow consumer does not stall producers, and teams ship independently.',
        'Unbundling serves breadth, not depth. If one database does everything you need, just use it.'
      ],
      blocks: [
        { t: 'p', x: 'Look at what a database already does for you: secondary indexes, materialized views, replication logs, full-text indexes. Now look at what batch and stream jobs do: build search indexes, maintain materialized views, replicate changes into other systems. They are the **same features at a different scale**.' },
        { t: 'h', x: 'Creating an index, in two worlds' },
        {
          t: 'table', q: true, head: ['Step', 'Inside one database: CREATE INDEX', 'Unbundled: Postgres to Kafka to Elasticsearch'],
          rows: [
            ['1. Start from a consistent view', 'Snapshot of the table', 'Initial snapshot of the source DB (bulk load)'],
            ['2. Build the structure', 'Scan, extract the field, sort, write the index', 'Batch or stream job builds the search index'],
            ['3. Catch up', 'Replay writes made since the snapshot', 'Consume the change log from the snapshot’s offset'],
            ['4. Stay current', 'Update the index on every write', 'Consumer applies each change as it arrives']
          ],
          cap: 'Setting up a follower replica and bootstrapping CDC follow the same four steps.'
        },
        { t: 'p', x: 'So the dataflow across an organisation starts to look like one huge database: batch and stream jobs are elaborate triggers, stored procedures and materialized-view maintenance; the derived systems are different index types, only run by different teams on different machines. If no single data model fits all access patterns, there are two ways to make the pieces feel like one system:' },
        {
          t: 'compare', q: true,
          left: { title: 'Federated databases', sub: 'unify reads', points: ['One query interface over many stores (polystore)', 'Example: PostgreSQL foreign data wrappers; query engines like Trino', '+ Relational tradition: a high-level language and clean semantics', '- Says nothing about keeping writes in sync'] },
          right: { title: 'Unbundled databases', sub: 'unify writes', points: ['Make it easy to plug stores together via CDC and event logs', 'Unix philosophy: small tools, uniform interface (the log), composed', '+ Reliable propagation of every change to every store', '- Higher operational complexity'] }
        },
        { t: 'h', x: 'Why a log, not distributed transactions' },
        { t: 'p', x: 'Keeping writes to several stores in sync is the harder half. XA across systems written by different teams is fragile. An **ordered log with idempotent consumers** is a much simpler contract, and it buys loose coupling at two levels:' },
        {
          t: 'cards', items: [
            { title: 'System level', x: 'A slow or dead consumer does not hurt anyone: the log buffers, the others carry on, and the laggard catches up later. A transaction would turn that local fault into a global one.' },
            { title: 'Human level', x: 'Teams own, upgrade and operate their own components behind a simple, strongly ordered interface that fits almost any data.' }
          ]
        },
        { t: 'callout', kind: 'warn', title: 'Do not unbundle by default', x: 'Every extra system has its own learning curve, config and failure modes. A single integrated product often performs more predictably, and building for scale you do not need is premature optimisation. Unbundling pays off only when **no single tool satisfies all your requirements**, and databases remain essential as stream-processor state and as serving stores.' },
        { t: 'callout', kind: 'note', title: 'What is still missing', x: 'We lack a declarative "shell" for composing data systems. Imagine writing `mysql | elasticsearch` to mean "index every document and keep it updated forever" without custom glue code. Differential dataflow research (and systems built on it, such as Materialize) hints at declaring caches and views and letting the engine maintain them.' },
        { t: 'callout', kind: 'real', x: 'PostgreSQL FDW, Trino/Presto (federated reads). Debezium, Kafka Connect, Kafka Streams and Flink (unbundled write propagation).' }
      ]
    },
    {
      id: 'dataflow-apps',
      title: 'Designing applications around dataflow',
      tldr: 'Treat application code as derivation functions that react to state changes and emit new state, like spreadsheet formulas. Keep stateless code and durable state separate, and connect them with ordered, reliable streams.',
      points: [
        'Every derived dataset is a function of another: index, full-text search, ML model, cache. Standard functions are built into databases; custom ones need your code.',
        'Databases make poor hosts for app code (versioning, deploys, monitoring), so run code in containers and keep state in databases.',
        'But databases are passive: you can only poll. Dataflow inverts this so that code reacts to changes.',
        'Derived-data feeds need ordering and loss-free delivery, which is stricter than a job queue.',
        'Stream operators vs microservices: one-way async streams instead of sync RPC. The fastest network call is no network call.'
      ],
      blocks: [
        { t: 'p', x: 'Every derived dataset comes from a **derivation function** applied to a source. A secondary index picks columns and sorts them. A search index runs language processing and builds an inverted index. An ML model is derived from training data by feature extraction and training. A cache holds data shaped exactly as the UI needs it.' },
        {
          t: 'table', head: ['Derived data', 'Derivation function', 'Built into the database?'],
          rows: [
            ['Secondary index', 'Pick fields, sort', '✓ CREATE INDEX'],
            ['Full-text index', 'Tokenise, stem, synonyms, inverted index', '⚠ basics only; real tuning is app-specific'],
            ['ML model', 'Feature extraction + training', '✗ custom code'],
            ['UI cache', 'Aggregate into display shape', '✗ custom code; changes with the UI']
          ]
        },
        { t: 'p', x: 'Custom derivations are where databases struggle: triggers and stored procedures exist but feel bolted on, and databases are poor deployment environments (dependencies, version control, rolling upgrades, monitoring, calling external services). Tools like Docker, Kubernetes and YARN exist precisely to run code. So the common split is **stateless app servers + a database that holds all state**, "the separation of Church and state".' },
        { t: 'p', x: 'The catch: the database is a passive shared variable. Most languages and databases cannot tell you when a value changed, so you poll. **Dataflow flips that.** State changes in one place trigger code that produces state changes elsewhere, the way editing a spreadsheet cell recomputes every formula that depends on it. The difference from a spreadsheet is that production systems must be fault-tolerant, scalable and durable.' },
        {
          t: 'table', q: true, head: ['', 'Async job queue', 'Derived-data feed'],
          rows: [
            ['Order of messages', 'Usually irrelevant', '✓ essential: all views must apply changes in the same order'],
            ['Redelivery after failure', 'Any order is fine', '✗ out-of-order redelivery corrupts the view'],
            ['Losing one message', 'Retry or give up', '✗ view permanently out of sync with its source'],
            ['Good fit', 'RabbitMQ, SQS, task workers', 'Log-based broker (Kafka) + durable stream processor']
          ],
          cap: 'Maintaining derived data is stricter than job execution. In-memory actor mailboxes lose messages on a crash.'
        },
        { t: 'h', x: 'Stream operators versus microservices' },
        { t: 'p', x: 'Both give loose coupling between teams. The difference is the channel: **synchronous request/response** versus **one-way asynchronous streams**. A purchase in a different currency needs the current exchange rate:' },
        {
          t: 'tabs', q: true,
          tabs: [
            {
              label: 'Microservices (RPC)', blocks: [{
                t: 'flow', cap: 'Every purchase makes a network call; if the rate service is down or slow, so are purchases.',
                nodes: [
                  { id: 'c', label: 'Customer', col: 0, row: 0, color: 'teal', shape: 'round' },
                  { id: 'p', label: 'Purchase service', col: 1.4, row: 0, color: 'blue' },
                  { id: 'r', label: 'Exchange-rate\nservice', col: 3.1, row: 0, color: 'purple' }
                ],
                edges: [{ from: 'c', to: 'p', label: 'buy' }, { from: 'p', to: 'r', label: 'sync call / purchase', color: 'red' }]
              }]
            },
            {
              label: 'Dataflow (stream join)', blocks: [{
                t: 'flow', cap: 'Rate updates stream in ahead of time; the purchase does a local lookup, with no network call.',
                nodes: [
                  { id: 's', label: 'Rate updates', sub: 'stream', col: 0, row: 0, color: 'amber', shape: 'round' },
                  { id: 'l', label: 'Local rate table', col: 1.4, row: 0, color: 'green', shape: 'db' },
                  { id: 'c', label: 'Customer', col: 0, row: 1, color: 'teal', shape: 'round' },
                  { id: 'p', label: 'Purchase service', col: 1.4, row: 1, color: 'blue' }
                ],
                edges: [{ from: 's', to: 'l', label: 'subscribe, upsert', color: 'amber' }, { from: 'l', to: 'p', label: 'local read', color: 'green' }, { from: 'c', to: 'p', label: 'buy' }]
              }]
            }
          ]
        },
        { t: 'callout', kind: 'key', q: true, x: 'Replace "ask another service now" with "subscribe to its changes and keep a local copy". It is faster, more fault-tolerant, and closer to the spreadsheet model. The fastest and most reliable network request is no network request.' },
        { t: 'callout', kind: 'gotcha', x: 'The join is **time-dependent**. If you replay the purchases tomorrow, the exchange rate has changed, so to reproduce the original output you need the historical rate at purchase time. This applies whether you query a service or join a stream.' },
        { t: 'callout', kind: 'real', x: 'Kafka Streams and Flink run your own code as stream operators with managed state; Kleppmann’s name for this style was "turning the database inside out".' }
      ]
    },
    {
      id: 'write-read-path',
      title: 'Observing derived state: write path, read path, materialized views, caches',
      tldr: 'The write path is precomputation done eagerly on arrival; the read path is work done lazily on request. Indexes, caches and materialized views are just a dial that moves work between the two.',
      points: [
        'Write path: all the processing done when data arrives, whether or not anyone asks. Read path: work done only when someone queries.',
        'The derived dataset is where they meet. Pick the boundary by trading write cost against read cost.',
        'No index = cheap writes, expensive scans. Precompute every possible query = infinite writes. A cache of common queries is the middle.',
        'The Twitter timeline (fan-out on write for most users, on read for celebrities) is exactly this trade-off.'
      ],
      blocks: [
        { t: 'p', x: 'Once you build derived datasets, why do you build them? To query them later. Split the journey of data in two. The **write path** is everything that happens as data enters: stages of batch and stream processing until every derived dataset has absorbed it. The **read path** is what happens when a user asks: fetch from a derived dataset, maybe post-process, build the response. In functional programming terms: write path is eager evaluation, read path is lazy evaluation.' },
        {
          t: 'flow', q: true, cw: 184, cap: 'The derived dataset is the meeting point of write path and read path',
          nodes: [
            { id: 'w', label: 'New data', col: 0, row: 0, color: 'teal', shape: 'round', w: 120 },
            { id: 'pw', label: 'Process on write', sub: 'stream / batch', col: 1, row: 0, color: 'blue' },
            { id: 'd', label: 'Derived dataset', sub: 'index, cache, view', col: 2, row: 0, color: 'green', shape: 'db' },
            { id: 'pr', label: 'Process on read', sub: 'filter, merge, rank', col: 3, row: 0, color: 'blue' },
            { id: 'q', label: 'Query', col: 4, row: 0, color: 'teal', shape: 'round', w: 110 }
          ],
          edges: [{ from: 'w', to: 'pw' }, { from: 'pw', to: 'd', color: 'green' }, { from: 'd', to: 'pr' }, { from: 'q', to: 'pr', label: 'asks' }],
          groups: [{ label: 'Write path (eager)', nodes: ['w', 'pw'], color: 'blue' }, { label: 'Read path (lazy)', nodes: ['pr', 'q'], color: 'teal' }]
        },
        { t: 'p', x: 'Take search. With **no index**, writes are free but each query scans everything like `grep`. With an **inverted index**, each write updates many term entries, but a query is a few lookups plus boolean logic. You could precompute the answer to **every possible query**, making reads trivial, but the set of possible queries is effectively infinite. The practical middle is to precompute only the **most common queries**: that is a cache, or equivalently a materialized view that must be refreshed when new documents match.' },
        {
          t: 'table', q: true, head: ['Strategy', 'Work on the write path', 'Work on the read path'],
          rows: [
            ['No index (scan)', '✓ none', '✗ scan all documents'],
            ['Inverted index', '~ update entries for every term', '~ look up terms, apply AND/OR'],
            ['Cache of popular queries', '~ index plus invalidate/refresh cached results', '✓ mostly one lookup'],
            ['Precompute all queries', '✗ unbounded time and storage', '✓ trivial']
          ],
          cap: 'Caches, indexes and materialized views shift the boundary between the two paths.'
        },
        { t: 'callout', kind: 'example', title: 'Twitter home timelines', x: 'Fan-out on write precomputes each follower’s timeline when someone tweets (more write work, fast reads). For celebrities with millions of followers that is too expensive, so their tweets are merged in **at read time**. Same dial, set differently per user.' },
        { t: 'callout', kind: 'tip', x: 'To decide where to put the boundary, ask: how often is this read versus written, how predictable are the queries, and how stale can the result be? High read-to-write ratio and predictable queries mean push work to the write path.' },
        { t: 'callout', kind: 'interview', x: 'Frame any caching or denormalisation question as "which side of the write/read boundary does the work go on, and who pays for it". It shows you understand it is a trade-off, not a free speed-up.' }
      ]
    },
    {
      id: 'client-push',
      title: 'Stateful clients, pushing changes, and end-to-end event streams',
      tldr: 'Extend the write path all the way to the end-user device. Treat client state as a cache of server state and subscribe to a stream of changes instead of reloading or polling.',
      points: [
        'Classic browsers are stateless clients, so a loaded page is a stale cache until you reload or poll.',
        'Offline-first apps keep a local database and sync in the background: on-device state is a replica, the pixels are a materialized view.',
        'Server-sent events and WebSockets let the server push changes. First load uses the read path, then a stream takes over.',
        'A reconnecting device resumes from its last offset, exactly like a log consumer.',
        'Obstacle: databases and frameworks assume request/response, and few offer "subscribe to changes".'
      ],
      blocks: [
        { t: 'p', x: 'The client/server model, with stateless clients and a server that owns the data, is so standard that we forget it is a choice. Single-page apps and mobile apps now hold lots of local state, and **offline-first** apps work against a local database and sync when the network is there. That reframes things: on-device state is a **cache of server state**, and what is on screen is a materialized view of local model objects.' },
        { t: 'p', x: 'Today that cache is usually stale: the browser reads once and never learns about later changes (RSS-style feeds are basically polling). But server-sent events and WebSockets keep a connection open so the server can push changes. In write-path terms, you are **extending the write path to the end user**. The client loads initial state through a normal read, then relies on a stream of updates.' },
        {
          t: 'flow', q: true, cap: 'An end-to-end write path: from one user’s click to another user’s screen',
          nodes: [
            { id: 'a', label: 'Device A', sub: 'user action', col: 0, row: 0, color: 'teal', shape: 'round' },
            { id: 'l', label: 'Event log', col: 1.4, row: 0, color: 'blue', shape: 'db' },
            { id: 's', label: 'Stream processors', col: 2.8, row: 0, color: 'blue' },
            { id: 'v', label: 'Derived view', col: 2.8, row: 1, color: 'green', shape: 'db' },
            { id: 'b', label: 'Device B', sub: 'local replica + UI', col: 0, row: 1, color: 'teal', shape: 'round' }
          ],
          edges: [
            { from: 'a', to: 'l', label: 'event' },
            { from: 'l', to: 's' },
            { from: 's', to: 'v' },
            { from: 'v', to: 'b', label: 'push: SSE / WebSocket', color: 'green' },
            { from: 'b', to: 'v', label: 'initial read', style: 'dashed', color: 'gray' }
          ]
        },
        {
          t: 'seq', cap: 'Offline is solved like a Kafka consumer: resume from your last offset',
          actors: [{ name: 'Device', color: 'teal' }, { name: 'Server log', color: 'blue' }],
          steps: [
            { from: 'Device', to: 'Server log', label: 'load snapshot' },
            { from: 'Server log', to: 'Device', label: 'state @ offset 100', dashed: true },
            { from: 'Server log', to: 'Device', label: 'push event 101', color: 'green' },
            { sep: 'device goes offline' },
            { note: 'Events 102 to 104 are logged on the server', over: ['Server log'], color: 'amber' },
            { sep: 'device reconnects' },
            { from: 'Device', to: 'Server log', label: 'subscribe from 101' },
            { from: 'Server log', to: 'Device', label: 'replay 102 to 104', color: 'green' }
          ]
        },
        { t: 'p', x: 'UI toolkits are already halfway there. Elm and the React/Flux/Redux family manage client state by consuming a **stream of events** (user input, server responses), structured like event sourcing. Plugging server-pushed state changes into that same pipeline is the natural next step. Chat apps and multiplayer games already work this way. Most other apps do not, because request/response is deeply ingrained in databases, libraries and protocols, and few datastores can answer "give me a stream of changes to this query".' },
        { t: 'callout', kind: 'real', x: 'Firebase / Firestore listeners, WebSocket-based chat and collaboration tools, and local-first sync engines all treat the client as a subscriber to a log of changes.' },
        { t: 'callout', kind: 'interview', x: 'For "real-time dashboard" or "live collaboration" prompts, propose: initial snapshot via a normal read, then SSE or WebSocket push of changes tagged with an offset, and resume from that offset on reconnect. Mention that pushing is a design choice about staleness, not just a UI feature.' }
      ]
    },
    {
      id: 'reads-are-events',
      title: 'Reads are events too, and multi-partition processing',
      tldr: 'Model read requests as events routed through the same stream processor as writes: a read becomes a stream-table join. That records what users saw and lets stream infrastructure run queries spanning many partitions.',
      points: [
        'Usually writes go through a log and reads hit the store directly. The alternative: send reads through the stream processor too.',
        'A one-off read is a join that forgets the request; a subscription is a persistent join against future events.',
        'Logging reads captures what the user saw before deciding (price, shipping date): causality and provenance, at a storage and I/O cost.',
        'Multi-partition queries can run as multi-stage dataflow reusing stream partitioning and joins, e.g. fraud scoring or URL reach.',
        'If a database can do the multi-partition join itself, prefer it.'
      ],
      blocks: [
        { t: 'p', x: 'In the usual design, writes pass through an event log into a store, while reads are transient network requests straight to that store. A more uniform design treats **reads as events as well**. Both read events and write events flow to the same stream operator; for each read event the operator emits the result to an output stream. That is a **stream-table join** between the stream of queries and the state, and it needs the same co-partitioning by key as any stream join.' },
        {
          t: 'flow', q: true, cw: 184, cap: 'Serving a read = joining a query event with state; a subscription is a join that never ends',
          nodes: [
            { id: 'w', label: 'Write events', col: 0, row: 0, color: 'blue', shape: 'round' },
            { id: 'r', label: 'Read events', sub: 'queries, subscribes', col: 0, row: 1.6, color: 'teal', shape: 'round' },
            { id: 'p', label: 'Stream processor', sub: 'state partitioned by key', col: 2, row: 0.8, color: 'blue', shape: 'db' },
            { id: 'o', label: 'Output stream', sub: 'responses', col: 4, row: 0.8, color: 'green', shape: 'round' }
          ],
          edges: [{ from: 'w', to: 'p', label: 'update state', color: 'blue' }, { from: 'r', to: 'p', label: 'join with state', color: 'teal' }, { from: 'p', to: 'o', label: 'result events', color: 'green' }]
        },
        { t: 'callout', kind: 'example', title: 'What did the customer see?', x: 'An online shop shows an estimated shipping date and stock status. Both influence whether someone buys. If you log the *read* that produced those numbers, you can later reconstruct what the customer saw, to debug a dispute or analyse conversion. Without it that information is gone.' },
        { t: 'p', x: 'Logging reads costs storage and I/O, and optimising that is open research. But if you already log requests for operations, making that log the source of truth is a small step.' },
        { t: 'h', x: 'Multi-partition data processing' },
        { t: 'p', x: 'Single-partition lookups do not need this machinery. It becomes interesting for queries that combine data from **many partitions**, where you can lean on the message routing, partitioning and join infrastructure that stream processors already have.' },
        {
          t: 'flow', cap: 'Fraud scoring: one purchase event is joined with several differently partitioned reputation stores',
          nodes: [
            { id: 'pe', label: 'Purchase\nevent', col: 0, row: 1, color: 'teal', shape: 'round', w: 120 },
            { id: 'j1', label: 'Join: IP', col: 1, row: 1, color: 'blue' },
            { id: 'j2', label: 'Join: email', col: 2, row: 1, color: 'blue' },
            { id: 'j3', label: 'Join: address', col: 3, row: 1, color: 'blue' },
            { id: 'sc', label: 'Risk score', col: 4, row: 1, color: 'amber', shape: 'round', w: 120 },
            { id: 's1', label: 'IP reputation', sub: 'by IP', col: 1, row: 0, color: 'gray', shape: 'db' },
            { id: 's2', label: 'Email reputation', sub: 'by email', col: 2, row: 0, color: 'gray', shape: 'db' },
            { id: 's3', label: 'Address reputation', sub: 'by address', col: 3, row: 0, color: 'gray', shape: 'db' }
          ],
          cw: 184,
          edges: [
            { from: 'pe', to: 'j1' }, { from: 'j1', to: 'j2' }, { from: 'j2', to: 'j3' }, { from: 'j3', to: 'sc' },
            { from: 's1', to: 'j1', color: 'gray' }, { from: 's2', to: 'j2', color: 'gray' }, { from: 's3', to: 'j3', color: 'gray' }
          ]
        },
        { t: 'p', x: 'Another example: Storm’s distributed RPC was used to count how many people saw a URL on Twitter, which is the union of the follower sets of everyone who tweeted it, across many partitions. MPP databases do the same internally with their query execution graphs.' },
        { t: 'callout', kind: 'tip', x: 'If a database already provides the multi-partition join you need, use that. Treating queries as streams is an option for when you hit the limits of off-the-shelf systems, not a default.' }
      ]
    },
    {
      id: 'end-to-end-argument',
      title: 'The end-to-end argument: exactly-once and duplicate suppression',
      tldr: 'TCP, database transactions and stream processors each dedupe only their own hop. To make an operation take effect once, the client must generate a unique request ID that travels end to end and is enforced by the final store.',
      points: [
        '"Exactly-once" means the effect is the same as if no fault occurred, even though the operation may have been retried. Idempotence is the main tool.',
        'You cannot tell a lost request from a lost response, so retries are unavoidable and duplicates are a correctness risk.',
        'TCP dedupes per connection, a transaction is tied to a connection, and 2PC does not cover the browser-to-server hop.',
        'Fix: client-generated operation ID, passed through every layer, with a UNIQUE constraint at the end.',
        'End-to-end argument: only the endpoints can fully provide the function; lower layers help performance but never guarantee it. It holds for checksums and encryption too.'
      ],
      blocks: [
        { t: 'p', x: 'Using a database with serializable transactions does not make your application safe. A bug that writes wrong data, or one retried request, gets through any isolation level. The subtle case is **processing something twice**: you charge a card, the response is lost, and the client retries. Dropping the message loses data; retrying risks a duplicate. The goal is **exactly-once effect**, usually via **idempotence**: executing it once or ten times has the same result.' },
        { t: 'p', x: 'Making a non-idempotent operation idempotent takes real work, such as keeping the set of operation IDs that already updated a value and fencing out the old node after a failover. And the retries can come from anywhere along the path.' },
        {
          t: 'tabs', q: true,
          tabs: [
            {
              label: 'No request ID', blocks: [{
                t: 'seq', cap: 'Each layer sees the retry as a brand-new request',
                actors: [{ name: 'Client', color: 'teal' }, { name: 'Server', color: 'blue' }, { name: 'Database', color: 'gray' }],
                steps: [
                  { from: 'Client', to: 'Server', label: 'POST /pay $10' },
                  { from: 'Server', to: 'Database', label: 'charge $10 (tx 1)' },
                  { from: 'Database', to: 'Server', label: 'committed', dashed: true },
                  { from: 'Server', to: 'Client', label: '200 OK', lost: true, color: 'red' },
                  { note: 'Timeout. User taps "retry".', over: ['Client'], color: 'amber' },
                  { from: 'Client', to: 'Server', label: 'POST /pay $10' },
                  { from: 'Server', to: 'Database', label: 'charge $10 (tx 2)' },
                  { note: 'Customer charged $20', over: ['Server', 'Database'], color: 'red' }
                ]
              }]
            },
            {
              label: 'With request ID', blocks: [{
                t: 'seq', cap: 'The same ID on the retry lets the database recognise the duplicate',
                actors: [{ name: 'Client', color: 'teal' }, { name: 'Server', color: 'blue' }, { name: 'Database', color: 'gray' }],
                steps: [
                  { from: 'Client', to: 'Server', label: 'POST /pay id=7f3a' },
                  { from: 'Server', to: 'Database', label: 'INSERT id=7f3a + charge' },
                  { from: 'Server', to: 'Client', label: '200 OK', lost: true, color: 'red' },
                  { note: 'Timeout. Retry with the SAME id.', over: ['Client'], color: 'amber' },
                  { from: 'Client', to: 'Server', label: 'POST /pay id=7f3a' },
                  { from: 'Server', to: 'Database', label: 'INSERT id=7f3a' },
                  { from: 'Database', to: 'Server', label: 'UNIQUE violation', dashed: true, color: 'red' },
                  { from: 'Server', to: 'Client', label: '200 OK (stored result)', color: 'green' }
                ]
              }]
            }
          ]
        },
        { t: 'widget', name: 'idempotency', q: true, cap: 'Try: drop the acknowledgement so the client retries, with and without protection. Then crash a consumer before it commits its offset and watch redelivery.' },
        { t: 'code', lang: 'sql', cap: 'Duplicate suppression with a client-supplied ID', x: `-- request_id is generated by the CLIENT and re-sent on every retry
ALTER TABLE payments ADD UNIQUE (request_id);

BEGIN;
INSERT INTO payments (request_id, from_acct, to_acct, amount)
VALUES ('0286fdb8-d7e1-423f-b40b-792b3608036c', 4321, 1234, 11.00);
UPDATE accounts SET balance = balance + 11.00 WHERE id = 1234;
UPDATE accounts SET balance = balance - 11.00 WHERE id = 4321;
COMMIT;  -- a retry violates UNIQUE, the INSERT fails, the tx aborts` },
        { t: 'p', x: 'A database can enforce a uniqueness constraint correctly even at weak isolation, unlike an application-level "check, then insert" that breaks under write skew. Note too that the `payments` table is really an **event log**: the balance updates are derivable from it and could run in a downstream consumer, as long as the ID guarantees each event is applied once.' },
        { t: 'h', x: 'The end-to-end argument' },
        { t: 'p', x: 'Saltzer, Reed and Clark (1984) stated the general rule: a function can be implemented completely and correctly only with the knowledge and help of the **endpoints** of the communication, so offering it inside the lower layers is at best a performance optimisation. TCP dedup, a transaction, and a stream processor’s exactly-once guarantee each cover one hop. A user retrying from their phone crosses all of them.' },
        {
          t: 'table', head: ['Layer', 'What it protects', 'What slips through'],
          rows: [
            ['TCP sequence numbers', 'Duplicate packets within one connection', 'A new connection after reconnect'],
            ['DB transaction', 'Atomic effect within one connection', 'A retried request that opens a new transaction'],
            ['2PC / atomic commit', 'In-doubt transaction after coordinator reconnect', 'The user’s browser resubmitting the form'],
            ['Stream processor exactly-once', 'Messages inside the pipeline', 'Duplicate requests entering from outside it'],
            ['Client request ID + UNIQUE', '✓ all of the above, end to end', 'Needs every hop to pass the ID through']
          ]
        },
        {
          t: 'cards', items: [
            { title: 'Duplicates', x: 'Request IDs generated by the end client and enforced at the final store.' },
            { title: 'Corruption', x: 'Ethernet and TCP checksums miss bugs and bad disks, so you need end-to-end checksums.' },
            { title: 'Security', x: 'WiFi and TLS protect a hop; only end-to-end encryption and authentication protect against a compromised server.' }
          ]
        },
        { t: 'callout', kind: 'key', q: true, x: '**At-least-once delivery + idempotent processing = effectively-once.** The idempotency key must be created by the **end client** and carried through every layer. The low-level features (TCP, transactions) still matter because they make problems rarer, but they never replace the end-to-end check.' },
        { t: 'callout', kind: 'real', x: 'Stripe’s `Idempotency-Key` header and AWS client tokens are request IDs. Kafka’s idempotent producer and transactions give exactly-once only inside the Kafka pipeline.' },
        { t: 'callout', kind: 'interview', x: 'For any payment, order or booking API: say "client-generated idempotency key, stored with a unique constraint, and the retry returns the stored result." It is one of the highest-value sentences in a design interview.' }
      ]
    },
    {
      id: 'enforcing-constraints',
      title: 'Enforcing constraints: uniqueness, log-based processing, multi-partition requests',
      tldr: 'Uniqueness needs consensus: someone must pick the winner. Partition a log by the constrained value, and a single-threaded processor per partition decides deterministically and scales out. Cross-partition transfers use staged logs plus request IDs, with no atomic commit.',
      points: [
        'Unique usernames, seats, stock levels, non-negative balances and non-overlapping bookings are all the same problem: conflicting concurrent requests, one must lose.',
        'Immediate rejection requires consensus (single leader or partition owner); async multi-leader cannot do it.',
        'Scale by partitioning on the value that must be unique, e.g. hash(username).',
        'Log-based: request goes to a partition, a processor checks its local state, then emits success or rejection to an output stream the client watches.',
        'Multi-partition transfer: log one request, derive debit and credit instructions, dedupe each by request ID.'
      ],
      blocks: [
        { t: 'p', x: 'Take the hardest constraint, **uniqueness**. If two requests claim the same username at once, the system must decide which wins and reject the other. That decision is consensus. The common way to get it is one leader that makes all the decisions, which is fine until the node fails or the client is on the other side of the world. You can scale it out by **partitioning on the value that must be unique** (e.g. a hash of the username) so all conflicting requests land on the same partition. Asynchronous multi-leader replication is ruled out, because two leaders can both accept the same name.' },
        { t: 'h', x: 'Uniqueness through a log' },
        { t: 'p', x: 'A partition of a log is read sequentially by a single thread, which is exactly the property needed. If the log is partitioned by the contested value, the processor can say unambiguously which request came first.' },
        {
          t: 'seq', q: true, cap: 'Claiming a username through a partitioned log',
          actors: [{ name: 'Alice', color: 'teal' }, { name: 'Bob', color: 'teal' }, { name: 'Log partition', color: 'blue' }, { name: 'Processor', color: 'purple' }],
          steps: [
            { from: 'Alice', to: 'Log partition', label: 'claim "rahul"' },
            { from: 'Bob', to: 'Log partition', label: 'claim "rahul"' },
            { from: 'Log partition', to: 'Processor', label: '1st: Alice' },
            { note: 'Records "rahul" = Alice', over: ['Log partition', 'Processor'], color: 'amber' },
            { from: 'Processor', to: 'Alice', label: 'success', color: 'green', dashed: true },
            { from: 'Log partition', to: 'Processor', label: '2nd: Bob' },
            { from: 'Processor', to: 'Bob', label: 'rejected: taken', color: 'red', dashed: true }
          ]
        },
        { t: 'p', x: 'The client simply waits for a success or rejection message on the output stream. Throughput scales by adding partitions. The same principle covers many constraints: **route every write that might conflict to the same partition and process it sequentially**. The processor can apply any validation logic it likes.' },
        {
          t: 'table', head: ['Approach', 'Enforces immediately?', 'Cost'],
          rows: [
            ['Single DB with UNIQUE index', '✓ yes', '⚠ one node; failover needs consensus'],
            ['Partition by unique value + sequential processor', '✓ yes', '✓ scales out with partitions'],
            ['Distributed transaction per write', '✓ yes', '✗ slow and fragile across systems'],
            ['Async multi-leader', '✗ no, conflicts appear later', '✓ fast and available; compensate afterwards']
          ]
        },
        { t: 'h', x: 'Multi-partition request: a money transfer' },
        { t: 'p', x: 'The transfer touches three independent things: the request ID, the payer’s account and the payee’s account, likely in three partitions. Classic databases would need an atomic commit across them, forcing a total order against everything else and hurting throughput. With logs you get the same correctness differently:' },
        {
          t: 'flow', q: true, cw: 184, cap: 'Debit and credit derived from a single logged request; every stage dedupes by request ID',
          nodes: [
            { id: 'c', label: 'Client', sub: 'transfer + request ID', col: 0, row: 1, color: 'teal', shape: 'round' },
            { id: 'rl', label: 'Request log', sub: 'partition by request ID', col: 1, row: 1, color: 'blue', shape: 'db' },
            { id: 'pr', label: 'Processor', sub: 'deterministic', col: 2, row: 1, color: 'blue' },
            { id: 'ds', label: 'Debit stream', sub: 'partition by payer', col: 3, row: 0, color: 'amber', shape: 'round' },
            { id: 'cs', label: 'Credit stream', sub: 'partition by payee', col: 3, row: 2, color: 'amber', shape: 'round' },
            { id: 'ad', label: 'Apply debit', sub: 'dedupe by ID', col: 4, row: 0, color: 'green' },
            { id: 'ac', label: 'Apply credit', sub: 'dedupe by ID', col: 4, row: 2, color: 'green' }
          ],
          edges: [
            { from: 'c', to: 'rl' },
            { from: 'rl', to: 'pr' },
            { from: 'pr', to: 'ds', color: 'amber' },
            { from: 'pr', to: 'cs', color: 'amber' },
            { from: 'ds', to: 'ad' },
            { from: 'cs', to: 'ac' }
          ]
        },
        { t: 'p', x: 'Logging the request as **one message** avoids needing an atomic commit, because a single-object write is atomic almost everywhere: the request is in the log or it is not. If the processor crashes it resumes from its checkpoint and may emit duplicate instructions, but it is deterministic so they are identical, and the final stage drops them by ID. To also prevent overdrafts, add a processor partitioned by payer account that validates balances before the request enters the log.' },
        { t: 'callout', kind: 'warn', x: 'An application-level "SELECT, check, INSERT" is not a uniqueness constraint; under non-serializable isolation, two concurrent requests can both pass the check. Use a real UNIQUE constraint or a single sequential writer per key.' },
        { t: 'callout', kind: 'interview', x: '"Reserve a unique handle / seat / SKU unit at scale": partition by that key, one writer per key, answer asynchronously on an output stream (or synchronously by waiting on it). Mention you avoid cross-partition transactions by staging the work through logs.' }
      ]
    },
    {
      id: 'timeliness-and-integrity',
      title: 'Timeliness and integrity: correctness without coordination',
      tldr: '"Consistency" mixes two ideas: timeliness (fresh reads; violations heal) and integrity (no loss or corruption; violations are permanent). Dataflow keeps integrity strong without coordination, and many constraints can be fixed afterwards by apologising.',
      points: [
        'Timeliness violation = stale read = "eventual consistency". Integrity violation = lost, duplicated or contradictory data = "perpetual inconsistency".',
        'Integrity usually matters far more: a delayed card transaction is normal, money that vanishes is catastrophic.',
        'ACID bundles both. Event dataflow decouples them: asynchronous (weak timeliness) but strong integrity.',
        'Integrity recipe: one atomic message, deterministic derivation, client request ID everywhere, immutable events you can reprocess.',
        'Many business rules are loose by nature (overbooking, overselling): allow the violation, then compensate. Coordinate only where recovery is impossible.'
      ],
      blocks: [
        { t: 'p', x: 'A nice thing about ACID transactions is that they are linearizable: once committed, everyone sees the write. Unbundled stream pipelines are asynchronous, so a sender does not wait for its message to be processed (although it *can* wait on an output stream, as in the username example). It helps to split the single word "consistency" in two.' },
        {
          t: 'compare', q: true,
          left: { title: 'Timeliness', sub: 'users see an up-to-date state', points: ['Violation: stale read, "eventual consistency"', 'Temporary: wait and retry fixes it', 'Tools: linearizability, read-after-write, waiting on a stream', 'Example: yesterday’s card payment is not on the statement yet'] },
          right: { title: 'Integrity', sub: 'no data loss, no contradictions or false data', points: ['Violation: "perpetual inconsistency"', 'Permanent: needs detection and repair', 'Tools: atomicity, durability, idempotence, exactly-once, constraints', 'Example: statement balance is not the sum of its transactions'] }
        },
        { t: 'callout', kind: 'key', x: 'In most applications **integrity matters far more than timeliness**. A late update is annoying; money that disappears, or an index missing records, is a disaster. Design for integrity first and spend coordination only where timeliness truly needs it.' },
        { t: 'h', x: 'Integrity without distributed transactions' },
        { t: 'p', x: 'Event-based dataflow separates the two. Timeliness is not guaranteed, but integrity is central: exactly-once effect and idempotence keep events from being lost or applied twice. Four mechanisms combine to give integrity with no atomic commit protocol:' },
        { t: 'ol', items: ['Express the write as **a single message**, which is atomic to append (a natural fit for event sourcing).', 'Derive all other state from it with **deterministic** functions, like a stored procedure.', 'Pass a **client-generated request ID** through every stage for end-to-end dedupe.', 'Keep messages **immutable** and reprocess derived data when a bug is found.'] },
        { t: 'h', x: 'Loosely interpreted constraints' },
        { t: 'p', x: 'Strict uniqueness requires coordination, and stream processing cannot avoid that. But real businesses often tolerate **temporary violations** and fix them with a **compensating transaction**. Whether the apology is affordable is a business decision, not a technical one.' },
        {
          t: 'table', q: true, head: ['Domain', 'Strict: check before writing', 'Loose: write first, compensate'],
          rows: [
            ['Airline seats, hotel rooms', 'Never double-book', 'Overbook on purpose; rebook, refund, upgrade'],
            ['Warehouse stock', 'Reject when count hits 0', 'Accept the order; backorder, apologise, discount'],
            ['Bank withdrawals', 'Block any overdraft', 'Allow it; overdraft fee; daily limits bound the risk'],
            ['Usernames, seats at a venue', 'Reserve atomically', 'Both succeed, one gets "pick another"']
          ],
          cap: 'These systems still need integrity (no lost reservations, no vanished money), just not timely enforcement.'
        },
        { t: 'h', x: 'Coordination-avoiding systems' },
        { t: 'p', x: 'Combine the two observations (integrity without atomic commit; loose constraints) and you get **coordination-avoiding** systems: for example multi-leader replication across datacenters, replicated asynchronously, where each region keeps working if the others are down. They give up linearizability but keep strong integrity. Serializable transactions are still used, but at a small scope; XA across heterogeneous systems is not needed. Synchronous coordination is added only where recovery would be impossible.' },
        { t: 'callout', kind: 'key', x: 'Coordination reduces the apologies you owe for inconsistencies, but it also reduces availability and performance, which increases the apologies you owe for outages. You cannot get to zero apologies; look for the sweet spot.' },
        { t: 'callout', kind: 'interview', x: 'Ask "what does an apology cost?" before reaching for a strongly consistent design. Inventory, seat holds and balances may well be fine with optimistic writes plus compensation, but irreversible actions (shipping, emailing, paying out) deserve a real check first.' }
      ]
    },
    {
      id: 'trust-but-verify',
      title: 'Trust, but verify: auditing and auditable data systems',
      tldr: 'Hardware and software fail in rare ways our system models ignore (bit flips, silent disk corruption, DB bugs, broken backups). Build continuous end-to-end checks: immutable events, deterministic re-derivation, hashes and test restores.',
      points: [
        'System models treat some failures as impossible, but it is really a matter of probability: corruption at rest, DB constraint bugs and rowhammer-style bit flips do happen.',
        'ACID consistency assumes bug-free transactions; app code has far more bugs than database code.',
        'Auditing means reading data back and comparing: HDFS and S3 scrub replicas in the background; restore your backups regularly.',
        'Event-sourced dataflow is auditable: deterministic derivation lets you re-run and diff, hashes prove the log is intact, provenance is explicit.',
        'Check end to end: the more of the pipeline a check spans, the fewer places for corruption to hide. Checks also let you change systems with less fear.'
      ],
      blocks: [
        { t: 'p', x: 'Everything so far assumed some things can go wrong and others never will: processes crash and networks drop messages, but data that was `fsync`ed stays put and the CPU adds correctly. Those assumptions are reasonable, but they are *probabilities*, not laws. Run enough devices and rare things happen: crash reports that only random bit-flips explain, memory access patterns that flip bits (rowhammer), data silently rotting on disk, corruption that slips past TCP checksums.' },
        {
          t: 'cards', items: [
            { title: 'Hardware', x: 'Silent disk corruption, bit flips in memory, network corruption evading checksums.' },
            { title: 'Database bugs', x: 'Even mature databases have had broken unique constraints or serializable anomalies for a while.' },
            { title: 'Application bugs', x: 'Wrong data written, data deleted, weak isolation used unsafely, constraints never declared.' }
          ]
        },
        { t: 'p', x: 'Since corruption is inevitable sooner or later, you need a way to *find out*. Checking the integrity of data is called **auditing**. Mature storage systems do it: HDFS and S3 do not fully trust disks, so background processes continually read files back, compare replicas and rewrite them elsewhere. And if you want to be sure your backups work, you have to **restore from them** from time to time.' },
        { t: 'h', x: 'Designing for auditability' },
        { t: 'p', x: 'A multi-row transaction in a classic database is hard to interpret afterwards: the log shows inserts and updates, but not *why* they happened, and the application logic that decided them is gone. An event-sourced design records the user’s input as one immutable event and derives state from it deterministically. That gives you checks that are hard to do otherwise:' },
        {
          t: 'flow', q: true, cw: 184, cap: 'Audit by re-derivation: same events, same code, independent copy; any difference is a bug or corruption',
          nodes: [
            { id: 'ev', label: 'Event log', sub: 'hash-checked', col: 0, row: 1, color: 'blue', shape: 'db' },
            { id: 'pp', label: 'Production\npipeline', col: 1.5, row: 0, color: 'blue' },
            { id: 'pv', label: 'Production view', col: 3, row: 0, color: 'green', shape: 'db' },
            { id: 'ap', label: 'Audit pipeline', sub: 'redundant derivation', col: 1.5, row: 2, color: 'purple' },
            { id: 'sv', label: 'Shadow view', col: 3, row: 2, color: 'purple', shape: 'db' },
            { id: 'cp', label: 'Compare', sub: 'diff = alert', col: 4, row: 1, color: 'amber' }
          ],
          edges: [
            { from: 'ev', to: 'pp' }, { from: 'pp', to: 'pv' }, { from: 'ev', to: 'ap', color: 'purple' }, { from: 'ap', to: 'sv', color: 'purple' },
            { from: 'pv', to: 'cp' }, { from: 'sv', to: 'cp', color: 'purple' }
          ]
        },
        { t: 'code', lang: 'sql', cap: 'A cheap, practical audit: a nightly reconciliation job', x: `-- derived balances must equal the replayed ledger
SELECT a.id, a.balance, l.total
FROM accounts a
JOIN (SELECT account_id, SUM(delta) AS total
      FROM ledger GROUP BY account_id) l ON l.account_id = a.id
WHERE a.balance <> l.total;   -- any row returned = alert` },
        { t: 'p', x: 'Explicit dataflow makes **provenance** clear and also enables time-travel debugging: replay exactly the inputs that led to a surprising result. The key idea is the **end-to-end argument again**. Checking the whole pipeline, rather than each component, implicitly covers every disk, network, service and algorithm along the way. Continuous checks work like automated tests: because bugs surface quickly, changing the system or adopting a new storage technology becomes less scary.' },
        { t: 'details', title: 'Go deeper: cryptographic auditing, Merkle trees, blockchains', blocks: [{ t: 'p', x: 'A transaction log can be signed by a hardware security module, but that does not prove the right transactions entered it. Cryptocurrency and ledger systems are, from a data-systems view, replicated databases hosted by mutually distrusting parties who continuously check each other and agree through consensus. **Merkle trees** (trees of hashes) efficiently prove that a record is in a dataset; **certificate transparency** uses them to verify TLS certificates. The book is sceptical of proof-of-work (wasteful) and Byzantine fault tolerance, but finds the integrity-checking techniques promising for ordinary data systems, if made scalable.' }] },
        { t: 'callout', kind: 'real', x: 'S3 and HDFS background scrubbers, ZFS and database page checksums, Git (hash-linked history), Certificate Transparency logs, reconciliation jobs in payment systems.' },
        { t: 'callout', kind: 'interview', x: 'Add one line about **verification** to any critical design: reconciliation jobs, periodic restore drills, checksums on stored blobs, and the ability to re-derive and diff a view from the log. It signals senior thinking.' }
      ]
    },
    {
      id: 'predictive-analytics',
      title: 'Doing the right thing: predictive analytics',
      tldr: 'Systems that decide about people (loans, hiring, insurance, policing) learn from past data. They can codify its bias, hide behind opacity and trap people in feedback loops. Engineers share responsibility for the consequences.',
      points: [
        'At scale, an automated "no" can systematically shut someone out of jobs, credit or insurance, with little chance of appeal.',
        'Models infer patterns from history: biased data produces biased output, and proxies such as postcode or IP address leak protected traits.',
        'Credit scores say how you behaved; ML scores say how people like you behaved, which risks stereotyping. Individual predictions can simply be wrong.',
        'Feedback loops: a score lowers your chances, which lowers your score. Use systems thinking to anticipate them.',
        'Data and models should be our tools, not our masters. Someone must remain accountable.'
      ],
      blocks: [
        { t: 'p', x: 'Forecasting weather is one thing. Predicting whether a person will default, reoffend or make expensive claims directly affects their life. Organisations lean cautious: a missed opportunity is cheap, a bad loan is expensive, so "when in doubt, say no". Multiplied across many systems, someone wrongly labelled risky gets "no" over and over, a kind of **algorithmic prison**, without the presumption of innocence or a clear route to appeal.' },
        { t: 'h', x: 'Bias, accountability and opacity' },
        {
          t: 'cards', q: true,
          items: [
            { title: 'Bias', x: 'The system learns rules from data rather than having them written down. If the input is biased, the output usually amplifies it. Dropping a protected attribute does not help when postcode or IP address is a proxy for it.' },
            { title: 'Accountability', x: 'When a human errs, they can be questioned and the decision appealed. Who answers for a model? Can you explain its decision to a judge?' },
            { title: 'Statistics vs individuals', x: 'A correct population-level distribution says little about one person. Predictions are probabilistic and sometimes wrong for the individual in front of you.' }
          ]
        },
        { t: 'p', x: 'Algorithms are not automatically worse than people, and data-driven decisions might even be fairer to people overlooked by traditional processes. The risk is believing data launders bias away. Predictive systems **extrapolate the past**; if the past was discriminatory, they encode it. Wanting a better future takes human moral imagination.' },
        { t: 'h', x: 'Feedback loops' },
        {
          t: 'flow', q: true, cap: 'A self-reinforcing loop hidden behind "objective" scoring',
          nodes: [
            { id: 'a', label: 'Misfortune', sub: 'missed bill payments', col: 0, row: 0, color: 'amber' },
            { id: 'b', label: 'Credit score drops', col: 2, row: 0, color: 'red' },
            { id: 'c', label: 'Employers reject', sub: 'score used in hiring', col: 2, row: 1, color: 'red' },
            { id: 'd', label: 'No income', col: 0, row: 1, color: 'red' },
            { id: 'm', label: 'self-reinforcing', col: 1, row: 0.5, shape: 'text', color: 'plain' }
          ],
          edges: [{ from: 'a', to: 'b' }, { from: 'b', to: 'c' }, { from: 'c', to: 'd' }, { from: 'd', to: 'a' }]
        },
        { t: 'p', x: 'Recommendation systems have a gentler version: show people only what they already agree with and you build echo chambers. We cannot foresee every loop, but many consequences are predictable if you think about the **whole system including the people in it** (systems thinking). Does it amplify existing differences, or work against injustice?' },
        {
          t: 'table', q: true, head: ['Before shipping a model that decides about people, ask', 'Why'],
          rows: [
            ['Is the training data a record of past bias? Are there proxy features?', 'Models learn and amplify what is in the data'],
            ['Can a decision be explained, appealed and corrected?', 'Errors will happen; recourse must exist'],
            ['What does a false positive cost the person? A false negative cost the business?', 'Costs are rarely symmetric'],
            ['Does the output change the future input?', 'That is how feedback loops start'],
            ['Is there a human in the loop for high-stakes cases?', 'Accountability needs a person']
          ]
        },
        { t: 'callout', kind: 'key', x: 'Data and models are tools, not masters. Blind belief in the supremacy of data is dangerous, and the engineers who build these systems carry part of the responsibility.' }
      ]
    },
    {
      id: 'privacy-and-tracking',
      title: 'Doing the right thing: privacy, tracking and data as power',
      tldr: 'Collecting behavioural data is not neutral. When the user is not the customer, tracking becomes surveillance, consent is weak, and decisions about what to reveal move from the person to the company. Treat personal data as a liability: collect less, protect more, delete early.',
      points: [
        'Data a user enters to get a service is one thing; behaviour logged as a side effect to serve advertisers is another. Call the second what it is: surveillance.',
        'Consent is thin: policies are opaque, terms are one-sided, data about non-users is collected, and opting out of popular services has a real social cost.',
        'Privacy is a decision right over what to reveal to whom, not total secrecy. Surveillance transfers that right to the data collector.',
        'Behavioural data is an asset, and a hazard: breaches, compelled disclosure, sale on bankruptcy, and future governments.',
        'Like pollution after the Industrial Revolution, this will need law, culture change and engineering discipline.'
      ],
      blocks: [
        { t: 'p', x: 'There is a difference between a service that stores what you **told** it to (you are the customer) and one that records everything you do as a by-product (the advertisers are the customers). Tracking has good uses: search ranking from clicks, recommendations, A/B tests. But when business models push for ever finer profiles kept for ever, the relationship changes. The thought experiment: replace "data" with "surveillance" in your next architecture doc and see how it reads.' },
        {
          t: 'compare', q: true,
          left: { title: 'Data given for a service', sub: 'user is the customer', points: ['User knowingly entered it', 'Used to do what the user asked', 'Collection and purpose are easy to explain'] },
          right: { title: 'Behavioural tracking as exhaust', sub: 'advertisers are the customers', points: ['Logged as a side effect of other activity', 'Aggregated into long-lived profiles', 'Purpose serves a third party; user cannot negotiate'] }
        },
        { t: 'h', x: 'Why "they agreed to the terms" is not enough' },
        {
          t: 'cards', items: [
            { title: 'Opaque', x: 'Users cannot see what is collected, derived or retained, least of all in datasets combined from many sources.' },
            { title: 'One-sided', x: 'The service sets the terms, with no negotiation. And if a service is essential for social or professional life, declining it is a privilege only some can afford.' },
            { title: 'Collateral', x: 'Data about one person also reveals things about non-users who never agreed.' }
          ]
        },
        { t: 'p', x: '**Privacy is not secrecy**; it is the freedom to choose what to reveal to whom. Settings that control what *other users* see do not restrict what the service itself does with the data. Surveillance infrastructure moves that decision from the individual to the company. The scale is new: surveillance used to be manual and expensive; now it is automated, constant and cheap.' },
        { t: 'h', x: 'Data as asset, and as hazard' },
        { t: 'p', x: 'Behavioural data is sometimes called "exhaust", but if ads pay the bills, it is the product. Data brokers trade it; startups are valued on it; governments want it, by law or by theft; and when a company goes bankrupt, its personal data is sold with the furniture. So data is better thought of as a **toxic asset**. When you collect it, consider every possible future owner, not only today’s.' },
        { t: 'p', x: 'Bruce Schneier’s analogy: **data is the pollution of the information age**, and protecting privacy is its environmental challenge. The Industrial Revolution brought growth, and also dirty air and water, child labour and unsafe factories. Regulation raised costs for factories, and society as a whole benefited enormously. Data protection plays the same role. Law helps (the 1995 EU directive, since replaced by GDPR, required specific, explicit purposes and no excessive collection), but it runs against the "collect everything, find uses later" culture, so engineering culture must change as well.' },
        {
          t: 'table', q: true, head: ['Practice', 'What it looks like'],
          rows: [
            ['Data minimisation', 'Do not collect what you have no concrete use for'],
            ['Purpose limitation', 'Use data only for the purpose it was collected for'],
            ['Retention limits', 'Purge as soon as it is no longer needed (TTLs, deletion jobs)'],
            ['Deletion that really deletes', 'Immutable logs and derived copies make this hard: encrypt per user and delete the key ("crypto-shredding"), and track lineage into all derived views'],
            ['Cryptographic access control', 'Enforce who can read what with cryptography, not just policy'],
            ['Assume a breach', 'Collect little, encrypt at rest, and tell users plainly what you hold']
          ]
        },
        { t: 'callout', kind: 'gotcha', x: 'Event-sourced, append-only and heavily derived architectures are great for correctness but awkward for privacy: the same personal data lives in the log, caches, search index, warehouse and backups. Explicit dataflow helps because it shows where to delete, but plan for erasure (GDPR-style rights) from the start, not after the first request.' },
        { t: 'callout', kind: 'key', x: 'Remember that users are people, not metrics to optimise. How we handle data now is what later generations will judge us on, and ubiquitous surveillance is not inevitable.' }
      ]
    }
  ],
  cheatsheet: {
    title: 'Design principles of the whole book',
    blocks: [
      {
        t: 'table', cap: 'A one-page checklist for designing and reviewing a data-intensive system',
        head: ['Principle', 'Rule of thumb', 'Ch.'],
        rows: [
          ['State the goals', 'Reliable, scalable, maintainable. Describe load with percentiles, not averages', '1'],
          ['Model for the access pattern', 'Documents for self-contained trees, relational for joins, graph for connections', '2'],
          ['Match the storage engine to the workload', 'LSM for write-heavy, B-tree for read-heavy and in-place, columnar for analytics', '3'],
          ['Plan for evolution', 'Forward and backward compatible schemas; roll upgrades gradually', '4'],
          ['Replicate for availability and latency', 'Know the lag anomalies: read-your-writes, monotonic reads, causality', '5'],
          ['Partition for scale', 'Pick keys that avoid hotspots; know local vs global secondary index trade-offs', '6'],
          ['Use transactions deliberately', 'Know your isolation level and the anomalies it allows (write skew, lost update)', '7'],
          ['Assume partial failure', 'Timeouts, retries, unreliable clocks, fencing tokens; never trust a single node’s view', '8'],
          ['Use consensus, do not roll your own', 'Leader election, locks, uniqueness: etcd, ZooKeeper, or a database that wraps them', '9'],
          ['Derive, do not dual-write', 'One system of record, everything else derived from an ordered log (CDC or events)', '10, 11, 12'],
          ['Make processing idempotent', 'At-least-once delivery + idempotent handlers + a client-generated request ID end to end', '11, 12'],
          ['Prefer async derived views to distributed transactions', 'Strong integrity, weak timeliness; apologise for the rare constraint violation', '12'],
          ['Keep things reprocessable', 'Immutable inputs, deterministic functions, ability to rebuild any view from the log', '10, 11, 12'],
          ['Verify, do not just trust', 'Checksums, reconciliation, re-derive and diff, test restores', '12'],
          ['Treat data about people with respect', 'Minimise, limit purpose and retention, plan for deletion, ask who is harmed by errors', '12']
        ]
      },
      {
        t: 'table', cap: 'Problem to technique (the toolbox from this chapter)',
        head: ['Problem', 'Technique'],
        rows: [
          ['Search index or cache drifts from the DB', 'Stop dual writes; CDC or event log into an idempotent consumer'],
          ['A retry could duplicate an operation', 'Client-generated request ID + UNIQUE constraint; return the stored result on a repeat'],
          ['Unique username, seat or SKU at scale', 'Partition a log by that key; one sequential processor per partition; reply on an output stream'],
          ['Transfer across partitions without 2PC', 'Log a single request, derive debit and credit, dedupe each by request ID'],
          ['User needs to see their own write', 'Read from the primary, or wait until the consumer’s offset passes the write'],
          ['Schema or model change on live data', 'Build a second derived view from the log, shift traffic gradually, drop the old one'],
          ['"Real-time and accurate" analytics', 'One streaming engine, replayable log, event-time windows (not lambda)'],
          ['Suspect silent corruption', 'Re-derive and diff, reconciliation jobs, scrub replicas, restore backups regularly'],
          ['Multi-region with tolerable apologies', 'Async multi-leader, strong integrity, compensate for violations afterwards']
        ]
      },
      {
        t: 'callout', kind: 'key', title: 'Two formulas worth remembering',
        x: '**At-least-once delivery + idempotent processing = effectively-once.**\n\n**Timeliness (freshness) is not integrity (no corruption).** Violating the first is "eventual consistency"; violating the second is "perpetual inconsistency". Protect integrity first.'
      }
    ]
  },
  recall: [
    { q: 'Why is a dual write from the application to both a database and a search index dangerous?', a: 'Neither store decides the order of concurrent writes, so two clients’ updates can land in opposite orders in the two stores. They then **disagree permanently**. Use a single ordered log (CDC or events) and derive the index instead.' },
    { q: 'How do log-based derived data and distributed transactions (2PC) compare?', a: 'Both aim at cross-system consistency. 2PC orders by locks and gives linearizability, but one failed participant aborts everything. A log orders writes itself and makes consumers retry idempotently, so faults stay local, at the price of asynchrony (no read-your-writes by default).' },
    { q: 'Why is a total order of events hard to keep at large scale?', a: 'A total order needs one sequencer, which is total order broadcast, equivalent to consensus. That caps throughput at one node and fails across partitions, per-datacenter leaders, independent microservices and offline clients.' },
    { q: 'What is the lambda architecture and why did people move away from it?', a: 'A stream layer gives fast approximate views and a batch layer recomputes exact ones from the same events, merged at query time. It needs the same logic in two systems, the merge is hard, and full reprocessing is costly. Modern engines replay history through one streaming job instead.' },
    { q: 'How does CREATE INDEX relate to stream processing?', a: 'Both take a consistent snapshot, build a derived structure, replay the writes since the snapshot, then keep it updated. Adding a follower and bootstrapping CDC work the same way. Unbundling builds those features across separate systems with an event log (it unifies writes); federation, such as PostgreSQL foreign data wrappers, only unifies reads.' },
    { q: 'Explain the write path vs the read path. Where do caches and indexes fit?', a: 'The write path is the eager precomputation done when data arrives; the read path is the lazy work done on a query. Indexes, caches and materialized views are the meeting point: they move work from reads to writes.' },
    { q: 'A client retries a payment after a timeout and gets charged twice. Why did the database not prevent it, and what does?', a: 'To the database the retry is a new connection and a new transaction. TCP and transactions only dedupe within one hop. Fix: the client generates a request ID, carried to the database and protected by a UNIQUE constraint, so a repeat returns the stored result.' },
    { q: 'What is the end-to-end argument?', a: 'A function (duplicate suppression, integrity checks, encryption) can be fully provided only by the communicating endpoints. Lower layers can help as optimisations but never guarantee it. So the application itself must do end-to-end checks.' },
    { q: 'How do you enforce a unique username across many partitions without distributed transactions?', a: 'Partition the request log by hash(username). One processor reads each partition sequentially, keeps taken names in local state, and emits success or rejection to an output stream the client waits on. Throughput scales with the number of partitions.' },
    { q: 'Transfer $11 from account A to B when A, B and the request ID live in different partitions. How?', a: 'Log one request message (atomic), then a deterministic processor derives a debit (partitioned by A) and a credit (partitioned by B), both tagged with the request ID. Downstream consumers dedupe by ID, so crashes and replays are harmless. No atomic commit is needed.' },
    { q: 'Timeliness versus integrity: define each and say which matters more.', a: 'Timeliness is seeing up-to-date data; violations are temporary (eventual consistency). Integrity means no loss, duplicates or contradictions; violations are permanent until repaired. Integrity usually matters far more.' },
    { q: 'An e-commerce site oversells an item. Do you need a linearizable stock counter?', a: 'Usually not. Overselling can be fixed by backordering or apologising with a discount; the apology flow exists anyway for damaged stock. Keep integrity (no lost orders), relax timeliness, and decide using the cost of an apology.' },
    { q: 'How would you detect silent data corruption in a derived view?', a: 'Re-run the same deterministic derivation on the immutable log into a shadow copy and diff it. Add end-to-end checksums, reconciliation queries (ledger sum vs balance), replica scrubbing, and periodic restore tests of backups.' },
    { q: 'Why can removing a protected attribute (e.g. ethnicity) from a model’s inputs still produce discriminatory results?', a: 'Other features, such as postcode or IP address, can be strong proxies for it. A model trained on biased history extrapolates that bias, so you must test outcomes, provide appeal and recourse, and consider feedback loops.' }
  ]
});
