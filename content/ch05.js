DDIA.chapter({
  id: 'ch05',
  num: 5,
  title: 'Replication',
  tagline: 'Keeping copies of the same data on several machines, and surviving the consequences',
  why: 'Almost every production database is replicated, so you will meet replication lag, failover and conflicting writes sooner or later. This chapter gives you the vocabulary and the failure stories to reason about them, and to explain trade-offs in a system-design interview.',
  overview: [
    {
      t: 'flow', cols: 5, rows: 3, cw: 180,
      cap: 'Chapter map: three ways to replicate, and the problem each one creates',
      nodes: [
        { id: 'why', label: 'Why replicate?', sub: 'HA · latency · scale', col: 0, row: 1, color: 'teal', shape: 'round' },
        { id: 'sl', label: 'Single-leader', sub: 'one node takes writes', col: 1, row: 0, color: 'blue' },
        { id: 'ml', label: 'Multi-leader', sub: 'several nodes take writes', col: 1, row: 1, color: 'purple' },
        { id: 'll', label: 'Leaderless', sub: 'any replica takes writes', col: 1, row: 2, color: 'green' },
        { id: 'fail', label: 'Sync vs async\nfailover · logs', col: 2, row: 0, color: 'blue' },
        { id: 'lag', label: 'Replication lag\nanomalies', sub: 'stale / backwards reads', col: 3, row: 0, color: 'red' },
        { id: 'quo', label: 'Quorums\nw + r > n', sub: 'sloppy quorums', col: 2, row: 2, color: 'green' },
        { id: 'conf', label: 'Concurrent writes\n= conflicts', col: 3, row: 1, color: 'amber' },
        { id: 'conv', label: 'Converge: LWW,\nmerge, version\nvectors', col: 4, row: 1, color: 'green' }
      ],
      edges: [
        { from: 'why', to: 'sl' }, { from: 'why', to: 'ml' }, { from: 'why', to: 'll' },
        { from: 'sl', to: 'fail' }, { from: 'fail', to: 'lag', label: 'async' },
        { from: 'ml', to: 'conf' }, { from: 'll', to: 'quo' }, { from: 'quo', to: 'conf' },
        { from: 'conf', to: 'conv' }
      ]
    },
    { t: 'callout', kind: 'key', title: 'The one idea of this chapter', x: 'Copying **static** data is easy. All the difficulty is in replicating **changes** while machines crash and networks delay messages. Every design (single-leader, multi-leader, leaderless) is a different answer to “who may accept a write, and how do the others find out?”, and each answer trades consistency against availability and latency.' }
  ],
  topics: [
    {
      id: 'leaders-and-followers',
      title: 'Leaders and followers',
      tldr: 'In leader-based replication one replica (the leader) takes every write and streams the changes to followers, which serve reads. It is simple and conflict-free, so it is the default almost everywhere.',
      points: [
        'A replica is any node holding a copy of the data; one is the leader (primary/master), the rest are followers (secondaries/read replicas).',
        'Clients write only to the leader; followers apply the leader’s change log in the same order.',
        'Reads can go to the leader or any follower, but followers may be slightly behind.',
        'Reasons to replicate: survive failures (availability), keep data near users (latency), serve more reads (throughput).',
        'Built into PostgreSQL, MySQL, Oracle, SQL Server, MongoDB, and also Kafka and RabbitMQ queues.'
      ],
      blocks: [
        { t: 'p', x: '*Replication* means keeping a copy of the same data on several machines connected by a network. If the data never changed it would be trivial: copy it once. The hard part is keeping copies in sync while data keeps changing.' },
        { t: 'cards', items: [
          { title: 'Availability', x: 'The system keeps working when a machine, rack or datacenter dies.' },
          { title: 'Latency', x: 'Put a copy near the user instead of across an ocean.' },
          { title: 'Read throughput', x: 'Spread read queries over many machines instead of one.' }
        ] },
        { t: 'p', x: 'The most common design is **leader-based replication** (also called active/passive or master–slave). One replica is the leader and is the only one that accepts writes. Whenever it stores new data, it also sends the change to every follower as a *replication log* (or change stream). Each follower applies the changes in the exact order the leader did.' },
        { t: 'flow', q: true, cols: 4, rows: 3,
          cap: 'Leader-based replication: writes go to the leader, reads can go anywhere',
          nodes: [
            { id: 'cw', label: 'Client', sub: 'writes', col: 0, row: 1, color: 'teal', shape: 'round' },
            { id: 'l', label: 'Leader', sub: 'takes all writes', col: 1, row: 1, color: 'blue', shape: 'db' },
            { id: 'f1', label: 'Follower 1', col: 2.4, row: 0, color: 'gray', shape: 'db' },
            { id: 'f2', label: 'Follower 2', col: 2.4, row: 2, color: 'gray', shape: 'db' },
            { id: 'cr', label: 'Client', sub: 'reads', col: 3.4, row: 1, color: 'teal', shape: 'round', w: 120 }
          ],
          edges: [
            { from: 'cw', to: 'l', label: 'write', color: 'blue' },
            { from: 'l', to: 'f1', label: 'replication log', color: 'blue', style: 'dashed' },
            { from: 'l', to: 'f2', label: 'replication log', color: 'blue', style: 'dashed' },
            { from: 'f1', to: 'cr', label: 'read', color: 'green' },
            { from: 'f2', to: 'cr', color: 'green' }
          ] },
        { t: 'callout', kind: 'key', q: true, x: 'Because only one node orders the writes, followers just replay that order. There are **no write conflicts**. That simplicity is why single-leader is the default choice; the costs are that the leader is a write bottleneck and a single point of failure to be handled by failover.' },
        { t: 'callout', kind: 'real', x: '**PostgreSQL** (streaming replication), **MySQL**, **Oracle Data Guard**, **SQL Server AlwaysOn**, **MongoDB** replica sets. Outside databases: each **Kafka** partition has a leader and followers, and RabbitMQ’s highly available queues work the same way.' },
        { t: 'callout', kind: 'note', x: 'If the dataset is sharded (chapter 6), each partition has its own leader. Different partitions can have their leaders on different machines, but each partition still has exactly one.' }
      ]
    },
    {
      id: 'sync-vs-async',
      title: 'Synchronous vs asynchronous replication',
      tldr: 'Sync: the leader waits for a follower’s ack, which is durable but a slow follower blocks writes. Async: it does not wait, which is fast but acknowledged writes can be lost if the leader dies. Semi-sync mixes both.',
      points: [
        'Synchronous: leader waits for follower’s confirmation before telling the client “ok”.',
        'Asynchronous: leader sends the change and moves on; followers may lag by seconds or minutes.',
        'All-synchronous is impractical: one stalled node halts every write.',
        'Semi-synchronous = one sync follower, the rest async; if the sync one is slow, promote an async one.',
        'Fully async means a confirmed write can vanish if the leader crashes before replicating it.'
      ],
      blocks: [
        { t: 'p', x: 'When a client writes, does the leader reply “done” before or after the followers have the data? That single choice decides how durable your writes are and how available the system is when something is slow.' },
        { t: 'seq', q: true, cap: 'Follower 1 is synchronous, follower 2 is asynchronous',
          actors: [{ name: 'Client', color: 'teal' }, { name: 'Leader', color: 'blue' }, 'Follower 1', 'Follower 2'],
          steps: [
            { from: 'Client', to: 'Leader', label: 'write(x=1)' },
            { from: 'Leader', to: 'Follower 1', label: 'replicate', color: 'blue' },
            { from: 'Leader', to: 'Follower 2', label: 'replicate (slow)', color: 'blue', slow: true, dashed: true },
            { from: 'Follower 1', to: 'Leader', label: 'ack', dashed: true },
            { note: 'Leader waits only for the sync follower', over: ['Leader', 'Follower 1'], color: 'amber' },
            { from: 'Leader', to: 'Client', label: 'ok', color: 'green', dashed: true },
            { note: 'Follower 2 is still catching up', over: ['Leader', 'Follower 2'] }
          ] },
        { t: 'compare',
          left: { title: 'Synchronous', sub: 'wait for the follower’s ack', points: ['+ Follower is guaranteed to have an up-to-date copy', '+ Data survives a sudden leader crash', '- If that follower is down or slow, writes block', '- Higher write latency on every request'] },
          right: { title: 'Asynchronous', sub: 'fire and forget', points: ['+ Leader keeps accepting writes even if followers fall behind', '+ Low latency, scales to many or distant followers', '- Un-replicated writes are lost if the leader dies', '- Reads from followers can be stale'] } },
        { t: 'callout', kind: 'key', q: true, title: 'Semi-synchronous in practice', x: 'Making **all** followers synchronous would mean any single node outage stops all writes. Real systems make **one** follower synchronous and the rest asynchronous. If the sync follower becomes slow or unavailable, an async one is promoted to take its place. That guarantees an up-to-date copy on at least two nodes (the leader and one follower).' },
        { t: 'widget', name: 'replication-lag', cap: 'Try: switch to async, write a few times, then crash the leader and watch confirmed writes disappear. Repeat in synchronous mode.' },
        { t: 'table', head: ['Mode', 'Write latency', 'If leader dies', 'If a follower stalls'], rows: [
          ['All followers sync', '⚠ slowest follower', '✓ nothing lost', '✗ writes block'],
          ['Semi-sync (1 sync)', '~ one round trip', '✓ nothing lost (2 copies)', '✓ promote another follower'],
          ['Fully async', '✓ lowest', '✗ recent writes lost', '✓ no effect on writes']
        ], cap: 'The durability / latency / availability triangle' },
        { t: 'callout', kind: 'tip', x: 'Asynchronous replication is still very widely used, especially with many or geographically distant followers. It weakens durability but keeps the write path fast. The price shows up as replication lag, covered later in this chapter.' },
        { t: 'callout', kind: 'real', x: 'PostgreSQL (`synchronous_commit`, `synchronous_standby_names`), MySQL semi-sync replication, and MongoDB’s write concern `w: "majority"` are all knobs on this same trade-off.' },
        { t: 'details', title: 'Go deeper: chain replication and consensus', blocks: [
          { t: 'p', x: '*Chain replication* is a synchronous variant where writes flow through a chain of nodes and the tail acknowledges, used in some storage systems such as Microsoft Azure Storage. More generally, the strongest form of “replicas always agree” is tied to *consensus* (several nodes agreeing on a value), which chapter 9 covers.' }
        ] }
      ]
    },
    {
      id: 'setting-up-new-followers',
      title: 'Setting up new followers',
      tldr: 'Take a consistent snapshot of the leader without locking it, copy it over, then replay every change made since the snapshot’s exact log position until the follower has caught up.',
      points: [
        'A plain file copy is unsafe: data changes while you copy, so the copy is a mix of different moments.',
        'Locking the leader would give a consistent copy but means downtime, which defeats the purpose.',
        'Snapshot + exact position in the replication log (PostgreSQL: LSN, MySQL: binlog coordinates).',
        'New follower requests all changes after that position; once the backlog is applied it has “caught up”.',
        'Most databases can do this online; the exact procedure varies a lot between them.'
      ],
      blocks: [
        { t: 'p', x: 'You add followers to scale reads or to replace a dead replica. The difficulty is that the leader keeps accepting writes while you copy its data, so a naive file copy would see different parts of the database at different times and produce nonsense.' },
        { t: 'flow', q: true, cols: 4, rows: 1,
          cap: 'Bootstrapping a follower without taking the leader offline',
          nodes: [
            { id: 's1', label: '1. Snapshot', sub: 'no lock; note position', col: 0, row: 0, color: 'blue' },
            { id: 's2', label: '2. Copy', sub: 'snapshot → new node', col: 1, row: 0, color: 'gray' },
            { id: 's3', label: '3. Replay log', sub: 'changes since snapshot', col: 2, row: 0, color: 'amber' },
            { id: 's4', label: '4. Caught up', sub: 'stream live changes', col: 3, row: 0, color: 'green' }
          ],
          edges: [{ from: 's1', to: 's2' }, { from: 's2', to: 's3' }, { from: 's3', to: 's4' }] },
        { t: 'callout', kind: 'key', x: 'The snapshot must be tied to an **exact position in the leader’s replication log**. That position is what lets the follower say “give me everything after here” with no gaps and no duplicates.' },
        { t: 'table', head: ['Database', 'Name of the log position'], rows: [
          ['PostgreSQL', 'log sequence number (LSN)'],
          ['MySQL', 'binlog coordinates (file + offset), or GTIDs']
        ] },
        { t: 'callout', kind: 'real', x: 'PostgreSQL: `pg_basebackup` then streaming replication. MySQL: a hot backup tool such as Percona XtraBackup (the book’s *innobackupex*) plus the recorded binlog position. Managed services (RDS, Cloud SQL) automate this entirely.' },
        { t: 'callout', kind: 'gotcha', x: 'The leader has to **keep** the log from the snapshot position onward until the new follower has consumed it. In PostgreSQL a stuck replica holding a replication slot can make the leader retain WAL until the disk fills. Watch for lagging or abandoned replicas.' }
      ]
    },
    {
      id: 'handling-node-outages',
      title: 'Handling node outages: catch-up and failover',
      tldr: 'A failed follower just reconnects and replays the log it missed. A failed leader needs failover: detect it, elect a new leader, reroute clients, and demote the old leader. That is where most of the danger lies.',
      points: [
        'Follower crash: it knows its last applied log position, reconnects, and requests everything after it (catch-up recovery).',
        'Leader crash: promote a follower. Detect (timeout), choose (the most up-to-date replica), reconfigure (clients and the old leader).',
        'With async replication the new leader may lack the old leader’s last writes; they are usually discarded.',
        'Split brain: two nodes both believe they are leader and both accept writes.',
        'Timeout dilemma: too long means slow recovery; too short means needless failovers under load.'
      ],
      blocks: [
        { t: 'p', x: 'Machines fail, and are also rebooted on purpose for patches. The goal is that one node going away should barely be noticed. The two cases are very different in difficulty.' },
        { t: 'h', x: 'Follower failure: catch-up recovery' },
        { t: 'p', x: 'Each follower keeps on disk the log of changes it has received. After a crash, restart or short network drop, it checks the last transaction it processed, connects to the leader, and asks for all changes since then. Once applied, it is caught up and streams live again. Easy.' },
        { t: 'h', x: 'Leader failure: failover' },
        { t: 'p', x: 'This is harder: a follower must be promoted, clients must send writes to it, and the other followers must start consuming from it. Failover can be manual (an operator does it) or automatic:' },
        { t: 'steps', items: [
          { title: 'Detect the failure', x: 'There is no foolproof way, so systems use a timeout: if a node has not answered heartbeats for, say, 30 s, declare it dead.' },
          { title: 'Choose a new leader', x: 'By election among the remaining replicas or by a controller node. Pick the replica with the most up-to-date data to lose the least. This is a consensus problem (chapter 9).' },
          { title: 'Reconfigure', x: 'Point clients’ writes at the new leader, and make sure the old leader, if it returns, steps down and becomes a follower.' }
        ] },
        { t: 'seq', q: true, cap: 'Async replication + leader crash = an acknowledged write is lost',
          actors: [{ name: 'Client', color: 'teal' }, { name: 'Old leader', color: 'blue' }, 'Follower A', 'Follower B'],
          steps: [
            { from: 'Client', to: 'Old leader', label: 'write(x=5)' },
            { from: 'Old leader', to: 'Client', label: 'ok', color: 'green', dashed: true },
            { from: 'Old leader', to: 'Follower A', label: 'replicate x=5', color: 'blue', lost: true },
            { crash: 'Old leader' },
            { note: 'No heartbeat for 30 s: leader declared dead', over: ['Follower A', 'Follower B'], color: 'amber' },
            { from: 'Follower A', to: 'Follower A', label: 'elected new leader' },
            { from: 'Client', to: 'Follower A', label: 'write(x=7)' },
            { note: 'x=5 was acknowledged but never replicated: gone', over: ['Follower A', 'Follower B'], color: 'red' }
          ] },
        { t: 'h', x: 'What can go wrong' },
        { t: 'cards', q: true, items: [
          { title: 'Lost writes', x: 'The new leader may be missing writes the old one confirmed. If the old leader rejoins, those writes are typically discarded, breaking durability promises.' },
          { title: 'Split brain', x: 'A network fault leaves two nodes each thinking they are leader. If both accept writes with no conflict handling, data is lost or corrupted.' },
          { title: 'Wrong timeout', x: 'Long = users wait longer during a real failure. Short = a load spike or network glitch triggers a pointless failover that makes things worse.' }
        ] },
        { t: 'callout', kind: 'example', title: 'GitHub incident', x: 'An out-of-date MySQL follower was promoted. Its auto-increment counter lagged the old leader’s, so it **reused primary keys** that had already been handed out. Those IDs were also used as keys in Redis, so some users’ private data was shown to the wrong people. Discarded writes are especially dangerous when other systems depend on the database’s IDs.' },
        { t: 'callout', kind: 'warn', x: 'Systems with a “shoot the other node” safety catch (fencing / STONITH) to stop split brain can, if poorly designed, end up shutting down **both** nodes.' },
        { t: 'callout', kind: 'real', x: 'Patroni (PostgreSQL), Orchestrator (MySQL), Redis Sentinel and MongoDB’s built-in elections automate failover. Many operations teams still choose **manual** failover because the pitfalls above are so costly.' },
        { t: 'callout', kind: 'interview', x: 'When you say “primary + replicas with automatic failover”, volunteer the follow-ups: what is the RPO if replication is async, how is split brain prevented (fencing, leases, consensus-based election), and how long is the detection timeout.' }
      ]
    },
    {
      id: 'replication-logs',
      title: 'How replication logs are implemented',
      tldr: 'Four ways to ship changes: statements, the storage engine’s WAL, a logical row-level log, or triggers. Logical (row-based) logs are usually best: they decouple replicas from storage internals and enable CDC.',
      points: [
        'Statement-based: forward the SQL itself. Compact, but NOW(), RAND(), auto-increment and side effects make replicas diverge.',
        'WAL shipping: send the exact disk-block changes. Faithful, but tied to the storage format and database version.',
        'Logical (row-based) log: describe changes per row (new values, primary key of deletes). Version-independent and parseable by other systems.',
        'Trigger-based: application-level code copies changes. Flexible (subsets, cross-database), but costly and bug-prone.'
      ],
      blocks: [
        { t: 'p', x: 'Under the hood, “the leader sends its changes to followers” can mean several different things. They differ in how compact the log is, how coupled it is to the storage engine, and how safe it is.' },
        { t: 'table', q: true, head: ['Method', 'What is shipped', 'Main upside', 'Main downside', 'Seen in'], rows: [
          ['Statement-based', 'The SQL statement itself', '~ compact', '✗ nondeterminism: NOW(), RAND(), triggers, auto-increment', 'old MySQL (<5.1), VoltDB (deterministic txns)'],
          ['WAL shipping', 'Byte-level changes to disk blocks', '✓ exact copy of the leader', '✗ coupled to storage format and version', 'PostgreSQL, Oracle'],
          ['Logical (row-based)', 'Per-row inserts, updates, deletes', '✓ decoupled, easy for external tools', '~ larger for bulk statements', 'MySQL row binlog, PostgreSQL logical decoding'],
          ['Trigger-based', 'Rows copied by app code via triggers', '✓ flexible, cross-database', '✗ overhead, more bugs', 'Oracle Databus, Bucardo']
        ], cap: 'Replication log formats compared' },
        { t: 'h', x: 'Why statement-based breaks' },
        { t: 'code', lang: 'sql', cap: 'Same statement, different result on each replica', x: '-- statement shipped to every follower and re-executed\nUPDATE users SET last_seen = NOW() WHERE id = 7;\n--   leader:    last_seen = 10:04:11.120\n--   follower:  last_seen = 10:04:11.874   (different!)\n\n-- row-based log carries the resulting values instead\nUPDATE users: id=7 -> last_seen = 10:04:11.120' },
        { t: 'ul', items: [
          '**Nondeterministic functions** (`NOW()`, `RAND()`) produce different values on each replica.',
          '**Order dependence**: auto-increment columns and `UPDATE … WHERE` must run in exactly the same order everywhere.',
          '**Side effects** of triggers, stored procedures and user-defined functions can differ per replica.'
        ] },
        { t: 'p', x: 'You can patch around these (the leader replaces `NOW()` with a literal before logging), but there are too many edge cases. MySQL now automatically falls back to row-based logging when a statement is nondeterministic. VoltDB stays statement-based by requiring deterministic transactions.' },
        { t: 'callout', kind: 'key', q: true, title: 'Physical vs logical logs', x: 'A **WAL** records *which bytes changed in which disk block*: very low level, so leader and follower must run compatible storage engines, usually the same version. A **logical log** records changes at the *row* level, decoupled from storage internals. That unlocks **zero-downtime upgrades** (upgrade followers first, then fail over) and lets external systems consume the stream: **change data capture**, covered in chapter 11.' },
        { t: 'callout', kind: 'warn', x: 'With WAL shipping, mixed versions between leader and follower are typically not allowed, so a major-version upgrade often means downtime. Logical replication avoids that.' },
        { t: 'details', title: 'Go deeper: what a logical log contains, and when to use triggers', blocks: [
          { t: 'ul', items: [
            'Inserted row: the new values of all columns.',
            'Deleted row: enough to identify it (the primary key, or all old column values if there is none).',
            'Updated row: identify the row plus the new values of the changed columns.',
            'A multi-row transaction produces several records followed by a commit record.'
          ] },
          { t: 'p', x: 'Trigger-based replication moves replication into application code: a trigger logs each change to a side table, and an external process reads that table and replicates it. Use it when you need to replicate only a subset, replicate to a different kind of database, or apply custom conflict resolution. Expect more overhead and more bugs than built-in replication.' }
        ] }
      ]
    },
    {
      id: 'replication-lag-and-eventual-consistency',
      title: 'Replication lag and eventual consistency',
      tldr: 'Read scaling means reading from followers, which only works with async replication, so followers can lag. The system is only eventually consistent, with no bound on “eventually”, and users can see odd effects.',
      points: [
        'Read-scaling: add followers, send reads to them; works best with mostly-read workloads.',
        'Only realistic with asynchronous replication, since sync-to-all would make writes fragile.',
        'Replication lag: delay between a write on the leader and its appearance on a follower.',
        'Eventual consistency: if writes stop, all replicas converge. “Eventually” has no upper limit.',
        'Three classic anomalies: not seeing your own write, time going backwards, answer before question.'
      ],
      blocks: [
        { t: 'p', x: 'Many web apps are 95% reads. Leader-based replication fits them well: send writes to the leader and spread reads across many followers, closer to users. You scale reads simply by adding followers. But to keep writes available, those followers must be asynchronous, and an async follower can be behind.' },
        { t: 'flow', q: true, cols: 4, rows: 3,
          cap: 'Same query, different answers, depending on which replica you hit',
          nodes: [
            { id: 'w', label: 'Leader', sub: 'x = 10 (latest)', col: 0, row: 1, color: 'blue', shape: 'db' },
            { id: 'f1', label: 'Follower 1', sub: 'x = 10 · lag 0.1 s', col: 2, row: 0, color: 'green', shape: 'db' },
            { id: 'f2', label: 'Follower 2', sub: 'x = 9 · lag 4 s', col: 2, row: 1, color: 'amber', shape: 'db' },
            { id: 'f3', label: 'Follower 3', sub: 'x = 7 · lag 3 min', col: 2, row: 2, color: 'red', shape: 'db' },
            { id: 'r', label: 'Reader', sub: 'which one?', col: 3.2, row: 1, color: 'teal', shape: 'round', w: 130 }
          ],
          edges: [
            { from: 'w', to: 'f1', label: 'fast', color: 'green' },
            { from: 'w', to: 'f2', label: 'slow', color: 'amber', style: 'dashed' },
            { from: 'w', to: 'f3', label: 'very slow', color: 'red', style: 'dashed' },
            { from: 'f1', to: 'r', arrow: false }, { from: 'f2', to: 'r', arrow: false }, { from: 'f3', to: 'r', arrow: false }
          ] },
        { t: 'callout', kind: 'key', q: true, x: '**Eventual consistency** means: if you stop writing and wait, followers will catch up and everyone agrees. It promises nothing about *how long*. Normally lag is a fraction of a second; under load, a network problem or a recovering node it can be minutes. Design as if lag could be that bad.' },
        { t: 'p', x: 'This is not only a NoSQL thing: followers of any asynchronously replicated relational database behave the same. The next four topics look at three anomalies that lag causes and at how to deal with them.' },
        { t: 'cards', q: true, items: [
          { title: 'Reading your own writes', x: 'You post something, reload, and it is not there.' },
          { title: 'Monotonic reads', x: 'You see newer data, then older data: time moves backwards.' },
          { title: 'Consistent prefix reads', x: 'You see an answer before the question it replies to.' }
        ] },
        { t: 'callout', kind: 'gotcha', x: 'Lag spikes are exactly when you least expect them: a follower recovering from a crash, a leader near capacity, a flaky network link. Test your app with an artificially lagged replica.' }
      ]
    },
    {
      id: 'reading-your-own-writes',
      title: 'Reading your own writes',
      tldr: 'After a write, the user’s next read may hit a lagging follower and the write seems lost. Read-after-write consistency promises users always see their own updates; route their reads to fresh data.',
      points: [
        'Anomaly: write goes to the leader, the immediate read goes to a stale follower, and the data “disappears”.',
        'Guarantee needed: read-after-write (read-your-writes). It says nothing about other users’ updates.',
        'Fix 1: read things the user may have edited (own profile) from the leader; everything else from followers.',
        'Fix 2: read from the leader for a short window after any write, or avoid followers that lag too much.',
        'Fix 3: client remembers the log position / timestamp of its last write; only replicas at least that fresh may serve the read.',
        'Cross-device makes it harder: the state about “last write” must be centralised.'
      ],
      blocks: [
        { t: 'p', x: 'Users submit data (a comment, a profile edit, an order) and immediately view it. The write must go to the leader, but the read is often served by a follower. If replication is slow, the new data has not arrived yet, and to the user it looks as if their submission was lost.' },
        { t: 'seq', q: true, cap: 'A stale follower makes the user’s own comment disappear',
          actors: [{ name: 'User', color: 'teal' }, { name: 'Leader', color: 'blue' }, { name: 'Follower', color: 'gray' }],
          steps: [
            { from: 'User', to: 'Leader', label: 'POST comment' },
            { from: 'Leader', to: 'User', label: 'ok', color: 'green', dashed: true },
            { from: 'Leader', to: 'Follower', label: 'replicate (slow)', color: 'blue', slow: true, dashed: true },
            { from: 'User', to: 'Follower', label: 'reload page: GET comments' },
            { from: 'Follower', to: 'User', label: 'comment is missing!', color: 'red', dashed: true },
            { note: 'User thinks the write was lost (it arrives a moment later)', over: ['User', 'Follower'], color: 'red' }
          ] },
        { t: 'callout', kind: 'key', title: 'Read-after-write consistency', x: 'If a user reloads the page, they always see updates **they** submitted. It makes no promise about other people’s updates, which may show up later. It simply reassures users that their own input was saved.' },
        { t: 'widget', name: 'replication-lag', q: true, cap: 'Try: write, then read from a lagging follower to see the stale read. Then enable the “read your own writes” fix and try again.' },
        { t: 'h', x: 'How to implement it with a single leader' },
        { t: 'table', q: true, head: ['Technique', 'How it works', 'Catch'], rows: [
          ['Read “my” data from the leader', 'Anything the user may have changed (their own profile, their own posts) is read from the leader; other users’ data from followers', '⚠ needs a rule to know what is editable; useless if most data is user-editable'],
          ['Time window after a write', 'For ~1 minute after the user’s last write, send their reads to the leader; or block followers lagging by more than ~1 minute', '⚠ heuristic, but cheap'],
          ['Track last-write position', 'Client keeps the log sequence number / timestamp of its last write; a replica must be at least that fresh or the read waits or goes elsewhere', '⚠ prefer logical positions over wall-clock time (clocks disagree)']
        ], cap: 'Three ways to get read-after-write' },
        { t: 'h', x: 'Cross-device and multi-datacenter' },
        { t: 'p', x: 'If the same user uses a laptop and a phone, you want **cross-device** read-after-write: a note saved on the phone must show on the laptop. Then the “time of my last write” metadata has to live centrally, because one device does not know what the other did. And if replicas are in several datacenters, a phone on cellular and a laptop on home broadband may be routed to different datacenters, so you may need to route all of a user’s devices to the leader’s datacenter.' },
        { t: 'callout', kind: 'interview', x: 'A good one-liner: “after a write, I return the commit position (LSN or version) in a cookie or token; reads carry it, and replicas behind it are skipped or waited on.” Some managed databases expose exactly this as session or bounded-staleness consistency.' }
      ]
    },
    {
      id: 'monotonic-reads',
      title: 'Monotonic reads',
      tldr: 'If consecutive reads hit different followers, a user can see a new value and then an older one, as if time ran backwards. Monotonic reads forbids that, usually by pinning each user to one replica.',
      points: [
        'Anomaly: read 1 hits a fresh follower and shows a comment; read 2 hits a laggier follower and the comment vanishes.',
        'Monotonic reads: a user never reads older data after having read newer data.',
        'Weaker than strong consistency (you may still see stale data) but stronger than plain eventual consistency.',
        'Typical fix: always route a given user to the same replica, e.g. replica = hash(user_id) mod N.',
        'If that replica dies, reroute, and the guarantee may briefly break.'
      ],
      blocks: [
        { t: 'p', x: 'Reading from random followers has a second, weirder effect: refresh a page twice and the second response can be *older* than the first. Seeing a comment appear and then disappear is very confusing, because the second read observed the system at an earlier moment than the first.' },
        { t: 'seq', q: true, cap: 'Two refreshes, two replicas: time appears to go backwards',
          actors: [{ name: 'User', color: 'teal' }, 'Follower 1', 'Follower 2'],
          steps: [
            { note: 'Another user just posted a comment. Follower 1 already has it; Follower 2 does not.', over: ['Follower 1', 'Follower 2'], color: 'amber' },
            { from: 'User', to: 'Follower 1', label: 'read comments' },
            { from: 'Follower 1', to: 'User', label: 'sees the new comment', color: 'green', dashed: true },
            { from: 'User', to: 'Follower 2', label: 'refresh: read comments' },
            { from: 'Follower 2', to: 'User', label: 'comment is gone!', color: 'red', dashed: true },
            { note: 'Newer data first, older data second', over: ['User', 'Follower 2'], color: 'red' }
          ] },
        { t: 'callout', kind: 'key', q: true, title: 'Where it sits', x: '**Monotonic reads** is a lesser guarantee than strong consistency but a stronger one than eventual consistency. You may still read an old value; you just never read an older value *after* a newer one.' },
        { t: 'compare',
          left: { title: 'Random replica per request', points: ['+ Spreads load evenly', '- A user’s consecutive reads can go backwards', '- Looks like data appearing and disappearing'] },
          right: { title: 'Sticky replica per user', sub: 'e.g. hash(user_id)', points: ['+ Each user’s reads are monotonic', '+ Still spreads different users across replicas', '- Replica failure forces a reroute (guarantee may briefly break)', '- Hot users pile onto one replica'] } },
        { t: 'callout', kind: 'tip', x: 'A sturdier variant than stickiness: the client keeps the highest log position it has seen, and any replica that is behind it is skipped. This is the same idea as the read-after-write token.' },
        { t: 'widget', name: 'replication-lag', cap: 'Try: read from follower 1, then follower 2, until the monotonic-reads violation shows up; then pin the user to one replica.' }
      ]
    },
    {
      id: 'consistent-prefix-reads',
      title: 'Consistent prefix reads',
      tldr: 'If writes happen in some order, every reader should see them in that order. With partitioned databases, partitions replicate at different speeds, so a reader can see an answer before its question.',
      points: [
        'Anomaly: an observer sees a reply before the message it replies to; a causality violation.',
        'Cause: different partitions replicate independently, so there is no global write order.',
        'Guarantee: consistent prefix reads (reads see the writes in the order they happened).',
        'Fix: put causally related writes in the same partition, or track causal dependencies explicitly.'
      ],
      blocks: [
        { t: 'p', x: 'Take a short chat: Mr. Poons asks “How far into the future can you see, Mrs. Cake?” and she answers “About ten seconds usually.” The answer *causally depends* on the question. Now an observer follows this conversation through followers. If the question’s partition lags and the answer’s partition does not, the observer sees the answer first.' },
        { t: 'seq', q: true, cap: 'Different partitions replicate at different speeds',
          actors: [{ name: 'Mr. Poons', color: 'teal' }, 'Partition 1', { name: 'Observer', color: 'purple' }, 'Partition 2', { name: 'Mrs. Cake', color: 'teal' }],
          steps: [
            { from: 'Mr. Poons', to: 'Partition 1', label: 'Q: how far ahead?' },
            { from: 'Mrs. Cake', to: 'Partition 2', label: 'A: ~10 seconds' },
            { from: 'Partition 2', to: 'Observer', label: 'A (fast replica)', color: 'green', dashed: true },
            { from: 'Partition 1', to: 'Observer', label: 'Q (slow replica)', color: 'red', slow: true, dashed: true },
            { note: 'Observer reads: answer first, then the question', over: ['Partition 1', 'Partition 2'], color: 'red' }
          ] },
        { t: 'callout', kind: 'key', q: true, x: '**Consistent prefix reads**: if a sequence of writes happens in a certain order, anyone reading them sees them appear in that same order. If one node applies writes in one global order this holds automatically, and it only breaks when partitions replicate independently.' },
        { t: 'ul', items: [
          '**Same partition**: write causally related things (a question and its answers) to the same partition, e.g. key a chat by conversation ID. Not always possible.',
          '**Track causality**: algorithms that record which write depended on which (we meet them under “happens-before” later in this chapter).'
        ] },
        { t: 'callout', kind: 'interview', x: 'Mention it whenever you shard chat, comments or event streams: ordering is only guaranteed *within* a partition, so choose the partition key so that things that must stay ordered share it.' }
      ]
    },
    {
      id: 'solutions-for-replication-lag',
      title: 'Solutions for replication lag',
      tldr: 'Ask “what happens if lag becomes minutes?” If that is a problem, provide a stronger guarantee. Doing it in application code is fiddly; databases offer transactions and stronger consistency so you do not have to.',
      points: [
        'Never pretend async replication is synchronous; that is a recipe for subtle bugs later.',
        'App-level fixes (read from the leader, sticky replicas, tokens) work but are easy to get wrong.',
        'Better if the database gives the guarantee: transactions and stronger consistency models.',
        'Many distributed databases dropped transactions for scale, but that trade-off is not inevitable (chapters 7 and 9).'
      ],
      blocks: [
        { t: 'p', x: 'The test is simple: imagine replication lag grows to several minutes or hours. If users would not notice, relax. If they would be hurt, you must deliberately provide a stronger guarantee.' },
        { t: 'table', q: true, head: ['Anomaly', 'Guarantee you want', 'Typical fix'], rows: [
          ['Own write disappears', 'Read-after-write', 'Read own data from the leader or from a replica at least as fresh as the last write'],
          ['Value goes back in time', 'Monotonic reads', 'Pin each user to one replica (or track highest seen position)'],
          ['Reply before question', 'Consistent prefix reads', 'Same partition for causally related writes; track causal dependencies']
        ], cap: 'Replication lag cheat table' },
        { t: 'callout', kind: 'warn', q: true, x: 'Handling these cases in application code is complex and easy to get wrong. The cleaner answer is to let the database give the guarantee, which is the purpose of **transactions**. Many distributed databases abandoned them, claiming they cost too much in performance and availability. That is partly true, but over-simplified; later chapters build a more nuanced view.' },
        { t: 'callout', kind: 'tip', x: 'A practical checklist: (1) What is the worst replication lag we have seen? (2) Which reads must be fresh, such as the user’s own data and anything feeding a decision? (3) Route those to the leader or an up-to-date replica, and let everything else read from any follower.' },
        { t: 'callout', kind: 'interview', x: 'When you add read replicas to a design, say out loud: “reads become eventually consistent, so for read-your-writes I will route the user’s reads to the primary for N seconds after a write.” It shows you understand the cost of the scaling trick.' }
      ]
    },
    {
      id: 'multi-leader-use-cases',
      title: 'Multi-leader replication: when it makes sense',
      tldr: 'Let more than one node accept writes and replicate to each other. Worth it for multi-datacenter setups, offline-capable clients and collaborative editing, at the price of write conflicts.',
      points: [
        'Single-leader’s weakness: all writes funnel through one node; if you cannot reach it, you cannot write.',
        'Multi-leader (master–master, active/active): several nodes accept writes; each is also a follower of the others.',
        'Rarely worth it inside one datacenter; the complexity outweighs the benefit.',
        'Good fits: a leader per datacenter, devices that work offline, real-time collaborative editing.',
        'The big downside is the same data being changed on two leaders at once: write conflicts.'
      ],
      blocks: [
        { t: 'p', x: 'The natural extension of leader-based replication is to allow more than one node to accept writes. Replication works the same way: every node that handles a write forwards the change to all the others, so each leader is simultaneously a follower of the other leaders.' },
        { t: 'h', x: 'Use case 1: multiple datacenters' },
        { t: 'flow', q: true, cols: 5, rows: 2, cw: 180,
          cap: 'A leader in each datacenter: local writes, async replication between datacenters',
          nodes: [
            { id: 'ua', label: 'Users in EU', col: 0, row: 0, color: 'teal', shape: 'round', w: 110 },
            { id: 'la', label: 'Leader (EU)', col: 1, row: 0, color: 'blue', shape: 'db' },
            { id: 'fa', label: 'Followers (EU)', col: 1, row: 1, color: 'gray', shape: 'db' },
            { id: 'lb', label: 'Leader (US)', col: 3, row: 0, color: 'purple', shape: 'db' },
            { id: 'fb', label: 'Followers (US)', col: 3, row: 1, color: 'gray', shape: 'db' },
            { id: 'ub', label: 'Users in US', col: 4, row: 0, color: 'teal', shape: 'round', w: 110 }
          ],
          edges: [
            { from: 'ua', to: 'la', label: 'write' },
            { from: 'ub', to: 'lb', label: 'write' },
            { from: 'la', to: 'lb', label: 'async replication,\nconflicts resolved here', both: true, color: 'amber', style: 'dashed' },
            { from: 'la', to: 'fa', color: 'blue' }, { from: 'lb', to: 'fb', color: 'purple' }
          ],
          groups: [{ label: 'Datacenter EU', nodes: ['la', 'fa'], color: 'blue' }, { label: 'Datacenter US', nodes: ['lb', 'fb'], color: 'purple' }] },
        { t: 'table', head: ['', 'Single-leader across datacenters', 'Multi-leader (a leader per datacenter)'], rows: [
          ['Write latency', '✗ remote users cross the WAN to reach the leader', '✓ each write is handled in the local datacenter'],
          ['Datacenter outage', '~ failover to a follower in another datacenter', '✓ each datacenter keeps working; catches up later'],
          ['Inter-DC network problems', '✗ very sensitive, since writes cross that link', '✓ async replication tolerates interruptions']
        ], cap: 'Why you would pay the multi-leader complexity cost' },
        { t: 'h', x: 'Use case 2: offline clients' },
        { t: 'p', x: 'A calendar app must let you view and add meetings on a plane. Each device holds a local database that behaves like a leader (it accepts writes), and syncing is asynchronous multi-leader replication that may lag by hours or days. It is the multi-datacenter case taken to the extreme: every device is a “datacenter” with a very unreliable link.' },
        { t: 'h', x: 'Use case 3: collaborative editing' },
        { t: 'p', x: 'In Google Docs each user edits a local copy, and changes replicate asynchronously to the server and to the other editors. To avoid conflicts entirely you can lock the document while someone edits, but that is just single-leader replication. For fluid collaboration you make the unit of change tiny (a keystroke) and skip locks, which brings back every multi-leader conflict problem.' },
        { t: 'callout', kind: 'warn', x: 'Multi-leader is often retrofitted onto databases, so it interacts badly with other features: auto-increment keys, triggers and integrity constraints can all break. Many practitioners treat it as dangerous territory to avoid unless you really need it.' },
        { t: 'callout', kind: 'real', x: '**CouchDB** (offline-first sync), MySQL Group Replication in multi-primary mode, PostgreSQL BDR / pglogical bi-directional setups, Oracle GoldenGate, and managed multi-region writes such as DynamoDB global tables or Cosmos DB multi-region writes.' }
      ]
    },
    {
      id: 'handling-write-conflicts',
      title: 'Handling write conflicts: detection and avoidance',
      tldr: 'With several leaders, two users can change the same record concurrently and both writes succeed locally; the conflict is found later, asynchronously. The best strategy is to avoid conflicts by giving each record one home leader.',
      points: [
        'Single-leader: the second writer blocks or aborts. Multi-leader: both succeed, and the conflict is detected afterwards.',
        'By then it is too late to ask the user, and synchronous detection would erase the benefit of multi-leader.',
        'Conflict avoidance: route all writes for a record through the same leader (e.g. the user’s home datacenter).',
        'Avoidance breaks when you reroute (datacenter failure, user moves).',
        'Conflicts are not always the same field: two valid-looking room bookings can conflict.'
      ],
      blocks: [
        { t: 'p', x: 'Two users edit the same wiki page title at the same moment, one on each leader. Each leader applies its own user’s change happily. Only when the changes reach the other leader asynchronously does the conflict appear. This cannot happen in a single-leader database.' },
        { t: 'seq', q: true, cap: 'The title is changed to B and to C at the same time on different leaders',
          actors: [{ name: 'User 1', color: 'teal' }, { name: 'Leader 1', color: 'blue' }, { name: 'Leader 2', color: 'purple' }, { name: 'User 2', color: 'teal' }],
          steps: [
            { from: 'User 1', to: 'Leader 1', label: 'title: A → B' },
            { from: 'User 2', to: 'Leader 2', label: 'title: A → C' },
            { from: 'Leader 1', to: 'User 1', label: 'ok', color: 'green', dashed: true },
            { from: 'Leader 2', to: 'User 2', label: 'ok', color: 'green', dashed: true },
            { from: 'Leader 1', to: 'Leader 2', label: 'replicate title = B', color: 'blue', dashed: true },
            { from: 'Leader 2', to: 'Leader 1', label: 'replicate title = C', color: 'blue', dashed: true },
            { note: 'Both leaders now see two different values for the same field: conflict', over: ['Leader 1', 'Leader 2'], color: 'red' }
          ] },
        { t: 'callout', kind: 'key', title: 'Synchronous vs asynchronous detection', x: 'In single-leader, a second writer simply waits for the first or is aborted and retries. In multi-leader both writes are accepted, so you only learn about the conflict later, maybe too late to ask the user to choose. You *could* detect conflicts synchronously by waiting for every replica, but then you lose the whole point of multi-leader (each node taking writes independently). At that point, use single-leader.' },
        { t: 'h', x: 'Strategy 1: avoid conflicts' },
        { t: 'p', x: 'The simplest approach is to make sure all writes for a particular record go through the same leader. For example, each user is assigned a **home datacenter** and always reads and writes there. Different users have different homes, but from any single user’s point of view the system is single-leader, so no conflicts. Because many multi-leader implementations handle conflicts poorly, this is the most commonly recommended approach.' },
        { t: 'callout', kind: 'warn', x: 'Avoidance fails exactly when you need it most: a datacenter goes down and traffic is rerouted, or a user travels to another continent and their home changes. During that window, concurrent writes to the same record on different leaders are possible again.' },
        { t: 'callout', kind: 'example', title: 'A subtler conflict: room booking', x: 'A booking system must never double-book a room. The app checks availability before accepting a booking, but if two different people book room 4 at 10:00 on two different leaders, both checks pass and both writes succeed. There is no single field both wrote to, yet it is still a conflict.' },
        { t: 'callout', kind: 'note', x: 'Conflict resolution works at the level of a single row or document, not a whole transaction. A multi-write transaction is still resolved write by write across leaders.' }
      ]
    },
    {
      id: 'conflict-resolution',
      title: 'Converging on one value: resolving conflicts',
      tldr: 'Replicas must end up with the same value, so conflicts need a deterministic rule: last-write-wins (lossy), merge, or keep all versions and let the application decide. LWW is popular but silently loses data.',
      points: [
        'Each replica applying writes in arrival order ends in different states; every scheme must converge.',
        'LWW (highest timestamp or ID wins): simple, convergent, but drops the other writes.',
        'Merge values (union, concatenate) or record the conflict and resolve it later in app code or with the user.',
        'Custom resolution runs on write (a handler in the replication stream) or on read (the app gets all versions).',
        'CRDTs and operational transformation resolve conflicts automatically for certain data types.'
      ],
      blocks: [
        { t: 'p', x: 'A single-leader database has a clear order of writes, so the last one wins. With multiple leaders there is no defined order: in the wiki example leader 1 sees B then C, leader 2 sees C then B, and neither order is “more right”. If each replica just applied writes in the order it saw them, leader 1 would end with C and leader 2 with B, and the replicas would never agree. Every replication scheme must therefore be **convergent**: all replicas arrive at the same final value once all changes have propagated.' },
        { t: 'table', q: true, head: ['Strategy', 'How it picks the result', 'Data loss?', 'Notes'], rows: [
          ['Last write wins (LWW)', 'Attach a timestamp/ID to each write; highest wins, the rest are discarded', '✗ silently loses writes', 'Popular, simple; clocks can mis-order writes'],
          ['Highest replica ID wins', 'Writes from a higher-numbered replica take precedence', '✗ loses writes', 'Arbitrary; same problem as LWW'],
          ['Merge values', 'Combine (union a list, concatenate “B/C”)', '✓ keeps the information', 'Needs a sensible merge function'],
          ['Keep all, resolve later', 'Store the conflict explicitly (siblings); app or user resolves', '✓ nothing lost', 'Pushes work to the application']
        ], cap: 'Ways to converge' },
        { t: 'widget', name: 'conflict', q: true, cap: 'Try: use last-write-wins with a clock skew and watch the older write win. Then switch to keep-siblings with the shopping cart, and remove an item to see why deletes need tombstones.' },
        { t: 'h', x: 'Custom conflict resolution logic' },
        { t: 'p', x: 'The right resolution depends on the application, so most multi-leader tools let you plug in your own code. That code can run at two moments:' },
        { t: 'compare',
          left: { title: 'On write', sub: 'handler in the replication stream', points: ['Runs as soon as the system detects the conflict', 'Runs in a background process, must be fast', 'Cannot prompt a user', 'Example: Bucardo lets you write a Perl snippet'] },
          right: { title: 'On read', sub: 'keep all versions until someone reads', points: ['All conflicting versions are stored', 'The next read returns all of them to the app', 'The app (or user) picks or merges, then writes back', 'Example: CouchDB'] } },
        { t: 'callout', kind: 'example', title: 'Amazon’s shopping cart bug', x: 'Their conflict handler preserved items *added* to a cart but not items *removed*. When two versions of a cart merged, items a customer had deleted reappeared. Custom conflict code is easy to get subtly wrong.' },
        { t: 'details', title: 'Go deeper: automatic conflict resolution', blocks: [
          { t: 'ul', items: [
            '**CRDTs** (conflict-free replicated data types): sets, maps, counters, ordered lists that merge concurrent edits automatically in sensible ways; implemented in Riak 2.0 and libraries like Automerge and Yjs.',
            '**Mergeable persistent data structures**: track history like Git and use a three-way merge.',
            '**Operational transformation**: the algorithm behind Etherpad and Google Docs, designed for editing an ordered list of characters.'
          ] },
          { t: 'p', x: 'These are still young inside databases, but they promise to make multi-leader and offline sync much easier for applications.' }
        ] },
        { t: 'callout', kind: 'interview', x: 'If an interviewer introduces multi-region active-active writes, bring up conflicts immediately: “partition users to a home region so each key has one writer; otherwise we need LWW (accepting lost writes), CRDTs or an app-level merge.”' }
      ]
    },
    {
      id: 'multi-leader-topologies',
      title: 'Multi-leader replication topologies',
      tldr: 'A topology is the path writes take between leaders: circular, star, or all-to-all. Sparse topologies are fragile; all-to-all is robust but messages can overtake each other and break causality.',
      points: [
        'Circular and star topologies forward writes through intermediate nodes; each write is tagged with the node IDs it passed through to prevent infinite loops.',
        'One failed node in a ring or star can break replication for the others.',
        'All-to-all has no single point of failure but writes may arrive out of order.',
        'Out-of-order arrival (an update before its insert) is a causality problem; timestamps cannot fix it.',
        'Version vectors fix causality but many systems do not implement them well. Test your database.'
      ],
      blocks: [
        { t: 'p', x: 'With two leaders there is only one possible topology. With three or more you must choose how writes travel: the *replication topology*.' },
        { t: 'tabs', tabs: [
          { label: 'Circular', blocks: [
            { t: 'flow', cols: 3, rows: 2, cap: 'Circular: each node forwards to the next (MySQL’s default multi-leader topology)',
              nodes: [
                { id: 'a', label: 'Leader 1', col: 0.4, row: 0, color: 'blue', shape: 'db' },
                { id: 'b', label: 'Leader 2', col: 1.6, row: 0, color: 'blue', shape: 'db' },
                { id: 'c', label: 'Leader 3', col: 1.6, row: 1.2, color: 'blue', shape: 'db' },
                { id: 'd', label: 'Leader 4', col: 0.4, row: 1.2, color: 'blue', shape: 'db' }
              ],
              edges: [{ from: 'a', to: 'b' }, { from: 'b', to: 'c' }, { from: 'c', to: 'd' }, { from: 'd', to: 'a' }] }
          ] },
          { label: 'Star', blocks: [
            { t: 'flow', cols: 3, rows: 3, cap: 'Star (generalises to a tree): a root node relays everything',
              nodes: [
                { id: 'r', label: 'Root', col: 1, row: 1, color: 'purple', shape: 'db' },
                { id: 'a', label: 'Leader A', col: 0, row: 0, color: 'blue', shape: 'db' },
                { id: 'b', label: 'Leader B', col: 2, row: 0, color: 'blue', shape: 'db' },
                { id: 'c', label: 'Leader C', col: 0, row: 2, color: 'blue', shape: 'db' },
                { id: 'd', label: 'Leader D', col: 2, row: 2, color: 'blue', shape: 'db' }
              ],
              edges: [
                { from: 'a', to: 'r', both: true }, { from: 'b', to: 'r', both: true },
                { from: 'c', to: 'r', both: true }, { from: 'd', to: 'r', both: true }
              ] }
          ] },
          { label: 'All-to-all', blocks: [
            { t: 'flow', cols: 3, rows: 2, cap: 'All-to-all: every leader sends writes to every other leader',
              nodes: [
                { id: 'a', label: 'Leader 1', col: 0.4, row: 0, color: 'blue', shape: 'db' },
                { id: 'b', label: 'Leader 2', col: 1.6, row: 0, color: 'blue', shape: 'db' },
                { id: 'c', label: 'Leader 3', col: 1.6, row: 1.2, color: 'blue', shape: 'db' },
                { id: 'd', label: 'Leader 4', col: 0.4, row: 1.2, color: 'blue', shape: 'db' }
              ],
              edges: [
                { from: 'a', to: 'b', both: true }, { from: 'b', to: 'c', both: true }, { from: 'c', to: 'd', both: true },
                { from: 'd', to: 'a', both: true }, { from: 'a', to: 'c', both: true, color: 'gray' }, { from: 'b', to: 'd', both: true, color: 'gray' }
              ] }
          ] }
        ] },
        { t: 'table', q: true, head: ['Topology', 'Path of a write', 'Strength', 'Weakness'], rows: [
          ['Circular', 'Node → next node → … around the ring', '~ few connections', '✗ one failed node blocks the ring'],
          ['Star / tree', 'Via a root node to all others', '~ simple routing', '✗ the root is a single point of failure'],
          ['All-to-all', 'Directly to every other leader', '✓ many paths, no single point of failure', '✗ messages overtake each other (causality)']
        ], cap: 'Topologies compared' },
        { t: 'callout', kind: 'tip', x: 'In circular and star topologies every write is tagged with the IDs of the nodes it has passed through. A node that sees its own ID on an incoming change ignores it, which breaks infinite replication loops.' },
        { t: 'h', x: 'The causality problem in all-to-all' },
        { t: 'p', x: 'Network links differ in speed, so one replication message can overtake another. Here a row is inserted on leader 1 and then updated on leader 3. Leader 2 may receive the update first, an update to a row that does not exist yet.' },
        { t: 'seq', q: true, cap: 'The update overtakes the insert it depends on',
          actors: [{ name: 'Client A', color: 'teal' }, { name: 'Leader 1', color: 'blue' }, { name: 'Leader 2', color: 'blue' }, { name: 'Leader 3', color: 'blue' }, { name: 'Client B', color: 'teal' }],
          steps: [
            { from: 'Client A', to: 'Leader 1', label: 'INSERT row' },
            { from: 'Leader 1', to: 'Leader 2', label: 'insert (slow link)', color: 'red', slow: true, dashed: true },
            { from: 'Leader 1', to: 'Leader 3', label: 'insert' },
            { from: 'Client B', to: 'Leader 3', label: 'UPDATE row' },
            { from: 'Leader 3', to: 'Leader 2', label: 'update (fast)', color: 'green' },
            { note: 'Leader 2 gets the update before the insert', over: ['Leader 2', 'Leader 3'], color: 'red' }
          ] },
        { t: 'callout', kind: 'key', x: 'This is a **causality** problem, like consistent-prefix reads: the update depends on the insert. Attaching timestamps is not enough because clocks across machines are not sufficiently in sync (chapter 8). The real fix is **version vectors** (end of this chapter).' },
        { t: 'callout', kind: 'warn', x: 'Conflict detection is poorly implemented in many multi-leader systems. Some tools historically did not preserve causal order at all, and Tungsten Replicator for MySQL did not even try to detect conflicts. Read the docs carefully and test your database against the guarantees you think it has.' }
      ]
    },
    {
      id: 'leaderless-writes-and-repair',
      title: 'Leaderless replication: writing when a node is down',
      tldr: 'No leader, so no failover. The client sends each write to all replicas and succeeds once enough acknowledge. Stale replicas are healed by read repair on reads and by a background anti-entropy process.',
      points: [
        'Dynamo-style: any replica accepts writes; the client (or a coordinator) sends to all replicas in parallel.',
        'A write succeeds when w of n replicas ack; a node that is down simply misses it.',
        'Reads also go to several replicas; version numbers tell which answer is newest.',
        'Read repair: the reader writes the newest value back to stale replicas it noticed.',
        'Anti-entropy: a background process compares replicas and copies missing data, in no particular order.'
      ],
      blocks: [
        { t: 'p', x: 'Some stores drop the leader altogether and let any replica accept writes directly from clients. It was the idea behind Amazon’s in-house *Dynamo*, so it is called **Dynamo-style**, as in Riak, Cassandra and Voldemort. In some implementations the client talks to all replicas itself; in others a coordinator node does it, but a coordinator does **not** enforce any write order.' },
        { t: 'seq', q: true, cap: 'Replica 3 is down and misses a write; read repair fixes it later',
          actors: [{ name: 'Client', color: 'teal' }, 'Replica 1', 'Replica 2', 'Replica 3'],
          steps: [
            { from: 'Client', to: 'Replica 1', label: 'write x=7 (v7)', color: 'blue' },
            { from: 'Client', to: 'Replica 2', label: 'write x=7 (v7)', color: 'blue' },
            { from: 'Client', to: 'Replica 3', label: 'write x=7 (v7)', color: 'red', lost: true },
            { from: 'Replica 1', to: 'Client', label: 'ok', color: 'green', dashed: true },
            { from: 'Replica 2', to: 'Client', label: 'ok', color: 'green', dashed: true },
            { note: '2 of 3 acks = success. No failover needed.', over: ['Replica 1', 'Replica 2'], color: 'green' },
            { sep: 'Replica 3 comes back, still holding x=6' },
            { from: 'Client', to: 'Replica 2', label: 'read x' },
            { from: 'Client', to: 'Replica 3', label: 'read x' },
            { from: 'Replica 2', to: 'Client', label: 'x=7 (v7)', color: 'green', dashed: true },
            { from: 'Replica 3', to: 'Client', label: 'x=6 (v6) stale', color: 'red', dashed: true },
            { from: 'Client', to: 'Replica 3', label: 'read repair: x=7', color: 'blue' }
          ] },
        { t: 'callout', kind: 'key', x: 'In leader-based systems a dead leader means a **failover**. In leaderless systems a dead node is a non-event: as long as enough other replicas respond, writes and reads carry on, and the returning node is repaired afterwards.' },
        { t: 'h', x: 'How a node catches up afterwards' },
        { t: 'compare',
          left: { title: 'Read repair', sub: 'fix on the read path', points: ['Reader asks several replicas and spots a stale one (v6 vs v7)', 'It writes the newer value back to that replica', '+ Works well for frequently read values', '- Values rarely read may stay stale for ages'] },
          right: { title: 'Anti-entropy process', sub: 'fix in the background', points: ['A background job compares replicas and copies missing data', 'Does not preserve any write ordering, so may lag a lot', '+ Heals rarely-read data', '- Not available in every store (e.g. Voldemort lacks it)'] } },
        { t: 'callout', kind: 'warn', x: 'With read repair only, a value that is rarely read can sit on fewer replicas than you intended, which means **reduced durability** until someone reads it.' },
        { t: 'callout', kind: 'real', x: '**Cassandra** and **Riak** do both read repair and background anti-entropy. In Cassandra that is the `nodetool repair` process, which compares replica data using Merkle trees. Note: Amazon’s DynamoDB is a different product: it uses single-leader replication per partition.' },
        { t: 'callout', kind: 'interview', x: 'In a design discussion, “leaderless with n=3, w=2, r=2” signals you want high availability without failover and can tolerate eventual consistency. Be ready to explain read repair and what happens to conflicting concurrent writes.' }
      ]
    },
    {
      id: 'quorums-for-reading-and-writing',
      title: 'Quorums for reading and writing',
      tldr: 'With n replicas, require w acks for a write and read from r replicas. If w + r > n, the read set must overlap the write set, so a read sees at least one up-to-date copy.',
      points: [
        'n = replicas per key, w = write acknowledgements needed, r = replicas queried on a read.',
        'If w + r > n, at least one of the r nodes read has the latest successful write (the sets overlap).',
        'Common choice: n odd (3 or 5), w = r = ⌈(n + 1) / 2⌉ (a majority).',
        'The system tolerates n − w failed nodes for writes and n − r for reads.',
        'Tune for the workload: w = n, r = 1 for read-heavy loads; but then one down node blocks writes.'
      ],
      blocks: [
        { t: 'p', x: 'How many replicas must confirm a write, and how many must answer a read? If 2 of 3 replicas have every successful write, at most one replica is stale, so a read of 2 replicas must include a fresh one. Generalising: with *n* replicas, require *w* confirmations per write and query at least *r* replicas per read.' },
        { t: 'flow', q: true, cols: 5, rows: 3, cw: 180,
          cap: 'n = 5, w = 3, r = 3: the read set always overlaps the write set',
          nodes: [
            { id: 'n1', label: 'Node 1', sub: 'v7 ✓', col: 0, row: 0, color: 'green', shape: 'db', w: 130 },
            { id: 'n2', label: 'Node 2', sub: 'v7 ✓', col: 1, row: 0, color: 'green', shape: 'db', w: 130 },
            { id: 'n3', label: 'Node 3', sub: 'v7 ✓ (overlap)', col: 2, row: 0, color: 'green', shape: 'db', w: 130 },
            { id: 'n4', label: 'Node 4', sub: 'v6 (stale)', col: 3, row: 0, color: 'red', shape: 'db', w: 130 },
            { id: 'n5', label: 'Node 5', sub: 'v6 (stale)', col: 4, row: 0, color: 'red', shape: 'db', w: 130 },
            { id: 'rd', label: 'Reader', sub: 'asks r = 3 nodes', col: 3, row: 2, color: 'teal', shape: 'round', w: 140 }
          ],
          edges: [
            { from: 'rd', to: 'n3', label: 'v7', color: 'green' },
            { from: 'rd', to: 'n4', label: 'v6', color: 'red', dx: 12 },
            { from: 'rd', to: 'n5', label: 'v6', color: 'red' }
          ],
          groups: [{ label: 'Write reached w = 3 nodes', nodes: ['n1', 'n2', 'n3'], color: 'green' }] },
        { t: 'callout', kind: 'key', q: true, title: 'The quorum rule', x: 'If **w + r > n**, then the set of nodes you wrote to and the set you read from share at least one node. Take the highest version among the r answers and you have the latest successful write.\n\nYou can still *send* every request to all n nodes; w and r only say how many replies you **wait** for.' },
        { t: 'table', q: true, head: ['n', 'w', 'r', 'w + r > n?', 'Write failures tolerated', 'Read failures tolerated', 'Behaviour'], rows: [
          ['3', '2', '2', '✓', '1', '1', 'Balanced default'],
          ['5', '3', '3', '✓', '2', '2', 'Majority quorum, 5 nodes'],
          ['3', '3', '1', '✓', '0', '2', 'Fast reads; one down node blocks writes'],
          ['3', '1', '3', '✓', '2', '0', 'Fast writes; one down node blocks reads'],
          ['3', '1', '1', '✗', '2', '2', 'Fastest, highly available, but reads can be stale']
        ], cap: 'Choosing w and r (failures tolerated = n − w for writes, n − r for reads)' },
        { t: 'callout', kind: 'tip', x: 'Reads and writes are always dispatched to all *n* replicas in parallel. A request succeeds as soon as *w* (or *r*) of them reply successfully. If fewer than that answer, the operation returns an error.' },
        { t: 'callout', kind: 'note', x: 'The cluster can have more than n nodes. Each key is stored on just n of them, which allows the data to be partitioned (chapter 6).' },
        { t: 'callout', kind: 'real', x: '**Cassandra** exposes this as per-request consistency levels (`ONE`, `QUORUM`, `ALL`, `LOCAL_QUORUM`); **Riak** has n_val, w and r settings per bucket.' },
        { t: 'details', title: 'Go deeper: quorums need not be majorities', blocks: [
          { t: 'p', x: 'Only the overlap matters, so any pair of sets that intersect works. Majorities are popular because they tolerate up to ⌊(n−1)/2⌋ failures for both reads and writes, but other quorum assignments are possible and give flexibility in algorithm design.' }
        ] }
      ]
    },
    {
      id: 'limitations-of-quorum-consistency',
      title: 'Limitations of quorum consistency',
      tldr: 'Quorums lower the chance of stale reads but do not guarantee fresh ones. Sloppy quorums, concurrent writes, partial failures and timing luck all leave gaps, and you get no read-your-writes or monotonic-read guarantees.',
      points: [
        'w + r ≤ n gives lower latency and higher availability but more stale reads.',
        'Even with w + r > n there are edge cases: sloppy quorums, concurrent writes, concurrent read/write, failed partial writes, restored-from-old-replica nodes.',
        'A write that “failed” (fewer than w acks) is not rolled back; later reads may or may not return it.',
        'Dynamo-style stores are tuned for use cases that tolerate eventual consistency.',
        'Monitor staleness: leaderless stores have no log position, so lag is harder to measure.'
      ],
      blocks: [
        { t: 'p', x: 'With w + r > n you generally expect every read to see the latest value, but “generally” is doing a lot of work. Dropping to w + r ≤ n is a deliberate trade: more stale reads in exchange for lower latency and the ability to keep working when many replicas are unreachable.' },
        { t: 'widget', name: 'quorum', q: true, cap: 'Try: set w = 1, r = 1 and read after a write that missed some nodes to see a stale read. Raise w until reads can’t miss the latest write. Then turn on a sloppy quorum while nodes are down.' },
        { t: 'h', x: 'Edge cases that break the guarantee' },
        { t: 'table', q: true, head: ['Scenario', 'Why a read can still be stale'], rows: [
          ['Sloppy quorum', 'The w writes may land on different nodes than the r reads, so there is no guaranteed overlap'],
          ['Concurrent writes', 'No clear order. The only safe fix is merging; picking a winner by timestamp (LWW) can lose writes to clock skew'],
          ['Write concurrent with a read', 'The new value may be on only some replicas, so the read returns old or new, undetermined'],
          ['Partially failed write', 'Succeeded on fewer than w replicas, reported as failed, but not rolled back: later reads may or may not see it'],
          ['Restored from an old replica', 'A node holding the new value fails and is rebuilt from a stale copy; fewer than w nodes now hold it'],
          ['Unlucky timing', 'Even with everything healthy, there are timing edge cases (see linearizability, chapter 9)']
        ], cap: 'Quorums are not a strong-consistency guarantee' },
        { t: 'callout', kind: 'warn', q: true, x: 'Tuning w and r adjusts the **probability** of reading stale data; do not treat it as an absolute guarantee. Dynamo-style quorums also give you **none** of read-your-writes, monotonic reads or consistent prefix reads. Stronger guarantees need transactions or consensus.' },
        { t: 'compare',
          left: { title: 'w + r > n (strict quorum)', points: ['+ Reads usually see the latest value', '- Fewer node failures tolerated', '- Higher latency (wait for more replies)'] },
          right: { title: 'w + r ≤ n', points: ['+ Lower latency, higher availability', '+ Survives many unreachable replicas', '- Stale reads are likely', 'Fine for caches, counters, feeds'] } },
        { t: 'h', x: 'Monitoring staleness' },
        { t: 'p', x: 'Even if your app tolerates stale reads, you must know how stale. In leader-based replication every node has a position in the same log, so lag is leader position minus follower position, an easy metric to alert on. In leaderless systems there is no single write order, and with read-repair only there is *no upper bound* on how old a rarely-read value on a lagging replica can be. Measuring staleness is still immature, but “eventually” needs to be quantified for operations to be sane.' }
      ]
    },
    {
      id: 'sloppy-quorums-and-hinted-handoff',
      title: 'Sloppy quorums and hinted handoff',
      tldr: 'When a client cannot reach the n home nodes for a key, a sloppy quorum accepts the write on other reachable nodes and hands it over later. Writes stay available, but it is no longer a real quorum.',
      points: [
        'A network cut can leave a client unable to reach the key’s home nodes even though they are alive.',
        'Strict quorum: return errors. Sloppy quorum: write to any w reachable nodes, including non-home nodes.',
        'Hinted handoff: when the home node returns, stand-ins forward the writes they were holding.',
        'Raises write availability, but reads may miss the latest value until the handoff completes.',
        'Optional in all Dynamo-style stores: on by default in Riak, off by default in Cassandra and Voldemort.'
      ],
      blocks: [
        { t: 'p', x: 'In a large cluster a client can be cut off from the specific n nodes that own a key while other nodes remain reachable. Strictly, you cannot form a quorum, so you must return errors. A **sloppy quorum** instead accepts the write on whatever w nodes you *can* reach, even ones that do not normally hold this key.' },
        { t: 'flow', q: true, cols: 4, rows: 3,
          cap: 'Home nodes unreachable: stand-in nodes accept the write and hand it back later',
          nodes: [
            { id: 'cl', label: 'Client', col: 0, row: 1, color: 'teal', shape: 'round', w: 120 },
            { id: 's1', label: 'Node 4', sub: 'stand-in, holds hint for N1', col: 1.3, row: 0.1, color: 'amber' },
            { id: 's2', label: 'Node 5', sub: 'stand-in, holds hint for N2', col: 1.3, row: 1.9, color: 'amber' },
            { id: 'h1', label: 'Node 1', col: 3, row: 0, color: 'gray', shape: 'db', w: 120 },
            { id: 'h2', label: 'Node 2', col: 3, row: 1, color: 'gray', shape: 'db', w: 120 },
            { id: 'h3', label: 'Node 3', col: 3, row: 2, color: 'gray', shape: 'db', w: 120 }
          ],
          edges: [
            { from: 'cl', to: 's1', label: 'write (w=2)', color: 'amber' },
            { from: 'cl', to: 's2', color: 'amber' },
            { from: 's1', to: 'h1', label: 'hinted handoff\nwhen reachable', style: 'dashed', color: 'blue' },
            { from: 's2', to: 'h2', style: 'dashed', color: 'blue' },
            { from: 'cl', to: 'h2', label: 'network cut', style: 'dotted', color: 'red', curve: 0, arrow: false }
          ],
          groups: [{ label: 'Home nodes (cut off)', nodes: ['h1', 'h2', 'h3'], color: 'red' }] },
        { t: 'p', x: 'When the interruption is over, the stand-ins send what they held to the proper home nodes. That is *hinted handoff*. The analogy: if you lock yourself out of your house, you sleep on a neighbour’s couch, and when you find your keys the neighbour politely sends you home.' },
        { t: 'callout', kind: 'key', q: true, x: 'A sloppy quorum is **not a quorum** in the traditional sense. It only guarantees durability (the data is on w nodes *somewhere*). Even with w + r > n, a read of r home nodes may miss the value until hinted handoff finishes.' },
        { t: 'compare',
          left: { title: 'Strict quorum', points: ['+ Overlap guarantee holds (modulo other edge cases)', '- Writes fail when you cannot reach w home nodes'] },
          right: { title: 'Sloppy quorum + hinted handoff', points: ['+ Writes succeed as long as any w nodes are reachable', '+ Great for write availability and low latency', '- No overlap guarantee until handoff completes', '- Stale reads more likely during outages'] } },
        { t: 'callout', kind: 'real', x: 'Riak enables sloppy quorums by default; Cassandra and Voldemort disable them by default. In Cassandra the closest analogue is the `ANY` write level, where a stored hint counts as success.' },
        { t: 'h', x: 'Multi-datacenter leaderless' },
        { t: 'p', x: 'Leaderless replication tolerates latency spikes, outages and concurrent writes, so it also suits multiple datacenters. Cassandra and Voldemort put replicas from all datacenters inside the same n, and the client typically waits for a quorum **inside its local datacenter** so cross-datacenter delay does not affect it. Riak keeps each cluster local to one datacenter and replicates between clusters asynchronously, much like multi-leader.' },
        { t: 'callout', kind: 'tip', x: 'If you see `LOCAL_QUORUM` in Cassandra, that is exactly this: wait for a majority in your own datacenter and let the remote copies catch up in the background.' }
      ]
    },
    {
      id: 'last-write-wins',
      title: 'Detecting concurrent writes: last write wins',
      tldr: 'Several clients may write the same key at once and replicas can see them in different orders. Overwriting blindly leaves replicas permanently different. LWW forces convergence with timestamps but silently discards writes.',
      points: [
        'Dynamo-style stores get concurrent writes even with strict quorums, plus conflicts from read repair and hinted handoff.',
        'Network delays and partial failures make events arrive in different orders on different replicas.',
        'If every replica just overwrites, replicas disagree forever.',
        'LWW: attach a timestamp, keep the highest, discard the rest. Convergent but lossy, and clock skew can drop even non-concurrent writes.',
        'Only safe if each key is written once and then treated as immutable (e.g. UUID keys).'
      ],
      blocks: [
        { t: 'p', x: 'In leaderless stores nothing orders the writes, and network delays or outages mean different replicas receive them in different orders. Here client A and client B write key X at the same time:' },
        { t: 'seq', q: true, cap: 'No ordering: each replica ends up with a different value',
          actors: [{ name: 'Client A', color: 'teal' }, 'Node 1', 'Node 2', 'Node 3', { name: 'Client B', color: 'purple' }],
          steps: [
            { from: 'Client A', to: 'Node 1', label: 'X = A' },
            { from: 'Client A', to: 'Node 2', label: 'X = A' },
            { from: 'Client B', to: 'Node 1', label: 'X = B (lost)', lost: true, color: 'red' },
            { from: 'Client B', to: 'Node 2', label: 'X = B' },
            { from: 'Client B', to: 'Node 3', label: 'X = B' },
            { from: 'Client A', to: 'Node 3', label: 'X = A (slow)', slow: true, dashed: true },
            { note: 'Node 1 = A, Node 2 = B, Node 3 = A: replicas disagree forever if each just overwrites', over: ['Node 1', 'Node 3'], color: 'red' }
          ] },
        { t: 'p', x: 'To converge, replicas must pick the same winner. The simplest approach is to declare that each replica keeps only the most “recent” value. But the quotes matter: neither client knew about the other, so neither write *happened first*. They are **concurrent**, and their order is undefined. We can impose an arbitrary order, though, by attaching a timestamp to each write and keeping the largest.' },
        { t: 'callout', kind: 'warn', q: true, title: 'LWW loses data', x: 'With several concurrent writes, all reported as successful to their clients (each reached w replicas), only **one** survives. The rest are silently discarded. LWW can even drop writes that were *not* concurrent: if one machine’s clock runs fast, its older write can beat a causally later write from a correct clock (see chapter 8).' },
        { t: 'table', head: ['Use LWW when…', 'Avoid LWW when…'], rows: [
          ['✓ the data is a cache; losing a write is harmless', '✗ every write matters (orders, balances, inventory)'],
          ['✓ each key is written once and never updated (e.g. UUID keys)', '✗ users or services update the same key concurrently'],
          ['✓ you can tolerate “last click wins” semantics', '✗ clocks are not tightly synchronised']
        ] },
        { t: 'callout', kind: 'real', x: 'LWW is the **only** conflict-resolution mode in Cassandra, and an opt-in in Riak. Cassandra’s recommended safe usage is to give each write a unique key (a UUID), so a key is never updated concurrently. DynamoDB global tables (multi-region writes) also resolve conflicts by last writer.' },
        { t: 'callout', kind: 'interview', x: 'If asked “what happens when two regions update the same row?”, do not stop at “last write wins”. Say what is lost, that wall clocks can be wrong, and what you would use instead (CRDTs, version vectors with app merge, or single-writer partitioning).' }
      ]
    },
    {
      id: 'happens-before-and-concurrency',
      title: 'The “happens-before” relationship and concurrency',
      tldr: 'Operation A happens before B if B knew about or builds on A. If neither knows about the other, they are concurrent. Version numbers let the server tell the difference without understanding the data.',
      points: [
        'Between two operations there are exactly three possibilities: A before B, B before A, or concurrent.',
        'Concurrent means unaware of each other, not “at the same wall-clock time”.',
        'If B happens after A, B safely overwrites A; if concurrent, keep both and merge.',
        'Server keeps a version per key, returns all unmerged values on read, and a client must read before it writes.',
        'A write carries the version it read; the server drops versions ≤ that and keeps higher ones as siblings.'
      ],
      blocks: [
        { t: 'p', x: 'To merge safely we first need to know when one write supersedes another and when they are really concurrent. A *happens before* B if B knows about A, depends on A, or builds upon A. Two operations are **concurrent** if neither happens before the other.' },
        { t: 'cards', items: [
          { title: 'Causal (A before B)', x: 'A inserts a row, then B increments the value A inserted. B builds on A, so B overwrites A.' },
          { title: 'Concurrent', x: 'Two clients write key X without either having seen the other’s write. No dependency, so neither “wins” naturally.' }
        ] },
        { t: 'callout', kind: 'key', q: true, x: 'Concurrency is about **knowledge, not clocks**. Two operations hours apart can still be concurrent if a network partition kept either from learning about the other. Two operations at nearly the same instant are not concurrent if one saw the other’s result.' },
        { t: 'h', x: 'Capturing happens-before (one replica first)' },
        { t: 'p', x: 'Take two clients adding to the same shopping cart. The server keeps a **version number per key**; it hands out a new version on every write.' },
        { t: 'seq', q: true, cap: 'Shopping cart: the server detects supersede vs concurrent using only version numbers',
          actors: [{ name: 'Client 1', color: 'teal' }, { name: 'Server', color: 'blue' }, { name: 'Client 2', color: 'purple' }],
          steps: [
            { from: 'Client 1', to: 'Server', label: 'add milk (no version)' },
            { from: 'Server', to: 'Client 1', label: 'v1: [milk]', dashed: true },
            { from: 'Client 2', to: 'Server', label: 'add eggs (no version)' },
            { from: 'Server', to: 'Client 2', label: 'v2: [milk] [eggs]', dashed: true },
            { from: 'Client 1', to: 'Server', label: '[milk, flour] on v1' },
            { from: 'Server', to: 'Client 1', label: 'v3: [milk,flour] [eggs]', dashed: true },
            { from: 'Client 2', to: 'Server', label: '[eggs, milk, ham] on v2' },
            { from: 'Server', to: 'Client 2', label: 'v4: [milk,flour] [eggs,milk,ham]', dashed: true },
            { from: 'Client 1', to: 'Server', label: '[milk,flour,eggs,bacon] on v3' },
            { from: 'Server', to: 'Client 1', label: 'v5: two siblings remain', dashed: true },
            { note: 'Old versions get overwritten; nothing is lost', over: ['Server'], color: 'green' }
          ] },
        { t: 'ol', q: true, items: [
          'The server keeps a version number per key and bumps it on every write, storing the value with its version.',
          'A read returns **all** values that have not been overwritten, plus the latest version number. A client must read before writing.',
          'A write includes the version from the prior read and the **merged** result of all values it received.',
          'On receiving a write with version V, the server may overwrite everything at V or below (they were merged in) but keeps everything higher (those are concurrent).'
        ] },
        { t: 'callout', kind: 'tip', x: 'The server never interprets the value, so it can be any structure. A write with **no** version is concurrent with everything, so it overwrites nothing and simply becomes another sibling.' }
      ]
    },
    {
      id: 'merging-siblings-and-version-vectors',
      title: 'Merging siblings and version vectors',
      tldr: 'Concurrent values are kept as siblings and the application merges them (e.g. union for a cart; tombstones for deletes). With multiple replicas the version number becomes a version vector, one counter per replica.',
      points: [
        'Siblings: concurrent values the store keeps instead of discarding; the client merges them on a later write.',
        'Union works for add-only carts, but removals reappear unless you leave a tombstone.',
        'CRDTs merge siblings automatically and preserve deletes in sensible ways.',
        'With several replicas, a single version number is not enough: use a version vector (a counter per replica).',
        'Version vectors let the database tell overwrite from concurrent, so reading from one replica and writing to another is safe.'
      ],
      blocks: [
        { t: 'h', x: 'Merging siblings' },
        { t: 'p', x: 'The algorithm never silently drops data, but it shifts work to the client: when several values come back, the client must clean up by merging them (Riak calls them **siblings**). Picking one by timestamp would be LWW again, which loses data, so merge intelligently. For the cart, a reasonable merge is the union.' },
        { t: 'code', lang: 'js', cap: 'Merge by union (add-only cart)', x: "const siblingA = ['milk', 'flour', 'eggs', 'bacon'];\nconst siblingB = ['eggs', 'milk', 'ham'];\n\nconst merged = [...new Set([...siblingA, ...siblingB])];\n// → ['milk','flour','eggs','bacon','ham']   nothing lost" },
        { t: 'callout', kind: 'gotcha', q: true, title: 'Deletes need tombstones', x: 'If users can also *remove* items, a plain union resurrects them: an item removed from one sibling still appears in the other. So an item cannot simply be deleted: leave a **tombstone** (a deletion marker with a version) so merges know it was removed. This is the same word as in log compaction.' },
        { t: 'callout', kind: 'real', x: 'Riak’s datatype support uses **CRDTs** that merge siblings automatically (including preserving deletes), sparing you from hand-written, error-prone merge code.' },
        { t: 'h', x: 'Version vectors: many replicas, no leader' },
        { t: 'p', x: 'A single version number works for one replica. With several replicas accepting writes, you need a version number **per replica**. Each replica increments its own counter when it handles a write and remembers the counters it has seen from the others. The collection of all counters is a **version vector**.' },
        { t: 'table', q: true, head: ['Vector 1', 'Vector 2', 'Relation', 'What the store does'], rows: [
          ['[A:2, B:1]', '[A:2, B:2]', 'second dominates the first (every counter ≥)', '✓ second happened after: overwrite the first'],
          ['[A:2, B:2]', '[A:2, B:1]', 'first dominates the second', '✓ first is newer: the second is obsolete'],
          ['[A:2, B:1]', '[A:1, B:2]', 'neither dominates', '⚠ concurrent: keep both as siblings']
        ], cap: 'Comparing version vectors (A and B are replica IDs)' },
        { t: 'widget', name: 'conflict', cap: 'Try: pick the version-vector strategy, write on replica 1 and replica 2, and sync. A causally later write overwrites cleanly, while concurrent ones become siblings.' },
        { t: 'callout', kind: 'key', q: true, x: 'Like version numbers in the single-replica example, version vectors travel to the client on a read and must be sent back on the next write (Riak calls this the **causal context**). That makes it safe to read from one replica and write to another: at worst you create siblings, but no data is lost as long as they are merged correctly.' },
        { t: 'callout', kind: 'note', title: 'Version vector vs vector clock', x: 'The two terms are often used interchangeably, but they differ subtly. When comparing the state of replicas, **version vectors** are the right structure. Riak 2.0 uses a refinement called the *dotted version vector*.' },
        { t: 'callout', kind: 'interview', x: 'Summary to give: “leaderless stores detect concurrent writes with version vectors, keep siblings, and let the app (or a CRDT) merge them; LWW is the lossy shortcut that Cassandra uses.”' }
      ]
    },
  ],
  cheatsheet: {
    title: 'Replication cheat sheet',
    blocks: [
      { t: 'table', head: ['', 'Single-leader', 'Multi-leader', 'Leaderless (Dynamo-style)'], rows: [
        ['Who accepts writes', 'One leader', 'Several leaders (e.g. one per datacenter / device)', 'Any replica'],
        ['Write conflicts', '✓ none (single ordering)', '✗ yes: must detect and resolve', '✗ yes: concurrent writes, siblings / LWW'],
        ['Node failure', '⚠ failover (detect, elect, reroute, split-brain risk)', '✓ other leaders keep working', '✓ no failover: quorum rides it out'],
        ['Write latency', '~ a remote user pays the WAN trip to the leader', '✓ local leader, async to others', '✓ wait for w fastest replicas'],
        ['Consistency', '✓ simplest to reason about; followers may lag', '✗ weak; hard to reason about', '✗ weak; stale reads even with quorums'],
        ['Catch-up mechanism', 'Replay the leader’s ordered log', 'Exchange logs, resolve conflicts', 'Read repair + anti-entropy + hinted handoff'],
        ['Good for', 'Most apps, OLTP, read scaling', 'Multi-region writes, offline sync, collaborative editing', 'High availability, always-writable, multi-DC'],
        ['Examples', 'PostgreSQL, MySQL, MongoDB, Kafka partitions', 'CouchDB, MySQL Group Replication, BDR, Google Docs (OT)', 'Cassandra, Riak, Voldemort, Dynamo']
      ], cap: 'The three replication architectures at a glance' },
      { t: 'callout', kind: 'key', title: 'Quorum cheat box', x: '**n** = replicas per key, **w** = write acks needed, **r** = replicas read.\n\n**w + r > n** → every read overlaps the latest successful write (strict quorum).\n\nTolerates **n − w** down nodes for writes, **n − r** for reads. Majority: w = r = ⌈(n+1)/2⌉ (n = 3 → 2/2, n = 5 → 3/3).\n\n**w = n, r = 1**: fast reads, any failure blocks writes. **w = 1, r = n**: fast writes, any failure blocks reads. **w + r ≤ n**: low latency, stale reads possible.\n\nSloppy quorum = availability, **not** a real quorum. Quorums never give read-your-writes or monotonic reads by themselves.' },
      { t: 'table', head: ['Lag anomaly', 'Guarantee', 'Fix'], rows: [
        ['I wrote it and now it is gone', 'Read-after-write', 'Read own data from leader / track last-write position'],
        ['I saw it, then it vanished', 'Monotonic reads', 'Pin the user to one replica'],
        ['Reply appears before the question', 'Consistent prefix reads', 'Related writes to the same partition / track causality']
      ], cap: 'Replication lag quick reference' }
    ]
  },
  recall: [
    { q: 'Why is making every follower synchronous a bad idea, and what do real systems do instead?', a: 'One slow or dead follower would block all writes. They use **semi-synchronous** replication: one follower is synchronous (so there are always two up-to-date copies) and the rest are asynchronous; if the sync one stalls, another is promoted into that role.' },
    { q: 'How do you add a new follower to a live leader without downtime?', a: 'Take a consistent snapshot (no lock) tied to an exact log position, copy it to the new node, then have it request all changes since that position. When it has applied the backlog it has **caught up** and streams live.' },
    { q: 'List the steps of automatic failover and two ways it goes wrong.', a: '**Detect** (timeout), **choose** a new leader (most up-to-date replica), **reconfigure** clients and demote the old leader. Pitfalls: lost writes if the new leader was behind, split brain with two leaders, and a timeout that is too long (slow recovery) or too short (needless failovers).' },
    { q: 'Why is statement-based replication fragile, and what replaced it?', a: 'Nondeterministic functions (`NOW()`, `RAND()`), order-dependent statements and side effects make replicas diverge. **Row-based logical logs** replaced it, as they ship resulting row changes and are independent of the storage engine.' },
    { q: 'What is the difference between WAL shipping and a logical log?', a: 'WAL shipping sends low-level byte changes to disk blocks, so leader and follower must run compatible storage engines and versions. A logical log describes changes per row, so versions can differ (zero-downtime upgrades) and external systems can consume it (CDC).' },
    { q: 'A user posts a comment, reloads, and it is missing. What happened and how do you fix it?', a: 'The read hit a follower that had not yet received the write (replication lag). You need **read-after-write consistency**: read data the user may have changed from the leader, or from a replica at least as fresh as the user’s last write position.' },
    { q: 'What are monotonic reads, and how do you get them?', a: 'A user never reads older data after having read newer data. Typically route each user to the same replica (e.g. hash of the user ID) so consecutive reads do not bounce between fresh and lagging replicas.' },
    { q: 'What anomaly do consistent prefix reads prevent, and when does it appear?', a: 'Seeing an effect before its cause (an answer before the question). It appears in partitioned databases where partitions replicate at different speeds. Fix by putting causally related writes in the same partition or tracking causal dependencies.' },
    { q: 'Give three situations where multi-leader replication makes sense, and the cost.', a: 'Multi-datacenter operation (local writes, tolerance of WAN issues), clients that work offline (each device is a leader), and real-time collaborative editing. The cost is **write conflicts** that must be detected and resolved.' },
    { q: 'Why is last-write-wins dangerous?', a: 'It makes replicas converge by keeping the write with the highest timestamp and discarding the rest, so acknowledged writes are silently lost. Clock skew can even make an older write beat a newer one. It is fine for caches or write-once keys.' },
    { q: 'State the quorum condition and what it guarantees.', a: 'With n replicas, w write acks and r read replicas, **w + r > n** means the read set overlaps the latest write set, so at least one replica read has the newest value. It tolerates n − w down nodes for writes and n − r for reads.' },
    { q: 'What is a sloppy quorum and what do you give up?', a: 'When home nodes are unreachable, writes are accepted by other reachable nodes and forwarded later (hinted handoff). You gain write availability but lose the overlap guarantee: a read may miss the value until the handoff completes.' },
    { q: 'How do read repair and anti-entropy differ?', a: 'Read repair fixes a stale replica when a read notices a mismatch, so it only heals data that is read. Anti-entropy is a background process that compares and copies missing data, so rarely-read data is also repaired, but with no ordering and some delay.' },
    { q: 'How does a Dynamo-style store decide whether two writes are concurrent?', a: 'With version numbers (one replica) or version vectors (many). A write carries the version it was based on: anything at or below that version is overwritten, anything higher is concurrent and kept as a sibling for the application (or a CRDT) to merge.' }
  ]
});
