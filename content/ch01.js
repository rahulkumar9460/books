DDIA.chapter({
  id: 'ch01',
  num: 1,
  title: 'Reliable, Scalable, and Maintainable Applications',
  tagline: 'The three words behind every design decision — and how to make them measurable',
  why: 'Almost every later chapter is a technique for making a data system more reliable, more scalable or easier to maintain. This chapter gives you precise definitions, real numbers and a vocabulary (faults, load parameters, percentiles, operability) you will reuse in every design discussion and system-design interview.',
  overview: [
    {
      t: 'flow', cap: 'Chapter map: one data system, three concerns, and the questions each one asks',
      cols: 4.9, rows: 3,
      nodes: [
        { id: 'ds', label: 'Your data\nsystem', sub: 'DB, cache, index…', col: 0, row: 1, color: 'blue' },
        { id: 'rel', label: 'Reliability', sub: 'correct under faults', col: 0.975, row: 0, color: 'green' },
        { id: 'faults', label: 'Hardware, software,\nhuman faults', col: 1.95, row: 0, color: 'gray' },
        { id: 'tol', label: 'Tolerate faults,\nprevent failures', col: 2.925, row: 0, color: 'green', shape: 'round' },
        { id: 'sca', label: 'Scalability', sub: 'copes with growth', col: 0.975, row: 1, color: 'blue' },
        { id: 'load', label: 'Describe load', sub: 'load parameters', col: 1.95, row: 1, color: 'gray' },
        { id: 'perf', label: 'Measure\nperformance', sub: 'percentiles', col: 2.925, row: 1, color: 'gray' },
        { id: 'cope', label: 'Add capacity', sub: 'scale up / out', col: 3.9, row: 1, color: 'blue', shape: 'round' },
        { id: 'mai', label: 'Maintainability', sub: 'easy to work on', col: 0.975, row: 2, color: 'purple' },
        { id: 'three', label: 'Operability · Simplicity · Evolvability', sub: 'run it · understand it · change it', col: 1.95, row: 2, span: 3, color: 'purple' }
      ],
      edges: [
        { from: 'ds', to: 'rel' }, { from: 'ds', to: 'sca' }, { from: 'ds', to: 'mai' },
        { from: 'rel', to: 'faults' }, { from: 'faults', to: 'tol' },
        { from: 'sca', to: 'load' }, { from: 'load', to: 'perf' }, { from: 'perf', to: 'cope' },
        { from: 'mai', to: 'three' }
      ]
    },
    { t: 'callout', kind: 'key', title: 'The one idea of this chapter', x: 'None of the three words means anything until you say **against what**. *Reliable* against which faults? *Scalable* for which load parameter growing by how much? *Maintainable* by whom, doing which kind of change? Name the fault, the load and the change — then you can reason about it.' }
  ],
  topics: [
    {
      id: 'data-systems',
      title: 'Thinking about data systems',
      tldr: 'Modern apps glue several specialised tools (database, cache, search index, queue) behind one API, so you become a data-system designer. Reliability, scalability and maintainability are the three questions to ask.',
      points: [
        'Most apps are data-intensive (volume, complexity, speed of change of data), not compute-intensive. CPU is rarely the bottleneck.',
        'Standard building blocks: databases, caches, search indexes, stream processing (async messages), batch processing.',
        'Tool categories blur: Redis is used as a queue, Kafka offers database-like durability.',
        'One tool rarely does everything, so application code stitches tools together and must keep caches and indexes in sync with the primary database.',
        'Three concerns drive every decision: reliability, scalability, maintainability.'
      ],
      blocks: [
        { t: 'p', x: 'Most applications today are limited not by raw CPU but by the **amount** of data, its **complexity** and the **speed** at which it changes. These are *data-intensive* applications, and they are built from the same few ingredients: databases to store data, caches to remember expensive results, search indexes to filter by keyword, message queues for asynchronous work, and batch jobs to crunch accumulated data.' },
        { t: 'p', x: 'The tools overlap more and more (Redis can be a queue, Kafka keeps messages durably like a database), and requirements are often too wide for any single tool. So you split the work and **combine tools in application code**. The result, shown below, hides behind one API and behaves like a brand-new, special-purpose data system.' },
        {
          t: 'flow', q: true, cap: 'A composite data system: the app code is responsible for keeping the cache and the index in sync with the primary database',
          cols: 4, rows: 4,
          nodes: [
            { id: 'cl', label: 'Client', col: 0, row: 1, color: 'teal', shape: 'round' },
            { id: 'app', label: 'Application\ncode', sub: 'behind one API', col: 1.4, row: 1, color: 'blue' },
            { id: 'cache', label: 'In-memory cache', sub: 'e.g. Redis, Memcached', col: 2.9, row: 0, color: 'amber', shape: 'db' },
            { id: 'db', label: 'Primary database', sub: 'source of truth', col: 2.9, row: 1, color: 'blue', shape: 'db' },
            { id: 'idx', label: 'Search index', sub: 'e.g. Elasticsearch', col: 2.9, row: 2, color: 'purple', shape: 'db' },
            { id: 'q', label: 'Message queue', sub: 'async tasks', col: 1.4, row: 2, color: 'gray' },
            { id: 'wk', label: 'Worker', sub: 'e.g. send email', col: 1.4, row: 3, color: 'gray' }
          ],
          groups: [{ label: 'Your composite data system', nodes: ['app', 'cache', 'db', 'idx', 'q', 'wk'], color: 'blue' }],
          edges: [
            { from: 'cl', to: 'app', label: 'requests' },
            { from: 'app', to: 'cache', label: 'read first' },
            { from: 'app', to: 'db', label: 'misses + writes' },
            { from: 'app', to: 'idx', label: 'search' },
            { from: 'app', to: 'q', label: 'async work' },
            { from: 'q', to: 'wk' },
            { from: 'db', to: 'cache', label: 'invalidate / update', style: 'dashed', color: 'amber', dx: 70 },
            { from: 'db', to: 'idx', label: 'sync changes', style: 'dashed', color: 'purple', dx: 60 }
          ]
        },
        { t: 'callout', kind: 'key', x: 'The moment you stitch two tools behind one API you are a **data-system designer**. Your API now makes promises (“a cache read never returns stale data”, “search sees new posts within a second”) and keeping them is your job, not the tools’.' },
        { t: 'p', x: 'Designing such a system raises hard questions: how do you keep data correct when parts fail, how do you stay fast when parts are slow, how do you handle growth, what does a good API look like? Team skills, legacy dependencies, deadlines and regulation all matter too, but three concerns show up in almost every project:' },
        {
          t: 'cards', q: true, items: [
            { title: 'Reliability', x: 'Keeps working **correctly** (right function, right performance) even in the face of **adversity**: hardware faults, software bugs, human error.' },
            { title: 'Scalability', x: 'As the system **grows** (data, traffic, complexity) there are **reasonable ways** to cope with that growth.' },
            { title: 'Maintainability', x: 'Over the years many different people can work on it **productively**: operating it, understanding it, changing it.' }
          ]
        },
        { t: 'table', head: ['Requirement type', 'Question it answers', 'Examples'], rows: [['Functional', 'What should the system do?', 'Store, retrieve, search, process data in certain ways'], ['Non-functional', 'How well, and under what conditions?', 'Security, reliability, compliance, scalability, compatibility, maintainability']], cap: 'This chapter is about three of the non-functional requirements.' },
        { t: 'callout', kind: 'interview', x: 'Give reusable one-line definitions at the start of a design discussion: “**Reliable** means it keeps working correctly when things break. **Scalable** means I have a plan for 10× the load. **Maintainable** means a new engineer can run and change it.” Then ask the interviewer which one matters most for this system.' }
      ]
    },
    {
      id: 'reliability-faults',
      title: 'Reliability: faults vs failures',
      tldr: 'Reliable = continues to work correctly even when things go wrong. A fault is one component misbehaving; a failure is the whole system no longer serving users. Fault tolerance stops faults becoming failures.',
      points: [
        '“Working correctly” = does what users expect, tolerates user mistakes, is fast enough under expected load, and blocks unauthorised access.',
        'Fault = one component deviates from its spec. Failure = the system as a whole stops providing the service.',
        'You cannot reduce the fault rate to zero, so design mechanisms that keep faults from turning into failures.',
        'Tolerate only specific, chosen types of faults; tolerating “everything” is not feasible.',
        'Deliberately injecting faults (Netflix Chaos Monkey) keeps the recovery machinery tested.'
      ],
      blocks: [
        { t: 'p', x: 'Everyone has an intuitive feel for “reliable”. For software it usually means four things: the application does what the user expected; it survives user mistakes and unexpected usage; performance is good enough under the expected load and data volume; and it prevents unauthorised access and abuse. **Reliability = continuing to work correctly, even when things go wrong.**' },
        { t: 'p', x: 'The things that go wrong are **faults**. Systems that anticipate faults and cope with them are *fault-tolerant* or *resilient*. The first term is slightly misleading, because nobody can tolerate every fault (if the whole planet fell into a black hole you would need web hosting in space). So always say *which* faults you tolerate.' },
        { t: 'table', head: ['Term', 'Meaning', 'Example'], rows: [['Fault', 'One component deviates from its spec', 'A disk dies; a dependency returns errors'], ['Failure', 'The system as a whole stops giving users the required service', 'The site is down; checkout returns 500s'], ['Fault tolerance', 'Mechanisms that keep a fault from becoming a failure', 'Replica takes over; retry on another node']], cap: 'Fault ≠ failure. Reliability engineering is the art of cutting the arrow between them.', q: true },
        {
          t: 'flow', q: true, cap: 'The same fault leads to a failure or not, depending on the fault-tolerance mechanism',
          cols: 4, rows: 2,
          nodes: [
            { id: 'f1', label: 'Disk dies', sub: 'fault', col: 0, row: 0, color: 'red' },
            { id: 'm1', label: 'Replica takes over', sub: 'fault tolerance', col: 1.5, row: 0, color: 'green' },
            { id: 'o1', label: 'Users notice nothing', col: 3, row: 0, color: 'green', shape: 'round' },
            { id: 'f2', label: 'Disk dies', sub: 'fault', col: 0, row: 1, color: 'red' },
            { id: 'm2', label: 'No redundancy', sub: 'single copy', col: 1.5, row: 1, color: 'gray' },
            { id: 'o2', label: 'Outage', sub: 'failure', col: 3, row: 1, color: 'red', shape: 'round' }
          ],
          edges: [{ from: 'f1', to: 'm1' }, { from: 'm1', to: 'o1', color: 'green' }, { from: 'f2', to: 'm2' }, { from: 'm2', to: 'o2', color: 'red' }]
        },
        { t: 'callout', kind: 'real', title: 'Chaos Monkey', x: 'Netflix’s *Chaos Monkey* randomly kills production instances. It sounds backwards, but many critical bugs hide in error-handling code that never runs. Triggering faults on purpose keeps that code exercised, so you find out on a Tuesday afternoon rather than during a real outage. The same idea is now called chaos engineering.' },
        { t: 'callout', kind: 'warn', title: 'Prevention is sometimes better than cure', x: 'The book prefers *tolerating* faults to *preventing* them, but not always. A security breach cannot be undone: once an attacker has read the data, no failover brings it back. Security is the classic case where you must prevent rather than recover.' },
        { t: 'callout', kind: 'interview', x: 'When asked “make it reliable”, first scope it: “Which faults? A single machine? A whole availability zone? A bad deploy? A dependency outage?” Naming the fault model shows you know that reliability is always relative to a set of faults.' }
      ]
    },
    {
      id: 'hardware-faults',
      title: 'Hardware faults',
      tldr: 'Disks, RAM, power and cables fail constantly at scale: with 10,000 disks expect roughly one dead disk per day. Add redundancy first, then design software that survives losing whole machines.',
      points: [
        'Disk MTTF is about 10–50 years, so a 10,000-disk cluster loses about one disk a day. Failures are random and mostly independent.',
        'First response: redundant components (RAID, dual power supplies, hot-swap parts, batteries and generators).',
        'More machines means proportionally more faults, and cloud VMs can vanish without warning.',
        'Trend: software fault tolerance (replicas, failover) in addition to, or instead of, hardware redundancy.',
        'Bonus: tolerating machine loss enables rolling upgrades (patch one node at a time, no downtime).'
      ],
      blocks: [
        { t: 'p', x: 'Hard disks crash, RAM goes bad, the power grid has a blackout, someone unplugs the wrong network cable. In a big datacenter these things happen *all the time*. Hardware faults are mostly **random and independent**: one machine’s dead disk says nothing about the next machine’s disk.' },
        { t: 'p', x: 'Disks are reported to have a mean time to failure (**MTTF**) of about 10 to 50 years. That sounds like forever, until you multiply by fleet size. The table below uses 30 years (the middle of that range).' },
        {
          t: 'table', q: true, head: ['Fleet size', 'Disk deaths per year', 'One disk dies about every…'], rows: [
            ['10 disks', '0.3', '3 years'],
            ['100 disks', '3', '~110 days'],
            ['1,000 disks', '33', '~11 days'],
            ['10,000 disks', '333', '~26 hours  (≈ one per day)'],
            ['100,000 disks', '3,300', '~2.6 hours']
          ], cap: 'Failures per year ≈ fleet size ÷ MTTF in years (MTTF assumed 30 years). At scale, a disk failure is a routine event, not an incident.'
        },
        { t: 'callout', kind: 'tip', title: 'Quick estimation rule', x: 'Expected failures per day ≈ number of units ÷ (MTTF in days). If a design says “and then we page someone when a disk dies” and you have thousands of disks, the on-call person will never sleep. Handle it automatically.' },
        {
          t: 'flow', q: true, cap: 'Layers of defence: first harden the machine (not enough at scale), then make the software survive losing a machine',
          cols: 4, rows: 1,
          nodes: [
            { id: 'a', label: 'Redundant parts', sub: 'RAID, dual PSU, UPS', col: 0, row: 0, color: 'amber' },
            { id: 'b', label: 'Redundant\nmachines', sub: 'replicas on nodes', col: 1, row: 0, color: 'blue' },
            { id: 'c', label: 'Racks / zones', sub: 'survive a rack or AZ', col: 2, row: 0, color: 'blue' },
            { id: 'd', label: 'Auto failover', sub: 'detect, promote', col: 3, row: 0, color: 'green' }
          ],
          edges: [{ from: 'a', to: 'b' }, { from: 'b', to: 'c' }, { from: 'c', to: 'd' }]
        },
        {
          t: 'compare',
          left: { title: 'Hardware redundancy', sub: 'make each machine hard to kill', points: ['+ Well understood; machine can run for years', '+ App needs no special code', '- Cannot fully prevent failures', '- Still needs planned downtime for reboots and patches'] },
          right: { title: 'Software fault tolerance', sub: 'assume machines die, keep running', points: ['+ Survives loss of whole machines or zones', '+ Rolling upgrades with no downtime', '+ Fits cloud VMs that can disappear', '- More complexity: replication, failover, consensus'] }
        },
        { t: 'p', x: 'Until recently hardware redundancy was enough for most apps: restore a backup onto a new machine and accept a little downtime. Today applications use many more machines, which multiplies the fault rate, and cloud platforms such as AWS favour flexibility and elasticity over the reliability of any single VM. That is why most of this book is about **software** that survives hardware loss.' },
        { t: 'callout', kind: 'example', title: 'Rolling upgrade', x: 'A single-server system needs downtime to reboot after an OS security patch. A system that tolerates a node dying can be patched one node at a time: drain node 1, patch, rejoin, then node 2, and so on. Users never see an outage. Fault tolerance gives you operability for free.' },
        { t: 'callout', kind: 'gotcha', x: 'Hardware faults are only “independent” up to a point. A shared rack, power feed, switch or a bad batch of disks can take out many machines at once. Put replicas in different racks and availability zones.' }
      ]
    },
    {
      id: 'software-errors',
      title: 'Software errors',
      tldr: 'Software faults are systematic and correlated: the same bug hits every node at once, so redundancy does not help. They lie dormant until some assumption about the environment stops being true.',
      points: [
        'Hardware faults are random and independent; software faults are systematic and correlated across nodes, so they cause far more total failures.',
        'Typical causes: a bad-input bug that crashes every instance, a runaway process eating shared resources, a slow or corrupt dependency, cascading failures.',
        'Bugs sleep until an unusual situation breaks a hidden assumption (e.g. the 2012 leap-second bug hung many Linux servers at once).',
        'No silver bullet: test, isolate processes, let things crash and restart, monitor, and make the system check its own invariants.'
      ],
      blocks: [
        { t: 'p', x: 'Replication protects you from a disk dying, because a dead disk on machine A says nothing about machine B. A **software bug** is different: every instance runs the same code, so the same bad input crashes all of them at once. Faults that are *correlated across nodes* are much harder to anticipate and cause many more outages than independent hardware faults.' },
        {
          t: 'table', q: true, head: ['', 'Hardware faults', 'Software faults'], rows: [
            ['Pattern', 'Random', 'Systematic'],
            ['Between nodes', 'Independent (weak correlation, e.g. same rack)', '✗ Strongly correlated: all nodes share the bug'],
            ['Does redundancy help?', '✓ Yes, that is exactly what it is for', '✗ No, you simply have N copies of the bug'],
            ['How it shows up', 'Disk dies, node vanishes', 'Crash on bad input, hang, resource leak, wrong results']
          ], cap: 'The key difference: independent faults average out, correlated faults do not.'
        },
        { t: 'h', x: 'Typical shapes of software faults' },
        {
          t: 'ul', items: [
            '**Poison input**: a bug crashes every app server on a particular request. The leap second of 30 June 2012 triggered a Linux kernel bug that made many applications hang at the same moment.',
            '**Runaway process**: it uses up a shared resource (CPU, memory, disk, network bandwidth) and starves its neighbours.',
            '**Misbehaving dependency**: a service you rely on gets slow, stops answering, or returns corrupted responses.',
            '**Cascading failure**: a small fault in one component triggers a fault in the next, and so on.'
          ]
        },
        {
          t: 'flow', q: true, cap: 'A cascading failure: a slow dependency becomes a system-wide outage through timeouts and retries',
          cols: 4, rows: 2,
          nodes: [
            { id: 's1', label: 'Database slows', sub: 'a small fault', col: 0.3, row: 0, color: 'amber' },
            { id: 's2', label: 'Threads pile up', sub: 'pools fill, requests wait', col: 1.6, row: 0, color: 'amber' },
            { id: 's3', label: 'Callers time out', sub: 'and retry', col: 1.6, row: 1, color: 'amber' },
            { id: 's4', label: 'Load multiplies', sub: 'retries add to real traffic', col: 0.3, row: 1, color: 'red' },
            { id: 's5', label: 'Whole system down', sub: 'failure', col: 3, row: 0.5, color: 'red', shape: 'round' }
          ],
          edges: [{ from: 's1', to: 's2' }, { from: 's2', to: 's3' }, { from: 's3', to: 's4' }, { from: 's4', to: 's1', label: 'database\nslower still', color: 'red', style: 'dashed', dx: -62 }, { from: 's2', to: 's5', label: 'spreads', color: 'red' }, { from: 's3', to: 's5', color: 'red' }]
        },
        { t: 'p', x: 'These bugs lie **dormant for a long time**. Underneath is always a hidden assumption about the environment (“the clock never repeats a second”, “this field is never null”, “the dependency answers within a second”) that is true almost always and eventually is not.' },
        { t: 'h', x: 'What helps (no quick fix exists)' },
        {
          t: 'ul', items: [
            'Think carefully about assumptions and interactions between components; test thoroughly.',
            'Isolate processes (and resources) so one runaway cannot starve the rest.',
            'Let processes crash and restart instead of limping on in a corrupt state.',
            'Use timeouts, retries with backoff and circuit breakers so a slow dependency cannot drag everyone down.',
            'Measure, monitor and analyse behaviour in production.',
            'Let the system **check itself**: for a queue, count messages in vs out and alert if they differ.'
          ]
        },
        { t: 'callout', kind: 'gotcha', title: 'Retries are a double-edged sword', x: 'Naive retries turn a brief slowdown into a **retry storm**: every client retries at once, multiplying load on the struggling service. Use exponential backoff with jitter, cap the retries, and stop calling a dependency that is clearly down (circuit breaker).' },
        { t: 'callout', kind: 'interview', x: '“Replication handles machine faults, but what about a bad deploy or a poison message?” is a great follow-up to raise yourself. Answer with canary rollouts, bulkheads, circuit breakers and a dead-letter queue for messages that keep failing.' }
      ]
    },
    {
      id: 'human-errors',
      title: 'Human errors',
      tldr: 'Humans are the least reliable component: in one study of large internet services, operator configuration errors were the leading cause of outages while hardware faults caused only 10–25%. Make mistakes hard to make and cheap to undo.',
      points: [
        'Operators and developers mean well but make mistakes; configuration errors were the top cause of outages in a study of large internet services.',
        'Design interfaces and abstractions so the right thing is easy, but not so restrictive that people work around them.',
        'Separate where people experiment (sandboxes with real data) from where mistakes hurt (production).',
        'Test at every level; make recovery fast: quick rollbacks, gradual rollouts, tools to recompute data.',
        'Monitor (telemetry): metrics and error rates give early warnings and speed up diagnosis.'
      ],
      blocks: [
        { t: 'p', x: 'People design, build and operate systems, and people make mistakes however good their intentions. In a study of large internet services, **configuration errors by operators** were the leading cause of outages, while hardware faults played a part in only 10–25% of them. If you want a more reliable system, look at your deploy and config process before you look at your servers.' },
        { t: 'p', x: 'You cannot fix humans, so the best systems stack several defences. The goal is to make errors hard to make, hard to spread, and easy to recover from.' },
        {
          t: 'flow', q: true, cap: 'Defence in depth for a risky change: every layer catches what the previous one missed',
          cols: 4.9, rows: 1,
          nodes: [
            { id: 'ch', label: 'Change', sub: 'code or config', col: 0, row: 0, color: 'teal', shape: 'round' },
            { id: 'te', label: 'Tests +\nsandbox', sub: 'unit → integration', col: 0.975, row: 0, color: 'blue' },
            { id: 'ca', label: 'Gradual\nrollout', sub: 'canary: 1–5% of users', col: 1.95, row: 0, color: 'amber' },
            { id: 'mo', label: 'Monitoring', sub: 'error rate, latency', col: 2.925, row: 0, color: 'purple' },
            { id: 'rb', label: 'Fast rollback', sub: 'if errors rise', col: 3.9, row: 0, color: 'green' }
          ],
          edges: [{ from: 'ch', to: 'te' }, { from: 'te', to: 'ca' }, { from: 'ca', to: 'mo' }, { from: 'mo', to: 'rb', color: 'red' }]
        },
        {
          t: 'table', head: ['Defence', 'What it looks like', 'Typical pitfall'], rows: [
            ['Minimise opportunities for error', 'Good APIs, admin UIs, safe defaults, validation, confirmation for destructive actions', 'Over-restrictive tools get bypassed, which is worse than no tool'],
            ['Decouple mistakes from impact', 'Non-production sandbox with realistic data; staging that mirrors production', 'Staging that differs from production gives false confidence'],
            ['Test thoroughly', 'Unit, integration, whole-system and manual tests; automated tests cover corner cases', 'Tests only cover the happy path'],
            ['Recover quickly', 'Fast config rollback, gradual rollout, ability to recompute data', 'Rollback untested, or a data migration that cannot be undone'],
            ['Monitor (telemetry)', 'Performance metrics, error rates, alerts', 'Dashboards nobody watches, no alert on the right signal'],
            ['Management and training', 'Blameless post-mortems, runbooks, on-call practice', 'Out of scope for the book, but vital in practice']
          ], cap: 'Six layers of defence against human error.'
        },
        { t: 'callout', kind: 'tip', title: 'Make the safe thing the easy thing', x: 'A `--dry-run` flag, a plan/apply step (like Terraform’s `plan`), a confirmation that echoes *which* cluster you are touching: tiny interface decisions that prevent a large share of production mistakes.' },
        { t: 'callout', kind: 'real', x: 'Feature flags, canary releases, blue/green deployments and one-click rollbacks are the everyday tools for “recover quickly”. Recomputable data, for example derived indexes rebuilt from a log, is the data-system version of the same idea (Chapters 11–12).' },
        { t: 'callout', kind: 'interview', x: 'Asked “how do you de-risk a deploy?”, walk the pipeline: tests → staging → canary on a small slice → watch error rate and p99 → automatic or one-step rollback. Mention that config changes need the same care as code changes.' }
      ]
    },
    {
      id: 'how-important-reliability',
      title: 'How important is reliability?',
      tldr: 'Reliability is not only for nuclear plants: outages cost revenue and reputation, bugs cost trust, and lost data is unforgivable. Sacrifice it only knowingly, for example for a prototype.',
      points: [
        'Business bugs lose productivity (and create legal risk if figures are wrong); e-commerce outages lose revenue and reputation.',
        'Even “non-critical” apps hold things people care about, like a family’s photos and videos.',
        'It is legitimate to trade reliability for lower cost (prototype for an unproven market, razor-thin margins) but do it deliberately.',
        'Turn “reliable” into a number: an availability target (nines) and an error budget.'
      ],
      blocks: [
        { t: 'p', x: 'It is tempting to think reliability only matters for air-traffic control. In reality an e-commerce outage loses sales *and* trust, a buggy business application wastes people’s time (and creates legal exposure if reported figures are wrong), and a photo app that corrupts a parent’s only copy of their children’s pictures breaks something no apology fixes.' },
        {
          t: 'cards', items: [
            { title: 'Revenue and reputation', x: 'Every minute of checkout downtime is lost sales; repeated outages push customers to competitors.' },
            { title: 'Productivity and legal risk', x: 'Bugs in internal or financial software waste hours and can create compliance problems.' },
            { title: 'Irreplaceable data', x: 'Data loss and corruption are the worst failures. Would your users even know how to restore from a backup?' }
          ]
        },
        { t: 'p', x: 'There are legitimate times to sacrifice reliability: a prototype for an unproven market, or a service with a very narrow profit margin. The point is to be **conscious** that you are cutting a corner, and to write down the decision.' },
        {
          t: 'table', q: true, head: ['Availability target', 'Downtime per year', 'Downtime per month'], rows: [
            ['99%  (“two nines”)', '3.65 days', '~7.3 hours'],
            ['99.9%  (“three nines”)', '8.8 hours', '~43 minutes'],
            ['99.99%  (“four nines”)', '53 minutes', '~4.4 minutes'],
            ['99.999%  (“five nines”)', '5.3 minutes', '~26 seconds']
          ], cap: 'Each extra nine cuts the allowed downtime by 10× and usually costs far more than the last one.'
        },
        { t: 'callout', kind: 'example', title: 'An SLA in the wild', x: 'A typical SLA might say a service counts as “up” when its **median response time is under 200 ms and p99 under 1 s**, and promises to be up **99.9% of the time**. If it misses, customers can claim a refund. Notice how reliability (up) and performance (fast enough) are folded into one definition of “working”.' },
        { t: 'callout', kind: 'interview', x: 'Quote a number. “We target 99.9% availability, about 43 minutes of downtime a month, so single-AZ with automatic failover is fine. For 99.99% we need multi-AZ and a tested failover runbook.” Concrete targets beat vague “highly available”.' }
      ]
    },
    {
      id: 'scalability-meaning',
      title: 'Scalability: what it really means',
      tldr: 'Scalability is not a label (“X is scalable” is meaningless). It is the ability to cope with increased load, and the useful question is: if load grows in this specific way, what are our options?',
      points: [
        'A system that works reliably today may degrade tomorrow: 10k to 100k concurrent users, 1M to 10M, or much more data.',
        'Scalability = ability to cope with increased load. It is never one-dimensional.',
        'Good questions: “If load grows in a particular way, how do we cope?” and “How do we add resources to handle the extra load?”',
        'Method: describe the load, measure performance, then choose how to add capacity.'
      ],
      blocks: [
        { t: 'p', x: 'Even a system that works perfectly today may not tomorrow. A common reason is **increased load**: more concurrent users, more requests, much larger data volumes. *Scalability* is the term for a system’s ability to cope with that. But “is it scalable?” has no answer. You can only discuss scalability for a **specific kind of growth**.' },
        {
          t: 'flow', q: true, cap: 'A repeatable method for any scalability discussion',
          cols: 4, rows: 1,
          nodes: [
            { id: 'a', label: '1. Describe load', sub: 'load parameters', col: 0, row: 0, color: 'blue' },
            { id: 'b', label: '2. Measure\nperformance', sub: 'response-time percentiles', col: 1, row: 0, color: 'blue' },
            { id: 'c', label: '3. Grow the load', sub: 'what breaks first?', col: 2, row: 0, color: 'amber' },
            { id: 'd', label: '4. Add capacity', sub: 'up, out or redesign', col: 3, row: 0, color: 'green' }
          ],
          edges: [{ from: 'a', to: 'b' }, { from: 'b', to: 'c' }, { from: 'c', to: 'd' }]
        },
        {
          t: 'table', head: ['Weak question', 'Strong question'], rows: [
            ['“Is this architecture scalable?”', '“If reads grow 10× and writes 2×, which component saturates first?”'],
            ['“Will the database scale?”', '“At what data size or write rate do we outgrow one node, and what do we do then?”'],
            ['“Make it fast.”', '“p99 under 300 ms at 5k requests per second.”']
          ], cap: 'Turn vague wishes into numbers tied to a load parameter.'
        },
        { t: 'p', x: 'Two complementary framings help. **Hold resources fixed**: when I increase a load parameter, how does performance change? **Hold performance fixed**: when I increase a load parameter, how many more resources do I need? The next three topics give you the tools: load parameters, performance metrics, and the standard ways to add capacity.' },
        { t: 'callout', kind: 'interview', x: 'Never say “it scales horizontally” and stop. Say: “The load parameters here are X and Y. Y grows fastest, so the bottleneck will be Z. We can handle that by …” That is exactly what interviewers listen for.' }
      ]
    },
    {
      id: 'describing-load',
      title: 'Describing load (the Twitter example)',
      tldr: 'Describe load with a few numbers (load parameters) that fit your system. Twitter’s hard problem was fan-out (each tweet is delivered to many followers), not tweet volume. The fix was a hybrid of two approaches.',
      points: [
        'Load parameters depend on the system: requests/sec, read:write ratio, concurrent users, cache hit rate…',
        'Twitter 2012: about 4.6k tweets/s (12k peak) but 300k home-timeline reads/s. Reads dominate by roughly two orders of magnitude.',
        'Fan-out on read (merge at query time) vs fan-out on write (precompute each follower’s timeline cache).',
        'Fan-out on write turns 4.6k writes/s into about 345k cache writes/s, and a celebrity with 30M+ followers means 30M writes for one tweet.',
        'The key load parameter was the distribution of followers per user, and the answer was a hybrid.'
      ],
      blocks: [
        { t: 'p', x: 'Before asking “what if load doubles?” you must say what the load **is**, in a few numbers called *load parameters*. The right choice depends on your architecture. Perhaps it is requests per second to a web server, the read-to-write ratio of a database, simultaneous users in a chat room, or the hit rate of a cache. Sometimes the average matters; sometimes a few extreme cases dominate.' },
        {
          t: 'table', head: ['System', 'Typical load parameters'], rows: [
            ['Web API', 'Requests per second (peak and average), request mix'],
            ['Database', 'Read:write ratio, rows per query, hot keys, data size'],
            ['Cache', 'Hit rate, working-set size, eviction rate'],
            ['Chat room', 'Simultaneously active users, messages per second per room'],
            ['Social feed', 'Posts per second, reads per second, **followers per user**']
          ], cap: 'There is no universal metric; pick parameters that describe what actually hurts.'
        },
        { t: 'h', x: 'Case study: Twitter’s home timeline (November 2012 numbers)' },
        { t: 'p', x: 'Twitter has two main operations. **Post tweet**: publish a message to your followers (4.6k requests/s on average, over 12k/s at peak). **Home timeline**: view the tweets of people you follow (300k requests/s). Handling 12k writes/s is easy. The real difficulty is **fan-out**: every user follows many people and is followed by many people.' },
        {
          t: 'bars', q: true, unit: 'k / sec', cap: 'Same product, three very different rates (Twitter, Nov 2012)', items: [
            { label: 'Tweets posted: **4.6k**', value: 4.6, color: 'green', text: '' },
            { label: 'Timeline reads: **300k**', value: 300, color: 'blue', text: '' },
            { label: 'Cache writes if fan-out on write: **345k**', value: 345, color: 'red', text: '' }
          ]
        },
        {
          t: 'compare', q: true,
          left: { title: 'Approach 1: fan-out on read', sub: 'store tweets once, merge at read time', points: ['Post = one insert into a global tweets table', 'Timeline read = look up everyone you follow, fetch their tweets, merge by time', '+ Cheap, simple writes; no duplicated data', '- Very expensive reads, and reads are 300k/s', 'Twitter’s first version; it could not keep up'] },
          right: { title: 'Approach 2: fan-out on write', sub: 'precompute a timeline cache per user', points: ['Post = insert the tweet into every follower’s timeline cache', 'Timeline read = fetch one precomputed list', '+ Reads are cheap and fast', '- Writes explode: 4.6k tweets/s × 75 followers ≈ 345k writes/s', '- A user with 30M followers causes 30M writes per tweet'] }
        },
        {
          t: 'flow', cap: 'Approach 2: a tweet is copied into the timeline cache of every follower, so each of the 300k reads/s becomes a single lookup',
          cols: 4.9, rows: 3,
          nodes: [
            { id: 'au', label: 'Author', sub: '4.6k tweets/s', col: 0, row: 1, color: 'teal', shape: 'round' },
            { id: 'tw', label: 'All tweets', sub: 'tweet store', col: 0.975, row: 1, color: 'blue', shape: 'db' },
            { id: 'fo', label: 'Fan-out service', sub: 'looks up followers', col: 1.95, row: 1, color: 'amber' },
            { id: 'c1', label: 'Timeline cache', sub: 'follower 1', col: 2.925, row: 0, color: 'green', shape: 'db' },
            { id: 'c2', label: 'Timeline cache', sub: 'follower 2', col: 2.925, row: 1, color: 'green', shape: 'db' },
            { id: 'c3', label: 'Timeline cache', sub: '… follower N', col: 2.925, row: 2, color: 'green', shape: 'db' },
            { id: 'r1', label: 'Follower 1', sub: 'reads timeline', col: 3.9, row: 0, color: 'teal', shape: 'round' },
            { id: 'r2', label: 'Follower 2', sub: 'reads timeline', col: 3.9, row: 1, color: 'teal', shape: 'round' },
            { id: 'r3', label: 'Follower N', sub: 'reads timeline', col: 3.9, row: 2, color: 'teal', shape: 'round' }
          ],
          edges: [
            { from: 'au', to: 'tw' }, { from: 'tw', to: 'fo' },
            { from: 'fo', to: 'c1', label: '× ~75 avg', color: 'amber' }, { from: 'fo', to: 'c2', color: 'amber' }, { from: 'fo', to: 'c3', color: 'amber' },
            { from: 'r1', to: 'c1' }, { from: 'r2', to: 'c2' }, { from: 'r3', to: 'c3' }
          ]
        },
        { t: 'p', x: 'Twitter began with approach 1, struggled with the timeline read load, and moved to approach 2. It works because tweets are published roughly **two orders of magnitude less often** than timelines are read, so it pays to do more work at write time and less at read time. Twitter tries to deliver every tweet to followers within about five seconds, which is a serious challenge for big accounts.' },
        { t: 'callout', kind: 'key', q: true, x: 'The decisive load parameter was not tweets per second. It was the **distribution of followers per user**. The average is about 75, but some users have over 30 million, so one tweet can cause 30 million writes. The average hides the extreme, and the extreme is what breaks the design.' },
        { t: 'widget', name: 'fanout', cap: 'Try: raise the average followers, then switch on the celebrity and watch which approach collapses. Then compare with the hybrid.', q: true },
        {
          t: 'flow', q: true, cap: 'Twitter’s eventual answer: a hybrid. Push for normal users, pull for celebrities, merge at read time',
          cols: 4, rows: 2,
          nodes: [
            { id: 'rd', label: 'Reader opens\nhome timeline', col: 0, row: 0.5, color: 'teal', shape: 'round' },
            { id: 'pc', label: 'Precomputed cache', sub: 'pushed: normal accounts', col: 1.5, row: 0, color: 'green', shape: 'db' },
            { id: 'ce', label: 'Celebrity tweets', sub: 'pulled at read time', col: 1.5, row: 1, color: 'purple' },
            { id: 'mg', label: 'Merge by time', col: 3, row: 0.5, color: 'blue' }
          ],
          edges: [{ from: 'rd', to: 'pc' }, { from: 'rd', to: 'ce' }, { from: 'pc', to: 'mg' }, { from: 'ce', to: 'mg' }]
        },
        { t: 'p', x: 'Once approach 2 was solid, Twitter moved to this hybrid: most users’ tweets are still fanned out when posted, but accounts with huge follower counts are **excepted**. Their tweets are fetched separately when a user reads the timeline and merged in, like approach 1. This gives consistently good performance. The book revisits the example in Chapter 12.' },
        { t: 'callout', kind: 'interview', x: 'This is the template for “design a news feed”. State the read:write ratio, choose **materialise at write** because reads dominate, then raise the **hot-key/celebrity** problem yourself and propose pull-based handling for outliers. Any skewed fan-out (notifications, followers, leaderboards) follows the same pattern.' },
        {
          t: 'details', title: 'Go deeper: the relational schema behind approach 1', blocks: [
            { t: 'p', x: 'With approach 1 on a relational database, tweets, users and follow relationships live in three tables, and the home timeline is a join across them executed on every read.' },
            { t: 'code', lang: 'sql', cap: 'Home timeline as a read-time join (approach 1)', x: 'SELECT tweets.*, users.*\nFROM tweets\n  JOIN users   ON tweets.sender_id    = users.id\n  JOIN follows ON follows.followee_id = users.id\nWHERE follows.follower_id = current_user' },
            { t: 'p', x: 'At 300k reads per second with hundreds of followees each, this join becomes the bottleneck. Approach 2 swaps it for a precomputed list per user.' }
          ]
        }
      ]
    },
    {
      id: 'performance-metrics',
      title: 'Describing performance: throughput, response time, latency',
      tldr: 'Batch systems care about throughput; online systems care about response time, which is what the client sees: network + queueing + service time. Strictly, latency is only the time a request waits to be handled.',
      points: [
        'Throughput = records (or requests) per second, or total job time. Key for batch systems such as Hadoop and Spark.',
        'Response time = time between client sending a request and getting the reply. Key for online systems.',
        'Response time = service time (actual processing) + queueing delays + network delays.',
        'Latency strictly means the waiting time (request is latent); in practice people use it loosely for response time.',
        'Response time is a distribution, not one number: even identical requests vary.'
      ],
      blocks: [
        { t: 'p', x: 'Once you have described the load, you ask what happens to performance when it grows. You need performance numbers, and which ones depends on the kind of system.' },
        {
          t: 'compare', q: true,
          left: { title: 'Throughput', sub: 'batch processing (Hadoop, Spark jobs)', points: ['Records processed per second', 'Or: total time to run a job on a dataset of a given size', 'Ideal job time = data size ÷ throughput (skew and stragglers make it longer)', 'You care about the bulk, not about any one record'] },
          right: { title: 'Response time', sub: 'online services (APIs, web pages)', points: ['Time from request sent to response received, as seen by the client', 'You care about each user’s experience', 'Varies request by request, so treat it as a distribution', 'The rest of this chapter is about this'] }
        },
        {
          t: 'flow', q: true, cap: 'What response time is made of. Latency in the strict sense is just the waiting step',
          cols: 4.9, rows: 1,
          nodes: [
            { id: 'cl', label: 'Client', sub: 'sends request', col: 0, row: 0, color: 'teal', shape: 'round' },
            { id: 'n1', label: 'Network', sub: 'there', col: 0.975, row: 0, color: 'gray' },
            { id: 'qu', label: 'Queueing', sub: 'latency: request is latent', col: 1.95, row: 0, color: 'amber' },
            { id: 'sv', label: 'Service time', sub: 'actual processing', col: 2.925, row: 0, color: 'blue' },
            { id: 'n2', label: 'Network', sub: 'and back', col: 3.9, row: 0, color: 'gray' }
          ],
          groups: [{ label: 'Response time = what the client experiences', nodes: ['n1', 'qu', 'sv', 'n2'], color: 'blue' }],
          edges: [{ from: 'cl', to: 'n1' }, { from: 'n1', to: 'qu' }, { from: 'qu', to: 'sv' }, { from: 'sv', to: 'n2' }]
        },
        { t: 'callout', kind: 'note', x: 'The book distinguishes the two terms: **response time** is what the client sees, **latency** is only the time spent waiting for service. Dashboards, SLAs and most colleagues use “latency” for the whole thing (“p99 latency”). Be explicit about which you mean and *where* you measured it (client or server).' },
        { t: 'p', x: 'Even if you send exactly the same request over and over, every response time is slightly different. In real systems it varies a lot, so think of response time as a **distribution you measure**, not a single number.' },
        { t: 'h', x: 'Where the randomness comes from' },
        {
          t: 'ul', items: [
            'A context switch to a background process on the server',
            'A lost network packet and TCP retransmission',
            'A garbage-collection pause',
            'A page fault that forces a read from disk',
            'Noisy neighbours, rack vibrations, and many other causes'
          ]
        },
        { t: 'p', x: 'Some requests are slow because they are inherently more expensive (they touch more data). But even when every request *should* take the same time, you still get **outliers**. The next topic is about how to describe and report them.' },
        { t: 'callout', kind: 'interview', x: 'Say which metric matters: “This is a batch job, so I care about throughput. This is a user-facing API, so I care about p99 response time measured at the client.” It shows you know the two worlds optimise for different things.' }
      ]
    },
    {
      id: 'percentiles',
      title: 'Percentiles: p50, p95, p99 and the tail',
      tldr: 'The mean hides how many users suffer. Report percentiles: p50 (median) is the typical wait, p95/p99/p999 show the slow tail. Tail latency hits your best customers and is what SLOs are written against.',
      points: [
        'Mean = sum ÷ n; it does not tell you how many users actually saw that delay. Prefer percentiles.',
        'p50 (median): half of requests are faster. p95/p99/p999: 95% / 99% / 99.9% of requests are faster than this threshold.',
        'High percentiles (tail latencies) matter: Amazon specifies internal services at p99.9 because the slowest requests come from the most valuable customers.',
        'Amazon: +100 ms response time reduces sales by 1%; another report: +1 s cuts a customer-satisfaction metric by 16%.',
        'SLOs/SLAs are written in percentiles, e.g. “median < 200 ms and p99 < 1 s”. Chasing p99.99 usually costs more than it returns.'
      ],
      blocks: [
        { t: 'p', x: 'Sort all your response times from fastest to slowest. The **median** (*p50*) is the halfway point: if it is 200 ms, half of requests finish faster and half slower. That makes it a good answer to “how long does a user typically wait?”. To find out how bad the outliers are, look further out: **p95**, **p99** and **p999** are the thresholds that 95%, 99% and 99.9% of requests beat.' },
        {
          t: 'bars', q: true, unit: ' ms', cap: 'Worked example: 100 requests (90 take ≈100 ms, 5 take ≈400 ms, 4 take ≈1.5 s, 1 takes 6 s). The mean (230 ms) matches nobody’s experience', items: [
            { label: 'p50 (median): **100 ms**', value: 100, color: 'green', text: '' },
            { label: 'mean: **230 ms**', value: 230, color: 'amber', text: '' },
            { label: 'p95: **400 ms**', value: 400, color: 'amber', text: '' },
            { label: 'p99: **1,500 ms**', value: 1500, color: 'red', text: '' },
            { label: 'max: **6,000 ms**', value: 6000, color: 'red', text: '' }
          ]
        },
        {
          t: 'table', q: true, head: ['Percentile', 'Plain-English reading', 'What it tells you'], rows: [
            ['p50 (median)', 'Half of requests are faster than this', 'The typical user’s wait'],
            ['p95', '1 request in 20 is slower than this', 'A noticeable tail'],
            ['p99', '1 request in 100 is slower', 'Common SLO target; the “slow tail”'],
            ['p99.9 (p999)', '1 in 1,000 is slower', 'Amazon’s choice for internal services'],
            ['p99.99', '1 in 10,000 is slower', 'Usually too costly to optimise; random events dominate']
          ], cap: 'Example: p95 = 1.5 s means 95 of 100 requests finished in under 1.5 s, and 5 took 1.5 s or more.'
        },
        { t: 'widget', name: 'percentiles', cap: 'Try: raise the slow-outlier probability and watch the mean drift while the median barely moves. Then scroll down to the tail-latency amplification section.', q: true },
        { t: 'h', x: 'Why the tail matters' },
        {
          t: 'callout', kind: 'real', title: 'Amazon', x: 'Amazon sets response-time requirements for internal services at the **99.9th percentile**, even though it affects only 1 request in 1,000, because the customers with the slowest requests tend to have the most data (many purchases), so they are the most **valuable** customers. Amazon also observed that **every extra 100 ms of response time cost about 1% of sales**. Other sources report that a 1-second slowdown cuts a customer-satisfaction metric by 16%.'
        },
        { t: 'callout', kind: 'gotcha', title: 'The median is per request, not per user', x: 'A user session or page load makes many requests. If a page needs 10 requests, the chance that **at least one** is slower than the median is 1 − 0.5¹⁰ ≈ **99.9%**. So almost every page view includes a “slower than median” request.' },
        { t: 'callout', kind: 'tip', title: 'Diminishing returns', x: 'Amazon judged optimising p99.99 too expensive for too little benefit: the slowest 1-in-10,000 requests are dominated by random events outside your control (GC, packet loss, disk hiccups). Pick the percentile whose cost matches its value.' },
        {
          t: 'callout', kind: 'example', title: 'SLO and SLA in practice', x: 'An SLA may define a service as *up* if **median response time < 200 ms and p99 < 1 s** (slower than that, it might as well be down), and require it to be up **99.9% of the time**. These numbers set clients’ expectations and let them claim a refund if you miss them. Inside a company the same thing is called an SLO (objective); an SLA is the contractual version.'
        },
        { t: 'callout', kind: 'interview', x: 'Quote percentiles, not averages: “We target p50 < 100 ms and p99 < 500 ms at 10k RPS.” Then add: “and I’d track it per endpoint, because a fast homepage can hide a slow checkout.”' }
      ]
    },
    {
      id: 'tail-latency',
      title: 'Tail latency amplification and measuring it right',
      tldr: 'A request that fans out to many backends is as slow as the slowest call, so rare slow calls become common slow requests. Measure on the client, load-test open-loop, and never average percentiles.',
      points: [
        'If one user request needs N backend calls, it waits for the slowest of them. With 100 calls at p99, about 63% of user requests hit at least one slow call.',
        'Queueing causes much of the tail: a few slow requests block those behind them (head-of-line blocking), so measure response time on the client.',
        'Load generators must send requests independently of responses; waiting for each reply hides the queues.',
        'Averaging percentiles (across machines or time buckets) is mathematically meaningless; merge histograms instead.',
        'Compute percentiles cheaply with HdrHistogram, t-digest or forward decay instead of sorting every window.'
      ],
      blocks: [
        { t: 'p', x: 'Backend services are often called many times to serve a *single* end-user request (a page needs user data, ads, recommendations, prices…). Even if you issue the calls in parallel, the user waits for the **slowest** one. One slow call makes the whole request slow, and the more calls per request, the more likely at least one is slow. This is *tail latency amplification*.' },
        {
          t: 'flow', q: true, cap: 'One slow backend call (red) makes the entire user request slow, even though the other calls are fast',
          cols: 4, rows: 4,
          nodes: [
            { id: 'u', label: 'User request', col: 0, row: 1.5, color: 'teal', shape: 'round' },
            { id: 'fe', label: 'Frontend', sub: 'fans out in parallel', col: 1, row: 1.5, color: 'blue' },
            { id: 'b1', label: 'Backend 1', sub: '12 ms', col: 2, row: 0, color: 'green' },
            { id: 'b2', label: 'Backend 2', sub: '8 ms', col: 2, row: 1, color: 'green' },
            { id: 'b3', label: 'Backend 3', sub: '950 ms (p99 call)', col: 2, row: 2, color: 'red' },
            { id: 'b4', label: 'Backend 4', sub: '15 ms', col: 2, row: 3, color: 'green' },
            { id: 'rs', label: 'Response', sub: 'after the slowest: ~950 ms', col: 3, row: 1.5, color: 'red', shape: 'round' }
          ],
          edges: [
            { from: 'u', to: 'fe' }, { from: 'fe', to: 'b1' }, { from: 'fe', to: 'b2' }, { from: 'fe', to: 'b3', color: 'red' }, { from: 'fe', to: 'b4' },
            { from: 'b1', to: 'rs' }, { from: 'b2', to: 'rs' }, { from: 'b3', to: 'rs', color: 'red' }, { from: 'b4', to: 'rs' }
          ]
        },
        {
          t: 'bars', q: true, unit: '%', max: 100, cap: 'Share of user requests that hit at least one slow call, if 1% of backend calls are slow: 1 − 0.99ⁿ', items: [
            { label: '1 call: **1%**', value: 1, color: 'green', text: '' },
            { label: '10 calls: **9.6%**', value: 9.6, color: 'green', text: '' },
            { label: '50 calls: **39.5%**', value: 39.5, color: 'amber', text: '' },
            { label: '100 calls: **63.4%**', value: 63.4, color: 'red', text: '' },
            { label: '500 calls: **99.3%**', value: 99.3, color: 'red', text: '' }
          ]
        },
        { t: 'callout', kind: 'key', x: 'The formula: **P(user request is slow) = 1 − (1 − p)ⁿ**, where p is the fraction of slow backend calls and n the number of calls per request. A 1-in-100 event for a single call becomes a *majority* event for a request with 100 calls. That is why microservice fan-out makes p99 (and p999) of each backend matter far more than its average.' },
        { t: 'h', x: 'Queueing makes tails fatter' },
        { t: 'p', x: 'A server can only work on a few things in parallel (limited by its CPU cores). A small number of slow requests can hold up everything queued behind them, which is called **head-of-line blocking**. Those later requests are fast to process, but the client still sees a slow total because of the time spent waiting. This is why you must measure response time **on the client side**: the server’s own timers do not see the wait.' },
        { t: 'callout', kind: 'gotcha', title: 'A load test can lie to you', x: 'If your load generator waits for the previous response before sending the next request, then when the system slows down the generator slows down too, which artificially keeps queues short and makes your percentiles look great. A realistic test sends requests on a schedule **independent of responses**. (Gil Tene calls the resulting measurement error *coordinated omission*.)' },
        {
          t: 'callout', kind: 'warn', title: 'Never average percentiles', x: 'Machine A served 1,000 requests with p99 = 100 ms; machine B served 10 requests with p99 = 2 s. “Average p99” = 1.05 s weights ten requests as much as a thousand, so it describes nobody’s experience. Averaging percentiles (to combine machines or coarsen time buckets) is mathematically meaningless. Aggregate by **adding the histograms** and compute the percentile from the merged histogram.'
        },
        { t: 'callout', kind: 'tip', title: 'What reduces tail amplification', x: 'Make fewer calls per user request (batch, cache, denormalise), set tight timeouts, send a **hedged** backup request if the first call is slow, shed load before queues build, and watch p99 of every dependency rather than just the average.' },
        {
          t: 'details', title: 'Go deeper: computing percentiles on a dashboard', blocks: [
            { t: 'p', x: 'A typical dashboard keeps a rolling window of response times (say the last 10 minutes) and every minute computes the median and the high percentiles over that window. The naive way is to keep all values and sort the list every minute.' },
            { t: 'p', x: 'If that is too expensive, algorithms such as **t-digest**, **HdrHistogram** and **forward decay** give good approximations at minimal CPU and memory cost. Histogram-based metrics (for example Prometheus histograms) can be summed across servers, which is exactly what you need to combine data correctly.' }
          ]
        }
      ]
    },
    {
      id: 'scale-up-out',
      title: 'Coping with load: scale up, scale out, elastic',
      tldr: 'Scale up (a bigger machine) is simpler but gets expensive and hits a ceiling. Scale out (many machines, shared-nothing) goes further but adds distributed-systems complexity. Real designs mix both; elasticity is optional.',
      points: [
        'An architecture that fits one load level rarely survives 10× that load; expect to rethink it at each order of magnitude.',
        'Scaling up = vertical (more CPU/RAM/disk in one box). Scaling out = horizontal (spread load across machines; “shared-nothing”).',
        'Single machine is simpler, but high-end hardware gets very expensive; heavy workloads eventually must scale out.',
        'Pragmatic mix: a few powerful machines can be simpler and cheaper than a huge fleet of tiny VMs.',
        'Elastic systems add resources automatically (good for unpredictable load); manually scaled systems are simpler and have fewer surprises.'
      ],
      blocks: [
        { t: 'p', x: 'Now that you can describe load and measure performance, the question is how to **keep performance good as load parameters grow**. An architecture that suits one level of load is unlikely to cope with ten times as much, so for a fast-growing service expect to revisit the design every order of magnitude, or even more often.' },
        {
          t: 'flow', q: true, cap: 'Two ways to add capacity',
          cols: 3, rows: 4.5,
          nodes: [
            { id: 'c1', label: 'Clients', col: 0, row: 0, color: 'teal', shape: 'round' },
            { id: 'big', label: 'One bigger machine', sub: 'more CPU, RAM, disk', col: 1, row: 0, color: 'blue' },
            { id: 'c2', label: 'Clients', col: 0, row: 2.5, color: 'teal', shape: 'round' },
            { id: 'lb', label: 'Load balancer', col: 1, row: 2.5, color: 'amber' },
            { id: 'n1', label: 'Node 1', col: 2, row: 1.5, color: 'blue' },
            { id: 'n2', label: 'Node 2', col: 2, row: 2.5, color: 'blue' },
            { id: 'n3', label: 'Node 3', col: 2, row: 3.5, color: 'blue' }
          ],
          groups: [{ label: 'Scale up (vertical)', nodes: ['big'], color: 'blue' }, { label: 'Scale out (horizontal, shared-nothing)', nodes: ['lb', 'n1', 'n2', 'n3'], color: 'purple' }],
          edges: [{ from: 'c1', to: 'big' }, { from: 'c2', to: 'lb' }, { from: 'lb', to: 'n1' }, { from: 'lb', to: 'n2' }, { from: 'lb', to: 'n3' }]
        },
        {
          t: 'compare', q: true,
          left: { title: 'Scale up (vertical)', sub: 'a more powerful machine', points: ['+ Simplest: no distribution, one place for data', '+ No coordination or network between nodes', '- Cost grows faster than capacity at the high end', '- Hard ceiling, plus a single point of failure'] },
          right: { title: 'Scale out (horizontal)', sub: 'many smaller machines, shared-nothing', points: ['+ Near-unlimited capacity, commodity hardware', '+ Survives losing nodes', '- Needs partitioning, replication, coordination', '- Distributed-systems failure modes (the rest of this book)'] }
        },
        { t: 'p', x: 'In practice good architectures **mix** both: several fairly powerful machines can still be simpler and cheaper than a very large number of tiny virtual machines. A system that runs on a single machine is usually simpler, but very intensive workloads often cannot avoid scaling out. Distributing load across machines is also called a **shared-nothing** architecture: each node uses its own CPU, memory and disk, and nodes coordinate only over the network.' },
        { t: 'h', x: 'Elastic vs manual scaling' },
        {
          t: 'table', head: ['', 'Elastic (automatic)', 'Manual'], rows: [
            ['How', 'System adds/removes resources when it detects load changes', 'A human analyses capacity and adds machines'],
            ['Best when', '✓ Load is highly unpredictable or spiky', '✓ Load is predictable and growth is steady'],
            ['Cost', '✓ Pay for what you use', '⚠ May over-provision for peaks'],
            ['Risk', '⚠ Autoscaler and rebalancing surprises (e.g. data moving during an incident)', '✓ Simpler, fewer operational surprises']
          ], q: true
        },
        { t: 'callout', kind: 'real', x: 'Stateless tiers are routinely auto-scaled with Kubernetes’ Horizontal Pod Autoscaler or AWS Auto Scaling groups. Managed data stores offer on-demand capacity modes (for example DynamoDB on-demand). Self-managed databases are usually scaled manually and carefully, because adding a node triggers data rebalancing (Chapter 6).' },
        { t: 'callout', kind: 'interview', x: 'Show the progression, not a destination: “Start with one beefy node, add replicas for reads, add a cache, then partition by key when one node can no longer hold the data or write rate.” Each step has a trigger, and you should name it.' }
      ]
    },
    {
      id: 'scaling-in-practice',
      title: 'Stateless vs stateful, and there is no magic scaling sauce',
      tldr: 'Stateless services scale out trivially; stateful data systems do not, so the traditional advice is to scale the database up until cost or availability forces you to distribute it. Large-scale architecture is always specific to its load; do not build for hypothetical scale.',
      points: [
        'Stateless service: any node can serve any request, so just add nodes behind a load balancer.',
        'Stateful data system: spreading data over nodes brings replication, partitioning, consistency; keep the database on one node (scale up) until forced to distribute.',
        'Tooling is improving, so distributed data systems may become the default even for modest workloads.',
        'There is no generic “magic scaling sauce”: the design depends on which operations are common vs rare (the load parameters).',
        'In a startup or unproven product, iterating on features usually beats scaling for hypothetical load.'
      ],
      blocks: [
        {
          t: 'compare', q: true,
          left: { title: 'Stateless services', sub: 'web / API servers holding no local data', points: ['Any instance can handle any request', '+ Scale out by adding instances behind a load balancer', '+ Failure = just route around it', 'State lives elsewhere (database, cache)'] },
          right: { title: 'Stateful data systems', sub: 'databases, caches, queues, search indexes', points: ['Each node holds some of the data', '- Adding nodes means partitioning and replicating data', '- Consistency, rebalancing, failure detection get hard', 'Common wisdom: keep the DB on one node as long as you can'] }
        },
        {
          t: 'flow', q: true, cap: 'A typical growth path of an application: each step is added only when the previous one stops being enough (topics in later chapters)',
          cols: 4.9, rows: 1,
          nodes: [
            { id: 'a', label: 'One server', sub: 'app + DB together', col: 0, row: 0, color: 'gray' },
            { id: 'b', label: 'Stateless app tier', sub: 'scale out + bigger DB', col: 0.975, row: 0, color: 'blue' },
            { id: 'c', label: 'Replicas + cache', sub: 'read scaling, HA (Ch. 5)', col: 1.95, row: 0, color: 'blue' },
            { id: 'd', label: 'Partitioning', sub: 'split data by key (Ch. 6)', col: 2.925, row: 0, color: 'purple' },
            { id: 'e', label: 'Specialised systems', sub: 'batch, streams (Ch. 10–12)', col: 3.9, row: 0, color: 'purple' }
          ],
          edges: [{ from: 'a', to: 'b' }, { from: 'b', to: 'c' }, { from: 'c', to: 'd' }, { from: 'd', to: 'e' }]
        },
        { t: 'p', x: 'Taking a **stateless** service to many machines is easy. Taking a **stateful** data system from one node to a distributed setup adds a great deal of complexity. That is why common wisdom until recently was to keep your database on a single node (scale up) until scaling cost or high-availability requirements forced you to distribute it. As tools and abstractions for distributed data improve, this advice may change; distributed data systems could become the default even for modest workloads.' },
        { t: 'h', x: 'There is no magic scaling sauce' },
        { t: 'p', x: 'The architecture of a large-scale system is usually **highly specific to its application**. The problem might be read volume, write volume, data size, data complexity, response-time requirements, access patterns, or most likely a mix. Underneath, it is always built from general-purpose building blocks arranged in familiar patterns, which are what this book teaches.' },
        {
          t: 'callout', kind: 'example', title: 'Same throughput, completely different systems', x: 'A system handling **100,000 requests/s of 1 kB each** and one handling **3 requests/min of 2 GB each** both move about 100 MB/s. The first needs request routing, caching and fan-out; the second needs streaming uploads, big-blob storage and long-running processing. “Throughput” alone does not describe the load.'
        },
        { t: 'callout', kind: 'warn', title: 'Do not scale for load you do not have', x: 'A scalable architecture rests on assumptions about which operations are common and which are rare. If those assumptions are wrong, the scaling effort is at best wasted and at worst counterproductive. In an early-stage startup it is usually more important to **iterate on product features** than to prepare for hypothetical future load.' },
        { t: 'callout', kind: 'interview', x: 'Begin every scaling answer with numbers: read and write QPS, peak vs average, data size, object size, latency target, and **which one dominates**. Design for 10× the current load, not 1000×, and say when you would revisit the design.' }
      ]
    },
    {
      id: 'maintainability-intro',
      title: 'Maintainability: why maintenance dominates cost',
      tldr: 'Most of a system’s cost is not building it but keeping it running and changing it. Design to avoid creating legacy software, guided by three principles: operability, simplicity, evolvability.',
      points: [
        'Most software cost is ongoing maintenance: bugs, operations, investigating failures, new platforms, new use cases, tech debt, features.',
        'People dislike legacy systems: fixing others’ mistakes, outdated platforms, systems forced into unintended uses.',
        'We can design software to minimise future pain and avoid becoming legacy ourselves.',
        'Three principles: operability (easy to run), simplicity (easy to understand), evolvability (easy to change).'
      ],
      blocks: [
        { t: 'p', x: 'It is well known that the majority of the cost of software is **not in the initial development but in the ongoing maintenance**: fixing bugs, keeping systems operational, investigating failures, adapting to new platforms, modifying for new use cases, repaying technical debt and adding features.' },
        { t: 'p', x: 'Yet many engineers dislike maintaining *legacy* systems: they involve fixing other people’s mistakes, working on outdated platforms, or on systems forced to do things they were never meant to. Every legacy system is unpleasant in its own way, so generic advice is hard. But we can design new software so that it **minimises pain during maintenance** and does not become legacy in the first place.' },
        {
          t: 'cards', q: true, items: [
            { title: 'Operability', x: 'Make it **easy for operations teams** to keep the system running smoothly.' },
            { title: 'Simplicity', x: 'Make it **easy for new engineers to understand** the system by removing as much complexity as possible. This is not the same as a simple UI.' },
            { title: 'Evolvability', x: 'Make it **easy to change** the system later, adapting it to unanticipated use cases as requirements change (a.k.a. extensibility, modifiability, plasticity).' }
          ]
        },
        {
          t: 'table', head: ['Principle', 'Whose life gets easier?', 'Question to ask in a design review'], rows: [
            ['Operability', 'On-call and operations engineers', '“How will we know it’s sick, and what do we do at 3 a.m.?”'],
            ['Simplicity', 'New joiners and everyone debugging', '“Could a new hire explain this diagram after an hour?”'],
            ['Evolvability', 'Product and engineering teams', '“How painful is it to add the next feature, or migrate the data?”']
          ], q: true
        },
        { t: 'callout', kind: 'key', x: 'As with reliability and scalability there are no easy fixes. The three principles are a **lens**: when you choose between designs, ask which one is easier to operate, to understand, and to change.' },
        { t: 'callout', kind: 'interview', x: 'Mention maintainability unprompted. “I’d use one datastore rather than three unless we truly need the others, because every extra system is something to monitor, patch, and keep in sync.” It signals engineering maturity beyond “make it scale”.' }
      ]
    },
    {
      id: 'operability',
      title: 'Operability: making life easy for operations',
      tldr: '“Good operations can often work around bad software, but good software cannot run reliably with bad operations.” Good operability makes routine tasks easy so the ops team can spend time on high-value work.',
      points: [
        'Operations keep the system healthy: monitoring, root-causing, patching, capacity planning, deployment and config tooling, security, knowledge preservation.',
        'Automation helps, but humans must set it up and verify it works.',
        'Data systems help by offering visibility, automation hooks, no dependence on individual machines, good docs, sensible defaults, predictable behaviour.',
        'Self-healing is good, but admins need manual control when it misbehaves.'
      ],
      blocks: [
        { t: 'p', x: 'It has been said that good operations can often work around the limits of bad software, but good software cannot run reliably with bad operations. Some of the work can and should be automated, but humans still decide what to automate and must make sure it keeps working. Good operability means **routine tasks are easy**, freeing the team for valuable work.' },
        {
          t: 'table', q: true, head: ['What operations has to do', 'How the system can help'], rows: [
            ['Monitor health, quickly restore service', 'Expose metrics, health checks and logs; give visibility into runtime behaviour and internals'],
            ['Track down the cause of failures or slowdowns', 'Clear error messages, tracing, and a predictable, well-documented operational model (“if I do X, Y happens”)'],
            ['Keep software and platforms patched', 'Avoid dependence on single machines; support rolling upgrades with no downtime'],
            ['Capacity planning; anticipate problems early', 'Predictable behaviour under load, documented limits, good default settings'],
            ['Deployment and configuration management', 'Good automation support and integration with standard tools'],
            ['Move an app between platforms; keep security tight as config changes', 'Sensible defaults, but freedom to override them'],
            ['Preserve organisational knowledge as people come and go', 'Good documentation; self-healing where appropriate, with manual control when needed']
          ], cap: 'The right column is what to look for when choosing, or building, a data system.'
        },
        {
          t: 'steps', q: true, items: [
            { title: 'Drain', x: 'Take node 1 out of rotation; traffic moves to the others' },
            { title: 'Patch / restart', x: 'Apply the update or reboot; the cluster keeps serving' },
            { title: 'Rejoin and verify', x: 'Node syncs, health checks pass' },
            { title: 'Repeat for the next node', x: 'No system-wide downtime' }
          ]
        },
        { t: 'p', x: 'The steps above show an operability feature in action: a **rolling upgrade**. It only works if the system does not depend on any individual machine (see hardware faults). A routine, boring operation that needs no downtime is exactly what you want.' },
        { t: 'callout', kind: 'real', x: 'Kubernetes rolling updates, Kafka broker rolling restarts, and Cassandra’s `nodetool drain` all follow this drain, patch, rejoin pattern. Systems built this way are pleasant to operate; systems that need a full-cluster stop to upgrade are not.' },
        { t: 'callout', kind: 'gotcha', title: 'Self-healing can bite', x: 'Automatic failover, auto-rebalancing and auto-scaling are great until they misfire during an incident (a struggling node is declared dead, its data is shuffled to others, which overloads them). Always give operators a **manual override** and make automatic behaviour predictable, with minimal surprises.' },
        { t: 'callout', kind: 'interview', x: 'In a design discussion add one operability line per component: what metric tells you it’s unhealthy, how you deploy and roll back, what happens when a node is lost, and who gets paged.' }
      ]
    },
    {
      id: 'simplicity',
      title: 'Simplicity: managing complexity',
      tldr: 'Complexity slows everyone down and breeds bugs. Simplicity does not mean fewer features; it means removing accidental complexity, mainly through good abstractions.',
      points: [
        'Projects often grow into a “big ball of mud”: complexity raises cost, causes overruns, and makes every change riskier.',
        'Symptoms: exploding state space, tight coupling, tangled dependencies, inconsistent naming, performance hacks, special cases.',
        'Accidental complexity comes from the implementation, not the problem the user has; remove that, keep the essential.',
        'Best tool: abstraction. Hide detail behind a clean façade (high-level languages, SQL) and reuse it across applications.',
        'Good abstractions are hard to find, especially for distributed systems.'
      ],
      blocks: [
        { t: 'p', x: 'Small projects can be delightfully simple, but as they grow they often turn into a **big ball of mud**. Complexity slows down everyone who touches the code, drives up the cost of maintenance, and increases the risk of bugs: when a system is hard to reason about, hidden assumptions and unintended interactions are easy to overlook.' },
        {
          t: 'cards', items: [
            { title: 'State-space explosion', x: 'So many combinations of states that nobody can reason about them all.' },
            { title: 'Tight coupling and tangled dependencies', x: 'A change here breaks something unrelated there.' },
            { title: 'Hacks and special cases', x: 'Performance workarounds and “if customer == X” patches accumulate.' },
            { title: 'Inconsistent naming', x: 'The same concept has three names; newcomers cannot build a mental model.' }
          ]
        },
        {
          t: 'compare', q: true,
          left: { title: 'Essential complexity', sub: 'inherent in the problem users have', points: ['Tax rules really are complicated', 'A bank must support many account types', 'Cannot be removed without dropping a feature'] },
          right: { title: 'Accidental complexity', sub: 'arises only from our implementation', points: ['Three caches with three different invalidation rules', 'Two services with copies of the same data that drift apart', 'Can be removed without changing what the system does'] }
        },
        { t: 'p', x: 'Making a system simpler does not mean cutting functionality; it means removing **accidental complexity** (a distinction from Moseley and Marks: complexity is accidental if it is not inherent in the problem as seen by users but arises only from the implementation). The best tool for that is **abstraction**.' },
        {
          t: 'flow', q: true, cap: 'SQL as an abstraction: you state what you want and a huge amount of machinery stays hidden',
          cols: 4, rows: 3,
          nodes: [
            { id: 'dev', label: 'You', sub: 'SELECT … WHERE …', col: 0, row: 1, color: 'teal', shape: 'round' },
            { id: 'sql', label: 'SQL interface', sub: 'the abstraction', col: 1, row: 1, color: 'blue' },
            { id: 'h1', label: 'On-disk + in-memory\ndata structures', col: 2.3, row: 0, color: 'gray', w: 180 },
            { id: 'h2', label: 'Concurrent requests\nfrom other clients', col: 2.3, row: 1, color: 'gray', w: 180 },
            { id: 'h3', label: 'Inconsistencies\nafter crashes', col: 2.3, row: 2, color: 'gray', w: 180 }
          ],
          groups: [{ label: 'Hidden from you', nodes: ['h1', 'h2', 'h3'], color: 'gray' }],
          edges: [{ from: 'dev', to: 'sql' }, { from: 'sql', to: 'h1' }, { from: 'sql', to: 'h2' }, { from: 'sql', to: 'h3' }]
        },
        { t: 'p', x: 'A good abstraction hides a great deal of implementation detail behind a clean façade, and it can serve many applications. That reuse is more efficient than reimplementing the same thing repeatedly, and quality improvements in the shared component benefit everyone who uses it. High-level languages hide machine code, registers and syscalls; we are still using machine code, just not *directly*.' },
        { t: 'callout', kind: 'warn', title: 'Simple is not the same as easy or small', x: 'Here “simple” is about the **internals** (how easy the system is to understand), not about the user interface. A system can have a rich feature set and still be simple inside; a one-button product can be a tangle inside.' },
        { t: 'callout', kind: 'note', x: 'Finding good abstractions is very hard. In distributed systems we have plenty of good algorithms, but it is much less clear how to package them as abstractions that keep system complexity manageable. The book keeps an eye out for abstractions that carve a large system into well-defined, reusable components.' },
        { t: 'callout', kind: 'interview', x: 'Prefer fewer moving parts. Each additional datastore, queue or cache is another thing to keep in sync, monitor, secure and upgrade (recall the composite system in the first topic). Add a component only for a measured need, and say what you are giving up.' }
      ]
    },
    {
      id: 'evolvability',
      title: 'Evolvability: making change easy',
      tldr: 'Requirements never stop changing. Evolvability is agility at the scale of a whole data system, and it is closely tied to simplicity and good abstractions.',
      points: [
        'Requirements are in constant flux: new facts, new use cases, shifting priorities, new platforms, regulation, growth forcing re-architecture.',
        'Agile, TDD and refactoring work well at the scale of a few source files; here we want agility across a system of several services.',
        'Evolvability (extensibility, modifiability, plasticity) = how easily you can modify and adapt a data system.',
        'Simple, well-abstracted systems are usually easier to change.'
      ],
      blocks: [
        { t: 'p', x: 'It is extremely unlikely your requirements stay the same. You learn new facts, unforeseen use cases appear, business priorities shift, users ask for features, new platforms replace old ones, regulations change, and growth forces architectural changes. A system that cannot change gracefully will either rot or be rewritten.' },
        {
          t: 'compare', q: true,
          left: { title: 'Agile at the code level', sub: 'what most Agile discussion covers', points: ['A few source files in one application', 'Test-driven development', 'Refactoring', 'Small, local changes'] },
          right: { title: 'Evolvability at the system level', sub: 'what this book is after', points: ['Several applications and services with different characteristics', 'Changing schemas and migrating data', 'Swapping a datastore or adding derived views', 'Re-architecting as load grows'] }
        },
        { t: 'p', x: 'The book poses a thought experiment: how would you “refactor” Twitter’s timeline from approach 1 (fan-out on read) to approach 2 (fan-out on write) while the service keeps running? That is system-level evolvability.' },
        {
          t: 'steps', q: true, items: [
            { title: 'Build the new path alongside the old one', x: 'A fan-out worker fills per-user timeline caches for new tweets; reads still use the old join query' },
            { title: 'Backfill', x: 'Populate caches from existing tweets and follow relationships' },
            { title: 'Shadow-compare', x: 'Serve from the old path, read the cache path in the background, diff the results' },
            { title: 'Shift reads gradually', x: 'Send 1%, then 10%, then 100% of reads to the cache; keep the old path as a rollback' },
            { title: 'Retire the old path', x: 'Remove the heavy join query once the new path has proven itself' }
          ]
        },
        { t: 'callout', kind: 'example', title: 'One plausible plan', x: 'The steps above are one way to do such a migration (the book leaves it as a question). Notice how it depends on being able to **run old and new side by side**, **recompute data** and **roll back**, which are reliability and operability features. The three concerns reinforce each other.' },
        { t: 'callout', kind: 'tip', title: 'What makes a system evolvable', x: 'Simplicity and clear abstractions, loose coupling, automated tests, schemas and APIs that can change without breaking old clients (Chapter 4), and the ability to rebuild derived data from a source of truth (Chapters 11–12).' },
        { t: 'callout', kind: 'interview', x: 'Ask “what changes in 2 years?” and design for it: version your APIs and schemas, keep a source of truth that derived views can be rebuilt from, and keep the number of tightly coupled components small.' }
      ]
    }
  ],
  cheatsheet: {
    title: 'Chapter 1 cheat sheet: reliability, scalability, maintainability',
    blocks: [
      {
        t: 'table', head: ['Concern', 'Definition you can reuse', 'Main threats / questions', 'Key ideas and numbers'], rows: [
          ['Reliability', 'Keeps working **correctly** even when things go wrong', 'Hardware faults (random), software errors (systematic, correlated), human errors (top cause of outages)', 'Fault ≠ failure. MTTF 10–50 yrs → ~1 disk/day per 10k disks. Hardware only 10–25% of outages. Chaos Monkey. Rolling upgrades.'],
          ['Scalability', 'Reasonable ways to **cope with growth** in a specific load parameter', 'What are the load parameters? What happens to performance when they grow? How do we add capacity?', 'Twitter: 4.6k tweets/s vs 300k reads/s; avg 75 followers, max 30M+ → hybrid fan-out. Percentiles, not mean. Scale up vs out.'],
          ['Maintainability', 'Many people can **run, understand and change** it productively over time', 'Operability, simplicity (accidental complexity), evolvability', 'Most cost is maintenance. Abstraction removes accidental complexity. Good ops can work around bad software, not vice versa.']
        ], cap: 'Functional requirements say what the system does; these are three of the non-functional ones.'
      },
      {
        t: 'table', head: ['Number / term', 'Meaning'], rows: [
          ['p50 / p95 / p99 / p999', 'Response time under which 50% / 95% / 99% / 99.9% of requests complete. Higher percentiles = “tail latency”.'],
          ['Response time vs latency', 'Response time = network + queueing + service time (client view). Latency strictly = the waiting time.'],
          ['Tail amplification', 'P(slow request) = 1 − (1−p)ⁿ. With 1% slow calls: 10 calls → 9.6%, 100 calls → 63%.'],
          ['Amazon', '+100 ms response time ≈ −1% sales; internal SLAs at p99.9. Another report: +1 s → −16% satisfaction.'],
          ['SLO / SLA example', 'median < 200 ms, p99 < 1 s, up 99.9% of the time (≈ 8.8 h downtime per year, 43 min per month).'],
          ['Twitter fan-out', '4.6k tweets/s × 75 followers ≈ 345k timeline writes/s; one celebrity tweet = 30M+ writes.']
        ], cap: 'Numbers worth memorising.'
      },
      {
        t: 'table', head: ['If you see…', 'Think…'], rows: [
          ['Same bug crashing every node', 'Redundancy will not help (correlated). Isolate, test, canary, circuit-break.'],
          ['Outages after changes', 'Human/config error: staging, gradual rollout, quick rollback, monitoring.'],
          ['Mean looks fine, users complain', 'Look at p99/p999 and at fan-out (tail amplification); measure on the client.'],
          ['Reads outnumber writes by 100×', 'Precompute at write time (materialise) and watch out for skewed outliers (celebrities).'],
          ['Database is the bottleneck', 'Scale up first; then replicas, cache, and finally partition. Stateless tiers: just scale out.'],
          ['Slowdown spreads through services', 'Cascading failure: timeouts, backoff, circuit breakers, load shedding.'],
          ['New hires cannot follow the architecture', 'Accidental complexity: introduce abstractions, remove redundant components.'],
          ['Upgrades need downtime', 'Operability gap: tolerate node loss and use rolling upgrades.']
        ], cap: 'Symptom → first thought.'
      }
    ]
  },
  recall: [
    { q: 'Define reliability, scalability and maintainability in one sentence each.', a: '**Reliability**: continues to work correctly even when things go wrong. **Scalability**: has reasonable ways to cope as load (data, traffic, complexity) grows. **Maintainability**: many people can operate, understand and change it productively over time.' },
    { q: 'What is the difference between a fault and a failure?', a: 'A **fault** is one component deviating from its spec; a **failure** is the system as a whole no longer providing the required service. Fault tolerance is about stopping faults from becoming failures.' },
    { q: 'Disks have an MTTF of about 30 years. You run 10,000 of them. What do you expect?', a: 'About 10,000 ÷ 30 ≈ 333 failures per year, close to **one dead disk per day**. At scale, hardware failure is routine and must be handled automatically.' },
    { q: 'Why are software faults often more dangerous than hardware faults?', a: 'Hardware faults are random and mostly independent, so replicas cover them. Software faults are **systematic and correlated**: every node runs the same bug, so the same input can take down all nodes at once.' },
    { q: 'What was the leading cause of outages in the study cited in the book, and how do you defend against it?', a: '**Operator configuration errors** (hardware was only 10–25%). Defend with good interfaces, sandboxes, thorough testing, gradual rollouts, fast rollback and monitoring.' },
    { q: 'What is a load parameter? Give the key one for Twitter’s timeline.', a: 'A number that describes the load on your system (requests/s, read:write ratio, cache hit rate…). For Twitter the decisive one was the **distribution of followers per user** (fan-out): about 75 on average but over 30 million for some.' },
    { q: 'Why did Twitter move from fan-out on read to fan-out on write, and what broke?', a: 'Timeline reads (300k/s) were about 100× more frequent than tweets (4.6k/s), so precomputing each timeline is cheaper overall. But celebrity tweets caused up to 30M writes each, so Twitter went **hybrid**: fan-out on write for normal users, merge celebrity tweets at read time.' },
    { q: 'Why is the mean a poor metric for response time, and what do you use instead?', a: 'The mean says nothing about how many users saw a given delay and is skewed by outliers. Use **percentiles**: p50 for the typical wait and p95/p99/p999 for the tail.' },
    { q: 'What is the difference between latency and response time?', a: '**Response time** is what the client sees: service time + queueing + network delays. **Latency**, strictly, is just the time a request waits to be handled. In casual use people say latency for both.' },
    { q: 'Each page load makes 50 backend calls in parallel, and 1% of calls are slower than 1 s. About how many page loads are slow?', a: '1 − 0.99⁵⁰ ≈ **40%**. This is tail latency amplification: the request waits for the slowest call, so rare slow calls become common slow requests.' },
    { q: 'Your load test shows great p99 but production users complain. What might be wrong with the test?', a: 'The load generator probably waited for each response before sending the next request, which hides queueing (coordinated omission). Send requests independently of responses, and measure on the client side.' },
    { q: 'Why can’t you average p99 values from several servers?', a: 'Percentiles do not combine arithmetically: a busy machine and a nearly idle one would be weighted equally. Aggregate by **adding histograms** (or using t-digest/HdrHistogram) and compute the percentile on the merged data.' },
    { q: 'Compare scaling up and scaling out, and say when to scale a database.', a: 'Scale up = bigger machine: simple, but expensive and capped. Scale out = more machines (shared-nothing): scales further but adds distribution complexity. Stateless tiers scale out easily; for stateful databases scale up first and distribute only when cost or availability demands it.' },
    { q: 'What is accidental complexity, and what is the best tool against it?', a: 'Complexity that is **not inherent in the problem** the users have, but arises from how we implemented it (tangled dependencies, hacks, special cases). The best tool is a good **abstraction** that hides detail behind a clean interface.' }
  ]
});
