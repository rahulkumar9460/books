DDIA.chapter({
  id: 'ch07',
  num: 7,
  title: 'Transactions',
  tagline: 'All-or-nothing writes, race conditions, isolation levels and how databases get to serializable',
  why: 'Every app that writes to a database runs concurrent code that can crash halfway or collide with another request. Transactions are the database’s promise to hide those problems — but the promise differs per database and per isolation level, and the gaps cause the rarest, costliest bugs (double spends, oversold stock, zero doctors on call). This is the chapter an engineer should be able to teach.',
  overview: [
    { t: 'flow', cap: 'Chapter map: transactions promise ACID; isolation is the hard part; weak levels leave race conditions open; serializability closes them.',
      nodes: [
        { id: 'tx', label: 'Transaction', sub: 'commit or abort', col: 0, row: 1, color: 'blue' },
        { id: 'atom', label: 'Atomicity +\nDurability', sub: 'abort → safe retry', col: 1, row: 0, color: 'green' },
        { id: 'iso', label: 'Isolation', sub: 'the hard part', col: 1, row: 1, color: 'amber' },
        { id: 'weak', label: 'Weak levels', sub: 'RC · snapshot', col: 2, row: 1, color: 'purple' },
        { id: 'race', label: 'Race conditions', sub: 'skew · lost · phantom', col: 3, row: 1, color: 'red' },
        { id: 'ser', label: 'Serializable', sub: 'the only full fix', col: 3, row: 2.4, color: 'green' },
        { id: 'serial', label: 'Serial\nexecution', sub: 'one thread', col: 1, row: 3.8, color: 'gray' },
        { id: 'tpl', label: 'Two-phase\nlocking', sub: 'pessimistic', col: 2, row: 3.8, color: 'gray' },
        { id: 'ssi', label: 'Serializable\nsnapshot iso.', sub: 'optimistic', col: 3, row: 3.8, color: 'gray' }
      ],
      edges: [
        { from: 'tx', to: 'atom', label: 'A, D' },
        { from: 'tx', to: 'iso', label: 'I' },
        { from: 'iso', to: 'weak' },
        { from: 'weak', to: 'race' },
        { from: 'race', to: 'ser', label: 'only real fix' },
        { from: 'ser', to: 'serial' },
        { from: 'ser', to: 'tpl' },
        { from: 'ser', to: 'ssi' }
      ] },
    { t: 'callout', kind: 'key', title: 'The one idea of this chapter', x: 'A transaction turns many possible failures into one simple outcome — **abort and retry**. Atomicity and durability are easy to get right. **Isolation is the hard part**: only serializable isolation protects you from every race condition, and most databases default to something weaker. Know which anomalies *your* isolation level allows.' }
  ],
  topics: [
    {
      id: 'what-is-a-transaction',
      title: 'What a transaction is (and why it’s “slippery”)',
      tldr: 'A transaction bundles reads and writes into one unit that fully commits or fully aborts, so the app can ignore partial failure and many races. Its exact guarantees vary by database, and they cost performance.',
      points: [
        'Things that go wrong: crash mid-write, network cut, two clients overwriting each other, reading half-updated data.',
        '`BEGIN … COMMIT` groups operations; on any failure the database aborts and the app can safely retry.',
        'Transactions are a programming-model simplification (“safety guarantees”), not a law of nature.',
        'The NoSQL wave dropped or redefined them; “transactions don’t scale” and “serious data needs ACID” are both hyperbole.',
        'The real question: which guarantees does my app need, and what do they cost?'
      ],
      blocks: [
        { t: 'p', x: 'Real systems fail in messy ways: the database or the app crashes halfway through a series of writes, a network cut separates the app from the database, two clients write the same row at once, or a reader sees data that is only partly updated. Handling all of that by hand means a lot of careful thinking and testing.' },
        { t: 'p', x: 'A **transaction** is the database’s answer. The app groups several reads and writes into a logical unit; conceptually they run as *one* operation. Either everything succeeds (**commit**) or nothing does (**abort / rollback**) — and then the app just retries. No more reasoning about “which of my 5 writes made it?”.' },
        { t: 'compare', q: true,
          left: { title: 'Without transactions', sub: 'handle every failure yourself', points: ['- Crash after write 2 of 3 leaves half-done state', '- Retrying may apply a change twice', '- Concurrent clients see and clobber partial states', '- Denormalized copies drift out of sync'] },
          right: { title: 'With transactions', sub: 'database absorbs the failure modes', points: ['+ Failure → abort → nothing changed', '+ Safe to retry the whole thing', '+ Others see all or none of your writes (isolation permitting)', '+ Invariants hold across several rows'] } },
        { t: 'code', lang: 'sql', cap: 'The shape of a transaction (money transfer)', x: `BEGIN;\n  UPDATE accounts SET balance = balance - 100 WHERE id = 1;\n  UPDATE accounts SET balance = balance + 100 WHERE id = 2;\nCOMMIT;   -- both changes become durable and visible together\n-- ROLLBACK;  -- or: undo everything since BEGIN` },
        { t: 'p', x: 'Nearly all relational databases follow the style set by IBM’s System R in 1975, so MySQL, PostgreSQL, Oracle and SQL Server feel “uncannily similar”. In the late 2000s many NoSQL stores abandoned transactions (or redefined the word to mean something much weaker) in the name of scalability and availability. Vendors of traditional databases, meanwhile, sold “ACID” as a must-have for any valuable data. The truth sits between those two slogans.' },
        { t: 'callout', kind: 'gotcha', x: 'Not every app needs transactions. An app that only reads and writes **single records** can often do without. But once you have several related rows, denormalized copies or secondary indexes, the list of error cases you no longer have to think about grows fast.' },
        { t: 'callout', kind: 'interview', x: 'When asked “do we need transactions here?”, don’t answer yes/no. Name the invariant at risk (“balance must match ledger”, “stock can’t go negative”), then pick the weakest mechanism that protects it — a single-row atomic update, a constraint, a stronger isolation level — and say what it costs.' }
      ]
    },
    {
      id: 'acid',
      title: 'The meaning of ACID',
      tldr: 'Atomicity = abort undoes everything. Isolation = concurrent transactions don’t step on each other. Durability = committed data survives crashes. Consistency is the app’s job, not the database’s.',
      points: [
        '**Atomicity** is *not* about concurrency; it means “abortable”: a failed transaction leaves no partial writes.',
        '**Consistency** = app-specific invariants stay true; the database only helps with constraints. The C is the odd one out.',
        '**Isolation** = concurrent transactions behave as if serial (serializability) — but real databases offer weaker levels.',
        '**Durability** = committed data isn’t forgotten: WAL + fsync on one node, replication across nodes. Nothing is perfect.',
        '“ACID-compliant” is largely a marketing term; “BASE” just means “not ACID”.'
      ],
      blocks: [
        { t: 'p', x: 'ACID was coined in 1983 to give names to a database’s fault-tolerance guarantees. In practice one vendor’s ACID is not another’s, and the word *isolation* in particular is slippery. Treat “ACID-compliant” as the start of a question, not the answer.' },
        { t: 'flow', q: true, cap: 'The database provides A, I and D. The application provides C, and relies on A and I to get it.',
          nodes: [
            { id: 'a', label: 'A · Atomicity', sub: 'all or nothing', col: 0, row: 0, color: 'green' },
            { id: 'i', label: 'I · Isolation', sub: 'no interference', col: 1, row: 0, color: 'amber' },
            { id: 'd', label: 'D · Durability', sub: 'committed stays', col: 2, row: 0, color: 'blue' },
            { id: 'c', label: 'C · Consistency', sub: 'app invariants hold', col: 3.6, row: 0, color: 'purple' }
          ],
          groups: [{ label: 'Database’s job', nodes: ['a', 'i', 'd'], color: 'blue' }],
          edges: [{ from: 'd', to: 'c', label: 'app builds on', style: 'dashed', color: 'purple' }] },
        { t: 'seq', q: true, cap: 'Atomicity in action: the app crashes mid-transfer; the database rolls the half-done work back.',
          actors: [{ name: 'App', color: 'teal' }, { name: 'Database', color: 'blue' }],
          steps: [
            { from: 'App', to: 'Database', label: 'BEGIN' },
            { from: 'App', to: 'Database', label: 'acct1 −= 100' },
            { crash: 'App' },
            { note: 'No COMMIT ever arrives → connection drops', over: ['App', 'Database'], color: 'amber' },
            { from: 'Database', to: 'Database', label: 'undo acct1 change', color: 'green' },
            { note: 'Both accounts unchanged → safe to retry', over: ['App', 'Database'], color: 'green' }
          ] },
        { t: 'callout', kind: 'key', q: true, title: 'Why the “C” is different', x: 'Atomicity, isolation and durability are properties of the **database**. Consistency is a property of the **application**: you define the invariants and write transactions that preserve them. The database can enforce a few (unique, foreign-key, check constraints) but it can’t know that “at least one doctor must be on call”. The app *relies on* A and I to achieve C.' },
        { t: 'table', cap: 'What each letter really buys you and how it is usually built', head: ['Letter', 'Plain meaning', 'Typical mechanism', 'Common confusion'],
          rows: [
            ['Atomicity', 'Abort ⇒ no partial writes', 'Write-ahead / undo log', 'Not the thread-safe “atomic” of multithreading'],
            ['Consistency', 'App invariants hold', 'Constraints + correct app logic', 'Overloaded word: also replica consistency, linearizability, consistent hashing'],
            ['Isolation', 'No interference between concurrent txns', 'Locks, MVCC snapshots, serial execution', 'Levels differ wildly across databases'],
            ['Durability', 'Committed ⇒ not forgotten', 'WAL + fsync, replication, backups', 'No technique gives absolute guarantees']
          ] },
        { t: 'callout', kind: 'warn', x: '“ACID” says nothing about **which isolation level** you get. PostgreSQL defaults to read committed, MySQL/InnoDB to repeatable read, and neither is serializable. “We use an ACID database” does not mean “we have no race conditions”.' },
        { t: 'details', title: 'Go deeper: BASE and why “perfect durability” doesn’t exist', blocks: [
          { t: 'p', x: '**BASE** (Basically Available, Soft state, Eventual consistency) is used for systems that are not ACID. It is even vaguer than ACID — effectively it just means “not ACID”.' },
          { t: 'p', x: 'Durability has moved from archive tape to disk/SSD to replication, and none of these is perfect. A single disk that dies makes data unavailable until repaired; a correlated fault (power loss, a bug that crashes every replica on the same input) can take out all copies; asynchronous replication can lose the latest writes at failover; SSDs may violate `fsync` guarantees on power loss; disks silently corrupt data; SSDs begin losing data if left unpowered for weeks.' },
          { t: 'p', x: 'The practical answer is layering risk reducers: write to disk, replicate to other machines, and keep tested backups. Take any theoretical “guarantee” with a grain of salt.' }
        ] }
      ]
    },
    {
      id: 'single-and-multi-object',
      title: 'Single-object and multi-object operations',
      tldr: 'Storage engines make a single-object write atomic and isolated. But invariants that span several rows, documents, counters or indexes need real multi-object transactions.',
      points: [
        'Single-object: a write of a 20 KB document is atomic (log for crash recovery) and isolated (per-object lock) on one node.',
        'Atomic increment and compare-and-set help, but they are not “transactions” — despite marketing like “lightweight transactions”.',
        'Multi-object needs: foreign keys, denormalized data/counters, secondary indexes must change together.',
        'Relational DBs group ops by connection (`BEGIN`…`COMMIT`); a key-value store’s multi-put can half-succeed.',
        'Many distributed stores dropped multi-object transactions because they are hard across partitions.'
      ],
      blocks: [
        { t: 'h', x: 'Single-object writes' },
        { t: 'p', x: 'Even one write raises atomicity and isolation questions. Imagine writing a 20 KB JSON document: if the connection drops after 10 KB, is that unparseable fragment stored? If power fails mid-overwrite, do old and new bytes end up spliced? If someone reads during the write, do they see half of it? Storage engines almost universally avoid all three: a log gives crash atomicity, a lock per object gives isolation.' },
        { t: 'p', x: 'Some databases add atomic increments (no read-modify-write needed) and compare-and-set (write only if the value hasn’t changed). These prevent lost updates on one object, but they are not transactions in the usual sense, which means grouping *several operations on several objects* into one unit.' },
        { t: 'h', x: 'Why multi-object transactions are needed' },
        { t: 'seq', q: true, cap: 'The email-app example: the unread counter is a denormalized copy. Without transactions it drifts out of sync, either mid-flight (isolation) or after an error (atomicity).',
          actors: [{ name: 'App', color: 'blue' }, { name: 'Database', color: 'gray' }, { name: 'User 2', color: 'teal' }],
          steps: [
            { sep: 'Isolation violated' },
            { from: 'App', to: 'Database', label: 'INSERT email' },
            { from: 'User 2', to: 'Database', label: 'list mailbox' },
            { from: 'Database', to: 'User 2', label: '1 unread email', dashed: true },
            { from: 'User 2', to: 'Database', label: 'read unread_count' },
            { from: 'Database', to: 'User 2', label: 'count = 0  ✗', dashed: true, color: 'red' },
            { from: 'App', to: 'Database', label: 'unread_count += 1' },
            { sep: 'Atomicity violated (alternative run)' },
            { from: 'App', to: 'Database', label: 'INSERT email' },
            { from: 'App', to: 'Database', label: 'unread_count += 1', lost: true, color: 'red' },
            { note: 'Email stored, counter never updated — permanently out of sync unless the INSERT is rolled back', over: ['App', 'User 2'], color: 'red' }
          ] },
        { t: 'ul', items: [
          '**Foreign keys / graph edges:** inserting rows that reference each other must leave every reference valid.',
          '**Denormalized data** (counters, copies in several documents): document databases without joins encourage this, and all copies must be updated together.',
          '**Secondary indexes:** each index is a separate structure; without isolation a row can show up in one index but not another.'
        ] },
        { t: 'compare',
          left: { title: 'Single-object operation', points: ['One row/document/key', 'Atomic write, atomic increment, compare-and-set', 'Supported almost everywhere', '- Can’t keep two objects in sync'] },
          right: { title: 'Multi-object transaction', points: ['Several rows/tables/documents', 'All-or-nothing + isolation across them', '+ Keeps invariants, indexes and copies consistent', '- Hard and slow across partitions'] } },
        { t: 'callout', kind: 'gotcha', x: 'A “multi-put” in a key-value store is not a transaction: it may succeed for some keys and fail for others, leaving a partial update. In relational databases the *connection* defines the transaction (everything between `BEGIN` and `COMMIT`) — which is also why a dropped connection right after `COMMIT` leaves the client **not knowing** whether it committed.' },
        { t: 'callout', kind: 'real', x: 'MongoDB made single-document writes atomic first and added multi-document transactions later (4.0). Cassandra’s “lightweight transactions” are compare-and-set on a single partition — not multi-object transactions. Both are good illustrations that the word “transaction” is stretched by marketing.' }
      ]
    },
    {
      id: 'errors-and-aborts',
      title: 'Handling errors and aborts',
      tldr: 'An abort is a feature: it lets you retry safely. But retries aren’t free: they can duplicate work after a lost ack, worsen overload, or repeat external side effects.',
      points: [
        'ACID databases prefer to abandon a transaction rather than leave it half-finished; leaderless stores work “best effort” instead.',
        'Retry only transient errors (deadlock, serialization failure, failover, brief network loss) — never constraint violations.',
        'Lost commit acknowledgement ⇒ retry runs it twice unless you dedupe (idempotency key / unique request id).',
        'Overload errors: cap retries, use exponential backoff with jitter, or you create a retry storm.',
        'Side effects outside the DB (email, payment API) don’t roll back with the transaction.'
      ],
      blocks: [
        { t: 'p', x: 'The whole point of an abort is to make a retry safe. Yet many ORMs (Rails ActiveRecord, Django) don’t retry aborted transactions: the exception bubbles up, the user’s input is thrown away, and they see an error page. That is a shame, but blind retry isn’t perfect either.' },
        { t: 'seq', q: true, cap: 'The ambiguous failure: the commit succeeded but the acknowledgement was lost. A naive retry executes the transaction twice.',
          actors: [{ name: 'Client', color: 'teal' }, { name: 'Database', color: 'blue' }],
          steps: [
            { from: 'Client', to: 'Database', label: 'COMMIT (charge $10)' },
            { from: 'Database', to: 'Database', label: 'commit durable', color: 'green' },
            { from: 'Database', to: 'Client', label: 'ok', lost: true, dashed: true, color: 'red' },
            { note: 'Client timed out: “did it commit?” unknown', over: ['Client', 'Database'], color: 'amber' },
            { from: 'Client', to: 'Database', label: 'retry: charge $10', color: 'red' },
            { note: 'Charged twice, unless the retry carries a request id the DB dedupes', over: ['Client', 'Database'], color: 'red' }
          ] },
        { t: 'table', q: true, cap: 'Should I retry?', head: ['What failed', 'Retry?', 'Why / how'],
          rows: [
            ['Deadlock, serialization failure, write conflict', '✓ yes', 'Transient: the loser re-runs against the new state'],
            ['Failover or brief network drop', '✓ yes', 'Transient; use backoff'],
            ['Constraint violation (unique, FK, check)', '✗ no', 'Permanent: the retry fails identically'],
            ['Overload / timeout storm', '⚠ carefully', 'Cap attempts, exponential backoff + jitter, treat separately'],
            ['Commit ack lost', '⚠ with dedupe', 'Needs an idempotency key / unique txn id to avoid doing it twice'],
            ['External side effect (email, API call)', '⚠ with care', 'Not rolled back; use an outbox or two-phase commit']
          ] },
        { t: 'code', lang: 'python', cap: 'A safe retry wrapper', x: `def run_tx(fn, max_attempts=5):\n    for attempt in range(max_attempts):\n        try:\n            with db.transaction():      # BEGIN ... COMMIT\n                return fn()\n        except (Deadlock, SerializationFailure, ConnectionLost):\n            if attempt == max_attempts - 1:\n                raise                    # give up, surface the error\n            time.sleep(random.uniform(0, 0.05 * 2 ** attempt))  # backoff + jitter\n        # constraint violations etc. are NOT caught: they propagate` },
        { t: 'callout', kind: 'warn', x: 'If your transaction sends an email or calls a payment API, retrying the database part re-sends it. If the *client process* dies mid-retry, the data it was trying to write is lost entirely. Make external side effects idempotent, or drive them from committed rows (outbox pattern).' },
        { t: 'callout', kind: 'interview', x: 'Say it as a checklist: “retry transient errors only, with bounded exponential backoff and jitter, and make the operation idempotent with a client-generated request id so a retry after a lost ack is harmless.”' }
      ]
    },
    {
      id: 'why-weak-isolation',
      title: 'Weak isolation levels: why they exist',
      tldr: 'Serializable isolation would hide all concurrency, but it costs throughput, so databases ship weaker levels that stop only some race conditions. You must know which ones your level allows.',
      points: [
        'Concurrency bugs only appear when timing is unlucky, so tests rarely catch them and they are hard to reproduce.',
        'Serializable = same result as running transactions one at a time. It has a performance cost, so many databases don’t default to it.',
        'Weaker levels (read committed, snapshot isolation) block some anomalies and leave others to you.',
        'These bugs are real: money lost, auditors called in, corrupted customer data. “Use an ACID database” doesn’t fix it.',
        'Plan: learn the anomalies → map them to isolation levels → pick fixes for the ones your level leaves open.'
      ],
      blocks: [
        { t: 'p', x: 'Two transactions that touch different data can safely run in parallel. Trouble starts when one reads data another is modifying, or when two write the same data. Such bugs surface only when the timing is just wrong, so they slip through tests and hit production once in a million requests.' },
        { t: 'p', x: 'The ideal answer is **serializable** isolation: the database guarantees the same outcome as if transactions ran one at a time. Since that costs performance, databases offer a ladder of weaker levels that each prevent *some* anomalies.' },
        { t: 'flow', q: true, cap: 'The isolation ladder: each rung forbids more anomalies, at a rising cost in concurrency.',
          nodes: [
            { id: 'ru', label: 'Read\nuncommitted', sub: 'allows dirty reads', col: 0, row: 0, color: 'red' },
            { id: 'rc', label: 'Read\ncommitted', sub: '+ no dirty reads', col: 1, row: 0, color: 'amber' },
            { id: 'si', label: 'Snapshot\nisolation', sub: '+ no read skew', col: 2, row: 0, color: 'blue' },
            { id: 'se', label: 'Serializable', sub: '+ no write skew', col: 3, row: 0, color: 'green' }
          ],
          edges: [
            { from: 'ru', to: 'rc' },
            { from: 'rc', to: 'si' },
            { from: 'si', to: 'se' }
          ] },
        { t: 'table', q: true, cap: 'The race conditions you need to recognise (each gets its own topic)', head: ['Anomaly', 'What happens', 'Mini example'],
          rows: [
            ['Dirty read', 'See another txn’s uncommitted write', 'Read a value that is later rolled back'],
            ['Dirty write', 'Overwrite another txn’s uncommitted write', 'Car listing goes to Bob, invoice to Alice'],
            ['Read skew (non-repeatable read)', 'See different parts of the DB at different times', 'Alice sees $500 + $400 = $900, not $1,000'],
            ['Lost update', 'Two read-modify-write cycles; one clobbers the other', 'Counter goes 42 → 43 instead of 44'],
            ['Write skew', 'Decide from a read, write elsewhere; the premise goes stale', 'Both on-call doctors go off call'],
            ['Phantom', 'A write changes the result set of another txn’s search', 'Two bookings for the same room slot']
          ] },
        { t: 'callout', kind: 'warn', x: '“Use an ACID database for financial data” misses the point. Popular relational databases run at read committed or snapshot isolation by default, so they would not have prevented many of these bugs. Race conditions in exactly this family have cost crypto exchanges and other businesses real money.' },
        { t: 'callout', kind: 'interview', x: 'A strong answer to “how do you keep this correct under concurrency?” names the *specific anomaly* (“this is a lost update, not a dirty read”) and the specific fix, instead of just saying “use a transaction”.' }
      ]
    },
    {
      id: 'read-committed',
      title: 'Read committed',
      tldr: 'The most basic level: you only read committed data (no dirty reads) and only overwrite committed data (no dirty writes). Dirty writes are blocked with row locks; dirty reads by serving the old value.',
      points: [
        '**No dirty reads:** others see a transaction’s writes only after it commits, and all of them at once.',
        '**No dirty writes:** a second writer waits for the first transaction to commit or abort (row-level write lock).',
        'Readers are *not* blocked: the DB keeps the old committed value and serves it while the new one is pending.',
        'Default in PostgreSQL, Oracle and SQL Server (MySQL/InnoDB defaults to repeatable read).',
        'Still allows read skew and lost updates (a counter increment still races).'
      ],
      blocks: [
        { t: 'p', x: 'Read committed makes two promises. When **reading** you only see data that has been committed. When **writing** you only overwrite data that has been committed. Everything below this level is rarely used in practice.' },
        { t: 'tabs', q: true, tabs: [
          { label: 'Dirty read (the bug)', blocks: [
            { t: 'seq', cap: 'Without protection, User 2 acts on a value that never officially existed: User 1 rolls back.',
              actors: [{ name: 'User 1', color: 'blue' }, { name: 'Database', color: 'gray' }, { name: 'User 2', color: 'teal' }],
              steps: [
                { from: 'User 1', to: 'Database', label: 'BEGIN; x = 3' },
                { from: 'User 2', to: 'Database', label: 'get x' },
                { from: 'Database', to: 'User 2', label: 'x = 3 (uncommitted!)', dashed: true, color: 'red' },
                { from: 'User 1', to: 'Database', label: 'ROLLBACK' },
                { note: 'x is back to 2, but User 2 already used 3', over: ['Database', 'User 2'], color: 'red' }
              ] }
          ] },
          { label: 'Read committed (fixed)', blocks: [
            { t: 'seq', cap: 'No dirty read: User 2 gets the old committed value until User 1 commits.',
              actors: [{ name: 'User 1', color: 'blue' }, { name: 'Database', color: 'gray' }, { name: 'User 2', color: 'teal' }],
              steps: [
                { from: 'User 1', to: 'Database', label: 'BEGIN; x = 3' },
                { from: 'User 2', to: 'Database', label: 'get x' },
                { from: 'Database', to: 'User 2', label: 'x = 2 (old value)', dashed: true, color: 'green' },
                { from: 'User 1', to: 'Database', label: 'COMMIT' },
                { from: 'User 2', to: 'Database', label: 'get x' },
                { from: 'Database', to: 'User 2', label: 'x = 3', dashed: true, color: 'green' }
              ] }
          ] }
        ] },
        { t: 'h', x: 'Why no dirty writes?' },
        { t: 'seq', cap: 'Two buyers race for one used car. A dirty write lets the listing go to Bob but the invoice to Alice.',
          actors: [{ name: 'Alice', color: 'teal' }, { name: 'Database', color: 'gray' }, { name: 'Bob', color: 'amber' }],
          steps: [
            { from: 'Alice', to: 'Database', label: 'listing.buyer = Alice' },
            { from: 'Bob', to: 'Database', label: 'listing.buyer = Bob' },
            { from: 'Bob', to: 'Database', label: 'invoice.to = Bob' },
            { from: 'Alice', to: 'Database', label: 'invoice.to = Alice' },
            { note: 'Listing says Bob, invoice goes to Alice ✗', over: ['Alice', 'Bob'], color: 'red' }
          ] },
        { t: 'h', x: 'How it is implemented' },
        { t: 'compare', q: true,
          left: { title: 'Read locks (not used)', sub: 'readers briefly lock the row', points: ['+ Simple idea', '- One long write transaction stalls all readers', '- Slowdown in one part of the app spreads to others'] },
          right: { title: 'Old value + new value (used)', sub: 'what most databases do', points: ['+ Readers never wait', '+ DB remembers the committed value and the pending one', 'Reads return the old value until commit, then switch', 'Writers still take a row lock held to commit/abort'] } },
        { t: 'widget', name: 'anomalies', cap: 'Try: pick “Dirty read” and compare Read uncommitted with Read committed.' },
        { t: 'callout', kind: 'gotcha', x: 'Read committed does **not** protect a plain counter increment. Two transactions each read 42 and write 43; the second write happens after the first *committed*, so it is not a dirty write. That bug is a lost update, covered below. It also allows read skew, see next.' },
        { t: 'callout', kind: 'real', x: 'Read committed is the default in PostgreSQL, Oracle and SQL Server. A few databases (e.g. SQL Server with `READ_COMMITTED_SNAPSHOT` off, IBM Db2) use locks for read committed; most others use the old-value approach, built on MVCC.' }
      ]
    },
    {
      id: 'snapshot-isolation',
      title: 'Snapshot isolation: fixing read skew',
      tldr: 'Each transaction reads from a consistent snapshot of the database as of its start. That fixes read skew, makes backups and long analytics queries coherent, and readers never block writers.',
      points: [
        '**Read skew:** under read committed you can see one row before an update and another row after it, so numbers don’t add up.',
        'Snapshot isolation: the whole transaction sees the DB frozen at its start, whatever commits meanwhile.',
        'Essential for backups, analytics scans and integrity checks that run for minutes or hours.',
        'Mantra: **readers never block writers, writers never block readers**.',
        'Doesn’t stop lost updates (in some DBs) or write skew.'
      ],
      blocks: [
        { t: 'p', x: 'Read committed looks sufficient until Alice checks her two $500 savings accounts while a $100 transfer between them commits. She reads account 1 *before* it receives the money and account 2 *after* it sent the money.' },
        { t: 'seq', q: true, cap: 'Read skew (non-repeatable read): every value Alice reads was committed when she read it, yet the total is wrong.',
          actors: [{ name: 'Alice', color: 'teal' }, { name: 'Database', color: 'gray' }, { name: 'Transfer', color: 'blue' }],
          steps: [
            { from: 'Alice', to: 'Database', label: 'read acct 1' },
            { from: 'Database', to: 'Alice', label: '$500', dashed: true },
            { from: 'Transfer', to: 'Database', label: 'acct 2: 500 → 400' },
            { from: 'Transfer', to: 'Database', label: 'acct 1: 500 → 600' },
            { from: 'Transfer', to: 'Database', label: 'COMMIT', color: 'green' },
            { from: 'Alice', to: 'Database', label: 'read acct 2' },
            { from: 'Database', to: 'Alice', label: '$400', dashed: true },
            { note: 'Alice sees 500 + 400 = $900. $100 vanished. Re-reading acct 1 now would give $600.', over: ['Alice', 'Transfer'], color: 'red' }
          ] },
        { t: 'p', x: 'For Alice a page reload fixes it, but some readers can’t tolerate it. A **backup** copies a huge database over hours, so the copy mixes old and new data, and after a restore the inconsistency is permanent. **Analytics queries and integrity checks** scan large parts of the data and return nonsense if the data moves underneath them.' },
        { t: 'compare', q: true,
          left: { title: 'Read committed', sub: 'new view for every query', points: ['Each statement sees data committed *before that statement*', 'Two reads in one transaction can differ', '- Read skew possible'] },
          right: { title: 'Snapshot isolation', sub: 'one view for the whole transaction', points: ['Transaction sees data committed *before it started*', 'Re-reading gives the same answer', '+ Great for long read-only queries', '+ Readers and writers don’t block each other'] } },
        { t: 'widget', name: 'anomalies', cap: 'Try: pick “Read skew” and click through Read committed vs Snapshot isolation.' },
        { t: 'callout', kind: 'real', x: 'Supported by PostgreSQL, MySQL/InnoDB, Oracle, SQL Server and many others, often under the confusing name “repeatable read” (see the naming topic).' },
        { t: 'callout', kind: 'warn', x: 'Snapshot isolation is not serializable. Two transactions can each read a consistent snapshot, write different rows and together break an invariant (**write skew**). Whether it also catches lost updates depends on the database.' }
      ]
    },
    {
      id: 'mvcc-implementation',
      title: 'How snapshot isolation works: MVCC',
      tldr: 'The database keeps several committed versions of each row, tagged with the transaction ids that created and deleted them. A reader applies visibility rules against its snapshot to pick the right version.',
      points: [
        '**MVCC** = multi-version concurrency control: never overwrite in place; an update = mark old version deleted + insert new version.',
        'Every txn gets an increasing `txid`; rows carry `created_by` and `deleted_by`.',
        'Visible iff the creator committed before my snapshot **and** the deleter (if any) had not.',
        'Reads take no locks (only write–write conflicts use row locks); a vacuum / garbage collector drops dead versions.',
        'Indexes either point at all versions (filter on read) or use append-only copy-on-write B-trees (CouchDB, Datomic, LMDB).'
      ],
      blocks: [
        { t: 'p', x: 'To serve readers at different points in time, the database must keep **multiple versions** of an object side by side. That is MVCC. (For plain read committed two versions would do, so engines supporting snapshot isolation use MVCC for it too: read committed takes a fresh snapshot per *query*, snapshot isolation one per *transaction*.)' },
        { t: 'p', x: 'In PostgreSQL-style MVCC each transaction receives a unique, always-increasing `txid`. Each row has `created_by` (the writer’s txid) and `deleted_by` (empty until someone deletes it). Nothing is physically deleted at once; an update is “delete the old version, create a new one”. Later a garbage-collection (vacuum) process removes versions no transaction can still see.' },
        { t: 'table', q: true, cap: 'Account 2 after transaction 13 deducts $100 (Figure 7-7 style). Txn 12 started before 13 committed; Txn 14 started after. Same table, different readers see different rows.', head: ['account', 'balance', 'created_by', 'deleted_by', 'Txn 12 sees?', 'Txn 14 sees?'],
          rows: [
            ['2', '$500', '3', '13', '✓ yes (13 is later)', '✗ no (13 committed)'],
            ['2', '$400', '13', '—', '✗ no (13 is later)', '✓ yes (13 committed)']
          ] },
        { t: 'callout', kind: 'key', q: true, title: 'Visibility rule', x: 'A row version is visible to me if **(1)** the transaction that created it had already committed when my snapshot was taken, **and** **(2)** it is not deleted, or the transaction that deleted it had *not* yet committed when my snapshot was taken.' },
        { t: 'steps', cap: 'Visibility rules as a checklist for each write the reader encounters', items: [
          'At transaction start, record the list of **in-progress** transactions; ignore their writes even if they commit later.',
          'Ignore writes by **aborted** transactions.',
          'Ignore writes by transactions with a **later txid** (started after me), committed or not.',
          'Everything else is visible. These rules apply to both creation and deletion of versions.'
        ] },
        { t: 'widget', name: 'mvcc', q: true, cap: 'Try: act as T13, update and commit, then read as T12 (still $500) and as a new snapshot ($400): same table, different answers.' },
        { t: 'h', x: 'Indexes in a multi-version database' },
        { t: 'compare',
          left: { title: 'Index points at all versions', sub: 'PostgreSQL-style', points: ['Index query filters out invisible versions', 'Garbage collection removes dead versions and their index entries', 'Optimizations avoid index updates if versions fit on the same page'] },
          right: { title: 'Append-only / copy-on-write B-tree', sub: 'CouchDB, Datomic, LMDB', points: ['A write copies the changed pages up to a new root', 'Each root is a consistent snapshot, so no txid filtering is needed', 'Needs background compaction and garbage collection'] } },
        { t: 'callout', kind: 'gotcha', x: 'Old versions live as long as *some* transaction might need them. A forgotten long-running or “idle in transaction” session in PostgreSQL holds back vacuum and the database bloats. Keep transactions short and watch for long-running ones.' },
        { t: 'details', title: 'Go deeper: txid wraparound', blocks: [
          { t: 'p', x: 'PostgreSQL transaction ids are 32-bit integers, so after roughly 4 billion transactions they wrap around. Vacuum rewrites old row versions so that wraparound doesn’t make old data look like it was created in the future. Postponing vacuum for too long is a real production emergency.' }
        ] }
      ]
    },
    {
      id: 'repeatable-read-naming',
      title: '“Repeatable read” and naming confusion',
      tldr: 'The SQL standard predates snapshot isolation, so every database maps names differently. “Repeatable read” and “serializable” mean different things in PostgreSQL, MySQL, Oracle, SQL Server and Db2.',
      points: [
        'The SQL standard defines repeatable read (from 1975 System R ideas); snapshot isolation didn’t exist yet.',
        'PostgreSQL & MySQL call their snapshot isolation “repeatable read”; Oracle calls it “serializable”.',
        'Db2 uses “repeatable read” to mean true serializability.',
        'The standard’s definitions are ambiguous, so even databases with the same name differ (e.g. lost-update detection).',
        'Rule: never trust a level’s name — read your database’s docs and test.'
      ],
      blocks: [
        { t: 'p', x: 'Snapshot isolation is a useful level, but databases that implement it call it different things. The SQL standard knows nothing about it: it was written around 1975 System R’s definitions, so it only defines *repeatable read*, which resembles snapshot isolation on the surface. Vendors reuse the name, partly to claim standards compliance.' },
        { t: 'table', q: true, cap: 'What the level names actually give you (verify against your version’s docs)', head: ['Database', 'Default', '“Repeatable read” is…', '“Serializable” is…'],
          rows: [
            ['PostgreSQL', 'Read committed', 'Snapshot isolation (also aborts lost updates, no phantoms)', 'SSI (true serializable, optimistic)'],
            ['MySQL / InnoDB', 'Repeatable read', 'Snapshot-style reads; **no** lost-update detection', 'Two-phase locking (reads take locks)'],
            ['Oracle', 'Read committed', 'No such level', '⚠ Snapshot isolation (NOT serializable)'],
            ['SQL Server', 'Read committed (locking)', 'Locking: shared locks held to commit', 'Two-phase locking with range locks (separate “snapshot” level exists)'],
            ['IBM Db2', 'Cursor stability (≈ read committed)', '✓ Means serializable (2PL)', '—']
          ] },
        { t: 'callout', kind: 'gotcha', q: true, x: '“Nobody really knows what repeatable read means.” The standard is ambiguous and imprecise, and there is a formal definition most implementations don’t satisfy. The same name can mean snapshot isolation (PostgreSQL), snapshot reads without lost-update detection (MySQL) or full serializability (Db2). Migrating between databases without re-checking isolation is a classic source of bugs.' },
        { t: 'callout', kind: 'tip', x: 'To find out what a level really prevents, run a test suite that exercises the anomalies against your database. Martin Kleppmann’s *Hermitage* project is exactly this. Never assume that “serializable” on one engine means the same on another.' },
        { t: 'callout', kind: 'interview', x: 'If an interviewer says “we’ll use serializable isolation”, show you know the follow-up: serializable via *what* (2PL, SSI, serial execution), what the abort/retry story is, and what happens to latency under contention.' }
      ]
    },
    {
      id: 'lost-updates',
      title: 'Preventing lost updates',
      tldr: 'A read-modify-write cycle run twice at once loses one update. Fix with atomic operations, explicit locks, automatic detection (under snapshot isolation) or compare-and-set; replicated DBs need merging.',
      points: [
        'Lost update = two read-modify-write cycles overlap and the later write clobbers the earlier one (counter, JSON edit, wiki page).',
        '**Atomic write** (`SET v = v + 1`) is the best fix when your logic fits a single DB operation.',
        '**Explicit lock** (`SELECT … FOR UPDATE`) for custom logic; **automatic detection** (PG repeatable read etc.) aborts the loser.',
        '**Compare-and-set** (`WHERE value = old`) is the fix when there are no transactions — but check it reads the latest data.',
        'Multi-leader/leaderless: locks and CAS don’t apply; use siblings + merge or commutative types. LWW silently loses updates.'
      ],
      blocks: [
        { t: 'p', x: 'Read committed and snapshot isolation mostly describe what a *reader* sees. The best-known **write–write** problem is the lost update: the app reads a value, computes a new one, and writes it back (a read-modify-write cycle). If two do so concurrently, the second write doesn’t include the first change. This pattern is everywhere: incrementing counters and balances, adding an item to a list inside a JSON document, two users saving a wiki page.' },
        { t: 'seq', q: true, cap: 'Two clients increment a counter. Both read 42, both write 43, and one increment disappears. (Not a dirty write: the second write happens after the first committed.)',
          actors: [{ name: 'Client 1', color: 'teal' }, { name: 'Database', color: 'gray' }, { name: 'Client 2', color: 'amber' }],
          steps: [
            { from: 'Client 1', to: 'Database', label: 'read counter' },
            { from: 'Database', to: 'Client 1', label: '42', dashed: true },
            { from: 'Client 2', to: 'Database', label: 'read counter' },
            { from: 'Database', to: 'Client 2', label: '42', dashed: true },
            { from: 'Client 1', to: 'Database', label: 'write 42 + 1 = 43' },
            { from: 'Client 2', to: 'Database', label: 'write 42 + 1 = 43', color: 'red' },
            { note: 'Two increments, counter = 43 (should be 44)', over: ['Client 1', 'Client 2'], color: 'red' }
          ] },
        { t: 'table', q: true, cap: 'The five defenses', head: ['Defense', 'How it works', 'Use when', 'Watch out'],
          rows: [
            ['Atomic write', 'DB does the read-modify-write itself (exclusive lock or single thread)', '✓ Logic fits one operation (increment, JSON field, Redis structure)', 'ORMs often generate unsafe read-then-write instead'],
            ['Explicit lock', '`SELECT … FOR UPDATE` locks the rows you will modify', 'Custom rules the DB can’t express (game moves)', 'Easy to forget in one code path'],
            ['Automatic detection', 'Run in parallel on snapshots; DB aborts the loser', '✓ PostgreSQL repeatable read, Oracle serializable, SQL Server snapshot', '✗ MySQL/InnoDB repeatable read does NOT detect; must retry'],
            ['Compare-and-set', 'Write only if the value is still what you read', 'No transaction support (key-value stores)', '⚠ Unsafe if the WHERE reads an old snapshot'],
            ['Merge / commutative ops', 'Keep conflicting siblings and merge; use CRDT-style types', 'Multi-leader and leaderless replication', '✗ Last-write-wins silently drops updates']
          ] },
        { t: 'tabs', tabs: [
          { label: 'Atomic write', blocks: [
            { t: 'code', lang: 'sql', cap: 'Concurrency-safe in most relational databases', x: `UPDATE counters SET value = value + 1 WHERE key = 'foo';\n\n-- also: inventory without going negative\nUPDATE products SET stock = stock - 1\n WHERE id = 7 AND stock > 0;   -- 0 rows updated = sold out` }
          ] },
          { label: 'Explicit lock', blocks: [
            { t: 'code', lang: 'sql', cap: 'A multiplayer game: two players must not move the same piece at once', x: `BEGIN;\n\nSELECT * FROM figures\n  WHERE name = 'robot' AND game_id = 222\n  FOR UPDATE;           -- lock the returned rows\n\n-- app checks the move is legal, then:\nUPDATE figures SET position = 'c4' WHERE id = 1234;\n\nCOMMIT;` }
          ] },
          { label: 'Compare-and-set', blocks: [
            { t: 'code', lang: 'sql', cap: 'Update only if nobody changed the page since I read it; retry if 0 rows matched', x: `UPDATE wiki_pages\n   SET content = 'new content'\n WHERE id = 1234\n   AND content = 'old content';\n-- if rows_affected == 0: someone else edited first → re-read and retry` }
          ] }
        ] },
        { t: 'widget', name: 'anomalies', cap: 'Try: pick “Lost update”, then set App code to atomic, lock or cas, and toggle “SI engine detects lost updates”.' },
        { t: 'h', x: 'In replicated databases' },
        { t: 'p', x: 'Locks and compare-and-set assume **one up-to-date copy** of the data. With multi-leader or leaderless replication, writes are accepted concurrently on different nodes and replicated asynchronously, so no such single copy exists. The usual approach is to let concurrent writes create conflicting versions (*siblings*) and resolve them in application code or with special data structures.' },
        { t: 'compare',
          left: { title: 'Works across replicas', points: ['+ Commutative operations (increment, add to set): order doesn’t matter', '+ Riak 2.0-style data types merge concurrent updates without losing any', '+ Siblings plus app-level merge'] },
          right: { title: 'Loses updates', points: ['- Last write wins (LWW): the “later” timestamp overwrites; the other write is gone', '- LWW is the default in many replicated databases (e.g. Cassandra)', '- Locks / CAS don’t help: there is no single copy'] } },
        { t: 'callout', kind: 'warn', x: 'ORMs make it easy to write read–modify–write in application code (`obj.count += 1; obj.save()`) instead of one atomic `UPDATE`. It passes every test and fails under load. Prefer atomic updates, or lock the row, or use an isolation level that detects the conflict and retry.' },
        { t: 'callout', kind: 'interview', x: 'For counters, stock and balances, the one-line answer is “atomic UPDATE with a guard (`WHERE stock > 0`)”. Reach for `FOR UPDATE` when the logic needs application code, and mention that detection (aborts) requires a retry loop.' }
      ]
    },
    {
      id: 'write-skew',
      title: 'Write skew',
      tldr: 'Two transactions read the same data, decide based on it, and write to *different* rows; each was right when it checked but together they break an invariant. Only serializable isolation catches it automatically.',
      points: [
        'On-call doctors: both see 2 on call, both go off call, zero remain. No dirty write, no lost update.',
        'Pattern: read → decide on that premise → write. The write invalidates the premise others relied on.',
        'Write skew generalizes lost update: same rows read, different rows written. Same row written ⇒ dirty write / lost update.',
        'Snapshot isolation does **not** detect it, and neither do atomic ops nor automatic lost-update detection.',
        'Fixes: serializable; `SELECT … FOR UPDATE` on the rows you read (if they exist); constraints; materialize conflicts.'
      ],
      blocks: [
        { t: 'p', x: 'A hospital needs at least one doctor on call per shift. A doctor may go off call if at least one colleague stays on. Alice and Bob are the two on call and both feel sick. Each clicks “go off call” at nearly the same moment.' },
        { t: 'seq', q: true, cap: 'Write skew under snapshot isolation. Each transaction’s check was true when made, and they write different rows, so no lock conflict is detected.',
          actors: [{ name: 'Alice txn', color: 'teal' }, { name: 'Database', color: 'gray' }, { name: 'Bob txn', color: 'amber' }],
          steps: [
            { from: 'Alice txn', to: 'Database', label: 'count on-call' },
            { from: 'Database', to: 'Alice txn', label: '2', dashed: true },
            { from: 'Bob txn', to: 'Database', label: 'count on-call' },
            { from: 'Database', to: 'Bob txn', label: '2', dashed: true },
            { from: 'Alice txn', to: 'Database', label: 'Alice.on_call = false' },
            { from: 'Bob txn', to: 'Database', label: 'Bob.on_call = false' },
            { from: 'Alice txn', to: 'Database', label: 'COMMIT', color: 'green' },
            { from: 'Bob txn', to: 'Database', label: 'COMMIT', color: 'green' },
            { note: '0 doctors on call. Invariant broken.', over: ['Alice txn', 'Bob txn'], color: 'red' }
          ] },
        { t: 'callout', kind: 'key', q: true, x: '**Write skew** = a transaction reads something, makes a decision based on it, and writes; by commit time the premise is no longer true. It is a generalization of lost update: if the two transactions had written the *same* object you would call it a dirty write or lost update. If they had run one after another, the second would have seen only 1 doctor and refused.' },
        { t: 'widget', name: 'anomalies', q: true, cap: 'Try: run “Write skew” under Snapshot isolation (it fails), then set App code to a lock or switch to Serializable.' },
        { t: 'h', x: 'Why the earlier defenses don’t work' },
        { t: 'ul', items: [
          '**Atomic single-object operations** — multiple objects are involved.',
          '**Automatic lost-update detection** — not triggered; the writes touch different rows. PostgreSQL and MySQL repeatable read, Oracle “serializable” and SQL Server snapshot all miss write skew.',
          '**Database constraints** — uniqueness and foreign keys work, but “at least one doctor on call” spans several rows; most databases only approximate it with triggers or materialized views.'
        ] },
        { t: 'p', x: 'Real fixes: use a truly **serializable** level; or, if you can’t, **explicitly lock the rows** your decision depends on:' },
        { t: 'code', lang: 'sql', cap: 'The second-best fix: lock what you read', x: `BEGIN;\n\nSELECT * FROM doctors\n  WHERE on_call = true AND shift_id = 1234\n  FOR UPDATE;            -- locks both rows; the other txn waits\n\nUPDATE doctors SET on_call = false\n  WHERE name = 'Alice' AND shift_id = 1234;\n\nCOMMIT;` },
        { t: 'h', x: 'More places write skew hides' },
        { t: 'table', q: true, head: ['Scenario', 'Check-then-write that races', 'Best fix'],
          rows: [
            ['Meeting-room booking', 'No overlapping booking → insert booking', 'Serializable; DB exclusion constraint (PostgreSQL range types); materialize slots'],
            ['Claiming a username', 'Name unused → create account', '✓ Unique constraint: second txn aborts'],
            ['Multiplayer game', 'A lock stops two players moving one figure; not two figures to one square', 'Unique constraint on position, or serializable'],
            ['Double-spending', 'Sum of spending items stays ≥ 0 → insert item', 'Lock the account row, or serializable'],
            ['On-call doctors', 'Count ≥ 2 → set own flag false', 'Serializable, or `FOR UPDATE` on the shift’s rows']
          ] },
        { t: 'callout', kind: 'warn', x: 'Write skew is hard to spot in code review because every individual statement is correct. If an operation is “check some condition on a set of rows, then modify the data”, assume it is vulnerable below serializable isolation.' }
      ]
    },
    {
      id: 'phantoms',
      title: 'Phantoms and materializing conflicts',
      tldr: 'A phantom is a write that changes the result of another transaction’s search. When the check looks for rows that *don’t exist*, `FOR UPDATE` has nothing to lock. Fix with serializable; creating lock rows is a last resort.',
      points: [
        'Pattern: SELECT to check a condition → app decides → INSERT/UPDATE/DELETE that changes the condition.',
        'Phantom = the write adds/removes a row that matches the other transaction’s search condition.',
        'When the check finds rows (doctors) you can lock them; when it finds *none* (room free, username free) there is nothing to lock.',
        'Snapshot isolation stops phantoms in read-only queries but not phantom-based write skew in read-write transactions.',
        '**Materializing conflicts**: pre-create lock rows (time slots) so the phantom becomes a lock conflict. Ugly, error-prone: last resort.'
      ],
      blocks: [
        { t: 'p', x: 'Most write skew examples follow the same three steps. The twist for phantoms is what step 1 returns.' },
        { t: 'steps', q: true, items: [
          { title: 'SELECT a condition', x: '“≥ 2 doctors on call?”, “any booking for room 123 at noon?”, “username taken?”' },
          { title: 'App decides', x: 'Go ahead, or report an error and abort, based on the result.' },
          { title: 'Write changes the condition', x: 'INSERT / UPDATE / DELETE; re-running step 1 now would give a different answer.' }
        ] },
        { t: 'compare', q: true,
          left: { title: 'Rows exist (doctors)', sub: 'the write modifies a row the SELECT returned', points: ['`SELECT … FOR UPDATE` locks those rows', '+ Second transaction waits, then sees the new state', '+ No special machinery'] },
          right: { title: 'Rows absent (booking, username)', sub: 'the write *adds* a matching row', points: ['The SELECT returned zero rows: nothing to attach a lock to', '- `FOR UPDATE` can’t help', '- The inserted row is a **phantom** for the other transaction'] } },
        { t: 'callout', kind: 'key', x: 'A **phantom** is a write in one transaction that changes the result of a search query in another. Snapshot isolation hides phantoms from plain read-only queries, but in read-write transactions they cause especially nasty write skew.' },
        { t: 'code', lang: 'sql', cap: 'Check-then-insert booking: unsafe under snapshot isolation (two txns both see 0 and both insert)', x: `BEGIN;\n\nSELECT COUNT(*) FROM bookings\n WHERE room_id = 123\n   AND end_time   > '2015-01-01 12:00'\n   AND start_time < '2015-01-01 13:00';\n\n-- if the count was 0:\nINSERT INTO bookings (room_id, start_time, end_time, user_id)\nVALUES (123, '2015-01-01 12:00', '2015-01-01 13:00', 666);\n\nCOMMIT;` },
        { t: 'h', x: 'Materializing conflicts' },
        { t: 'p', x: 'If the problem is that there is no object to lock, create one. Pre-populate a table with one row per room per 15-minute slot for, say, the next six months. A booking transaction first does `SELECT … FOR UPDATE` on the slot rows it needs, then checks for overlaps and inserts as before. The slot table stores nothing about bookings; it exists purely as a set of locks.' },
        { t: 'flow', cap: 'The slot rows turn a phantom conflict into an ordinary lock conflict.',
          nodes: [
            { id: 't1', label: 'Txn 1', sub: 'book room 123, noon', col: 0, row: 0, color: 'blue' },
            { id: 't2', label: 'Txn 2', sub: 'book room 123, noon', col: 0, row: 1.5, color: 'amber' },
            { id: 'slots', label: 'room_slots', sub: 'row per room × 15 min', col: 1.4, row: 0.75, color: 'purple', shape: 'db' },
            { id: 'book', label: 'bookings', sub: 'check overlap + INSERT', col: 3.1, row: 0.75, color: 'gray', shape: 'db' }
          ],
          edges: [
            { from: 't1', to: 'slots', label: '1. FOR UPDATE\n(gets lock)', color: 'green' },
            { from: 't2', to: 'slots', label: 'waits for\nsame slot row', color: 'red', style: 'dashed' },
            { from: 'slots', to: 'book', label: '2. lock holder\nchecks and inserts' }
          ] },
        { t: 'callout', kind: 'warn', x: 'Materializing conflicts leaks a concurrency mechanism into your data model, and it is hard to get right: you must lock the *right* rows in *every* code path. Treat it as a **last resort** when you can’t use serializable isolation or a constraint.' },
        { t: 'callout', kind: 'interview', x: 'Ordering of fixes for check-then-insert: (1) unique/exclusion constraint if the rule can be expressed, (2) serializable isolation with retries, (3) lock a parent row that exists (e.g. the room or the account), (4) materialize slots.' }
      ]
    },
    {
      id: 'serializability',
      title: 'Serializability: the real fix',
      tldr: 'Serializable isolation guarantees the result of concurrent transactions equals some serial order, so all anomalies vanish. Databases get there three ways: literal serial execution, two-phase locking, or SSI.',
      points: [
        'Weak levels are hard to reason about, inconsistently named, and nobody has good tools to detect races, so researchers said: use serializable.',
        'Guarantee: if each transaction is correct alone, the system stays correct under concurrency. All anomalies are prevented.',
        'Three implementations: **serial execution**, **2PL** (pessimistic), **SSI** (optimistic).',
        'The cost is where they differ: single-core limit, blocking and deadlocks, or aborts under contention.',
        'Beware naming: Oracle’s “serializable” is snapshot isolation.'
      ],
      blocks: [
        { t: 'p', x: 'The situation so far is sad. Isolation levels are confusing and implemented differently everywhere. From application code it’s hard to tell whether a given level is safe, especially when you can’t see everything else that runs concurrently. And there are no good tools for finding race conditions: they are nondeterministic and tests rarely hit them. The researchers’ answer since the 1970s: **use serializable isolation**.' },
        { t: 'p', x: 'Serializable is the strongest level. Even though transactions run in parallel, the end result is the same as if they ran one at a time. So if every transaction is correct by itself, the database guarantees it stays correct when run together: *all* race conditions are prevented.' },
        { t: 'table', q: true, cap: 'Three ways to implement serializability', head: ['Technique', 'Idea', 'Readers vs writers', 'Main limit', 'Used by'],
          rows: [
            ['Actual serial execution', 'One transaction at a time on one thread (per partition)', 'No concurrency at all', 'One CPU core; data in RAM; short txns, stored procedures', 'VoltDB/H-Store, Redis, Datomic'],
            ['Two-phase locking (2PL)', 'Pessimistic: shared/exclusive locks held until commit', '✗ They block each other', 'Slow, unstable p99 latency, deadlocks', 'MySQL/InnoDB & SQL Server serializable, Db2'],
            ['Serializable snapshot isolation (SSI)', 'Optimistic: run on snapshots, detect conflicts at commit', '✓ Never block each other', 'Aborts and retries under high contention', 'PostgreSQL 9.1+ serializable, FoundationDB']
          ] },
        { t: 'widget', name: 'anomalies', cap: 'Try: flip between levels and read the table under the timeline; only the Serializable levels prevent every anomaly.' },
        { t: 'callout', kind: 'gotcha', x: 'The **name** “serializable” isn’t proof. Oracle’s “serializable” is snapshot isolation, which allows write skew. Always confirm the mechanism and the retry behaviour in your database’s docs.' },
        { t: 'callout', kind: 'real', x: 'Google Spanner uses two-phase locking plus two-phase commit (with TrueTime) for read-write transactions; FoundationDB uses an optimistic scheme with distributed conflict detection; CockroachDB defaults to serializable. All of them pay for it differently.' },
        { t: 'callout', kind: 'interview', x: 'When asked “what isolation level?”, don’t default to “serializable” and stop. Say: “serializable if the workload tolerates aborts/retries or is low-contention; otherwise snapshot isolation plus targeted locks/constraints on the specific invariants.”' }
      ]
    },
    {
      id: 'serial-execution',
      title: 'Actual serial execution',
      tldr: 'The simplest way to avoid concurrency bugs: run one transaction at a time on a single thread. It works when data fits in RAM and transactions are short, submitted as stored procedures.',
      points: [
        'Feasible since ~2007 because RAM is cheap and OLTP transactions are short; long read-only analytics can run on snapshots elsewhere.',
        'No interactive multi-statement transactions: the whole transaction is submitted as a **stored procedure**, so there is no network wait inside it.',
        'Modern stored procs use general-purpose languages: Java (VoltDB), Clojure/Java (Datomic), Lua (Redis).',
        'Throughput is capped at one core; scale by **partitioning**, but cross-partition transactions are far slower (VoltDB ≈ 1,000 writes/s).',
        'Needs: short txns, active data in memory, low enough write rate (or single-partition txns).'
      ],
      blocks: [
        { t: 'p', x: 'Remove concurrency entirely and the isolation is serializable by definition. Designers long considered that absurd, since multi-threading was essential for performance. Two developments changed the picture: RAM became cheap enough to hold the active dataset in memory (no disk waits), and OLTP transactions turned out to be short with few reads and writes.' },
        { t: 'p', x: 'The catch is how the transaction talks to the database. In the traditional interactive style, the app sends one statement, waits, decides, sends the next. A single-threaded database would spend most of its time idle, waiting for the network. So serial systems demand the **whole transaction up front** as a stored procedure.' },
        { t: 'tabs', q: true, tabs: [
          { label: 'Interactive transaction', blocks: [
            { t: 'seq', cap: 'The database sits idle between statements, waiting for network round trips.',
              actors: [{ name: 'App', color: 'teal' }, { name: 'Database', color: 'blue' }],
              steps: [
                { from: 'App', to: 'Database', label: 'BEGIN' },
                { from: 'App', to: 'Database', label: 'SELECT count on call' },
                { from: 'Database', to: 'App', label: '2', dashed: true, slow: true },
                { note: 'App thinks… DB idle, nobody else can run', over: ['App', 'Database'], color: 'amber' },
                { from: 'App', to: 'Database', label: 'UPDATE on_call = false' },
                { from: 'Database', to: 'App', label: 'ok', dashed: true },
                { from: 'App', to: 'Database', label: 'COMMIT' }
              ] }
          ] },
          { label: 'Stored procedure', blocks: [
            { t: 'seq', cap: 'One request carries the whole transaction; it runs from memory with no waits.',
              actors: [{ name: 'App', color: 'teal' }, { name: 'Database', color: 'blue' }],
              steps: [
                { from: 'App', to: 'Database', label: 'CALL go_off_call(alice)' },
                { from: 'Database', to: 'Database', label: 'check + update + commit', color: 'green' },
                { from: 'Database', to: 'App', label: 'ok', dashed: true }
              ] }
          ] }
        ] },
        { t: 'compare',
          left: { title: 'Why stored procedures are disliked', points: ['- Vendor-specific languages (PL/SQL, T-SQL, PL/pgSQL), archaic ecosystems', '- Harder to debug, version, test and monitor than app code', '- A bad procedure hurts the shared database for every app server'] },
          right: { title: 'Why they’re fine here', points: ['+ Modern engines use Java, Clojure or Lua', '+ In-memory data ⇒ run in microseconds, no I/O waits', '+ Deterministic procedures can be replicated by re-running them on each replica (VoltDB)'] } },
        { t: 'h', x: 'Scaling beyond one core: partitioning' },
        { t: 'flow', q: true, cap: 'Each partition has its own single thread. Single-partition transactions scale linearly; a cross-partition one must run in lock-step on all it touches.',
          nodes: [
            { id: 'a', label: 'Single-partition\ntxn', col: 0, row: 0, color: 'teal', shape: 'round' },
            { id: 'b', label: 'Cross-partition\ntxn', col: 0, row: 1.6, color: 'amber', shape: 'round' },
            { id: 'p1', label: 'Partition 1', sub: 'own thread', col: 1.8, row: 0, color: 'blue', shape: 'db' },
            { id: 'p2', label: 'Partition 2', sub: 'own thread', col: 1.8, row: 1, color: 'blue', shape: 'db' },
            { id: 'p3', label: 'Partition 3', sub: 'own thread', col: 1.8, row: 2, color: 'blue', shape: 'db' }
          ],
          edges: [
            { from: 'a', to: 'p1', label: 'fast', color: 'green' },
            { from: 'b', to: 'p2', label: 'coordinated,\nlock-step', color: 'amber' },
            { from: 'b', to: 'p3', color: 'amber' }
          ] },
        { t: 'p', x: 'Whether this works depends on your data. Simple key-value data partitions easily; data with many secondary indexes needs lots of cross-partition coordination. VoltDB reports only about 1,000 cross-partition writes per second, orders of magnitude below its single-partition rate, and adding machines doesn’t help.' },
        { t: 'callout', kind: 'key', q: true, title: 'When serial execution is viable', x: 'Every transaction is **small and fast** (one slow one stalls everyone) · the **active dataset fits in memory** · write throughput fits on **one core** or the data partitions cleanly into single-partition transactions · cross-partition transactions are rare.' },
        { t: 'callout', kind: 'real', x: 'VoltDB/H-Store, Redis (a single thread, atomic `MULTI/EXEC` blocks and Lua scripts) and Datomic follow this model. Long analytic reads run on a snapshot outside the serial loop.' },
        { t: 'details', title: 'Go deeper: what if the data isn’t in memory?', blocks: [
          { t: 'p', x: 'A single-threaded system cannot afford a disk read in the middle of a transaction. One approach is *anti-caching*: abort the transaction, fetch the needed data into memory asynchronously while other transactions run, then restart it once the data has been loaded.' }
        ] }
      ]
    },
    {
      id: 'two-phase-locking',
      title: 'Two-phase locking (2PL)',
      tldr: 'Readers and writers block each other: shared locks for reads, exclusive locks for writes, all held until the transaction ends. It gives full serializability, at the cost of throughput, tail latency and deadlocks.',
      points: [
        'Many readers may share a row, but a writer needs exclusive access: writers block readers **and** readers block writers.',
        'Two phases: acquire locks while executing; release them all only at commit/abort.',
        'Upgrade a shared lock to exclusive if you read then write the same row.',
        'Deadlocks are common: the database detects them and aborts one transaction; the app must retry.',
        'The price: slower throughput, unpredictable p99 latency (one slow txn stalls everyone).'
      ],
      blocks: [
        { t: 'callout', kind: 'gotcha', x: '**2PL is not 2PC.** Two-phase *locking* (concurrency control inside one database) and two-phase *commit* (atomic commit across nodes, Chapter 9) are unrelated despite the similar names.' },
        { t: 'p', x: 'For about 30 years 2PL was the only widely used algorithm for serializability. Like the dirty-write locks in read committed, but much stronger: not just writers block writers, but **readers block writers and writers block readers**. That is exactly what snapshot isolation avoids (“readers never block writers”), and why 2PL can prevent lost updates, write skew and everything else.' },
        { t: 'table', q: true, cap: 'Lock compatibility: can I get the lock right now?', head: ['Another txn holds…', 'I want to read (shared)', 'I want to write (exclusive)'],
          rows: [
            ['nothing', '✓ granted', '✓ granted'],
            ['shared lock (a reader)', '✓ granted — many readers are fine', '✗ wait for the reader to finish'],
            ['exclusive lock (a writer)', '✗ wait for the writer to finish', '✗ wait']
          ] },
        { t: 'steps', items: [
          'To **read** a row: take its lock in shared mode (blocks only if someone holds it exclusively).',
          'To **write** a row: take it in exclusive mode (blocks if anyone holds it in any mode).',
          'Read-then-write: **upgrade** shared → exclusive.',
          'Hold every lock until the transaction commits or aborts, then release them all at once. That is the “two phases”: acquiring, then releasing.'
        ] },
        { t: 'flow', q: true, cap: 'Deadlock: each transaction holds a lock the other needs. The database detects the cycle and aborts one; the app retries it.',
          nodes: [
            { id: 't1', label: 'Txn 1', col: 0, row: 1, color: 'blue', shape: 'round' },
            { id: 'a', label: 'Row A', sub: 'locked by Txn 1', col: 1.2, row: 0, color: 'gray', shape: 'db' },
            { id: 'b', label: 'Row B', sub: 'locked by Txn 2', col: 1.2, row: 2, color: 'gray', shape: 'db' },
            { id: 't2', label: 'Txn 2', col: 2.4, row: 1, color: 'amber', shape: 'round' }
          ],
          edges: [
            { from: 't1', to: 'a', label: 'holds', color: 'green' },
            { from: 't2', to: 'b', label: 'holds', color: 'green' },
            { from: 't1', to: 'b', label: 'waits for', color: 'red', style: 'dashed' },
            { from: 't2', to: 'a', label: 'waits for', color: 'red', style: 'dashed' }
          ] },
        { t: 'h', x: 'Performance: why not everyone uses it' },
        { t: 'ul', items: [
          '**Lock overhead:** acquiring and releasing many locks costs CPU.',
          '**Reduced concurrency:** by design, any two transactions that might race must wait for each other.',
          '**Unbounded waits and unstable latency:** traditional databases put no limit on transaction duration, so a queue forms behind a slow transaction; one transaction that touches lots of data can bring the system to a crawl, making p99 terrible.',
          '**More deadlocks** than under read committed, and each aborted transaction redoes its work.'
        ] },
        { t: 'compare',
          left: { title: 'Snapshot isolation', points: ['Readers never block writers', 'Writers never block readers', 'Allows write skew / phantoms', 'Stable latency'] },
          right: { title: 'Two-phase locking', points: ['Writers block readers and vice versa', 'Prevents every anomaly', 'Deadlocks need retry logic', '- Tail latency suffers under contention'] } },
        { t: 'callout', kind: 'real', x: 'Used by the serializable level of MySQL/InnoDB and SQL Server, and by Db2’s “repeatable read”. In InnoDB serializable mode even plain `SELECT`s turn into locking reads.' }
      ]
    },
    {
      id: 'predicate-locks',
      title: 'Predicate locks and index-range locks',
      tldr: 'To stop phantoms, 2PL must lock rows that don’t exist yet: a predicate lock covers every row matching a search condition. Because that is slow, databases use coarser index-range (next-key) locks.',
      points: [
        '**Predicate lock:** a shared/exclusive lock on *all rows matching a condition*, including future ones (phantoms).',
        'Reads take a shared predicate lock; a write must check old and new values against existing predicate locks and wait on a match.',
        'Matching against many predicates is expensive, so databases use **index-range / next-key locks**: an approximation that locks a *superset*.',
        'Safe, because any write that matches the original predicate also matches the bigger range.',
        'No usable index → falls back to a lock on the whole table (safe but stalls all writers).'
      ],
      blocks: [
        { t: 'p', x: 'A serializable database must prevent phantoms. In the booking example, if one transaction searched for existing bookings of room 123 around noon, another must not insert a conflicting booking meanwhile (bookings for other rooms or other times are fine). Row locks can’t do this, because the row to be inserted doesn’t exist yet.' },
        { t: 'code', lang: 'sql', cap: 'A predicate lock belongs to a *condition*, not to a row', x: `SELECT * FROM bookings\n WHERE room_id = 123\n   AND end_time   > '2018-01-01 12:00'\n   AND start_time < '2018-01-01 13:00';\n-- shared predicate lock on: room 123 AND time overlaps 12:00–13:00` },
        { t: 'ul', items: [
          'To **read** matching rows: take a shared predicate lock; wait if another transaction holds an exclusive lock on any matching object.',
          'To **insert, update or delete**: check whether the old *or* new value matches any existing predicate lock; wait for its holder to finish if so.'
        ] },
        { t: 'flow', q: true, cap: 'Index-range locking: the search attaches a shared lock to the index entry it read; an insert that must update the same index entry hits that lock and waits.',
          nodes: [
            { id: 't1', label: 'Txn 1', sub: 'search room 123', col: 0, row: 0, color: 'blue', shape: 'round' },
            { id: 'idx', label: 'Index on room_id', sub: 'entry 123: shared lock', col: 1.5, row: 0.5, color: 'purple', shape: 'db' },
            { id: 't2', label: 'Txn 2', sub: 'insert room 123', col: 0, row: 1, color: 'amber', shape: 'round' },
            { id: 'ok', label: 'Phantom\nprevented', sub: 'Txn 2 waits for commit', col: 3, row: 0.5, color: 'green' }
          ],
          edges: [
            { from: 't1', to: 'idx', label: 'takes lock', color: 'green' },
            { from: 't2', to: 'idx', label: 'must wait', color: 'red', style: 'dashed' },
            { from: 'idx', to: 'ok' }
          ] },
        { t: 'table', q: true, cap: 'Precision versus cost', head: ['Lock', 'Covers', 'Precise?', 'Cost'],
          rows: [
            ['Predicate lock', 'Exactly the rows matching the condition, even future rows', '✓ exact', '✗ Checking every write against many predicates is slow'],
            ['Index-range (next-key) lock', 'An index entry or range: all of room 123, or noon–1pm for all rooms', '~ superset of the predicate', '✓ Cheap; the practical choice'],
            ['Table lock', 'The whole table', '✗ coarsest', 'Fallback when no suitable index exists; blocks all writers']
          ] },
        { t: 'callout', kind: 'key', x: 'It’s safe to lock **more** than the predicate requires, never less. Index-range locks may block unrelated writers (e.g. other time slots of room 123), but they preserve serializability at a fraction of the cost.' },
        { t: 'callout', kind: 'tip', x: 'Under 2PL, make sure the columns your queries filter on are **indexed**. Otherwise the database may fall back to locking the entire table and your writes stall. Check the plan of a query you run in serializable transactions.' },
        { t: 'callout', kind: 'real', x: 'InnoDB’s next-key locks (record + gap) are index-range locks. PostgreSQL’s serializable level uses a similar idea (predicate/SIREAD locks) but those only *record* reads, they never block (see SSI).' }
      ]
    },
    {
      id: 'ssi',
      title: 'Serializable snapshot isolation (SSI)',
      tldr: 'SSI is optimistic: transactions run on snapshots without blocking, and the database checks at commit whether any decision was based on a stale premise. If so, it aborts the transaction.',
      points: [
        'Serializability with only a small penalty over plain snapshot isolation. First described in 2008; PostgreSQL 9.1+ serializable.',
        '**Pessimistic** (2PL, serial): wait until it’s safe. **Optimistic** (SSI): go ahead, verify at commit, abort if unsafe.',
        'The core danger: acting on an *outdated premise* (“2 doctors on call”) that changed before commit.',
        'Optimism works well with spare capacity and low contention; it degrades with hot spots and lots of retries.',
        'Commutative atomic operations (counter increments) reduce conflicts.'
      ],
      blocks: [
        { t: 'p', x: 'The chapter so far paints a bleak picture: serializable implementations that don’t perform well (2PL) or don’t scale (serial execution), versus weak levels that are fast but unsafe. Are they fundamentally at odds? Probably not. SSI provides full serializability with just a small performance penalty compared to plain snapshot isolation.' },
        { t: 'compare', q: true,
          left: { title: 'Pessimistic (2PL, serial)', sub: 'if anything might go wrong, wait', points: ['Like a mutex around data', 'Serial execution = a lock on the whole database/partition, made OK by tiny transactions', '+ No wasted work', '- Waiting, deadlocks, unstable latency'] },
          right: { title: 'Optimistic (SSI)', sub: 'carry on, check at the end', points: ['Everyone runs on a consistent snapshot, no blocking', 'At commit, the DB checks for serialization violations and aborts the offender', '+ Predictable latency, read-only queries need no locks', '- Many aborts under high contention'] } },
        { t: 'flow', q: true, cap: 'The SSI life of a transaction.',
          nodes: [
            { id: 'run', label: 'Run on snapshot', sub: 'no locks, no waiting', col: 0, row: 0.5, color: 'blue' },
            { id: 'track', label: 'Track premises', sub: 'reads + ignored writes', col: 1, row: 0.5, color: 'purple' },
            { id: 'chk', label: 'At COMMIT:\nstill valid?', col: 2, row: 0.5, color: 'amber' },
            { id: 'ok', label: 'Commit', sub: 'premise still true', col: 3.3, row: 0, color: 'green' },
            { id: 'ab', label: 'Abort + retry', sub: 'premise was stale', col: 3.3, row: 1.3, color: 'red' }
          ],
          edges: [
            { from: 'run', to: 'track' },
            { from: 'track', to: 'chk' },
            { from: 'chk', to: 'ok', label: 'yes', color: 'green' },
            { from: 'chk', to: 'ab', label: 'no', color: 'red' }
          ] },
        { t: 'callout', kind: 'key', q: true, title: 'Decisions based on an outdated premise', x: 'Write skew has one shape: a transaction reads (“there are 2 doctors on call”), decides, and writes. The database doesn’t know how the app uses a query result, so it assumes **any change to that result could invalidate the writes**. SSI therefore watches for transactions that might have acted on a premise that is no longer true, and aborts them at commit.' },
        { t: 'p', x: 'There are two ways a premise can go stale, each with its own detection mechanism, covered next: reading a stale MVCC version (an uncommitted write was ignored and later committed), and a write that lands after the read and affects it.' },
        { t: 'callout', kind: 'tip', x: 'Optimistic control suffers when many transactions hit the same objects. You can lower contention with **commutative** operations: concurrent counter increments don’t conflict as long as nobody reads the counter in the same transaction.' },
        { t: 'callout', kind: 'real', x: 'PostgreSQL’s `SERIALIZABLE` is SSI: when it detects a dangerous pattern it raises a serialization failure (SQLSTATE 40001) and your retry loop re-runs the transaction. FoundationDB uses a similar optimistic algorithm, and it is a distributed database.' }
      ]
    },
    {
      id: 'ssi-detection',
      title: 'How SSI detects conflicts, and its performance',
      tldr: 'SSI catches stale snapshot reads (an ignored write later committed) and writes that hit data another transaction already read, using non-blocking “tripwire” locks. Aborts happen at commit.',
      points: [
        '**Case 1 — stale MVCC read:** the snapshot hid an uncommitted write that has now committed → abort at commit.',
        '**Case 2 — write after read:** record which transactions read an index range; a write notifies them (tripwire, not a block).',
        'Abort only at **commit**: a read-only transaction needn’t abort, and the other txn may itself abort.',
        'Tracking granularity is a trade-off: precise = fewer false aborts but more bookkeeping.',
        'No blocking ⇒ predictable latency, lock-free reads, and scales past one core (FoundationDB); long read-write txns abort a lot.'
      ],
      blocks: [
        { t: 'tabs', q: true, tabs: [
          { label: 'Case 1: stale MVCC read', blocks: [
            { t: 'seq', cap: 'Txn 43 reads from a snapshot that ignores Txn 42’s uncommitted write. When 42 commits, 43’s premise is false.',
              actors: [{ name: 'Txn 42', color: 'teal' }, { name: 'Database', color: 'gray' }, { name: 'Txn 43', color: 'amber' }],
              steps: [
                { from: 'Txn 42', to: 'Database', label: 'Alice.on_call = false' },
                { from: 'Txn 43', to: 'Database', label: 'read doctors on call' },
                { from: 'Database', to: 'Txn 43', label: 'Alice is on call', dashed: true },
                { note: 'Snapshot ignored 42’s uncommitted write: DB remembers', over: ['Database', 'Txn 43'], color: 'amber' },
                { from: 'Txn 42', to: 'Database', label: 'COMMIT', color: 'green' },
                { from: 'Txn 43', to: 'Database', label: 'Bob.on_call = false' },
                { from: 'Txn 43', to: 'Database', label: 'COMMIT' },
                { from: 'Database', to: 'Txn 43', label: 'ABORT: stale read', dashed: true, color: 'red' }
              ] }
          ] },
          { label: 'Case 2: write affects a prior read', blocks: [
            { t: 'seq', cap: 'Both read shift 1234 through the index. Each write trips the other’s read. 42 commits first and wins; 43 must abort.',
              actors: [{ name: 'Txn 42', color: 'teal' }, { name: 'Index: shift 1234', color: 'purple' }, { name: 'Txn 43', color: 'amber' }],
              steps: [
                { from: 'Txn 42', to: 'Index: shift 1234', label: 'read' },
                { from: 'Txn 43', to: 'Index: shift 1234', label: 'read' },
                { note: 'Index entry records: read by 42 and by 43', over: ['Index: shift 1234'], color: 'amber' },
                { from: 'Txn 42', to: 'Index: shift 1234', label: 'write Alice off' },
                { from: 'Index: shift 1234', to: 'Txn 43', label: 'your read is stale!', dashed: true, color: 'amber' },
                { from: 'Txn 43', to: 'Index: shift 1234', label: 'write Bob off' },
                { from: 'Index: shift 1234', to: 'Txn 42', label: 'your read is stale!', dashed: true, color: 'amber' },
                { from: 'Txn 42', to: 'Index: shift 1234', label: 'COMMIT ✓', color: 'green' },
                { from: 'Txn 43', to: 'Index: shift 1234', label: 'COMMIT ✗ abort', color: 'red' }
              ] }
          ] }
        ] },
        { t: 'p', x: '**Why wait until commit instead of aborting at the stale read?** The database doesn’t yet know whether the transaction will write anything: a read-only transaction would be perfectly safe. The transaction that wrote the ignored data might still abort, in which case the read wasn’t stale after all. Waiting avoids needless aborts and preserves snapshot isolation’s friendliness to long reads.' },
        { t: 'p', x: 'For case 2, SSI uses a technique similar to index-range locks, with one difference: these locks **don’t block**. When a transaction writes, it looks at the index for others who recently read that range and simply notifies them — a tripwire, not a gate. Read information is forgotten when all concurrent transactions have finished. With no suitable index, tracking happens at table level.' },
        { t: 'table', q: true, cap: 'Performance profile of the three serializable approaches', head: ['', 'Serial execution', 'Two-phase locking', 'SSI'],
          rows: [
            ['Blocking', 'Queue behind one thread', '✗ Readers and writers block', '✓ No blocking'],
            ['Latency', 'Great while txns are tiny', '✗ Unstable; slow txn stalls all', '✓ Predictable'],
            ['Scaling', 'One core per partition', '~ Limited by contention', '✓ Can distribute conflict detection (FoundationDB)'],
            ['Weak spot', 'One slow txn, cross-partition txns', 'Deadlocks, long lock queues', 'High contention ⇒ many aborts and retries'],
            ['Read-only queries', 'Run elsewhere on a snapshot', '✗ Take shared locks', '✓ Lock-free on a snapshot']
          ] },
        { t: 'ul', items: [
          '**Granularity trade-off:** tracking reads and writes in fine detail aborts fewer transactions needlessly, but the bookkeeping is costly. Coarse tracking is cheaper and aborts more.',
          '**PostgreSQL** reduces unnecessary aborts by proving that some “stale” reads still yield a serializable result.',
          '**Abort rate** dominates performance. A transaction that reads and writes over a long period will likely hit a conflict, so SSI wants short read-write transactions (long read-only ones are fine).'
        ] },
        { t: 'callout', kind: 'interview', x: 'The tidy comparison: serial execution = “one core, no concurrency bugs”; 2PL = “correct, pessimistic, blocks”; SSI = “correct, optimistic, never blocks, aborts when contended”. Then name your workload’s contention to pick.' }
      ]
    },
  ],
  cheatsheet: {
    title: 'Transactions cheat sheet',
    blocks: [
      { t: 'table', cap: 'Isolation levels vs anomalies. ✓ prevented · ✗ can still happen · ⚠ depends. † Lost update under snapshot isolation: detected by PostgreSQL, Oracle and SQL Server, not by MySQL/InnoDB. ‡ Phantoms: hidden from read-only queries, but phantom-based write skew still happens.', head: ['Isolation level', 'Dirty write', 'Dirty read', 'Read skew', 'Lost update', 'Write skew', 'Phantom'],
        rows: [
          ['Read uncommitted', '✓', '✗', '✗', '✗', '✗', '✗'],
          ['Read committed', '✓', '✓', '✗', '✗', '✗', '✗'],
          ['Snapshot isolation (“repeatable read”)', '✓', '✓', '✓', '⚠ †', '✗', '⚠ ‡'],
          ['Serializable (2PL / SSI / serial)', '✓', '✓', '✓', '✓', '✓', '✓']
        ] },
      { t: 'table', cap: 'Decision guide: “I see anomaly X → use fix Y” (cheapest fix first)', head: ['Symptom', 'Anomaly', 'Fix'],
        rows: [
          ['Reads data that later gets rolled back', 'Dirty read', 'Read committed or stronger'],
          ['Two rows from different txns mixed (listing ↔ invoice)', 'Dirty write', 'Any real isolation level (row write locks until commit)'],
          ['Totals wrong mid-transaction; inconsistent backup or analytics scan', 'Read skew', 'Snapshot isolation (“repeatable read”) for the reading transaction'],
          ['Counter / balance / stock off under concurrency', 'Lost update', 'Atomic `UPDATE … SET x = x + 1 [WHERE x > 0]` → `SELECT … FOR UPDATE` → snapshot isolation with detection (PG) → compare-and-set. Replicated: merge/commutative types, avoid LWW'],
          ['Rule over several *existing* rows broken (0 doctors on call)', 'Write skew', 'Serializable (+ retry) → `FOR UPDATE` on the rows you read → constraint'],
          ['Check “nothing exists” then insert (room double-booked, username taken)', 'Phantom / write skew', 'Unique or exclusion constraint → serializable (+ retry) → lock a parent row → materialize conflicts'],
          ['Serializable is too slow', 'Cost of isolation', 'Short in-memory single-partition txns → serial execution. Read-heavy, low contention → SSI. Otherwise snapshot isolation + targeted locks/constraints'],
          ['Retried transaction applied twice', 'Lost commit ack', 'Idempotency key / unique request id; retry transient errors only, with backoff']
        ] },
      { t: 'table', cap: 'Same name, different meaning (check your version’s docs)', head: ['', 'Default level', '“Repeatable read” =', '“Serializable” ='],
        rows: [
          ['PostgreSQL', 'Read committed', 'Snapshot isolation (detects lost updates)', 'SSI (optimistic)'],
          ['MySQL / InnoDB', 'Repeatable read', 'Snapshot reads, no lost-update detection', '2PL with next-key locks'],
          ['Oracle', 'Read committed', '—', '⚠ Snapshot isolation (not serializable)'],
          ['SQL Server', 'Read committed', 'Shared locks held to commit', '2PL with range locks'],
          ['IBM Db2', 'Cursor stability', '✓ Serializable (2PL)', '—'],
          ['VoltDB / Redis / Datomic', '—', '—', 'Serial execution (single thread, stored procedures / Lua)']
        ] }
    ]
  },
  recall: [
    { q: 'What does “atomicity” mean in ACID, and how is it different from “atomic” in multithreaded code?', a: 'ACID atomicity means abortability: if a fault happens midway, all writes of the transaction are undone, so a retry is safe. It says nothing about concurrency; in multithreading “atomic” means no other thread can see a half-done operation, which in ACID is *isolation*.' },
    { q: 'Whose responsibility is the “C” in ACID?', a: 'The application’s. It defines the invariants and must write transactions that preserve them; the database only enforces simple ones (unique, foreign key, check) and provides A and I to help.' },
    { q: 'Explain dirty reads and dirty writes, and how read committed prevents each.', a: 'Dirty read: seeing another transaction’s uncommitted write. Dirty write: overwriting it. Read committed blocks dirty writes with row locks held until commit, and dirty reads by returning the old committed value while a write is pending.' },
    { q: 'Why don’t databases prevent dirty reads with read locks?', a: 'One long-running write transaction would force every reader of that row to wait, hurting response time across unrelated parts of the app. Serving the old committed value avoids blocking readers.' },
    { q: 'Alice has $500 in each of two accounts and sees a total of $900 during a transfer. What anomaly is this and what fixes it?', a: 'Read skew (non-repeatable read): she read one account before the transfer and the other after it. Snapshot isolation fixes it by giving the whole transaction one consistent snapshot.' },
    { q: 'State the MVCC visibility rule.', a: 'A version is visible if its creator committed before my snapshot was taken, and it is either not deleted or its deleter had not committed by then. Writes by in-progress, aborted or later-started transactions are ignored.' },
    { q: 'Two transactions both read counter = 42 and write 43. Which anomaly, and name three fixes.', a: 'A lost update. Fix with an atomic `UPDATE … SET v = v + 1`, `SELECT … FOR UPDATE`, a database that detects it (PostgreSQL repeatable read aborts the loser), or compare-and-set. MySQL/InnoDB repeatable read does not detect it.' },
    { q: 'Both on-call doctors go off call and nobody is left. What is this and why does snapshot isolation miss it?', a: 'Write skew: both read “2 on call”, then wrote different rows. There is no write–write conflict on a single row to detect. Prevent with serializable isolation, or lock the rows you read with `FOR UPDATE`.' },
    { q: 'Why can’t `SELECT … FOR UPDATE` fix a double-booked meeting room?', a: 'The check finds no rows, so there is nothing to lock, and the other transaction inserts a phantom row. You need serializable isolation (predicate/index-range locks or SSI), a constraint, or materialized lock rows.' },
    { q: 'What is “materializing conflicts” and why is it a last resort?', a: 'Pre-creating rows (e.g. one per room per 15 minutes) so a phantom becomes a lock conflict on real rows. It leaks concurrency control into the data model and is error-prone, so prefer serializable isolation or constraints.' },
    { q: 'Compare the three ways to get serializability.', a: 'Serial execution: one thread, no concurrency, needs fast in-memory transactions and is bound by one core. 2PL: pessimistic locks, safe but readers and writers block, deadlocks and bad tail latency. SSI: optimistic on snapshots, no blocking, aborts at commit if a premise went stale.' },
    { q: 'Two-phase locking vs two-phase commit: how are they related?', a: 'They aren’t. 2PL is a concurrency-control scheme (acquire locks, hold until the end, release all). 2PC is an atomic-commit protocol across nodes (Chapter 9).' },
    { q: 'How do predicate locks differ from index-range locks?', a: 'A predicate lock covers exactly the rows matching a condition, including future ones, but checking is slow. An index-range lock locks a larger index range, a safe superset that is much cheaper and is what databases actually use.' },
    { q: 'A client times out on COMMIT, retries, and the customer is charged twice. What happened?', a: 'The first commit succeeded but the acknowledgement was lost, so the retry ran the transaction again. Use an idempotency key / unique transaction id so the database dedupes the retry.' }
  ]
});
