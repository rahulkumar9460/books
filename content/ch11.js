DDIA.chapter({
  id: 'ch11',
  num: 11,
  title: 'Stream Processing',
  tagline: 'Handling unbounded data event by event: brokers, logs, CDC, windows, joins and exactly-once',
  why: 'Batch results are only as fresh as the last run, but users and systems want answers in seconds. This chapter shows how events are moved (brokers vs logs), how databases become streams (CDC, event sourcing), and how to process them correctly despite late data, joins and crashes. It is the backbone of Kafka-style architectures that come up in almost every system-design interview.',
  overview: [
    {
      t: 'flow', q: true, cap: 'Chapter map: where events come from, how they travel, and what a stream processor does with them',
      nodes: [
        { id: 'src', label: 'Event sources', sub: 'clicks · sensors', col: 0, row: 0, color: 'teal', shape: 'round' },
        { id: 'db', label: 'Database', sub: 'system of record', col: 0, row: 2, color: 'gray', shape: 'db' },
        { id: 'br', label: 'Transport', sub: 'broker or log', col: 1, row: 1, color: 'blue' },
        { id: 'pr', label: 'Stream processor', sub: 'windows · joins · state', col: 2.3, row: 1, color: 'green' },
        { id: 'der', label: 'Derived views', sub: 'search · cache · alerts', col: 3.5, row: 0, color: 'purple', shape: 'db' },
        { id: 'ti', label: 'Time', sub: 'event vs processing', col: 2.3, row: 2, color: 'amber' },
        { id: 'ft', label: 'Fault tolerance', sub: 'exactly-once effect', col: 3.5, row: 2, color: 'amber' }
      ],
      edges: [
        { from: 'src', to: 'br', label: 'events' },
        { from: 'db', to: 'br', label: 'CDC / event sourcing' },
        { from: 'br', to: 'pr', label: 'consume' },
        { from: 'pr', to: 'der', label: 'update' },
        { from: 'ti', to: 'pr', style: 'dashed', color: 'amber' },
        { from: 'ft', to: 'pr', style: 'dashed', color: 'amber' }
      ]
    },
    { t: 'callout', kind: 'key', title: 'The one idea of this chapter', q: true, x: 'A stream is an unbounded, ordered log of immutable events. Databases, caches and search indexes are just *materialized views* of such a log, so with the log you can keep them in sync, rebuild them, and derive new ones. Most hard problems here (late data, joins, crashes) come from the fact that the stream never ends.' }
  ],
  topics: [
    {
      id: 'streams-and-events',
      title: 'From batch to streams: what is an event?',
      tldr: 'Batch jobs need finite input, but real data never stops arriving. Stream processing handles each event as it happens; an event is a small, immutable, timestamped record written once and read by many.',
      points: [
        'Batch assumes **bounded** input, so it chops endless data into daily or hourly chunks; results are only as fresh as the chunk.',
        'Stream processing shrinks the chunk to one event: process every record as it arrives, with no artificial time slices.',
        'An **event** is a small, self-contained, immutable record with a timestamp: a click, a sensor reading, a database write.',
        'A producer writes an event once into a **topic**; any number of consumers read it independently.',
        'Polling a datastore for new events gets expensive at low latency, so we use systems that notify consumers instead.'
      ],
      blocks: [
        { t: 'p', x: 'Chapter 10’s batch jobs assume the input is *bounded*: the job knows when it has read everything. MapReduce’s sort even depends on it, because the very last record might belong first in the output. Real data is *unbounded*: users produced events yesterday, are producing them now, and will tomorrow.' },
        { t: 'p', x: 'Batch copes by slicing time, for example processing a day’s data at midnight. The price is latency: a change shows up in the output a day later. Shrink the slice to an hour, a second, and finally to a single event, and you have arrived at **stream processing**.' },
        { t: 'table', q: true, cap: 'Same ideas, different assumptions', head: ['', 'Batch (ch. 10)', 'Stream (this chapter)'], rows: [
          ['Input', 'Bounded dataset (files)', 'Unbounded sequence of events'],
          ['Output freshness', 'After the job finishes (hours)', 'Continuous (seconds or less)'],
          ['Sorting / joins', 'Sort-merge over everything', 'Cannot sort forever, so windows plus kept state'],
          ['Failure recovery', 'Rerun the task, discard its output', 'Needs checkpoints, offsets, idempotence'],
          ['Notion of time', 'Timestamps inside the data', 'Event time vs processing time becomes a problem']
        ] },
        { t: 'flow', q: true, cap: 'The event model: written once by a producer, read independently by many consumers',
          nodes: [
            { id: 'p1', label: 'Web server', sub: 'page views', col: 0, row: 0, color: 'teal', shape: 'round' },
            { id: 'p2', label: 'Mobile app', sub: 'taps', col: 0, row: 1, color: 'teal', shape: 'round' },
            { id: 'p3', label: 'Sensor', sub: 'temperature', col: 0, row: 2, color: 'teal', shape: 'round' },
            { id: 'tp', label: 'Topic', sub: 'grouped events', col: 1, row: 1, color: 'blue', shape: 'db' },
            { id: 'c1', label: 'Search indexer', col: 2, row: 0, color: 'green' },
            { id: 'c2', label: 'Analytics job', col: 2, row: 1, color: 'green' },
            { id: 'c3', label: 'Alerting', col: 2, row: 2, color: 'green' }
          ],
          edges: [
            { from: 'p1', to: 'tp', label: 'publish' }, { from: 'p2', to: 'tp' }, { from: 'p3', to: 'tp' },
            { from: 'tp', to: 'c1', label: 'subscribe' }, { from: 'tp', to: 'c2' }, { from: 'tp', to: 'c3' }
          ],
          groups: [{ label: 'Producers', nodes: ['p1', 'p2', 'p3'], color: 'teal' }, { label: 'Consumers', nodes: ['c1', 'c2', 'c3'], color: 'green' }] },
        { t: 'callout', kind: 'example', x: 'Each line of a web server access log, such as `GET /cart 200 10:03:41`, is already an event. A batch job reads yesterday’s file in one go; a stream job reads the same lines as they are appended, one at a time.' },
        { t: 'h', x: 'Why not just poll a database?' },
        { t: 'p', x: 'A shared table works in principle: producers insert rows, consumers periodically ask “anything newer than what I saw?”. But the more often you poll, the more polls return nothing, so overhead climbs as latency falls. Relational triggers can react to inserts, yet they are limited and were an afterthought. That is why purpose-built messaging systems exist.' },
        { t: 'callout', kind: 'key', q: true, x: 'A message broker or log is to streams what the filesystem is to batch: the place producers write and consumers read, with consumers *notified* rather than polling.' }
      ]
    },
    {
      id: 'messaging-systems',
      title: 'Messaging systems and direct messaging',
      tldr: 'Messaging systems differ on two questions: what happens when producers outpace consumers (drop, buffer, backpressure) and what happens when nodes crash (is anything lost?). Direct messaging is fast but fragile.',
      points: [
        'Publish/subscribe lets many producers write to a topic and many consumers read it, unlike one-to-one pipes and TCP.',
        'If producers are faster than consumers you can **drop**, **buffer** in a queue, or apply **backpressure** (block the sender).',
        'Durability (disk, replication) protects against crashes but costs throughput and latency; losing messages is cheaper.',
        'Loss is fine for periodic readings, not for counters: every lost message is a wrong count.',
        'Direct messaging (UDP multicast, ZeroMQ, StatsD, webhooks) has no middleman, so the app must handle loss and offline consumers.'
      ],
      blocks: [
        { t: 'p', x: 'A Unix pipe or a TCP connection links exactly one sender to one receiver. A **messaging system** generalises this to publish/subscribe: several producers write to a topic and several consumers receive from it. Designs vary a lot, and two questions sort most of them out.' },
        { t: 'table', q: true, cap: 'The two questions to ask about any messaging system', head: ['Question', 'Choice', 'Trade-off'], rows: [
          ['Producers outpace consumers?', 'Drop messages', '✗ Lossy, but cheap and simple'],
          ['', 'Buffer in a queue', '⚠ Queue grows; memory vs disk, can slow the whole broker'],
          ['', 'Backpressure (block sender)', '⚠ Safe, but producer is slowed by the slowest consumer'],
          ['Node crashes or goes offline?', 'Memory only', '✓ Fastest   ✗ Messages vanish'],
          ['', 'Write to disk and/or replicate', '✓ Survives crashes   ⚠ Costs throughput and latency']
        ] },
        { t: 'p', x: 'Unix pipes and TCP use backpressure: a small fixed buffer fills up and the sender simply blocks. Most brokers buffer instead, and then you must ask what happens as the queue grows: does the broker run out of memory, or spill to disk, and how much slower does it get?' },
        { t: 'callout', kind: 'warn', x: 'Losing a periodic temperature reading is fine, since a fresh one arrives soon. Losing events you *count* is not: each lost message is a wrong total. Worse, if many messages quietly vanish, the dashboard still looks plausible, so nobody notices.' },
        { t: 'h', x: 'Direct messaging, no middleman' },
        { t: 'ul', items: [
          '**UDP multicast** for stock-market feeds where latency is king; the application recovers lost packets by asking the sender to retransmit from its buffer.',
          '**Brokerless libraries** such as ZeroMQ and nanomsg: pub/sub over TCP or IP multicast.',
          '**StatsD / Brubeck**: metrics over unreliable UDP, so counters are only approximately right.',
          '**Webhooks**: a service registers a callback URL and the producer makes an HTTP or RPC call to it on every event.'
        ] },
        { t: 'p', x: 'These work well inside their niche, but application code must expect message loss. They assume producer and consumer are online at the same time: an offline consumer misses what was sent, and a producer that crashes forgets the buffer it was supposed to retry from.' },
        { t: 'compare', left: { title: 'Direct messaging', sub: 'UDP, ZeroMQ, webhooks', points: ['+ Lowest latency, no extra server', '+ Simple to start with', '- Consumer offline = messages missed', '- Producer crash loses its retry buffer', '- App code must handle loss and retries'] },
          right: { title: 'Via a broker', sub: 'next topic', points: ['+ Clients may connect, disconnect, crash', '+ Durability handled in one place', '- Extra hop and extra system to run', '- Delivery becomes asynchronous'] } },
        { t: 'callout', kind: 'real', x: 'Webhooks from Stripe or GitHub are direct messaging with retries: if your endpoint is down they retry for a while, then give up. Market-data feeds use multicast with application-level gap recovery.' },
        { t: 'callout', kind: 'interview', x: 'If someone says “just call the other service when the event happens”, ask what happens when it is down or slow. Direct calls need retries, buffering and idempotency in *your* code; a broker moves that burden into infrastructure.' }
      ]
    },
    {
      id: 'message-brokers',
      title: 'Message brokers (and how they differ from databases)',
      tldr: 'A broker is a server that stores messages between producers and consumers, so clients can come and go. Unlike a database it deletes messages once delivered, assumes short queues, and notifies instead of answering queries.',
      points: [
        'A **message broker** (message queue) is a datastore optimised for message streams; producers and consumers are its clients.',
        'Centralising data in the broker moves durability there and tolerates clients that connect, disconnect and crash.',
        'Consumers are **asynchronous**: the producer waits only until the broker has buffered the message, not until it is processed.',
        'Brokers typically delete a message after delivery and assume small queues; databases keep data until deleted.',
        'Brokers push notifications on change; databases answer point-in-time queries and never tell you your result went stale.'
      ],
      blocks: [
        { t: 'p', x: 'A **message broker** runs as a server; producers write messages to it and consumers read from it. Because the broker holds the data, clients can disconnect or crash without losing messages, and the durability question (memory only, or disk and replication) is answered in one place.' },
        { t: 'p', x: 'Brokers usually allow unbounded queueing for slow consumers instead of dropping or blocking. That makes consumption *asynchronous*: when you publish, the broker only confirms it has buffered the message. Delivery happens later, often within milliseconds, but possibly much later if a backlog exists.' },
        { t: 'flow', q: true, cap: 'A broker decouples producers from consumers in time: the producer gets its ack as soon as the message is buffered',
          nodes: [
            { id: 'p1', label: 'Order service', col: 0, row: 0, color: 'teal', shape: 'round' },
            { id: 'p2', label: 'Payment service', col: 0, row: 1, color: 'teal', shape: 'round' },
            { id: 'b', label: 'Message broker', sub: 'acks once buffered', col: 1.3, row: 0.5, color: 'blue', shape: 'db' },
            { id: 'c1', label: 'Email worker', col: 2.6, row: 0, color: 'green' },
            { id: 'c2', label: 'Invoice worker', col: 2.6, row: 1, color: 'green' }
          ],
          edges: [
            { from: 'p1', to: 'b', label: 'send' }, { from: 'p2', to: 'b' },
            { from: 'b', to: 'c1', label: 'deliver later' }, { from: 'b', to: 'c2' }
          ] },
        { t: 'h', x: 'Brokers compared to databases' },
        { t: 'p', x: 'Some brokers even join two-phase commit (XA/JTA), which makes them look like databases. Yet the philosophy is different.' },
        { t: 'table', q: true, head: ['', 'Database', 'Traditional message broker'], rows: [
          ['Data lifetime', 'Kept until explicitly deleted', 'Deleted automatically once delivered and acknowledged'],
          ['Working set', 'Any size', 'Assumed small: short queues'],
          ['Finding data', 'Secondary indexes, arbitrary queries', 'Subscribe to topics matching a pattern'],
          ['Change over time', 'Result is a point-in-time snapshot; you must re-poll', 'Pushes a notification when new data appears']
        ] },
        { t: 'callout', kind: 'gotcha', x: 'Long queues hurt brokers. A slow consumer makes the queue grow, memory spills to disk, each message takes longer, throughput drops, and the queue grows faster. Alert on queue depth and consumer lag early.' },
        { t: 'callout', kind: 'example', x: 'A signup request enqueues “send welcome email” and returns immediately. Email workers pick the job up whenever they can; if the mail provider is slow, the queue absorbs the bump instead of the web request timing out.' },
        { t: 'callout', kind: 'real', x: 'This “traditional” style is standardised as JMS and AMQP and implemented by RabbitMQ, ActiveMQ, IBM MQ, Azure Service Bus, Amazon SQS and Google Cloud Pub/Sub.' }
      ]
    },
    {
      id: 'multiple-consumers-acks',
      title: 'Multiple consumers, acknowledgments and redelivery',
      tldr: 'Load balancing gives each message to one consumer in a group; fan-out gives it to all. Acks let a broker redeliver unprocessed messages, which can reorder messages and cause duplicates.',
      points: [
        '**Load balancing**: each message goes to *one* consumer, so consumers share the work (JMS shared subscription, AMQP many clients on one queue).',
        '**Fan-out**: each message goes to *all* consumers, like several batch jobs reading the same file (JMS topics, AMQP exchange bindings).',
        'Combine both: several consumer groups each get every message; inside a group only one node gets each message.',
        'Consumers **acknowledge** a message when done; no ack before disconnect or timeout means the broker redelivers it elsewhere.',
        'Load balancing plus redelivery silently reorders messages; use a queue per consumer if order matters.'
      ],
      blocks: [
        { t: 'p', x: 'When several consumers read the same topic, brokers support two patterns. They answer different questions: “how do we share the work?” and “how do we let several independent systems see everything?”.' },
        { t: 'flow', q: true, cap: 'Load balancing splits the stream among consumers; fan-out copies it to each',
          nodes: [
            { id: 'pa', label: 'Producer', col: 0, row: 0, color: 'teal', shape: 'round' },
            { id: 'qa', label: 'Queue', sub: 'm1 m2 m3 m4', col: 1, row: 0, color: 'blue', shape: 'db' },
            { id: 'a1', label: 'Consumer A', sub: 'gets m1, m3', col: 2, row: 0, color: 'green' },
            { id: 'a2', label: 'Consumer B', sub: 'gets m2, m4', col: 2, row: 1, color: 'green' },
            { id: 'pb', label: 'Producer', col: 0, row: 2.2, color: 'teal', shape: 'round' },
            { id: 'qb', label: 'Topic', sub: 'm1 m2 m3 m4', col: 1, row: 2.2, color: 'blue', shape: 'db' },
            { id: 'b1', label: 'Consumer X', sub: 'gets m1–m4', col: 2, row: 2.2, color: 'purple' },
            { id: 'b2', label: 'Consumer Y', sub: 'gets m1–m4', col: 2, row: 3.2, color: 'purple' }
          ],
          edges: [
            { from: 'pa', to: 'qa' }, { from: 'qa', to: 'a1' }, { from: 'qa', to: 'a2' },
            { from: 'pb', to: 'qb' }, { from: 'qb', to: 'b1' }, { from: 'qb', to: 'b2' }
          ],
          groups: [{ label: 'Load balancing: each message to ONE consumer', nodes: ['qa', 'a1', 'a2'], color: 'green' }, { label: 'Fan-out: each message to ALL consumers', nodes: ['qb', 'b1', 'b2'], color: 'purple' }] },
        { t: 'p', x: 'The two combine: two separate consumer *groups* may each subscribe to a topic, so each group collectively receives everything while inside a group only one node handles each message. Think “search indexer group” and “analytics group” each running three instances.' },
        { t: 'h', x: 'Acknowledgments and redelivery' },
        { t: 'p', x: 'Consumers can crash at any moment, possibly after receiving a message but before finishing it. So the broker keeps a message until the client explicitly **acknowledges** it. If the connection closes or times out without an ack, the broker assumes the message was not processed and delivers it again to another consumer.' },
        { t: 'seq', q: true, cap: 'Consumer 2 dies while handling m3; redelivery makes Consumer 1 see m4 before m3',
          actors: [{ name: 'Broker', color: 'blue' }, 'Consumer 1', 'Consumer 2'],
          steps: [
            { from: 'Broker', to: 'Consumer 2', label: 'deliver m3' },
            { from: 'Broker', to: 'Consumer 1', label: 'deliver m4' },
            { crash: 'Consumer 2' },
            { from: 'Consumer 1', to: 'Broker', label: 'ack m4', dashed: true },
            { note: 'No ack for m3 before the timeout', over: ['Broker', 'Consumer 2'], color: 'amber' },
            { from: 'Broker', to: 'Consumer 1', label: 'redeliver m3', color: 'amber' },
            { from: 'Consumer 1', to: 'Broker', label: 'ack m3', dashed: true },
            { note: 'Consumer 1 processed m4, then m3: order broken', over: ['Broker', 'Consumer 1'], color: 'red' }
          ] },
        { t: 'callout', kind: 'gotcha', x: 'The ack itself can be lost on the network even though the message *was* fully processed, so redelivery can cause a duplicate. Avoiding that needs an atomic commit or idempotent processing (see the fault-tolerance topics).' },
        { t: 'callout', kind: 'tip', x: 'Reordering matters only when messages have causal dependencies (“create order” must precede “cancel order”). For independent jobs, ignore it. If it matters, use one queue per consumer and give up load balancing, or move to partitioned logs.' },
        { t: 'callout', kind: 'real', x: 'RabbitMQ requeues unacked messages when a channel closes. Amazon SQS hides a received message for a *visibility timeout* and makes it visible to others again if you do not delete it in time.' }
      ]
    },
    {
      id: 'partitioned-logs',
      title: 'Partitioned logs (Kafka-style brokers)',
      tldr: 'A log-based broker appends messages to a durable, partitioned, append-only log. Each message gets an offset; consumers read sequentially and never delete anything, so storage and notification live in one system.',
      points: [
        'Traditional brokers delete on ack, so a new consumer sees no history and you cannot re-run a consumer. The log keeps everything.',
        'A **log** is an append-only sequence on disk: producers append to the end, consumers read in order and wait at the tail (like `tail -f`).',
        'To scale, split the topic into **partitions**, each its own log on possibly different machines.',
        'Each message in a partition gets a monotonically increasing **offset**; order is guaranteed *within* a partition, not across partitions.',
        'Kafka, Kinesis and DistributedLog work this way and reach millions of messages per second by partitioning and replicating.'
      ],
      blocks: [
        { t: 'p', x: 'AMQP/JMS-style brokers have a transient mindset: receiving a message is destructive, since the ack deletes it. A consumer added later sees only new messages, and you cannot rerun a consumer on old input the way you can rerun a batch job. Databases and filesystems take the opposite view and keep data until told otherwise.' },
        { t: 'p', x: 'A **log-based message broker** merges the two: the durable storage of a database with the low-latency notification of messaging. The trick is to use the oldest data structure in the book, the append-only log. A producer appends to the end; a consumer reads sequentially and, at the end, waits to be told that more has arrived.' },
        { t: 'p', x: 'One disk cannot carry high throughput, so the log is **partitioned** across machines. A **topic** is a group of partitions carrying the same kind of message. Each partition is an independent log, and the broker stamps each message with an increasing **offset**.' },
        { t: 'flow', q: true, cap: 'A topic with three partitions; a consumer group assigns whole partitions to consumers',
          nodes: [
            { id: 'pa', label: 'Producer A', col: 0, row: 0.5, color: 'teal', shape: 'round' },
            { id: 'pb', label: 'Producer B', col: 0, row: 1.5, color: 'teal', shape: 'round' },
            { id: 'p0', label: 'Partition 0', sub: 'offsets 0 1 2 3 …', col: 1.2, row: 0, color: 'blue', shape: 'db' },
            { id: 'p1', label: 'Partition 1', sub: 'offsets 0 1 2 …', col: 1.2, row: 1, color: 'blue', shape: 'db' },
            { id: 'p2', label: 'Partition 2', sub: 'offsets 0 1 2 3 4 …', col: 1.2, row: 2, color: 'blue', shape: 'db' },
            { id: 'c1', label: 'Consumer 1', sub: 'owns P0, P1', col: 2.6, row: 0.5, color: 'green' },
            { id: 'c2', label: 'Consumer 2', sub: 'owns P2', col: 2.6, row: 1.8, color: 'green' }
          ],
          edges: [
            { from: 'pa', to: 'p0', label: 'append' }, { from: 'pa', to: 'p1' }, { from: 'pb', to: 'p1' }, { from: 'pb', to: 'p2' },
            { from: 'p0', to: 'c1', label: 'read in order' }, { from: 'p1', to: 'c1' }, { from: 'p2', to: 'c2' }
          ],
          groups: [{ label: 'Topic “clicks”', nodes: ['p0', 'p1', 'p2'], color: 'blue' }] },
        { t: 'widget', name: 'partitioned-log', cap: 'Try: send keyed messages, add and crash consumers, then reset an offset to replay.', q: true },
        { t: 'callout', kind: 'key', q: true, x: 'Order exists only *within a partition*. The partition key (user_id, order_id) decides which events are ordered relative to each other: same key, same partition, same order.' },
        { t: 'callout', kind: 'example', x: 'Events for user-17 all hash to partition 1, so “added to cart” is always read before “checked out”. Events for user-42 may sit in partition 2, and nothing says whether user-42’s click came before or after user-17’s. That is usually fine.' },
        { t: 'callout', kind: 'real', x: 'Apache Kafka, Amazon Kinesis Streams, Redpanda and Twitter’s DistributedLog are log-based brokers. Google Cloud Pub/Sub is similar internally but exposes a JMS-style API. Every message is written to disk, yet partitioning across machines still gives millions of messages per second, with replication for fault tolerance.' },
        { t: 'callout', kind: 'interview', x: 'Choose the partition key from the entity whose events must stay ordered. Watch for a *hot key* (one celebrity user) overloading a single partition, and remember you can change the partition count later only with care, because it remaps keys.' }
      ]
    },
    {
      id: 'logs-vs-brokers',
      title: 'Logs vs traditional messaging, and consumer offsets',
      tldr: 'Logs give fan-out for free and load-balance by assigning whole partitions to consumers; progress is one offset per partition. The price: parallelism is capped by partition count and a slow message blocks its partition.',
      points: [
        'Reading a log is non-destructive, so any number of consumers (fan-out) can read it independently.',
        'Load balancing assigns whole **partitions** to consumers in a group, and each consumer reads its partitions sequentially.',
        'Limits: at most as many active consumers as partitions, and one slow message stalls everything behind it in that partition (head-of-line blocking).',
        'A consumer’s progress is just an **offset**; the broker records it periodically instead of tracking per-message acks, which boosts throughput.',
        'After a crash, another consumer resumes from the last committed offset; anything processed after that commit is processed *again*.'
      ],
      blocks: [
        { t: 'p', x: 'Because reading does not delete, fan-out is trivial: each consumer group simply keeps its own position. Load balancing works differently from AMQP: instead of handing out individual messages, the broker assigns whole partitions to the nodes of a consumer group, and each node then reads all messages of its partitions in order.' },
        { t: 'table', q: true, cap: 'Pick the style that fits the work', head: ['', 'AMQP / JMS style', 'Log-based (Kafka style)'], rows: [
          ['Unit of delivery', 'Individual message', 'Whole partition to one consumer'],
          ['Ack / progress', 'Per-message ack', 'One offset per partition'],
          ['After processing', 'Message deleted', 'Message stays until retention expires'],
          ['Ordering', '⚠ Lost under load balancing + redelivery', '✓ Kept within a partition'],
          ['Max consumers in group', 'Any number', '⚠ At most the number of partitions'],
          ['Slow message', 'Others are served by other consumers', '✗ Blocks its partition (head-of-line)'],
          ['Replay / new consumer sees history', '✗ No', '✓ Yes (within retention)'],
          ['Best for', 'Expensive, independent jobs; order irrelevant', 'High throughput, fast messages, order matters']
        ] },
        { t: 'h', x: 'Consumer offsets' },
        { t: 'p', x: 'Consuming one partition sequentially makes progress trivial to describe: everything below the consumer’s current offset has been processed, everything above has not. The broker therefore stores only a periodic offset per consumer group and partition instead of tracking every message, and can batch and pipeline the rest.' },
        { t: 'p', x: 'This is the same idea as the log sequence number in single-leader replication: the broker behaves like a leader and the consumer like a follower that can reconnect and resume where it stopped without skipping or repeating writes.' },
        { t: 'seq', q: true, cap: 'Offsets are committed periodically, so a crash causes some messages to be processed twice',
          actors: ['Consumer A', 'Consumer B', { name: 'Partition P0', color: 'blue' }, { name: 'Offset store', color: 'purple' }],
          steps: [
            { from: 'Consumer A', to: 'Partition P0', label: 'poll from offset 7' },
            { from: 'Partition P0', to: 'Consumer A', label: 'messages 7, 8, 9', dashed: true },
            { from: 'Consumer A', to: 'Offset store', label: 'commit offset 9 (7, 8 done)' },
            { from: 'Consumer A', to: 'Consumer A', label: 'process 9 and 10' },
            { crash: 'Consumer A' },
            { sep: 'group rebalances' },
            { from: 'Consumer B', to: 'Offset store', label: 'where was P0?' },
            { from: 'Offset store', to: 'Consumer B', label: 'offset 9', dashed: true },
            { from: 'Consumer B', to: 'Partition P0', label: 'poll from offset 9' },
            { note: 'Messages 9 and 10 are processed a second time', over: ['Partition P0', 'Consumer B'], color: 'amber' }
          ] },
        { t: 'callout', kind: 'gotcha', x: 'Where you commit decides the guarantee. Commit *after* processing and a crash gives duplicates (at-least-once). Commit *before* and a crash loses messages (at-most-once). Making duplicates harmless is the fix, covered under idempotence.' },
        { t: 'details', title: 'Go deeper: why not split a partition between consumers?', blocks: [
          { t: 'p', x: 'You could let two consumers read the same partition and have one handle even offsets and the other odd offsets, or fan messages out to a thread pool. Both complicate offset management and ordering. The usual advice is single-threaded processing per partition and, when you need more parallelism, more partitions.' }
        ] },
        { t: 'callout', kind: 'interview', x: '“Queue or log?” If each job is expensive, independent and any worker may take it (resize this image), use a queue such as SQS or RabbitMQ. If you need high throughput, ordering per key, several independent consumers or the ability to replay, use a log such as Kafka.' }
      ]
    },
    {
      id: 'retention-lag-replay',
      title: 'Disk space, slow consumers and replaying old messages',
      tldr: 'A log is a big on-disk ring buffer: old segments get deleted, so a consumer that lags past retention loses messages. Lag is easy to monitor and harms only that consumer, and because offsets are the consumer’s, you can rewind and replay.',
      points: [
        'The log is split into **segments**; old ones are deleted or archived, so it behaves like a large circular buffer.',
        'Retention is long: filling a 6 TB disk at full 150 MB/s write speed takes about 11 hours, and real workloads typically give days or weeks.',
        'Throughput stays roughly constant regardless of retention, because every message is written to disk anyway.',
        'A consumer that falls behind retention misses messages, but it cannot hurt producers or other consumers; monitor lag and alert.',
        'Consuming is read-only; the only side effect is the offset moving, so you can start a copy of a consumer from an older offset to reprocess.'
      ],
      blocks: [
        { t: 'p', x: 'If you only ever append, you eventually run out of disk. So the log is divided into **segments**, and from time to time old ones are deleted or moved to archive storage. A consumer that is so slow that its offset points into a deleted segment simply misses those messages.' },
        { t: 'p', x: 'Of the three options from the messaging-systems topic (drop, buffer, backpressure), a log is *buffering with a large but fixed-size buffer*. Because that buffer lives on disk, it can be huge.' },
        { t: 'table', q: true, cap: 'How long a 6 TB disk holds data at different write rates (the book’s 150 MB/s example)', head: ['Disk write rate', 'Time until the oldest data is overwritten'], rows: [
          ['150 MB/s (disk fully busy)', '✗ about 11 hours'],
          ['15 MB/s (10% of bandwidth)', '⚠ about 4.6 days'],
          ['1.5 MB/s (1% of bandwidth)', '✓ about 46 days']
        ] },
        { t: 'flow', q: true, cap: 'The healthy consumer is near the head; the lagging one points into a deleted segment and has missed data',
          nodes: [
            { id: 's1', label: 'Segment 1', sub: 'deleted', col: 0, row: 1, color: 'red', shape: 'db', dashed: true },
            { id: 's2', label: 'Segment 2', sub: 'retained', col: 1, row: 1, color: 'blue', shape: 'db' },
            { id: 's3', label: 'Segment 3', sub: 'retained', col: 2, row: 1, color: 'blue', shape: 'db' },
            { id: 's4', label: 'Segment 4', sub: 'active head', col: 3, row: 1, color: 'green', shape: 'db' },
            { id: 'slow', label: 'Lagging consumer', sub: 'offset in segment 1', col: 0, row: 0, color: 'red' },
            { id: 'fast', label: 'Healthy consumer', sub: 'lag: a few messages', col: 3, row: 0, color: 'green' },
            { id: 'pr', label: 'Producers', sub: 'append at the head', col: 3, row: 2, color: 'teal', shape: 'round' }
          ],
          edges: [
            { from: 'slow', to: 's1', label: 'offset gone', color: 'red' },
            { from: 'fast', to: 's4', label: 'reads the tail', color: 'green' },
            { from: 'pr', to: 's4', label: 'append' }
          ] },
        { t: 'p', x: 'Throughput stays roughly flat whatever retention you pick. Systems that keep messages in memory and only spill to disk when queues grow are fast with short queues and much slower with long ones; a log writes everything to disk sequentially from the start.' },
        { t: 'h', x: 'When consumers cannot keep up' },
        { t: 'p', x: 'Falling behind is an *operational* problem, not a correctness disaster. Because the buffer is large, you can alert when a consumer’s lag grows, fix it, and let it catch up before it hits the end of retention. If it does lose messages, only that consumer is affected; other consumers and producers carry on. Dead consumers cost nothing except a stored offset, whereas abandoned queues in a traditional broker keep accumulating messages and eating memory.' },
        { t: 'callout', kind: 'tip', x: 'Experiment on production data safely: start a new consumer group on the live topic for debugging or testing. Reading cannot disrupt other consumers.' },
        { t: 'h', x: 'Replaying old messages' },
        { t: 'p', x: 'In AMQP/JMS brokers processing is destructive. In a log it is like reading a file: the only side effect is that the consumer’s offset moves forward, and that offset is under the consumer’s control. Start a copy of the consumer from yesterday’s offset, write its output elsewhere, and you have reprocessed a day of messages. Vary the code and repeat as often as you like.' },
        { t: 'code', lang: 'bash', cap: 'Rewind a Kafka consumer group (the group must be stopped first)', x: 'kafka-consumer-groups.sh --bootstrap-server broker:9092 \\\n  --group search-indexer --topic clicks \\\n  --reset-offsets --to-datetime 2024-05-01T00:00:00.000 --execute' },
        { t: 'callout', kind: 'gotcha', x: 'If a consumer asks for an offset that retention already deleted (or has no committed offset), the client’s reset policy decides what happens: `earliest`, `latest` or an error. `latest` silently skips the gap, so know which one you configured.' },
        { t: 'callout', kind: 'interview', x: '“How do you recover from a bug in the consumer?” Fix the code, deploy it as a new consumer group (or rewind the offset), and replay from the log. This is why the log is called the system of record and everything else is derived.' }
      ]
    },
    {
      id: 'keeping-systems-in-sync',
      title: 'Keeping systems in sync: the dual-write problem',
      tldr: 'Apps keep the same data in a database, cache, search index and warehouse. Writing to each from application code (dual writes) races and half-fails, leaving systems permanently inconsistent without any error.',
      points: [
        'Most non-trivial apps combine an OLTP database, a cache, a search index and a warehouse; each holds its own copy of the data.',
        'Periodic full dumps (ETL batch) are slow; **dual writes** (app writes to each system) are fast but unsafe.',
        '**Race**: two clients write A and B; the database sees A then B but the index sees B then A, so they disagree forever.',
        '**Partial failure**: one write succeeds and the other fails; making both atomic needs an expensive atomic commit.',
        'Root cause: no single leader decides the order. Make the database the leader and the other systems its followers.'
      ],
      blocks: [
        { t: 'p', x: 'No single system serves all needs, so real apps combine several: a database for requests, a cache for hot reads, a search index for text queries, a warehouse for analytics. Each stores the same facts in its own shape, and when something changes in the database the other copies must change too.' },
        { t: 'p', x: 'Warehouses are traditionally fed by batch ETL, which is too slow for a cache or search index. The tempting shortcut is **dual writes**: the application writes the database, then updates the search index, then invalidates the cache. It looks simple and it breaks in two ways.' },
        { t: 'seq', q: true, cap: 'Dual-write race: interleaved requests leave the database at B and the search index at A',
          actors: ['Client 1', 'Client 2', { name: 'Database', color: 'blue' }, { name: 'Search index', color: 'purple' }],
          steps: [
            { from: 'Client 1', to: 'Database', label: 'set X = A' },
            { from: 'Client 2', to: 'Database', label: 'set X = B' },
            { from: 'Client 2', to: 'Search index', label: 'set X = B' },
            { from: 'Client 1', to: 'Search index', label: 'set X = A (delayed)', slow: true },
            { note: 'DB ends at B, index ends at A. No error was raised.', over: ['Database', 'Search index'], color: 'red' }
          ] },
        { t: 'cards', q: true, items: [
          { title: '1. Race condition', x: 'Writes to two systems arrive in different orders, so one value silently overwrites the other in each. Unless you track versions you will not even notice.' },
          { title: '2. Partial failure', x: 'The DB write succeeds and the index write fails (or vice versa). Guaranteeing both-or-neither is the atomic commit problem, which is costly.' }
        ] },
        { t: 'p', x: 'With a single replicated database and one leader, the leader fixes the order of writes and every follower applies the same order (state machine replication). In the dual-write picture there is no such thing: the database has a leader, the search index has a leader, and neither follows the other, which is a multi-leader setup with conflicts.' },
        { t: 'callout', kind: 'example', x: 'Two admins edit the same product title within a second. The database ends with admin 2’s title, but Elasticsearch ends with admin 1’s. Search results show a stale title until someone edits the product again, and no log line ever complains.' },
        { t: 'callout', kind: 'key', q: true, x: 'Fix: make *one* system the leader (usually the database) and turn everything else into a follower of its ordered change log. That is change data capture, the next topic.' },
        { t: 'callout', kind: 'interview', x: 'Never dual-write in a design. Write once to the system of record and derive the rest: CDC from the database log, or the *transactional outbox* pattern (insert the event into an outbox table in the same DB transaction and have a relay publish it).' }
      ]
    },
    {
      id: 'change-data-capture',
      title: 'Change data capture (CDC)',
      tldr: 'CDC observes every change committed to a database and publishes it, in order, as a stream. Derived systems consume that stream as followers, so they stay in sync without dual writes.',
      points: [
        'Replication logs were long treated as an internal detail; **CDC** exposes them as a stream of change events.',
        'The database is the leader; search index, cache and warehouse are followers applying changes in the same order.',
        'A log-based broker carries the changes because it keeps ordering (avoiding reorder under redelivery).',
        'Implement via log parsing (binlog, WAL; robust) or triggers (fragile, slower). Debezium, Maxwell, Databus and GoldenGate do this.',
        'CDC is usually asynchronous, so all replication-lag issues apply: derived views are slightly behind.'
      ],
      blocks: [
        { t: 'p', x: 'Databases have always written a replication log, but clients were meant to use the query language, not parse the log. For decades there was no documented way to get “everything that changed”. **Change data capture** fixes that: observe all writes to a database and extract them in a form that other systems can replay, ideally as a stream, right when they happen.' },
        { t: 'flow', q: true, cap: 'The database is the single leader; every derived system consumes its change stream in the same order',
          nodes: [
            { id: 'app', label: 'Application', sub: 'writes only to the DB', col: 0, row: 1, color: 'teal', shape: 'round' },
            { id: 'db', label: 'Database', sub: 'system of record', col: 1.25, row: 1, color: 'blue', shape: 'db' },
            { id: 'log', label: 'Change stream', sub: 'log-based broker', col: 2.5, row: 1, color: 'amber', shape: 'db' },
            { id: 'se', label: 'Search index', col: 3.75, row: 0, color: 'purple', shape: 'db' },
            { id: 'ca', label: 'Cache', col: 3.75, row: 1, color: 'purple', shape: 'db' },
            { id: 'dw', label: 'Data warehouse', col: 3.75, row: 2, color: 'purple', shape: 'db' }
          ],
          edges: [
            { from: 'app', to: 'db', label: 'writes' }, { from: 'db', to: 'log', label: 'CDC' },
            { from: 'log', to: 'se' }, { from: 'log', to: 'ca', label: 'same order' }, { from: 'log', to: 'dw' }
          ] },
        { t: 'seq', q: true, cap: 'A CDC pipeline end to end: asynchronous, ordered, and the app never knows it exists',
          actors: ['App', { name: 'Database', color: 'blue' }, 'CDC tool', { name: 'Kafka', color: 'amber' }, { name: 'Search index', color: 'purple' }],
          steps: [
            { from: 'App', to: 'Database', label: 'UPDATE product' },
            { from: 'Database', to: 'Database', label: 'append to log' },
            { from: 'Database', to: 'App', label: 'commit ok', dashed: true, color: 'green' },
            { from: 'CDC tool', to: 'Database', label: 'tail the log' },
            { from: 'CDC tool', to: 'Kafka', label: 'publish change' },
            { from: 'Kafka', to: 'Search index', label: 'consume in order' },
            { from: 'Search index', to: 'Search index', label: 'upsert' },
            { note: 'DB commit never waits for the index: small lag, but a slow consumer cannot hurt the DB', over: ['Database', 'Search index'], color: 'amber' }
          ] },
        { t: 'h', x: 'How to implement it' },
        { t: 'table', head: ['Approach', 'How', 'Verdict'], rows: [
          ['Triggers', 'Register triggers that write each change into a changelog table', '⚠ Fragile and adds overhead to every write'],
          ['Parse the replication log', 'Read the MySQL binlog, PostgreSQL WAL (logical decoding), MongoDB oplog', '✓ Robust and faithful to commit order; ⚠ schema changes need care']
        ] },
        { t: 'callout', kind: 'real', x: 'Debezium (MySQL, PostgreSQL, MongoDB, SQL Server, Oracle) and Maxwell (MySQL) read the log into Kafka; Oracle GoldenGate does the same for Oracle. LinkedIn’s Databus, Facebook’s Wormhole and Yahoo’s Sherpa did it at large scale. Many managed databases now offer streams natively, for example DynamoDB Streams.' },
        { t: 'callout', kind: 'warn', x: 'CDC is asynchronous, so everything from “problems with replication lag” applies: a user can write, then read from a derived view that has not caught up yet. Design reads that must be fresh to hit the database itself.' },
        { t: 'callout', kind: 'interview', x: '“Keep Elasticsearch in sync with Postgres”: Debezium to Kafka to an Elasticsearch sink. Use the primary key as the document id so replays are harmless upserts, take an initial snapshot to bootstrap, and expect seconds of lag.' }
      ]
    },
    {
      id: 'cdc-snapshots-compaction',
      title: 'CDC: initial snapshots, log compaction and change-stream APIs',
      tldr: 'A new derived system needs the full state, not just recent changes: take a consistent snapshot tied to a log offset, or keep a log-compacted topic that retains the latest value per key so you can replay from offset 0.',
      points: [
        'Keeping all changes forever is usually too big and slow to replay, so the log is truncated.',
        'A new index then needs a **consistent snapshot** that corresponds to a known log offset, after which it applies changes from that offset.',
        '**Log compaction** keeps only the most recent record per key; tombstones (null values) delete keys.',
        'A compacted topic holds a full copy of the data, so new consumers start from offset 0 with no new snapshot; size depends on live keys, not on write count.',
        'More databases now offer change streams as a first-class API instead of reverse-engineered CDC.'
      ],
      blocks: [
        { t: 'h', x: 'Initial snapshot' },
        { t: 'p', x: 'Replaying every change since day one rebuilds a database, but that history is normally too large to keep and too slow to replay. A new full-text index, however, needs *all* items, not just recently changed ones. So you start from a consistent snapshot of the source database, and that snapshot must correspond to an exact position in the change log. Then you apply changes from that position onward, losing nothing and applying nothing twice. Some CDC tools do this for you; others leave it manual.' },
        { t: 'h', x: 'Log compaction' },
        { t: 'p', x: 'Snapshots are a hassle each time you add a derived system. **Log compaction** removes the need: in the background the broker looks for records with the same key, throws away older ones and keeps only the latest. A deleted key is marked with a *tombstone* (a null value) and eventually disappears.' },
        { t: 'code', lang: 'text', q: true, cap: 'Compaction keeps the latest value per key (k2 was deleted by a tombstone). Disk use depends on the number of live keys, not the number of writes.', x: 'Before:  (k1,v1) (k2,v1) (k1,v2) (k3,v1) (k2,null) (k1,v3)\nAfter:   (k3,v1)  (k1,v3)' },
        { t: 'p', x: 'This works when every change event carries a primary key and replaces the previous value for it. Then a consumer starting at offset 0 of the compacted topic reads the latest value of every key and ends up with a full copy of the database, with no separate snapshot of the source. Kafka supports this and so lets a broker be durable storage, not just transient messaging.' },
        { t: 'compare', left: { title: 'Snapshot + offset', points: ['+ Works with any log retention', '- Extra snapshot process per new consumer', '- Must align snapshot with a log position'] },
          right: { title: 'Compacted topic', points: ['+ Replay from offset 0, nothing else', '+ Disk use bounded by live data', '- Only works when each event is a full replacement per key'] } },
        { t: 'h', x: 'API support for change streams' },
        { t: 'p', x: 'Instead of reverse-engineering the log, newer databases expose changes as a first-class interface: RethinkDB changefeeds, Firebase and CouchDB change feeds, MongoDB change streams, DynamoDB Streams, and Meteor tailing the Mongo oplog to update UIs. VoltDB represents an output stream as a write-only table whose committed rows are exported in commit order. Kafka Connect is an effort to plug many databases’ CDC into Kafka.' },
        { t: 'callout', kind: 'tip', x: 'Once changes sit in Kafka they feed *both* simple sinks (search index, cache) and stream processors (joins, aggregates), so one CDC pipeline serves many consumers.' }
      ]
    },
    {
      id: 'event-sourcing',
      title: 'Event sourcing',
      tldr: 'Event sourcing makes immutable, application-level events the source of truth and derives current state by replaying them. CDC extracts low-level changes from a mutable DB; event sourcing builds the app on the events.',
      points: [
        'Like CDC it stores changes as a log, but at the *application* level: “student cancelled enrollment”, not “row deleted”.',
        'Events are append-only; updates and deletes are discouraged or forbidden.',
        'Current state (cart contents, balance) is derived by a deterministic function over the event log, with snapshots as a pure speed-up.',
        'Log compaction does not work like in CDC: later events do not overwrite earlier ones, so you need the full history.',
        'A **command** is a request that may be rejected; once validated and accepted it becomes an immutable **event** (a fact).'
      ],
      blocks: [
        { t: 'p', x: 'Event sourcing comes from domain-driven design. It shares CDC’s idea of storing all changes as a log, but applies it at a different level of abstraction, with different guarantees.' },
        { t: 'compare', q: true, left: { title: 'Change data capture', sub: 'database-centric', points: ['App uses the DB mutably: updates and deletes', 'Log is extracted from the DB internals', 'Low-level: “this row changed”', 'App does not know CDC exists', '+ Log compaction works (full new value per key)'] },
          right: { title: 'Event sourcing', sub: 'application-centric', points: ['App writes immutable events to an append-only store', 'Events are designed by the app, on purpose', 'High-level: “seat reserved by customer 7”', 'App is built around the events', '- Compaction does not work: need all history'] } },
        { t: 'callout', kind: 'example', x: 'Event: “student cancelled their course enrollment” records one clear intent. The side effects (delete a row from enrollments, add a reason to the feedback table) hard-code assumptions about future use. When a new feature, “offer the place to the next person on the waiting list”, arrives, you just chain it off the existing event.' },
        { t: 'h', x: 'Deriving current state from the log' },
        { t: 'p', x: 'Users want the current cart, not a list of everything they ever did to it. So an event-sourced app reads the log and folds it into state. The function may do anything, but it must be *deterministic*, so replaying gives the same state. Snapshots of the derived state avoid replaying from the very beginning, but they are only an optimisation: the log remains the truth.' },
        { t: 'code', lang: 'js', q: true, cap: 'State is a fold over events', x: "const cart = events.reduce((state, e) => {\n  switch (e.type) {\n    case 'ItemAdded':\n      return { ...state, [e.sku]: (state[e.sku] || 0) + 1 };\n    case 'ItemRemoved': {\n      const { [e.sku]: _gone, ...rest } = state;\n      return rest;\n    }\n    default: return state;\n  }\n}, {});" },
        { t: 'h', x: 'Commands vs events' },
        { t: 'p', x: 'Event sourcing is careful to separate the two. A user request arrives as a **command**, which can still fail (the username is taken, the seat is sold). The application validates it first; only if accepted does it become an **event**, durable and immutable. At that moment it is a *fact*. If the customer cancels the reservation later, that is a new event, not an edit of the old one.' },
        { t: 'flow', q: true, cap: 'Validate commands before they become facts; consumers of the log cannot reject an event',
          nodes: [
            { id: 'cmd', label: 'Command', sub: '“reserve seat 12A”', col: 0, row: 0.5, color: 'amber', shape: 'round' },
            { id: 'val', label: 'Validate', sub: 'seat free? (sync)', col: 1.25, row: 0.5, color: 'blue' },
            { id: 'ev', label: 'Event log', sub: 'SeatReserved(12A)', col: 2.5, row: 0.5, color: 'green', shape: 'db' },
            { id: 'rej', label: 'Rejected', sub: 'nothing is stored', col: 1.25, row: 1.7, color: 'red', shape: 'round' },
            { id: 'cons', label: 'Consumers', sub: 'views, emails…', col: 3.75, row: 0.5, color: 'purple' }
          ],
          edges: [
            { from: 'cmd', to: 'val' }, { from: 'val', to: 'ev', label: 'accepted', color: 'green' },
            { from: 'val', to: 'rej', label: 'invalid', color: 'red' }, { from: 'ev', to: 'cons', label: 'facts only' }
          ] },
        { t: 'p', x: 'Since consumers cannot reject an event, validation must happen *synchronously before* the event is written, for example in a serializable transaction that checks and appends atomically. Alternatively, split the request into two events: a tentative reservation, then a confirmation once an asynchronous check passes.' },
        { t: 'callout', kind: 'warn', x: 'Events live forever, so their schema must evolve gracefully (add optional fields, version event types). A sloppy event design becomes a permanent tax, because you cannot edit history.' },
        { t: 'callout', kind: 'real', x: 'EventStoreDB is built for this, Akka Persistence and Axon are frameworks for it, and a plain relational table or a Kafka topic also works. Accounting ledgers are the oldest example of the pattern.' }
      ]
    },
    {
      id: 'state-streams-immutability',
      title: 'State, streams and immutability: advantages and CQRS',
      tldr: 'Mutable state and an append-only log of immutable events are two sides of one coin: state is the integral of the event stream; the stream is the derivative of state. Treat the log as truth and derive many read-optimised views (CQRS).',
      points: [
        'Whatever state you have is the result of events that changed it: seats left, balance, a response-time graph.',
        'Pat Helland’s framing: the log is the truth; the database is a cache of its latest values.',
        'Immutable logs give **auditability** (accountants add corrections, never erase), easy recovery from bad code, and richer information (cart add then remove).',
        'From one log you can derive several read views: search, key-value, analytics; add a new one by replaying from the start.',
        '**CQRS**: write in a shape that is simple to append, read in shapes that are fast to query; denormalise freely.'
      ],
      blocks: [
        { t: 'p', x: 'Databases store *current state*, optimised for reads, and state is meant to change. That seems to contradict immutability, but it does not: every state is the result of an event sequence. Available seats come from reservations, an account balance from credits and debits, a latency graph from individual request times. The log of all changes (the *changelog*) is the evolution of state over time.' },
        { t: 'flow', q: true, cap: 'State is what you get by integrating the event stream over time; the change stream is the derivative of state',
          nodes: [
            { id: 'ev', label: 'Event stream', sub: 'immutable, append-only', col: 0, row: 0.5, color: 'amber', shape: 'round' },
            { id: 'st', label: 'Application state', sub: 'mutable, read-optimised', col: 2, row: 0.5, color: 'blue', shape: 'db' }
          ],
          edges: [
            { from: 'ev', to: 'st', label: 'integrate\n(apply events)', curve: -26 },
            { from: 'st', to: 'ev', label: 'differentiate\n(capture changes)', curve: -26 }
          ] },
        { t: 'callout', kind: 'key', q: true, x: 'Pat Helland’s way of putting it: the *log is the truth*, and the database is just a cache of the latest value of each record. Log compaction is the bridge between the two: it keeps exactly that latest-value subset.' },
        { t: 'h', x: 'Advantages of immutable events' },
        { t: 'cards', items: [
          { title: 'Auditability', x: 'Accountants never erase a ledger line; they add a compensating transaction, and the wrong entry stays for audit. Software benefits the same way.' },
          { title: 'Recovery from bugs', x: 'If buggy code *overwrites* data, recovery is hard. With an append-only log you can see what happened, fix the code and recompute the state.' },
          { title: 'More information', x: 'Add-to-cart then remove-from-cart cancels out for fulfilment, but analytics learns that the customer considered the item. A DB that deletes the row loses that.' }
        ] },
        { t: 'h', x: 'Deriving several views from the same log (CQRS)' },
        { t: 'p', x: 'Separating mutable state from the log means you can derive *several* read representations from it, like multiple consumers of one stream. Introducing a new feature? Build a new view from the log, run it next to the old one, and retire the old one later. That is easier than a risky in-place schema migration.' },
        { t: 'flow', q: true, cap: 'CQRS: one write-optimised log, many read-optimised views, each rebuildable by replay',
          nodes: [
            { id: 'cmd', label: 'Writes', sub: 'commands → events', col: 0, row: 1, color: 'teal', shape: 'round' },
            { id: 'log', label: 'Event log', sub: 'source of truth', col: 1.25, row: 1, color: 'green', shape: 'db' },
            { id: 'v1', label: 'Search index', col: 2.5, row: 0, color: 'purple', shape: 'db' },
            { id: 'v2', label: 'Key-value view', sub: 'denormalised', col: 2.5, row: 1, color: 'purple', shape: 'db' },
            { id: 'v3', label: 'Analytics store', col: 2.5, row: 2, color: 'purple', shape: 'db' },
            { id: 'q', label: 'Reads', sub: 'queries', col: 3.75, row: 1, color: 'teal', shape: 'round' }
          ],
          edges: [
            { from: 'cmd', to: 'log', label: 'append' },
            { from: 'log', to: 'v1' }, { from: 'log', to: 'v2', label: 'project' }, { from: 'log', to: 'v3' },
            { from: 'v1', to: 'q' }, { from: 'v2', to: 'q' }, { from: 'v3', to: 'q' }
          ] },
        { t: 'p', x: 'Much of schema design (normalisation, indexes, storage engines) exists to serve specific query patterns. The classic assumption that data must be written in the same form it will be read is a fallacy. With an explicit translation step you can denormalise read views as much as you like, since the log keeps them consistent. This idea is **CQRS** (command query responsibility segregation).' },
        { t: 'callout', kind: 'example', x: 'Twitter’s home timelines are exactly this: a heavily denormalised per-user cache (your tweet is copied into every follower’s timeline) kept in sync by a fan-out service from the stream of tweets and follows.' },
        { t: 'callout', kind: 'real', x: 'Druid ingests straight from Kafka, Kafka Connect sinks export a topic to databases and indexes, and Pistachio used Kafka as its commit log. Many search servers could take input from a log the same way.' }
      ]
    },
    {
      id: 'immutability-concurrency-limits',
      title: 'Concurrency control and the limits of immutability',
      tldr: 'Async log consumers mean you may not read your own write yet, but events make writes single atomic appends and per-partition consumers need no locks. Immutable history can bloat, and legal deletion forces real erasure.',
      points: [
        'Biggest cost: derived views are asynchronous, so a user may write and then read a view that has not seen it yet (read-your-writes).',
        'Fix: update the view synchronously in one transaction (same store or distributed transaction), or wait until your own event is applied.',
        'Benefit: if each event fully describes one user action, one atomic append replaces a multi-object transaction.',
        'If log and state share a partitioning, a single-threaded consumer per partition needs no concurrency control: the log defines the order.',
        'Limits: high-churn data makes history huge, and privacy laws can require truly deleting data, which is hard with immutable copies and backups.'
      ],
      blocks: [
        { t: 'compare', q: true, left: { title: 'What it costs', points: ['- Async consumers: user writes, reads the view, and does not see the write yet', '- Fixing it synchronously needs a transaction across the log and view (same storage, or distributed)', '- Alternative: total-order-broadcast tricks, such as waiting until your own event shows up in the view'] },
          right: { title: 'What it simplifies', points: ['+ One self-contained event = one write in one place = easy to make atomic (no multi-object transaction)', '+ Same partitioning for log and state: single-threaded consumer per partition, no locks', '+ The log fixes a serial order per partition, removing concurrency nondeterminism'] } },
        { t: 'p', x: 'Much of the need for multi-object transactions comes from one user action touching several places. In an event-sourced design you shape the event as a complete description of the action; then the action is a single append. If an event touches several state partitions you need extra machinery, which the next chapter covers.' },
        { t: 'h', x: 'Limitations of immutability' },
        { t: 'p', x: 'Plenty of systems rely on immutability without being event-sourced: MVCC databases keep old row versions for snapshots, and Git, Mercurial and Fossil keep immutable history. But how long can you keep every change? It depends on churn.' },
        { t: 'table', q: true, head: ['Workload', 'Immutable history is…'], rows: [
          ['Mostly appends (clicks, payments, sensor data, ledgers)', '✓ Cheap and natural'],
          ['High update/delete rate on a small dataset', '✗ History dwarfs live data; fragmentation; compaction and GC become critical'],
          ['Personal data with deletion duties (GDPR, account closure, leaks)', '⚠ Appending “deleted” is not enough; you must rewrite history']
        ] },
        { t: 'p', x: 'Appending an event that says “forget the earlier data” is not what a regulator wants; you actually have to rewrite history. Datomic calls this *excision* and Fossil calls it *shunning*. Real deletion is surprisingly hard, since SSDs and filesystems write elsewhere instead of overwriting, and backups are deliberately immutable. Think of it as making data harder to retrieve rather than impossible.' },
        { t: 'callout', kind: 'tip', x: 'A practical trick for personal data is *crypto-shredding*: encrypt each user’s fields with their own key stored elsewhere and delete the key on request. The immutable log stays, but the data in it becomes unreadable.' },
        { t: 'callout', kind: 'interview', x: 'When proposing event sourcing, volunteer its downsides before being asked: eventually consistent read models, schema evolution of old events, and handling data deletion requests.' }
      ]
    },
    {
      id: 'uses-of-stream-processing',
      title: 'Uses of stream processing',
      tldr: 'A stream can be stored, shown to a human, or transformed into another stream (the focus). Typical jobs are pattern matching (CEP), windowed analytics, maintaining materialized views, and searching streams with stored queries.',
      points: [
        'Three things to do with a stream: write it to a store, push it to humans (alerts, dashboards), or process it into other streams.',
        'A stream job reads input read-only and writes output append-only: like Unix pipes and MapReduce, but never-ending.',
        '**CEP** looks for event patterns using stored queries; **analytics** computes rates and rolling stats over windows.',
        '**Materialized view maintenance** keeps caches, indexes and app state current and needs the *whole* history, not a short window.',
        'Actors and RPC also pass messages, but they are for concurrency, not data management.'
      ],
      blocks: [
        { t: 'p', x: 'Stream processing began with monitoring: fraud detection (card used in an unusual pattern), trading rules, factory machines, security alarms. Over time its uses widened. A piece of code that consumes streams and emits others is called an **operator** or **job**. Partitioning and parallelism work as in MapReduce, but one thing differs: a stream never ends, so you cannot sort it and cannot simply restart a crashed job from the beginning.' },
        { t: 'table', q: true, cap: 'Five uses of stream processing', head: ['Use', 'Question it answers', 'Needs', 'Examples'], rows: [
          ['Complex event processing', 'Has this *pattern* of events occurred? (card used in two countries within an hour)', 'State machine per pattern; stored queries', 'Esper, Flink CEP'],
          ['Stream analytics', 'How is a metric behaving? (rate, rolling average, p99 over 5 min)', 'Time windows; sometimes approximations', 'Flink, Kafka Streams, Spark Streaming, Storm, Samza'],
          ['Materialized views', 'Keep a cache, index or warehouse equal to a query over the data', 'All history (no short window)', 'Kafka Streams, Samza, Flink'],
          ['Search on streams', 'Which of my saved searches does this item match?', 'Stored queries, items run past them', 'Elasticsearch percolator, Luwak'],
          ['Message passing / RPC', 'Coordinate communicating components (actors)', 'Not really data management', 'Akka, Erlang actors, Storm DRPC']
        ] },
        { t: 'callout', kind: 'key', q: true, title: 'Roles reversed', x: 'In a database, data is stored and queries are transient. In CEP and stream search, *queries are stored* and the events are transient: they flow past the queries looking for a match.' },
        { t: 'h', x: 'Complex event processing' },
        { t: 'p', x: 'CEP, developed in the 1990s, is like a regular expression for events: you describe a pattern (often in a SQL-like language or GUI), the engine keeps a state machine, and when it matches it emits a *complex event*. Distributed processors such as Samza are also gaining SQL support.' },
        { t: 'h', x: 'Stream analytics' },
        { t: 'p', x: 'Analytics cares about aggregates over a window: events per second, rolling average, comparison with last week at this hour. To save memory, such systems sometimes use probabilistic structures: Bloom filters for set membership, HyperLogLog for distinct counts, percentile sketches. That makes some people think streaming is inherently approximate, but it is not; approximation is merely an optimisation.' },
        { t: 'h', x: 'Materialized views and search' },
        { t: 'p', x: 'Everything in the CDC and event-sourcing topics is view maintenance: derive an alternative representation and update it as the base data changes. Unlike analytics, the window stretches back to the beginning of time, which clashes with frameworks designed for short windows. Samza and Kafka Streams support it using Kafka’s compaction. Search is similar: media monitoring and “notify me when a matching listing appears” store queries and test each new document against them, indexing the queries when there are many.' },
        { t: 'h', x: 'Message passing and RPC' },
        { t: 'compare', left: { title: 'Actor frameworks / RPC', points: ['Manage concurrency and distribution of modules', 'Communication is ephemeral and one-to-one', 'Any topology, even request/response cycles', 'Often no delivery guarantee on crash'] },
          right: { title: 'Stream processors', points: ['A data management technique', 'Durable logs, many subscribers', 'Acyclic pipelines; each stream derives from defined inputs', 'Fault tolerance is part of the framework'] } },
        { t: 'callout', kind: 'real', x: 'Open source: Flink, Kafka Streams, Spark Structured Streaming, Samza, Storm. Hosted: Google Cloud Dataflow, Azure Stream Analytics, Amazon Kinesis Data Analytics.' }
      ]
    },
    {
      id: 'reasoning-about-time',
      title: 'Reasoning about time: event time, processing time and stragglers',
      tldr: 'Event time (when it happened) differs from processing time (when you saw it). Windowing by processing time creates fake spikes after delays; event-time windows need a policy for straggler events; device clocks lie.',
      points: [
        'Batch uses timestamps inside events, which makes reruns deterministic. Many stream frameworks default to the machine’s clock (processing time).',
        'Delays (queueing, network faults, restarts, replay) make processing time diverge from event time and reorder events.',
        'You can never be sure a window is complete; late **stragglers** are either dropped (and counted) or trigger a corrected result.',
        'A “no events older than t will arrive” marker (watermark) lets consumers close windows; with many producers it must be tracked per producer.',
        'Untrusted device clocks can be corrected by logging three timestamps and estimating the offset.'
      ],
      blocks: [
        { t: 'p', x: 'Windows like “requests in the last five minutes” sound trivial, but whose five minutes? A batch job reads a year of data in minutes, so it must use the *timestamp in each event*; the clock of the machine running the job is irrelevant. That also makes reruns deterministic.' },
        { t: 'p', x: 'Many stream frameworks instead use the machine’s own clock, **processing time**. This is simple and fine when the lag between occurrence and processing is negligible. It breaks as soon as processing lags: after a restart, a replay, a network problem or a slow consumer, and it also mishandles reordering: server B’s event may reach the broker before server A’s although A’s request came first.' },
        { t: 'callout', kind: 'example', x: 'You count requests per second and redeploy the processor. It is down for 30 seconds, then chews through the backlog. By processing time it looks like a sudden spike of traffic, while the real rate was perfectly steady.' },
        { t: 'tabs', q: true, tabs: [
          { label: 'Windowed by processing time', blocks: [{ t: 'bars', q: true, unit: ' events / 10 s', cap: 'Artifact: silence during the outage, then a fake burst when the backlog is processed', items: [
            { label: '12:00:00', value: 1000, color: 'green' }, { label: '12:00:10', value: 1000, color: 'green' },
            { label: '12:00:20 (down)', value: 0, color: 'gray' }, { label: '12:00:30 (down)', value: 0, color: 'gray' }, { label: '12:00:40 (down)', value: 0, color: 'gray' },
            { label: '12:00:50 (backlog + live)', value: 4000, color: 'red' }, { label: '12:01:00', value: 1000, color: 'green' }] }] },
          { label: 'Windowed by event time', blocks: [{ t: 'bars', q: true, unit: ' events / 10 s', cap: 'Correct: the late events are placed in the windows in which they happened', items: [
            { label: '12:00:00', value: 1000, color: 'green' }, { label: '12:00:10', value: 1000, color: 'green' },
            { label: '12:00:20', value: 1000, color: 'green' }, { label: '12:00:30', value: 1000, color: 'green' }, { label: '12:00:40', value: 1000, color: 'green' },
            { label: '12:00:50', value: 1000, color: 'green' }, { label: '12:01:00', value: 1000, color: 'green' }] }] }
        ] },
        { t: 'h', x: 'Knowing when you are ready' },
        { t: 'p', x: 'With event-time windows you can never be sure all the events for a window have arrived. Say you are counting the 37th minute of the hour and most new events now belong to minutes 38 and 39. When do you emit minute 37? You can wait for quiet, but some events may still be stuck in a buffer on another machine. Those late arrivals are **stragglers**.' },
        { t: 'compare', q: true, left: { title: 'Ignore stragglers', points: ['+ Simple; they are normally a tiny share of data', '+ Track the dropped count as a metric and alert if it grows', '- Counts are slightly wrong forever'] },
          right: { title: 'Publish a correction', points: ['+ Eventually accurate', '- Downstream must accept updated values (and maybe retractions of the earlier output)', '- More state kept for longer'] } },
        { t: 'p', x: 'Sometimes a producer emits a special marker meaning “no more messages with a timestamp earlier than t”, which consumers can use to trigger windows. With several producers, each has its own threshold and consumers must track every producer; adding and removing producers gets tricky.' },
        { t: 'h', x: 'Whose clock are you using?' },
        { t: 'p', x: 'A mobile app may buffer events while offline and send them hours or days later; all of them then look like extreme stragglers. The right timestamp is when the user acted, by the device clock, yet user devices often have wrong clocks. The server clock is trustworthy but describes arrival, not action. The usual fix is to log three timestamps.' },
        { t: 'code', lang: 'text', q: true, cap: 'Estimating the true event time despite a wrong device clock', x: 't1 = event occurred        (device clock)\nt2 = event sent to server  (device clock)\nt3 = event received        (server clock)\n\nskew               ≈ t3 − t2   (assumes small network delay)\ncorrected time of t1 ≈ t1 + skew' },
        { t: 'callout', kind: 'tip', x: 'Stamp the event time at the source and carry it in the payload. Do not rely on the broker’s ingestion time, which is just processing time again. Time pain is not unique to streaming; batch has the same problems, you just notice them more with a live stream.' },
        { t: 'callout', kind: 'interview', x: 'Say “event time with watermarks and an allowed lateness” and explain the trade-off: a longer lateness bound means more accurate results but higher latency and more state. Next topic: what the windows themselves look like.' }
      ]
    },
    {
      id: 'window-types',
      title: 'Types of windows',
      tldr: 'Tumbling: fixed, non-overlapping. Hopping: fixed length with overlap (size plus hop). Sliding: all events within some interval of each other. Session: events grouped by activity, closed after an inactivity gap.',
      points: [
        '**Tumbling**: fixed length, each event in exactly one window (round the timestamp down).',
        '**Hopping**: fixed length that overlaps, e.g. 5 min wide, advancing every 1 min; each event falls in size/hop windows.',
        '**Sliding**: window defined by closeness of events, e.g. all events within 5 minutes of each other; needs a time-sorted buffer.',
        '**Session**: no fixed duration; groups a user’s events until they have been idle (e.g. 30 min).',
        'Windows can be computed on event time or processing time; pick event time for correctness.'
      ],
      blocks: [
        { t: 'p', x: 'Once each event has a timestamp, you decide how to group events into windows for counting, summing or averaging. Four shapes are common.' },
        { t: 'table', q: true, head: ['Window', 'Boundaries', 'Overlap?', 'Each event is in…', 'Typical use'], rows: [
          ['Tumbling (1 min)', 'Fixed: 10:03:00–10:03:59, 10:04:00–10:04:59…', '✗ None', 'Exactly one window', 'Requests per minute'],
          ['Hopping (5 min, hop 1 min)', 'Fixed length, a new window every hop', '⚠ Yes', 'Five windows', 'Smoothed moving average'],
          ['Sliding (5 min)', 'Any two events less than 5 min apart share a window', '⚠ Yes', 'Many windows', '“Two failed logins within 5 min”'],
          ['Session (30 min gap)', 'Per user; ends after 30 min of silence', '✗ None per user', 'One session per user', 'Web analytics, sessionisation']
        ] },
        { t: 'widget', name: 'windows', cap: 'Try: switch window types, toggle event time vs processing time, and move the watermark to see stragglers dropped or corrected.', q: true },
        { t: 'callout', kind: 'example', x: 'Events at 10:03:39 and 10:08:12 are 4 min 33 s apart. A 5-minute *sliding* window puts them together. Tumbling or hopping windows with fixed boundaries would not, since they use fixed edges (the first falls in 10:00–10:04, the second in 10:05–10:09).' },
        { t: 'code', lang: 'js', cap: 'Assigning an event to tumbling and hopping windows', x: "// tumbling: round the timestamp down to the window size\nconst tumbling = (ts, size) => Math.floor(ts / size) * size;\n\n// hopping: every window start s with  ts - size < s <= ts,  stepping by hop\nfunction hopping(ts, size, hop) {\n  const starts = [];\n  for (let s = Math.floor(ts / hop) * hop; s > ts - size; s -= hop) starts.push(s);\n  return starts;                    // size / hop windows per event\n}" },
        { t: 'callout', kind: 'example', x: 'Session window with a 30-minute gap: a user clicks at 10:00, 10:05 and 10:12, then again at 11:00. The first three form one session, which closes at 10:42 (30 minutes after the last click), and 11:00 starts a new one. The session length depends on the data.' },
        { t: 'callout', kind: 'gotcha', x: 'Naming differs between tools. What the book calls a *hopping* window is called a **sliding** window in Flink and Apache Beam, while the book’s true sliding window (events within a duration of each other) is different. Check the docs before you trust a name.' },
        { t: 'callout', kind: 'interview', x: 'Dashboard of requests per minute: tumbling. Smooth “last 5 minutes updated every minute”: hopping. Rule such as “3 failures within 10 minutes”: sliding. “How long are user visits?”: session.' }
      ]
    },
    {
      id: 'stream-joins',
      title: 'Stream joins',
      tldr: 'Three join types: stream-stream (correlate events within a time window), stream-table (enrich events from a locally cached, CDC-updated table), and table-table (maintain a materialized join view).',
      points: [
        'Joins generalise from batch to streams, but new events can arrive at any time, so the processor keeps **state** from one input to look up on the other.',
        '**Stream-stream (window join)**: e.g. match each search with the click on it within an hour; emit a “no click” result if the window expires.',
        '**Stream-table (enrichment)**: add profile data to each activity event, using a local copy of the table kept fresh by CDC; avoids slow remote lookups.',
        '**Table-table**: both inputs are changelogs; the output is a stream of changes to a materialized join view (Twitter timelines).',
        'A stream-table join is a stream-stream join whose table side has an infinite window and newer versions overwrite older ones.'
      ],
      blocks: [
        { t: 'p', x: 'Batch jobs join datasets by key, and pipelines need the same on unbounded streams. It is harder because events appear at any time. The processor must remember something from one side to match against the other. What it remembers, and for how long, defines the three kinds.' },
        { t: 'table', q: true, head: ['', 'Stream-stream', 'Stream-table', 'Table-table'], rows: [
          ['Input A', 'Events (searches)', 'Events (activity)', 'Changelog (tweets)'],
          ['Input B', 'Events (clicks)', 'Changelog of a table (profiles)', 'Changelog (follows)'],
          ['State kept', 'Recent events of both, indexed by key', 'Local copy of the table', 'Both tables'],
          ['Window', 'Bounded (e.g. 1 hour)', 'Table side: all history; stream side: none', 'All history, both sides'],
          ['Output', 'Matched (and unmatched) events', 'Enriched events', 'Changes to a materialized view']
        ] },
        { t: 'tabs', tabs: [
          { label: 'Stream-stream', blocks: [
            { t: 'p', x: 'To compute click-through rate per search result you must bring each search together with its click, linked by session ID. The click may never come, may come after seconds or weeks, and may even reach you before the search event. So you choose a window, say one hour. The processor keeps the last hour of searches and clicks indexed by session ID; on each new event it looks in the other index. If a click matches, emit “result clicked”; if the search expires unmatched, emit “result not clicked”.' },
            { t: 'flow', cap: 'Window join: state on both sides, matched by session ID', nodes: [
              { id: 's', label: 'Search events', col: 0, row: 0, color: 'teal', shape: 'round' },
              { id: 'c', label: 'Click events', col: 0, row: 1, color: 'teal', shape: 'round' },
              { id: 'j', label: 'Window join', sub: 'last 1 h, by session', col: 1, row: 0.5, color: 'blue' },
              { id: 'o', label: 'Click-through', sub: 'clicked / not clicked', col: 2, row: 0.5, color: 'green' }],
              edges: [{ from: 's', to: 'j' }, { from: 'c', to: 'j' }, { from: 'j', to: 'o' }] },
            { t: 'callout', kind: 'note', x: 'Embedding search details inside the click event is *not* the same: you would never see searches that got no click, so click-through rate would be wrong.' }
          ] },
          { label: 'Stream-table', blocks: [
            { t: 'p', x: 'Enrichment: take each activity event (with a user ID), look the user up, and add profile data to the event. A remote database query per event is slow and risks overloading the database. Instead load a copy of the table into the processor (an in-memory hash table or local index), like a map-side hash join. Because the processor runs for years, the copy must stay current: subscribe to the profile table’s changelog via CDC.' },
            { t: 'flow', cap: 'Enrichment: look up a local, CDC-updated copy of the table', nodes: [
              { id: 'a', label: 'Activity events', sub: 'user_id', col: 0, row: 0, color: 'teal', shape: 'round' },
              { id: 'p', label: 'Profile changelog', sub: 'from CDC', col: 0, row: 1, color: 'purple', shape: 'round' },
              { id: 'j', label: 'Join', sub: 'local copy of profiles', col: 1, row: 0.5, color: 'blue' },
              { id: 'o', label: 'Enriched events', sub: 'user_id + profile', col: 2, row: 0.5, color: 'green' }],
              edges: [{ from: 'a', to: 'j', label: 'lookup' }, { from: 'p', to: 'j', label: 'keep copy fresh', style: 'dashed' }, { from: 'j', to: 'o' }] }
          ] },
          { label: 'Table-table', blocks: [
            { t: 'p', x: 'Twitter’s home timeline cache needs events for tweets (send, delete) and for follows (follow, unfollow). A new tweet is added to every follower’s timeline; a follow pulls in the followee’s recent tweets; deletes and unfollows remove them. This is the same as maintaining the materialized result of a SQL join between *tweets* and *follows*.' },
            { t: 'code', lang: 'sql', cap: 'The query that the stream processor keeps materialized', x: 'SELECT follows.follower_id AS timeline_id,\n       array_agg(tweets.* ORDER BY tweets.timestamp DESC)\nFROM tweets\nJOIN follows ON follows.followee_id = tweets.sender_id\nGROUP BY follows.follower_id' },
            { t: 'flow', cap: 'Changes on either side are joined with the current state of the other side', nodes: [
              { id: 't', label: 'Tweets changelog', col: 0, row: 0, color: 'teal', shape: 'round' },
              { id: 'f', label: 'Follows changelog', col: 0, row: 1, color: 'teal', shape: 'round' },
              { id: 'j', label: 'Join', sub: 'keeps both tables', col: 1, row: 0.5, color: 'blue' },
              { id: 'o', label: 'Timelines', sub: 'materialized view', col: 2, row: 0.5, color: 'green', shape: 'db' }],
              edges: [{ from: 't', to: 'j' }, { from: 'f', to: 'j' }, { from: 'j', to: 'o', label: 'changes to view' }] }
          ] }
        ] },
        { t: 'details', title: 'Go deeper: the product rule', blocks: [
          { t: 'p', x: 'If you regard a stream as the derivative of a table and a join as a product u·v, the stream of changes to the join obeys (u·v)′ = u′·v + u·v′: any change in tweets is joined with the current followers, and any change in followers is joined with the current tweets.' }
        ] },
        { t: 'callout', kind: 'gotcha', x: 'State is the cost: a window join must hold every event of the window on both sides, and the window length is a correctness knob (a click after 61 minutes is missed). Size and partition that state, and keep both inputs partitioned by the join key so matching events meet.' },
        { t: 'callout', kind: 'real', x: 'Kafka Streams offers KStream-KStream (windowed), KStream-KTable and KTable-KTable joins; Flink SQL has temporal and lookup joins; ksqlDB, Materialize and RisingWave maintain join views incrementally.' }
      ]
    },
    {
      id: 'time-dependence-of-joins',
      title: 'Time-dependence of joins',
      tldr: 'Joins depend on state that changes over time. With no ordering guarantee across streams, which version of the profile or tax rate an event joins with is nondeterministic. Versioned records fix it, but block log compaction.',
      points: [
        'All three joins keep state from one input and query it when the other input fires; the order of the state-updating events matters.',
        'Ordering is preserved within a partition, but typically not across different streams or partitions.',
        'So when a profile changes near an activity event, which version it joins with can differ between runs: the join is **nondeterministic**.',
        'Examples: tax rate at date of sale, or the user’s plan at the time of the click; reprocessing history must use the old value.',
        'Fix (a slowly changing dimension): give each version an ID and store that ID in the joined record. You must then keep every version, so no compaction.'
      ],
      blocks: [
        { t: 'p', x: 'Every join so far keeps *state* from one side and consults it when the other side produces an event. If that state changes over time, the question is: *as of when* do we look? In a stream-table join, if a user updates their profile, which activity events see the old profile and which see the new one? The answer depends on the order the processor happens to see the two streams.' },
        { t: 'seq', q: true, cap: 'The same input, replayed with a different interleaving, produces a different join result',
          actors: ['Activity events', 'Profile changes', { name: 'Join operator', color: 'blue' }],
          steps: [
            { sep: 'First run' },
            { from: 'Activity events', to: 'Join operator', label: 'click by user 1' },
            { from: 'Profile changes', to: 'Join operator', label: 'user 1 moves to Paris', slow: true },
            { note: 'Click enriched with the OLD city: Berlin', over: ['Activity events', 'Join operator'], color: 'amber' },
            { sep: 'Replay of the same data' },
            { from: 'Profile changes', to: 'Join operator', label: 'user 1 moves to Paris' },
            { from: 'Activity events', to: 'Join operator', label: 'click by user 1' },
            { note: 'Click enriched with the NEW city: Paris. Different output!', over: ['Profile changes', 'Join operator'], color: 'red' }
          ] },
        { t: 'p', x: 'The same thing happens in business logic. If you join sales with a tax-rate table, you want the rate that applied *on the date of sale*, which may differ from today’s rate when you reprocess last year’s data. If cross-stream order is undetermined, rerunning a job over the same input is not guaranteed to give the same result.' },
        { t: 'h', x: 'The usual fix: version the reference data' },
        { t: 'p', x: 'Data warehouses call this problem a **slowly changing dimension** (SCD). The remedy is to give each version of the joined record its own identifier, and let the fact record store the ID of the version that applied. The join becomes deterministic, since the event itself says which version to use.' },
        { t: 'code', lang: 'text', q: true, cap: 'Each sale references the exact tax-rate version', x: 'tax_rate(id=7, region=CA, rate=7.25%)    <- sale on Mar 1 stores rate_id=7\ntax_rate(id=8, region=CA, rate=7.50%)    <- sale on Jun 1 stores rate_id=8\n\nsale(order=991, amount=100, rate_id=7)   -- always joins to 7.25%' },
        { t: 'callout', kind: 'warn', x: 'The price: log compaction no longer works for that table, because every version must be retained forever for reprocessing to stay deterministic.' },
        { t: 'callout', kind: 'interview', x: 'If asked how to make a stream re-run reproducible, say: join on event time against versioned reference data (a temporal join) or carry the version ID in the event, and keep history of the reference table instead of compacting it.' }
      ]
    },
    {
      id: 'fault-tolerance-exactly-once',
      title: 'Fault tolerance: microbatching, atomic commit and idempotence',
      tldr: 'A stream never finishes, so we cannot wait to publish output. Use microbatches or checkpoints for internal state, atomic commits or idempotent writes for external effects. Exactly-once means at-least-once plus idempotence.',
      points: [
        'Batch gets “exactly-once” by discarding failed tasks’ output; streams cannot wait for the job to finish, so recovery must be finer-grained.',
        '**Microbatching** (Spark Streaming, ~1 s batches) and **checkpointing** (Flink barriers) give exactly-once *inside* the framework.',
        'Once output leaves the framework (DB write, email), a restart repeats the side effect unless you add more.',
        '**Atomic commit** (output, state and offset commit together) works inside one framework; Kafka transactions, Flink 2PC sinks, Dataflow, VoltDB.',
        '**Idempotence**: make repeated execution harmless, e.g. store the last applied offset with the value; requires replay in the same order and deterministic processing.'
      ],
      blocks: [
        { t: 'p', x: 'MapReduce can retry a failed task because the input is immutable and the task’s output only becomes visible on success. The result looks as if every record was processed exactly once even though some were actually run twice. The more honest name is *effectively-once*. Streams make this harder: output flows continuously, so you cannot hold it back until the end.' },
        { t: 'h', x: 'Microbatching and checkpointing' },
        { t: 'compare', q: true, left: { title: 'Microbatching', sub: 'Spark Streaming', points: ['Cut the stream into tiny batches, about 1 s', 'Treat each as a mini batch job: retry it, discard its output', 'Implicit tumbling window by processing time', 'Small batches: overhead. Large batches: latency'] },
          right: { title: 'Rolling checkpoints', sub: 'Apache Flink', points: ['Barriers in the stream trigger periodic snapshots of operator state to durable storage', 'On a crash, restart from the last checkpoint and discard output after it', 'No fixed window size forced on you', 'Same effect as microbatching, finer control'] } },
        { t: 'seq', q: true, cap: 'Checkpoints protect internal state, but external side effects are repeated after a restart',
          actors: [{ name: 'Input log', color: 'blue' }, 'Operator', { name: 'Checkpoints', color: 'purple' }, { name: 'Email service', color: 'amber' }],
          steps: [
            { from: 'Input log', to: 'Operator', label: 'events 1-100' },
            { from: 'Operator', to: 'Checkpoints', label: 'state + offset 100' },
            { from: 'Input log', to: 'Operator', label: 'events 101-130' },
            { from: 'Operator', to: 'Email service', label: 'send 30 emails' },
            { sep: 'operator crashes and restarts' },
            { from: 'Checkpoints', to: 'Operator', label: 'restore: offset 100', dashed: true },
            { from: 'Input log', to: 'Operator', label: 'replay 101-130' },
            { from: 'Operator', to: 'Email service', label: 'send 30 emails AGAIN', color: 'red' }
          ] },
        { t: 'h', x: 'Atomic commit revisited' },
        { t: 'p', x: 'To look exactly-once you need these to happen *all or nothing* for each input event: downstream messages, database writes, operator state changes, and acknowledging the input (moving the consumer offset). Sound familiar? It is the distributed-transaction problem from chapter 9. XA across heterogeneous systems is painful, but in a closed environment it is practical: the framework manages both state and messaging, and amortises overhead by committing many input messages per transaction.' },
        { t: 'callout', kind: 'real', x: 'Google Cloud Dataflow and VoltDB do this internally. Kafka added idempotent producers and transactions so that “consume, process, produce to Kafka, commit offset” is atomic; Flink’s two-phase-commit sinks extend it to external systems that support transactions.' },
        { t: 'h', x: 'Idempotence' },
        { t: 'p', x: 'The alternative to transactions is making retries harmless. An operation is **idempotent** if doing it many times has the same effect as doing it once: setting a key to a value is idempotent, incrementing a counter is not. A non-idempotent operation can often be made idempotent with metadata, such as the offset of the message that caused the write.' },
        { t: 'code', lang: 'sql', q: true, cap: 'Skip replayed messages by storing the offset together with the value', x: "-- value and offset are updated in ONE transaction\nUPDATE counters\n   SET value = value + 1, last_offset = 4217\n WHERE key = 'page:/home'\n   AND last_offset < 4217;   -- a replay of offset 4217 matches no row" },
        { t: 'p', x: 'This relies on assumptions: a restarted task must replay the same messages in the same order (a log broker guarantees this), processing must be deterministic, and no other node may update the same value concurrently. During failover you may need fencing to keep a presumed-dead node from interfering. Despite the caveats it is cheap and effective.' },
        { t: 'table', q: true, head: ['Technique', 'Protects', 'Cost', 'External side effects?'], rows: [
          ['Microbatch / checkpoint', 'Framework’s own state and offsets', 'Snapshot overhead or batch latency', '✗ Repeated on replay'],
          ['Atomic commit (transactions)', 'State, output and offset together', 'Protocol overhead, amortised by batching', '✓ If the target supports the protocol'],
          ['Idempotent writes', 'Any retried write', 'Low: a dedupe key or offset', '✓ If you can key the effect']
        ] },
        { t: 'callout', kind: 'key', q: true, title: 'The rule', x: '**Exactly-once effect = at-least-once delivery + idempotent processing.** Retries guarantee nothing is lost; idempotence ensures duplicates do no harm.' },
        { t: 'callout', kind: 'interview', x: 'When asked “can we get exactly-once?”, answer that delivery is at-least-once, so you make the consumer idempotent (unique key, offset stored with the result, or transactional commit of output and offset). Mention that the key must come from the original event, not be generated at retry time.' }
      ]
    },
    {
      id: 'rebuilding-state',
      title: 'Rebuilding state after a failure',
      tldr: 'Windowed aggregates and join tables are state that must survive crashes. Options: a replicated remote store (slow per event), local state replicated by snapshots or a compacted changelog topic, or simply rebuilding from the input stream.',
      points: [
        'Any windowed aggregate (counts, averages, histograms) and any lookup table used for joins is operator state that must be recoverable.',
        'Remote replicated state is easy but costs a network round trip per message.',
        'Local state is fast; replicate it periodically: Flink snapshots to durable storage; Samza and Kafka Streams write changes to a log-compacted changelog topic.',
        'Sometimes no replication is needed: short windows can be rebuilt by replaying input, and a CDC-fed table by replaying the compacted change stream.',
        'The best choice depends on relative network, disk and CPU speeds; there is no universal answer.'
      ],
      blocks: [
        { t: 'p', x: 'Aggregations and join tables live in the processor’s memory or local disk. When the node dies the state vanishes, and a task restarted elsewhere must recover it without losing or double-counting events. There are three broad strategies.' },
        { t: 'table', q: true, head: ['Strategy', 'How recovery works', 'Trade-off', 'Seen in'], rows: [
          ['Remote store', 'State lives in a replicated database; new task just reconnects', '⚠ Network round trip per message; can overload the DB', 'Simple custom jobs'],
          ['Local state + periodic snapshot', 'Operator snapshots to durable storage; new task loads the latest snapshot and replays input after it', '✓ Fast reads; ⚠ Recovery time grows with state size', 'Flink (to HDFS/S3)'],
          ['Local state + changelog', 'Every state change is also written to a compacted Kafka topic; replay it to rebuild', '✓ Fast; ⚠ Extra write per change', 'Samza, Kafka Streams'],
          ['Redundant processing', 'Several nodes process every input message in the same order', '⚠ Uses more compute', 'VoltDB'],
          ['Rebuild from input', 'Replay the events (short window) or the compacted CDC stream', '✓ No extra storage; ⚠ Only for small or short-lived state', 'Short windows, CDC replicas']
        ] },
        { t: 'flow', q: true, cap: 'Local state backed by a log-compacted changelog topic: the same trick as CDC, applied to the processor’s own state',
          nodes: [
            { id: 'in', label: 'Input stream', col: 0, row: 0, color: 'teal', shape: 'round' },
            { id: 'op', label: 'Stream task', sub: 'windows, joins', col: 1.25, row: 0, color: 'blue' },
            { id: 'out', label: 'Output stream', col: 2.5, row: 0, color: 'green', shape: 'round' },
            { id: 'st', label: 'Local state', sub: 'embedded RocksDB', col: 1.25, row: 1.5, color: 'purple', shape: 'db' },
            { id: 'cl', label: 'Changelog topic', sub: 'log-compacted', col: 1.25, row: 3, color: 'amber', shape: 'db' }
          ],
          edges: [
            { from: 'in', to: 'op', label: 'events' }, { from: 'op', to: 'out', label: 'results' },
            { from: 'op', to: 'st', label: 'read / update', both: true },
            { from: 'st', to: 'cl', label: 'every change', dx: -62 },
            { from: 'cl', to: 'st', label: 'replay on restart', style: 'dashed', color: 'amber', dx: 78 }
          ] },
        { t: 'p', x: 'Keeping state local follows the same logic as batch map-side joins: reading memory or local disk beats a network call per record. The cost is replication. Because the changelog is compacted, it holds only the latest value for each key, so restoring is a bounded replay no matter how long the job has been running.' },
        { t: 'callout', kind: 'tip', x: 'Recovery time is roughly state size divided by restore speed. Kafka Streams’ *standby replicas* keep a warm copy of state on another node so a failover does not wait for a full replay.' },
        { t: 'callout', kind: 'note', x: 'These trade-offs shift with hardware: if the network is faster than the local disk, remote state looks better than it did in the HDD era, and vice versa. There is no universally ideal design, only one that fits your infrastructure.' },
        { t: 'callout', kind: 'interview', x: '“How does your stream job recover?” Checkpoint or changelog the state, resume from the matching input offset, make external writes idempotent, and say how long recovery takes at your state size.' }
      ]
    }
  ],
  cheatsheet: {
    title: 'Stream processing cheat sheet',
    blocks: [
      { t: 'table', cap: 'Two kinds of message broker', head: ['', 'AMQP / JMS style', 'Log-based (Kafka style)'], rows: [
        ['Examples', 'RabbitMQ, ActiveMQ, SQS, IBM MQ', 'Kafka, Kinesis, DistributedLog, Redpanda'],
        ['Delivery', 'Broker hands individual messages to consumers', 'Whole partitions assigned to consumers in a group'],
        ['Ack / progress', 'Per-message ack; delete on ack; redeliver on timeout', 'One committed offset per partition'],
        ['Fan-out', 'Needs topic / exchange bindings', '✓ Free: any group reads independently'],
        ['Ordering', '⚠ Lost with load balancing + redelivery', '✓ Within a partition'],
        ['Replay', '✗ Messages gone once acked', '✓ Rewind offset (within retention)'],
        ['Parallelism', 'Add consumers freely', '⚠ Capped at the partition count'],
        ['Pick it for', 'Expensive per-message jobs, task queues, order irrelevant', 'High throughput, ordered per key, replay, many consumers, CDC, event sourcing']
      ] },
      { t: 'table', cap: 'Window types', head: ['Window', 'Fixed length?', 'Overlap?', 'Rule', 'Use'], rows: [
        ['Tumbling', '✓ Yes', '✗ None', 'floor(ts / size)', 'Counts per minute'],
        ['Hopping', '✓ Yes', '⚠ Yes (size, hop)', 'size / hop windows per event', 'Moving average'],
        ['Sliding', '⚠ Per event', '⚠ Yes', 'Events within duration d of each other', 'Rule: 3 failures in 10 min'],
        ['Session', '✗ No', '✗ None per key', 'Closes after an inactivity gap', 'User visit length']
      ] },
      { t: 'table', cap: 'Join types', head: ['Join', 'Inputs', 'State', 'Typical use'], rows: [
        ['Stream-stream', 'Event + event', 'Windowed (bounded) buffers of both', 'Search + click correlation; ad attribution'],
        ['Stream-table', 'Event + changelog', 'Local table, kept fresh by CDC', 'Enrich events with profiles'],
        ['Table-table', 'Changelog + changelog', 'Both tables, unbounded', 'Materialized views, Twitter timelines']
      ] },
      { t: 'callout', kind: 'key', title: 'Rules to remember', x: '**Exactly-once effect = at-least-once delivery + idempotent processing.**\n\nNever dual-write: write to one system of record and derive the rest with CDC or events.\n\nUse event time, plus a policy for stragglers (drop or correct). Version reference data so reruns are deterministic.\n\nA log-compacted topic holds a full copy of the latest state; an event-sourced log needs its full history.' }
    ]
  },
  recall: [
    { q: 'Load balancing vs fan-out?', a: 'Load balancing gives each message to **one** consumer in a group, to share work. Fan-out gives each message to **all** consumers or groups, so independent systems each see the full stream. Real systems combine them via consumer groups.' },
    { q: 'Why can load balancing plus redelivery reorder messages, and what is the workaround?', a: 'If a consumer crashes on m3 while another handles m4, m3 is redelivered later, so the second consumer sees m4 then m3. Use a separate queue per consumer, or a partitioned log, where one consumer owns a partition and sees it in order.' },
    { q: 'How does a log-based broker differ from an AMQP-style broker?', a: 'The log keeps messages after they are read, tracks progress as a single offset per partition, assigns whole partitions to consumers and keeps order per partition. So it supports replay and cheap fan-out. A queue deletes on ack and suits independent expensive tasks.' },
    { q: 'A Kafka topic has 4 partitions. You start 6 consumers in one group. What happens?', a: 'Only 4 consumers receive partitions; 2 sit idle. Parallelism in a consumer group is capped by the partition count, and a slow message stalls its partition.' },
    { q: 'What goes wrong with dual writes?', a: 'Concurrent writers can hit the database and the search index in opposite orders, leaving them permanently different with no error. And one write may fail after the other succeeds. The fix is a single leader: write to the database and stream its changes (CDC).' },
    { q: 'What is CDC and how do you bootstrap a new derived system with it?', a: 'CDC streams every committed change of a database, in order, to consumers. To bootstrap, take a consistent snapshot tied to a log offset and then apply changes from that offset, or replay a log-compacted topic from offset 0.' },
    { q: 'What does log compaction do, and why does it not work for event sourcing?', a: 'It keeps only the latest record per key, with tombstones deleting keys, so the log is a full copy of current data. In event sourcing events express intent and do not overwrite earlier ones, so you need the entire history to rebuild state.' },
    { q: 'What is the difference between a command and an event?', a: 'A command is a request that may still be rejected, so it is validated synchronously. Once accepted it becomes an immutable event: a fact that consumers cannot veto. Cancellation is a *new* event.' },
    { q: 'What is CQRS and why is it useful?', a: 'Write the data in a log-friendly form and derive one or more read-optimised views from it. You can denormalise, add a search or cache view later by replaying the log, and retire old views without in-place migrations. The trade-off is eventual consistency of the views.' },
    { q: 'Event time vs processing time: why does it matter, and what do you do with stragglers?', a: 'Processing time makes backlogs look like traffic spikes and mishandles reordering. Use the event’s own timestamp for windows. Late stragglers are either dropped (and counted) or trigger a corrected output (possibly retracting the old one).' },
    { q: 'Name the four window types and a use for each.', a: '**Tumbling** (fixed, no overlap): counts per minute. **Hopping** (fixed, overlapping): moving average. **Sliding** (events within a duration of each other): “3 failures in 10 min”. **Session** (gap-based): user visit length.' },
    { q: 'How do you enrich a click stream with user profile data without querying the user DB per event?', a: 'A stream-table join: keep a local copy of the profile table in the processor and update it by consuming the profile database’s CDC changelog. Each event is a local lookup with no network round trip.' },
    { q: 'Why can a stream join be nondeterministic, and how is it made deterministic?', a: 'There is no ordering guarantee across streams, so an event may join with the old or the new version of the state, differing between runs. Give each version of the reference record an ID and store that ID in the event (a slowly changing dimension). The cost is no log compaction.' },
    { q: 'How do you achieve “exactly-once” in a stream processor?', a: 'Internally via microbatches or checkpoints; for external effects via atomic commit of output and offset, or idempotent writes. In practice it is at-least-once delivery plus idempotent processing, so the effect happens once.' }
  ]
});
