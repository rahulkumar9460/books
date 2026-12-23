DDIA.chapter({
  id: 'ch10',
  num: 10,
  title: 'Batch Processing',
  tagline: 'Crunching huge, fixed datasets: Unix pipes, MapReduce, joins, and the dataflow engines that replaced it',
  why: 'Nightly reports, search indexes, recommendations, ML training sets, data-warehouse ETL: a huge share of real data work is “read everything, derive something, write it out”. This chapter shows how to do that on one machine with Unix tools, how MapReduce scales the same idea to thousands of machines, and which ideas (joins, shuffles, immutable outputs, recomputation) still matter in Spark, Flink and friends.',
  overview: [
    { t: 'flow', cap: 'Chapter map: the Unix idea, scaled out, then made faster and friendlier', cols: 5, rows: 2, cw: 186,
      nodes: [
        { id: 'unix', label: 'Unix pipes', sub: 'sort | uniq, one machine', col: 0, row: 0.5, color: 'gray' },
        { id: 'mr', label: 'MapReduce\n+ HDFS', sub: 'Unix, but distributed', col: 1, row: 0.5, color: 'blue' },
        { id: 'joins', label: 'Joins & grouping', sub: 'bring same keys together', col: 2, row: 0, color: 'purple' },
        { id: 'out', label: 'Batch outputs', sub: 'indexes, key-value stores', col: 2, row: 1, color: 'green' },
        { id: 'df', label: 'Dataflow engines', sub: 'Spark, Tez, Flink', col: 3, row: 0.5, color: 'amber' },
        { id: 'graph', label: 'Graphs: Pregel', sub: 'iterate until done', col: 4, row: 0, color: 'purple' },
        { id: 'api', label: 'SQL & DataFrames', sub: 'declarative, optimized', col: 4, row: 1, color: 'teal' }
      ],
      edges: [
        { from: 'unix', to: 'mr' },
        { from: 'mr', to: 'joins' },
        { from: 'mr', to: 'out' },
        { from: 'mr', to: 'df', label: 'skip the temp files' },
        { from: 'df', to: 'graph' },
        { from: 'df', to: 'api' }
      ] },
    { t: 'callout', kind: 'key', title: 'The one idea of this chapter', x: 'A batch job reads **immutable, bounded input** and writes **brand-new output**, with no side effects. That single restriction is what lets a framework split the work, retry any failed piece, and still promise the final result is as if nothing had failed. Everything else (shuffle, sort-merge joins, dataflow engines) is machinery for doing it across many machines.' }
  ],
  topics: [
    {
      id: 'three-kinds-of-systems',
      title: 'Services, batch jobs and streams',
      tldr: 'A batch job takes a big, bounded input, runs for minutes to days, and produces derived output. Nobody waits on it, so throughput matters, not response time.',
      points: [
        'Three styles: services (request/response), batch jobs (bounded input, offline), stream processors (unbounded input, near-real-time).',
        'Services are judged on response time and availability; batch jobs on throughput.',
        'Batch input is **bounded**: the job knows when it has read everything, so it can finish.',
        'Batch jobs usually run on a schedule (nightly, hourly) and are safe to re-run because they only derive new data.',
        'MapReduce is fading, but it is the clearest way to learn why and how batch processing works.'
      ],
      blocks: [
        { t: 'p', x: 'Everything in Parts I and II assumed **online** systems: a request arrives, a person is waiting, and the system answers as fast as it can. That is not the only way to build things. A **batch job** takes a large input, grinds through it, and writes an output. No user is staring at a spinner, so the metric that matters is how fast it crunches a dataset of a given size.' },
        { t: 'flow', q: true, cap: 'Three ways to process data. Only the batch job has a bounded input it can finish reading.', cols: 3, rows: 3,
          nodes: [
            { id: 'c', label: 'Client', col: 0, row: 0, color: 'teal', shape: 'round' },
            { id: 'svc', label: 'Service', sub: 'answers one request', col: 1, row: 0, color: 'blue' },
            { id: 'resp', label: 'Response', sub: 'ms, a human waits', col: 2, row: 0, color: 'green', shape: 'round' },
            { id: 'in', label: 'Input files', sub: 'fixed snapshot', col: 0, row: 1, color: 'gray', shape: 'db' },
            { id: 'job', label: 'Batch job', sub: 'minutes to days', col: 1, row: 1, color: 'amber' },
            { id: 'outf', label: 'Output files', sub: 'derived data', col: 2, row: 1, color: 'green', shape: 'db' },
            { id: 'ev', label: 'Event stream', sub: 'never ends', col: 0, row: 2, color: 'gray', shape: 'round' },
            { id: 'sp', label: 'Stream processor', sub: 'seconds (Ch. 11)', col: 1, row: 2, color: 'purple' },
            { id: 'outs', label: 'Derived events', sub: 'continuously', col: 2, row: 2, color: 'green', shape: 'round' }
          ],
          edges: [
            { from: 'c', to: 'svc' }, { from: 'svc', to: 'resp' },
            { from: 'in', to: 'job' }, { from: 'job', to: 'outf' },
            { from: 'ev', to: 'sp' }, { from: 'sp', to: 'outs' }
          ] },
        { t: 'table', q: true, head: ['', 'Service (online)', 'Batch job (offline)', 'Stream processor'], rows: [
          ['Triggered by', 'A client request', 'A schedule or a manual run', 'Every new event'],
          ['Input', 'One request', 'Bounded dataset (files, DB snapshot)', 'Unbounded stream'],
          ['Optimized for', 'Response time, availability', 'Throughput', 'Low latency per event'],
          ['Finishes?', 'Always running', 'Yes, when input is exhausted', 'Never'],
          ['Typical examples', 'REST API, database', 'Index build, ETL, ML training, nightly reports', 'Fraud alerts, live metrics']
        ] },
        { t: 'callout', kind: 'example', title: 'Typical batch work', x: 'Every night, read yesterday’s 2 TB of click logs, join them with the user table, compute “most popular pages per age group”, and write the result where the dashboard can read it. If the job crashes at 3 am, you fix it and run it again. Nothing downstream saw half a result.' },
        { t: 'p', x: 'Why spend a chapter on MapReduce if it is declining? Because it is a small, clear abstraction on top of a distributed filesystem. Once you see how it sorts, partitions and joins, Spark, Flink, Hive and even cloud warehouses stop looking magical: they reuse the same moves with fewer disk writes.' },
        { t: 'callout', kind: 'interview', x: 'When a prompt says “for all users, every night, compute X”, call it out as a batch workload: name the immutable input snapshot, how the output is published (write to a new location, then switch readers over) and how you re-run after a bug. If it must be fresher than hours, pivot to streaming (next chapter).' }
      ]
    },
    {
      id: 'unix-log-analysis',
      title: 'Batch processing with Unix tools',
      tldr: 'Five humble commands (awk, sort, uniq, sort, head) answer “what are my top pages?”. Sorting also means the pipeline works even when the data is bigger than RAM.',
      points: [
        'A shell pipeline processes gigabytes of logs in seconds and is trivial to tweak (change the awk field, filter a pattern).',
        'The pipeline groups with `sort | uniq -c`; a script would keep a hash table of counters.',
        'A hash table needs memory proportional to the number of **distinct keys**, not the number of records.',
        'Sort-based grouping spills to disk and merges sorted chunks: sequential I/O, no memory limit.',
        'This “sort to bring equal keys together” trick is exactly what MapReduce does at cluster scale.'
      ],
      blocks: [
        { t: 'p', x: 'Say your web server appends one line per request to `access.log`: client IP, timestamp, request (`GET /css/typography.css`), status code, bytes sent, referrer, user agent. You want the five most requested URLs. Before reaching for a cluster, try the shell.' },
        { t: 'code', lang: 'bash', cap: 'Top 5 pages, as a pipeline', x: "cat /var/log/nginx/access.log |   # read the log\n  awk '{print $7}'   |            # keep only field 7: the URL\n  sort               |            # identical URLs become adjacent\n  uniq -c            |            # collapse runs, prefix with the count\n  sort -rn           |            # biggest count first\n  head -n 5                       # keep five lines" },
        { t: 'flow', q: true, cap: 'Each stage does one small thing. Sorting is what makes equal URLs adjacent so `uniq` can count them without a hash table.', cols: 5, rows: 1, cw: 168,
          nodes: [
            { id: 'log', label: 'access.log', sub: 'one line per request', col: 0, row: 0, color: 'gray', shape: 'db', w: 130 },
            { id: 'awk', label: 'awk', sub: 'extract the URL', col: 1, row: 0, color: 'blue', w: 130 },
            { id: 'sort', label: 'sort', sub: 'equal URLs adjacent', col: 2, row: 0, color: 'purple', w: 130 },
            { id: 'uniq', label: 'uniq -c', sub: 'count each run', col: 3, row: 0, color: 'blue', w: 130 },
            { id: 'top', label: 'sort -rn | head', sub: 'rank, keep top 5', col: 4, row: 0, color: 'green', w: 130 }
          ],
          edges: [{ from: 'log', to: 'awk' }, { from: 'awk', to: 'sort' }, { from: 'sort', to: 'uniq' }, { from: 'uniq', to: 'top' }] },
        { t: 'code', lang: 'text', cap: 'Output', x: '4189 /favicon.ico\n3631 /2013/05/24/improving-security-of-ssh-private-keys.html\n2124 /2012/12/05/schema-evolution-in-avro-protocol-buffers-thrift.html\n1369 /\n 915 /css/typography.css' },
        { t: 'callout', kind: 'tip', x: 'Changing the question is a one-word edit: swap `{print $7}` for `{print $1}` and you get the top client IPs. Add a filter before the print to drop CSS files. This quick, throwaway style of analysis is what Unix tools are best at.' },
        { t: 'h', x: 'Sorting versus in-memory aggregation' },
        { t: 'p', x: 'You could write a small script instead: loop over the lines, keep a hash table `url -> count`, sort at the end. The two approaches behave very differently on big inputs. The script’s **working set** (the memory it needs random access to) depends only on how many *distinct* URLs exist. A million hits on one URL still cost one counter.' },
        { t: 'compare',
          left: { title: 'Hash table (script)', sub: 'in-memory aggregation', points: ['+ Fast and simple if distinct keys fit in RAM (a few million URLs fit in ~1 GB)', '+ One pass over the input', '- Memory grows with the number of distinct keys', '- If the table outgrows RAM you swap or crash'] },
          right: { title: 'Sort + uniq (pipeline)', sub: 'sort-based grouping', points: ['+ `sort` sorts chunks in memory, writes them as segment files, then merges them', '+ Mergesort is sequential I/O, so disks handle it well', '+ GNU sort spills to disk and uses all cores automatically', '- Does more work than a hash table when everything would have fit in RAM'] } },
        { t: 'callout', kind: 'key', q: true, x: '**Grouping by sorting scales past memory.** Sort chunks, spill to disk, merge: the same pattern as SSTables and LSM-trees (Chapter 3). MapReduce is this idea running on thousands of machines.' },
        { t: 'details', title: 'Go deeper: the same job as a script', blocks: [
          { t: 'code', lang: 'python', x: "from collections import Counter\n\nwith open('/var/log/nginx/access.log') as f:\n    counts = Counter(line.split()[6] for line in f)   # url -> hits\n\nfor url, n in counts.most_common(5):\n    print(n, url)" },
          { t: 'p', x: 'Perfectly fine until the number of distinct URLs (think: millions of user-specific URLs) no longer fits in memory. The pipeline never has that problem; its bottleneck is simply how fast the disk can feed it.' }
        ] }
      ]
    },
    {
      id: 'unix-philosophy',
      title: 'The Unix philosophy',
      tldr: 'Small programs that do one thing, joined by a uniform byte-stream interface, wired together by the shell, run on inputs they never modify. Hadoop copies these ideas at scale.',
      points: [
        '**Uniform interface:** every tool reads and writes plain byte streams (files, pipes, sockets), so any tool composes with any other.',
        '**Separation of logic and wiring:** programs use stdin/stdout and don’t know where data comes from or goes; the shell wires them.',
        '**Transparency:** inputs are never modified, you can stop a pipeline anywhere, inspect the output, and restart from a saved stage.',
        'Limits: one machine, mostly text parsing (`$7` is not exactly self-documenting), awkward for multiple inputs/outputs.',
        'MapReduce keeps the principles (immutable input, composable jobs) and swaps pipes for a distributed filesystem.'
      ],
      blocks: [
        { t: 'p', x: 'Doug McIlroy described pipes in 1964 as a garden hose: screw on another segment when you need to massage the data differently. The 1978 version of the philosophy boils down to: make each program do **one thing well**; expect its output to feed an unknown future program; build and try early, discarding clumsy parts; prefer tools to manual work. That reads like Agile and DevOps, decades early.' },
        { t: 'p', x: '`sort` shows the point: it is a better sorter than most language standard libraries (it spills to disk, uses many cores), yet nearly useless alone. It becomes powerful only when composed with `uniq`, `awk`, `head`. Composition is the product.' },
        { t: 'h', x: '1. A uniform interface' },
        { t: 'p', x: 'To plug any program into any other, they must agree on one interface. In Unix it is the **file descriptor**: an ordered sequence of bytes. A real file, a pipe, a TCP socket, a keyboard and a device driver all look like that, and most tools treat the bytes as lines separated by `\\n`. The choice is arbitrary but universal, which is what matters.' },
        { t: 'h', x: '2. Separation of logic and wiring' },
        { t: 'p', x: 'A tool reads **stdin** and writes **stdout** and neither knows nor cares what is on the other end. The shell decides: keyboard, file or another process. Pipes connect `stdout` to `stdin` through a small in-memory buffer without writing the whole stream to disk. This is loose coupling, late binding, inversion of control. You can drop in your own program (say, IP to country code) as long as it reads stdin and writes stdout.' },
        { t: 'flow', q: true, cap: 'The program is the same in all cases; the shell decides the wiring.', cols: 3, rows: 3,
          nodes: [
            { id: 'f', label: 'A file', col: 0, row: 0, color: 'gray', shape: 'db' },
            { id: 'k', label: 'Keyboard', col: 0, row: 1, color: 'gray', shape: 'round' },
            { id: 'p', label: 'Another\nprocess', col: 0, row: 2, color: 'gray' },
            { id: 'prog', label: 'Your program', sub: 'reads stdin, writes stdout', col: 1.4, row: 1, color: 'blue' },
            { id: 'f2', label: 'A file', col: 2.8, row: 0, color: 'green', shape: 'db' },
            { id: 's', label: 'Screen', col: 2.8, row: 1, color: 'green', shape: 'round' },
            { id: 'p2', label: 'Next process\nin a pipe', col: 2.8, row: 2, color: 'green' }
          ],
          edges: [
            { from: 'f', to: 'prog' }, { from: 'k', to: 'prog', label: 'stdin' }, { from: 'p', to: 'prog' },
            { from: 'prog', to: 'f2' }, { from: 'prog', to: 's', label: 'stdout' }, { from: 'prog', to: 'p2' }
          ] },
        { t: 'h', x: '3. Transparency and experimentation' },
        { t: 'ul', items: [
          'Inputs are treated as **immutable**: run the command as often as you like with different flags and nothing is damaged.',
          'End the pipeline anywhere and look at the output with `less` to check it has the shape you expect.',
          'Write one stage’s output to a file and feed it to the next stage, so you can re-run later stages without redoing early ones.'
        ] },
        { t: 'table', q: true, head: ['Unix principle', 'What it buys you', 'Where Hadoop reuses it'], rows: [
          ['Uniform interface (byte streams)', 'Any tool composes with any other', 'Every job reads/writes files in the distributed filesystem'],
          ['Separation of logic and wiring', 'Reuse a tool without changing it', 'Job code is unaware of input/output directories; the config decides'],
          ['Immutable inputs, no side effects', 'Re-run freely, debug safely', 'Failed tasks are simply re-run; bad output is replaced'],
          ['Inspect intermediate results', 'Fast experimentation', 'Intermediate and final datasets are plain files you can look at']
        ] },
        { t: 'callout', kind: 'warn', title: 'The limits', x: 'Unix tools are single-machine. Their “uniform” text format forces every tool to re-parse columns (`$7`!). Programs needing several inputs or outputs are awkward, and you cannot pipe stdout into a network connection (without `netcat` or `curl`). Hadoop fixes the first limit and structured formats like Avro and Parquet ease the second.' },
        { t: 'callout', kind: 'interview', x: 'Frame distributed batch as “Unix at scale”: immutable input, deterministic stateless steps, output to a new location, wiring owned by the scheduler. That framing explains retries, reruns and rollbacks in one breath.' }
      ]
    },
    {
      id: 'hdfs',
      title: 'MapReduce and distributed filesystems (HDFS)',
      tldr: 'MapReduce is “Unix across thousands of machines”. Instead of stdin/stdout it reads and writes files in a distributed filesystem such as HDFS: one big, replicated, write-once filesystem built from commodity disks.',
      points: [
        'A MapReduce job, like a Unix process, reads input, writes new output and has no other side effects; input is never modified.',
        'HDFS = a daemon on every machine (DataNode) plus a central **NameNode** that tracks which blocks live where.',
        'Blocks are replicated on several machines (or erasure-coded) so disk and machine failures are survivable.',
        'Shared-nothing: no SAN/NAS appliance, just ordinary servers and a normal datacenter network. That is why it is cheap and scales to thousands of machines.',
        'Object stores (S3, GCS, Azure Blob) play the same role today, usually without compute-near-data locality.'
      ],
      blocks: [
        { t: 'p', x: 'Unix’s weakness is that it lives on one machine. MapReduce keeps the Unix recipe (read files, transform, write new files, never mutate inputs) but replaces local files and pipes with a **distributed filesystem**. Anything that can write bytes to HDFS can feed a job, and anything a job writes can feed another job.' },
        { t: 'p', x: 'HDFS is an open-source clone of Google’s GFS. Every machine runs a small daemon that serves the blocks stored on its disks. One central **NameNode** holds the directory tree and the map of which block lives on which machines. Together they present one gigantic filesystem built from everyone’s spare disks.' },
        { t: 'flow', q: true, cap: 'Reading a file in HDFS: ask the NameNode where the blocks are, then stream them straight from the DataNodes. Each block lives on several machines (shown with 2 copies; the default is 3).', cols: 4, rows: 3,
          nodes: [
            { id: 'cl', label: 'Client / job', col: 0, row: 1, color: 'teal', shape: 'round' },
            { id: 'nn', label: 'NameNode', sub: 'block → machines map', col: 1, row: 0, color: 'blue' },
            { id: 'd1', label: 'DataNode 1', sub: 'blocks B1, B2', col: 2.3, row: 0, color: 'gray', shape: 'db' },
            { id: 'd2', label: 'DataNode 2', sub: 'blocks B2, B3', col: 2.3, row: 1, color: 'gray', shape: 'db' },
            { id: 'd3', label: 'DataNode 3', sub: 'blocks B3, B1', col: 2.3, row: 2, color: 'gray', shape: 'db' }
          ],
          groups: [{ label: 'Shared-nothing servers', nodes: ['d1', 'd2', 'd3'], color: 'gray' }],
          edges: [
            { from: 'cl', to: 'nn', label: '1. where are\nmy blocks?', dx: -34, dy: -8 },
            { from: 'cl', to: 'd2', label: '2. read blocks\ndirectly' },
            { from: 'cl', to: 'd1' }, { from: 'cl', to: 'd3' },
            { from: 'd1', to: 'nn', label: 'heartbeats', style: 'dashed' }
          ] },
        { t: 'callout', kind: 'key', q: true, x: 'Files are **written once, sequentially, and never edited in place**. That makes replication trivial (no conflicting updates), makes retries safe (re-reading a block always gives the same bytes), and fits the “inputs are immutable” philosophy.' },
        { t: 'h', x: 'Shared-nothing instead of shared-disk' },
        { t: 'compare',
          left: { title: 'HDFS (shared-nothing)', points: ['+ Plain servers and normal Ethernet', '+ Capacity and bandwidth grow with every machine added', '+ Cheap per terabyte', '+ Scheduler can run compute on a machine that holds the data (locality)'] },
          right: { title: 'NAS / SAN (shared-disk)', points: ['+ Central appliance, simple to reason about', '- Custom hardware and special networks (Fibre Channel)', '- The appliance is the scaling bottleneck', '- Expensive per terabyte'] } },
        { t: 'h', x: 'Surviving failures: copies or erasure coding' },
        { t: 'p', x: 'To survive dead disks and machines, blocks are copied to several machines. Like RAID, but across the network instead of inside one box. A cheaper alternative is **erasure coding** (Reed–Solomon): split data into k pieces, add m parity pieces, and rebuild from any k of the k+m.' },
        { t: 'table', head: ['', '3× replication', 'Erasure coding (e.g. 6 data + 3 parity)'], rows: [
          ['Storage used', '3× the data', '1.5× the data'],
          ['Failures survived', 'Lose any 2 of 3 copies', 'Lose any 3 of the 9 pieces'],
          ['Read / repair cost', '✓ read one copy', '⚠ must read from several machines'],
          ['Compute-near-data locality', '✓ yes', '✗ mostly lost']
        ], cap: 'Erasure coding trades CPU and network for disk space, so it suits cold data.' },
        { t: 'callout', kind: 'real', x: 'HDFS is the original (Google’s GFS paper inspired it). GlusterFS and QFS are alternatives. Cloud object stores (Amazon S3, Google Cloud Storage, Azure Blob) behave similarly for batch jobs, but storage and compute are separate, so a task usually reads over the network. Biggest HDFS clusters run on tens of thousands of machines holding hundreds of petabytes.' }
      ]
    },
    {
      id: 'mapreduce-execution',
      title: 'MapReduce job execution',
      tldr: 'You write a mapper (extract key and value from each record) and a reducer (combine all values of one key). The framework does the rest: runs mappers near the data, partitions and sorts the output (shuffle), feeds reducers.',
      points: [
        'It is the log-analysis pipeline in disguise: mapper = `awk`, shuffle = `sort`, reducer = `uniq -c`.',
        '**Mapper:** called once per record, stateless, emits any number of (key, value) pairs.',
        '**Shuffle:** each mapper partitions its output by `hash(key) mod R`, sorts it, and reducers fetch their partition from every mapper. Nothing random about it.',
        '**Reducer:** called once per key with an iterator over all values for that key; output goes to HDFS.',
        'One map task per input block, scheduled on a machine that holds a replica; number of reducers is chosen by you.'
      ],
      blocks: [
        { t: 'p', x: 'Take the Unix pipeline from before and think of its four moves: read and split records, extract a key from each, sort so equal keys are adjacent, then combine adjacent records. MapReduce runs exactly those four steps, and you only write steps 2 and 4.' },
        { t: 'table', head: ['Step', 'Unix pipeline', 'MapReduce'], rows: [
          ['1. Read and split into records', '`cat` + newline', 'Input format: one **map task per HDFS block**'],
          ['2. Extract key and value', '`awk \'{print $7}\'`', '**Mapper**: your code, once per record'],
          ['3. Bring equal keys together', '`sort`', '**Shuffle**: partition, sort, copy, merge (framework)'],
          ['4. Combine records of one key', '`uniq -c`', '**Reducer**: your code, once per key']
        ] },
        { t: 'code', q: true, lang: 'python', cap: 'The whole “hits per URL” job (pseudocode)', x: "def mapper(line):                 # called once per input record\n    url = line.split()[6]\n    emit(url, 1)                  # any number of (key, value) pairs\n\ndef reducer(url, counts):         # called once per key; counts is an iterator\n    emit(url, sum(counts))        # written to the output directory in HDFS" },
        { t: 'flow', q: true, cap: 'Figure: 3 mappers, 2 reducers. Mapper output is split by hash(key) so every key always lands on the same reducer.', cols: 4, rows: 3,
          nodes: [
            { id: 'shl', label: 'shuffle: partition by hash(key), sort, copy', col: 1.0, row: -0.2, color: 'amber', shape: 'round', w: 330 },
            { id: 'm1', label: 'Map task 1', sub: 'block B1 (local disk)', col: 0, row: 0.4, color: 'blue' },
            { id: 'm2', label: 'Map task 2', sub: 'block B2 (local disk)', col: 0, row: 1.4, color: 'blue' },
            { id: 'm3', label: 'Map task 3', sub: 'block B3 (local disk)', col: 0, row: 2.4, color: 'blue' },
            { id: 'r1', label: 'Reduce task 1', sub: 'keys with hash % 2 = 0', col: 2, row: 0.9, color: 'purple' },
            { id: 'r2', label: 'Reduce task 2', sub: 'keys with hash % 2 = 1', col: 2, row: 1.9, color: 'purple' },
            { id: 'o1', label: 'part-00000', sub: 'output file in HDFS', col: 3.2, row: 0.9, color: 'green', shape: 'db' },
            { id: 'o2', label: 'part-00001', sub: 'output file in HDFS', col: 3.2, row: 1.9, color: 'green', shape: 'db' }
          ],
          edges: [
            { from: 'm1', to: 'r1', color: 'amber' }, { from: 'm1', to: 'r2', color: 'amber' },
            { from: 'm2', to: 'r1', color: 'amber' }, { from: 'm2', to: 'r2', color: 'amber' },
            { from: 'm3', to: 'r1', color: 'amber' }, { from: 'm3', to: 'r2', color: 'amber' },
            { from: 'r1', to: 'o1', color: 'green' }, { from: 'r2', to: 'o2', color: 'green' }
          ] },
        { t: 'widget', name: 'mapreduce', cap: 'Try: edit the text, step through the stages, then switch the combiner on and watch the shuffle volume shrink.', q: true },
        { t: 'h', x: 'What happens, in order' },
        { t: 'steps', items: [
          { title: 'Ship code to the data', x: 'The scheduler picks a machine that holds a replica of the block (if it has spare CPU and RAM), copies the job’s code there, and starts the map task. Moving a JAR is much cheaper than moving a 128 MB block.' },
          { title: 'Map and spill', x: 'The mapper turns records into key-value pairs. Output is split into one partition per reducer and written as sorted files on the mapper’s **local disk**, the same sorted-segment trick as LSM-trees.' },
          { title: 'Shuffle', x: 'When a mapper finishes, reducers are told to fetch their partition from it. Every reducer pulls from every mapper over the network.' },
          { title: 'Merge and reduce', x: 'A reducer merges the sorted files, so all values for one key sit together, and calls your function once per key. Results go to HDFS (one copy local, replicas elsewhere).' }
        ] },
        { t: 'callout', kind: 'tip', x: 'The number of map tasks is dictated by the input (one per block). The number of reduce tasks is **your** choice: more reducers means more parallelism but also more output files and more shuffle connections.' },
        { t: 'callout', kind: 'gotcha', title: '“Shuffle” is a misleading name', x: 'Unlike shuffling cards, nothing is random. It means *partition by key hash, sort, and copy*. The one design goal is that all records for the same key meet in one place.' },
        { t: 'details', title: 'Go deeper: combiners and failures', blocks: [
          { t: 'p', x: 'An optional **combiner** pre-aggregates on the map side (e.g. emit `(url, 17)` instead of 17 pairs of `(url, 1)`), which shrinks what is shuffled. Valid only when the aggregation can be applied in pieces (sums yes, medians no).' },
          { t: 'p', x: 'If a task dies, the scheduler just runs it again on the same input, possibly on another machine. Because inputs are immutable and the output of a failed attempt is thrown away, the final result is identical to a run with no failures.' }
        ] }
      ]
    },
    {
      id: 'mapreduce-workflows',
      title: 'MapReduce workflows',
      tldr: 'One MapReduce job rarely suffices, so jobs are chained: job B reads the directory job A wrote. Hadoop does not know about the chain; an external scheduler (Airflow, Oozie…) starts each job when its inputs are complete.',
      points: [
        'A single job can count hits per URL, but “top 10 URLs” needs a second sort, hence a second job.',
        'Chaining is by **directory name**: A’s output directory is B’s input directory. To the framework they are unrelated jobs.',
        'A job’s output counts only if the job succeeded, so B starts only after A completes.',
        'Workflow schedulers (Oozie, Azkaban, Luigi, Airflow) manage dependencies; 50 to 100 jobs per workflow is normal for recommendation pipelines.',
        'Pig, Hive, Cascading, Crunch and FlumeJava generate multi-stage workflows for you.'
      ],
      blocks: [
        { t: 'p', x: 'Counting page views per URL is one job. Ranking URLs by popularity needs a second round of sorting, so it is a second job whose input is the first job’s output. Real pipelines chain dozens of such jobs, and many teams read each other’s output datasets.' },
        { t: 'flow', q: true, cap: 'Jobs are connected only through directories in the distributed filesystem. The scheduler starts a job once the previous one succeeded.', cols: 5, rows: 2, cw: 186,
          nodes: [
            { id: 'sch', label: 'Workflow scheduler', sub: 'Airflow, Oozie, Luigi…', col: 2, row: 0, color: 'purple', dashed: true },
            { id: 'logs', label: '/logs/2026-12-22', sub: 'raw input', col: 0, row: 1, color: 'gray', shape: 'db' },
            { id: 'j1', label: 'Job 1', sub: 'count hits per URL', col: 1, row: 1, color: 'blue' },
            { id: 'cnt', label: '/out/url-counts', sub: 'intermediate dataset', col: 2, row: 1, color: 'amber', shape: 'db' },
            { id: 'j2', label: 'Job 2', sub: 'sort by count', col: 3, row: 1, color: 'blue' },
            { id: 'top', label: '/out/top-urls', sub: 'final result', col: 4, row: 1, color: 'green', shape: 'db' }
          ],
          edges: [
            { from: 'logs', to: 'j1' }, { from: 'j1', to: 'cnt' }, { from: 'cnt', to: 'j2' }, { from: 'j2', to: 'top' },
            { from: 'sch', to: 'j1', style: 'dashed', color: 'purple', label: 'start' },
            { from: 'sch', to: 'j2', style: 'dashed', color: 'purple', label: 'when ready' }
          ] },
        { t: 'p', x: 'This is the crucial contrast with Unix: pipes connect processes directly through a tiny memory buffer, so all stages run at once. A MapReduce chain is like running each command, saving its output to a temp file, then running the next. It is simple and restartable, but costs disk writes and waiting (more on that in “Materialization”).' },
        { t: 'callout', kind: 'example', title: 'Why “job output is valid only on success” matters', x: 'Job 1 runs 400 map tasks and 50 reducers; reducer 37 crashes twice, then succeeds. Job 2 never saw any partial files, because the output directory is only published when *all* tasks finish. The scheduler is the one that knows that “Job 1 succeeded” means “Job 2 may start”.' },
        { t: 'callout', kind: 'real', x: 'Today you would write the same thing as an **Airflow** DAG (tasks = Spark/Hive/dbt jobs, edges = data dependencies), partitioning output by date, such as `/out/dt=2026-12-22/`, so each day’s run is rerunnable and backfillable.' },
        { t: 'callout', kind: 'interview', x: 'For a nightly pipeline, describe it as a DAG of idempotent jobs, each writing to a date-partitioned output path that downstream jobs read. Add a monitoring job that compares today’s output with yesterday’s to catch silent data bugs.' }
      ]
    },
    {
      id: 'reduce-side-joins',
      title: 'Reduce-side joins and grouping',
      tldr: 'To join two huge datasets, have mappers emit the join key for both sides, let the shuffle bring equal keys to one reducer, and join there. This is the sort-merge join. GROUP BY works the same way.',
      points: [
        'MapReduce has no indexes: it scans all input. Fine for analytics that touch most records; terrible for single-record lookups.',
        'A per-record lookup against a remote database is too slow, nondeterministic and can flatten the database. Copy the data into HDFS instead.',
        '**Sort-merge join:** mappers on each dataset emit `(join key, record)`; the shuffle co-locates same-key records; the reducer combines them.',
        'A **secondary sort** puts the user record first, so the reducer holds only one profile in memory.',
        '**GROUP BY** is the same pattern: choose the grouping key as the mapper’s output key.'
      ],
      blocks: [
        { t: 'p', x: 'A join is needed whenever code has to touch both sides of an association: a foreign key, a document reference, a graph edge. In batch processing, a join means resolving *every* occurrence of the association in the dataset at once, e.g. attach each user’s profile to all their activity events. MapReduce is happy to scan whole tables for that.' },
        { t: 'callout', kind: 'example', title: 'The running example', x: 'On the left, a log of **activity events** (user 42 viewed `/pricing` at 10:03) is the big “fact” table. On the right, a **user table** (user 42 was born in 1990). The goal: which pages are popular with which age groups? Events carry only the user ID, so we must join them to the profiles.' },
        { t: 'compare',
          left: { title: 'Naive: look up each event', sub: 'remote database call per record', points: ['- Throughput is capped by network round trips', '- Can easily overload the user database', '- Non-deterministic: the table can change mid-job', '- Caching only helps if keys repeat nicely'] },
          right: { title: 'Better: copy the data in', sub: 'user dump (ETL) next to the events in HDFS', points: ['+ All work stays local to the cluster', '+ Reads sequential, parallel across mappers', '+ Deterministic: a fixed snapshot', '+ A retry sees exactly the same data'] } },
        { t: 'flow', q: true, cap: 'Reduce-side sort-merge join on user ID. The shuffle plays the role of a message bus: the key is the destination address.', cols: 5, rows: 2, cw: 186,
          nodes: [
            { id: 'ev', label: 'Activity events', sub: 'user_id, url, time', col: 0, row: 0, color: 'gray', shape: 'db' },
            { id: 'us', label: 'User table dump', sub: 'user_id, birth date', col: 0, row: 1, color: 'gray', shape: 'db' },
            { id: 'ma', label: 'Mappers A', sub: 'key = user_id', col: 1, row: 0, color: 'blue' },
            { id: 'mb', label: 'Mappers B', sub: 'key = user_id', col: 1, row: 1, color: 'blue' },
            { id: 'sh', label: 'Shuffle', sub: 'partition by user_id,\nsort (profile first)', col: 2, row: 0.5, color: 'amber', shape: 'round' },
            { id: 'red', label: 'Reducer', sub: 'one call per user_id', col: 3, row: 0.5, color: 'purple' },
            { id: 'out', label: '(url, viewer age)', sub: 'joined output', col: 4, row: 0.5, color: 'green', shape: 'db' }
          ],
          edges: [
            { from: 'ev', to: 'ma' }, { from: 'us', to: 'mb' },
            { from: 'ma', to: 'sh' }, { from: 'mb', to: 'sh' },
            { from: 'sh', to: 'red' }, { from: 'red', to: 'out' }
          ] },
        { t: 'p', x: 'Mappers for the events file and mappers for the user file both emit the user ID as the key. After partitioning by key hash and sorting, everything for user 42 (the profile and all their events) is adjacent at one reducer. A **secondary sort** makes the profile come first, then the events in timestamp order.' },
        { t: 'code', q: true, lang: 'python', cap: 'Reducer input for user 42, and the join logic', x: "# reducer input for key 42 (sorted: profile first, then events by time)\n#   42 -> profile(birth=1990)\n#   42 -> event(/home,    10:01)\n#   42 -> event(/pricing, 10:03)\n\ndef reducer(user_id, values):\n    birth = next(values).birth_year              # holds ONE profile in memory\n    for ev in values:\n        emit(ev.url, 2026 - birth)               # (viewed-url, viewer-age)" },
        { t: 'p', x: 'The reducer needs just one profile in memory at a time and never touches the network. A later job can aggregate “age distribution per URL”.' },
        { t: 'callout', kind: 'key', x: '**The key is an address.** Mappers “send messages” to reducers: the key says where the value is delivered, and the framework does all the networking. Your code only sees “here is everything for key K”. It also shields you from partial failure: crashed tasks are retried transparently.' },
        { t: 'h', x: 'GROUP BY and sessionization' },
        { t: 'p', x: 'Grouping is the same trick minus the second dataset: set the mapper’s output key to the grouping field and the shuffle collects each group at one reducer, where you aggregate.' },
        { t: 'table', head: ['In SQL', 'In MapReduce'], rows: [
          ['`GROUP BY url` + `COUNT(*)`', 'Mapper emits `(url, 1)`; reducer counts'],
          ['`SUM(amount)`', 'Reducer adds up the values for the key'],
          ['Top-k per group', 'Reducer keeps the k best values for its key'],
          ['Sessionization (all actions of one user visit)', 'Key = user ID or session cookie; reducer orders events and splits into sessions']
        ], cap: 'Joining and grouping look the same on MapReduce: pick a key, let the shuffle do the rest.' },
        { t: 'callout', kind: 'example', x: 'A/B test: events for one user are scattered across logs of many web servers. Group by user ID, order each user’s events by time, and compute “did people who saw the new page buy more?”.' }
      ]
    },
    {
      id: 'skew',
      title: 'Handling skew (hot keys)',
      tldr: 'If one key has vastly more data than the others (a celebrity user), one reducer gets swamped and the whole job waits for it. Fix: split the hot key across several reducers and replicate the other side.',
      points: [
        'Skew = one reducer processes far more records than the rest. The job is only done when the slowest reducer finishes.',
        'Hot keys (“linchpin objects”): celebrities with millions of followers, a default “unknown” user ID, a giant customer.',
        '**Skewed join (Pig):** sample first to find hot keys; send records for a hot key to a random reducer among several; replicate the other input to all of them.',
        '**Sharded join (Crunch)** is the same but you list hot keys yourself; **Hive** puts hot keys in separate files and uses a map-side join for them.',
        'For GROUP BY on a hot key: aggregate in two stages (random partial aggregates first, then combine).'
      ],
      blocks: [
        { t: 'p', x: '“Bring everything for key K to one place” breaks when K is enormous. In a social network, most users have a few hundred followers but a celebrity has millions. Joining or grouping by that key sends millions of rows to one reducer while the others finish early and sit idle.' },
        { t: 'bars', q: true, cap: 'Records per reducer in a join by user ID. The job (and everything downstream) waits for reducer 1.', items: [
          { label: 'Reducer 1 (celebrity)', value: 40, color: 'red', text: '40M records' },
          { label: 'Reducer 2', value: 3, color: 'green', text: '3M' },
          { label: 'Reducer 3', value: 4, color: 'green', text: '4M' },
          { label: 'Reducer 4', value: 3, color: 'green', text: '3M' }
        ] },
        { t: 'h', x: 'Skewed join: spread the hot key, replicate the other side' },
        { t: 'flow', q: true, cap: 'Events for the hot user go to a random one of 3 reducers; the single profile row is copied to all 3, so each reducer can still complete its part of the join.', cols: 4, rows: 3,
          nodes: [
            { id: 'ev', label: 'Hot user’s events', sub: 'millions of rows', col: 0, row: 0, color: 'amber' },
            { id: 'pr', label: 'Hot user’s profile', sub: '1 row', col: 0, row: 2, color: 'teal' },
            { id: 'r1', label: 'Reducer A', col: 2, row: 0, color: 'purple' },
            { id: 'r2', label: 'Reducer B', col: 2, row: 1, color: 'purple' },
            { id: 'r3', label: 'Reducer C', col: 2, row: 2, color: 'purple' },
            { id: 'o', label: 'Joined output', col: 3.2, row: 1, color: 'green', shape: 'db', w: 130 }
          ],
          edges: [
            { from: 'ev', to: 'r1', color: 'amber', label: 'random pick, 1 of 3' }, { from: 'ev', to: 'r2', color: 'amber' }, { from: 'ev', to: 'r3', color: 'amber' },
            { from: 'pr', to: 'r3', color: 'teal', label: 'copied to ALL 3' }, { from: 'pr', to: 'r2', color: 'teal' }, { from: 'pr', to: 'r1', color: 'teal' },
            { from: 'r1', to: 'o', color: 'green' }, { from: 'r2', to: 'o', color: 'green' }, { from: 'r3', to: 'o', color: 'green' }
          ] },
        { t: 'p', x: 'You pay with extra copies of the small side for hot keys only, in exchange for parallelism. It is the same randomization trick used to relieve hot spots in partitioned databases (Chapter 6).' },
        { t: 'table', head: ['Tool', 'How hot keys are found', 'Strategy'], rows: [
          ['Pig “skewed join”', 'A sampling job finds them automatically', 'Random reducer for the hot side; replicate the other side to all of them'],
          ['Crunch “sharded join”', 'You name them explicitly', 'Same idea as Pig'],
          ['Hive skewed join', 'Declared in table metadata', 'Hot-key rows stored in separate files, joined map-side (broadcast)']
        ] },
        { t: 'h', x: 'Skew in GROUP BY: two-stage aggregation' },
        { t: 'steps', items: [
          { title: 'Stage 1', x: 'Send rows for a hot key to a **random** reducer. Each reducer aggregates only its slice (e.g. a partial count) and emits a compact result per key.' },
          { title: 'Stage 2', x: 'A second job groups the few partial results by the real key and combines them into the final value.' }
        ] },
        { t: 'callout', kind: 'interview', x: 'If a batch or shuffle-heavy job “hangs at 99%”, suspect skew: look for one straggler task with huge input. Name the remedies: salt the key, broadcast the small side, pre-aggregate before the shuffle. Spark’s adaptive query execution automates some of this today.' }
      ]
    },
    {
      id: 'broadcast-hash-join',
      title: 'Map-side joins: the broadcast hash join',
      tldr: 'If one side of the join is small, load it fully into memory in every mapper and join while scanning the big side. No shuffle, no sort, no reducers.',
      points: [
        'Reduce-side joins assume nothing about the data but pay for sort, copy and merge of everything.',
        'A **map-side join** is a cut-down job with no reducers and no sorting; each mapper reads a block and writes an output file.',
        '**Broadcast hash join:** the small input is “broadcast” (every mapper reads all of it) into an in-memory hash table; the big input streams past it.',
        'Requirement: the small side must fit in each mapper’s memory (or a local read-only index that the OS page cache keeps hot).',
        'Known as “replicated join” in Pig, “MapJoin” in Hive; also used by Impala, Spark and Flink.'
      ],
      blocks: [
        { t: 'p', x: 'The reduce-side sort-merge join is the safe default: mappers just prepare the data, so you need no assumptions about it. The price is that all the data gets sorted, copied across the network, merged, and possibly spilled to disk several times. If you *can* assume something about the inputs, you can skip all that.' },
        { t: 'p', x: 'The simplest assumption: one input is small. Suppose the user table fits in memory. Each mapper starts by reading the whole user table from HDFS into a hash table, then scans its block of activity events and looks up each user ID. There is still one mapper per block of the big input, and every one of them loads the same small table.' },
        { t: 'flow', q: true, cap: 'Broadcast hash join: the small table is copied to every mapper; the big table is never moved or reshuffled.', cols: 4, rows: 3,
          nodes: [
            { id: 'us', label: 'User table', sub: 'small: fits in RAM', col: 0, row: 1, color: 'teal', shape: 'db' },
            { id: 'm1', label: 'Mapper 1', sub: 'scans events block 1\nhash table of ALL users', col: 1.7, row: 0, color: 'blue' },
            { id: 'm2', label: 'Mapper 2', sub: 'scans events block 2\nhash table of ALL users', col: 1.7, row: 1, color: 'blue' },
            { id: 'm3', label: 'Mapper 3', sub: 'scans events block 3\nhash table of ALL users', col: 1.7, row: 2, color: 'blue' },
            { id: 'o1', label: 'Output 1', col: 3.2, row: 0, color: 'green', shape: 'db', w: 110 },
            { id: 'o2', label: 'Output 2', col: 3.2, row: 1, color: 'green', shape: 'db', w: 110 },
            { id: 'o3', label: 'Output 3', col: 3.2, row: 2, color: 'green', shape: 'db', w: 110 }
          ],
          edges: [
            { from: 'us', to: 'm1', color: 'teal' }, { from: 'us', to: 'm2', color: 'teal', label: 'broadcast' }, { from: 'us', to: 'm3', color: 'teal' },
            { from: 'm1', to: 'o1', color: 'green' }, { from: 'm2', to: 'o2', color: 'green' }, { from: 'm3', to: 'o3', color: 'green' }
          ] },
        { t: 'compare',
          left: { title: 'Reduce-side join', sub: 'sort-merge', points: ['+ Works on any input, no assumptions', '- Everything sorted, shuffled, merged', '- Data hits disk several times', 'Output partitioned and sorted by the join key'] },
          right: { title: 'Broadcast hash join', sub: 'map-side', points: ['+ No sort, no shuffle, no reducers', '+ Big input is read exactly once, locally', '- Small side must fit in memory', '- Whole small side is copied to every mapper', 'Output partitioned like the big input'] } },
        { t: 'callout', kind: 'example', x: 'Joining 5 TB of click events with a 300 MB table of product metadata: broadcast the 300 MB. Joining 5 TB of events with a 2 TB user table: you cannot, so use another strategy (reduce-side, or the partitioned join next).' },
        { t: 'callout', kind: 'real', x: 'Hive `MapJoin`, Pig “replicated join”, Cascading and Crunch have it; Impala and Spark SQL do it (Spark calls it a broadcast join, and broadcasts tables below a configurable size threshold automatically). It is the first thing to try for “big fact table, small dimension table”.' },
        { t: 'details', title: 'Go deeper: when the small side is a bit too big', blocks: [
          { t: 'p', x: 'Instead of a hash table in RAM, each mapper can keep the small input as a **read-only index on local disk**. The frequently used pages stay in the OS page cache, so lookups are almost as fast as an in-memory hash table without requiring the whole thing to fit in RAM.' }
        ] }
      ]
    },
    {
      id: 'partitioned-and-merge-joins',
      title: 'Partitioned hash joins and map-side merge joins',
      tldr: 'If both inputs are already partitioned the same way, each mapper only needs its own partition of each side. If they are also sorted by the key, a mapper can merge them like a zipper with almost no memory.',
      points: [
        '**Partitioned hash join (bucketed map join):** both inputs split by the same key, same hash function, same partition count; mapper *i* loads only partition *i* of the small side.',
        '**Map-side merge join:** inputs partitioned **and sorted** the same way; the mapper walks both in key order. No memory limit on either side.',
        'These layouts usually come from earlier jobs that already partitioned and sorted their output.',
        'The output of a map-side join keeps the big input’s partitioning/sorting; a reduce-side join’s output is partitioned and sorted by the join key.',
        'Physical layout (partition count, partition key, sort key) must be tracked in metadata (Hive metastore / HCatalog), not just a directory name.'
      ],
      blocks: [
        { t: 'h', x: 'Partitioned hash join' },
        { t: 'p', x: 'Suppose both the events and the user table were written split by the same rule, say even versus odd user IDs. Then all the users that can match events in partition 0 are in the user table’s partition 0. Each mapper loads only its own slice of the user table into a hash table, so the “small” side can be much bigger than one machine’s RAM overall.' },
        { t: 'flow', q: true, cap: 'Partitioned hash join. Mapper i reads only partition i of each side. (Two partitions shown; real jobs have tens or hundreds.)', cols: 4, rows: 4.4,
          nodes: [
            { id: 'u0', label: 'Users', sub: 'partition 0 (even IDs)', col: 0, row: 0, color: 'teal', shape: 'db' },
            { id: 'e0', label: 'Events', sub: 'partition 0 (even IDs)', col: 0, row: 1, color: 'gray', shape: 'db' },
            { id: 'm0', label: 'Mapper 0', sub: 'hash table of users P0', col: 1.5, row: 0.5, color: 'blue' },
            { id: 'o0', label: 'Output 0', col: 3.1, row: 0.5, color: 'green', shape: 'db', w: 110 },
            { id: 'u1', label: 'Users', sub: 'partition 1 (odd IDs)', col: 0, row: 2.4, color: 'teal', shape: 'db' },
            { id: 'e1', label: 'Events', sub: 'partition 1 (odd IDs)', col: 0, row: 3.4, color: 'gray', shape: 'db' },
            { id: 'm1', label: 'Mapper 1', sub: 'hash table of users P1', col: 1.5, row: 2.9, color: 'blue' },
            { id: 'o1', label: 'Output 1', col: 3.1, row: 2.9, color: 'green', shape: 'db', w: 110 }
          ],
          edges: [
            { from: 'u0', to: 'm0', color: 'teal', label: 'build table' }, { from: 'e0', to: 'm0', label: 'scan & probe' }, { from: 'm0', to: 'o0', color: 'green' },
            { from: 'u1', to: 'm1', color: 'teal', label: 'build table' }, { from: 'e1', to: 'm1', label: 'scan & probe' }, { from: 'm1', to: 'o1', color: 'green' }
          ] },
        { t: 'callout', kind: 'warn', x: 'Only valid if both datasets use the **same key, same hash function and same number of partitions**. Re-partitioning with a different count silently breaks the join, which is why this is usually arranged by earlier jobs in the same workflow.' },
        { t: 'h', x: 'Map-side merge join' },
        { t: 'p', x: 'If the inputs are partitioned the same way *and sorted by the key*, you do not need a hash table at all. A mapper reads both files front to back, advancing whichever cursor has the smaller key and emitting matches. This is the same merge a reducer would do, just done early. Memory use is tiny, so neither side needs to fit in RAM.' },
        { t: 'flow', q: true, cap: 'Map-side merge join: two sorted streams, two cursors.', cols: 4, rows: 2,
          nodes: [
            { id: 'us', label: 'Users (sorted)', sub: 'partition i, by user_id', col: 0, row: 0, color: 'teal', shape: 'db' },
            { id: 'ev', label: 'Events (sorted)', sub: 'partition i, by user_id', col: 0, row: 1, color: 'gray', shape: 'db' },
            { id: 'm', label: 'Merge mapper', sub: 'walk both in key order', col: 1.5, row: 0.5, color: 'blue' },
            { id: 'out', label: 'Joined output', col: 3.1, row: 0.5, color: 'green', shape: 'db', w: 130 }
          ],
          edges: [{ from: 'us', to: 'm', color: 'teal', label: 'read in order' }, { from: 'ev', to: 'm', label: 'read in order' }, { from: 'm', to: 'out', color: 'green' }] },
        { t: 'code', lang: 'text', cap: 'Zipper merge (both inputs sorted by user_id)', x: 'users : 3        7        9   12\nevents: 3 3 3    7 7          12 12\n         ^ match  ^ match  ^ no events   ^ match\nadvance whichever side has the smaller key' },
        { t: 'h', x: 'Which join, and what shape is the output?' },
        { t: 'table', q: true, head: ['Join', 'Needs from the inputs', 'Output layout'], rows: [
          ['Reduce-side sort-merge', 'Nothing', 'Partitioned and sorted by the join key'],
          ['Broadcast hash (map-side)', 'One side small enough for RAM', 'Same partitioning/sorting as the big input'],
          ['Partitioned hash (map-side)', 'Same key, hash and partition count on both', 'Same as the big input'],
          ['Merge (map-side)', 'Same partitioning **and** sorted by key', 'Same as the inputs (partitioned and sorted)']
        ] },
        { t: 'p', x: 'This means that to optimize a workflow you must know the physical layout of datasets, not just their format and directory: how many partitions, by which key, sorted by which key. In the Hadoop world that metadata lives in the Hive metastore or HCatalog.' },
        { t: 'callout', kind: 'interview', x: 'Co-partitioning is the general trick: if two big tables are going to be joined often, store both bucketed (and sorted) by the join key so that the join becomes local. Spark and Hive call this bucketing; warehouses such as BigQuery, Redshift and Snowflake have similar clustering and distribution keys.' }
      ]
    },
    {
      id: 'batch-outputs',
      title: 'The output of batch workflows',
      tldr: 'Batch jobs usually do not produce reports. They produce derived data that serves production: search indexes, recommendation tables, ML models. Build them as immutable files, then bulk-load or swap them in.',
      points: [
        'Batch is neither OLTP (look up a few rows) nor classic analytics (reports); its output is often another data structure.',
        '**Search indexes:** mappers partition documents, each reducer builds the index for its partition, files are written once and swapped in. Rebuild from scratch when documents change.',
        '**Key-value stores:** build the database *files* inside the job, then load them onto read-only servers in bulk.',
        'Do not write from each task straight into a live database: too slow, can overload it, and exposes partial results of failed or retried tasks.',
        'Immutable files let a server switch to the new version atomically and roll back by switching to the old one.'
      ],
      blocks: [
        { t: 'p', x: 'We have covered how to run jobs. What are they *for*? OLTP queries fetch a few records by key for a user. Analytics queries scan lots of data and produce a report for a human. Batch workflows are scan-heavy like analytics, but their output is often **a data structure that another system will serve**.' },
        { t: 'h', x: 'Building search indexes' },
        { t: 'p', x: 'Google’s original MapReduce use case was building its search index as a workflow of 5 to 10 jobs. A full-text index (as in Lucene) is a term dictionary pointing to postings lists of document IDs. Building a document-partitioned index parallelizes beautifully: mappers split the documents, each reducer builds the index for one partition, and the files are written to the filesystem. Queries only read them, so they never change after creation.' },
        { t: 'flow', q: true, cap: 'Building a search index as a batch workflow: documents in, immutable index files out.', cols: 5, rows: 1, cw: 168,
          nodes: [
            { id: 'docs', label: 'Documents', sub: 'a fixed set', col: 0, row: 0, color: 'gray', shape: 'db', w: 130 },
            { id: 'map', label: 'Mappers', sub: 'partition the docs', col: 1, row: 0, color: 'blue', w: 130 },
            { id: 'red', label: 'Reducers', sub: 'one index per partition', col: 2, row: 0, color: 'purple', w: 130 },
            { id: 'idx', label: 'Index files', sub: 'immutable, in HDFS', col: 3, row: 0, color: 'green', shape: 'db', w: 130 },
            { id: 'srv', label: 'Search servers', sub: 'swap in new files', col: 4, row: 0, color: 'teal', w: 130 }
          ],
          edges: [{ from: 'docs', to: 'map' }, { from: 'map', to: 'red' }, { from: 'red', to: 'idx' }, { from: 'idx', to: 'srv' }] },
        { t: 'p', x: 'When the documents change, the simplest approach is to **rerun the whole workflow and replace the old index wholesale**. It is wasteful if only a few documents changed, but very easy to reason about: documents in, index out. The alternative is incremental updates (Lucene writes new segment files and merges in the background), which we revisit with streams in Chapter 11.' },
        { t: 'h', x: 'Key-value stores as batch output' },
        { t: 'p', x: 'The same applies to recommendation lists (“people you may know”) or ML models: the job computes a table keyed by user ID or product ID, and the web app must query it online. How does it get from Hadoop into a serving database?' },
        { t: 'compare',
          left: { title: 'The obvious but bad way', sub: 'every task writes records into the live DB', points: ['- One network call per record is orders of magnitude slower than batch throughput', '- Hundreds of parallel tasks can overwhelm the DB and hurt the live queries', '- Retried and speculative task attempts produce externally visible side effects', '- Partial results of a failed job leak into production'] },
          right: { title: 'The good way', sub: 'build DB files in the job, then bulk-load', points: ['+ Job writes files into its output directory (all-or-nothing like any other output)', '+ Files are loaded onto servers in bulk, copying at full speed', '+ Server keeps serving old files, then switches atomically', '+ Switching back is trivial since old files are still there'] } },
        { t: 'flow', q: true, cap: 'Bulk-loading batch output into a read-only key-value store: build files, copy them over while the old files keep serving, then switch.', cols: 5, rows: 1, cw: 186,
          nodes: [
            { id: 'job', label: 'Batch job', sub: 'e.g. recommendations', col: 0, row: 0, color: 'blue', w: 130 },
            { id: 'files', label: 'New DB files', sub: 'immutable, in HDFS', col: 1.35, row: 0, color: 'green', shape: 'db', w: 130 },
            { id: 'kv', label: 'Key-value servers', sub: 'serve old files meanwhile', col: 2.85, row: 0, color: 'purple', w: 140 },
            { id: 'app', label: 'Web app', sub: 'queries by user ID', col: 4.05, row: 0, color: 'teal', shape: 'round', w: 130 }
          ],
          edges: [{ from: 'job', to: 'files' }, { from: 'files', to: 'kv', label: 'copy, then\nswitch', color: 'green' }, { from: 'app', to: 'kv', label: 'reads' }] },
        { t: 'callout', kind: 'real', x: 'Voldemort (LinkedIn), Terrapin (Pinterest), ElephantDB and HBase bulk loading all build store files in MapReduce. Read-only stores have simple on-disk structures; no write-ahead log, since nothing is ever updated in place. Sorting by key (what the shuffle already does) is most of the work of building an index.' }
      ]
    },
    {
      id: 'batch-philosophy',
      title: 'The philosophy of batch outputs',
      tldr: 'Treat inputs as immutable and writes as “create a new output”. Then a bug is fixed by deploying new code and re-running, failed tasks are retried safely, and many consumers can share the same data.',
      points: [
        '**Human fault tolerance:** ship a bug, roll back the code, rerun, and the output is correct again. A read-write database does not offer this: the bad writes remain.',
        'Easy rollback means faster, braver development (minimize irreversibility).',
        'Automatic task retries are safe because inputs are immutable and failed attempts’ output is discarded.',
        'The same files feed many jobs, including monitors that compare today’s output with yesterday’s.',
        'Logic is separated from wiring (input/output paths), so teams reuse jobs; Avro/Parquet replace untyped text parsing.'
      ],
      blocks: [
        { t: 'p', x: 'Unix encourages experimentation by being explicit about dataflow: read input, write output, leave everything else untouched. MapReduce inherits it: inputs are immutable, any earlier output is wholly replaced by the new output, and there are no other side effects. Not only is that fast, it makes systems much easier to live with.' },
        { t: 'flow', q: true, cap: 'Rolling back a bad deploy of a batch job: point consumers back at the old output (or rerun the old code). The input was never touched.', cols: 4, rows: 2,
          nodes: [
            { id: 'in', label: 'Input data', sub: 'immutable', col: 0, row: 0.5, color: 'gray', shape: 'db' },
            { id: 'j1', label: 'Job v1', col: 1, row: 0, color: 'blue' },
            { id: 'j2', label: 'Job v2', sub: 'has a bug', col: 1, row: 1, color: 'red' },
            { id: 'o1', label: 'output/v1', sub: 'good', col: 2, row: 0, color: 'green', shape: 'db' },
            { id: 'o2', label: 'output/v2', sub: 'corrupted', col: 2, row: 1, color: 'red', shape: 'db' },
            { id: 'ap', label: 'Consumers', sub: 'switched back to v1', col: 3, row: 0, color: 'teal', shape: 'round' }
          ],
          edges: [
            { from: 'in', to: 'j1' }, { from: 'in', to: 'j2' }, { from: 'j1', to: 'o1' }, { from: 'j2', to: 'o2' },
            { from: 'ap', to: 'o1', color: 'green' }, { from: 'ap', to: 'o2', style: 'dashed', color: 'red', label: 'ignored' }
          ] },
        { t: 'callout', kind: 'key', q: true, x: '**Human fault tolerance.** If buggy code writes bad data into a read-write database, rolling back the code fixes nothing: the corrupted rows remain. In a batch workflow, bad output is a throwaway file. Fix the code, rerun, replace.' },
        { t: 'table', head: ['Property', 'Read-write database', 'Batch job on immutable files'], rows: [
          ['Bug writes bad data', '✗ stays until cleaned up by hand', '✓ delete the output, rerun'],
          ['Retry after a crash', '⚠ needs idempotence or transactions', '✓ just rerun the task; failed output is discarded'],
          ['Experimenting', '⚠ risky; touches live state', '✓ run any version, any number of times'],
          ['Many readers', '⚠ contention with live traffic', '✓ same files can feed many jobs']
        ] },
        { t: 'ul', items: [
          '**Fast iteration:** rollback is cheap, so mistakes cost little (“minimizing irreversibility”).',
          '**Safe retries:** a failed map or reduce task is re-run on the same input; a bug that fails every time eventually fails the whole job, while a transient fault just disappears.',
          '**Monitoring jobs:** the same input/output files can feed jobs that compute metrics and check, say, that output size did not suddenly halve.',
          '**Separation of concerns:** one team writes a job that does one thing well; others choose where and when to run it, exactly like Unix tools.'
        ] },
        { t: 'callout', kind: 'real', title: 'Hadoop vs. Unix', x: 'Unix tools parse untyped text over and over (`{print $7}`). On Hadoop, files are usually in self-describing, schema-based formats like **Avro** or **Parquet** that support schema evolution (Chapter 4), removing most of that low-value parsing.' },
        { t: 'callout', kind: 'interview', x: 'Pitch batch derived data as the safe way to build read models: the log or raw tables are the source of truth, and any index, cache or table derived from them can be thrown away and rebuilt. We will see this “derived data” theme again in Chapters 11 and 12.' }
      ]
    },
    {
      id: 'hadoop-vs-mpp',
      title: 'Hadoop vs. distributed databases: storage and processing',
      tldr: 'MPP databases came first and already knew parallel joins. Hadoop’s difference is generality: HDFS stores any bytes (schema-on-read), and any code or engine can process them, side by side on one cluster.',
      points: [
        '**MPP databases** (Teradata, Gamma, Vertica…): run parallel SQL on a cluster; tightly integrated storage, optimizer, scheduler.',
        '**Diversity of storage:** HDFS takes raw bytes in any format. Dump data now, decide on structure later (data lake, “sushi principle”: raw data is better).',
        'Schema-on-read shifts the burden of interpretation to the consumer, which suits independent teams.',
        '**Diversity of processing:** SQL (Hive, Impala), custom code, ML, graph, full-text indexing can share the same files and cluster.',
        'Typical use: ETL. Land raw data in HDFS, clean and transform with jobs, load modelled tables into a warehouse.'
      ],
      blocks: [
        { t: 'p', x: 'Everything so far (partitioned parallel joins, group-bys) had been done by **massively parallel processing (MPP) databases** for a decade. So what did Hadoop add? Not new algorithms, but a different *philosophy*: MPP databases are parallel SQL engines, while HDFS plus MapReduce is more like a general-purpose operating system for big data.' },
        { t: 'table', q: true, head: ['', 'MPP database', 'Hadoop (HDFS + engines)'], rows: [
          ['What is stored', 'Data modelled up front (relational) in a proprietary format', 'Any bytes: logs, images, sensor data, genomes, DB dumps'],
          ['Schema', 'Schema-on-write; careful modelling before import', 'Schema-on-read; interpret when you use it'],
          ['Processing', 'SQL, one tightly integrated optimized engine', 'Anything: SQL, custom code, ML, graph, indexing'],
          ['Strength', 'Fast for the queries it is designed for; analysts use BI tools', 'Flexible; same data and cluster for many workloads'],
          ['Weakness', 'Awkward for non-SQL work; slow to onboard data', 'More to build yourself; quality is the consumer’s problem']
        ] },
        { t: 'h', x: 'Diversity of storage' },
        { t: 'p', x: 'MPP databases demand modelling before loading. Hadoop made it acceptable to dump everything into HDFS first and figure it out later. A purist objects, but in practice getting data from many departments into one place quickly, even in raw form, is worth more than a perfect upfront model, because it makes cross-dataset joins possible at all. Different consumers can then derive different views from the same raw data.' },
        { t: 'flow', q: true, cap: 'The data-lake pattern: raw data lands first; different engines process the same files; modelled data may still flow on to a warehouse.', cols: 4, rows: 3,
          nodes: [
            { id: 's1', label: 'OLTP database dumps', col: 0, row: 0, color: 'gray', shape: 'db' },
            { id: 's2', label: 'Application logs', col: 0, row: 1, color: 'gray', shape: 'db' },
            { id: 's3', label: 'Images, sensors…', col: 0, row: 2, color: 'gray', shape: 'db' },
            { id: 'lake', label: 'Distributed FS', sub: 'raw bytes, any format', col: 1.4, row: 1, color: 'blue', shape: 'db' },
            { id: 'c1', label: 'SQL (Hive, Impala)', col: 3, row: 0, color: 'purple' },
            { id: 'c2', label: 'Custom jobs, ML', sub: 'Spark, MapReduce', col: 3, row: 1, color: 'amber' },
            { id: 'c3', label: 'ETL into warehouse', sub: 'modelled tables', col: 3, row: 2, color: 'green' }
          ],
          edges: [
            { from: 's1', to: 'lake' }, { from: 's2', to: 'lake' }, { from: 's3', to: 'lake' },
            { from: 'lake', to: 'c1' }, { from: 'lake', to: 'c2' }, { from: 'lake', to: 'c3' }
          ] },
        { t: 'callout', kind: 'note', title: 'Sushi principle', x: '“Raw data is better.” The producer dumps data as is; the consumer decides on the schema (schema-on-read). That moves effort to the consumer, which is great when producers and consumers are different teams with different priorities, and painful if nobody curates anything.' },
        { t: 'h', x: 'Diversity of processing' },
        { t: 'p', x: 'SQL is wonderful but cannot express everything: recommendation systems, relevance-ranked full-text indexes, image analysis, fraud scoring with custom feature engineering all need arbitrary code. MapReduce let engineers run their own code over huge datasets. SQL could then be built on top (that is what Hive is), and later engines (Spark, Flink, Tez) came along as additional options, all running on one shared cluster and reading the same files. No need to copy data into a separate specialized system for each workload.' },
        { t: 'callout', kind: 'real', x: 'The Hadoop ecosystem even includes an OLTP-style store (HBase, an LSM-tree store) and an MPP-style SQL engine (Impala) that both use HDFS for storage but skip MapReduce. They coexist with batch jobs on the same cluster.' }
      ]
    },
    {
      id: 'frequent-faults',
      title: 'Designing for frequent faults',
      tldr: 'MapReduce writes to disk eagerly and retries individual tasks, not whole jobs. The reason is less “hardware is flaky” and more “batch tasks run at low priority and get preempted by production services”.',
      points: [
        'MPP databases abort and re-run the whole query on a node failure (queries are short) and prefer in-memory processing.',
        'MapReduce recovers at **task granularity** and persists intermediate data to disk, which is a better bargain for long jobs.',
        'Google’s environment is mixed-use: online services and batch share machines; high-priority tasks can **preempt** low-priority ones.',
        'A one-hour MapReduce task had roughly a 5% chance of being preempted, far above the hardware-failure rate.',
        'Tolerating frequent kills buys better cluster utilization. Where there is no preemption (YARN, Kubernetes), these costs make less sense.'
      ],
      blocks: [
        { t: 'p', x: 'Batch jobs are more forgiving of failures than online services: no user is waiting, and you can always run them again. The two families still made opposite choices. An MPP database, facing a node crash, simply aborts the query and tries again, which is fine for queries lasting seconds or minutes. It also prefers data in memory (hash joins) to avoid disk. MapReduce instead retries only the failed **task**, and writes data to disk eagerly, partly for fault tolerance and partly because it assumes the data does not fit in RAM anyway.' },
        { t: 'p', x: 'Is that overhead justified? Machines do not crash that often. The explanation comes from the environment MapReduce was designed for: Google’s datacenters run online production services and batch jobs on the same machines. Every task has a resource budget (enforced with containers) and a priority; if a high-priority task needs resources, lower-priority tasks on that machine are killed.' },
        { t: 'seq', q: true, cap: 'Why batch tasks get killed: priority preemption in a mixed-use cluster. The job still finishes with the same result.', actors: [{ name: 'Online service', color: 'green' }, { name: 'Scheduler', color: 'purple' }, { name: 'Map task 7', color: 'blue' }, 'Other machine'],
          steps: [
            { from: 'Online service', to: 'Scheduler', label: 'traffic spike:\nneed more RAM' },
            { from: 'Scheduler', to: 'Map task 7', label: 'preempt (kill)', color: 'red' },
            { crash: 'Map task 7' },
            { from: 'Scheduler', to: 'Other machine', label: 're-run task 7', color: 'blue' },
            { note: 'Same input block, deterministic code: same output', over: ['Scheduler', 'Other machine'], color: 'green' },
            { from: 'Other machine', to: 'Scheduler', label: 'done', dashed: true, color: 'green' }
          ] },
        { t: 'callout', kind: 'example', title: 'The numbers', x: 'A task running for an hour has about a 5% chance of being preempted, more than ten times the rate of hardware-related failures. For a job with 100 tasks of 10 minutes each, the chance that at least one gets killed is above 50% (about 57%). Rerunning the whole job each time would essentially never finish; rerunning one task is cheap.' },
        { t: 'bars', unit: '%', max: 100, cap: 'Probability that a job sees at least one preempted task (5% per task-hour)', items: [
          { label: '1 task × 1 hour', value: 5, color: 'green' },
          { label: '100 tasks × 10 min', value: 57, color: 'amber' },
          { label: '1,000 tasks × 1 hour', value: 100, color: 'red', text: '~100%' }
        ] },
        { t: 'compare',
          left: { title: 'MPP database', points: ['Node dies: abort query, retry the query', 'Keeps data in memory where possible', 'Good for short queries (seconds to minutes)'] },
          right: { title: 'MapReduce', points: ['Task dies or is preempted: rerun just that task', 'Writes intermediate and output data to disk', 'Good for huge, long jobs that will almost certainly see a failure'] } },
        { t: 'callout', kind: 'key', q: true, x: 'MapReduce tolerates constant task termination not because the hardware is unreliable, but because **the freedom to kill tasks lets a shared cluster run at much higher utilization**. Take the preemption away (as most open-source schedulers do) and MapReduce’s heavy disk use looks like over-engineering, which is why newer engines make different choices.' }
      ]
    },
    {
      id: 'materialization',
      title: 'Materialization of intermediate state',
      tldr: 'MapReduce writes every job’s output to the distributed filesystem before the next job reads it. That is great for shared datasets but wasteful for temporary hand-offs: waiting, redundant mappers, needless replication.',
      points: [
        '**Materialization** = eagerly writing intermediate results to files (like a materialized view) instead of streaming them.',
        'Unix pipes stream through a small buffer; MapReduce chains write full temp files to HDFS.',
        'Downside 1: job N+1 cannot start until **every** task of job N has finished, so stragglers stall the workflow.',
        'Downside 2: many mappers just re-read what the previous reducer wrote; that work is redundant.',
        'Downside 3: intermediate files are replicated across machines, overkill for temporary data.'
      ],
      blocks: [
        { t: 'p', x: 'In MapReduce, jobs only touch the world through their input and output directories. That is perfect when the output is a dataset you want to **publish**: named, findable, reusable by other teams’ jobs. But in a 50-job recommendation pipeline, most of those directories are only ever read by the next job of the same team. They are just plumbing, yet each one is fully written, replicated and read back. Writing intermediate state out in full is called **materialization**.' },
        { t: 'flow', q: true, cap: 'MapReduce chain: each job finishes completely, writes replicated files to HDFS, and the next job starts by reading them back.', cols: 5, rows: 1, cw: 168,
          nodes: [
            { id: 'a', label: 'Job 1: Map', col: 0, row: 0, color: 'blue', w: 130 },
            { id: 'b', label: 'Job 1: Reduce', col: 1, row: 0, color: 'purple', w: 130 },
            { id: 'c', label: 'HDFS temp files', sub: 'replicated on disk', col: 2, row: 0, color: 'amber', shape: 'db', w: 130 },
            { id: 'd', label: 'Job 2: Map', sub: 'only re-reads them', col: 3, row: 0, color: 'blue', w: 130 },
            { id: 'e', label: 'Job 2: Reduce', col: 4, row: 0, color: 'purple', w: 130 }
          ],
          edges: [{ from: 'a', to: 'b' }, { from: 'b', to: 'c', color: 'amber' }, { from: 'c', to: 'd', color: 'amber' }, { from: 'd', to: 'e' }] },
        { t: 'compare',
          left: { title: 'Unix pipe', sub: 'streams', points: ['+ All processes start together', '+ Output consumed as soon as produced', '+ Tiny in-memory buffer, no disk'] },
          right: { title: 'MapReduce chain', sub: 'materializes', points: ['- Next job waits for the slowest task of the previous one', '- Extra mapper stage just to re-read data', '- Replicating throwaway files to several machines', '+ Durable: restart anything from the files'] } },
        { t: 'ol', items: [
          '**Barrier between jobs.** Skew or a slow machine produces a few stragglers; the whole workflow waits for them.',
          '**Redundant mappers.** A mapper often only reads back what a reducer wrote and prepares it for the next partition/sort. If the reducer’s output is already partitioned and sorted suitably, the next reduce could be chained directly.',
          '**Over-replication.** HDFS writes several copies of each block, which is a lot of I/O for data you will delete in an hour.'
        ] },
        { t: 'callout', kind: 'tip', x: 'Materialization is not bad per se. It is the right call for datasets with several consumers or long-lived value (a published table), and it makes restarts trivial. It is the wrong default for *every* hand-off inside one team’s pipeline.' }
      ]
    },
    {
      id: 'dataflow-engines',
      title: 'Dataflow engines: Spark, Tez and Flink',
      tldr: 'Dataflow engines run a whole workflow as one job: a graph of operators connected by streams of records. Sorting, shuffling and disk writes happen only where needed, and intermediate data stays in memory or local disk.',
      points: [
        'Examples: **Spark, Flink, Tez** (inspired by research systems Dryad and Nephele). Same programming idea as MapReduce: user functions called per record, work partitioned across machines.',
        'Operators generalize map and reduce; they can be wired in flexible ways, not just map → reduce → map → reduce.',
        'Three connection styles: repartition + sort (shuffle), repartition without sort, broadcast. These implement sort-merge, partitioned hash and broadcast joins.',
        'Benefits: no needless sorts or mappers, locality-aware scheduling, intermediate state in memory/local disk, no barriers between stages, JVMs reused.',
        'Pig, Hive and Cascading workflows can switch from MapReduce to Tez or Spark by configuration.'
      ],
      blocks: [
        { t: 'p', x: 'Dataflow engines fix the problems above by treating a whole workflow as **one job**. Since they know the entire graph of operators and how data flows between them, they can optimize across stages. Like MapReduce, they call user-defined functions on one record at a time, parallelize by partitioning input, and copy output across the network to become the next operator’s input. Unlike MapReduce, the functions (**operators**) are not forced to alternate map and reduce.' },
        { t: 'flow', q: true, cap: 'A dataflow job is a DAG of operators. Each edge picks how records move: stay put, hash-partition, broadcast, or repartition + sort.', cols: 5.4, rows: 3, cw: 172,
          nodes: [
            { id: 'se', label: 'Scan events', col: 0, row: 0, color: 'gray', shape: 'db', w: 130 },
            { id: 'su', label: 'Scan users', sub: 'small', col: 0, row: 2, color: 'gray', shape: 'db', w: 130 },
            { id: 'f', label: 'Filter, map', sub: 'no shuffle needed', col: 1, row: 0, color: 'blue', w: 130 },
            { id: 'j', label: 'Join', sub: 'broadcast hash join', col: 2.0, row: 1, color: 'purple', w: 140 },
            { id: 'g', label: 'Group by', sub: 'url, age bucket', col: 3.4, row: 1, color: 'purple', w: 130 },
            { id: 'w', label: 'Write', sub: 'result in HDFS', col: 4.4, row: 1, color: 'green', shape: 'db', w: 120 }
          ],
          edges: [
            { from: 'se', to: 'f' },
            { from: 'f', to: 'j', color: 'blue' },
            { from: 'su', to: 'j', color: 'teal', label: 'broadcast', dy: 6 },
            { from: 'j', to: 'g', color: 'amber', label: 'repartition\n+ sort' },
            { from: 'g', to: 'w' }
          ] },
        { t: 'table', head: ['Operator connection', 'What it does', 'Typical use'], rows: [
          ['Repartition + sort by key', 'Like the MapReduce shuffle', 'Sort-merge joins, grouping'],
          ['Repartition, no sort', 'Partition the same way, skip sorting (hash table order is random anyway)', 'Partitioned hash joins'],
          ['Broadcast', 'Send one operator’s output to every partition of another', 'Broadcast hash joins']
        ] },
        { t: 'h', x: 'What you gain over MapReduce' },
        { t: 'ul', items: [
          'Sorting and other expensive work happens only where an operator needs it, not between every map and reduce.',
          'No extra map stages: a mapper’s work can be folded into the previous operator (mapping does not change partitioning).',
          'The scheduler sees all data dependencies, so it can place a consumer on the same machine as its producer and exchange data via shared memory instead of the network.',
          'Intermediate state lives in memory or on local disk, not on replicated HDFS (MapReduce already did this for map output; dataflow engines generalize it).',
          'An operator starts as soon as its input is available; no waiting for a whole preceding stage.',
          'JVMs are reused, avoiding MapReduce’s one-new-JVM-per-task start-up cost.'
        ] },
        { t: 'p', x: 'Operators are a generalization of map and reduce, so anything that ran as MapReduce runs unchanged on these engines, usually much faster.' },
        { t: 'callout', kind: 'real', x: '**Tez** is a thin library that relies on YARN’s shuffle service for moving data; it commonly powers Hive and Pig. **Spark** and **Flink** are full frameworks with their own network layer, scheduler and high-level APIs (DataFrames, SQL). Spark is batch-first; Flink is built around pipelined, streaming-style execution.' }
      ]
    },
    {
      id: 'recomputation-fault-tolerance',
      title: 'Fault tolerance by recomputation, and pipelining',
      tldr: 'Without durable intermediate files, a lost partition is recomputed from whatever inputs survive. That requires knowing how data was derived and, ideally, deterministic operators. Pipelined execution works except where sorting needs all input.',
      points: [
        'MapReduce: intermediate files in HDFS are durable, so a failed task just reruns on its input.',
        'Spark/Flink/Tez: intermediate state is lost with the machine; **recompute** it from earlier stages or the original input.',
        'The framework tracks lineage: Spark’s **RDD** abstraction records ancestry; Flink instead checkpoints operator state.',
        '**Determinism matters.** A nondeterministic operator can produce different output on recompute, forcing downstream operators to be rerun too.',
        'If intermediate data is small or the computation CPU-heavy, materializing it can beat recomputing it.'
      ],
      blocks: [
        { t: 'p', x: 'Materializing to a distributed filesystem makes fault tolerance easy: restart the failed task, read the same durable input. Dataflow engines skip those writes, so when a machine dies the intermediate data on it vanishes. The engine must **recompute** it, from a previous stage if that still exists or otherwise from the original input (usually HDFS).' },
        { t: 'flow', q: true, cap: 'Recovery by recomputation: only the lost partition is rebuilt, using recorded lineage (which inputs and which operators produced it).', cols: 5, rows: 1, cw: 186,
          nodes: [
            { id: 'in', label: 'Input', sub: 'durable, in HDFS', col: 0, row: 0, color: 'gray', shape: 'db', w: 130 },
            { id: 's1', label: 'Stage 1 output', sub: 'in memory', col: 1.3, row: 0, color: 'green', w: 130 },
            { id: 's2', label: 'Stage 2 output', sub: 'LOST: machine died', col: 2.6, row: 0, color: 'red', dashed: true, w: 130 },
            { id: 'res', label: 'Stage 3 + result', col: 3.9, row: 0, color: 'blue', w: 120 }
          ],
          edges: [
            { from: 'in', to: 's1' }, { from: 's1', to: 's2', color: 'red' }, { from: 's2', to: 'res' },
            { from: 's2', to: 's1', style: 'dashed', color: 'amber', curve: -55, label: 'recompute from here' }
          ] },
        { t: 'p', x: 'To be able to recompute, the framework keeps track of how each piece of data was derived: which input partitions and which operators. Spark’s **resilient distributed dataset (RDD)** is that lineage record. Flink takes a different route and periodically checkpoints operator state, so a failed operator resumes from its last checkpoint.' },
        { t: 'h', x: 'Determinism' },
        { t: 'p', x: 'Suppose part of an operator’s output was already sent downstream, then the operator crashes and is rerun. If it now produces different output, downstream operators hold contradictory old and new data. The usual remedy is to kill and rerun the downstream operators too (a cascade). So make operators **deterministic**: same input, same output.' },
        { t: 'table', head: ['Hidden nondeterminism', 'Fix'], rows: [
          ['Iterating over a hash table (order is unspecified)', 'Sort first, or use ordered structures'],
          ['Random numbers (sampling, ML)', 'Seed the pseudo-random generator with a fixed value'],
          ['Reading the system clock', 'Pass timestamps in as data'],
          ['Calling external services or reading mutable external data', 'Snapshot the data into the input']
        ], cap: 'Nondeterminism creeps in easily; remove it before relying on recomputation.' },
        { t: 'callout', kind: 'warn', x: 'Recomputation is not always the cheaper answer. If the intermediate data is much smaller than the source data, or the computation is very CPU-intensive, writing the intermediate result to files can cost less than recomputing it after a failure.' },
        { t: 'h', x: 'Pipelining vs. materialization' },
        { t: 'p', x: 'Back to Unix: MapReduce is like writing each command’s output to a temp file, dataflow engines are more like pipes. Flink especially pipelines: operators pass records along without waiting for their whole input. Not everything can be pipelined: a **sort** must see all input before it can emit the first output (the last record might have the smallest key), so any sorting operator is a barrier. Plenty of the rest can stream.' },
        { t: 'callout', kind: 'key', q: true, x: 'Dataflow engines still read inputs from, and write final results to, a distributed filesystem, where inputs are immutable and outputs replace old ones. What they save is writing all the *intermediate* state to it. They trade slower recovery (recompute) for faster normal execution.' }
      ]
    },
    {
      id: 'graph-iterative',
      title: 'Graphs and iterative processing',
      tldr: 'Whole-graph algorithms (PageRank, transitive closure, recommendations) repeat “follow edges, propagate info” until nothing changes. Plain MapReduce is clumsy at this because it makes one pass and rereads everything each round.',
      points: [
        'Batch graph processing analyzes the **entire** graph offline, unlike OLTP-style graph queries that touch a few vertices.',
        'Example: **PageRank** estimates a page’s popularity from the pages linking to it, and feeds search ranking.',
        'Many graph algorithms are iterative: propagate along edges, repeat until a condition holds (e.g. no more changes).',
        'With MapReduce an external scheduler loops over jobs; each iteration reads the whole graph and writes a whole new one, even if little changed.',
        'Don’t confuse the dataflow engine’s DAG of operators with graph processing, where the *data* is the graph.'
      ],
      blocks: [
        { t: 'p', x: 'Earlier we used graphs for OLTP-style lookups (“find the friends of friends of this user”). It is also common to process an **entire** graph offline: ranking web pages with PageRank, computing recommendations, finding communities. Algorithms like these traverse edges one hop at a time, joining each vertex with its neighbours to push information along, and repeat until some condition is met. An example from Chapter 2: finding all locations contained in North America by repeatedly following “within” edges (a *transitive closure*).' },
        { t: 'callout', kind: 'gotcha', title: 'Naming confusion', x: 'Spark, Flink and Tez arrange *operators* as a directed acyclic graph (DAG). That is the flow of data between operators, and the records themselves are relational tuples. In **graph processing** the data itself is a graph. Same word, unrelated idea.' },
        { t: 'p', x: 'The “repeat until done” part is awkward for MapReduce because a job makes a single pass over its data. The usual workaround is a loop driven from outside:' },
        { t: 'flow', q: true, cap: 'Iterating with MapReduce: a scheduler reruns a whole job per step and checks a convergence condition.', cols: 4, rows: 2,
          nodes: [
            { id: 'g0', label: 'Graph (files)', sub: 'vertices + edges', col: 0, row: 0, color: 'gray', shape: 'db' },
            { id: 'job', label: 'One MapReduce job', sub: 'reads + writes ALL data', col: 1, row: 0, color: 'blue' },
            { id: 'g1', label: 'New graph state', sub: 'brand-new files', col: 2, row: 0, color: 'amber', shape: 'db' },
            { id: 'sch', label: 'Scheduler', sub: 'converged yet?', col: 1, row: 1, color: 'purple' },
            { id: 'res', label: 'Result', col: 2.4, row: 1, color: 'green', shape: 'round', w: 110 }
          ],
          edges: [
            { from: 'g0', to: 'job' }, { from: 'job', to: 'g1' }, { from: 'g1', to: 'sch' },
            { from: 'sch', to: 'job', label: 'no: run again', color: 'amber' },
            { from: 'sch', to: 'res', label: 'yes', color: 'green' }
          ] },
        { t: 'callout', kind: 'warn', x: 'This works, but it is very inefficient: MapReduce always reads the entire input and writes a completely new output for each iteration, even if only a small corner of the graph changed since last time. That inefficiency motivates a model that remembers state between iterations.' }
      ]
    },
    {
      id: 'pregel',
      title: 'The Pregel (bulk synchronous parallel) model',
      tldr: 'Think like a vertex: in each round, every vertex that received messages runs a function, updates its in-memory state, and sends messages along edges. A barrier between rounds makes it deterministic and checkpointable.',
      points: [
        'Pregel (Giraph, Spark GraphX, Flink Gelly) = bulk synchronous parallel: rounds called **supersteps**.',
        'Vertices communicate only by **messages** to other vertex IDs; delivered at the next superstep. It is like a reducer call, but vertices keep state in memory between rounds.',
        'Only vertices with incoming messages do work, so quiet parts of the graph cost nothing.',
        'Fault tolerance by **checkpointing** all vertex state at the end of a superstep; roll back to the last checkpoint on failure.',
        'Graphs are usually partitioned by arbitrary vertex ID, so cross-machine messages dominate. A single machine often beats a cluster if the graph fits.'
      ],
      blocks: [
        { t: 'p', x: 'Recall how MapReduce mappers “send messages” to reducers via keys. Pregel uses the same idea for graphs: a vertex sends a message to another vertex, usually along an edge. In each iteration (**superstep**) the framework calls a function once for each vertex, passing it the messages sent to it in the previous round. The big difference from MapReduce: **a vertex remembers its state in memory** between supersteps, so the function only handles new messages.' },
        { t: 'flow', q: true, cap: 'One superstep. The barrier means all messages of this round arrive before the next round starts.', cols: 4, rows: 2,
          nodes: [
            { id: 'c', label: 'Compute', sub: 'vertices with mail\nupdate their state', col: 0, row: 0, color: 'blue' },
            { id: 's', label: 'Send messages', sub: 'to neighbour vertex IDs', col: 1, row: 0, color: 'purple' },
            { id: 'b', label: 'Barrier', sub: 'wait, deliver everything', col: 2, row: 0, color: 'amber' },
            { id: 'h', label: 'Done', sub: 'no messages left', col: 3, row: 0, color: 'green', shape: 'round', w: 120 },
            { id: 'k', label: 'Checkpoint', sub: 'save all vertex state', col: 2, row: 1, color: 'gray', shape: 'db' }
          ],
          edges: [
            { from: 'c', to: 's' }, { from: 's', to: 'b' },
            { from: 'b', to: 'h', label: 'quiet', color: 'green' },
            { from: 'b', to: 'k' }, { from: 'k', to: 'c', label: 'next superstep', color: 'amber' }
          ] },
        { t: 'code', lang: 'python', cap: 'Label propagation (find connected components) in the Pregel style', x: "def compute(vertex, messages):          # once per superstep, for vertices with mail\n    smallest = min([vertex.value] + messages)\n    if smallest < vertex.value:\n        vertex.value = smallest          # state stays in memory\n        for n in vertex.neighbors:\n            send(n, smallest)            # arrives at the next superstep\n    # no change -> send nothing; vertex goes idle until a message arrives" },
        { t: 'compare',
          left: { title: 'Iterating with MapReduce', points: ['- Rereads whole graph every round', '- Writes whole new graph every round', '- External scheduler checks convergence'] },
          right: { title: 'Pregel / BSP', points: ['+ Vertex state stays in memory', '+ Only vertices with messages do work', '+ Framework owns the loop and the barrier'] } },
        { t: 'cards', items: [
          { title: 'Fault tolerance', x: 'Even though the network may drop, duplicate or delay messages, Pregel guarantees each message is processed exactly once at its destination in the next superstep. Vertex state is checkpointed to durable storage at the end of a superstep; after a crash, roll back to the last checkpoint. If the algorithm is deterministic and messages are logged, only the lost partition can be recovered.' },
          { title: 'Parallel execution', x: 'A vertex does not know which machine it runs on; it sends to vertex IDs and the framework routes messages. Finding a partitioning that keeps chatty vertices together is hard, so graphs are often partitioned by arbitrary ID. Message traffic can then exceed the size of the graph itself.' }
        ] },
        { t: 'callout', kind: 'tip', title: 'Do you even need a cluster?', x: 'If the graph fits in the memory of one computer, a single-machine (even single-threaded) algorithm will likely outperform a distributed one. If it fits on one disk, tools like GraphChi make single-machine processing viable. Reach for Pregel when the graph truly cannot fit on one machine.' },
        { t: 'details', title: 'Go deeper: how Pregel relates to actors', blocks: [
          { t: 'p', x: 'Treat each vertex as an actor and Pregel resembles the actor model, with two differences: vertex state and messages are fault-tolerant and durable, and communication happens in fixed rounds (all messages of one round are delivered together), whereas actors have no such timing guarantee.' }
        ] }
      ]
    },
    {
      id: 'declarative-apis',
      title: 'High-level APIs and declarative query languages',
      tldr: 'Hive, Pig, Spark and Flink DataFrames let you say what to compute (join, group, filter) and let an optimizer pick how: which join algorithm, in what order, reading which columns. Batch engines now behave like MPP databases that also run arbitrary code.',
      points: [
        'Hand-written MapReduce is laborious (you implement joins yourself); Pig, Hive, Cascading, Crunch, then Spark and Flink dataflow APIs raised the level.',
        'Relational building blocks: join, group, filter, aggregate; implemented internally with the join/grouping algorithms from this chapter.',
        'Interactive use (shell, notebook) enables fast exploration, echoing the Unix spirit.',
        '**Declarative joins:** a cost-based optimizer chooses broadcast vs partitioned vs sort-merge, and can reorder joins to minimize intermediate state.',
        'Declarative filters and projections allow column pruning and vectorized execution; user callbacks remain available for arbitrary code.'
      ],
      blocks: [
        { t: 'p', x: 'Once the infrastructure for running batch jobs at petabyte scale was solved, attention moved to programming model and efficiency. Hand-writing mappers and reducers means implementing every join from scratch, so higher-level layers arrived: Pig, Hive, Cascading and Crunch on top of MapReduce, then Spark’s and Flink’s own dataflow APIs, many descended from Google’s FlumeJava. Under the hood they use relational operations and the algorithms of this chapter.' },
        { t: 'code', lang: 'python', cap: 'A Spark job: you state the join, the engine picks the algorithm', x: "events = spark.read.parquet('hdfs:///events/dt=2026-12-22')\nusers  = spark.read.parquet('hdfs:///users')\n\ntop = (events.join(users, 'user_id')            # WHAT, not HOW\n             .groupBy('url', (F.floor(users.age / 10) * 10).alias('age_bucket'))\n             .count()\n             .orderBy(F.desc('count'))\n             .limit(10))\ntop.explain()    # shows BroadcastHashJoin or SortMergeJoin, chosen by the optimizer" },
        { t: 'flow', q: true, cap: 'Because the join is declarative, the optimizer, not the programmer, picks the data movement based on statistics and layout.', cols: 4, rows: 3,
          nodes: [
            { id: 'q', label: 'Your query', sub: 'join(events, users)', col: 0, row: 1, color: 'teal' },
            { id: 'opt', label: 'Cost-based\noptimizer', sub: 'sizes, partitioning,\nstatistics', col: 1.4, row: 1, color: 'blue' },
            { id: 'p1', label: 'Broadcast hash join', sub: 'one side is small', col: 3, row: 0, color: 'green' },
            { id: 'p2', label: 'Partitioned / merge', sub: 'both sides pre-bucketed', col: 3, row: 1, color: 'amber' },
            { id: 'p3', label: 'Sort-merge join', sub: 'default: shuffle both', col: 3, row: 2, color: 'gray' }
          ],
          edges: [{ from: 'q', to: 'opt' }, { from: 'opt', to: 'p1' }, { from: 'opt', to: 'p2' }, { from: 'opt', to: 'p3' }] },
        { t: 'callout', kind: 'key', q: true, x: 'Specifying joins **declaratively** frees you from remembering every join algorithm: say which joins you need, and the optimizer (Hive, Spark and Flink have cost-based ones) decides how to run them, and can even reorder joins to shrink intermediate data.' },
        { t: 'h', x: 'Callbacks versus declarative: you get both' },
        { t: 'compare',
          left: { title: 'MapReduce-style callbacks', points: ['+ Arbitrary code: parsing, NLP, image analysis, numerical libraries, normal package managers', '+ Any input format', '- Opaque to the engine: calls per record, no optimization'] },
          right: { title: 'Declarative operators', points: ['+ Engine can prune columns and read only what it needs (columnar formats)', '+ Vectorized, cache-friendly inner loops; Spark generates JVM bytecode, Impala generates native code via LLVM', '+ Join order and algorithm optimization', '- Less freedom per operator'] } },
        { t: 'p', x: 'The point is the blend. Even a trivial filter or projection written as a callback costs a function call per record. Expressed declaratively, the optimizer can push it into a columnar scan. Batch frameworks that add declarative operators and optimizers start to look like MPP databases and can reach comparable performance, while keeping the ability to run arbitrary code and read arbitrary formats.' },
        { t: 'callout', kind: 'interview', x: 'In a design discussion, say “Spark SQL or DataFrames on Parquet in object storage” rather than “write MapReduce”. Then mention that the engine does broadcast joins for small dimension tables, prunes columns, and that skew still needs your attention.' }
      ]
    },
    {
      id: 'domain-specialization',
      title: 'Specialization for different domains',
      tldr: 'BI reporting is only one use of batch engines. ML, similarity search and genomics keep re-implementing the same building blocks, so reusable libraries run on top of the same engines. Batch frameworks and databases are converging.',
      points: [
        'MPP databases traditionally served business intelligence and reporting; batch engines serve many more domains.',
        '**Machine learning:** classification, recommendation, clustering. Mahout runs on MapReduce/Spark/Flink; MADlib runs inside an MPP database (Apache HAWQ).',
        '**Similarity / spatial search:** e.g. k-nearest neighbours: find the items closest to a given item in a multi-dimensional space.',
        '**Genomics:** approximate string matching to find similar but not identical sequences.',
        'As engines gain declarative operators and databases gain programmability, the two categories look more and more alike: they are all systems for storing and processing data.'
      ],
      blocks: [
        { t: 'p', x: 'Running arbitrary code is the flexible part. But whenever the same processing pattern keeps coming back, a reusable implementation beats everyone reinventing it. Databases historically specialized in reporting for analysts; batch engines pushed into much wider territory.' },
        { t: 'cards', q: true, items: [
          { title: 'Machine learning', x: 'Train classifiers (spam, anomalies, image recognition) and recommenders (people you may know). Libraries: Mahout, Spark MLlib; MADlib inside a database.' },
          { title: 'Similarity search', x: 'k-nearest neighbours and other spatial algorithms: find the closest items in some multi-dimensional space, i.e. similarity search.' },
          { title: 'Genome analysis', x: 'Approximate search for strings that are similar but not identical, running on engines like Spark.' }
        ] },
        { t: 'table', head: ['', 'Batch engines (Hive, Spark, Flink)', 'MPP databases / warehouses'], rows: [
          ['Started as', 'Run arbitrary code over files', 'Run parallel SQL over modelled tables'],
          ['Have gained', 'SQL, cost-based optimizers, columnar formats, vectorized execution', 'User-defined functions, ML libraries (e.g. MADlib), semi-structured data'],
          ['Still different', 'Open file formats, many processing models on one cluster', 'Tightly integrated storage, planner and execution']
        ], cap: 'The two families are moving toward each other.' },
        { t: 'callout', kind: 'note', title: 'Convergence', x: 'Batch engines add SQL, optimizers and columnar storage; MPP databases add user-defined functions and ML. The distinction between “Hadoop” and “database” keeps shrinking. Choose by workload, not by label.' },
        { t: 'callout', kind: 'real', x: 'Today’s cloud warehouses and lakehouses (BigQuery, Snowflake, Databricks, Trino over object storage) are descendants of both families: SQL optimizers and columnar formats from MPP, separate storage and compute and open file formats from the Hadoop world.' }
      ]
    },
  ],
  cheatsheet: { title: 'Batch processing cheat sheet', blocks: [
    { t: 'table', head: ['Join strategy', 'Where it runs', 'Needs from the inputs', 'Cost / data movement', 'Use when'], rows: [
      ['Sort-merge (reduce-side)', 'Reducers', 'Nothing', 'Shuffle + sort + merge of **both** inputs; disk-heavy', 'Default; both sides large; no layout assumptions'],
      ['Skewed / sharded join', 'Reducers', 'Hot keys known or sampled', 'Hot-key rows random across reducers; other side copied to all of them', 'A few keys carry most of the data (celebrity users)'],
      ['Broadcast hash', 'Mappers (no reducers)', 'One side fits in each mapper’s RAM', 'Small side copied to every mapper; big side never moves', 'Big fact table + small dimension table'],
      ['Partitioned hash (bucketed)', 'Mappers', 'Both partitioned by same key, hash, count', 'Each mapper reads one partition per side; small hash table', 'Co-partitioned datasets from earlier jobs'],
      ['Map-side merge', 'Mappers', 'Same partitioning **and** sorted by key', 'Sequential merge, near-zero memory', 'Both big, already bucketed and sorted']
    ], cap: 'Same idea everywhere: bring all records with the same key to the same place. Cheaper strategies just assume more about the data.' },
    { t: 'flow', cap: 'Rule of thumb for picking a join (optimizers do this automatically)', cols: 4, rows: 2,
      nodes: [
        { id: 'q1', label: 'One side fits\nin RAM?', col: 0, row: 0, color: 'amber', w: 140 },
        { id: 'q2', label: 'Both partitioned\n+ sorted by key?', col: 1, row: 0, color: 'amber', w: 140 },
        { id: 'q3', label: 'Both partitioned\nthe same way?', col: 2, row: 0, color: 'amber', w: 140 },
        { id: 'sm', label: 'Sort-merge join', sub: 'reduce-side, any input', col: 3, row: 0, color: 'gray', w: 150 },
        { id: 'b', label: 'Broadcast hash join', col: 0, row: 1, color: 'green', w: 140 },
        { id: 'm', label: 'Map-side merge join', col: 1, row: 1, color: 'green', w: 140 },
        { id: 'ph', label: 'Partitioned hash join', col: 2, row: 1, color: 'green', w: 140 },
        { id: 'sk', label: 'Add skew handling', sub: 'if hot keys exist', col: 3, row: 1, color: 'red', dashed: true, w: 150 }
      ],
      edges: [
        { from: 'q1', to: 'b', label: 'yes' }, { from: 'q1', to: 'q2', label: 'no', dy: -12 },
        { from: 'q2', to: 'm', label: 'yes' }, { from: 'q2', to: 'q3', label: 'no', dy: -12 },
        { from: 'q3', to: 'ph', label: 'yes' }, { from: 'q3', to: 'sm', label: 'no', dy: -12 },
        { from: 'sm', to: 'sk', style: 'dashed', color: 'red' }
      ] },
    { t: 'table', head: ['', 'MapReduce', 'Dataflow engine (Spark, Flink, Tez)'], rows: [
      ['Unit of work', 'One job = one map + one reduce; workflows are chains of jobs', 'Whole workflow is one job: a DAG of operators'],
      ['Intermediate state', 'Fully **materialized** to replicated HDFS between jobs', 'Memory / local disk; only final output goes to HDFS'],
      ['Sorting', 'Always between map and reduce', 'Only where an operator needs it'],
      ['Stage start', 'Waits for **all** tasks of the previous job', 'Operators start as soon as input is ready (pipelined)'],
      ['Fault tolerance', '✓ rerun the task from durable files', '⚠ recompute lost data from lineage (RDD) or restore from checkpoints (Flink); needs deterministic operators'],
      ['Speed (no failures)', '✗ slower: disk writes, JVM start per task', '✓ much faster'],
      ['Best at', 'Huge jobs on a preemptible, shared cluster', 'Most batch work today; iterative, interactive, SQL-style jobs']
    ] }
  ] },
  recall: [
    { q: 'How do services, batch jobs and stream processors differ?', a: 'A **service** answers one request quickly (judged on response time). A **batch job** reads a bounded dataset and writes derived output (judged on throughput; runs offline). A **stream processor** consumes unbounded events shortly after they happen.' },
    { q: 'Why does `sort | uniq -c` handle data bigger than RAM while a hash-table script might not?', a: 'The hash table needs memory proportional to the number of distinct keys. `sort` spills sorted chunks to disk and merges them, which is sequential I/O with no memory ceiling. MapReduce uses the same sort-based grouping.' },
    { q: 'Which Unix design ideas does MapReduce inherit?', a: 'A uniform interface (files), separation of logic and wiring (jobs do not know their input/output paths), and immutable inputs with no side effects so you can inspect, rerun and experiment freely.' },
    { q: 'Walk through a MapReduce job.', a: 'One map task per input block (run near a replica) emits key-value pairs. The framework partitions them by `hash(key) mod R`, sorts them and ships each partition to its reducer (the **shuffle**). Each reducer merges, then calls your function once per key and writes output to HDFS.' },
    { q: 'How does a reduce-side sort-merge join work, and what is a secondary sort?', a: 'Mappers over both datasets emit the join key; the shuffle puts all records for a key at one reducer. A secondary sort makes the small-side record (the user profile) arrive first, so the reducer keeps one profile in memory and streams the events past it.' },
    { q: 'Why shouldn’t a batch job look up each record in a remote database?', a: 'Round trips cap throughput, parallel tasks can flatten the DB, and the job becomes nondeterministic if the data changes mid-run. Copy the data into the distributed filesystem and join locally.' },
    { q: 'A join job sits at 99% for an hour. What do you suspect, and what do you do?', a: '**Skew**: a hot key sends most records to one reducer. Fix with a skewed/sharded join (spread the hot key over several reducers, replicate the other side), broadcast the small side, or aggregate in two stages.' },
    { q: 'When can you use a broadcast hash join, a partitioned hash join and a map-side merge join?', a: 'Broadcast: one input is small enough for each mapper’s memory. Partitioned hash: both inputs partitioned the same way (key, hash, count). Merge: both partitioned **and sorted** on the key. None needs a reduce phase.' },
    { q: 'Why not write batch output straight into the production database from reducers?', a: 'Per-record network calls are slow, many tasks can overload the DB, and retried or partial tasks leak side effects. Instead build immutable files (search index, key-value store files) in the job, bulk-load them, and switch over atomically.' },
    { q: 'What is “human fault tolerance” in batch processing?', a: 'Because inputs are immutable and output is regenerated, a buggy deploy is fixed by rolling back the code and rerunning, or by switching to the previous output. Bad writes in a read-write database persist even after a code rollback.' },
    { q: 'Why does MapReduce eagerly write to disk and retry individual tasks?', a: 'Google’s shared clusters preempt low-priority batch tasks for production services (about 5% per task-hour; over 50% that a 100-task job loses one). Task-level retry and durable intermediate files make that cheap, trading speed for utilization.' },
    { q: 'What are the downsides of materializing intermediate state, and how do dataflow engines fix them?', a: 'Next job must wait for every task, mappers redundantly reread output, and HDFS replicates throwaway files. Dataflow engines run one DAG, pipeline operators, keep intermediate data in memory/local disk and sort only when needed.' },
    { q: 'How do Spark and Flink recover from a failure without durable intermediate files?', a: 'Spark recomputes lost partitions from recorded lineage (RDDs); Flink restores operator state from checkpoints. Operators should be deterministic, otherwise downstream results contradict and must be rerun too.' },
    { q: 'Why is plain MapReduce poor for graph algorithms, and what does Pregel change?', a: 'Iterating means rereading and rewriting the whole graph every round. Pregel (BSP) keeps vertex state in memory, runs a function only for vertices that received messages, uses a barrier between supersteps, and checkpoints state for fault tolerance.' }
  ]
});
