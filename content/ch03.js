DDIA.chapter({
  id: 'ch03',
  num: 3,
  title: 'Storage and Retrieval',
  tagline: 'How databases lay data out on disk, and why that decides what they are good at',
  why: 'You will rarely write a storage engine, but you will constantly choose one, tune one and debug one. Knowing what an LSM-tree, a B-tree and a column store actually do explains why writes are fast here, range scans are slow there, and why analytics needs a completely different engine than your app database.',
  overview: [
    {
      t: 'flow', cw: 184, cap: 'Chapter map: one idea (an append-only log plus an index) branches into two OLTP families, then the analytics world takes a different road.',
      nodes: [
        { id: 'base', label: 'Append-only log', sub: 'plus an index', col: 0, row: 1, color: 'blue' },
        { id: 'lsm', label: 'Log-structured', sub: 'hash → SSTable → LSM', col: 1, row: 0, color: 'blue' },
        { id: 'btree', label: 'Page-oriented', sub: 'B-trees', col: 1, row: 2, color: 'purple' },
        { id: 'other', label: 'Other indexes', sub: 'secondary, spatial, text', col: 2, row: 0, color: 'gray' },
        { id: 'work', label: 'OLTP or OLAP?', col: 2, row: 1, color: 'amber', shape: 'round' },
        { id: 'wh', label: 'Data warehouse', sub: 'ETL + star schema', col: 3, row: 1, color: 'teal' },
        { id: 'col', label: 'Column store', sub: 'compress, sort, vectorise', col: 4, row: 0, color: 'green' },
        { id: 'agg', label: 'Cubes and\nmaterialised views', col: 4, row: 2, color: 'purple' }
      ],
      edges: [
        { from: 'base', to: 'lsm' },
        { from: 'base', to: 'btree' },
        { from: 'lsm', to: 'other', style: 'dashed' },
        { from: 'lsm', to: 'work', label: 'OLTP engines' },
        { from: 'btree', to: 'work' },
        { from: 'work', to: 'wh', label: 'analytics' },
        { from: 'wh', to: 'col' },
        { from: 'wh', to: 'agg' }
      ]
    },
    { t: 'callout', kind: 'key', title: 'The one idea of this chapter', x: 'Storage engines are shaped by **access patterns**. Small random reads and writes by key (OLTP) are served by indexes: **LSM-trees** (append, sort and merge) or **B-trees** (update fixed-size pages in place). Huge scans over a few columns (OLAP) are served by **column stores**, where you store and compress each column separately.' }
  ],
  topics: [
    {
      id: 'log-and-index',
      title: 'The simplest database: a log and an index',
      tldr: 'An append-only log gives you unbeatable write speed but O(n) reads. An index is an extra structure that speeds up reads and taxes every write.',
      points: [
        'A database must store data and give it back; storage engines differ in how they lay data out.',
        'Appending to a file is the cheapest write there is; finding a key means scanning the entire file: O(n).',
        'An index is derived, redundant metadata, a signpost. It changes query speed, never the data itself.',
        'Every index slows down writes, so databases make you choose indexes based on your query patterns.',
        'Two families follow: log-structured engines (append only) and page-oriented engines (B-trees). Analytics needs a third design.'
      ],
      blocks: [
        { t: 'p', x: 'You will probably never write a storage engine, but you will choose one and tune it. To do that you need a rough picture of what happens when you call `INSERT` and `SELECT`. The chapter starts with the smallest database imaginable: two shell functions.' },
        { t: 'code', lang: 'bash', cap: 'A complete key-value store (the book’s example)', x: `db_set () {\n  echo "$1,$2" >> database        # append key,value to the end of a file\n}\n\ndb_get () {\n  grep "^$1," database | sed -e "s/^$1,//" | tail -n 1   # last match wins\n}` },
        { t: 'p', x: 'Updating a key never overwrites anything; it just appends a newer line, and `db_get` returns the **last** occurrence. Many real databases keep exactly this kind of **log**: an append-only sequence of records (not human-readable application logs, just a file you only ever add to).' },
        {
          t: 'flow', q: true, cap: 'Writes are trivial, reads must scan the whole file',
          nodes: [
            { id: 'w', label: 'db_set', sub: 'write', col: 0, row: 0, color: 'teal', shape: 'round' },
            { id: 'r', label: 'db_get', sub: 'read', col: 0, row: 1, color: 'teal', shape: 'round' },
            { id: 'a', label: 'Append one line', sub: 'O(1), sequential', col: 1.5, row: 0, color: 'green' },
            { id: 's', label: 'Scan every line', sub: 'O(n), gets slower', col: 1.5, row: 1, color: 'red' },
            { id: 'f', label: 'database file', sub: 'key,value per line', col: 3, row: 0.5, color: 'gray', shape: 'db' }
          ],
          edges: [
            { from: 'w', to: 'a' }, { from: 'r', to: 's' },
            { from: 'a', to: 'f' }, { from: 's', to: 'f', label: 'read all' }
          ]
        },
        { t: 'callout', kind: 'key', q: true, title: 'The trade-off behind every index', x: 'An **index** is an *additional* structure derived from the primary data. Well-chosen indexes make reads fast; **every index must be updated on every write**, so each one makes writes slower. That is why databases do not index everything by default.' },
        {
          t: 'compare',
          left: { title: 'No index', sub: 'just the log', points: ['+ Fastest possible writes', '+ Zero extra storage', '- Lookup cost grows linearly with data'] },
          right: { title: 'With an index', sub: 'extra structure on the side', points: ['+ Lookups jump straight to the data', '- Extra work on every insert, update, delete', '- Extra disk and memory to maintain', '- You must pick which columns to index'] }
        },
        { t: 'callout', kind: 'interview', x: 'When someone says “just add an index”, answer with the cost too: faster reads for that query pattern, slower writes, more storage. Name the access pattern you are optimising for.' }
      ]
    },
    {
      id: 'hash-indexes',
      title: 'Hash indexes (Bitcask)',
      tldr: 'Keep a hash map in RAM from each key to its byte offset in an append-only log. Reads cost one seek, writes are sequential, but all keys must fit in memory and range scans are out.',
      points: [
        'Data lives in an append-only log; an in-memory hash map points each key at the offset of its latest value.',
        'Read: hash lookup, then one disk seek (or zero if the page is cached). Write: append, then update the map.',
        'The log is split into segments; background compaction keeps only the newest value per key and merges segments.',
        'Delete = append a tombstone. Crash recovery = rebuild the map from segments, or load a saved snapshot.',
        'Limits: the key set must fit in RAM, and range queries are inefficient.'
      ],
      blocks: [
        { t: 'p', x: 'Most languages have a hash map, so why not use one to index data on disk? Keep the data in an append-only file, and in memory keep a map `key → byte offset of the latest value`. Every write appends to the file and updates the map; every read looks up the offset and seeks to it. This is essentially **Bitcask**, the default engine in Riak.' },
        {
          t: 'flow', q: true, cw: 184, cap: 'Bitcask-style layout: a RAM hash map points at the newest record for each key; older records are garbage waiting for compaction.',
          nodes: [
            { id: 'r1', label: 'mew=1078', sub: 'offset 0, stale', col: 0, row: 1.2, color: 'gray' },
            { id: 'r2', label: 'purr=2103', sub: 'offset 16, stale', col: 1, row: 1.2, color: 'gray' },
            { id: 'r3', label: 'mew=1079', sub: 'offset 32, stale', col: 2, row: 1.2, color: 'gray' },
            { id: 'r4', label: 'purr=2104', sub: 'offset 48, latest', col: 3, row: 1.2, color: 'green' },
            { id: 'r5', label: 'mew=1080', sub: 'offset 64, latest', col: 4, row: 1.2, color: 'green' },
            { id: 'tx', label: 'get(mew): hash lookup → offset 64 →\none disk seek → value 1080', col: 0, row: 0, span: 2.4, shape: 'text', color: 'plain' },
            { id: 'm1', label: 'purr → 48', col: 3, row: 0, color: 'blue', w: 130, h: 40 },
            { id: 'm2', label: 'mew → 64', col: 4, row: 0, color: 'blue', w: 130, h: 40 }
          ],
          groups: [
            { label: 'In-memory hash map', nodes: ['m1', 'm2'], color: 'blue' },
            { label: 'Segment file on disk (append only)', nodes: ['r1', 'r2', 'r3', 'r4', 'r5'], color: 'gray' }
          ],
          edges: [{ from: 'm1', to: 'r4' }, { from: 'm2', to: 'r5' }]
        },
        { t: 'widget', name: 'hash-log', q: true, cap: 'Try: set the same key a few times, delete one, let segments roll over, then press Compact & merge and watch what survives.' },
        { t: 'h', x: 'Not growing forever: segments and compaction' },
        { t: 'p', x: 'An ever-growing file would eat the disk. So when a segment reaches a size limit it is closed (frozen, never modified again) and writes go to a new one. A background thread **compacts** frozen segments: it throws away overwritten values, keeps only the newest per key, and merges several small segments into one new file. Reads and writes keep using the old files until the new one is ready, then the old ones are deleted.' },
        {
          t: 'flow', cap: 'Compaction never edits files in place. It writes a new merged file, switches readers over, then deletes the old ones.',
          nodes: [
            { id: 's1', label: 'Segment 1', sub: 'frozen', col: 0, row: 0, color: 'gray', shape: 'db' },
            { id: 's2', label: 'Segment 2', sub: 'frozen', col: 0, row: 1, color: 'gray', shape: 'db' },
            { id: 'mg', label: 'Merged segment', sub: 'newest value per key', col: 2, row: 0.5, color: 'green', shape: 'db' },
            { id: 'del', label: 'Delete old files', sub: 'after readers switch', col: 3.5, row: 0.5, color: 'red' }
          ],
          edges: [
            { from: 's1', to: 'mg', label: 'merge +\ncompact', color: 'blue' },
            { from: 's2', to: 'mg', color: 'blue' },
            { from: 'mg', to: 'del' }
          ]
        },
        { t: 'p', x: 'Each segment has its own hash map. A lookup checks the newest segment’s map first, then the next older one, and so on. Compaction keeps the number of segments small, so this stays cheap.' },
        {
          t: 'table', head: ['Real-world concern', 'How the design copes'],
          rows: [
            ['File format', 'Binary: length-prefixed strings, no CSV escaping'],
            ['Deleting a key', 'Append a special **tombstone** record; merging drops the key and all its older values'],
            ['Crash and restart (the RAM map is gone)', 'Re-read every segment to rebuild it, or load a per-segment **snapshot** of the map (Bitcask does this)'],
            ['Crash halfway through a write', '**Checksums** on records let recovery detect and skip torn data'],
            ['Concurrency', 'One writer thread; frozen segments are immutable so many readers can read them at once']
          ],
          cap: 'The boring details that make the idea production-worthy'
        },
        { t: 'h', x: 'Why append-only instead of overwriting in place?' },
        {
          t: 'compare', q: true,
          left: { title: 'Why it works', points: ['+ Sequential writes are much faster than random ones, especially on spinning disks', '+ Crash recovery and concurrency are simple: no half-overwritten values', '+ Merging removes fragmentation over time'] },
          right: { title: 'Where it breaks', points: ['- All keys must fit in RAM (an on-disk hash map has terrible random I/O)', '- Range queries (all keys between kitty00000 and kitty99999) need one lookup per key', '- Only values may exceed RAM, keys may not'] }
        },
        { t: 'callout', kind: 'example', title: 'A workload that fits perfectly', x: 'Count plays per cat video. The key is the video URL, the value is a counter bumped on every click. There are **huge numbers of writes but few distinct keys**, so all keys fit in RAM while the log gets compacted down to one record per video.' },
        { t: 'callout', kind: 'real', x: '**Bitcask** (Riak’s default storage). The same design is the starting point for log-structured engines; the next topic fixes its two limits by keeping segments sorted.' }
      ]
    },
    {
      id: 'sstables',
      title: 'SSTables: sorted segments',
      tldr: 'An SSTable is a log segment sorted by key. Sorting makes merging a cheap mergesort, lets a sparse in-memory index replace the full hash map, and makes range scans efficient.',
      points: [
        'SSTable (Sorted String Table): key-value pairs sorted by key, each key appears once per file.',
        'Merging files is a streaming mergesort, so it works even when the files are bigger than memory. On a duplicate key the newer segment wins.',
        'Sparse index: one key per few KB is enough. Find the nearest smaller key, jump there, scan a short distance.',
        'Records between index entries can be grouped into blocks and compressed, saving space and I/O bandwidth.',
        'Because keys are in order, range queries are cheap.'
      ],
      blocks: [
        { t: 'p', x: 'Take the log segments from the last topic and add one rule: **write the pairs sorted by key**, with each key once per file. That is an SSTable. It sounds like it breaks sequential writes (data arrives in random order), but the next topic shows how to sort cheaply. First, what do we gain?' },
        { t: 'h', x: '1. Merging is just a mergesort' },
        { t: 'p', x: 'Open the input files side by side, look at the first key in each, copy the smallest to the output, repeat. Memory use stays tiny because files are read sequentially. If the same key is in several inputs, keep the one from the newest segment.' },
        {
          t: 'flow', q: true, cap: 'Merging two SSTables: cat is overwritten, dog is deleted by a tombstone (✗), the rest are copied in key order.',
          nodes: [
            { id: 'old', label: 'Older SSTable', sub: 'ant=1 cat=2 dog=3 fish=4', col: 0, row: 0, color: 'gray', w: 200 },
            { id: 'new', label: 'Newer SSTable', sub: 'cat=9 dog=✗ eel=5', col: 0, row: 1.2, color: 'blue', w: 200 },
            { id: 'mg', label: 'Merged SSTable', sub: 'ant=1 cat=9 eel=5 fish=4', col: 2.4, row: 0.6, color: 'green', w: 220 },
            { id: 'n1', label: 'Newer value wins', sub: 'cat: 2 → 9', col: 3.8, row: 0, color: 'amber', w: 150 },
            { id: 'n2', label: 'Tombstone drops key', sub: 'dog removed', col: 3.8, row: 1.2, color: 'amber', w: 150 }
          ],
          edges: [
            { from: 'old', to: 'mg', label: 'read in order', color: 'blue' },
            { from: 'new', to: 'mg', color: 'blue' },
            { from: 'mg', to: 'n1', style: 'dotted', arrow: false },
            { from: 'mg', to: 'n2', style: 'dotted', arrow: false }
          ]
        },
        { t: 'h', x: '2. No need to index every key' },
        { t: 'p', x: 'Looking for `handiwork`? Suppose your sparse index knows where `handbag` and `handsome` live. Since the file is sorted, `handiwork` must sit between them, so jump to `handbag` and scan forward a few KB. One index entry per few KB of data is enough, small enough to keep in RAM no matter how many keys exist.' },
        {
          t: 'flow', q: true, cap: 'Sparse index: handbag < handiwork < handsome, so jump to the handbag block and scan it (a few KB).',
          nodes: [
            { id: 'i1', label: 'handbag', sub: 'offset 0 KB', col: 0, row: 0, color: 'blue', w: 140 },
            { id: 'i2', label: 'handsome', sub: 'offset 4 KB', col: 0, row: 1, color: 'blue', w: 140 },
            { id: 'i3', label: 'hangout', sub: 'offset 8 KB', col: 0, row: 2, color: 'blue', w: 140 },
            { id: 'b1', label: 'Block 1', sub: 'handbag … handing…', col: 2, row: 0, color: 'green', w: 190 },
            { id: 'b2', label: 'Block 2', sub: 'handsome … hangar…', col: 2, row: 1, color: 'gray', w: 190 },
            { id: 'b3', label: 'Block 3', sub: 'hangout … hardware…', col: 2, row: 2, color: 'gray', w: 190 },
            { id: 'ans', label: 'Scan block 1', sub: 'finds handiwork', col: 3.6, row: 0, color: 'green', w: 160 }
          ],
          groups: [{ label: 'Sparse index in RAM', nodes: ['i1', 'i2', 'i3'], color: 'blue' }, { label: 'Sorted file on disk (blocks)', nodes: ['b1', 'b2', 'b3'], color: 'gray' }],
          edges: [
            { from: 'i1', to: 'b1', color: 'green' },
            { from: 'i2', to: 'b2' },
            { from: 'i3', to: 'b3' },
            { from: 'b1', to: 'ans', color: 'green' }
          ]
        },
        { t: 'h', x: '3. Blocks can be compressed' },
        { t: 'p', x: 'A read scans several records in a range anyway, so the records between two index entries can be packed into a block and compressed. Each index entry then points to the start of a compressed block. You save disk space and I/O bandwidth.' },
        {
          t: 'table', head: ['Property', 'Hash-indexed log segment', 'SSTable'],
          rows: [
            ['Order of records in file', 'Order of writing', '✓ Sorted by key'],
            ['Index in memory', '⚠ Every key', '✓ Sparse: one key per few KB'],
            ['Merging segments', 'Rewrite, last occurrence wins', '✓ Streaming mergesort'],
            ['Range queries', '✗ One lookup per key', '✓ Scan a key range in order'],
            ['Compression', 'Hard to apply', '✓ Per block']
          ],
          cap: 'What sorting buys you'
        },
        { t: 'callout', kind: 'tip', x: 'If keys and values were fixed-size you could binary-search the file and skip the index. In practice values are variable-length, so you cannot tell where a record starts without an index entry.' },
        { t: 'callout', kind: 'real', x: 'The names **SSTable** and **memtable** come from Google’s Bigtable paper. Lucene (inside Elasticsearch and Solr) stores its term dictionary in SSTable-like sorted files too.' }
      ]
    },
    {
      id: 'lsm-trees',
      title: 'LSM-trees: memtable, WAL and compaction',
      tldr: 'Buffer writes in a sorted in-memory memtable (backed by a write-ahead log), flush it as an immutable SSTable, and merge SSTables in the background. Writes are sequential and fast; reads may probe several files.',
      points: [
        'Write path: append to the WAL, insert into the memtable (a balanced tree in RAM). When it reaches a few MB, flush it as a new SSTable.',
        'Read path: memtable first, then SSTables from newest to oldest. The first hit wins.',
        'Background compaction merges SSTables and discards overwritten values and deleted keys (tombstones).',
        'After a crash the WAL replays into a fresh memtable; once flushed, the WAL piece is deleted.',
        'Size-tiered vs leveled compaction; used by LevelDB, RocksDB, Cassandra, HBase and (for its term dictionary) Lucene.'
      ],
      blocks: [
        { t: 'p', x: 'The open question from SSTables: incoming writes arrive in any order, but SSTables must be sorted. Sorting on disk is painful, but sorting **in memory** is easy: red-black trees or skip lists accept keys in any order and hand them back sorted. So you sort in RAM, then write a sorted file in one sequential sweep.' },
        {
          t: 'seq', q: true, cap: 'LSM write path: durable first (WAL), fast second (memtable), sorted file when the memtable fills up.',
          actors: [{ name: 'Client', color: 'teal' }, { name: 'Memtable', color: 'amber' }, { name: 'WAL', color: 'gray' }, { name: 'SSTables', color: 'blue' }],
          steps: [
            { from: 'Client', to: 'Memtable', label: 'put(k, v)' },
            { from: 'Memtable', to: 'WAL', label: 'append record first', color: 'blue' },
            { from: 'WAL', to: 'Memtable', label: 'durable', dashed: true },
            { from: 'Memtable', to: 'Memtable', label: 'insert in sorted tree' },
            { from: 'Memtable', to: 'Client', label: 'ok', color: 'green', dashed: true },
            { sep: 'later: memtable reaches a few MB' },
            { from: 'Memtable', to: 'SSTables', label: 'flush sorted\nas a new SSTable', color: 'blue' },
            { note: 'New empty memtable takes writes; old WAL piece is discarded', over: ['Memtable', 'WAL'], color: 'green' }
          ]
        },
        {
          t: 'flow', q: true, cw: 184, cap: 'LSM read path: newest data first. A miss everywhere proves the key does not exist, but only after probing every file.',
          nodes: [
            { id: 'g', label: 'get(key)', col: 0, row: 0, color: 'teal', shape: 'round' },
            { id: 'm', label: 'Memtable', sub: 'RAM', col: 1, row: 0, color: 'amber' },
            { id: 's1', label: 'SSTable (newest)', col: 2, row: 0, color: 'blue' },
            { id: 's2', label: 'SSTable (older)', col: 3, row: 0, color: 'blue' },
            { id: 's3', label: 'SSTable (oldest)', col: 4, row: 0, color: 'blue' },
            { id: 'hit', label: 'First hit wins', sub: 'return the value', col: 1.5, row: 1.3, color: 'green' },
            { id: 'none', label: 'Key does not exist', sub: 'after checking all files', col: 3.5, row: 1.3, color: 'red', w: 170 }
          ],
          edges: [
            { from: 'g', to: 'm' },
            { from: 'm', to: 's1', label: 'miss' },
            { from: 's1', to: 's2', label: 'miss' },
            { from: 's2', to: 's3', label: 'miss' },
            { from: 'm', to: 'hit', label: 'hit', color: 'green' },
            { from: 's1', to: 'hit', label: 'hit', color: 'green' },
            { from: 's3', to: 'none', label: 'miss', color: 'red' }
          ]
        },
        { t: 'widget', name: 'lsm', q: true, cap: 'Try: put several keys until the memtable flushes, get a missing key (count the files read), then switch the Bloom filter on and compact.' },
        { t: 'h', x: 'Crash safety: the write-ahead log' },
        { t: 'p', x: 'The memtable lives in RAM, so a crash would lose recent writes. The fix is the same log trick as before: append every write to an on-disk log first. That log is unsorted and only exists to rebuild the memtable after a crash. Each time the memtable is flushed to an SSTable, the matching log can be thrown away.' },
        { t: 'h', x: 'Compaction: keeping the file count under control' },
        { t: 'p', x: 'Left alone, flushes would pile up SSTables and reads would get slower. Background compaction merges them (the mergesort from the last topic), discarding overwritten values and tombstoned keys. Two main strategies:' },
        {
          t: 'table', head: ['', 'Size-tiered', 'Leveled'],
          rows: [
            ['Idea', 'Newer, smaller SSTables are merged into older, larger ones', 'Key range is split into small SSTables; data moves down through levels'],
            ['Compaction', 'Big occasional merges', '✓ Incremental, small steps'],
            ['Disk space', '⚠ Needs headroom while merging big files', '✓ Lower space overhead'],
            ['Used by', 'HBase, Cassandra (supported)', 'LevelDB, RocksDB, Cassandra (supported)']
          ],
          cap: 'Two compaction families'
        },
        { t: 'callout', kind: 'example', title: 'Following one key through its life', x: '`user:42` is written as `{"city":"Berlin"}` (WAL then memtable). The memtable flushes into SSTable #7. Later `user:42` is updated; the new value lands in SSTable #12. A read checks the memtable, then #12 and finds the new value without ever looking at #7. The next compaction that merges #7 and #12 drops the stale record.' },
        { t: 'callout', kind: 'warn', title: 'Deletes do not free space immediately', x: 'A delete is just a **tombstone** written like any other record. Disk space is reclaimed only when compaction merges the tombstone with the older values it hides. Heavy delete workloads can leave lots of tombstones for reads to wade through.' },
        { t: 'callout', kind: 'real', x: '**LevelDB** and **RocksDB** are embedded LSM libraries (RocksDB powers many other databases). **Cassandra** and **HBase** use LSM storage inspired by Bigtable. **Lucene** merges SSTable-like segment files for its search index. The structure was named *Log-Structured Merge-Tree* by O’Neil et al.' },
        { t: 'callout', kind: 'interview', x: 'Write-heavy ingest (events, metrics, messages, time series)? Say LSM-tree: all disk writes are sequential, the cost is moved into background compaction, and reads are helped by Bloom filters and caching.' }
      ]
    },
    {
      id: 'bloom-filters',
      title: 'Bloom filters: skip files that cannot have the key',
      tldr: 'A Bloom filter is a small in-memory bit array that answers either “definitely not here” or “maybe here”. LSM engines keep one per SSTable so lookups for missing keys skip most disk reads.',
      points: [
        'Problem: reading a key that does not exist forces an LSM engine to check the memtable and every SSTable.',
        'A Bloom filter has m bits and k hash functions. Add = set k bits. Query = are all k bits set?',
        'A 0 bit proves absence (no false negatives). All 1s means only “maybe”: false positives are possible.',
        'About 10 bits per key with 7 hashes gives roughly a 1% false-positive rate.',
        'Cheap, but helps only point lookups, not range scans.'
      ],
      blocks: [
        { t: 'p', x: 'LSM reads are slow in one case in particular: asking for a key that is not there. Every SSTable must be checked before you can say “no”. A **Bloom filter** is a compact summary of an SSTable’s keys, kept in RAM, that can often answer “not in this file” without touching the disk.' },
        {
          t: 'flow', q: true, cw: 184, cap: 'Querying a Bloom filter: k hash functions pick k bits. A single 0 proves absence; all 1s is only “maybe”.',
          nodes: [
            { id: 'q', label: 'contains(key)?', col: 0, row: 1, color: 'teal', shape: 'round' },
            { id: 'h', label: 'k hash functions', sub: 'pick k bit positions', col: 1, row: 1, color: 'purple' },
            { id: 'b', label: 'Bit array in RAM', sub: '0100 1011 0010 …', col: 2, row: 1, color: 'blue', shape: 'db' },
            { id: 'no', label: 'Some bit is 0', sub: 'definitely absent', col: 3, row: 0, color: 'green' },
            { id: 'maybe', label: 'All bits are 1', sub: 'maybe present', col: 3, row: 2, color: 'amber' },
            { id: 'skip', label: 'Skip this file', col: 4, row: 0, color: 'green', shape: 'round' },
            { id: 'rd', label: 'Read the SSTable', sub: 'could be a false alarm', col: 4, row: 2, color: 'amber' }
          ],
          edges: [
            { from: 'q', to: 'h' }, { from: 'h', to: 'b' },
            { from: 'b', to: 'no', color: 'green' }, { from: 'b', to: 'maybe', color: 'amber' },
            { from: 'no', to: 'skip', color: 'green' }, { from: 'maybe', to: 'rd', color: 'amber' }
          ]
        },
        { t: 'widget', name: 'bloom', q: true, cap: 'Try: add a few words, then query ones you never added. Shrink the bit array or change k and watch the false-positive rate move.' },
        { t: 'p', x: 'Adding a key sets its k bits to 1. Bits never go back to 0, so a key that was added always finds all its bits set: **no false negatives**. But other keys can happen to set the same bits, so an absent key can look present: a **false positive**. You tune this with the bits per key and the number of hashes.' },
        {
          t: 'table', head: ['Bits per key (m/n)', 'Best k', 'False-positive rate'],
          rows: [['5', '3', '≈ 9%'], ['10', '7', '≈ 0.8%'], ['15', '10', '≈ 0.07%'], ['20', '14', '≈ 0.007%']],
          cap: 'Rate ≈ (1 − e^(−kn/m))^k. More memory per key buys fewer wasted reads.'
        },
        { t: 'callout', kind: 'example', title: 'Why it matters', x: 'A lookup for a non-existent user ID in an LSM tree with 8 SSTables is 8 potential disk reads. With a 1% Bloom filter on each file the expected number of useless reads falls to about **0.08**, and the memtable is still checked first.' },
        { t: 'callout', kind: 'gotcha', x: 'A plain Bloom filter cannot delete items and cannot help with range scans. Neither hurts LSM-trees: SSTables are immutable, so the filter is simply rebuilt whenever compaction writes a new file.' },
        { t: 'callout', kind: 'real', x: 'RocksDB, LevelDB (filter policy), Cassandra and HBase keep per-file Bloom filters to avoid reading SSTables / HFiles that cannot contain a key.' }
      ]
    },
    {
      id: 'b-trees',
      title: 'B-trees: sorted pages updated in place',
      tldr: 'The most widely used index: a balanced tree of fixed-size pages (about 4 KB) that are read and overwritten one page at a time. A full page splits in two, so the tree stays shallow.',
      points: [
        'The database is cut into fixed-size pages that match disk blocks; pages refer to child pages by address, forming a tree.',
        'Lookup: start at the root, follow the range boundary that contains the key, repeat until you reach a leaf page.',
        'Branching factor (child pointers per page) is typically hundreds, so most databases are 3 to 4 levels deep.',
        'Insert into a full page: split it into two half-full pages and update the parent; if the root splits, the tree grows one level.',
        'Standard index in virtually every relational database and many non-relational ones. Keys are sorted, so range queries work.'
      ],
      blocks: [
        { t: 'p', x: 'Log-structured engines write variable-size segments and never touch old ones. B-trees take the opposite philosophy: split the data into fixed-size **pages** (traditionally 4 KB), mirroring how disks are organised, and **overwrite pages in place**. Like SSTables, B-trees keep keys sorted, so lookups and range scans are both efficient.' },
        {
          t: 'flow', q: true, cap: 'Looking up key 251: at each page follow the pointer whose key range contains it. Only one page per level is read.',
          nodes: [
            { id: 'root', label: 'Root page', sub: '… 100 | 200 | 300 | 400 …', col: 2, row: 0, color: 'blue', w: 190 },
            { id: 'a', label: 'Keys < 200', col: 0.2, row: 1.3, color: 'gray', w: 130 },
            { id: 'b', label: 'Keys 200–300', sub: 'child page', col: 2, row: 1.3, color: 'amber' },
            { id: 'c', label: 'Keys > 300', col: 3.8, row: 1.3, color: 'gray', w: 130 },
            { id: 'leaf', label: 'Leaf page', sub: '250 | 251 | 252 …', col: 2, row: 2.6, color: 'green' }
          ],
          edges: [
            { from: 'root', to: 'a' },
            { from: 'root', to: 'b', label: '200 ≤ 251 < 300', color: 'amber' },
            { from: 'root', to: 'c' },
            { from: 'b', to: 'leaf', label: '250 ≤ 251 < 260', color: 'green' }
          ]
        },
        { t: 'widget', name: 'btree', q: true, cap: 'Try: insert keys until a page fills up and splits; insert more until the root splits and the tree grows a level. Search a key to light up its path.' },
        { t: 'h', x: 'Updating and splitting' },
        { t: 'p', x: 'To change a value, find the leaf page, edit it, write that page back (references to the page stay valid). To add a key, find the page whose range covers it. If it is full, **split** it into two half-full pages and add a new separator key to the parent. If the parent overflows it splits too, and if the root splits the tree gets one level deeper. That is the only way depth increases, which keeps every leaf at the same depth: the tree is always **balanced**.' },
        {
          t: 'flow', q: true, cw: 184, cap: 'Inserting 25 into a full leaf: split in two, push the middle key up to the parent.',
          nodes: [
            { id: 'ins', label: 'insert 25', col: 0.2, row: 0, color: 'teal', shape: 'round', w: 120 },
            { id: 'full', label: 'Leaf is full', sub: '10 | 20 | 30 | 40', col: 0.2, row: 1.6, color: 'red' },
            { id: 'l1', label: 'Left leaf', sub: '10 | 20 | 25', col: 2, row: 1, color: 'green' },
            { id: 'l2', label: 'Right leaf', sub: '30 | 40', col: 2, row: 2.2, color: 'green' },
            { id: 'par', label: 'Parent page', sub: 'gains separator key 30', col: 3.8, row: 1.6, color: 'blue' }
          ],
          edges: [
            { from: 'ins', to: 'full', label: 'no room' },
            { from: 'full', to: 'l1', label: 'split in half', color: 'amber' },
            { from: 'full', to: 'l2', color: 'amber' },
            { from: 'par', to: 'l1', label: 'points to' }, { from: 'par', to: 'l2' }
          ]
        },
        { t: 'callout', kind: 'example', title: 'How deep is “deep”?', x: 'Pages are 4 KB and each holds ~500 child references. Four levels of pages can address about 500⁴ × 4 KB ≈ **250 TB**. A lookup reads at most about 4 pages, and the upper levels are almost always cached in RAM, so in practice only the last one or two reads hit disk.' },
        {
          t: 'compare',
          left: { title: 'Log-structured (LSM)', sub: 'append, sort, merge', points: ['Variable-size segments, several MB each', 'Never modifies a file after writing it', 'Old copies of a key may linger until compaction'] },
          right: { title: 'Page-oriented (B-tree)', sub: 'update pages in place', points: ['Fixed-size pages, about 4 KB', 'Overwrites a page at its existing location', 'Each key lives in exactly one place'] }
        },
        { t: 'callout', kind: 'real', x: 'PostgreSQL, MySQL (InnoDB), SQL Server, Oracle, SQLite and MongoDB’s WiredTiger all use B-tree variants for their default indexes.' },
        { t: 'details', title: 'Go deeper: B+ trees and deletion', blocks: [
          { t: 'p', x: 'Most “B-trees” in practice are **B+ trees**: values (or row pointers) are stored only in leaf pages, while inner pages hold just keys and child pointers, which maximises the branching factor. The idea is so common that the distinction is often dropped.' },
          { t: 'p', x: 'Insertion is intuitive; **deletion** while keeping the tree balanced is more involved: pages can become underfull and have to be merged with a neighbour or have keys borrowed from it.' }
        ] }
      ]
    },
    {
      id: 'b-tree-reliability',
      title: 'Making B-trees reliable (WAL) and faster',
      tldr: 'Overwriting pages in place is dangerous: one split touches several pages. B-trees add a write-ahead log for crash recovery and latches for concurrency; some engines use copy-on-write instead.',
      points: [
        'A B-tree write overwrites pages in place. A split rewrites two pages plus the parent, so a crash midway can leave an orphan page and a corrupt index.',
        'Fix: a write-ahead log (WAL / redo log). Append every change there before touching the pages; replay it after a crash.',
        'Multi-threaded access needs latches (lightweight locks) on pages. LSM-trees avoid this by atomically swapping immutable files.',
        'Alternative: copy-on-write (LMDB). Write modified pages to new locations and create new parents, with no WAL needed. It also gives cheap snapshots.',
        'Other tweaks: abbreviated keys, leaf pages laid out sequentially, sibling pointers, fractal trees.'
      ],
      blocks: [
        { t: 'p', x: 'The basic B-tree write is “overwrite this page at the same location”. That is the opposite of an LSM-tree and it has sharp edges. Some operations need several pages changed together: a split writes the two new halves and also rewrites the parent. If the machine dies after only some of those writes, the index is corrupt, for example with an **orphan page** that no parent points to.' },
        {
          t: 'seq', q: true, cap: 'The WAL makes a multi-page split recoverable: the intent is durable before any page is touched.',
          actors: [{ name: 'B-tree engine', color: 'blue' }, { name: 'WAL', color: 'amber' }, { name: 'Pages on disk', color: 'gray' }],
          steps: [
            { from: 'B-tree engine', to: 'WAL', label: 'append: split page P,\nupdate parent', color: 'amber' },
            { from: 'WAL', to: 'B-tree engine', label: 'fsync done', dashed: true },
            { from: 'B-tree engine', to: 'Pages on disk', label: 'write left half' },
            { from: 'B-tree engine', to: 'Pages on disk', label: 'write right half' },
            { sep: 'power cut before the parent is written' },
            { note: 'Pages alone: tree is inconsistent (orphan page)', over: ['B-tree engine', 'Pages on disk'], color: 'red' },
            { from: 'B-tree engine', to: 'WAL', label: 'restart: read the log', color: 'amber' },
            { from: 'B-tree engine', to: 'Pages on disk', label: 'redo: write parent', color: 'green' },
            { note: 'Tree is consistent again', over: ['B-tree engine', 'Pages on disk'], color: 'green' }
          ]
        },
        { t: 'p', x: 'The **write-ahead log** (also called a redo log) is an append-only file where every modification is recorded before it is applied to the tree’s pages. After a crash, the log restores the tree to a consistent state. It means data gets written twice: once to the log and once to the page.' },
        { t: 'p', x: 'The second hazard is concurrency. If threads read the tree while another splits a page, they could see a half-updated tree. B-trees guard their structures with **latches** (lightweight locks). Log-structured engines have it easier: merging happens in the background on immutable files, and they swap old files for new ones atomically.' },
        { t: 'h', x: 'Copy-on-write: no overwrite, no WAL' },
        {
          t: 'compare', q: true,
          left: { title: 'Overwrite in place + WAL', sub: 'PostgreSQL, MySQL InnoDB, SQL Server, Oracle', points: ['Modified page overwrites the old page', 'WAL needed for crash recovery', 'Latches protect concurrent readers and writers', '+ Mature, widely understood'] },
          right: { title: 'Copy-on-write', sub: 'LMDB, BoltDB', points: ['Modified page is written to a new location', 'A new copy of each parent up to the root points at it, then the root pointer flips', '+ No WAL, and old versions give readers a consistent snapshot', '- Needs space reclamation of old page versions'] }
        },
        { t: 'h', x: 'More B-tree tricks' },
        {
          t: 'table', head: ['Optimisation', 'Idea', 'Benefit'],
          rows: [
            ['Abbreviated keys', 'Inner pages only need enough of the key to mark a range boundary', 'Higher branching factor, fewer levels'],
            ['Sequential leaf layout', 'Try to allocate leaf pages in key order on disk', 'Range scans avoid a seek per page (hard to maintain as the tree grows)'],
            ['Sibling pointers', 'Each leaf points at its left and right neighbour', 'Scan in key order without climbing back to the parent'],
            ['Fractal trees', 'Borrow log-structured ideas such as buffering updates', 'Fewer disk seeks']
          ],
          cap: 'Decades of polish on one data structure'
        },
        { t: 'callout', kind: 'gotcha', title: 'Double writes', x: 'Because every change hits the WAL and then a whole page, a tiny update of a few bytes can cost a full 4 KB page write plus a log record. Some engines even write a page twice to survive partial (“torn”) page writes. This is one reason B-trees show higher write amplification than you might expect.' },
        { t: 'callout', kind: 'interview', x: 'If asked why a database has a WAL, the short answer is: pages are updated in place and a logical operation can touch several pages, so the log makes the operation atomic across crashes. (The same log is reused later for replication, see chapter 5.)' }
      ]
    },
    {
      id: 'btree-vs-lsm',
      title: 'Comparing B-trees and LSM-trees',
      tldr: 'Rule of thumb: LSM-trees write faster and use less space, B-trees read faster and give more predictable latency. Benchmarks depend on workload, so test with your own.',
      points: [
        'Write amplification = bytes written to disk per byte of user data. B-trees pay for the WAL plus whole-page rewrites; LSM-trees pay through repeated compaction.',
        'LSM-trees typically sustain higher write throughput (sequential, compact writes) and compress better with less fragmentation.',
        'LSM downside: compaction competes with queries for disk bandwidth, hurting p99 latency, and can fall behind a heavy write load.',
        'B-tree upside: each key exists in exactly one place, so range locks for transaction isolation attach directly to the tree.',
        'No universal winner. LSM is increasingly popular for new datastores; B-trees remain the default for relational databases.'
      ],
      blocks: [
        { t: 'p', x: 'The usual summary is that LSM-trees are faster for writes and B-trees are faster for reads, since an LSM read may need to check the memtable and several SSTables at different stages of compaction. But real benchmarks are sensitive to workload details, so treat this as a starting hypothesis.' },
        {
          t: 'table', q: true, head: ['Dimension', 'B-tree', 'LSM-tree'],
          rows: [
            ['Write path', 'Find page, overwrite it, plus WAL record', '✓ Append to WAL, insert in memtable, flush sequentially'],
            ['Write amplification', '⚠ Log plus a whole page for a few changed bytes (and splits)', '⚠ Data is rewritten at each compaction; depends on strategy'],
            ['Write throughput', '⚠ Random page writes', '✓ Usually higher: sequential, compact files'],
            ['Read latency', '✓ One lookup path, usually 3-4 pages', '⚠ Check memtable plus several SSTables (Bloom filters help)'],
            ['Range scans', '✓ Good, leaf pages in key order', '✓ Good, but merge across several files'],
            ['Space usage', '⚠ Fragmentation: split pages are partly empty', '✓ Compresses better, rewrites remove fragmentation'],
            ['Latency predictability', '✓ Steady', '⚠ Compaction can spike high percentiles'],
            ['Transaction locking', '✓ Each key in one place, locks attach to tree', '⚠ Several copies of a key across files']
          ],
          cap: 'LSM vs B-tree at a glance'
        },
        { t: 'h', x: 'LSM advantages in detail' },
        { t: 'ul', items: [
          '**Lower write amplification (often).** A B-tree writes every change at least twice (WAL plus page) and a whole page even if one row changed. LSM-trees also rewrite data, during compaction, but they write large sequential chunks.',
          '**Better compression, less fragmentation.** B-trees leave unused space inside split pages; LSM-trees periodically rewrite files and have lower storage overhead, especially with leveled compaction.',
          '**SSDs.** Their firmware already turns random writes into sequential ones internally, so the gap is smaller, but compact data and fewer bytes written still stretch I/O bandwidth and flash lifetime.'
        ] },
        { t: 'callout', kind: 'example', title: 'Write amplification in numbers', x: 'Update one 100-byte row in a B-tree: the engine rewrites the whole 4 KB page (about **40×** the data) and also writes a WAL record. In an LSM-tree the row is written once to the WAL and once to a flush, then rewritten each time compaction merges its file into a larger one. The total depends on tier or level settings and database size.' },
        { t: 'h', x: 'LSM downsides: compaction is not free' },
        {
          t: 'flow', q: true, cap: 'Disk bandwidth is shared between fresh writes and background compaction. If compaction cannot keep up, unmerged files accumulate.',
          cw: 184,
          nodes: [
            { id: 'wr', label: 'Incoming writes', sub: 'WAL + memtable flush', col: 0, row: 0, color: 'blue' },
            { id: 'cp', label: 'Background\ncompaction', sub: 'merges SSTables', col: 0, row: 1.2, color: 'amber' },
            { id: 'bw', label: 'Disk bandwidth', sub: 'finite', col: 1.8, row: 0.6, color: 'gray', shape: 'db' },
            { id: 'slow', label: 'Compaction falls\nbehind', col: 3, row: 0.6, color: 'amber' },
            { id: 'bad', label: 'Files pile up', sub: 'reads slower, disk fills', col: 4, row: 0.6, color: 'red' }
          ],
          edges: [
            { from: 'wr', to: 'bw' }, { from: 'cp', to: 'bw' },
            { from: 'bw', to: 'slow', label: 'too many\nwrites' },
            { from: 'slow', to: 'bad' }
          ]
        },
        { t: 'ul', items: [
          '**Tail latency.** A query may wait while the disk finishes an expensive compaction. Average latency barely moves, but high percentiles can be noticeably worse than with a B-tree.',
          '**Bandwidth split.** The bigger the database, the more bandwidth compaction needs. With heavy writes and poor tuning, compaction lags and the number of SSTables grows until you run out of disk.',
          '**No automatic brake.** The book notes SSTable engines typically do not throttle incoming writes when compaction lags, so monitor the backlog and SSTables per read explicitly.'
        ] },
        { t: 'callout', kind: 'tip', title: 'Where B-trees win', x: 'Each key exists in exactly one place in a B-tree, whereas an LSM-tree may hold several versions across segments. Relational databases implement isolation with **locks on key ranges**, and in a B-tree those locks can be attached right to the tree (more in chapter 7). That is a big reason B-trees stay ingrained in transactional databases.' },
        { t: 'callout', kind: 'interview', x: 'Pick by workload: *write-heavy ingest, time series, huge datasets* leans LSM (Cassandra, RocksDB, HBase); *read-heavy OLTP with strict transactions and predictable latency* leans B-tree (PostgreSQL, MySQL). Add “and I would benchmark with real traffic”, which is what the book itself says.' }
      ]
    },
    {
      id: 'secondary-indexes',
      title: 'Secondary, clustered and covering indexes',
      tldr: 'A secondary index finds rows by non-primary-key columns. Its entries point to a heap file, or carry the whole row (clustered), or carry some columns (covering) so the index alone can answer a query.',
      points: [
        'Primary key index identifies one row; secondary indexes (CREATE INDEX) cover other columns and speed joins and filters.',
        'Keys are not unique, so make each value a list of row IDs, or make each key unique by appending the row ID. B-trees and LSM-trees both work.',
        'Heap file: rows stored once, unordered; every index holds a pointer to the heap location. Used by PostgreSQL.',
        'Clustered index: the row lives inside the index (InnoDB primary key, SQL Server clustered index). Saves a hop; secondary indexes then point at the primary key.',
        'Covering index (index with included columns): stores some columns, so queries can be answered from the index alone.'
      ],
      blocks: [
        { t: 'p', x: 'A **primary key** index finds one row by its unique ID. You also want to find rows by other columns (`WHERE email = …`, `WHERE city = …`), and joins need an index on the join column. Those are **secondary indexes**. The only wrinkle compared with a primary index is that keys are not unique: many rows can share a value. Either store a list of matching row IDs as the value (like a full-text postings list) or append the row ID to the key to make it unique.' },
        { t: 'p', x: 'The interesting question is what an index entry’s **value** should be.' },
        {
          t: 'flow', q: true, cap: 'Top: heap file (PostgreSQL), one extra hop to the row. Bottom: clustered index (InnoDB), the row is stored in the primary-key index.',
          nodes: [
            { id: 'q1', label: 'WHERE\nemail = …', col: 0, row: 0, color: 'teal', shape: 'round' },
            { id: 'i1', label: 'Secondary index', sub: 'email → heap location', col: 1.3, row: 0, color: 'blue' },
            { id: 'h', label: 'Heap file', sub: 'unordered rows', col: 2.8, row: 0, color: 'gray', shape: 'db', w: 170 },
            { id: 'q2', label: 'WHERE\nemail = …', col: 0, row: 1.4, color: 'teal', shape: 'round' },
            { id: 'i2', label: 'Secondary index', sub: 'email → primary key', col: 1.3, row: 1.4, color: 'blue' },
            { id: 'pk', label: 'Primary-key index', sub: 'row lives inside', col: 2.8, row: 1.4, color: 'green', w: 170 }
          ],
          edges: [
            { from: 'q1', to: 'i1' }, { from: 'i1', to: 'h', label: 'extra hop' },
            { from: 'q2', to: 'i2' }, { from: 'i2', to: 'pk', label: 'look up key' }
          ]
        },
        {
          t: 'table', head: ['Index kind', 'Entry value', 'Reads', 'Writes and space'],
          rows: [
            ['Nonclustered (heap file)', 'Pointer to a row in the heap', '⚠ Extra hop to fetch the row', '✓ Data stored once; a grown row may need a forwarding pointer or index updates'],
            ['Clustered', 'The full row (or document)', '✓ Row found at the end of the index search', '⚠ Secondary indexes must reference the primary key; one clustered index per table'],
            ['Covering (included columns)', 'Some of the columns', '✓ Queries on those columns never touch the row', '⚠ Duplicated data: more storage and more write work']
          ],
          cap: 'Three places to keep the data'
        },
        { t: 'code', lang: 'sql', cap: 'A covering index: the query below is answered from the index alone (an “index-only scan”)', x: `-- PostgreSQL 11+ / SQL Server syntax\nCREATE INDEX idx_users_email\n  ON users (email) INCLUDE (display_name);\n\nSELECT display_name\nFROM users\nWHERE email = 'ada@example.com';   -- never visits the table` },
        { t: 'callout', kind: 'real', x: 'In **MySQL InnoDB** the primary key is always the clustered index and secondary indexes store the primary key value. **SQL Server** lets you choose one clustered index per table. **PostgreSQL** stores rows in a heap and all indexes point into it.' },
        { t: 'callout', kind: 'warn', title: 'Duplication has a price', x: 'Clustered and covering indexes copy data, which speeds reads but adds storage and write overhead, and the database must keep the copies consistent so applications never see a mismatch. With InnoDB, a **wide or random primary key** (like a random UUID) is copied into every secondary index and causes page splits, so key choice matters.' },
        { t: 'callout', kind: 'interview', x: 'When a read-heavy query is slow, mention covering indexes: add the filtered column as key and the selected columns as included columns, trading disk and write cost for single-index reads.' }
      ]
    },
    {
      id: 'multi-column-indexes',
      title: 'Multi-column and multi-dimensional indexes',
      tldr: 'A concatenated index sorts by (a, b), so it serves queries on a, or a plus b, but not b alone. Two-dimensional range queries (latitude and longitude) need spatial indexes such as R-trees.',
      points: [
        'Concatenated index: several columns appended into one key, like a phone book sorted by (last name, first name).',
        'Leftmost-prefix rule: usable for lastname, or lastname plus firstname; useless for firstname alone.',
        'A B-tree or LSM index cannot answer “latitude in range AND longitude in range” efficiently: it narrows by one dimension only.',
        'Options: map 2D to 1D with a space-filling curve, or use a spatial index (R-tree, e.g. PostGIS via PostgreSQL GiST).',
        'Multi-dimensional is not only geo: (date, temperature) or (red, green, blue) ranges benefit too.'
      ],
      blocks: [
        { t: 'p', x: 'A single key per row is not enough when a query filters on several columns at once. The most common fix is the **concatenated index**: glue the columns together in a defined order and sort by the combined key. A paper phone book is exactly this: an index from (*lastname*, *firstname*) to phone number.' },
        {
          t: 'table', q: true, head: ['Query on index (lastname, firstname)', 'Can the index help?'],
          rows: [
            ['lastname = \'Smith\'', '✓ Yes, all Smiths are adjacent'],
            ['lastname = \'Smith\' AND firstname = \'Ann\'', '✓ Yes, one tiny slice'],
            ['lastname = \'Smith\' AND firstname LIKE \'A%\'', '✓ Yes, a range inside the Smith block'],
            ['firstname = \'Ann\'', '✗ No, Anns are scattered across every last name'],
            ['lastname > \'S\' AND firstname = \'Ann\'', '⚠ Partly: range on lastname, then filter firstname']
          ],
          cap: 'Column order in the index definition decides what it can answer'
        },
        { t: 'callout', kind: 'tip', x: 'Rule of thumb for composite indexes: put **equality-filtered** columns first and the **range-filtered** column last, and order columns by how often they appear in queries.' },
        { t: 'h', x: 'When one sort order is not enough: 2D ranges' },
        { t: 'p', x: 'A map app asks: all restaurants inside the rectangle on screen. That is a range on latitude **and** a range on longitude. An index on latitude returns a horizontal strip of the planet; an index on longitude returns a vertical strip. Neither isolates the rectangle.' },
        { t: 'code', lang: 'sql', cap: 'The 2D range query a normal index cannot serve well', x: `SELECT * FROM restaurants\nWHERE latitude  > 51.4946 AND latitude  < 51.5079\n  AND longitude > -0.1162 AND longitude < -0.1004;` },
        {
          t: 'flow', q: true, cap: 'Only a multi-dimensional index returns the rectangle directly.',
          nodes: [
            { id: 'q', label: 'Map viewport', sub: 'lat range AND lon range', col: 0, row: 1, color: 'teal', shape: 'round' },
            { id: 'a', label: 'Index on latitude', sub: 'whole horizontal band', col: 2, row: 0, color: 'red', w: 180 },
            { id: 'b', label: 'Index on longitude', sub: 'whole vertical band', col: 2, row: 1, color: 'red', w: 180 },
            { id: 'c', label: 'R-tree / space-\nfilling curve', sub: 'just the rectangle', col: 2, row: 2, color: 'green', w: 180 }
          ],
          edges: [{ from: 'q', to: 'a' }, { from: 'q', to: 'b' }, { from: 'q', to: 'c', color: 'green' }]
        },
        { t: 'p', x: 'Two common answers. A **space-filling curve** folds the 2D plane into a single number so nearby points get nearby numbers, then a plain B-tree works. Or use a dedicated **spatial index** such as an **R-tree**, which groups nearby points into bounding boxes. PostGIS builds R-trees on top of PostgreSQL’s GiST index framework.' },
        { t: 'code', lang: 'sql', cap: 'PostGIS: a spatial index and a bounding-box query', x: `CREATE INDEX idx_restaurants_geo\n  ON restaurants USING gist (location);\n\nSELECT * FROM restaurants\nWHERE location && ST_MakeEnvelope(-0.1162, 51.4946, -0.1004, 51.5079, 4326);` },
        { t: 'callout', kind: 'example', title: 'Not just maps', x: 'Weather data: a 2D index on (*date*, *temperature*) finds readings from 2013 between 25 and 30 °C by narrowing both at once, instead of scanning all of 2013 and filtering, or all hot days of all years and filtering. A 3D index on (*red*, *green*, *blue*) finds products in a colour range. HyperDex uses this idea.' },
        { t: 'callout', kind: 'real', x: '**PostGIS** (R-trees via GiST), MySQL spatial indexes, and geo-search in Elasticsearch/Lucene all exist for this purpose. Concatenated indexes are what you create with `CREATE INDEX ON t (a, b)` in practically any SQL database.' }
      ]
    },
    {
      id: 'fulltext-fuzzy',
      title: 'Full-text search and fuzzy indexes',
      tldr: 'Exact-key indexes cannot find similar words or typos. Full-text engines use an inverted index (term → postings list of document IDs) on SSTable-like files, and automata for fuzzy matching by edit distance.',
      points: [
        'Regular indexes need exact keys or key ranges; they cannot find misspellings or synonyms.',
        'Full-text index = inverted index: key is a term, value is the postings list of documents containing it. Lucene stores this in SSTable-like segments merged in the background.',
        'Analysis adds linguistic smarts: synonyms, grammatical variants, words near each other.',
        'Typos: edit distance 1 means one letter added, removed or replaced. Lucene’s in-memory structure is a finite state automaton (like a trie), turned into a Levenshtein automaton.',
        'Elasticsearch and Solr are built on Lucene, so they inherit all of this.'
      ],
      blocks: [
        { t: 'p', x: 'Everything so far assumed you know the exact key. A search box does not work that way: users misspell, use plurals and expect “running” to match “run”. That needs different indexing, which is still built from familiar pieces (sorted files, merge in background).' },
        {
          t: 'flow', cw: 184, cap: 'Full-text pipeline: analyse documents into terms, store term → postings lists, answer queries by intersecting lists.',
          nodes: [
            { id: 'd', label: 'Documents', sub: 'web pages, products', col: 0, row: 0, color: 'teal' },
            { id: 'a', label: 'Analyse', sub: 'tokenise, lowercase, stem', col: 1.3, row: 0, color: 'purple' },
            { id: 'ix', label: 'Inverted index', sub: 'term → postings list', col: 2.6, row: 0, color: 'blue', shape: 'db' },
            { id: 'qq', label: 'Query terms', sub: 'look up each term', col: 4, row: 0, color: 'teal', shape: 'round', w: 140 },
            { id: 'res', label: 'Intersect lists', sub: 'documents with all terms', col: 2.6, row: 1.5, color: 'green' }
          ],
          edges: [
            { from: 'd', to: 'a', label: 'index' }, { from: 'a', to: 'ix' },
            { from: 'qq', to: 'ix', label: 'search' }, { from: 'ix', to: 'res', label: 'postings lists' }
          ]
        },
        {
          t: 'table', q: true, head: ['Term (sorted)', 'Postings list (document IDs)'],
          rows: [['car', '2'], ['fox', '1, 3'], ['jumps', '1'], ['quick', '2, 3'], ['red', '1, 2']],
          cap: 'Docs: 1 = “the red fox jumps”, 2 = “a quick red car”, 3 = “quick fox”. Query quick AND fox: [2, 3] ∩ [1, 3] = document 3'
        },
        { t: 'p', x: 'The term dictionary is a key-value structure with sorted keys, exactly like an SSTable. In Lucene it is stored in immutable segment files that are merged in the background, which is the LSM idea reused for search.' },
        { t: 'h', x: 'Fuzzy matching' },
        { t: 'p', x: 'To tolerate typos, Lucene can search for terms within a given **edit distance**: distance 1 means one letter inserted, deleted or substituted (*color* ↔ *colour*). Lucene’s sorted term dictionary needs a small in-memory index telling it where to look. Instead of LevelDB’s sparse list of keys, Lucene uses a **finite state automaton** over the characters (similar to a trie), which can be converted into a **Levenshtein automaton** that efficiently finds all terms within the allowed edit distance.' },
        { t: 'callout', kind: 'example', x: 'A user searches “colour” (British spelling). With fuzziness 1 the engine also returns documents that contain “color”, because one deletion transforms one into the other.' },
        { t: 'callout', kind: 'real', x: '**Lucene** powers Elasticsearch, OpenSearch and Solr. PostgreSQL has built-in full-text search (tsvector with a GIN inverted index) that works for smaller needs. Beyond this, fuzzy search shades into document classification and machine learning.' },
        { t: 'callout', kind: 'interview', x: 'In a design with search, say: the primary database is the source of truth, and a search index (Elasticsearch/OpenSearch) is **derived data** fed from it. It is eventually consistent, so the UI can briefly lag behind writes. We will return to this in chapters 11 and 12.' }
      ]
    },
    {
      id: 'in-memory-databases',
      title: 'Keeping everything in memory',
      tldr: 'If the dataset fits in RAM, you can skip disk-oriented structures. In-memory databases still get durability from logs, snapshots or replicas, and are faster mainly because they avoid encoding data for disk, not because they avoid reading it.',
      points: [
        'Disk structures exist to work around awkward disks; disks are kept for durability and low cost per GB, but RAM is getting cheaper and many datasets are small.',
        'Some in-memory stores are cache-only (Memcached): losing data on restart is fine.',
        'Durable ones use battery-backed RAM, an append-only log, periodic snapshots, or replication to other machines.',
        'Counterintuitive: the speed-up is not about skipping disk reads (the OS page cache already does that), it is skipping serialisation into disk formats.',
        'Bonus: easy to offer data structures such as priority queues and sets (Redis).'
      ],
      blocks: [
        { t: 'p', x: 'Everything so far was an answer to the limits of disks. As RAM gets cheaper and many datasets turn out to be small, it becomes practical to keep the **whole dataset in memory**, perhaps spread over several machines. Reads are then served from RAM; the disk is only used for durability.' },
        {
          t: 'flow', q: true, cap: 'An in-memory database still has a disk: as a recovery log and backup, never as the place reads are served from.',
          nodes: [
            { id: 'c', label: 'Client', col: 0, row: 1, color: 'teal', shape: 'round' },
            { id: 'm', label: 'In-memory data', sub: 'serves all reads', col: 1.4, row: 1, color: 'green' },
            { id: 'l', label: 'Append-only log', sub: 'every change', col: 3, row: 0, color: 'gray', shape: 'db' },
            { id: 's', label: 'Periodic snapshot', sub: 'faster restart', col: 3, row: 1, color: 'gray', shape: 'db' },
            { id: 'r', label: 'Replica', sub: 'another machine’s RAM', col: 3, row: 2, color: 'purple' }
          ],
          edges: [
            { from: 'c', to: 'm', label: 'read / write' },
            { from: 'm', to: 'l', style: 'dashed' }, { from: 'm', to: 's', style: 'dashed' },
            { from: 'm', to: 'r', style: 'dashed', label: 'replicate' }
          ]
        },
        {
          t: 'table', head: ['Product', 'What it is', 'Durability'],
          rows: [
            ['Memcached', 'In-memory key-value cache', '✗ None by design: data may be lost on restart'],
            ['Redis', 'Key-value with rich structures (sets, sorted sets, queues)', '⚠ Optional disk persistence, often asynchronous'],
            ['VoltDB, SingleStore (MemSQL), Oracle TimesTen', 'Relational, in-memory', '✓ Logs, snapshots and replication'],
            ['RAMCloud', 'Key-value, log-structured in RAM and on disk', '✓ Durable via a log']
          ],
          cap: 'Examples from the book (the first two are still ubiquitous)'
        },
        { t: 'callout', kind: 'key', q: true, title: 'Why in-memory is really faster', x: 'Not because disks are never read. A disk-based engine with enough RAM serves reads from the OS page cache anyway. The win is that an in-memory database **does not have to convert its data structures into a format that can be written to disk** (and parse it back).' },
        { t: 'callout', kind: 'gotcha', x: 'On restart an in-memory database must reload its state from disk or from a replica, so recovery time grows with data size. Writing a log to disk does not make it a disk database: reads still come entirely from RAM, and the log also makes backups and inspection easy.' },
        { t: 'callout', kind: 'interview', x: 'Using Redis as a *cache* (loss acceptable, rebuild from the source of truth) is a very different decision from using it as a *primary store*, where you need persistence settings and replicas, and must accept weaker durability if disk writes are asynchronous.' },
        { t: 'details', title: 'Go deeper: anti-caching and non-volatile memory', blocks: [
          { t: 'p', x: '**Anti-caching** lets an in-memory design handle datasets larger than RAM: evict the least recently used *records* (not whole OS pages) to disk and load them back on demand, which is finer-grained than OS swap. Indexes must still fit in memory, like Bitcask’s hash map.' },
          { t: 'p', x: '**Non-volatile memory** (NVM) may eventually blur the line between RAM and disk and would require further storage-engine redesign; at the time of the book it was still a research area.' }
        ] }
      ]
    },
    {
      id: 'oltp-vs-olap',
      title: 'Transaction processing or analytics? (OLTP vs OLAP)',
      tldr: 'OLTP: many small, key-based reads and writes from users. OLAP: few huge scans that aggregate a handful of columns across millions of rows. Different access patterns need different storage engines.',
      points: [
        'A “transaction” here only means a low-latency group of reads and writes, not necessarily ACID.',
        'OLTP: fetch or change a few records by key via an index; latest state; GB to TB; seek time is the bottleneck.',
        'OLAP: scan huge numbers of rows, read few columns, compute count/sum/avg; history of events; TB to PB; disk bandwidth is the bottleneck.',
        'SQL serves both, but internals diverge, which is why companies split analytics into a separate data warehouse.',
        'Pick the storage engine from the workload, not the query language.'
      ],
      blocks: [
        { t: 'p', x: 'The word *transaction* stuck from the days when each database write was a business transaction (a sale, a payment). Today it simply means an interactive application reading and writing records with low latency: **online transaction processing (OLTP)**. Analytics looks completely different: **online analytic processing (OLAP)**.' },
        {
          t: 'table', q: true, head: ['Property', 'OLTP', 'OLAP'],
          rows: [
            ['Main read pattern', 'A few records per query, fetched by key', 'Aggregate over a huge number of records'],
            ['Main write pattern', 'Random-access, low-latency writes from user input', 'Bulk import (ETL) or event stream'],
            ['Used by', 'End user or customer, via a web app', 'Internal analyst, for decision support'],
            ['Data represents', 'Latest state (current point in time)', 'History of events over time'],
            ['Dataset size', 'Gigabytes to terabytes', 'Terabytes to petabytes'],
            ['Bottleneck', 'Disk seek time', 'Disk bandwidth'],
            ['Typical storage', 'B-tree or LSM-tree, row-oriented', 'Column-oriented']
          ],
          cap: 'The book’s Table 3-1, plus bottleneck and storage'
        },
        { t: 'tabs', tabs: [
          { label: 'OLTP query', blocks: [{ t: 'code', lang: 'sql', x: `-- one row, found by key, via an index\nSELECT * FROM orders WHERE order_id = 91724;\n\nUPDATE accounts SET balance = balance - 20 WHERE id = 7;` }] },
          { label: 'OLAP query', blocks: [{ t: 'code', lang: 'sql', x: `-- millions of rows, two columns, one aggregate\nSELECT store_id, SUM(net_price)\nFROM fact_sales\nWHERE sale_date BETWEEN '2013-01-01' AND '2013-01-31'\nGROUP BY store_id;` }] }
        ], q: true },
        { t: 'callout', kind: 'example', title: 'Typical analytic questions', x: 'What was each store’s total revenue in January? How many more bananas than usual did we sell during the promotion? Which baby-food brand is most often bought together with brand X diapers? Analysts write these, and they feed business-intelligence reports.' },
        { t: 'callout', kind: 'warn', x: 'Running heavy analytic scans on your OLTP primary competes with user requests for I/O and can hurt latency of live transactions. That risk is the origin of the next topic: the data warehouse.' },
        { t: 'callout', kind: 'note', x: 'The boundary between OLTP and OLAP is not always sharp, and the “online” in OLAP is vague (it hints that analysts query interactively rather than only reading predefined reports). Use the access pattern, not the label.' },
        { t: 'callout', kind: 'interview', x: 'First clarifying question in a data-heavy design: *who* reads the data and *what does one query touch*? One user’s record by ID means an OLTP store; a dashboard summing a year of events means an OLAP store.' }
      ]
    },
    {
      id: 'data-warehousing',
      title: 'Data warehouses and ETL',
      tldr: 'A data warehouse is a separate, read-only copy of all your OLTP data in an analysis-friendly shape, loaded by ETL, so analysts can run heavy queries without hurting production.',
      points: [
        'A company runs dozens of OLTP systems (web shop, point of sale, inventory, HR). They must stay fast and available, so DBAs guard them from expensive ad hoc scans.',
        'The warehouse is a separate database holding a read-only copy of data from all of them.',
        'ETL: Extract (periodic dump or change stream) → Transform (clean, reshape) → Load into the warehouse.',
        'Because the warehouse is separate, it can use storage and indexing built for analytics instead of OLTP indexes.',
        'Warehouses are typically relational (SQL); many products now run OLTP and analytics as two engines behind one SQL interface.'
      ],
      blocks: [
        { t: 'p', x: 'Big companies run many independent transactional systems, each owned by a different team and tuned for low latency and high availability. Nobody wants an analyst’s query scanning half of the orders table on the live checkout database. The classic answer, from the late 1980s onward: give analysts **their own database**, the **data warehouse**.' },
        {
          t: 'flow', q: true, cw: 184, cap: 'ETL: extract from each OLTP system, transform into an analysis-friendly schema, load into the warehouse.',
          nodes: [
            { id: 'o1', label: 'Web shop DB', col: 0, row: 0, color: 'gray', shape: 'db' },
            { id: 'o2', label: 'Point-of-sale DB', col: 0, row: 1, color: 'gray', shape: 'db' },
            { id: 'o3', label: 'Inventory DB', col: 0, row: 2, color: 'gray', shape: 'db' },
            { id: 'etl', label: 'ETL', sub: 'clean + reshape', col: 1.5, row: 1, color: 'amber' },
            { id: 'dw', label: 'Data warehouse', sub: 'read-only copy', col: 2.8, row: 1, color: 'blue', shape: 'db' },
            { id: 'bi', label: 'Analysts / BI', sub: 'ad hoc SQL', col: 4, row: 1, color: 'teal', shape: 'round', w: 140 }
          ],
          groups: [{ label: 'OLTP systems', nodes: ['o1', 'o2', 'o3'], color: 'gray' }],
          edges: [
            { from: 'o1', to: 'etl', label: 'dump or\nchange stream' }, { from: 'o2', to: 'etl' }, { from: 'o3', to: 'etl' },
            { from: 'etl', to: 'dw', label: 'bulk load' }, { from: 'dw', to: 'bi', label: 'SQL' }
          ]
        },
        {
          t: 'steps', items: [
            { title: 'Extract', x: 'Pull data from each OLTP system, either as a periodic dump or as a continuous stream of updates.' },
            { title: 'Transform', x: 'Clean it, deduplicate, convert to a common analysis-friendly schema (see star schemas next).' },
            { title: 'Load', x: 'Bulk-load into the warehouse, where analysts query it with no impact on OLTP.' }
          ]
        },
        { t: 'h', x: 'Why a separate system pays off' },
        { t: 'p', x: 'The biggest benefit is not just isolation. The warehouse can be **optimised for analytic access patterns**. The indexes from the first half of this chapter (hash, LSM, B-tree) are great for finding a few records and poor at crunching billions of rows. The rest of the chapter is about what analytic engines do instead.' },
        {
          t: 'table', head: ['', 'OLTP database', 'Data warehouse'],
          rows: [
            ['Purpose', 'Run the application', 'Answer questions about the business'],
            ['Data', 'Current state, one source', 'History, integrated from many sources'],
            ['Writes', 'Many small ones from users', 'Bulk loads from ETL; read-only for analysts'],
            ['Queries', 'Known, short, by key', 'Unpredictable, long, scan-heavy'],
            ['Impact of a heavy query', '✗ Slows real customers', '✓ Affects only analysts']
          ],
          cap: 'Same SQL interface, very different insides'
        },
        { t: 'callout', kind: 'real', x: 'Classic warehouses: Teradata, Vertica, SAP HANA, Amazon Redshift (a hosted ParAccel). SQL-on-Hadoop projects: Hive, Spark SQL, Impala, Presto, Drill (some inspired by Google’s Dremel). Today you will also see cloud warehouses such as BigQuery and Snowflake, and engines such as ClickHouse and DuckDB.' },
        { t: 'callout', kind: 'tip', title: 'Do you need one?', x: 'Small companies with few systems and little data can run analytics on a SQL database (often a read replica) or even a spreadsheet. A warehouse matters when many OLTP sources must be integrated and the data is large.' },
        { t: 'callout', kind: 'note', x: 'Many pipelines today load raw data first and transform inside the warehouse (**ELT**), but the idea is the same: land OLTP data in an engine built for analytics.' },
        { t: 'callout', kind: 'interview', x: 'If a candidate design has analysts or dashboards querying the production database, flag it. Propose CDC or periodic export into a warehouse so analytics cannot starve user traffic.' }
      ]
    },
    {
      id: 'star-snowflake',
      title: 'Star and snowflake schemas',
      tldr: 'Star schema: a huge fact table with one row per event, holding foreign keys to small dimension tables (who, what, where, when). Snowflake schemas normalise dimensions further.',
      points: [
        'Analytics data models are formulaic: dimensional modelling around a central fact table.',
        'Fact table: one row per event (a sale, a page view). Keep events individual for maximum flexibility. Can be 100+ columns and petabytes.',
        'Fact columns are either measures (price, quantity, cost) or foreign keys to dimension tables.',
        'Dimension tables describe who/what/where/when/how/why: product, store, customer, promotion, even the date.',
        'Snowflake: dimensions split into sub-dimensions (brand, category). More normalised, but analysts usually prefer the simpler star.'
      ],
      blocks: [
        { t: 'p', x: 'In OLTP, data models vary a lot (relational, document, graph). In analytics there is much less diversity: most warehouses follow the same template, the **star schema** (also called dimensional modelling). The name comes from the diagram: a fact table in the middle with dimension tables as rays.' },
        {
          t: 'flow', q: true, cap: 'A grocery star schema. Every sale is one row in fact_sales; foreign keys fan out to the dimensions.',
          nodes: [
            { id: 'f', label: 'fact_sales', sub: 'one row per product sold', col: 2, row: 1, color: 'blue', w: 200, h: 70 },
            { id: 'p', label: 'dim_product', sub: 'sku, brand, category', col: 2, row: 0, color: 'purple' },
            { id: 'd', label: 'dim_date', sub: 'weekday, holiday, quarter', col: 0.3, row: 1, color: 'purple' },
            { id: 's', label: 'dim_store', sub: 'city, size, has bakery', col: 3.7, row: 1, color: 'purple' },
            { id: 'pr', label: 'dim_promotion', sub: 'name, ad type', col: 0.9, row: 2, color: 'purple' },
            { id: 'c', label: 'dim_customer', sub: 'name, segment', col: 3.1, row: 2, color: 'purple' }
          ],
          edges: [
            { from: 'f', to: 'p', label: 'product_sk' }, { from: 'f', to: 'd', label: 'date_key' }, { from: 'f', to: 's', label: 'store_sk' },
            { from: 'f', to: 'pr', label: 'promotion_sk' }, { from: 'f', to: 'c', label: 'customer_sk' }
          ]
        },
        { t: 'p', x: 'A **fact table** row represents an event that happened (here, a customer buying a product). Facts are stored as individual events so analysts can slice any way later, which is why this table gets huge: big retailers hold tens of petabytes of it. Some fact columns are measures such as sale price or cost (so profit margin can be derived); others are foreign keys to **dimension tables**.' },
        { t: 'p', x: 'Dimensions are the *who, what, where, when, how and why* of the event. They are small (millions of rows) but can be very wide: `dim_store` may include square footage, bakery yes/no, last-remodel date. Even **date** is a dimension, so you can ask “sales on public holidays vs normal days”.' },
        {
          t: 'table', head: ['', 'Fact table', 'Dimension table'],
          rows: [
            ['Rows represent', 'Events (a sale, a click)', 'Entities (a product, a store, a day)'],
            ['Size', 'Billions of rows, petabytes', 'Thousands to millions of rows'],
            ['Columns', 'Foreign keys plus numeric measures; often 100+', 'Descriptive attributes; can also be wide'],
            ['Grows by', 'Appending new events constantly', 'Slowly, by adding or editing entities']
          ],
          cap: 'Two kinds of table'
        },
        { t: 'h', x: 'Snowflake: normalise the dimensions' },
        {
          t: 'flow', cap: 'In a snowflake schema, dim_product refers to separate brand and category tables instead of storing them inline.',
          nodes: [
            { id: 'f', label: 'fact_sales', col: 0, row: 0.5, color: 'blue' },
            { id: 'p', label: 'dim_product', col: 1.5, row: 0.5, color: 'purple' },
            { id: 'b', label: 'dim_brand', col: 3, row: 0, color: 'purple' },
            { id: 'k', label: 'dim_category', col: 3, row: 1, color: 'purple' }
          ],
          edges: [{ from: 'f', to: 'p' }, { from: 'p', to: 'b', label: 'brand_id' }, { from: 'p', to: 'k', label: 'category_id' }]
        },
        {
          t: 'compare',
          left: { title: 'Star schema', points: ['+ Simple: one join per dimension', '+ Easier for analysts and BI tools', '- Duplicated attribute text (brand, category repeated)'] },
          right: { title: 'Snowflake schema', points: ['+ More normalised, less duplication', '- More joins, more complex queries', 'Usually the star is preferred for simplicity'] }
        },
        { t: 'callout', kind: 'example', x: '“Did we sell more fresh fruit or candy on weekends in 2013?” joins `fact_sales` with `dim_date` (weekday, year) and `dim_product` (category), filters, then sums `quantity`. Only three of the fact table’s 100+ columns are needed. That observation leads directly to column-oriented storage.' },
        { t: 'callout', kind: 'tip', x: 'The `_sk` suffix in names like `product_sk` stands for *surrogate key*: a warehouse-assigned ID, independent of the product ID in the OLTP system.' },
        { t: 'callout', kind: 'interview', x: 'Asked to design analytics for an e-commerce or ads product? Sketch a fact table (one row per order line or impression) and dimensions (date, product, customer, campaign, region), then say how it would be stored column-wise.' }
      ]
    },
    {
      id: 'column-storage',
      title: 'Column-oriented storage',
      tldr: 'Instead of storing a row’s values together, store each column’s values together (one file per column). A query that touches 3 of 100+ columns reads only those 3 files.',
      points: [
        'Analytic queries touch millions of rows but only 4 or 5 of the 100+ columns of a fact table.',
        'Row-oriented storage must load whole rows, parse them and discard most of what it read, even with an index.',
        'Column-oriented: one file per column, all in the same row order, so the k-th value of each file belongs to row k.',
        'Reassemble a row by taking the k-th entry from every column file.',
        'Not the same as Bigtable-style column families; those still store whole rows together.'
      ],
      blocks: [
        { t: 'p', x: 'Look at what a typical analytic query reads. This one scans every fruit or candy sale in 2013, a lot of rows, but only three columns of `fact_sales`: `date_key`, `product_sk`, `quantity`.' },
        { t: 'code', lang: 'sql', cap: 'The book’s example query', x: `SELECT dim_date.weekday, dim_product.category,\n       SUM(fact_sales.quantity) AS quantity_sold\nFROM fact_sales\n  JOIN dim_date    ON fact_sales.date_key   = dim_date.date_key\n  JOIN dim_product ON fact_sales.product_sk = dim_product.product_sk\nWHERE dim_date.year = 2013\n  AND dim_product.category IN ('Fresh fruit', 'Candy')\nGROUP BY dim_date.weekday, dim_product.category;` },
        { t: 'p', x: 'A row store (OLTP databases, document stores) keeps all values of a row next to each other. Even with an index on `date_key`, it must load every matching row, all 100+ attributes, into memory, parse them, and throw most of them away. A **column store** inverts the layout.' },
        {
          t: 'flow', q: true, cap: 'The same data on disk. The query needs product_sk and quantity only: the row layout reads everything, the column layout skips the rest.',
          cw: 184,
          nodes: [
            { id: 'r1', label: 'Row 1', sub: 'date|prod|store|qty|price', col: 0, row: 0, color: 'amber' },
            { id: 'r2', label: 'Row 2', sub: 'date|prod|store|qty|price', col: 1, row: 0, color: 'amber' },
            { id: 'r3', label: 'Row 3', sub: 'date|prod|store|qty|price', col: 2, row: 0, color: 'amber' },
            { id: 'r4', label: 'Row 4', sub: 'date|prod|store|qty|price', col: 3, row: 0, color: 'amber' },
            { id: 'r5', label: '… billions', sub: 'all columns of each row', col: 4, row: 0, color: 'amber' },
            { id: 'c1', label: 'date_key', sub: 'skipped', col: 0, row: 1.6, color: 'gray', shape: 'db' },
            { id: 'c2', label: 'product_sk', sub: 'read', col: 1, row: 1.6, color: 'green', shape: 'db' },
            { id: 'c3', label: 'store_sk', sub: 'skipped', col: 2, row: 1.6, color: 'gray', shape: 'db' },
            { id: 'c4', label: 'quantity', sub: 'read', col: 3, row: 1.6, color: 'green', shape: 'db' },
            { id: 'c5', label: 'net_price', sub: 'skipped', col: 4, row: 1.6, color: 'gray', shape: 'db' }
          ],
          groups: [
            { label: 'Row store: whole rows together, so every column is read', nodes: ['r1', 'r2', 'r3', 'r4', 'r5'], color: 'amber' },
            { label: 'Column store: one file per column, read only what the query needs', nodes: ['c1', 'c2', 'c3', 'c4', 'c5'], color: 'green' }
          ],
          edges: []
        },
        { t: 'widget', name: 'columnar', q: true, cap: 'Try: toggle Row store / Column store and run SUM(quantity) WHERE product_sk = 31. Then try SELECT * for one row and see who wins.' },
        { t: 'p', x: 'This layout relies on every column file holding rows in the **same order**. The 23rd entry in the `date_key` file and the 23rd in the `quantity` file belong to row 23. That is how a full row is reassembled when needed.' },
        {
          t: 'compare',
          left: { title: 'Row-oriented', sub: 'PostgreSQL, MySQL, MongoDB', points: ['+ Fast to fetch or write one whole row', '+ Fits OLTP: point lookups, inserts, updates', '- Reads every column when scanning'] },
          right: { title: 'Column-oriented', sub: 'Redshift, Vertica, ClickHouse, Parquet files', points: ['+ Reads only the needed columns', '+ Compresses very well (next topic)', '- Whole-row access and single-row writes are expensive'] }
        },
        { t: 'callout', kind: 'gotcha', title: 'Column families are not column-oriented', x: 'Cassandra and HBase have “column families”, inherited from Bigtable. Inside a column family they store all columns of a row together with the row key, and they do not use column compression. The Bigtable model is still mostly **row-oriented**.' },
        { t: 'callout', kind: 'real', x: '**Parquet** and **ORC** are columnar file formats (Parquet supports nested/document data, based on Google’s Dremel). Columnar engines: Redshift, Vertica, BigQuery, Snowflake, ClickHouse, DuckDB.' },
        { t: 'callout', kind: 'note', x: 'Dimension tables are usually small (millions of rows), so the column-store discussion focuses on the fact tables with trillions of rows.' }
      ]
    },
    {
      id: 'column-compression',
      title: 'Column compression: bitmaps and run-length encoding',
      tldr: 'A column often has few distinct values compared with the number of rows, so it compresses extremely well. Bitmap encoding makes one bitmap per distinct value; run-length encoding squeezes sparse bitmaps.',
      points: [
        'Compression cuts disk bandwidth on top of skipping unneeded columns.',
        'Bitmap encoding: for a column with n distinct values, create n bitmaps, one bit per row (1 = this row has the value).',
        'If n is large, bitmaps are mostly zeros; run-length encode them (store lengths of 0-runs and 1-runs).',
        'Queries become cheap bitwise ops: IN (a, b) = OR the bitmaps; col1 = x AND col2 = y = AND the bitmaps.',
        'Works because every column keeps rows in the same order.'
      ],
      blocks: [
        { t: 'p', x: 'Look at a column: billions of sales but only ~100,000 distinct products, a `country` column with ~200 values, a `store_sk` with a few hundred. The values repeat a lot, which is ideal for compression. The technique the book highlights is **bitmap encoding**.' },
        {
          t: 'table', q: true, head: ['Value of product_sk', 'Bitmap (one bit per row)', 'Run-length encoded'],
          rows: [
            ['30', '1100000000', '0 zeros, 2 ones, 8 zeros'],
            ['31', '0011100000', '2 zeros, 3 ones, 5 zeros'],
            ['68', '0000010000', '5 zeros, 1 one, 4 zeros'],
            ['69', '0000001111', '6 zeros, 4 ones']
          ],
          cap: 'Column product_sk = 30, 30, 31, 31, 31, 68, 69, 69, 69, 69 (10 rows). Each row has a 1 in exactly one bitmap.'
        },
        { t: 'widget', name: 'columnar', q: true, cap: 'Try: open the Compression tab to see one bitmap per distinct value and the run-length encoding of one of them.' },
        { t: 'p', x: 'With few distinct values (say ~200 countries) store bitmaps as plain bits, one per row per value. With many distinct values the bitmaps are **sparse**, mostly zeros, so you additionally run-length encode them: instead of listing every 0, store “skip 2, then 3 ones, then skip 5”. A billion-row column can shrink to a tiny fraction of its size.' },
        { t: 'h', x: 'Queries become bitwise operations' },
        { t: 'code', lang: 'text', cap: 'Using the bitmaps above (and a store_sk = 3 bitmap)', x: `WHERE product_sk IN (30, 68)        -- OR the bitmaps\n  30 : 1100000000\n  68 : 0000010000\n  OR : 1100010000   -> rows 0, 1, 5\n\nWHERE product_sk = 31 AND store_sk = 3   -- AND the bitmaps\n  31 : 0011100000\n  s3 : 1110011100\n  AND: 0010000000   -> row 2` },
        { t: 'p', x: 'The k-th bit of one column’s bitmap is the same row as the k-th bit of another column’s bitmap, because all columns share one row order. That is what makes the AND across columns valid.' },
        { t: 'callout', kind: 'gotcha', x: 'Bitmaps suit **low-cardinality** columns (country, status, product category). A near-unique column such as a user ID would need a bitmap per row, which is pointless; other encodings (delta, dictionary) handle those.' },
        { t: 'callout', kind: 'real', x: 'Parquet and ORC combine dictionary encoding, run-length encoding and bit-packing. Search and analytics engines such as Lucene and Druid use compressed bitmaps (Roaring bitmaps) for filters.' },
        { t: 'details', title: 'Go deeper: other schemes', blocks: [
          { t: 'p', x: 'There are many compression schemes for different data: **dictionary encoding** replaces repeated strings with small integers; **delta encoding** stores differences for slowly changing numbers or timestamps; **bit-packing** uses only as many bits as the value range needs. Column stores pick per column and can chain them.' }
        ] }
      ]
    },
    {
      id: 'vectorized-processing',
      title: 'Memory bandwidth and vectorised processing',
      tldr: 'Disk is not the only bottleneck. Columnar chunks that fit in the CPU’s L1 cache can be processed in tight loops (SIMD, no per-row function calls). That is vectorised processing.',
      points: [
        'For scans over millions of rows the bottleneck also includes memory-to-CPU-cache bandwidth, branch mispredictions and pipeline bubbles.',
        'Columnar layout feeds the CPU contiguous values of one type, in chunks that fit L1 cache.',
        'Compression means more rows fit in the same cache.',
        'Operators like bitwise AND/OR work directly on compressed chunks in a tight loop, using SIMD instructions.',
        'Contrast with row-at-a-time engines that call functions and test conditions for each record.'
      ],
      blocks: [
        { t: 'p', x: 'Once data is compressed and only the needed columns are read, the next bottleneck shows up: getting data from main memory into the CPU cache and keeping the CPU’s instruction pipeline full. Column stores help here too. A chunk of one column’s values, compressed, fits comfortably in the **L1 cache** and can be crunched by a tight loop with no function calls and few branches. CPUs run such loops much faster than code that makes a function call and several conditional checks for every row.' },
        {
          t: 'compare', q: true,
          left: { title: 'Row at a time', sub: 'classic interpreter style', points: ['- Function call and branches per record', '- Touches all fields, wastes cache lines', '- Poor use of CPU pipeline and SIMD'] },
          right: { title: 'Vectorised (column chunks)', sub: 'MonetDB/X100 style', points: ['+ Tight loop over thousands of same-typed values', '+ Hot in L1 cache, branch-free where possible', '+ SIMD: one instruction handles many values', '+ Bitwise AND/OR run directly on compressed data'] }
        },
        { t: 'code', lang: 'python', cap: 'Illustration (NumPy-flavoured pseudocode)', x: `# row at a time: a call and a branch for every row\ntotal = 0\nfor row in rows:\n    if row.product_sk == 31:\n        total += row.quantity\n\n# vectorised: one pass over column chunks, no per-row calls\nmask  = product_sk_chunk == 31          # compare thousands of values\ntotal = quantity_chunk[mask].sum()      # aggregate selected values` },
        { t: 'callout', kind: 'key', x: 'Column-oriented layout is not only about reading fewer bytes from disk. It also lets the **execution engine** process data in cache-friendly, SIMD-friendly batches.' },
        { t: 'callout', kind: 'real', x: 'Vectorised execution is the core of modern analytic engines such as ClickHouse, DuckDB and MonetDB (whose X100 research prototype popularised it), and most columnar warehouses.' }
      ]
    },
    {
      id: 'column-sort-order',
      title: 'Sort order in column storage',
      tldr: 'Column stores can keep whole rows sorted by chosen columns (like SSTables). It narrows range scans and makes the first sort column compress to almost nothing. Several sort orders can be kept as replicas.',
      points: [
        'Insertion order is simplest, but you can impose an order and use it as an index.',
        'Sort whole rows, not columns independently, otherwise you lose which values belong to the same row.',
        'The admin picks sort keys from common queries: date first (for range filters), then product.',
        'The first sort column forms long runs of equal values and run-length encodes down to kilobytes; later keys compress less.',
        'Store the same data sorted in different ways on different replicas (C-Store, Vertica); each query picks the best copy.'
      ],
      blocks: [
        { t: 'p', x: 'In a column store you are free to choose the row order. Insertion order makes appends trivial, but a deliberate sort order helps queries. If most queries filter by date range, make `date_key` the first sort key and the engine scans only the matching slice of every column.' },
        { t: 'callout', kind: 'warn', title: 'Sort rows, never columns', x: 'Sorting each column on its own would destroy the “k-th entry of each file is row k” rule, and you could no longer reassemble rows. The data is sorted **one entire row at a time**, even though it is stored by column.' },
        {
          t: 'table', q: true, head: ['Position', 'date_key (insert order)', 'product_sk (insert order)', 'date_key (sorted)', 'product_sk (sorted)'],
          rows: [
            ['1', '3', '69', '1', '31'], ['2', '1', '31', '1', '31'], ['3', '2', '69', '1', '69'], ['4', '1', '69', '2', '31'],
            ['5', '3', '31', '2', '69'], ['6', '2', '31', '3', '31'], ['7', '1', '31', '3', '69'], ['8', '3', '69', '3', '69']
          ],
          cap: 'Sorted by (date_key, product_sk): date_key becomes 1,1,1,2,2,3,3,3, so run-length encoding stores just “1×3, 2×2, 3×3”'
        },
        { t: 'p', x: 'A second sort key breaks ties: with `date_key` first and `product_sk` second, all sales of one product on one day sit together, which helps queries that group or filter by product within a date range. The compression benefit is strongest on the first key. The second and third are more jumbled, and later columns look essentially random, but sorting the first few columns still pays off.' },
        { t: 'h', x: 'Several sort orders at once' },
        { t: 'p', x: 'Different queries like different orders, and warehouses already replicate data to several machines for fault tolerance. So store each replica in a **different sort order** and route each query to the replica that suits it. C-Store introduced this and Vertica adopted it.' },
        {
          t: 'compare',
          left: { title: 'Row store: secondary indexes', points: ['Rows kept in one place (heap file or clustered index)', 'Secondary indexes hold **pointers** to the rows', '- Extra hop to fetch rows'] },
          right: { title: 'Column store: several sort orders', points: ['Each copy holds the actual values, fully sorted', 'There are no pointers into other data', '+ Scan the best-matching copy directly', '- Extra full copies of the data'] }
        },
        { t: 'callout', kind: 'real', x: 'The same idea appears as `ORDER BY` in ClickHouse tables, `SORTKEY` in Redshift, clustering keys in Snowflake and BigQuery, and projections in Vertica.' },
        { t: 'callout', kind: 'tip', x: 'Choose first sort keys that appear in most `WHERE` clauses and have few distinct values (a date or a tenant ID); they filter best and compress best.' }
      ]
    },
    {
      id: 'writing-column-stores',
      title: 'Writing to column-oriented storage',
      tldr: 'You cannot insert into the middle of compressed, sorted column files. Column stores write like LSM-trees: buffer in a sorted in-memory store, then merge into new column files in bulk.',
      points: [
        'Columnar layout, compression and sorting speed up reads but make writes harder.',
        'Update-in-place (B-tree style) does not work: inserting a row in a sorted table means rewriting every column file.',
        'Solution: all writes go to an in-memory sorted store; when large enough, merge with the disk columns into new files in bulk.',
        'Queries read both the on-disk columns and the recent in-memory writes and combine them.',
        'The user sees inserts, updates and deletes reflected immediately; the query optimiser hides the split. This is what Vertica does.'
      ],
      blocks: [
        { t: 'p', x: 'Warehouses mostly serve large reads, so these optimisations are worth it, but writes pay for them. Rows are identified by position within a column and the files are compressed and sorted. Inserting one row in the middle means touching **every** column file consistently, so B-tree-style update-in-place is out.' },
        { t: 'p', x: 'The fix is the one you already know: the LSM-tree. Writes go to an in-memory structure that is kept sorted (it does not matter whether it is row- or column-oriented). When enough accumulates it is merged with the on-disk column files and written out as **new files in bulk**.' },
        {
          t: 'flow', q: true, cap: 'The LSM idea applied to column files. Queries combine in-memory and on-disk data; the optimiser hides the join.',
          nodes: [
            { id: 'w', label: 'Inserts, updates,\ndeletes', col: 0, row: 0.5, color: 'teal', shape: 'round' },
            { id: 'm', label: 'In-memory store', sub: 'sorted, recent writes', col: 1.5, row: 0.5, color: 'amber' },
            { id: 'd', label: 'Column files', sub: 'compressed, sorted', col: 3.2, row: 0.5, color: 'blue', shape: 'db' },
            { id: 'q', label: 'Analyst query', sub: 'sees both', col: 2.3, row: 2, color: 'teal', shape: 'round' }
          ],
          edges: [
            { from: 'w', to: 'm', label: 'write' },
            { from: 'm', to: 'd', label: 'merge in bulk\n(new files)', color: 'blue' },
            { from: 'q', to: 'm', label: 'recent' }, { from: 'q', to: 'd', label: 'bulk' }
          ]
        },
        { t: 'callout', kind: 'example', x: 'A row inserted one second ago sits only in the in-memory store. A dashboard query reads the big on-disk columns plus that small memory buffer and combines them, so the analyst sees the new row immediately, even though it has not yet been merged into the column files.' },
        { t: 'callout', kind: 'warn', title: 'Why tiny inserts hurt', x: 'Each flush produces new immutable files that must later be merged. Many tiny inserts mean many tiny files and a lot of merge work, so column stores like to receive **large batches**, usually through ETL or a stream.' },
        { t: 'callout', kind: 'real', x: 'Vertica works this way, as the book notes. ClickHouse’s MergeTree engine creates a sorted “part” for every insert batch and merges parts in the background, the same pattern.' }
      ]
    },
    {
      id: 'aggregation-cubes',
      title: 'Aggregation: materialised views and data cubes',
      tldr: 'If many queries need the same SUM or COUNT, precompute it. A materialised view stores a query’s results on disk; a data cube is a grid of aggregates over dimensions. Fast reads, less flexibility, extra write cost.',
      points: [
        'Warehouse queries are full of COUNT, SUM, AVG, MIN, MAX; recomputing over raw data every time is wasteful.',
        'Virtual view = saved query, expanded at read time. Materialised view = stored copy of the results, which must be updated when the data changes.',
        'Refresh makes writes more expensive, so materialised views are rare in OLTP and more sensible in read-heavy warehouses.',
        'Data cube (OLAP cube): a grid of aggregates for combinations of dimensions, e.g. date × product, with totals along each axis.',
        'Trade-off: instant answers for built-in dimensions, no way to answer questions that need raw data. Keep raw facts; use cubes as accelerators.'
      ],
      blocks: [
        { t: 'p', x: 'Not every query should chew through billions of raw rows. If dashboards keep asking for “revenue per store per day”, cache that.' },
        {
          t: 'compare', q: true,
          left: { title: 'Virtual view', sub: 'a saved query', points: ['Contents = the query’s result, computed when read', '+ Always fresh', '- Same cost as running the query yourself'] },
          right: { title: 'Materialised view', sub: 'a stored copy of the result', points: ['Result written to disk', '+ Reads are fast, like reading a table', '- Must be refreshed when base data changes', '- Extra storage and write cost'] }
        },
        { t: 'code', lang: 'sql', cap: 'PostgreSQL syntax: refreshes are explicit; other databases can update views incrementally', x: `CREATE MATERIALIZED VIEW daily_store_revenue AS\n  SELECT date_key, store_sk, SUM(net_price) AS revenue\n  FROM fact_sales\n  GROUP BY date_key, store_sk;\n\nREFRESH MATERIALIZED VIEW daily_store_revenue;   -- after new data lands` },
        { t: 'h', x: 'Data cubes' },
        { t: 'p', x: 'A **data cube** is a special materialised view: a grid of aggregates grouped by dimensions. With two dimensions, date and product, each cell holds the `SUM(net_price)` of all facts for that date-product pair. Summing along a row or column gives totals reduced by one dimension.' },
        {
          t: 'table', q: true, head: ['Net sales', 'Apples', 'Bread', 'Candy', 'All products'],
          rows: [
            ['Jan 1', '40', '25', '15', '**80**'], ['Jan 2', '55', '30', '20', '**105**'], ['Jan 3', '35', '20', '45', '**100**'],
            ['**All dates**', '**130**', '**75**', '**80**', '**285**']
          ],
          cap: 'A 2D data cube: inner cells are aggregates of the raw facts; the last row and column are rollups along one dimension'
        },
        {
          t: 'flow', cap: 'Each rollup removes one dimension by summing over it. Real cubes may have five or more dimensions (date, product, store, promotion, customer).',
          nodes: [
            { id: 'a', label: 'date × product\n× store', col: 0, row: 0.5, color: 'blue' },
            { id: 'b', label: 'date × product', col: 1.5, row: 0.5, color: 'blue' },
            { id: 'c', label: 'date', col: 3, row: 0.5, color: 'blue' },
            { id: 'd', label: 'grand total', col: 4, row: 0.5, color: 'green', shape: 'round' }
          ],
          cw: 184,
          edges: [{ from: 'a', to: 'b', label: 'sum over\nstore' }, { from: 'b', to: 'c', label: 'sum over\nproduct' }, { from: 'c', to: 'd' }]
        },
        {
          t: 'compare',
          left: { title: 'Advantage', points: ['+ Precomputed: “sales per store yesterday” is a lookup, not a scan of millions of rows'] },
          right: { title: 'Disadvantage', points: ['- Less flexible than raw data', '- Cannot answer questions on attributes that are not dimensions', '- Maintaining it adds work at load time'] }
        },
        { t: 'callout', kind: 'example', title: 'Question a cube cannot answer', x: '“What fraction of sales came from items costing more than $100?” `price` is not a dimension of the cube, so the information was aggregated away. You need the raw facts.' },
        { t: 'callout', kind: 'tip', x: 'Most warehouses keep as much **raw data** as possible and use cubes or materialised views purely as a performance boost for known, frequent queries.' },
        { t: 'callout', kind: 'real', x: 'Materialised views: PostgreSQL, Oracle, SQL Server (indexed views), ClickHouse, Snowflake and BigQuery. Pre-aggregation at ingest time (“rollup”) is a core feature of Apache Druid; Apache Kylin builds OLAP cubes.' }
      ]
    },
  ],
  cheatsheet: {
    title: 'Storage and retrieval cheat sheet',
    blocks: [
      {
        t: 'table', head: ['', 'LSM-tree', 'B-tree'],
        rows: [
          ['Core idea', 'Memtable + WAL, flush sorted immutable SSTables, merge in background', 'Fixed-size pages (about 4 KB) in a balanced tree, overwritten in place'],
          ['Writes', '✓ Sequential, high throughput', '⚠ Random page writes + WAL'],
          ['Reads', '⚠ Memtable + several SSTables (Bloom filters help)', '✓ One path from root to leaf, about 4 pages'],
          ['Range scans', '✓ Sorted, merged across files', '✓ Sorted leaf pages'],
          ['Write amplification', '⚠ Repeated compaction', '⚠ WAL + whole page per change, splits'],
          ['Space', '✓ Compact, compresses well', '⚠ Fragmentation in half-full pages'],
          ['Latency', '⚠ Compaction can spike p99', '✓ Predictable'],
          ['Transactions / locking', '⚠ Several copies of a key', '✓ One copy; range locks on the tree'],
          ['Failure mode to watch', 'Compaction falls behind, disk fills, reads slow', 'Crash mid-split without a WAL'],
          ['Pick it when', 'Write-heavy ingest, huge datasets, time series', 'Read-heavy OLTP, strong transactions, steady latency'],
          ['Examples', 'RocksDB, LevelDB, Cassandra, HBase, Lucene', 'PostgreSQL, MySQL InnoDB, SQL Server, Oracle, LMDB']
        ],
        cap: 'Decision table: LSM-tree vs B-tree (always benchmark with your own workload)', q: true
      },
      {
        t: 'table', head: ['', 'OLTP', 'OLAP'],
        rows: [
          ['Read pattern', 'Few rows by key', 'Aggregates over millions of rows, a few columns'],
          ['Write pattern', 'Random, low-latency user writes', 'Bulk loads (ETL) or event streams'],
          ['User', 'End customer via an app', 'Analyst / BI tool'],
          ['Data', 'Latest state', 'History of events'],
          ['Size', 'GB to TB', 'TB to PB'],
          ['Bottleneck', 'Disk seeks', 'Disk bandwidth (and memory/CPU bandwidth)'],
          ['Schema', 'Normalised, app-specific', 'Star / snowflake: fact + dimensions'],
          ['Storage', 'Row-oriented: B-tree or LSM', 'Column-oriented, compressed, sorted'],
          ['Examples', 'PostgreSQL, MySQL, Cassandra, DynamoDB', 'Redshift, BigQuery, Snowflake, Vertica, ClickHouse']
        ],
        cap: 'Decision table: OLTP vs OLAP', q: true
      },
      {
        t: 'table', head: ['I need to…', 'Use', 'Why'],
        rows: [
          ['Point lookups on a key set that fits in RAM, very write-heavy', 'Hash index over a log (Bitcask)', 'One seek per read, sequential writes; no range scans'],
          ['Fast lookups for keys not present', 'Bloom filter per SSTable', 'A 0 bit proves absence; ~10 bits/key gives ~1% false positives'],
          ['Query by a non-primary column', 'Secondary index', 'Keys are non-unique; value = row IDs or key + row ID'],
          ['Avoid the extra hop to the row', 'Clustered or covering index', 'Row or needed columns live in the index; costs space and writes'],
          ['Filter on (a, b) together', 'Concatenated index (a, b)', 'Works for a, or a+b; useless for b alone'],
          ['Search by location or 2D range', 'R-tree / space-filling curve', 'B-trees cut along only one dimension'],
          ['Search text, typos, synonyms', 'Inverted index (Lucene)', 'term → postings list; Levenshtein automata for fuzzy'],
          ['Dataset fits in RAM, need low latency', 'In-memory DB + log/replicas', 'Skips disk-format encoding; durability via log or replicas'],
          ['Run analytics without hurting production', 'Data warehouse via ETL', 'Separate read-only copy with analytic layout'],
          ['Scan 3 of 100+ columns', 'Column store', 'Read only needed columns, compress, vectorise'],
          ['Same aggregate asked again and again', 'Materialised view / data cube', 'Precomputed; keep raw data for flexibility']
        ],
        cap: 'Which structure for which problem'
      }
    ]
  },
  recall: [
    { q: 'Why is appending to a log fast for writes but slow for reads, and what is the usual fix?', a: 'Appending is one sequential write, but finding a key means scanning the whole file, O(n). The fix is an **index**, an extra derived structure; it speeds reads but every index slows writes.' },
    { q: 'What lives in memory and what on disk in a Bitcask-style hash index, and what are its two limits?', a: 'RAM holds a hash map from every key to a byte offset; disk holds append-only segment files with the values. Limits: **all keys must fit in RAM** and **range queries are inefficient**.' },
    { q: 'How do compaction and deletes work in log-structured segments?', a: 'Compaction merges frozen segments into a new file keeping only the newest value per key. A delete appends a **tombstone**, and merging uses it to drop all older values for the key.' },
    { q: 'What is an SSTable and what three advantages does it have over an unsorted log segment?', a: 'A segment sorted by key, each key once. (1) Merging is a streaming mergesort, (2) only a **sparse** in-memory index is needed, (3) blocks can be compressed, and range scans are cheap.' },
    { q: 'Describe the LSM-tree write path and read path.', a: 'Write: append to the WAL (so a crash cannot lose the in-RAM memtable), insert into the sorted memtable, flush to a new SSTable when it is big enough. Read: memtable, then SSTables from newest to oldest; first hit wins. Background compaction merges files.' },
    { q: 'What do Bloom filters add to an LSM-tree, and what can they not do?', a: 'They tell you a key is **definitely absent** from an SSTable (skipping the read) or **maybe present**. They never give false negatives but do give false positives, and do not help range scans.' },
    { q: 'What happens when a B-tree page is full and you insert a key?', a: 'The page splits into two half-full pages and the parent gets a new separator key. If the root splits, the tree grows by one level. This keeps depth at O(log n), typically 3 to 4 levels.' },
    { q: 'Why does a B-tree need a write-ahead log, and what is the alternative?', a: 'Pages are overwritten in place and a split touches several pages; a crash midway corrupts the tree. The WAL replays unfinished changes. The alternative is **copy-on-write** (LMDB): write new pages and flip the root.' },
    { q: 'Compare write amplification and latency behaviour of B-trees and LSM-trees.', a: 'B-trees write the WAL plus a full page per change; LSM-trees rewrite data during repeated compaction. LSM usually sustains higher write throughput, but compaction can interfere with queries and hurt high-percentile latency; B-trees are more predictable.' },
    { q: 'You have an index on (lastname, firstname). Why is WHERE firstname = \'Ann\' slow, and how do you fix it?', a: 'The index is sorted by lastname first, so Anns are scattered across it; only a **leftmost prefix** is usable. Add an index that starts with firstname (or change the column order if it matches more queries).' },
    { q: 'Explain heap file, clustered index and covering index.', a: 'Heap file: rows stored once, indexes hold pointers. Clustered: the row is stored inside the index (InnoDB primary key). Covering: the index also includes some columns so queries can be answered from the index alone.' },
    { q: 'A product manager wants dashboards over a year of orders. Why not just query the production database, and what is the alternative?', a: 'Big scans compete with user transactions and hurt latency, and OLTP indexes do not suit analytics. Use ETL (or a change stream) into a **data warehouse**, preferably a column store with a star schema.' },
    { q: 'Why do column stores speed up analytics, and how do they handle writes?', a: 'They read only the needed columns, compress similar values (bitmap/run-length, dictionary), and process chunks in tight vectorised loops. Writes go to an in-memory sorted store (LSM style) and are merged into new column files in bulk.' },
    { q: 'What are the benefits and limits of a data cube / materialised view?', a: 'They precompute aggregates so common queries become lookups. But they cost write and refresh work, and cannot answer questions needing attributes that are not dimensions, so keep the raw data too.' }
  ]
});
