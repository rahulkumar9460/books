DDIA.chapter({
  id: 'ch09',
  num: 9,
  title: 'Consistency and Consensus',
  tagline: 'What “consistent” can mean across replicas, and how nodes agree on anything at all',
  why: 'Every time you want a unique username, a distributed lock, a single leader or an atomic multi-node update, you are secretly asking nodes to agree despite crashes, pauses and slow networks. This chapter shows the ladder of guarantees you can ask for, what each rung costs, and why they all boil down to one problem: consensus.',
  overview: [
    { t: 'flow', cap: 'Chapter map: weak guarantees on the left, the agreement machinery on the right', cols: 4, rows: 3,
      nodes: [
        { id: 'ev', label: 'Eventual\nconsistency', sub: 'weak but fast', col: 0, row: 0, color: 'gray', w: 130 },
        { id: 'ca', label: 'Causal\nconsistency', sub: 'cause before effect', col: 1, row: 0, color: 'purple', w: 130 },
        { id: 'li', label: 'Linearizability', sub: 'looks like one copy', col: 2, row: 0, color: 'blue', w: 130 },
        { id: 'la', label: 'Lamport\ntimestamps', sub: 'order, no finality', col: 1, row: 1.4, color: 'amber', w: 130 },
        { id: 'tob', label: 'Total order\nbroadcast', sub: 'a shared log', col: 2, row: 1.4, color: 'amber', w: 130 },
        { id: 'co', label: 'Consensus', sub: 'Paxos · Raft · Zab', col: 3, row: 0.7, color: 'green', w: 130 },
        { id: 'tp', label: 'Two-phase\ncommit', sub: 'atomic commit, blocks', col: 2, row: 2.5, color: 'red', w: 130 },
        { id: 'zk', label: 'ZooKeeper\netcd', sub: 'consensus as a service', col: 3, row: 2.2, color: 'teal', w: 130 }
      ],
      edges: [
        { from: 'ev', to: 'ca', label: 'stronger' },
        { from: 'ca', to: 'li', label: 'stronger' },
        { from: 'ca', to: 'la', label: 'implement\nwith', dx: 36 },
        { from: 'la', to: 'tob', label: 'finality' },
        { from: 'tob', to: 'co', label: 'equivalent', dx: 6, dy: 12 },
        { from: 'li', to: 'co', label: 'equivalent', dx: 6, dy: -12 },
        { from: 'tp', to: 'co', label: 'weaker\ncousin', dx: 20 },
        { from: 'co', to: 'zk', label: 'outsourced to', dx: 40 }
      ] },
    { t: 'callout', kind: 'key', x: '**The one idea of this chapter:** a surprising list of problems (locks, unique constraints, leader election, atomic commit, ordered logs) are all the *same* problem — get several nodes to **decide one thing, irrevocably**. Solve it once with a consensus algorithm, or avoid needing it, and you stop reinventing split-brain bugs.' }
  ],
  topics: [
    {
      id: 'consistency-guarantees',
      title: 'Consistency guarantees: eventual consistency is weak',
      tldr: 'Eventual consistency only promises that replicas converge someday: no deadline, no read-your-writes. Stronger models are easier to program against but cost speed or availability.',
      points: [
        'Eventual consistency = “stop writing, wait long enough, replicas agree”. A better name is convergence.',
        'It says nothing about *when*; until then a read may return old data, other data, or nothing.',
        'Bugs hide until a fault or high concurrency exposes them, so testing rarely finds them.',
        'Stronger models (causal, linearizable) trade performance and fault tolerance for simpler reasoning.',
        'Consistency models (about replicas) are a different axis from isolation levels (about concurrent transactions).'
      ],
      blocks: [
        { t: 'p', x: 'Look at two replicas of the same database at the same instant and you will usually see different data, because writes reach different nodes at different times. This is true for single-leader, multi-leader and leaderless setups alike. Almost every replicated database promises at least **eventual consistency**: if writes stop, all replicas eventually return the same value.' },
        { t: 'p', x: 'That is a very weak promise. A variable in a normal program never behaves this way: you assign it, you read it back, you get your value. A database *looks* like a variable but, with eventual consistency, a read right after a write can hit a lagging replica and miss it, or fail entirely.' },
        { t: 'flow', q: true, cap: 'The ladder of guarantees: each step up is easier for programmers and costlier for the system', cols: 4, rows: 1,
          nodes: [
            { id: 'e', label: 'Eventual', sub: 'converge “sometime”', col: 0, row: 0, color: 'gray' },
            { id: 'c', label: 'Causal', sub: 'cause before effect', col: 1.4, row: 0, color: 'purple' },
            { id: 'l', label: 'Linearizable', sub: 'acts like one copy', col: 2.8, row: 0, color: 'blue' }
          ],
          edges: [
            { from: 'e', to: 'c', label: 'more order' },
            { from: 'c', to: 'l', label: 'more recency' }
          ] },
        { t: 'callout', kind: 'warn', title: 'Why this bites in production', x: 'The anomalies of eventual consistency only show up during a network blip, a failover, or heavy concurrency. The app “works fine” in tests and on quiet days, then loses a user’s update when it matters. You must know exactly which guarantee your database gives and not assume more.' },
        { t: 'callout', kind: 'note', title: 'Consistency is not isolation', x: 'Transaction isolation (Chapter 7) is about racing *transactions*. Distributed consistency is about keeping *replicas* coordinated despite delays and faults. They overlap in places but are mostly independent knobs.' },
        { t: 'compare',
          left: { title: 'Weak guarantees', sub: 'eventual consistency', points: ['+ Fast: any replica can answer', '+ Keeps working through partitions', '- Reads can be stale or surprising', '- Application must tolerate (and test) anomalies'] },
          right: { title: 'Strong guarantees', sub: 'linearizable, causal', points: ['+ Behaves like a variable in one process', '+ Far fewer edge cases to reason about', '- Slower, needs coordination', '- Less available when the network breaks'] } },
        { t: 'callout', kind: 'interview', x: 'Never say “the database is consistent”. Say which guarantee a given read gets: “profile reads are eventually consistent but read-your-writes for the author; the unique-username check is linearizable”.' }
      ]
    },
    {
      id: 'what-is-linearizability',
      title: 'Linearizability: what makes a system linearizable?',
      tldr: 'Linearizability makes replicated data look like one copy: once any client has seen a new value, every later read, from anyone, must see it too. It is a recency guarantee.',
      points: [
        'Each operation takes effect atomically at one instant between its start and its end.',
        'A read that starts after a write finishes must see it; overlapping reads may see old or new.',
        'Once one read returns the new value, no later read may return the old one (no flip-flopping).',
        'Also called atomic, strong or external consistency. It is about single objects, not transactions.',
        'Not the same as serializability; a database can offer both (strict serializability).'
      ],
      blocks: [
        { t: 'p', x: 'Wouldn’t life be simpler if the database just pretended there was only one copy of the data? That is the idea. In a **linearizable** system, as soon as a write completes, every client reading afterwards must see it: the value can never come from a stale replica or cache. It is a **recency guarantee**.' },
        { t: 'seq', q: true, cap: 'The book’s World Cup example: Bob asks after Alice told him the result, yet gets an older answer',
          actors: [{ name: 'Alice', color: 'teal' }, { name: 'Replica 1', color: 'green' }, { name: 'Replica 2', color: 'red' }, { name: 'Bob', color: 'teal' }],
          steps: [
            { from: 'Alice', to: 'Replica 1', label: 'refresh page' },
            { from: 'Replica 1', to: 'Alice', label: 'final: Germany won', dashed: true, color: 'green' },
            { note: 'Alice tells Bob out loud', over: ['Alice', 'Bob'], color: 'amber' },
            { from: 'Bob', to: 'Replica 2', label: 'refresh page' },
            { from: 'Replica 2', to: 'Bob', label: 'game in progress', dashed: true, color: 'red' },
            { note: 'Bob started after Alice finished but saw older data: not linearizable', over: ['Alice', 'Bob'], color: 'red' }
          ] },
        { t: 'h', x: 'The rules, precisely' },
        { t: 'p', x: 'Every request has a start (sent) and an end (response received). The database processed it at some unknown instant in between. From that we get three rules for a register `x`:' },
        { t: 'ol', items: [
          'A read that **finished before** a write began must return the **old** value.',
          'A read that **started after** a write finished must return the **new** value.',
          'A read that **overlaps** the write may return either, **but** once any read has returned the new value, every read that starts later (same client or another) must return it too.'
        ] },
        { t: 'callout', kind: 'key', q: true, x: 'Think of the value flipping from old to new at **one instant** somewhere inside the write. Reads before that instant see old, reads after see new, and time never runs backwards.' },
        { t: 'seq', cap: 'The third rule: A saw the new value while the write was still in flight, so B (who starts later) must see it too',
          actors: [{ name: 'Writer C', color: 'teal' }, { name: 'Database', color: 'blue' }, { name: 'Reader A', color: 'teal' }, { name: 'Reader B', color: 'teal' }],
          steps: [
            { from: 'Writer C', to: 'Database', label: 'write(x = 1)', slow: true, color: 'amber' },
            { from: 'Reader A', to: 'Database', label: 'read(x)' },
            { from: 'Database', to: 'Reader A', label: '1', dashed: true },
            { note: 'x flipped to 1 at some instant; the write is not yet acknowledged', over: ['Writer C', 'Database'], color: 'amber' },
            { from: 'Reader B', to: 'Database', label: 'read(x)' },
            { from: 'Database', to: 'Reader B', label: 'must be 1', dashed: true, color: 'green' },
            { from: 'Database', to: 'Writer C', label: 'ok', dashed: true }
          ] },
        { t: 'widget', name: 'linearizable', cap: 'Try: read from the lagging replica after Alice has seen the result, then switch to linearizable mode and partition the network.', q: true },
        { t: 'h', x: 'Linearizability vs serializability' },
        { t: 'compare', q: true,
          left: { title: 'Serializability', sub: 'a property of transactions', points: ['Transactions touching many objects behave as if run one at a time', 'The serial order may differ from real-time order', 'No recency promise: a snapshot-based read can be stale', 'Prevents write skew and phantoms'] },
          right: { title: 'Linearizability', sub: 'a recency guarantee on one object', points: ['Reads and writes on a single register', 'Order must respect real time', 'Says nothing about grouping ops into transactions', 'Does not prevent write skew on its own'] } },
        { t: 'p', x: 'A database can provide both, which is called **strict serializability**. 2PL-based and actual-serial-execution engines are typically linearizable. Serializable snapshot isolation (SSI) is *not*: reading from a consistent snapshot deliberately ignores newer writes.' },
        { t: 'details', title: 'Go deeper: how to test linearizability', blocks: [
          { t: 'p', x: 'Add an atomic **compare-and-set** (`cas(x, old, new)`) to reads and writes and draw each operation as a bar from request to response. Mark a point inside every bar where it “took effect”. The system is linearizable if you can place these points so that joining them left to right gives a valid register history and the line never moves backwards in time.' },
          { t: 'p', x: 'The check is computationally expensive but possible: record all request and response timings, then search for a valid order. Jepsen’s checkers do this against real databases. It is also fine for an operation’s response to be delayed after its effect: a read may return a value before the writer hears “ok”.' }
        ] }
      ]
    },
    {
      id: 'relying-on-linearizability',
      title: 'Relying on linearizability',
      tldr: 'You need it for locks and leader election, hard uniqueness constraints, and any case where two channels race (e.g. file store plus message queue). Elsewhere you can often relax.',
      points: [
        'Locks and leader election: everyone must agree who holds the lock, or you get split brain.',
        'A hard uniqueness constraint (username, seat, balance ≥ 0) is a compare-and-set on one up-to-date value.',
        'Cross-channel races: a message can outrun the data it points to if storage is not linearizable.',
        'Loose constraints (overbooking with compensation) and foreign keys usually do not need it.'
      ],
      blocks: [
        { t: 'p', x: 'A stale football score is harmless. But some tasks only work if everyone agrees on the *current* value. Three situations come up again and again.' },
        { t: 'table', q: true, head: ['Need', 'Why it needs linearizability', 'Without it'], rows: [
          ['Locks and leader election', 'All nodes must agree who owns the lock (the lock *is* a linearizable register)', '✗ two leaders (split brain), diverging data'],
          ['Uniqueness and similar constraints', 'Claiming a username is a compare-and-set on one value: set to my id only if currently null', '✗ duplicate usernames, oversold stock, double-booked seat, negative balance'],
          ['Cross-channel timing dependencies', 'A second channel (queue, phone call) tells someone to read data that must already be visible', '✗ the reader sees an old or missing value']
        ] },
        { t: 'h', x: 'Locks and leader election' },
        { t: 'p', x: 'The simplest way to pick a leader is a lock: every node that starts tries to acquire it, and the winner leads. However the lock is built, it must be linearizable, otherwise two nodes can both believe they hold it. That is why ZooKeeper and etcd, which build linearizable operations on consensus, are the standard tools for this.' },
        { t: 'h', x: 'Constraints and uniqueness' },
        { t: 'callout', kind: 'example', title: 'Claiming a username', x: 'Two users register as “alice” at the same moment. Treat each registration as `cas(username[alice], null, userId)`. Exactly one succeeds; the other sees a non-null value and gets an error. If the check is not linearizable, both may succeed. The same pattern protects account balances, stock levels and seat bookings.' },
        { t: 'callout', kind: 'tip', x: 'Many real constraints can be loose. If a flight is overbooked you rebook someone and apologise with a voucher. Only a **hard** constraint (like a relational unique index) truly needs linearizability; foreign-key and attribute constraints do not.' },
        { t: 'h', x: 'Cross-channel timing dependencies' },
        { t: 'p', x: 'Alice’s voice was a second channel next to the database: that is the only reason the stale read was noticeable. The same thing happens in software, e.g. a photo-thumbnail pipeline:' },
        { t: 'flow', q: true, cap: 'Two channels race: the queue message can arrive before the storage service has replicated the new photo', cols: 3.6, rows: 2,
          nodes: [
            { id: 'w', label: 'Web server', col: 0.2, row: 0, color: 'blue' },
            { id: 's', label: 'File storage', sub: 'replicated', col: 2.4, row: 0, color: 'gray', shape: 'db' },
            { id: 'q', label: 'Message queue', col: 0.2, row: 1.3, color: 'amber' },
            { id: 'r', label: 'Image resizer', col: 2.4, row: 1.3, color: 'blue' }
          ],
          edges: [
            { from: 'w', to: 's', label: '1  save photo' },
            { from: 'w', to: 'q', label: '2  “resize it”', dx: 52 },
            { from: 'q', to: 'r', label: '3  deliver job' },
            { from: 'r', to: 's', label: '4  fetch photo\n(may be stale!)', color: 'red', dx: 62 }
          ] },
        { t: 'p', x: 'If the file store is linearizable, step 4 always finds the photo. If not, the resizer may fetch an old version (or nothing) and produce a thumbnail that is permanently out of sync. You can avoid this without linearizability (for example by passing a version or timestamp through the queue and waiting for it), but that is extra complexity.' },
        { t: 'callout', kind: 'real', x: 'ZooKeeper and etcd provide the locks and leases that most clustered systems rely on. Oracle RAC takes a linearizable lock per disk page on the transaction critical path, which is why it wants a dedicated cluster interconnect.' },
        { t: 'callout', kind: 'interview', x: '“Unique username across regions?” is a linearizability question in disguise. Name the single decision point: a unique index on a single leader, or a consensus-backed compare-and-set. Then say what the user sees during a partition.' }
      ]
    },
    {
      id: 'implementing-linearizable',
      title: 'Implementing linearizable systems',
      tldr: 'Consensus-based stores (ZooKeeper, etcd) are linearizable. Single-leader can be, with care. Multi-leader is not. Leaderless quorums are not, even with w + r > n.',
      points: [
        'One copy is trivially linearizable but not fault tolerant, so we replicate and then must work for it.',
        'Single-leader: reads from the leader or sync followers can be linearizable, but delusional leaders and async failover break it.',
        'Consensus algorithms are built to avoid split brain and stale replicas, so they give safe linearizable storage.',
        'Multi-leader: concurrent writes on several nodes mean conflicts, hence no single timeline.',
        'Leaderless: time-based LWW and sloppy quorums break it; even strict quorums race under variable delays.'
      ],
      blocks: [
        { t: 'p', x: 'The easiest linearizable database has exactly one copy of the data on one machine. It also loses everything when that machine dies. So we replicate, and the question becomes: which replication styles can still behave like one copy?' },
        { t: 'table', q: true, head: ['Replication style', 'Linearizable?', 'Why'], rows: [
          ['Single-leader', '~ potentially', 'Reads from the leader or a synchronous follower can be. But a node may wrongly think it is still the leader, async failover can lose committed writes, and snapshot isolation reads are stale by design.'],
          ['Consensus (ZooKeeper, etcd)', '✓ yes', 'Built-in protection against split brain and stale replicas.'],
          ['Multi-leader', '✗ no', 'Writes are accepted on several nodes and replicated asynchronously, so conflicts appear. Conflicts only exist because there is no single copy.'],
          ['Leaderless (Dynamo-style)', '✗ probably not', 'LWW with wall clocks suffers skew, sloppy quorums ignore the quorum, and even strict quorums can race.']
        ] },
        { t: 'h', x: 'Why quorums are not enough' },
        { t: 'p', x: 'It feels like `w + r > n` should give a strongly consistent read. The sequence below shows otherwise. The writer is still sending `x = 1` to all three replicas when reader A finds the new value on one node of its quorum and returns it. Reader B starts afterwards, but its quorum happens to hit two replicas that the write has not reached yet.' },
        { t: 'seq', cap: 'n = 3, w = 3, r = 2: the quorum condition holds, but B (after A) reads the older value',
          actors: [{ name: 'Writer', color: 'teal' }, { name: 'Replica 1', color: 'blue' }, { name: 'Replica 2', color: 'gray' }, { name: 'Replica 3', color: 'gray' }, { name: 'Readers', color: 'teal' }],
          steps: [
            { from: 'Writer', to: 'Replica 1', label: 'x = 1 (arrives)', color: 'green' },
            { from: 'Writer', to: 'Replica 2', label: 'x = 1 (delayed)', slow: true, dashed: true, color: 'amber' },
            { from: 'Writer', to: 'Replica 3', label: 'x = 1 (delayed)', slow: true, dashed: true, color: 'amber' },
            { from: 'Readers', to: 'Replica 1', label: 'A reads: 1' },
            { from: 'Readers', to: 'Replica 2', label: 'A reads: 0' },
            { note: 'A returns 1 (the newer value of its quorum)', over: ['Readers', 'Replica 1'], color: 'green' },
            { from: 'Readers', to: 'Replica 2', label: 'B reads: 0', color: 'red' },
            { from: 'Readers', to: 'Replica 3', label: 'B reads: 0', color: 'red' },
            { note: 'B started after A finished, yet saw 0: not linearizable', over: ['Replica 1', 'Replica 3'], color: 'red' }
          ] },
        { t: 'callout', kind: 'gotcha', q: true, x: '“Quorum reads and writes give strong consistency” is false. Assume a Dynamo-style leaderless store is **not** linearizable. It *can* be made so (readers repair stale replicas synchronously before returning, writers first read the latest state from a quorum), but that costs performance. Riak does not do it; Cassandra waits for read repair but still loses linearizability under concurrent writes because of last-write-wins. And a linearizable compare-and-set cannot be built this way at all: it needs consensus.' },
        { t: 'callout', kind: 'real', x: 'etcd serves linearizable reads by default. ZooKeeper’s writes are linearizable, but a plain read may be served by a lagging follower unless the client calls `sync()` first.' },
        { t: 'callout', kind: 'interview', x: 'When asked “how do I get strong consistency in Cassandra/Dynamo?”, say that quorums reduce staleness but do not give linearizability; for compare-and-set semantics (e.g. lightweight transactions) the system runs a consensus round (Paxos) per operation, and that is slower.' }
      ]
    },
    {
      id: 'cost-of-linearizability',
      title: 'The cost of linearizability: CAP and latency',
      tldr: 'During a network partition you must choose: stay linearizable (some replicas refuse requests) or stay available (and risk stale or diverging data). Linearizability is also slow even when the network is fine.',
      points: [
        'CAP, stated usefully: when a partition happens, you get either linearizability or availability, not both.',
        '“Pick 2 of 3” is misleading: partitions are a fault, not a choice. No partition, no trade-off.',
        'CAP covers only linearizability and only partitions; it ignores latency and other faults, so its practical value is limited.',
        'Even CPU memory is not linearizable: caches buy speed. Most systems drop linearizability for performance, not for fault tolerance.',
        'A proven result: linearizable response time grows with network delay uncertainty.'
      ],
      blocks: [
        { t: 'p', x: 'Take two datacenters with a broken link between them (each still works internally). A multi-leader database simply keeps accepting writes in both places and syncs later. A single-leader database can only accept writes and linearizable reads where the leader lives; clients stuck in the follower datacenter get errors or have to settle for stale local reads.' },
        { t: 'flow', q: true, cap: 'A partition forces a choice for the side that cannot reach the leader', cols: 3.4, rows: 2,
          nodes: [
            { id: 'l', label: 'Leader', sub: 'Datacenter 1', col: 0.4, row: 0, color: 'blue', w: 130 },
            { id: 'f', label: 'Follower', sub: 'Datacenter 2', col: 2.0, row: 0, color: 'gray', w: 130 },
            { id: 'ok', label: 'DC 1 clients', sub: 'work normally', col: 0.4, row: 1.3, color: 'green', w: 130 },
            { id: 'bad', label: 'DC 2 clients', sub: 'wait, fail or stale', col: 2.0, row: 1.3, color: 'amber', w: 130 }
          ],
          edges: [
            { from: 'l', to: 'f', label: 'network cut', color: 'red', style: 'dashed', arrow: false },
            { from: 'l', to: 'ok', label: 'reads + writes', dx: 46, both: true },
            { from: 'f', to: 'bad', label: 'cannot reach leader', dx: 56, both: true, color: 'amber' }
          ] },
        { t: 'callout', kind: 'key', q: true, title: 'CAP, stated properly', x: 'If your application **requires linearizability** and a replica is cut off from the others, that replica must **wait or return an error** (unavailable). If it **does not require** linearizability, each replica can keep serving requests independently (available) but may be stale or divergent. When the network is healthy you can have both.' },
        { t: 'callout', kind: 'warn', title: 'The limits of CAP', x: 'It models one consistency model (linearizability) and one fault (partition). It says nothing about latency, crashed nodes, or weaker-but-useful models such as causal consistency. Its definition of “available” is narrower than everyday usage, and many systems you would call highly available do not meet it. Use it as a reminder that the trade-off exists, then reason about concrete failure and latency behaviour instead.' },
        { t: 'h', x: 'The performance cost' },
        { t: 'p', x: 'Linearizability is slow all the time, not just when the network fails. Even RAM on a modern multi-core CPU is not linearizable: each core has its own cache and store buffer, so a read on another core may see an old value unless you insert a memory barrier. CAP cannot explain that (a single machine has no partitions): the reason is purely speed.' },
        { t: 'p', x: 'Most databases that skip linearizability do so for the same reason. And it is not just a bad implementation: a classic result says the response time of linearizable reads and writes is at least proportional to the *uncertainty* of network delays. Networks with variable delays (nearly all of them) therefore make linearizable operations inevitably slow.' },
        { t: 'table', q: true, head: ['Model', 'During a partition', 'Latency', 'Programming effort'], rows: [
          ['Linearizable', '✗ cut-off replicas must refuse', '✗ grows with network delay', '✓ easiest'],
          ['Causal', '✓ every replica keeps working', '✓ no cross-node waiting', '~ moderate'],
          ['Eventual', '✓ every replica keeps working', '✓ fastest', '✗ hardest']
        ], cap: 'Choose per operation, not per system' },
        { t: 'callout', kind: 'tip', x: 'A refinement worth quoting is PACELC: if there is a **P**artition choose **A**vailability or **C**onsistency; **E**lse (normal operation) choose **L**atency or **C**onsistency. It captures the second half of the story that CAP leaves out.' },
        { t: 'callout', kind: 'interview', x: 'Avoid “we are an AP system”. Say: “payments and inventory decrement are linearizable (we accept errors during a partition); the product catalogue and activity feed are eventually consistent (they stay up and may be seconds stale)”. Different operations can sit on different rungs.' }
      ]
    },
    {
      id: 'ordering-and-causality',
      title: 'Ordering and causality',
      tldr: 'Ordering keeps recurring because it preserves causality (causes before effects). Causal order is a partial order; linearizability is a total order and implies causality, but causal consistency is cheaper.',
      points: [
        'Causality: a question comes before its answer, a row is created before it is updated, a read sees what it depends on.',
        'Causal order is partial: concurrent events are incomparable (think Git branches). Linearizability gives a total order.',
        'Linearizable ⇒ causally consistent, not the other way around.',
        'Causal consistency is the strongest model that stays available and avoids network-delay slowdowns.',
        'To implement it, track what each operation “knew” (version vectors, generalised across the whole database).'
      ],
      blocks: [
        { t: 'p', x: 'Ordering has shown up all through the book: the leader orders the replication log, serializability picks a serial order, timestamps try to order writes. A common reason behind all of them is **causality**: cause before effect. We have met it as consistent-prefix reads (answer before question), snapshot isolation (a snapshot must include the cause of everything it contains), and write skew (the decision depended on an observation).' },
        { t: 'flow', q: true, cap: 'Causal order is a graph, like Git history: some events are ordered, others are concurrent (incomparable)', cols: 4, rows: 2,
          nodes: [
            { id: 'a', label: 'Question posted', col: 0, row: 0.5, color: 'blue' },
            { id: 'b', label: 'Answer from Bea', col: 1.4, row: 0, color: 'green' },
            { id: 'c', label: 'Answer from Carl', col: 1.4, row: 1, color: 'green' },
            { id: 'd', label: 'Accepted answer\nmerges both', col: 2.9, row: 0.5, color: 'purple' }
          ],
          edges: [
            { from: 'a', to: 'b', label: 'before' }, { from: 'a', to: 'c', label: 'before' },
            { from: 'b', to: 'd' }, { from: 'c', to: 'd' },
            { from: 'b', to: 'c', label: 'concurrent', style: 'dashed', color: 'amber', both: true, arrow: false }
          ] },
        { t: 'compare',
          left: { title: 'Linearizability', sub: 'total order', points: ['Any two operations can be compared', 'One timeline, no concurrency at all', '+ Simple to reason about', '- Needs coordination: slow, unavailable on partition'] },
          right: { title: 'Causal consistency', sub: 'partial order', points: ['Related events ordered, unrelated ones concurrent', 'Timeline branches and merges', '+ No coordination across unrelated ops', '+ Works through network partitions'] } },
        { t: 'callout', kind: 'key', q: true, x: '**Linearizability implies causality**: if you linearize everything, cause and effect are preserved for free, even across several channels. But **causal consistency is the strongest model that does not slow down with network delay and stays available under partitions**. Many systems that “need” linearizability only need causality.' },
        { t: 'h', x: 'Capturing causal dependencies' },
        { t: 'p', x: 'To stay causally consistent without linearizability, a replica must not apply an operation until everything it depended on has been applied. So we need to know what each operation had *seen* when it was issued: what did the CEO know about X when making decision Y?' },
        { t: 'ul', items: [
          'Version vectors (Chapter 5) detect causal vs concurrent writes for one key; they can be generalised to the whole database.',
          'The application passes back the version it read when it writes, like the version number in the shopping-cart example.',
          'SSI uses a similar idea: at commit it checks whether what the transaction read is still current.'
        ] },
        { t: 'callout', kind: 'real', x: 'Git history is a causal graph in miniature (branches are concurrency, merges join them). MongoDB offers causally consistent sessions. Fully causal-consistent databases are mostly research, with few production deployments.' }
      ]
    },
    {
      id: 'sequence-numbers-lamport',
      title: 'Sequence number ordering and Lamport timestamps',
      tldr: 'Cheap logical counters can give a total order consistent with causality. Lamport timestamps do this leaderlessly with (counter, node ID), but they cannot tell you when the order is final.',
      points: [
        'Tracking every causal dependency is expensive; a compact sequence number can capture causality instead.',
        'A single leader’s replication log counter already gives such an order.',
        'Odd/even counters, wall-clock timestamps and preallocated blocks are *not* consistent with causality.',
        'Lamport timestamp = (counter, nodeID); every message carries the max counter seen, and receivers jump forward to it.',
        'Not enough for “claim this username now”: you only know the order after hearing from every node.'
      ],
      blocks: [
        { t: 'p', x: 'Keeping the full causal graph is heavy: a client that read dozens of values before writing cannot easily say which of them influenced the write. The trick is to use **sequence numbers or logical timestamps**: tiny, totally ordered, and promised to respect causality (if A happened before B, A gets the smaller number). Concurrent operations are ordered arbitrarily, which is fine.' },
        { t: 'p', x: 'With a single leader this is easy: the leader increments a counter per write and puts it in the replication log. Followers applying the log in order are always causally consistent, even when behind. The hard case is **no single leader** (multi-leader, leaderless, partitioned).' },
        { t: 'table', q: true, head: ['Generator without a leader', 'How it works', 'Why it breaks causality'], rows: [
          ['Odd / even (or node ID bits)', 'Each node issues its own disjoint numbers', '✗ nodes go at different speeds, so a later op can get a smaller number'],
          ['Wall-clock timestamps', 'Time-of-day clock on the writer (used by LWW)', '✗ clock skew: a causally later write can carry an earlier time'],
          ['Preallocated blocks', 'Node A owns 1–1000, node B owns 1001–2000', '✗ a later op on A gets a number below an earlier op on B']
        ], cap: 'All three scale well and give unique numbers, but none is consistent with causality' },
        { t: 'h', x: 'Lamport timestamps' },
        { t: 'p', x: 'Leslie Lamport’s 1978 fix is tiny. Each node keeps a counter and stamps every operation with the pair `(counter, nodeID)`. Compare counters first; break ties with node ID. The magic is how counters move:' },
        { t: 'steps', q: true, items: [
          { title: 'Count every operation', x: 'Increment the local counter for each operation you process.' },
          { title: 'Carry the max', x: 'Clients and nodes attach the largest counter they have seen to every request and response.' },
          { title: 'Jump forward', x: 'A node that sees a larger counter than its own immediately raises its counter to it, so its next timestamp is bigger than anything it depends on.' }
        ] },
        { t: 'seq', cap: 'Client A learns counter 5 from node 2 and hands it to node 1, which jumps from 1 to 5',
          actors: [{ name: 'Node 1', color: 'blue' }, { name: 'Client A', color: 'teal' }, { name: 'Node 2', color: 'purple' }],
          steps: [
            { note: 'Node 1 counter = 1', over: ['Node 1'], color: 'blue' },
            { note: 'Node 2 counter = 5', over: ['Node 2'], color: 'purple' },
            { from: 'Client A', to: 'Node 2', label: 'write x' },
            { from: 'Node 2', to: 'Client A', label: 'ok ts = (5, 2)', dashed: true },
            { from: 'Client A', to: 'Node 1', label: 'write y, max seen = 5' },
            { note: 'Node 1 jumps 1 → 5, next op gets 6', over: ['Node 1'], color: 'blue' },
            { from: 'Node 1', to: 'Client A', label: 'ok ts = (6, 1)', dashed: true, color: 'green' }
          ] },
        { t: 'widget', name: 'lamport', cap: 'Try: send messages and deliver them out of order, then click “Two nodes claim alice concurrently” and notice you only learn the winner after seeing both claims.', q: true },
        { t: 'callout', kind: 'note', title: 'Lamport timestamps vs version vectors', x: 'Version vectors can tell whether two operations are **concurrent** or causally related. Lamport timestamps always force a total order, so from two timestamps alone you cannot tell. In return they are far more compact.' },
        { t: 'h', x: 'Why timestamp ordering is not enough' },
        { t: 'p', x: 'Take the unique username again. Two nodes get a registration for “alice”. Comparing Lamport timestamps tells you who was first, *after* you collect every claim. But a node must answer **right now**, and it cannot know whether another node is currently issuing a smaller timestamp for the same name. Asking everybody means one unreachable node blocks all registrations.' },
        { t: 'callout', kind: 'key', q: true, x: 'A total order is not enough: you also need to know **when the order is final**, i.e. that no operation can still slip in ahead of yours. That is the problem total order broadcast solves.' },
        { t: 'callout', kind: 'gotcha', x: 'Lamport and hybrid logical clocks are often used for ordering inside databases (e.g. for conflict resolution), but the ordering is only *consistent* with causality. It never lets one node decide on its own whether a constraint holds.' }
      ]
    },
    {
      id: 'total-order-broadcast',
      title: 'Total order broadcast',
      tldr: 'Total order broadcast delivers every message to every node, in the same order, with no loss. It is a replicated log, and the foundation for state-machine replication and linearizable storage.',
      points: [
        'Two guarantees: reliable delivery (all or none) and totally ordered delivery (same order everywhere).',
        'Order is fixed at delivery time: no message can be inserted into an earlier slot later. This is what timestamps lack.',
        'Use it for database replication (state-machine replication), serializable transactions, fencing tokens and lock services.',
        'Linearizable compare-and-set can be built on a log: append a claim, read the log, first claim wins.',
        'The reverse also works: a linearizable counter gives gap-free sequence numbers. Both are equivalent to consensus.'
      ],
      blocks: [
        { t: 'p', x: 'A single leader decides the order of all writes on one CPU core. That gives total order, but raises two questions: what if throughput exceeds one leader, and what happens on failover? Solving both is **total order broadcast** (also called atomic broadcast): a protocol for exchanging messages between nodes with two safety properties.' },
        { t: 'cards', q: true, items: [
          { title: 'Reliable delivery', x: 'If a message is delivered to one node, it is delivered to all. Retries continue until the network heals.' },
          { title: 'Totally ordered delivery', x: 'Every node delivers messages in exactly the same order.' },
          { title: 'Order is final', x: 'A node can never insert a message before ones already delivered. That finality is what Lamport timestamps lacked.' }
        ] },
        { t: 'callout', kind: 'note', title: 'Scope of the ordering guarantee', x: 'A database with a leader per partition orders writes **only within each partition**. That is why it cannot offer consistent snapshots or foreign-key references across partitions. Total order across all partitions is possible but needs extra coordination.' },
        { t: 'h', x: 'What it is good for' },
        { t: 'ul', items: [
          '**Database replication (state-machine replication):** if every replica applies the same writes in the same order, replicas stay identical.',
          '**Serializable transactions:** deterministic transactions executed as stored procedures in log order keep all partitions and replicas consistent.',
          '**A log:** delivering a message is appending to a write-ahead or replication log that every node can read identically.',
          '**Lock services with fencing tokens:** the log position of an acquire request is a monotonically increasing token (ZooKeeper’s `zxid`).'
        ] },
        { t: 'h', x: 'Linearizable storage from a log' },
        { t: 'p', x: 'Total order broadcast is asynchronous (nodes may lag), whereas linearizability is a recency guarantee. Still, a log is enough to build a linearizable compare-and-set. For usernames:' },
        { t: 'steps', q: true, items: [
          { title: 'Append a claim', x: 'Put “claim alice for user 42” on the log.' },
          { title: 'Wait for it to come back', x: 'Read the log until your own message is delivered to you.' },
          { title: 'Check who is first', x: 'If the first claim for “alice” is yours, you win; if someone else’s is earlier, abort.' }
        ] },
        { t: 'flow', q: true, cap: 'Everyone sees the same log, so everyone agrees that user 1 won and user 2 lost', cols: 4, rows: 2,
          nodes: [
            { id: 'u1', label: 'User 1', sub: 'claim “alice”', col: 0, row: 0, color: 'teal', shape: 'round' },
            { id: 'u2', label: 'User 2', sub: 'claim “alice”', col: 0, row: 1, color: 'teal', shape: 'round' },
            { id: 'log', label: 'Ordered log', sub: '#1 user 1 · #2 user 2', col: 1.5, row: 0.5, color: 'blue', shape: 'db', h: 84 },
            { id: 'r1', label: 'Replica 1', sub: '#1 wins, #2 aborts', col: 3, row: 0, color: 'green' },
            { id: 'r2', label: 'Replica 2', sub: '#1 wins, #2 aborts', col: 3, row: 1, color: 'green' }
          ],
          edges: [
            { from: 'u1', to: 'log', label: 'append' }, { from: 'u2', to: 'log', label: 'append' },
            { from: 'log', to: 'r1', label: 'same order' }, { from: 'log', to: 'r2', label: 'same order' }
          ] },
        { t: 'p', x: 'This makes *writes* linearizable. Reads from a replica that follows the log can still be stale (strictly speaking you get sequential or “timeline” consistency). To make reads linearizable you can: put the read on the log and perform it when it is delivered back to you; ask for the latest log position (ZooKeeper’s `sync()`), wait until you have applied up to it, then read; or read from a replica that is updated synchronously (chain replication).' },
        { t: 'h', x: 'And the other direction' },
        { t: 'p', x: 'Given a linearizable register with atomic **increment-and-get**, you get total order broadcast: stamp every message with the number you obtained, and deliver strictly in number order. Unlike Lamport timestamps these numbers have **no gaps**: a node that has delivered #4 and receives #6 knows it must wait for #5.' },
        { t: 'table', q: true, head: ['', 'Lamport timestamps', 'Total order broadcast'], rows: [
          ['Total order?', '✓ yes', '✓ yes'],
          ['Gap-free numbering', '✗ no', '✓ yes: you know what to wait for'],
          ['Order final when delivered?', '✗ unknown messages may still appear earlier', '✓ yes'],
          ['Can enforce uniqueness?', '✗ not on its own', '✓ yes, via the log'],
          ['Fault tolerance', 'Easy: no coordination', 'Needs a consensus algorithm']
        ] },
        { t: 'callout', kind: 'key', x: 'Making a linearizable counter fault-tolerant is hard: if the one node holding it dies, or the network to it breaks, you must restore the value safely. Think hard enough about it and you end up with a **consensus algorithm**. A linearizable compare-and-set, an increment-and-get register and total order broadcast are all *equivalent to consensus*.' },
        { t: 'callout', kind: 'real', x: 'Kafka’s partition log is a total order broadcast within one partition. ZooKeeper (Zab) and etcd (Raft) implement total order broadcast across a whole cluster and build locks and watches on it.' }
      ]
    },
    {
      id: 'two-phase-commit',
      title: 'Atomic commit and two-phase commit (2PC)',
      tldr: 'For a transaction touching several nodes, 2PC gets every node to commit or every node to abort. Participants promise to commit, the coordinator’s logged decision is final, and a crashed coordinator leaves participants stuck in doubt.',
      points: [
        'On one node, commit means writing one commit record to the log. Across nodes, “commit everywhere” independently is not safe.',
        'Phase 1: coordinator asks everyone to prepare; “yes” is a binding promise to commit later.',
        'Phase 2: after logging its decision (the commit point), the coordinator tells everyone, retrying forever.',
        'If the coordinator dies after the yes votes, participants are in doubt and keep their locks: 2PC is blocking.',
        '2PC is not 2PL; three-phase commit does not fix this in realistic networks.'
      ],
      blocks: [
        { t: 'p', x: 'On a single machine, atomic commit is cheap: write the data to the log, then append a commit record. If the machine crashes, recovery treats the transaction as committed only if the commit record made it to disk. One device makes the decision.' },
        { t: 'p', x: 'Across nodes (a transaction spanning partitions, or a secondary index living on a different node from its row) you cannot just send “commit” to everyone. One node may hit a constraint violation, a commit message may be lost, another node may crash before persisting. And commit is **irrevocable**: once others read committed data they depend on it. So a node may only commit when it is certain that all the others will too.' },
        { t: 'seq', q: true, cap: 'Two-phase commit, happy path: prepare, collect votes, log decision, commit',
          actors: [{ name: 'App', color: 'teal' }, { name: 'Coordinator', color: 'blue' }, { name: 'Database 1', color: 'gray' }, { name: 'Database 2', color: 'gray' }],
          steps: [
            { from: 'App', to: 'Coordinator', label: 'commit tx 42' },
            { from: 'Coordinator', to: 'Database 1', label: 'PREPARE', color: 'amber' },
            { from: 'Coordinator', to: 'Database 2', label: 'PREPARE', color: 'amber' },
            { from: 'Database 1', to: 'Coordinator', label: 'yes (promise)', dashed: true, color: 'green' },
            { from: 'Database 2', to: 'Coordinator', label: 'yes (promise)', dashed: true, color: 'green' },
            { from: 'Coordinator', to: 'Coordinator', label: 'log: COMMIT 42' },
            { note: 'Commit point: the decision is on disk and irrevocable', over: ['Coordinator'], color: 'amber' },
            { from: 'Coordinator', to: 'Database 1', label: 'COMMIT', color: 'green' },
            { from: 'Coordinator', to: 'Database 2', label: 'COMMIT', color: 'green' },
            { from: 'Coordinator', to: 'App', label: 'committed', dashed: true, color: 'green' }
          ] },
        { t: 'h', x: 'Why two phases are enough: a system of promises' },
        { t: 'cards', q: true, items: [
          { title: 'Point of no return #1', x: 'A participant votes “yes” only after making the transaction durable and checking it has no conflicts. From then on it **cannot abort**; it may only wait to be told the outcome.' },
          { title: 'Point of no return #2', x: 'Once the coordinator writes its commit/abort decision to its own log, that decision is final. It resends it **forever** until every participant acknowledges, even across crashes.' }
        ] },
        { t: 'p', x: 'A participant that crashes after voting yes simply commits when it comes back; the promise still holds. If anyone votes no, or a prepare times out, the coordinator aborts everyone. Single-node commit lumps both points into one log write; 2PC separates them.' },
        { t: 'callout', kind: 'warn', title: 'Don’t confuse 2PC and 2PL', x: 'Two-phase **commit** gives atomic commit across nodes. Two-phase **locking** gives serializable isolation within a database. Different problems, unfortunately similar names.' },
        { t: 'widget', name: 'twopc', cap: 'Try: make a participant vote no, then crash the coordinator after the votes and see what the in-doubt participants hold.', q: true },
        { t: 'h', x: 'When the coordinator fails' },
        { t: 'seq', q: true, cap: 'The coordinator decided to commit, told database 2, then crashed: database 1 is in doubt',
          actors: [{ name: 'Coordinator', color: 'blue' }, { name: 'Database 1', color: 'gray' }, { name: 'Database 2', color: 'gray' }],
          steps: [
            { from: 'Coordinator', to: 'Database 1', label: 'PREPARE', color: 'amber' },
            { from: 'Coordinator', to: 'Database 2', label: 'PREPARE', color: 'amber' },
            { from: 'Database 1', to: 'Coordinator', label: 'yes', dashed: true, color: 'green' },
            { from: 'Database 2', to: 'Coordinator', label: 'yes', dashed: true, color: 'green' },
            { from: 'Coordinator', to: 'Coordinator', label: 'log: COMMIT' },
            { from: 'Coordinator', to: 'Database 2', label: 'COMMIT', color: 'green' },
            { crash: 'Coordinator' },
            { note: 'DB 1 in doubt: cannot commit or abort, holds locks', over: ['Database 1', 'Database 2'], color: 'red' }
          ] },
        { t: 'p', x: 'A timeout does not help: guessing “abort” could contradict a database that already committed, guessing “commit” could contradict one that voted no. The only way forward is for the coordinator to recover and read its log. A transaction with no commit record there is aborted. In effect the commit point of 2PC is an ordinary single-node commit *on the coordinator*.' },
        { t: 'table', q: true, head: ['What fails', 'What happens'], rows: [
          ['Participant says no / prepare times out', '✓ coordinator aborts everyone'],
          ['Commit or abort message lost, participant down', '✓ coordinator retries until it gets through'],
          ['Coordinator dies before sending PREPARE', '✓ participants can safely abort'],
          ['Coordinator dies after “yes” votes', '✗ participants are in doubt: blocked until it recovers']
        ] },
        { t: 'callout', kind: 'note', title: 'Three-phase commit', x: 'Three-phase commit is a nonblocking alternative, but it assumes bounded network delay and bounded process pauses. With real networks and GC pauses it cannot guarantee atomicity: a nonblocking protocol needs a *perfect failure detector*, and timeouts are not one. So 2PC stays in use despite blocking.' }
      ]
    },
    {
      id: 'distributed-transactions-in-practice',
      title: 'Distributed transactions in practice',
      tldr: 'Database-internal distributed transactions can work well; heterogeneous ones (XA across different systems) give exactly-once processing but hold locks while in doubt and make the coordinator a fragile single point.',
      points: [
        'Two kinds: database-internal (same software everywhere, can be optimised) and heterogeneous (different systems, lowest common denominator).',
        'Atomically committing “message acknowledged” and “DB written” gives effectively-once message processing.',
        'XA is the standard API for heterogeneous 2PC; the coordinator is usually a library in your app server.',
        'In-doubt transactions hold locks (even across restarts) and can need manual heuristic decisions.',
        'The coordinator is itself a database; plus all participants must answer, so failures are amplified.'
      ],
      blocks: [
        { t: 'p', x: 'Distributed transactions have a mixed reputation. They give a valuable guarantee, but they are accused of operational pain and poor performance (distributed transactions in MySQL are reported as over ten times slower than single-node ones, mostly from extra `fsync`s and network round trips). Many cloud services skip them. To judge fairly, split the term in two.' },
        { t: 'compare', q: true,
          left: { title: 'Database-internal', sub: 'all nodes run the same software', points: ['+ Free to use a custom protocol and optimisations', '+ Can even support distributed SSI', '+ Usually works quite well', 'Examples: VoltDB, MySQL Cluster (NDB), and similar clustered databases'] },
          right: { title: 'Heterogeneous', sub: 'different databases, brokers, vendors', points: ['+ Lets very different systems commit atomically', '- Must follow a common standard (XA): lowest common denominator', '- Can’t detect cross-system deadlocks or run SSI', '- Coordinator often outside the databases'] } },
        { t: 'h', x: 'Exactly-once message processing' },
        { t: 'p', x: 'Heterogeneous transactions shine when you commit a message acknowledgement together with the database writes of processing it. If anything fails, both abort and the broker safely redelivers. The effect is that each message is *effectively* processed once, despite retries.' },
        { t: 'flow', cap: 'One atomic commit covers the ack and the DB write: both happen or neither does', cols: 4, rows: 1,
          nodes: [
            { id: 'b', label: 'Message broker', sub: 'delivers message', col: 0, row: 0, color: 'amber' },
            { id: 'a', label: 'Consumer app', sub: '2PC coordinator', col: 1.4, row: 0, color: 'blue' },
            { id: 'd', label: 'Database', sub: 'writes results', col: 2.8, row: 0, color: 'gray', shape: 'db' }
          ],
          edges: [
            { from: 'b', to: 'a', label: 'message' },
            { from: 'a', to: 'd', label: 'write result' },
            { from: 'a', to: 'b', label: 'ack', color: 'green', style: 'dashed' }
          ],
          groups: [{ label: 'One XA transaction', nodes: ['b', 'a', 'd'], color: 'blue' }] },
        { t: 'callout', kind: 'warn', x: 'This only works if *every* side effect takes part in the atomic commit. If processing also sends an email through a server that cannot do 2PC, a retried message sends it twice. Plan for idempotent side effects.' },
        { t: 'h', x: 'XA transactions' },
        { t: 'p', x: '**XA** (1991) is the standard for 2PC across heterogeneous systems. It is not a network protocol but a C API between the coordinator and each participant’s driver (in Java, via JTA with JDBC and JMS). PostgreSQL, MySQL, DB2, SQL Server and Oracle support it, as do brokers such as ActiveMQ and IBM MQ. The coordinator is typically just a library running inside your application process, keeping its decision log on that server’s local disk.' },
        { t: 'p', x: 'If the application server crashes, the coordinator and its log go down with it. Participants left in doubt cannot contact the coordinator directly; everything goes through the client library. You must restart that very server so that the log can be replayed.' },
        { t: 'callout', kind: 'gotcha', q: true, title: 'Locks held while in doubt', x: 'A participant that voted yes must keep its row locks until it learns the outcome. If the coordinator takes 20 minutes to restart, those rows are blocked for 20 minutes, and other transactions that need them pile up behind. If the coordinator log is lost, **orphaned** in-doubt transactions keep their locks forever, even through database restarts (a correct 2PC must preserve them). The only escape is a human choosing commit or rollback per transaction using a *heuristic decision*, which is a euphemism for “probably breaking atomicity”.' },
        { t: 'h', x: 'Limitations' },
        { t: 'ul', q: true, items: [
          '**The coordinator is a database.** Unreplicated, it is a single point of failure for everyone who touches locked rows; many are not highly available by default.',
          '**Stateful app servers.** The coordinator log becomes part of your durable state, so the “stateless” service can no longer be freely replaced.',
          '**Lowest common denominator.** No cross-system deadlock detection and no SSI.',
          '**Failure amplification.** Every participant must answer for a commit, so one sick component fails the whole transaction.'
        ] },
        { t: 'callout', kind: 'real', x: 'Spanner and CockroachDB still use 2PC across partitions, but make each participant (and the transaction record) a replicated consensus group, so a single machine failure no longer leaves anyone in doubt for long. Cross-service workflows are more often built from outbox tables, idempotent consumers and compensating steps (Chapters 11 and 12).' },
        { t: 'callout', kind: 'interview', x: 'If a design needs “write to the DB and publish an event atomically”, don’t reach for XA. Say: write the event to an outbox table in the same local transaction and publish it from there, with an idempotent consumer. It gets the effect without distributed locks.' }
      ]
    },
    {
      id: 'fault-tolerant-consensus',
      title: 'Fault-tolerant consensus: what it guarantees',
      tldr: 'Consensus = nodes propose values and all decide on one, irrevocably. It needs a majority alive to make progress but never gives wrong answers. Practical algorithms decide a sequence, which is total order broadcast.',
      points: [
        'Four properties: uniform agreement, integrity, validity (safety) and termination (liveness).',
        'A dictator satisfies the first three; termination is what demands true fault tolerance. 2PC fails it.',
        'Progress needs a majority of nodes up; safety holds even if the majority is lost, so an outage can’t corrupt data.',
        'Paxos, Raft, Zab and Viewstamped Replication decide a *sequence* of values: total order broadcast.',
        'Leader election and atomic commit are both consensus problems.'
      ],
      blocks: [
        { t: 'p', x: 'Informally, consensus is getting nodes to agree on something: who is leader, who gets the last seat, who owns a username. Many broken systems have been built believing this is easy. Formally, nodes **propose** values and the algorithm **decides** exactly one of them.' },
        { t: 'table', q: true, head: ['Property', 'Kind', 'Meaning'], rows: [
          ['Uniform agreement', 'safety', 'No two nodes decide differently'],
          ['Integrity', 'safety', 'No node decides twice (no changing your mind)'],
          ['Validity', 'safety', 'The decided value was proposed by some node (rules out “always decide null”)'],
          ['Termination', 'liveness', 'Every node that does not crash eventually decides (fault tolerance, progress)']
        ] },
        { t: 'p', x: 'The first three are easy with a fixed dictator that decides everything. The dictator is exactly the 2PC coordinator, and the problem is that if it fails nobody can decide. **Termination** is the property that forbids this: the system must make progress even when some nodes die. In this model a crashed node never returns, so any algorithm that waits for recovery (like 2PC) fails it.' },
        { t: 'callout', kind: 'key', q: true, x: 'Consensus needs a **majority** of nodes working to *make progress*, but its **safety** properties (agreement, integrity, validity) hold even if most nodes fail or the network is badly broken. A large outage can stop a consensus system; it cannot make it decide wrongly. (This assumes no Byzantine, i.e. lying, nodes.)' },
        { t: 'h', x: 'Consensus and total order broadcast' },
        { t: 'p', x: 'Paxos, Raft, Zab and Viewstamped Replication do not decide just one value. They decide a **sequence** of values, which is exactly total order broadcast: each delivered message is one consensus decision (agreement gives same order, integrity gives no duplicates, validity no invented messages, termination no lost ones). Doing this directly is more efficient than running separate one-shot consensus instances; for Paxos this is called Multi-Paxos.' },
        { t: 'h', x: 'Single-leader replication already needs it' },
        { t: 'p', x: 'Single-leader replication looks like total order broadcast: the leader sequences writes. The catch is how the leader is chosen. If humans choose it, you have a dictator-by-ops-team that fails termination (nothing happens until someone intervenes). If an algorithm chooses it automatically, you need consensus to avoid split brain. The leader is a way of **kicking the can down the road**: you pay for consensus only on leadership changes, not on every write.' },
        { t: 'cards', q: true, items: [
          { title: 'Wait for it to recover', x: 'Many XA/JTA coordinators. Blocks, possibly forever. Fails termination.' },
          { title: 'Human fails over', x: 'Many relational databases. Consensus by “act of God”: slow, but common and workable.' },
          { title: 'Algorithm elects a leader', x: 'Raft, Paxos, Zab. Automatic and safe, but needs a majority and careful engineering.' }
        ] },
        { t: 'callout', kind: 'real', x: 'Raft underlies etcd, Consul, CockroachDB, TiKV and Kafka’s KRaft; Zab powers ZooKeeper; Paxos variants run Chubby and Spanner. Almost no application should implement these itself: it is notoriously hard.' },
        { t: 'details', title: 'Go deeper: the FLP impossibility result', blocks: [
          { t: 'p', x: 'FLP (Fischer, Lynch, Paterson) proves no algorithm can always reach consensus if a node may crash. Yet we run consensus every day. The proof assumes the purely asynchronous model: deterministic algorithms with no clocks or timeouts. Allow timeouts (or any way to *suspect* crashed nodes, even if wrong sometimes) or even randomness, and consensus becomes solvable. So the result limits *guarantees* in the worst case rather than practicality.' }
        ] }
      ]
    },
    {
      id: 'epochs-and-quorums',
      title: 'Epochs, quorums and the limits of consensus',
      tldr: 'Consensus algorithms number leader terms (epochs). A leader must win a majority vote to lead and a majority vote for each decision; overlapping majorities guarantee a stale leader is detected. Cost: latency, odd cluster sizes, timeouts.',
      points: [
        'Epoch (Raft term, Paxos ballot, VSR view): a number guaranteeing at most one leader per epoch; higher epoch wins.',
        'Two votes: elect the leader, then vote on every proposal. A node accepts only if it knows of no higher epoch.',
        'Majorities always overlap, so a successful proposal vote proves no newer election occurred.',
        'It looks like 2PC but: the leader is elected, only a majority must vote yes, and there is a recovery procedure.',
        'Costs: synchronous replication latency, 2f+1 nodes, mostly fixed membership, timeout-driven elections.'
      ],
      blocks: [
        { t: 'p', x: 'The apparent chicken-and-egg problem (to elect a leader you need consensus, which needs a leader) is solved by weakening the promise. Instead of a *unique leader*, protocols guarantee a unique leader **within each epoch**. Epochs are totally ordered, increasing numbers: called ballot number in Paxos, view number in Viewstamped Replication, and term number in Raft.' },
        { t: 'p', x: 'When the leader is suspected dead, a vote starts for a new leader with a higher epoch. If two leaders from different epochs clash (the old one was just slow), the higher epoch wins. A leader cannot trust its own belief that it is still in charge, so before it decides anything it collects a **quorum** (usually a majority) of acknowledgements, and a node votes yes only if it knows of no higher epoch.' },
        { t: 'steps', q: true, items: [
          { title: 'Vote 1: elect a leader', x: 'A candidate announces epoch e + 1 and needs a majority to accept it.' },
          { title: 'Vote 2: approve each decision', x: 'The leader sends every proposal to the followers and waits for a majority to accept it.' },
          { title: 'Quorums overlap', x: 'Any two majorities share at least one node. So if vote 2 shows no higher epoch, that shared node saw the latest election: no newer leader exists, and the proposal can be decided safely.' }
        ] },
        { t: 'flow', q: true, cap: 'Epoch 7 leader with 5 nodes: 3 acknowledgements form a majority even though 2 nodes are unreachable', cols: 4, rows: 4,
          nodes: [
            { id: 'l', label: 'Leader', sub: 'epoch 7', col: 0, row: 1.5, color: 'blue' },
            { id: 'n2', label: 'Node 2', sub: 'accepts', col: 1.6, row: 0, color: 'green' },
            { id: 'n3', label: 'Node 3', sub: 'accepts', col: 1.6, row: 1, color: 'green' },
            { id: 'n4', label: 'Node 4', sub: 'unreachable', col: 1.6, row: 2, color: 'red' },
            { id: 'n5', label: 'Node 5', sub: 'unreachable', col: 1.6, row: 3, color: 'red' },
            { id: 'd', label: 'Decided', sub: '3 of 5 agree', col: 3.1, row: 1.5, color: 'green', shape: 'round' }
          ],
          edges: [
            { from: 'l', to: 'n2', label: 'propose' }, { from: 'l', to: 'n3' },
            { from: 'l', to: 'n4', style: 'dashed', color: 'red' }, { from: 'l', to: 'n5', style: 'dashed', color: 'red' },
            { from: 'n2', to: 'd', color: 'green' }, { from: 'n3', to: 'd', color: 'green' }
          ] },
        { t: 'widget', name: 'leader-election', cap: 'Try: kill the leader and watch the term increase; then press “Split 2 | 3” and see that only the 3-node side can elect a leader.', q: true },
        { t: 'h', x: 'How this differs from 2PC' },
        { t: 'table', q: true, head: ['', 'Two-phase commit', 'Fault-tolerant consensus'], rows: [
          ['Coordinator / leader', 'fixed, not elected', 'elected per epoch, replaced when it fails'],
          ['Votes required', '✗ every participant must say yes', '✓ only a majority'],
          ['If the coordinator dies', '✗ in-doubt participants block', '✓ a new leader takes over'],
          ['Recovery procedure', 'none defined', '✓ defined, keeps safety after a new leader'],
          ['What is decided', 'commit/abort of a transaction across different data', 'one value (or log entry) over identical replicas']
        ] },
        { t: 'h', x: 'The limits' },
        { t: 'table', head: ['Nodes', 'Majority', 'Failures tolerated'], rows: [['3', '2', '1'], ['5', '3', '2'], ['7', '4', '3']], cap: 'Even sizes add cost without adding tolerance; minority side of a partition stalls' },
        { t: 'ul', items: [
          '**It is synchronous replication.** Every decision waits for a majority round trip, which is why many databases choose asynchronous replication and accept data loss on failover instead.',
          '**Fixed membership.** Most algorithms assume a fixed voting set. Dynamic membership exists but is less well understood.',
          '**Timeouts for failure detection.** On variable networks (especially cross-region) a healthy leader may be declared dead, and frequent elections can leave a cluster doing more electing than working. Safety is preserved, performance is not.',
          '**Network edge cases.** Raft has been shown to flap when a single link is flaky while everything else works, so the system effectively makes no progress.'
        ] },
        { t: 'callout', kind: 'interview', q: true, x: 'Use 3 or 5 nodes (odd numbers), place them in separate failure domains, and keep consensus off the hot path: it should decide *who leads and where data lives*, not every user write.' }
      ]
    },
    {
      id: 'membership-and-coordination',
      title: 'Membership and coordination services (ZooKeeper, etcd)',
      tldr: 'ZooKeeper and etcd outsource consensus: a tiny, replicated, strongly consistent store with atomic operations, ordering, session-based failure detection and watches. Use them for slow-changing coordination data, not application data.',
      points: [
        'Small in-memory data set replicated with total order broadcast (Zab for ZooKeeper, Raft for etcd).',
        'Features: linearizable atomic ops, total ordering with fencing tokens, failure detection via sessions, change notifications.',
        'Typical jobs: leader election, assigning partitions to nodes, service discovery, cluster membership.',
        'Only the atomic operations need consensus; service discovery usually does not (stale DNS-like reads are OK).',
        'It stores things like “node X leads partition 7”, which changes over minutes, not runtime state changing millions of times a second.'
      ],
      blocks: [
        { t: 'p', x: 'ZooKeeper and etcd look like key-value databases, so why the consensus machinery? Because that is what turns them into reliable *coordination* tools. Usually you use them indirectly: HBase, Hadoop YARN, OpenStack Nova and (older) Kafka all ran on ZooKeeper behind the scenes. The data set is small, fits in memory and is replicated via total order broadcast across a fixed ensemble of three or five nodes, while any number of clients connect to it.' },
        { t: 'flow', q: true, cap: 'Consensus outsourced: many application nodes rely on a small ensemble for decisions they must not get wrong', cols: 4, rows: 3,
          nodes: [
            { id: 'a1', label: 'App node A', col: 0, row: 0, color: 'teal', shape: 'round' },
            { id: 'a2', label: 'App node B', col: 0, row: 1, color: 'teal', shape: 'round' },
            { id: 'a3', label: 'App node C', col: 0, row: 2, color: 'teal', shape: 'round' },
            { id: 'z', label: 'ZooKeeper / etcd', sub: '3 or 5 nodes, consensus inside', col: 1.5, row: 1, color: 'blue', shape: 'db', w: 200 },
            { id: 'o1', label: 'Who is the leader?', col: 3.1, row: 0, color: 'green', w: 170 },
            { id: 'o2', label: 'Which node owns\nwhich partition?', col: 3.1, row: 1, color: 'green', w: 170 },
            { id: 'o3', label: 'Who is alive?', col: 3.1, row: 2, color: 'green', w: 170 }
          ],
          edges: [
            { from: 'a1', to: 'z' }, { from: 'a2', to: 'z' }, { from: 'a3', to: 'z' },
            { from: 'z', to: 'o1' }, { from: 'z', to: 'o2' }, { from: 'z', to: 'o3' }
          ] },
        { t: 'cards', items: [
          { title: 'Linearizable atomic operations', x: 'Compare-and-set builds locks. Usually a lock is a **lease** with an expiry so a dead client releases it.' },
          { title: 'Total ordering', x: 'Every operation gets an increasing id (`zxid`), usable as a **fencing token** against paused clients.' },
          { title: 'Failure detection', x: 'Clients keep a session with heartbeats. When it times out, its **ephemeral nodes** vanish and its locks are freed.' },
          { title: 'Change notifications', x: 'Clients **watch** keys and learn when others join, leave or change things, without polling.' }
        ] },
        { t: 'callout', kind: 'note', x: 'Of these four features only the linearizable atomic operations strictly need consensus. The *combination* of all four is what makes the services so handy.' },
        { t: 'h', x: 'What you actually use it for' },
        { t: 'table', q: true, head: ['Job', 'How it is done', 'Needs consensus?'], rows: [
          ['Leader / primary election', 'Atomic create of one key (or lease); everyone else watches it and takes over when the session dies', '✓ yes'],
          ['Assigning partitions to nodes', 'Assignment stored in ZooKeeper; ephemeral nodes plus watches trigger rebalancing when nodes join or fail', '✓ yes'],
          ['Service discovery', 'Services register endpoints; clients look them up (DNS-like, stale reads are acceptable; read-only replicas can serve it)', '~ not really'],
          ['Cluster membership', 'Consensus decides which nodes count as alive, even if a node is occasionally wrongly declared dead', '✓ yes']
        ] },
        { t: 'p', x: 'Membership is subtle: with unbounded delays you can never *know* that a node has failed. But coupling failure detection with consensus makes nodes **agree** on who is currently in, and that agreement is what matters. Choosing a leader as “the lowest-numbered live member” only works if everybody sees the same membership.' },
        { t: 'callout', kind: 'warn', title: 'Keep the data slow-changing', x: 'These services hold facts like “the node on 10.1.1.23 leads partition 7”, which change over minutes or hours. Replicating thousands of updates per second of runtime state through majority votes is the wrong tool; use something designed for it (for example Apache BookKeeper).' },
        { t: 'callout', kind: 'real', x: 'Higher-level recipes (Apache Curator for ZooKeeper) package locks, leader election and barriers. Kubernetes keeps all cluster state in etcd; Kafka’s newer KRaft mode embeds its own Raft quorum instead of depending on ZooKeeper.' },
        { t: 'callout', kind: 'interview', q: true, x: '“How do you elect a leader for your service?” Don’t invent a protocol. Say: acquire a lease (CAS plus TTL) in etcd or ZooKeeper, renew it with heartbeats, use the fencing token on every write to storage, and let the ensemble (3 or 5 nodes) absorb the consensus problem.' }
      ]
    }
  ],
  cheatsheet: { title: 'Consistency and consensus cheat sheet', blocks: [
    { t: 'table', head: ['Model', 'Guarantee', 'Order', 'Under a partition', 'Cost', 'Seen in'], rows: [
      ['Eventual', 'Replicas converge if writes stop', 'none', '✓ every replica serves', '✓ fastest', 'Cassandra ONE, DynamoDB default reads, async replicas'],
      ['Causal', 'Effects never visible before their causes', 'partial', '✓ every replica serves', '✓ no cross-node waits', 'MongoDB causal sessions, research systems'],
      ['Linearizable', 'One copy; recency; reads see latest completed write', 'total', '✗ cut-off side refuses', '✗ slower: grows with delay', 'etcd, ZooKeeper writes, Spanner, single leader with sync reads'],
      ['Strict serializable', 'Linearizable + serializable transactions', 'total', '✗ cut-off side refuses', '✗ highest', 'Spanner, FoundationDB, 2PL / serial-execution databases']
    ], cap: 'The consistency ladder: more guarantees, more coordination', q: true },
    { t: 'table', head: ['Problem', 'What must be “decided”'], rows: [
      ['Linearizable compare-and-set register', 'whether this write’s precondition holds'],
      ['Atomic commit', 'commit or abort the distributed transaction'],
      ['Total order broadcast', 'the next message in the global order'],
      ['Locks and leases', 'which client got it'],
      ['Leader election / membership', 'who the leader is / which nodes are alive'],
      ['Uniqueness constraint', 'which of the conflicting records wins']
    ], cap: 'Problems equivalent to consensus: solve one, you can solve the rest. If you need any of them fault-tolerantly, use ZooKeeper/etcd rather than writing your own.' },
    { t: 'table', head: ['', 'Two-phase commit', 'Consensus (Paxos / Raft / Zab)'], rows: [
      ['Goal', 'atomic commit across nodes', 'agree on one value / an ordered log'],
      ['Who decides', 'fixed coordinator', 'elected leader per epoch'],
      ['Needs', '✗ yes votes from all participants', '✓ a majority'],
      ['Coordinator / leader crash', '✗ blocks, locks held, in doubt', '✓ new leader elected'],
      ['Termination', '✗ no', '✓ yes, if a majority is up'],
      ['Typical use', 'XA, cross-partition transactions', 'replicated logs, locks, leader election, metadata']
    ], cap: '2PC vs consensus' }
  ] },
  recall: [
    { q: 'What does eventual consistency actually promise, and what doesn’t it?', a: 'Only that if writes stop, replicas eventually converge. It gives no bound on *when* and no read-your-writes: until then reads may be stale or even miss your own write.' },
    { q: 'State the linearizability rules for a read concurrent with a write.', a: 'It may return the old or the new value, but once any read has returned the new value, every read that starts later (any client) must too. Reads starting after the write ends must see it.' },
    { q: 'How do linearizability and serializability differ?', a: 'Serializability is an isolation property of multi-object transactions (some serial order, no recency promise). Linearizability is a recency guarantee on a single object. Strict serializability has both; SSI is not linearizable.' },
    { q: 'Which tasks really need linearizability?', a: 'Locks and leader election, hard uniqueness constraints (usernames, stock, seats, balances) and cases where a second channel (queue, phone call) races the data. Loose constraints and foreign keys usually do not.' },
    { q: 'Why aren’t Dynamo-style quorums (w + r > n) linearizable?', a: 'With variable delays, a reader can see the new value on one replica while a later reader’s quorum hits replicas the write has not reached yet. Plus LWW clock skew and sloppy quorums. Fixing it needs synchronous read repair and costs performance.' },
    { q: 'State the CAP theorem usefully.', a: 'If the network partitions, a system must choose between linearizability (some replicas refuse requests) and availability (replicas answer and may diverge). It is not “pick 2 of 3”; partitions are not optional, and without them you get both.' },
    { q: 'Why do many databases and even CPUs give up linearizability?', a: 'Performance, not fault tolerance. Linearizable operations must wait on communication, and their latency grows with network delay uncertainty, even with no partition. CPU caches skip it for the same reason.' },
    { q: 'What is the relationship between linearizability and causal consistency?', a: 'Linearizable implies causal, not the reverse. Causal consistency is the strongest model that stays available during partitions and avoids network-delay slowdowns, so it often suffices where people reach for linearizability.' },
    { q: 'How does a Lamport timestamp work, and what can’t it do?', a: 'It is (counter, nodeID); every message carries the highest counter seen and receivers jump to it, giving a total order consistent with causality. It cannot tell concurrent from causal, and cannot decide a uniqueness check now because the order is not final.' },
    { q: 'What two properties define total order broadcast, and why is it stronger than timestamp ordering?', a: 'Reliable delivery (to all or none) and the same delivery order everywhere. The order is fixed at delivery, so nothing can later be inserted earlier, which gives the finality that timestamps lack.' },
    { q: 'Walk through 2PC and say where it gets stuck.', a: 'Coordinator sends prepare; participants vote yes (a binding promise); coordinator logs the decision (commit point), then sends commit/abort, retrying forever. If it crashes after the yes votes, participants are in doubt, holding locks, until it recovers.' },
    { q: 'Why are heterogeneous XA transactions often avoided?', a: 'The coordinator is a fragile, often unreplicated database that makes app servers stateful; in-doubt locks can block big parts of the app, even across restarts; XA is lowest-common-denominator; and all participants must be up, amplifying failures.' },
    { q: 'List the four consensus properties and which are safety versus liveness.', a: 'Uniform agreement, integrity and validity are safety; termination is liveness. Safety must hold even if most nodes fail; liveness needs a majority alive.' },
    { q: 'Scenario: a 5-node Raft cluster is split 3/2 by a network fault. What happens on each side?', a: 'The 3-node side still has a majority, can elect (or keep) a leader and make progress. The 2-node side cannot reach a majority, so it stalls (and a stale leader there steps down on seeing a higher term). No inconsistency results.' }
  ]
});
