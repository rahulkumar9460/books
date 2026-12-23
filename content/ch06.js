/* Chapter 6 — Partitioning */
DDIA.chapter({
  id: 'ch06',
  num: 6,
  title: 'Partitioning',
  tagline: 'Splitting a big dataset into pieces so many machines share the storage and the load',
  why: 'Replication copies the same data to many nodes, but it cannot help when the dataset or the write rate outgrows one machine. Partitioning (sharding) is how every large-scale database spreads data and traffic, and choosing the wrong key, scheme or index layout is one of the most expensive mistakes to fix later. This chapter gives you the vocabulary and trade-offs to design and defend a sharding strategy.',
  overview: [
    {
      t: 'flow', cols: 4, rows: 2,
      cap: 'Chapter map: pick a way to split the data, deal with indexes, keep the split balanced, and let clients find the right node.',
      nodes: [
        { id: 'need', label: 'Dataset too big\nor too busy', col: 0, row: 0.5, color: 'amber', shape: 'round' },
        { id: 'kr', label: 'Key range', sub: 'sorted, range scans', col: 1, row: 0, color: 'blue' },
        { id: 'hs', label: 'Hash of key', sub: 'even spread', col: 1, row: 1, color: 'blue' },
        { id: 'idx', label: 'Secondary\nindexes', sub: 'local vs global', col: 2, row: 0, color: 'purple' },
        { id: 'reb', label: 'Rebalancing', sub: 'add / remove nodes', col: 2, row: 1, color: 'purple' },
        { id: 'rt', label: 'Request\nrouting', sub: 'who owns key K?', col: 3, row: 0, color: 'teal' },
        { id: 'mpp', label: 'Parallel\nqueries (MPP)', sub: 'analytics', col: 3, row: 1, color: 'green' }
      ],
      edges: [
        { from: 'need', to: 'kr' },
        { from: 'need', to: 'hs' },
        { from: 'kr', to: 'idx' },
        { from: 'hs', to: 'reb' },
        { from: 'idx', to: 'rt' },
        { from: 'reb', to: 'rt' },
        { from: 'rt', to: 'mpp' }
      ]
    },
    { t: 'callout', kind: 'key', x: 'Partitioning only helps if load is spread **evenly**. Every decision in this chapter (key choice, hashing vs ranges, index layout, rebalancing) is about avoiding skew and hot spots without making queries or maintenance too expensive.' }
  ],
  topics: [
    {
      id: 'what-is-partitioning',
      title: 'What partitioning is (and what it is called)',
      tldr: 'Partitioning splits a dataset into pieces so each node stores and serves only a slice. Every record belongs to exactly one partition, and each partition acts like a small database.',
      points: [
        'Replication = the same data on many nodes. Partitioning = different data on different nodes. Big systems do both.',
        'Each record (row, document) belongs to exactly one partition.',
        'Main goal is scalability: spread data over many disks and queries over many CPUs.',
        'Queries on a single partition scale by adding nodes; cross-partition queries are much harder.',
        'Partition = shard = region = tablet = vnode = vBucket. Same idea, different vocabulary.'
      ],
      blocks: [
        { t: 'p', x: 'When a dataset outgrows one machine’s disk, or one machine can no longer keep up with the query rate, you break the data into **partitions** (also called **shards**) and spread them over several nodes. A single-key query goes to just the node that owns that key, so that node works independently and throughput grows as you add nodes.' },
        {
          t: 'flow', q: true, cols: 4.8, rows: 4,
          cap: 'One dataset, four partitions on four nodes. A single-key query is served by exactly one partition.',
          nodes: [
            { id: 'd', label: 'Whole dataset', sub: 'too big for one node', col: 0, row: 1.5, color: 'amber', shape: 'db' },
            { id: 'p1', label: 'Partition 1', sub: 'Node A', col: 2, row: 0, color: 'blue', shape: 'db' },
            { id: 'p2', label: 'Partition 2', sub: 'Node B', col: 2, row: 1, color: 'blue', shape: 'db' },
            { id: 'p3', label: 'Partition 3', sub: 'Node C', col: 2, row: 2, color: 'blue', shape: 'db' },
            { id: 'p4', label: 'Partition 4', sub: 'Node D', col: 2, row: 3, color: 'blue', shape: 'db' },
            { id: 'q', label: 'Get key K', sub: 'single-key query', col: 3.8, row: 2, color: 'teal', shape: 'round' }
          ],
          edges: [
            { from: 'd', to: 'p1' }, { from: 'd', to: 'p2' }, { from: 'd', to: 'p3' }, { from: 'd', to: 'p4' },
            { from: 'q', to: 'p3', label: 'one node only', color: 'teal', style: 'dashed' }
          ]
        },
        { t: 'callout', kind: 'key', q: true, x: 'Every record lives in **exactly one** partition, and each partition is effectively a small database of its own. That independence is what lets the cluster scale out, and also what makes cross-partition operations awkward.' },
        {
          t: 'table', q: true, head: ['Term', 'Who calls a partition that'],
          rows: [
            ['Partition', 'Kafka, DynamoDB, and this book (the most established term)'],
            ['Shard', 'MongoDB, Elasticsearch, SolrCloud'],
            ['Region', 'HBase'],
            ['Tablet', 'Bigtable'],
            ['vnode', 'Cassandra, Riak'],
            ['vBucket', 'Couchbase']
          ],
          cap: 'Same concept, many names: do not let the vocabulary confuse you when reading a system’s docs.'
        },
        {
          t: 'cards', items: [
            { title: 'Storage', x: 'Data spreads over many disks, so the dataset can be far bigger than any one machine.' },
            { title: 'Throughput', x: 'Each node handles queries for its own partitions, so query load spreads over many CPUs.' },
            { title: 'Parallel queries', x: 'Large analytical queries can be split across nodes, though this gets significantly harder.' }
          ]
        },
        { t: 'callout', kind: 'gotcha', title: 'Not a network partition', x: 'The “partitioning” here is a deliberate way to split a database. It has nothing to do with a *network partition* (netsplit), which is a fault where nodes cannot talk to each other. Chapter 8 covers that one.' },
        { t: 'callout', kind: 'real', x: 'Partitioned databases date back to Teradata and Tandem NonStop SQL in the 1980s, were rediscovered by NoSQL stores, and are standard in Hadoop-style data warehouses. Transactional and analytic systems tune them differently, but the fundamentals are the same.' }
      ]
    },
    {
      id: 'partitioning-and-replication',
      title: 'Partitioning and replication together',
      tldr: 'Each record is in one partition, but every partition is replicated on several nodes for fault tolerance. A node usually holds many partitions, leading some and following others.',
      points: [
        'Partitioning (scale) and replication (fault tolerance) are almost always combined.',
        'With leader-follower replication, each partition has its own leader on one node and followers on others.',
        'A single node can be leader for some partitions and follower for others, which spreads write load.',
        'Everything from Chapter 5 (lag, failover, consistency) applies per partition.',
        'The partitioning scheme is mostly independent of the replication scheme, so this chapter ignores replication.'
      ],
      blocks: [
        { t: 'p', x: 'Partitioning alone gives you scale but no safety: lose a node and you lose its slice of data. So every partition is also replicated. The record still belongs to exactly one partition, but that partition’s copies live on several different nodes.' },
        {
          t: 'flow', q: true, cols: 3, rows: 2,
          cap: 'Three partitions, replication factor 2, three nodes. Blue = leader replica, grey = follower replica. Every node leads one partition and follows another.',
          nodes: [
            { id: 'p1l', label: 'P1 leader', sub: 'copy on Node 2', col: 0, row: 0, color: 'blue', shape: 'db' },
            { id: 'p3f', label: 'P3 follower', sub: 'leader is on Node 3', col: 0, row: 1, color: 'gray', shape: 'db' },
            { id: 'p2l', label: 'P2 leader', sub: 'copy on Node 3', col: 1, row: 0, color: 'blue', shape: 'db' },
            { id: 'p1f', label: 'P1 follower', sub: 'leader is on Node 1', col: 1, row: 1, color: 'gray', shape: 'db' },
            { id: 'p3l', label: 'P3 leader', sub: 'copy on Node 1', col: 2, row: 0, color: 'blue', shape: 'db' },
            { id: 'p2f', label: 'P2 follower', sub: 'leader is on Node 2', col: 2, row: 1, color: 'gray', shape: 'db' }
          ],
          groups: [
            { label: 'Node 1', nodes: ['p1l', 'p3f'] },
            { label: 'Node 2', nodes: ['p2l', 'p1f'] },
            { label: 'Node 3', nodes: ['p3l', 'p2f'] }
          ],
          edges: []
        },
        { t: 'callout', kind: 'example', x: 'Node 2 dies. It was leader for P2 and follower for P1. P1 keeps going on Node 1 untouched, while a P2 follower (on Node 3) gets promoted. Each partition fails over **independently**, so one node failing never means “the whole database fails over”.' },
        {
          t: 'compare',
          left: { title: 'Why leaders are spread out', points: ['+ Write load spreads across all nodes, not just one', '+ A node failure only triggers failover for the partitions it led', '+ Each node does a mix of leading and following work'] },
          right: { title: 'What you still must handle', points: ['- Replication lag, failover and consistency, per partition', '- Replicas of a partition must never share a failure domain', '- Cross-partition operations still have no single leader'] }
        },
        { t: 'callout', kind: 'real', x: 'Kafka places each topic partition’s leader on one broker with follower replicas on others. MongoDB runs a replica set per shard. Cassandra replicates each token range onto several nodes (leaderless, but the same partition + replica idea).' },
        { t: 'callout', kind: 'interview', x: 'When you say “I’ll shard by user ID”, add “and each shard is replicated”, and mention that leaders are distributed across nodes. It shows you are thinking about both scale and availability.' }
      ]
    },
    {
      id: 'goal-skew-hot-spots',
      title: 'The goal: even spread (skew and hot spots)',
      tldr: 'The point of partitioning is to give every node a fair share of data and traffic. Uneven spread is called skew, and a partition with outsized load is a hot spot that caps the whole cluster.',
      points: [
        'Ideal: 10 nodes handle 10x the data and 10x the throughput of one.',
        'Skew = some partitions hold more data or take more queries than others.',
        'Hot spot = the overloaded partition. Extreme case: 9 of 10 nodes idle, one node is the bottleneck.',
        'Random placement spreads evenly but you can no longer find a record without asking every node.',
        'So we want a deterministic rule from key to partition that is also fair.'
      ],
      blocks: [
        { t: 'p', x: 'Say you have a big pile of records and need to decide which node stores which. If every node takes a fair share, 10 nodes can in theory hold ten times the data and serve ten times the throughput. Any unfairness eats into that promise.' },
        {
          t: 'bars', q: true, unit: '%', max: 100,
          items: [
            { label: 'Node 1', value: 82, color: 'red', text: '82% (hot spot)' },
            { label: 'Node 2', value: 6, color: 'gray', text: '6%' },
            { label: 'Node 3', value: 6, color: 'gray', text: '6%' },
            { label: 'Node 4', value: 6, color: 'gray', text: '6%' }
          ],
          cap: 'Skewed load: Node 1 saturates while three nodes sit idle. Adding a fifth node would not help.'
        },
        { t: 'callout', kind: 'key', q: true, x: 'A partitioned system is only as fast as its **busiest partition**. Skew turns “scale out” back into “scale up one node”.' },
        {
          t: 'compare',
          left: { title: 'Assign records randomly', points: ['+ Data spreads very evenly', '- To read item X you have no idea which node has it', '- So every read must query all nodes'] },
          right: { title: 'Assign by a rule on the key', points: ['+ Reads go straight to the owning node', '+ Rule can be designed to avoid skew', '- A bad key or rule creates hot spots'] }
        },
        { t: 'callout', kind: 'example', x: 'A paper encyclopedia is the classic mental model: titles are sorted, volumes hold ranges of titles, and you grab one book off the shelf. The next two topics are the two main rules databases use to do exactly this: by key range and by hash of the key.' },
        { t: 'callout', kind: 'interview', x: 'In any sharding discussion, name the shard key and immediately say how it is distributed. “Sharding by country” is a classic trap: a few countries hold most of the users, so you get skew by construction.' }
      ]
    },
    {
      id: 'partitioning-by-key-range',
      title: 'Partitioning by key range',
      tldr: 'Give each partition a contiguous slice of the sorted key space, like encyclopedia volumes. Range scans are cheap, but keys that arrive in order (timestamps) pile all writes onto one partition.',
      points: [
        'Each partition owns keys from some minimum to some maximum; know the boundaries and you know where any key lives.',
        'Boundaries adapt to the data, not to the alphabet: a volume for T–Z can be as small as A–B. Chosen manually or automatically.',
        'Keys stay sorted inside a partition, so range scans and “fetch everything for this prefix” are efficient.',
        'Downside: access patterns on adjacent keys create hot spots, such as all writes going to “today’s” partition.',
        'Fix: put something other than the timestamp first in the key (e.g. sensor name), at the cost of one range query per sensor.'
      ],
      blocks: [
        { t: 'p', x: 'Key-range partitioning assigns a continuous range of keys, from some minimum to some maximum, to each partition. Because ranges are ordered, a client that knows the boundaries can send a request straight to the right node. The boundaries are not evenly spaced: they are chosen so each partition ends up with a similar amount of **data**, even if that means volume 1 covers “A–B” and the last one covers “T–Z”.' },
        { t: 'p', x: 'Inside each partition the keys are kept sorted (think SSTables / LSM-trees from Chapter 3). That makes range scans easy and lets you use the key as a concatenated index, so one query can fetch several related records.' },
        { t: 'callout', kind: 'example', title: 'Sensor network', x: 'Key = `year-month-day-hour-minute-second`, one partition per day. “Give me all readings for March” is a cheap range scan over a few partitions. But sensors write measurements **as they happen**, so every write lands in today’s partition while all older partitions sit idle.' },
        {
          t: 'tabs', q: true,
          tabs: [
            {
              label: 'Key = timestamp (hot spot)',
              blocks: [
                {
                  t: 'flow', cols: 3.2, rows: 4,
                  cap: 'Writes arrive in time order, so the newest partition takes 100% of the write load.',
                  nodes: [
                    { id: 's', label: 'Sensors', sub: 'writing right now', col: 0, row: 1.5, color: 'teal', shape: 'round' },
                    { id: 'd1', label: 'Mon 12-18', sub: 'old data', col: 2, row: 0, color: 'gray', shape: 'db' },
                    { id: 'd2', label: 'Tue 12-19', sub: 'old data', col: 2, row: 1, color: 'gray', shape: 'db' },
                    { id: 'd3', label: 'Wed 12-20', sub: 'today: ALL writes', col: 2, row: 2, color: 'red', shape: 'db' },
                    { id: 'd4', label: 'Thu 12-21', sub: 'empty so far', col: 2, row: 3, color: 'gray', shape: 'db' }
                  ],
                  edges: [{ from: 's', to: 'd3', label: 'every write', color: 'red' }]
                }
              ]
            },
            {
              label: 'Key = sensor + timestamp (spread)',
              blocks: [
                {
                  t: 'flow', cols: 3.2, rows: 3,
                  cap: 'Partition first by sensor name, then by time inside: concurrent writers hit different partitions.',
                  nodes: [
                    { id: 'a', label: 'sensor-A', col: 0, row: 0, color: 'teal', shape: 'round' },
                    { id: 'k', label: 'sensor-K', col: 0, row: 1, color: 'teal', shape: 'round' },
                    { id: 't', label: 'sensor-T', col: 0, row: 2, color: 'teal', shape: 'round' },
                    { id: 'p1', label: 'sensors A–H', sub: 'sorted by time inside', col: 2, row: 0, color: 'green', shape: 'db' },
                    { id: 'p2', label: 'sensors I–P', sub: 'sorted by time inside', col: 2, row: 1, color: 'green', shape: 'db' },
                    { id: 'p3', label: 'sensors Q–Z', sub: 'sorted by time inside', col: 2, row: 2, color: 'green', shape: 'db' }
                  ],
                  edges: [
                    { from: 'a', to: 'p1', label: 'writes' },
                    { from: 'k', to: 'p2', label: 'writes' },
                    { from: 't', to: 'p3', label: 'writes' }
                  ]
                }
              ]
            }
          ]
        },
        {
          t: 'table', head: ['Key design', 'Example key', 'Effect on writes'],
          rows: [
            ['Timestamp first', '2024-03-05-10-15-00', '✗ All current writes go to one range'],
            ['Sensor first, then time', 'sensor-17:2024-03-05-10-15-00', '✓ Writes spread across many ranges']
          ]
        },
        { t: 'callout', kind: 'warn', x: 'The fix has a price: to fetch many sensors for one time window you now need a **separate range query per sensor**. You trade scan convenience for write spread. This is the core tension of key-range partitioning.' },
        {
          t: 'compare',
          left: { title: 'Strengths', points: ['+ Efficient range scans on the key', '+ Sorted order inside partitions', '+ Boundaries follow the data distribution'] },
          right: { title: 'Weaknesses', points: ['- Hot spots when writes follow key order', '- Boundaries must be picked or auto-split well', '- Poor key choice is hard to undo later'] }
        },
        { t: 'callout', kind: 'real', x: 'Bigtable, HBase and RethinkDB use key ranges (HBase calls them regions), as did MongoDB before 2.4. In HBase and Bigtable, monotonically increasing row keys (timestamps, auto-increment IDs) are a well-known cause of “hotspotting”, usually avoided by prefixing or salting the key.' }
      ]
    },
    {
      id: 'partitioning-by-hash',
      title: 'Partitioning by hash of key',
      tldr: 'Hash each key and give every partition a range of hash values. Load spreads evenly and sequential keys stop being a problem, but neighbouring keys scatter and range queries must hit every partition.',
      points: [
        'A good hash turns skewed, similar-looking keys into uniformly distributed numbers. It need not be cryptographic (MD5, Murmur, FNV).',
        'Do not use a language’s built-in hashCode: it may differ between processes, which would corrupt placement.',
        'Partitions own ranges of hash values, not ranges of keys, so sort order is lost.',
        'Range queries on the key must be sent to all partitions (or are simply unsupported: Riak, Couchbase, Voldemort).',
        'Compound keys compromise: hash only the first column to pick the partition, sort by the rest inside it (Cassandra).'
      ],
      blocks: [
        { t: 'p', x: 'Because of the skew and hot-spot risk with key ranges, many datastores run the key through a **hash function** first. Even very similar keys such as `user:1001` and `user:1002` get wildly different hashes, so they land on different partitions. Each partition then owns a contiguous range of hash values, and a key belongs to whichever partition’s range its hash falls into.' },
        {
          t: 'flow', q: true, cols: 3.4, rows: 3,
          cap: 'Consecutive keys get unrelated hashes and scatter across partitions. Great for balance, fatal for range scans.',
          nodes: [
            { id: 'k1', label: 'user:1001', sub: 'hash = 0x1A…', col: 0, row: 0, color: 'teal', shape: 'round' },
            { id: 'k2', label: 'user:1002', sub: 'hash = 0xE3…', col: 0, row: 1, color: 'teal', shape: 'round' },
            { id: 'k3', label: 'user:1003', sub: 'hash = 0x77…', col: 0, row: 2, color: 'teal', shape: 'round' },
            { id: 'p0', label: 'Partition 0', sub: 'hashes 0x00–0x55', col: 2.2, row: 0, color: 'blue', shape: 'db' },
            { id: 'p1', label: 'Partition 1', sub: 'hashes 0x56–0xAA', col: 2.2, row: 1, color: 'blue', shape: 'db' },
            { id: 'p2', label: 'Partition 2', sub: 'hashes 0xAB–0xFF', col: 2.2, row: 2, color: 'blue', shape: 'db' }
          ],
          edges: [
            { from: 'k1', to: 'p0', color: 'blue' },
            { from: 'k2', to: 'p2', color: 'blue' },
            { from: 'k3', to: 'p1', color: 'blue' }
          ]
        },
        {
          t: 'table', q: true, head: ['', 'Key range', 'Hash of key'],
          rows: [
            ['A partition owns', 'A range of keys', 'A range of hash values'],
            ['Neighbouring keys', '✓ Same partition, sorted', '✗ Scattered everywhere'],
            ['Range scan on the key', '✓ One or a few partitions', '✗ Ask all partitions'],
            ['Sequential keys (timestamps, auto-IDs)', '✗ Hot spot on newest partition', '✓ Spread evenly'],
            ['Partition boundaries', 'Follow the data; split when too big', 'Even slices of the hash space'],
            ['Typical systems', 'Bigtable, HBase, RethinkDB', 'Cassandra, MongoDB (hashed), Riak, Couchbase, Voldemort, DynamoDB']
          ],
          cap: 'The central trade-off of the chapter: ordering vs even distribution.'
        },
        { t: 'widget', name: 'partition-strategies', q: true, cap: 'Try: insert time-ordered keys under key-range, then switch to hash. Then run the range scan “J to M” in both modes.' },
        { t: 'h', x: 'The compromise: compound keys' },
        { t: 'p', x: 'You can get some of both. Declare a key with several columns, hash only the **first** part to choose the partition, and use the remaining columns as a sorted, concatenated index *inside* that partition. You cannot range-scan the first column, but with a fixed first column you can range-scan the rest efficiently.' },
        { t: 'code', lang: 'sql', cap: 'Cassandra-style compound key: user_id is hashed, ts orders rows within the partition', x: 'CREATE TABLE updates (\n  user_id bigint,\n  ts      timestamp,\n  body    text,\n  PRIMARY KEY ((user_id), ts)\n);\n\n-- one partition, efficient range scan, already sorted by time\nSELECT * FROM updates\nWHERE user_id = 123 AND ts > \'2024-03-01\' AND ts < \'2024-04-01\';' },
        { t: 'callout', kind: 'example', x: 'On a social site, `(user_id, update_timestamp)` stores each user’s posts together and in time order. Different users sit on different partitions (balance), but “user 123’s posts from last week” is one cheap sequential read (locality).' },
        { t: 'callout', kind: 'gotcha', x: 'Java’s `Object.hashCode()` and Ruby’s `Object#hash` can return different values for the same key in different processes. Use a stable, well-specified hash (Murmur, MD5, FNV, xxHash) for partitioning, or the same key will map to different partitions depending on who computed it.' },
        {
          t: 'details', title: 'Go deeper: the “consistent hashing” confusion',
          blocks: [
            { t: 'p', x: 'Consistent hashing (Karger et al.) spreads load across a global fleet of caches such as a CDN using randomly chosen partition boundaries, so no central coordination is needed. “Consistent” here has nothing to do with replica consistency (Chapter 5) or ACID consistency (Chapter 7): it describes how little data moves when nodes change.' },
            { t: 'p', x: 'For databases that approach works poorly, so it is rarely used as such, even though some docs still use the term (often inaccurately). Safer wording: say **hash partitioning**.' }
          ]
        },
        { t: 'callout', kind: 'real', x: 'MongoDB with hashed sharding sends any range query on the shard key to all shards. Cassandra’s compound primary key (partition key + clustering columns) is the textbook compromise. DynamoDB’s partition key + sort key works the same way.' }
      ]
    },
    {
      id: 'skewed-workloads-hot-keys',
      title: 'Skewed workloads and relieving hot spots',
      tldr: 'Hashing cannot fix one extremely hot key: all its traffic still hits one partition. Most databases will not compensate, so the application splits the key (random suffix) and pays with fan-out reads.',
      points: [
        'Hashing balances different keys, not repeated traffic on the same key.',
        'Typical cause: a celebrity user or a viral post attracting millions of writes/comments on one ID.',
        'Standard fix: append a random number to the hot key, e.g. two digits = 100 keys on different partitions.',
        'Cost: every read must fetch all 100 keys and merge them.',
        'Only split the few hot keys, and keep a record of which ones, otherwise you add overhead to everything.'
      ],
      blocks: [
        { t: 'p', x: 'Hash partitioning spreads *different* keys evenly. It cannot help when the load is on a *single* key, because the same key always hashes to the same value. On a social network, a celebrity doing something notable can cause a storm of writes to one key (their user ID, or the ID of the post everyone is commenting on).' },
        { t: 'callout', kind: 'key', q: true, x: 'Hashing hides skew between keys, not skew **within** one key. A hot key is a hot partition, whatever the hash function.' },
        {
          t: 'flow', q: true, cols: 4, rows: 4,
          cap: 'Hot-key splitting: a random suffix spreads writes over many partitions; a read has to gather from all of them.',
          nodes: [
            { id: 'w', label: 'Writers', sub: 'millions of fans', col: 0, row: 1.5, color: 'teal', shape: 'round' },
            { id: 'sx', label: 'key + random\nsuffix 00–99', sub: 'post:9001#37', col: 1.1, row: 1.5, color: 'blue' },
            { id: 'p1', label: 'Partition 1', sub: 'post:9001#04 …', col: 2.4, row: 0, color: 'gray', shape: 'db' },
            { id: 'p2', label: 'Partition 2', sub: 'post:9001#37 …', col: 2.4, row: 1, color: 'gray', shape: 'db' },
            { id: 'p3', label: 'Partition 3', sub: 'post:9001#61 …', col: 2.4, row: 2, color: 'gray', shape: 'db' },
            { id: 'p4', label: 'Partition 4', sub: 'post:9001#88 …', col: 2.4, row: 3, color: 'gray', shape: 'db' },
            { id: 'r', label: 'Reader', sub: 'merges 100 keys', col: 3.6, row: 1.5, color: 'green', shape: 'round' }
          ],
          edges: [
            { from: 'w', to: 'sx' },
            { from: 'sx', to: 'p1', color: 'blue' }, { from: 'sx', to: 'p2', color: 'blue' },
            { from: 'sx', to: 'p3', color: 'blue' }, { from: 'sx', to: 'p4', color: 'blue' },
            { from: 'p1', to: 'r', color: 'green', style: 'dashed' }, { from: 'p2', to: 'r', color: 'green', style: 'dashed' },
            { from: 'p3', to: 'r', color: 'green', style: 'dashed' }, { from: 'p4', to: 'r', color: 'green', style: 'dashed' }
          ]
        },
        { t: 'code', lang: 'python', cap: 'Application-level hot-key splitting', x: 'SPLITS = 100            # two-digit suffix\nhot_keys = {"post:9001"}  # only the few keys known to be hot\n\ndef write(key, event):\n    if key in hot_keys:\n        key = f"{key}#{random.randrange(SPLITS):02d}"   # spread the writes\n    put(key, event)\n\ndef read(key):\n    if key in hot_keys:\n        return merge(get(f"{key}#{i:02d}") for i in range(SPLITS))  # 100 reads\n    return get(key)' },
        { t: 'widget', name: 'partition-strategies', q: true, cap: 'Try: switch to Hash of key, tick “Celebrity key” to see one partition overload, then tick “Salt the hot key” and watch the load spread.' },
        {
          t: 'compare',
          left: { title: 'Without splitting', points: ['+ One key, one read, simple', '- All traffic for the key hits one partition', '- Hot partition throttles or falls over'] },
          right: { title: 'With random suffix', points: ['+ Writes spread across ~100 partitions', '- Reads fan out and merge 100 keys', '- Need bookkeeping: which keys are split?'] }
        },
        { t: 'callout', kind: 'warn', x: 'Do not apply the suffix to every key. For the vast majority of keys with modest traffic it is pure overhead (100x more reads). Track the small set of hot keys, and keep that list consistent across all writers and readers.' },
        { t: 'callout', kind: 'real', x: 'DynamoDB’s docs call this pattern **write sharding** (append a random or calculated suffix to the partition key). Today most systems do not detect hot keys and compensate automatically, so the responsibility sits with the application.' },
        { t: 'callout', kind: 'interview', x: 'For “design Twitter/Instagram likes or comments at scale”: sharding by post ID is fine until one post goes viral. Say you would detect hot keys, spread their writes over N sub-keys or counters, aggregate on read (or asynchronously), and cache the merged result.' }
      ]
    },
    {
      id: 'secondary-indexes-problem',
      title: 'Secondary indexes: why they do not fit partitions',
      tldr: 'A primary key tells you the partition. A secondary index (“all red cars”) matches records scattered over every partition. There are two designs: a local index per partition, or a global index partitioned by term.',
      points: [
        'Key-value access by primary key routes cleanly; “find all records where X = value” does not.',
        'A secondary index finds all occurrences of a value: all actions by user 123, all articles containing “hogwash”, all red cars.',
        'Core to relational and document databases, and the whole point of Solr and Elasticsearch; some key-value stores (HBase, Voldemort) skip them for complexity.',
        'Option 1: document-partitioned (local) index. Option 2: term-partitioned (global) index.',
        'It is a read-cost vs write-cost trade-off: scatter on reads or scatter on writes.'
      ],
      blocks: [
        { t: 'p', x: 'Everything so far assumed you always look records up by primary key, so the key alone decides the partition. A **secondary index** breaks that: it does not identify one record, it is a way of searching for every record with a given value. Those matching records have no reason to live on the same partition, and the index itself has to be stored and partitioned somewhere.' },
        {
          t: 'flow', q: true, cols: 4, rows: 2,
          cap: 'The two designs shift the cost: local indexes make writes cheap and reads wide, global indexes do the opposite.',
          nodes: [
            { id: 'q', label: 'Find all\ncolor = red', col: 0, row: 0.5, color: 'amber', shape: 'round' },
            { id: 'loc', label: 'Local index', sub: 'by document', col: 1.2, row: 0, color: 'blue' },
            { id: 'glo', label: 'Global index', sub: 'by term', col: 1.2, row: 1, color: 'purple' },
            { id: 'lr', label: 'Read: scatter/gather\nWrite: 1 partition', col: 2.8, row: 0, color: 'blue', w: 170 },
            { id: 'gr', label: 'Read: 1 index partition\nWrite: several partitions', col: 2.8, row: 1, color: 'purple', w: 170 }
          ],
          edges: [
            { from: 'q', to: 'loc' }, { from: 'q', to: 'glo' },
            { from: 'loc', to: 'lr' }, { from: 'glo', to: 'gr' }
          ]
        },
        { t: 'callout', kind: 'example', title: 'Running example: used-car marketplace', x: 'Each listing has a unique document ID, and the table is partitioned by that ID (say IDs 0–299, 300–599, 600–899). Users filter by `color` and `make`, so you declare secondary indexes on both. The database then maintains them automatically: adding a red car adds its ID to the index entry `color:red`.' },
        { t: 'callout', kind: 'real', x: 'Secondary indexes are bread and butter in relational and document databases, and the raison d’etre of Solr and Elasticsearch. HBase and Voldemort long avoided them; Riak added them because they are so useful for modelling.' },
        { t: 'callout', kind: 'gotcha', x: 'On a pure key-value store you might build your own index (a second mapping from value to IDs) in application code. Beware: races and half-failed writes make it very easy for the index and the data to drift apart. You need transactions or careful repair logic (see Chapter 7).' }
      ]
    },
    {
      id: 'index-by-document',
      title: 'Secondary indexes by document (local indexes)',
      tldr: 'Each partition indexes only its own documents. Writes touch one partition, but a query on a secondary field must be sent to every partition and merged (scatter/gather), which is slow at the tail.',
      points: [
        'Each partition maintains a self-contained index covering only the documents it stores.',
        'Writes are simple and fast: only the partition holding that document ID is involved.',
        'Reads by the indexed value must scatter to all partitions and gather results.',
        'Scatter/gather suffers tail-latency amplification: the slowest partition sets your latency.',
        'Used by MongoDB, Cassandra, Elasticsearch, SolrCloud, Riak and VoltDB.'
      ],
      blocks: [
        { t: 'p', x: 'In a **document-partitioned** (a.k.a. **local**) index, every partition keeps its own secondary indexes covering only its own documents. The partition does not know or care what other partitions hold. Adding, updating or deleting a car only requires dealing with the one partition that owns that car’s ID.' },
        {
          t: 'flow', q: true, cols: 4, rows: 3,
          cap: 'Query color = red: every partition may hold matches, so the coordinator asks all of them and merges the answers.',
          nodes: [
            { id: 'c', label: 'Client', sub: 'color = red', col: 0, row: 1, color: 'teal', shape: 'round' },
            { id: 'co', label: 'Coordinator', sub: 'scatter + merge', col: 1.1, row: 1, color: 'blue' },
            { id: 'p0', label: 'P0 · ids 0–299', sub: 'local index: red', col: 2.8, row: 0, color: 'gray', shape: 'db' },
            { id: 'p1', label: 'P1 · ids 300–599', sub: 'local index: red', col: 2.8, row: 1, color: 'gray', shape: 'db' },
            { id: 'p2', label: 'P2 · ids 600–899', sub: 'local index: red', col: 2.8, row: 2, color: 'gray', shape: 'db' }
          ],
          edges: [
            { from: 'c', to: 'co' },
            { from: 'co', to: 'p0', both: true, label: 'red: 191', color: 'blue' },
            { from: 'co', to: 'p1', both: true, label: 'red: 306', color: 'blue' },
            { from: 'co', to: 'p2', both: true, label: 'red: 712, 768', color: 'blue' }
          ]
        },
        { t: 'p', x: 'Red cars appear in every partition, so there is no shortcut: unless you did something special with the IDs, a search for red cars has to query **all** partitions in parallel and combine the results. This is called **scatter/gather**.' },
        { t: 'widget', name: 'secondary-index', q: true, cap: 'Try: choose the local index, run “Query colour = red” and count the partitions touched, then insert a red car and count again.' },
        {
          t: 'compare',
          left: { title: 'Good', points: ['+ Writes touch a single partition', '+ Index is always in step with the document', '+ No cross-partition coordination on writes'] },
          right: { title: 'Bad', points: ['- Every secondary-index read hits all partitions', '- Tail latency: slowest partition wins', '- Read cost grows with partition count'] }
        },
        { t: 'callout', kind: 'warn', title: 'Tail latency amplification', x: 'Even when queried in parallel, the response time is the **slowest** of N partitions. With many partitions the chance that at least one is slow (GC pause, compaction, busy disk) goes up, so p99 latency of scatter/gather gets worse as you add partitions.' },
        { t: 'callout', kind: 'tip', x: 'Vendors recommend choosing the partitioning scheme so that the common secondary-index queries are answered by a **single partition** (for example, partition by tenant ID and filter within a tenant). That is not always possible, especially when one query filters by several indexes at once, like color and make.' },
        { t: 'callout', kind: 'interview', x: 'If a design needs search plus filters across a sharded store, say: “local indexes scatter/gather on reads, so I will route by the most selective filter, such as tenant or user, when I can, and accept scatter/gather for the rest.”' }
      ]
    },
    {
      id: 'index-by-term',
      title: 'Secondary indexes by term (global indexes)',
      tldr: 'Build one global index over all documents and partition the index itself by term. Reads hit one index partition, but each write may update several index partitions, so global indexes are often updated asynchronously.',
      points: [
        'A global index covers data from all partitions, but is itself partitioned (by term, or by hash of term).',
        'Reads are efficient: go straight to the index partition that owns the term, no scatter/gather.',
        'Writes are slower and more complex: one document can touch several index partitions on different nodes.',
        'Keeping it perfectly in sync needs a distributed transaction, so updates are often asynchronous (reads may lag).',
        'Partition by the term itself for range scans (e.g. price); by hash of the term for even load.'
      ],
      blocks: [
        { t: 'p', x: 'Instead of each partition indexing its own data, build a **global index** that covers all partitions. It cannot live on a single node (that node would become the bottleneck and defeat the whole point), so the index is partitioned too, but **differently** from the data. A term such as `color:red` decides which index partition holds the entry, hence **term-partitioned**.' },
        {
          t: 'tabs', q: true,
          tabs: [
            {
              label: 'Read: color = red',
              blocks: [
                {
                  t: 'flow', cols: 4.6, rows: 3,
                  cap: 'A read asks one index partition for the IDs, then fetches the documents by ID. No scatter/gather over the whole dataset.',
                  nodes: [
                    { id: 'c', label: 'Client', sub: 'color = red', col: 0, row: 1, color: 'teal', shape: 'round' },
                    { id: 'i1', label: 'Index partition 1', sub: 'colors a–r', col: 2, row: 0, color: 'purple', shape: 'db' },
                    { id: 'i2', label: 'Index partition 2', sub: 'colors s–z (not asked)', col: 2, row: 2, color: 'gray', shape: 'db' },
                    { id: 'd', label: 'Documents', sub: 'point lookups by ID', col: 3.6, row: 1, color: 'blue', shape: 'db' }
                  ],
                  edges: [
                    { from: 'c', to: 'i1', label: '1. color:red?', sides: ['t', 'l'] },
                    { from: 'i1', to: 'c', label: '2. IDs 191, 306…', style: 'dashed', color: 'purple', sides: ['b', 'r'] },
                    { from: 'c', to: 'd', label: '3. fetch by ID', color: 'blue' }
                  ]
                }
              ]
            },
            {
              label: 'Write: new red Audi',
              blocks: [
                {
                  t: 'flow', cols: 4, rows: 3,
                  cap: 'One document write fans out: the document’s own partition plus one index partition per indexed term (often on different nodes).',
                  nodes: [
                    { id: 'w', label: 'Insert car 450', sub: 'red Audi', col: 0, row: 1, color: 'teal', shape: 'round' },
                    { id: 'dp', label: 'Doc partition P1', sub: 'ids 300–599', col: 1.5, row: 1, color: 'blue', shape: 'db' },
                    { id: 'ic', label: 'Index: color', sub: 'a–r gets “red”', col: 3, row: 0, color: 'purple', shape: 'db' },
                    { id: 'im', label: 'Index: make', sub: 'a–f gets “audi”', col: 3, row: 2, color: 'purple', shape: 'db' }
                  ],
                  edges: [
                    { from: 'w', to: 'dp', label: 'write doc' },
                    { from: 'dp', to: 'ic', label: 'add color:red', color: 'amber', style: 'dashed' },
                    { from: 'dp', to: 'im', label: 'add make:audi', color: 'amber', style: 'dashed' }
                  ]
                }
              ]
            }
          ]
        },
        { t: 'widget', name: 'secondary-index', q: true, cap: 'Try: switch to the global (term-partitioned) index. Compare partitions touched for the red-car query with how many a single insert now touches.' },
        {
          t: 'table', q: true, head: ['', 'By document (local)', 'By term (global)'],
          rows: [
            ['Where the index lives', 'In each partition, covers only its own documents', 'Separate index partitions, split by term'],
            ['Read by secondary value', '✗ Scatter/gather across all partitions', '✓ One index partition (+ ID lookups)'],
            ['Write a document', '✓ One partition', '✗ Doc partition + each affected index partition'],
            ['Index freshness', '✓ Updated with the document', '⚠ Often asynchronous, may lag'],
            ['Tail latency on reads', '✗ Slowest of all partitions', '✓ Fewer partitions involved'],
            ['Used by', 'MongoDB, Cassandra, Elasticsearch, SolrCloud, VoltDB', 'DynamoDB global secondary indexes, Riak search, Oracle global indexes']
          ],
          cap: 'Read-optimised vs write-optimised. Pick based on whether your workload is read-heavy on secondary fields.'
        },
        { t: 'callout', kind: 'gotcha', title: 'Eventual consistency of the index', x: 'Keeping a global index in perfect sync with the data needs a distributed transaction across all affected partitions, which many databases do not support. In practice the index is updated **asynchronously**: read it right after a write and your change may not show yet. DynamoDB says its GSIs normally update within a fraction of a second but can lag longer during infrastructure faults.' },
        { t: 'callout', kind: 'note', x: 'The word *term* comes from full-text search, where the terms are all the words that occur in documents. A full-text index is just a secondary index where each word is a term. Chapter 12 returns to how term-partitioned indexes are maintained.' },
        { t: 'callout', kind: 'interview', x: 'Mention that a DynamoDB-style GSI means “query by a different key” is a single-partition read but eventually consistent. If the product needs “after I post, I immediately see it in my filtered list”, a global index needs a read-your-writes workaround.' }
      ]
    },
    {
      id: 'rebalancing-hash-mod-n',
      title: 'Rebalancing: the goal, and why hash mod N is a trap',
      tldr: 'Rebalancing moves load between nodes when the cluster changes. It must keep load fair, stay online and move as little data as possible. Assigning keys with hash mod N fails the last test: changing N moves almost every key.',
      points: [
        'Why rebalance: more throughput (add CPUs), more data (add disks/RAM), or a node failed and others take over.',
        'Three requirements: fair load afterwards, keep serving reads/writes during the move, move no more data than necessary.',
        'hash(key) mod N looks easy, but when N goes from 10 to 11 about 10/11 of all keys change node.',
        'Fix: separate “key → partition” (never changes) from “partition → node” (changes on rebalancing).',
        'Moving data is expensive in network and disk I/O, so unnecessary moves are costly.'
      ],
      blocks: [
        { t: 'p', x: 'Clusters change over time: query throughput grows and you add CPUs, the dataset grows and you add disks and RAM, or a machine fails and others must take over its job. All of these call for moving data and requests between nodes. That is **rebalancing**. Whatever the scheme, we expect three things from it:' },
        { t: 'ol', items: ['**Fair afterwards:** storage, reads and writes are shared evenly among nodes.', '**Online:** the database keeps accepting reads and writes while data moves.', '**Minimal movement:** no more data moves than necessary, to keep it fast and keep network/disk I/O low.'] },
        { t: 'h', x: 'The naive approach: hash mod N' },
        { t: 'p', x: 'Why not just take `hash(key) mod N`, where N is the number of nodes? It is easy, but it ties every key’s location to the node count. Change N and the arithmetic changes for nearly every key, so the cluster shuffles most of its data over the network.' },
        {
          t: 'flow', q: true, cols: 4.6, rows: 1,
          cap: 'The same key (hash 123456) lands on a different node every time the cluster grows by one: 123456 mod 10 = 6, mod 11 = 3, mod 12 = 0.',
          nodes: [
            { id: 'k', label: 'key with\nhash = 123456', col: 0, row: 0, color: 'teal', shape: 'round' },
            { id: 'n10', label: 'N = 10 nodes', sub: 'key → node 6', col: 1.2, row: 0, color: 'blue' },
            { id: 'n11', label: 'N = 11 nodes', sub: 'key → node 3', col: 2.4, row: 0, color: 'amber' },
            { id: 'n12', label: 'N = 12 nodes', sub: 'key → node 0', col: 3.6, row: 0, color: 'red' }
          ],
          edges: [
            { from: 'k', to: 'n10' },
            { from: 'n10', to: 'n11', label: '+1 node' },
            { from: 'n11', to: 'n12', label: '+1 node' }
          ]
        },
        {
          t: 'bars', q: true, unit: '% of keys moved', max: 100,
          items: [
            { label: 'hash mod N (10 → 11)', value: 91, color: 'red', text: '≈ 91%' },
            { label: 'Fixed partitions (10 → 11)', value: 9, color: 'green', text: '≈ 9%' }
          ],
          cap: 'Going from 10 to 11 nodes, mod N relocates about N/(N+1) of keys. The ideal is just what the new node needs: about 1/(N+1).'
        },
        { t: 'callout', kind: 'key', q: true, x: 'Never derive a key’s **node** directly from the node count. Map keys to a **large, stable set of partitions** first, and then map partitions to nodes. Rebalancing then only edits the second mapping.' },
        { t: 'callout', kind: 'warn', x: 'Rebalancing is expensive: it reroutes requests and copies lots of data while the cluster is also serving live traffic. Excess movement can saturate the network and disks and hurt the very requests you are trying to protect.' },
        { t: 'callout', kind: 'interview', x: 'A common interview trap: “shard = hash(user_id) % num_servers”. Point out the resharding storm when num_servers changes, then propose many fixed logical partitions mapped onto servers (or consistent/range-based assignment).' }
      ]
    },
    {
      id: 'fixed-number-of-partitions',
      title: 'Rebalancing: fixed number of partitions',
      tldr: 'Create many more partitions than nodes up front and spread them over the nodes. A new node steals whole partitions from the others; keys never change partition, only the partition-to-node assignment changes.',
      points: [
        'E.g. 10 nodes with 1,000 partitions, about 100 per node, decided when the database is created.',
        'New node joins: it steals a few partitions from every existing node until load is fair again. Node leaves: reverse.',
        'Only whole partitions move; the key → partition mapping is untouched. Old assignment serves traffic until the copy finishes.',
        'Can give bigger machines more partitions to match hardware.',
        'Hard part: the partition count is the ceiling on node count, and its size grows with the dataset, so it is hard to pick when data volume varies.'
      ],
      blocks: [
        { t: 'p', x: 'The simple fix for hash mod N: create many more partitions than there are nodes, and give each node several. If a node is added, it **steals** a few partitions from every existing node. If a node is removed, the same happens in reverse.' },
        {
          t: 'flow', q: true, cols: 4, rows: 3,
          cap: 'Adding Node D to 12 partitions on 3 nodes: D steals one partition from each node. Four nodes end up with 3 partitions each, and no key changes partition.',
          nodes: [
            { id: 'a', label: 'Node A', sub: 'P1 P2 P3 P4', col: 0, row: 0, color: 'blue' },
            { id: 'b', label: 'Node B', sub: 'P5 P6 P7 P8', col: 0, row: 1, color: 'blue' },
            { id: 'c', label: 'Node C', sub: 'P9 P10 P11 P12', col: 0, row: 2, color: 'blue' },
            { id: 'd', label: 'Node D (new)', sub: 'starts empty', col: 2.6, row: 1, color: 'green' }
          ],
          edges: [
            { from: 'a', to: 'd', label: 'steals P4', color: 'green', style: 'dashed' },
            { from: 'b', to: 'd', label: 'steals P8', color: 'green', style: 'dashed' },
            { from: 'c', to: 'd', label: 'steals P12', color: 'green', style: 'dashed' }
          ]
        },
        { t: 'widget', name: 'rebalance', q: true, cap: 'Try: add a node under “hash mod N”, read the moved-keys counter, then switch to fixed partitions and add the same node again.' },
        { t: 'p', x: 'The transfer is not instant, because moving a large partition over the network takes time. During that time the **old** assignment keeps handling reads and writes, and ownership flips only when the copy is done.' },
        {
          t: 'cards', items: [
            { title: 'Too few / too big', x: 'Rebalancing and recovery from a failed node are slow and costly, and the number of partitions caps how many nodes you can ever use.' },
            { title: 'Too many / too small', x: 'Each partition carries management overhead (metadata, files, replication state), so a huge count is counter-productive.' },
            { title: 'Just right', x: 'Neither too big nor too small, which is hard to hit when the dataset starts small and may grow a lot, because partition size scales with total data.' }
          ]
        },
        { t: 'callout', kind: 'tip', x: 'Because assignment is just a table of partition → node, you can weight it: give more partitions to more powerful machines so they take a larger share of the load.' },
        { t: 'callout', kind: 'real', x: 'Used by Riak, Elasticsearch (the number of primary shards of an index is set up front), Couchbase (vBuckets) and Voldemort. Many fixed-partition systems skip partition splitting because a fixed count is operationally simpler.' },
        { t: 'callout', kind: 'interview', x: 'Say it as: “I will over-partition: start with, say, 256 or 1,024 logical shards on a handful of machines so I can scale to many more machines later by moving whole shards, without ever re-hashing keys.”' }
      ]
    },
    {
      id: 'dynamic-partitioning',
      title: 'Rebalancing: dynamic partitioning',
      tldr: 'Key-range databases split a partition in two when it grows past a size limit and merge neighbours when they shrink. The number of partitions follows the data volume, and one half of a split can move to another node.',
      points: [
        'Fixed boundaries are a bad fit for key ranges: wrong boundaries could put all the data in one partition.',
        'Split when a partition exceeds a threshold (HBase default is 10 GB); merge with a neighbour when it shrinks below one. Like B-tree node splits.',
        'After a split, one half can move to another node to balance load.',
        'Few partitions when data is small (low overhead), bounded partition size when data is huge.',
        'Caveat: an empty database has one partition, so one node takes all writes. Mitigate with pre-splitting.'
      ],
      blocks: [
        { t: 'p', x: 'With key-range partitioning, picking fixed boundaries is risky: get them wrong and one partition holds everything while the rest are empty. Reconfiguring boundaries by hand is tedious. So databases such as HBase and RethinkDB create partitions **dynamically**, in the same spirit as splitting a full node in a B-tree.' },
        {
          t: 'flow', q: true, cols: 4.6, rows: 2,
          cap: 'A partition that grows past the limit is split at roughly the middle key, and one half is moved to a less loaded node.',
          nodes: [
            { id: 'big', label: 'Partition a–z', sub: '12 GB (limit 10)', col: 0, row: 0.5, color: 'amber', shape: 'db' },
            { id: 'lo', label: 'Partition a–m', sub: '≈ 6 GB, stays', col: 1.8, row: 0, color: 'blue', shape: 'db' },
            { id: 'hi', label: 'Partition n–z', sub: '≈ 6 GB, moves', col: 1.8, row: 1, color: 'blue', shape: 'db' },
            { id: 'n2', label: 'Node 2', sub: 'gets the n–z half', col: 3.6, row: 1, color: 'green' }
          ],
          edges: [
            { from: 'big', to: 'lo', label: 'split at median key', color: 'blue' },
            { from: 'big', to: 'hi', color: 'blue' },
            { from: 'hi', to: 'n2', label: 'transfer', color: 'green', style: 'dashed' }
          ]
        },
        { t: 'callout', kind: 'key', q: true, x: 'Dynamic partitioning keeps partition **size** within a configured range, so the partition **count** adapts to the data volume. A fixed scheme does the reverse: fixed count, growing size.' },
        {
          t: 'compare',
          left: { title: 'Advantages', points: ['+ Partition count adapts to data size', '+ Small data means few partitions, little overhead', '+ Huge data means partition size is capped', '+ Works for hash partitioning too (MongoDB)'] },
          right: { title: 'Caveats', points: ['- Starts with a single partition on one node', '- All writes hit that node until the first split', '- Pre-splitting needs you to know the key distribution'] }
        },
        { t: 'callout', kind: 'gotcha', title: 'The cold-start problem', x: 'A brand-new empty database has no clue where to draw boundaries, so it starts with **one** partition. Until it reaches the split threshold, one node does all the work while the others idle. HBase and MongoDB let you **pre-split**: create an initial set of partitions on the empty database. For key ranges, that requires knowing your keys’ distribution in advance.' },
        { t: 'callout', kind: 'real', x: 'HBase (regions split at ~10 GB by default; region files move via HDFS) and RethinkDB split dynamically. MongoDB (since 2.4) splits chunks dynamically for both key-range and hashed sharding. Bigtable and Spanner-style stores behave similarly.' }
      ]
    },
    {
      id: 'partitions-proportional-to-nodes',
      title: 'Rebalancing: partitions proportional to nodes',
      tldr: 'Instead of a fixed total, give each node a fixed number of partitions (Cassandra: 256 by default in the original design). A joining node randomly splits some existing partitions and takes half of each, keeping partition sizes steady as the cluster grows.',
      points: [
        'Fixed total → partition size grows with data. Dynamic → partition count grows with data. Third option: count grows with the number of nodes.',
        'More nodes means smaller partitions; more data on the same nodes means bigger ones. Since big data needs more nodes, sizes stay fairly stable.',
        'New node picks a fixed number of random existing partitions, splits each, and keeps one half.',
        'Random boundaries need hash partitioning. Averaged over many partitions the new node still gets a fair share.',
        'Closest to the original “consistent hashing”. Cassandra and Ketama use it.'
      ],
      blocks: [
        { t: 'p', x: 'So far, the number of partitions has been independent of the number of nodes: either fixed outright, or proportional to the dataset. A third option ties the count to the **nodes**. Each node always owns the same number of partitions (Cassandra’s classic default is 256 vnodes per node).' },
        {
          t: 'flow', q: true, cols: 4, rows: 3,
          cap: 'The new node picks random partitions across the ring, splits each and takes one half. Averaged over many splits, it takes about an equal share from every existing node.',
          nodes: [
            { id: 'a', label: 'Node A', sub: '256 partitions', col: 0, row: 0, color: 'blue' },
            { id: 'b', label: 'Node B', sub: '256 partitions', col: 0, row: 1, color: 'blue' },
            { id: 'c', label: 'Node C', sub: '256 partitions', col: 0, row: 2, color: 'blue' },
            { id: 'd', label: 'Node D (new)', sub: 'takes 256 half-partitions', col: 2.6, row: 1, color: 'green' }
          ],
          edges: [
            { from: 'a', to: 'd', label: 'random splits', color: 'green', style: 'dashed' },
            { from: 'b', to: 'd', label: 'random splits', color: 'green', style: 'dashed' },
            { from: 'c', to: 'd', label: 'random splits', color: 'green', style: 'dashed' }
          ]
        },
        {
          t: 'table', q: true, head: ['Strategy', 'Number of partitions', 'Size of each partition', 'Typical in'],
          rows: [
            ['Fixed number', 'Constant (chosen at setup)', 'Grows with dataset size', 'Riak, Elasticsearch, Couchbase, Voldemort'],
            ['Dynamic', 'Grows with dataset size', 'Kept between a min and a max', 'HBase, RethinkDB, MongoDB'],
            ['Proportional to nodes', 'Grows with number of nodes', 'Grows with data, shrinks with more nodes (≈ stable)', 'Cassandra, Ketama']
          ],
          cap: 'How the three rebalancing strategies relate partition count and size to data and node count.'
        },
        { t: 'callout', kind: 'warn', x: 'Random boundaries can produce unfair splits: a new node might take a big or a small slice. Using many partitions per node (hundreds) averages this out. Cassandra 3.0 added a different token-allocation algorithm that avoids unfair splits.' },
        {
          t: 'details', title: 'Go deeper: how this relates to consistent hashing',
          blocks: [
            { t: 'p', x: 'Picking partition boundaries randomly requires hash-based partitioning (boundaries are drawn from the range of hash values). This matches the original definition of consistent hashing most closely. Newer hash functions (e.g. jump consistent hash) get a similar effect with less metadata to keep.' }
          ]
        },
        { t: 'callout', kind: 'real', x: 'Cassandra’s virtual nodes (vnodes) and Ketama’s memcached client library. Contrast with HBase/MongoDB, where partitions come from splitting by size, and with Elasticsearch/Couchbase, where the partition count is chosen up front.' }
      ]
    },
    {
      id: 'automatic-vs-manual-rebalancing',
      title: 'Operations: automatic or manual rebalancing',
      tldr: 'Rebalancing can be fully automatic, fully manual, or somewhere between (the system proposes, an admin approves). Automatic is convenient but unpredictable, and dangerous when paired with automatic failure detection.',
      points: [
        'A spectrum: fully manual (admin edits the assignment) to fully automatic (system decides when and what to move).',
        'Middle ground: system generates a suggested assignment, an administrator commits it (Couchbase, Riak, Voldemort).',
        'Automatic means less ops work, but rebalancing is expensive and can overload network and nodes.',
        'Danger: a slow node is declared dead, load is moved off it, that adds load, more nodes look dead: cascading failure.',
        'A human in the loop is slower but prevents operational surprises.'
      ],
      blocks: [
        { t: 'p', x: 'A question we have glossed over: who decides when partitions move? There is a gradient. At one end the administrator explicitly configures the assignment and it only changes when they say so. At the other the database moves partitions around on its own, without anyone being involved.' },
        {
          t: 'flow', q: true, cols: 3, rows: 1,
          cap: 'The rebalancing spectrum: how much control you hand to the system.',
          nodes: [
            { id: 'man', label: 'Fully manual', sub: 'admin sets assignment', col: 0, row: 0, color: 'gray' },
            { id: 'mid', label: 'Suggest + approve', sub: 'admin commits the plan', col: 1, row: 0, color: 'blue' },
            { id: 'auto', label: 'Fully automatic', sub: 'system decides alone', col: 2, row: 0, color: 'amber' }
          ],
          edges: [{ from: 'man', to: 'mid', arrow: false }, { from: 'mid', to: 'auto', arrow: false }]
        },
        {
          t: 'compare',
          left: { title: 'Automatic', points: ['+ Little operational work for normal maintenance', '- Unpredictable timing and load', '- Can overload network/nodes and slow down real traffic'] },
          right: { title: 'Human in the loop', points: ['+ Predictable, scheduled, reviewable', '+ Prevents automation-triggered incidents', '- Slower, needs someone to act'] }
        },
        { t: 'h', x: 'The dangerous combination: auto-rebalance + auto failure detection' },
        {
          t: 'flow', q: true, cols: 3, rows: 2,
          cap: 'A feedback loop: moving load away from a node that is merely slow makes everything slower.',
          nodes: [
            { id: 's1', label: '1. Node is overloaded', sub: 'slow to respond', col: 0, row: 0, color: 'amber' },
            { id: 's2', label: '2. Peers declare it dead', sub: 'timeout expires', col: 1.6, row: 0, color: 'red' },
            { id: 's3', label: '3. Auto-rebalance', sub: 'moves its partitions away', col: 1.6, row: 1, color: 'purple' },
            { id: 's4', label: '4. More load', sub: 'on it, peers and network', col: 0, row: 1, color: 'red' }
          ],
          edges: [
            { from: 's1', to: 's2' },
            { from: 's2', to: 's3' },
            { from: 's3', to: 's4' },
            { from: 's4', to: 's1', label: 'worse', color: 'red' }
          ]
        },
        { t: 'callout', kind: 'example', x: 'A node stalls on a GC pause for 10 seconds. The cluster concludes it is dead and starts copying its partitions elsewhere. The copy traffic saturates the network, other nodes miss heartbeats too and get declared dead, and soon the whole cluster is rebalancing itself into an outage.' },
        { t: 'callout', kind: 'real', x: 'Couchbase, Riak and Voldemort generate a suggested assignment automatically but wait for an administrator to commit it. Couchbase does not rebalance automatically at all, which simplifies its design.' },
        { t: 'callout', kind: 'interview', x: 'When you propose auto-scaling or auto-failover for a data tier, add guardrails: rate-limited data movement, health checks with generous timeouts and hysteresis, and a way for an operator to pause or approve moves.' }
      ]
    },
    {
      id: 'request-routing',
      title: 'Request routing: how does a client find the right node?',
      tldr: 'Once partitions move around, someone must answer “which node owns key K?”. Three options: contact any node and let it forward, go through a routing tier, or make the client partition-aware.',
      points: [
        'This is the general problem of service discovery, not only a database one.',
        'Option 1: client contacts any node (e.g. round-robin LB); that node forwards if it does not own the partition.',
        'Option 2: a routing tier (partition-aware load balancer) forwards each request; it handles no data itself.',
        'Option 3: the client knows the partition map and connects directly, with no intermediary.',
        'In all three, the hard part is keeping the decision-maker’s view of the map up to date and in agreement.'
      ],
      blocks: [
        { t: 'p', x: 'Data is now split across many nodes, and rebalancing keeps changing which node owns which partition. A client that wants key “foo” needs an IP address and port. This is an instance of **service discovery**, which any highly available networked software has to solve. There are three broad answers; they differ in **who** consults the partition map.' },
        {
          t: 'flow', q: true, cols: 4, rows: 3.5,
          cap: 'Three ways to route a request to the node that owns the partition.',
          nodes: [
            { id: 'c1', label: 'Client', col: 0, row: 0, color: 'teal', shape: 'round' },
            { id: 'any', label: 'Any node', sub: 'e.g. via round-robin LB', col: 1.5, row: 0, color: 'blue' },
            { id: 'o1', label: 'Owner node', sub: 'has the partition', col: 3, row: 0, color: 'green', shape: 'db' },
            { id: 'c2', label: 'Client', col: 0, row: 1.3, color: 'teal', shape: 'round' },
            { id: 'rt', label: 'Routing tier', sub: 'partition-aware LB', col: 1.5, row: 1.3, color: 'purple' },
            { id: 'o2', label: 'Owner node', sub: 'has the partition', col: 3, row: 1.3, color: 'green', shape: 'db' },
            { id: 'c3', label: 'Client', sub: 'knows the map', col: 0, row: 2.6, color: 'teal', shape: 'round' },
            { id: 'o3', label: 'Owner node', sub: 'has the partition', col: 3, row: 2.6, color: 'green', shape: 'db' }
          ],
          groups: [
            { label: '1. Contact any node', nodes: ['c1', 'any', 'o1'], color: 'blue' },
            { label: '2. Routing tier', nodes: ['c2', 'rt', 'o2'], color: 'purple' },
            { label: '3. Partition-aware client', nodes: ['c3', 'o3'], color: 'teal' }
          ],
          edges: [
            { from: 'c1', to: 'any', label: 'request' },
            { from: 'any', to: 'o1', label: 'forward', color: 'blue' },
            { from: 'c2', to: 'rt', label: 'request' },
            { from: 'rt', to: 'o2', label: 'forward', color: 'purple' },
            { from: 'c3', to: 'o3', label: 'direct request', color: 'teal' }
          ]
        },
        {
          t: 'table', q: true, head: ['Approach', 'Who must know the map', 'Extra hop', 'Seen in'],
          rows: [
            ['1. Any node forwards', 'Every database node', '⚠ Sometimes (when it is not the owner)', 'Cassandra, Riak'],
            ['2. Routing tier', 'Only the routing tier', '⚠ Always one', 'MongoDB (mongos), LinkedIn Espresso, Couchbase (moxi)'],
            ['3. Partition-aware client', 'Every client', '✓ None', 'Token-aware drivers (Cassandra), Kafka clients']
          ],
          cap: 'Moving the knowledge to the client removes a hop but spreads map-change handling to every client.'
        },
        { t: 'callout', kind: 'key', q: true, x: 'All three share one hard problem: the component that decides (a node, a routing tier, or the client) must **learn about every partition move**. If it is out of date, requests go to the wrong node, so all parties must agree on the map.' },
        { t: 'callout', kind: 'tip', x: 'Clients still need IP addresses of the nodes or the routing tier. Those change far more slowly than partition ownership, so plain **DNS** is usually good enough for that last bit.' },
        { t: 'callout', kind: 'interview', x: 'Pick one and justify it: a routing tier keeps clients dumb (good for many client languages), a smart client is the fastest path (no extra hop) but you must ship and upgrade driver logic, and any-node forwarding avoids new components but costs extra hops and more node complexity.' }
      ]
    },
    {
      id: 'coordination-service-gossip',
      title: 'Keeping the map correct: ZooKeeper or gossip',
      tldr: 'Agreeing on partition ownership is a consensus-style problem. Many systems offload it to a coordination service like ZooKeeper that holds the authoritative map and notifies subscribers; others spread changes by gossip.',
      points: [
        'Consensus protocols exist but are hard to implement correctly (Chapter 9), so many databases delegate to ZooKeeper.',
        'Each node registers itself in ZooKeeper; ZooKeeper holds the authoritative partition → node map.',
        'Routing tiers and smart clients subscribe and are notified when ownership changes or nodes join/leave.',
        'Alternative: gossip protocol among nodes, with any node forwarding requests. More logic in the DB, no external dependency.',
        'Used: Espresso (via Helix), HBase, SolrCloud, Kafka (historically), MongoDB (config servers + mongos), Cassandra and Riak (gossip).'
      ],
      blocks: [
        { t: 'p', x: 'Because everyone must agree on who owns what, the map is usually not kept by the data nodes themselves. A separate **coordination service** (ZooKeeper, etcd-style) stores the authoritative mapping of partitions to nodes. Data nodes register themselves, and whoever routes requests subscribes to changes.' },
        {
          t: 'flow', q: true, cols: 4, rows: 3,
          cap: 'ZooKeeper holds the partition-to-node map. When ownership changes, it notifies the routing tier, which updates its routing table.',
          nodes: [
            { id: 'zk', label: 'ZooKeeper', sub: 'partition → node map', col: 1.3, row: 0, color: 'purple', shape: 'db' },
            { id: 'cl', label: 'Client', col: 0, row: 1, color: 'teal', shape: 'round' },
            { id: 'rt', label: 'Routing tier', sub: 'subscribed to map', col: 1.3, row: 1, color: 'blue' },
            { id: 'n1', label: 'Node 1', sub: 'P1, P4', col: 3, row: 0, color: 'green', shape: 'db' },
            { id: 'n2', label: 'Node 2', sub: 'P2, P5', col: 3, row: 1, color: 'green', shape: 'db' },
            { id: 'n3', label: 'Node 3', sub: 'P3, P6', col: 3, row: 2, color: 'green', shape: 'db' }
          ],
          edges: [
            { from: 'n1', to: 'zk', label: 'register', color: 'green', style: 'dashed' },
            { from: 'zk', to: 'rt', label: 'notify on change', color: 'purple' },
            { from: 'cl', to: 'rt', label: 'request' },
            { from: 'rt', to: 'n2', label: 'forward', color: 'blue' },
            { from: 'rt', to: 'n3', label: 'forward', color: 'blue', curve: 20 }
          ]
        },
        {
          t: 'steps', q: true, items: [
            { title: 'A partition moves', x: 'Rebalancing finishes copying P5 from Node 2 to Node 3.' },
            { title: 'The map is updated', x: 'The authoritative entry in ZooKeeper now says P5 → Node 3.' },
            { title: 'Subscribers are notified', x: 'The routing tier (or smart client) receives the change and updates its local table.' },
            { title: 'Traffic follows', x: 'New requests for P5 keys go to Node 3.' }
          ]
        },
        { t: 'h', x: 'The alternative: gossip' },
        { t: 'p', x: 'Cassandra and Riak skip the external service. Nodes spread changes in cluster state to each other with a **gossip protocol**, so any node can receive a request and forward it to the right owner (approach 1 from the previous topic). That puts more complexity inside the database but removes a dependency such as ZooKeeper.' },
        {
          t: 'table', head: ['System', 'How routing metadata is kept'],
          rows: [
            ['LinkedIn Espresso', 'Helix cluster manager (on ZooKeeper) + a routing tier'],
            ['HBase, SolrCloud', 'ZooKeeper tracks partition assignment'],
            ['Kafka', 'ZooKeeper historically; newer versions use their own Raft-based controller quorum (KRaft)'],
            ['MongoDB', 'Own config servers + mongos routing daemons'],
            ['Cassandra, Riak', 'Gossip among nodes; any node forwards'],
            ['Couchbase', 'Routing tier (moxi) learns changes from cluster nodes; no automatic rebalancing']
          ]
        },
        { t: 'callout', kind: 'warn', x: 'Caches of the map can be stale for a moment after a move. Well-behaved systems tolerate this: a node that no longer owns the partition answers “not mine, try X” (or forwards), and the router refreshes. A design that assumes the map is always instantly correct will drop or misroute requests.' }
      ]
    },
    {
      id: 'parallel-query-execution',
      title: 'Parallel query execution (MPP)',
      tldr: 'Most NoSQL stores only do single-key lookups and scatter/gather. Massively parallel processing (MPP) warehouses break complex queries with joins, filters and aggregations into stages that run in parallel across partitions.',
      points: [
        'Typical NoSQL access: single-key reads/writes, plus scatter/gather for secondary indexes.',
        'MPP relational databases (analytics/data warehouses) support far richer queries: joins, filtering, grouping, aggregation.',
        'The query optimizer splits a query into execution stages and partitions that run in parallel on many nodes.',
        'Queries that scan large parts of the dataset benefit most.',
        'Details come in Chapter 10 (batch processing); fast parallel warehouse execution is a deep specialty.'
      ],
      blocks: [
        { t: 'p', x: 'Everything so far was simple access: read or write one key, or fan a query out to all partitions and merge. **MPP** (massively parallel processing) relational databases, used for analytics, support much more demanding queries. A typical warehouse query joins several tables, filters, groups and aggregates, and the optimizer turns it into a pipeline of stages that run in parallel on different nodes.' },
        {
          t: 'flow', q: true, cols: 4.6, rows: 3,
          cap: 'An analytical query split into parallel stages: each node works on its own partition, then partial results are combined.',
          nodes: [
            { id: 'q', label: 'SQL query', sub: 'join + filter + group by', col: 0, row: 1, color: 'teal', shape: 'round' },
            { id: 'op', label: 'Query optimizer', sub: 'plans parallel stages', col: 1.1, row: 1, color: 'blue' },
            { id: 'w1', label: 'Node 1', sub: 'scan, filter, partial sum', col: 2.3, row: 0, color: 'gray', shape: 'db' },
            { id: 'w2', label: 'Node 2', sub: 'scan, filter, partial sum', col: 2.3, row: 1, color: 'gray', shape: 'db' },
            { id: 'w3', label: 'Node 3', sub: 'scan, filter, partial sum', col: 2.3, row: 2, color: 'gray', shape: 'db' },
            { id: 'fin', label: 'Combine', sub: 'final aggregate', col: 3.6, row: 1, color: 'green' }
          ],
          edges: [
            { from: 'q', to: 'op' },
            { from: 'op', to: 'w1', color: 'blue' }, { from: 'op', to: 'w2', color: 'blue' }, { from: 'op', to: 'w3', color: 'blue' },
            { from: 'w1', to: 'fin', color: 'green' }, { from: 'w2', to: 'fin', color: 'green' }, { from: 'w3', to: 'fin', color: 'green' }
          ]
        },
        { t: 'code', lang: 'sql', cap: 'A warehouse-style query: every node scans and pre-aggregates its own partition in parallel', x: 'SELECT s.region, sum(o.amount)\nFROM   orders o\nJOIN   stores s ON s.id = o.store_id\nWHERE  o.sold_at >= \'2024-01-01\'\nGROUP  BY s.region;' },
        {
          t: 'compare',
          left: { title: 'Typical NoSQL', points: ['+ Single-key reads and writes are fast and simple', '- Cross-partition work is limited to scatter/gather', '- Joins and aggregations are left to the application'] },
          right: { title: 'MPP warehouse', points: ['+ Rich SQL: joins, grouping, aggregation', '+ Scans of huge datasets run in parallel', '- Built for analytics, not low-latency single-row transactions'] }
        },
        { t: 'callout', kind: 'real', x: 'Teradata, Greenplum and Amazon Redshift are classic MPP databases; modern cloud warehouses and engines such as Spark and Presto/Trino follow the same idea of splitting work into parallel stages over partitions. Chapter 10 returns to this.' },
        { t: 'callout', kind: 'note', x: 'Operations that must write to several partitions at once are much harder to reason about: what if one write succeeds and another fails? That is the topic of the next chapters (transactions and consistency).' }
      ]
    }
  ],
  cheatsheet: {
    title: 'Partitioning cheat sheet',
    blocks: [
      {
        t: 'table', cap: 'Pick a partitioning scheme (and a hot-key fix)',
        head: ['', 'Key range', 'Hash of key', 'Compound key (hash first part)'],
        rows: [
          ['Idea', 'Contiguous slices of sorted keys', 'Each partition owns a range of hash values', 'Hash picks partition; rest of key sorts inside it'],
          ['Range scans', '✓ Cheap', '✗ Scatter to all partitions', '✓ Within the fixed first part'],
          ['Sequential keys', '✗ Hot spot on newest partition', '✓ Even spread', '✓ Spread by first part'],
          ['Single very hot key', '✗ Hot', '✗ Still hot', '✗ Still hot'],
          ['Splitting', 'Dynamic splits on size', 'Fixed partitions, or dynamic', 'Fixed or dynamic'],
          ['Used by', 'Bigtable, HBase, RethinkDB', 'Cassandra, MongoDB (hashed), Riak, Couchbase, Voldemort', 'Cassandra, DynamoDB (partition + sort key)']
        ]
      },
      {
        t: 'table', cap: 'Secondary indexes on partitioned data',
        head: ['', 'Document-partitioned (local)', 'Term-partitioned (global)'],
        rows: [
          ['Index covers', 'Only its own partition’s documents', 'All documents, split by term'],
          ['Read by indexed value', '✗ Scatter/gather, tail latency', '✓ One index partition'],
          ['Write', '✓ One partition, in sync', '✗ Several partitions, usually async'],
          ['Best when', 'Write-heavy, or queries can be routed to one partition', 'Read-heavy on secondary fields; stale index acceptable'],
          ['Used by', 'MongoDB, Cassandra, Elasticsearch, SolrCloud', 'DynamoDB GSI, Riak search, Oracle global']
        ]
      },
      {
        t: 'tabs',
        tabs: [
          {
            label: 'Rebalancing strategies',
            blocks: [
              {
                t: 'table',
                head: ['Strategy', '# partitions', 'Partition size', 'New node does', 'Watch out for'],
                rows: [
                  ['hash mod N', 'n/a', 'n/a', '✗ Reshuffles ~N/(N+1) of keys', 'Never use for node assignment'],
                  ['Fixed number', 'Constant, ≫ nodes', 'Grows with data', 'Steals whole partitions', 'Count caps node count; hard to size'],
                  ['Dynamic', 'Grows with data', 'Bounded min–max', 'Takes one half of a split', 'Cold start: pre-split'],
                  ['Proportional to nodes', 'Fixed per node', 'Roughly stable', 'Splits random partitions, keeps halves', 'Needs hash partitioning; unfair splits']
                ]
              },
              { t: 'callout', kind: 'tip', x: 'Automatic vs manual: auto is convenient, but auto-rebalance + auto failure detection can cascade (a slow node looks dead, load moves, things get worse). Prefer suggest + human approval for big moves.' }
            ]
          },
          {
            label: 'Request routing',
            blocks: [
              {
                t: 'table',
                head: ['Approach', 'Knows the map', 'Hop cost'],
                rows: [
                  ['Any node forwards (gossip)', 'All DB nodes', '⚠ Sometimes +1'],
                  ['Routing tier', 'Router (fed by ZooKeeper / config servers)', '⚠ Always +1'],
                  ['Partition-aware client', 'Every client', '✓ Direct']
                ]
              }
            ]
          },
          {
            label: 'Which one when?',
            blocks: [
              {
                t: 'table',
                head: ['If you need…', 'Then…'],
                rows: [
                  ['Range scans / ordered reads by key', 'Key-range partitioning, avoiding monotonic keys as the first part'],
                  ['Even write spread for arbitrary keys', 'Hash partitioning'],
                  ['Per-user, time-ordered lists', 'Compound key: hash(user_id) + sort by timestamp'],
                  ['One celebrity/viral key', 'Random suffix on that key; fan-out reads; track hot keys'],
                  ['Cheap writes, search on other fields', 'Local (document) index'],
                  ['Cheap reads on other fields', 'Global (term) index; accept async lag'],
                  ['Elastic cluster without resharding keys', 'Many fixed partitions mapped to nodes (or dynamic splits)']
                ]
              }
            ]
          }
        ]
      }
    ]
  },
  recall: [
    { q: 'What is the difference between replication and partitioning?', a: 'Replication keeps **copies of the same data** on several nodes (availability, read scale). Partitioning splits the data so **different data lives on different nodes** (storage and throughput scale). Real systems combine both.' },
    { q: 'Name the other terms for “partition” in MongoDB, HBase, Bigtable, Cassandra and Couchbase.', a: 'Shard (MongoDB, Elasticsearch, SolrCloud), region (HBase), tablet (Bigtable), vnode (Cassandra, Riak), vBucket (Couchbase).' },
    { q: 'What are skew and a hot spot, and why do they hurt?', a: 'Skew is uneven data or load across partitions; a hot spot is a partition with disproportionately high load. The cluster is only as fast as the busiest partition, so adding nodes does not help.' },
    { q: 'Why does partitioning by timestamp key range create a hot spot, and how do you fix it?', a: 'Writes arrive in time order, so they all go to the partition for “now”. Put another element first in the key (e.g. `sensor_id:timestamp`) so writes spread, at the cost of one range query per sensor.' },
    { q: 'Key range vs hash partitioning: what does each give up?', a: 'Key range gives up even load (sequential keys create hot spots) but keeps range scans. Hash gives even load but loses key order, so range queries must hit every partition.' },
    { q: 'How does Cassandra’s compound primary key combine both ideas?', a: 'Only the first part (partition key) is hashed to choose the partition; the remaining columns sort rows within it. You can range-scan the rest of the key for a fixed first value, e.g. `(user_id, timestamp)`.' },
    { q: 'A celebrity’s user ID is a hot key even with hashing. What can you do?', a: 'Append a random suffix (e.g. two digits = 100 sub-keys) to spread writes across partitions. Reads must now fetch and merge all sub-keys, so only do this for tracked hot keys.' },
    { q: 'Local (document-partitioned) vs global (term-partitioned) secondary index: compare reads and writes.', a: 'Local: writes touch one partition, but queries scatter/gather across all partitions. Global: queries hit one index partition, but a write may update several index partitions, so it is slower and often async.' },
    { q: 'Why can reading a global secondary index right after a write miss your change?', a: 'Updating all the affected index partitions atomically needs a distributed transaction, so many systems update global indexes asynchronously (e.g. DynamoDB GSIs). The index lags the data briefly.' },
    { q: 'Why is `hash(key) mod N` a bad way to assign keys to nodes?', a: 'When N changes, most keys map to a different node (about N/(N+1) of them move), causing a huge data shuffle. Use many fixed partitions and move whole partitions instead.' },
    { q: 'Compare fixed, dynamic and node-proportional partitioning.', a: 'Fixed: constant partition count, size grows with data. Dynamic: split/merge by size, count grows with data. Proportional: fixed number of partitions per node, so count grows with nodes and size stays roughly stable.' },
    { q: 'What is the cold-start problem of dynamic partitioning and how is it mitigated?', a: 'An empty database has a single partition, so one node takes all writes until the first split. Pre-split by creating initial partitions (needs knowledge of the key distribution).' },
    { q: 'Why is fully automatic rebalancing risky?', a: 'Rebalancing is expensive, and combined with automatic failure detection a merely slow node can be declared dead, its load moved, and the extra load pushes more nodes over, causing a cascading failure. A human approval step avoids this.' },
    { q: 'Three ways to route a request to the right partition, and what coordinates them?', a: 'Contact any node (it forwards), go through a routing tier, or use a partition-aware client. A coordination service like ZooKeeper (or gossip) keeps the authoritative partition → node map and notifies routers/clients of changes.' }
  ]
});
