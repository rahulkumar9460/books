DDIA.chapter({
  id: 'ch08',
  num: 8,
  title: 'The Trouble with Distributed Systems',
  tagline: 'Everything that can go wrong in a cluster: lost packets, wrong clocks, frozen processes, and what we can still know',
  why: 'A distributed system fails in ways a single program never does: messages vanish, clocks disagree, and a process can freeze for a minute without noticing. If you understand these failure modes you will stop writing code that “works on my machine” and start designing systems (and interview answers) that survive reality. This chapter is deliberately pessimistic; chapter 9 shows the algorithms that cope.',
  overview: [
    {
      t: 'flow', q: true, cols: 5, rows: 3, cw: 180,
      cap: 'Chapter map: three sources of unreliability mean a node can only guess, so we lean on majorities, fencing and explicit assumptions.',
      nodes: [
        { id: 'pf', label: 'Partial\nfailures', sub: 'some parts break', col: 0, row: 1, color: 'red' },
        { id: 'net', label: 'Unreliable\nnetwork', sub: 'loss, delay, no reply', col: 1, row: 0, color: 'amber' },
        { id: 'clk', label: 'Unreliable\nclocks', sub: 'drift, skew, jumps', col: 1, row: 1, color: 'amber' },
        { id: 'pau', label: 'Process\npauses', sub: 'GC, VM suspend, swap', col: 1, row: 2, color: 'amber' },
        { id: 'know', label: 'A node can only\nguess', sub: 'no shared state', col: 2, row: 1, color: 'purple' },
        { id: 'maj', label: 'Majority\ndecides', sub: 'quorums, not one node', col: 3, row: 0.5, color: 'blue' },
        { id: 'fen', label: 'Fencing\ntokens', sub: 'reject stale actors', col: 3, row: 1.5, color: 'blue' },
        { id: 'mod', label: 'System models\n+ safety/liveness', sub: 'state your assumptions', col: 4, row: 1, color: 'green' }
      ],
      edges: [
        { from: 'pf', to: 'net' }, { from: 'pf', to: 'clk' }, { from: 'pf', to: 'pau' },
        { from: 'net', to: 'know' }, { from: 'clk', to: 'know' }, { from: 'pau', to: 'know' },
        { from: 'know', to: 'maj' }, { from: 'know', to: 'fen' },
        { from: 'maj', to: 'mod' }, { from: 'fen', to: 'mod' }
      ]
    },
    { t: 'callout', kind: 'key', x: '**The one idea of this chapter:** in a distributed system you can’t trust the network, the clocks or even the passage of time inside a process, so a node can never *know* the state of the world — it can only act on guesses and agree with a majority. Design for the worst case, and write down your assumptions.' }
  ],
  topics: [
    {
      id: 'partial-failures',
      title: 'Faults and partial failures',
      tldr: 'One computer either works or crashes. A cluster can be half-broken in unpredictable ways, and you often can’t tell which half. That nondeterminism is what makes distributed systems hard.',
      points: [
        'A single machine is deterministic and prefers to crash outright rather than return a wrong answer.',
        'A distributed system suffers **partial failure**: some parts are broken while the rest keeps running.',
        'The same multi-node operation may succeed, fail, or leave you not knowing whether it happened.',
        'So be pessimistic: assume anything that *can* go wrong *will*, and design, test and operate for it.'
      ],
      blocks: [
        { t: 'p', x: 'On one computer, software is deterministic: same input, same output. When hardware misbehaves (bad RAM, a loose connector) the usual result is a total crash, such as a kernel panic or blue screen. That is deliberate. A machine that dies loudly is far easier to deal with than one that quietly returns wrong answers, so computers hide the messy physics underneath and present an idealised, all-or-nothing world.' },
        { t: 'p', x: 'Put a network between machines and the illusion disappears. Now some pieces can be broken while others are fine, and a broken piece may behave differently every time you touch it. Worse, a message that vanishes could mean the other side never got it, crashed halfway through, or did the work and failed to answer.' },
        {
          t: 'compare',
          left: { title: 'One computer', sub: 'idealised, mathematically clean', points: ['+ Fully working or fully broken', '+ Same operation, same result', '+ Crashes instead of lying', '- Limited capacity, single point of failure'] },
          right: { title: 'Many computers + a network', sub: 'physical reality', points: ['+ Scale, fault tolerance, low latency to users', '- Partial failures are normal', '- Outcomes are nondeterministic', '- You may not know if a request succeeded', '- No shared memory, no shared clock'] }
        },
        {
          t: 'flow', q: true, cols: 4, rows: 3,
          cap: 'Partial failure: one request, three dependencies. Depending on which ones it touches, it works, errors, or just hangs.',
          nodes: [
            { id: 'c', label: 'Client', col: 0, row: 1, color: 'teal', shape: 'round' },
            { id: 's', label: 'Service', col: 1.3, row: 1, color: 'blue' },
            { id: 'a', label: 'Replica A', sub: 'healthy', col: 2.2, row: 0, color: 'green', shape: 'db' },
            { id: 'b', label: 'Replica B', sub: 'slow, or unreachable?', col: 2.2, row: 1, color: 'red', shape: 'db' },
            { id: 'k', label: 'Cache', sub: 'healthy', col: 2.2, row: 2, color: 'green' }
          ],
          edges: [
            { from: 'c', to: 's', label: 'request' },
            { from: 's', to: 'a', label: 'ok', color: 'green' },
            { from: 's', to: 'b', label: '???', color: 'red', style: 'dashed' },
            { from: 's', to: 'k', label: 'ok', color: 'green' }
          ]
        },
        { t: 'callout', kind: 'example', title: 'Faults get creative', x: 'One operator’s list of things he had personally seen in datacenters: long-lived network partitions inside a single DC, PDU (power distribution unit) failures, switch failures, whole racks power-cycled by accident, backbone and whole-DC power failures — and a driver crashing his pickup truck into a DC’s air conditioning. Real outages are rarely as tidy as “the server died”.' },
        { t: 'callout', kind: 'key', q: true, x: '**Partial failure + nondeterminism is the defining property of a distributed system.** Everything else in chapters 8 and 9 is a consequence of it.' },
        { t: 'callout', kind: 'interview', x: 'Every time you draw an arrow between two boxes, ask out loud: “what if this call hangs, fails, or half-succeeds?” Doing this unprompted is one of the strongest signals in a system-design interview.' }
      ]
    },
    {
      id: 'cloud-vs-supercomputing',
      title: 'Cloud computing vs supercomputing',
      tldr: 'A supercomputer turns any partial failure into a total one (stop, repair, restart from a checkpoint). Internet services can’t stop, so they must build reliability out of unreliable parts in software.',
      points: [
        'HPC checkpoints and restarts the whole job when a node dies; fine for offline batch work.',
        'Online services must stay up, run on cheaper commodity hardware and often span continents.',
        'With thousands of nodes, something is broken at every moment; “give up and restart” can’t be the plan.',
        'A system can be *more* reliable than its parts: TCP over IP, error-correcting codes.',
        'There is always a limit: TCP hides loss and reordering but not delay.'
      ],
      blocks: [
        { t: 'p', x: 'There is a spectrum of ways to build big computing systems. At one end sits **high-performance computing** (HPC): supercomputers with thousands of CPUs crunching weather forecasts or molecular simulations. At the other end is **cloud computing**: multi-tenant datacenters, commodity machines on an IP network, elastic resources, metered billing. This book is about the second kind.' },
        {
          t: 'table', q: true,
          head: ['', 'Supercomputer (HPC)', 'Internet services (cloud)'],
          rows: [
            ['Typical job', 'Long offline computation (weather, simulation)', 'Online service that must answer users at any moment'],
            ['On a node failure', 'Stop the whole job, repair, restart from the last checkpoint', 'Keep serving; route around the node and replace it'],
            ['Hardware', 'Specialised, individually reliable nodes; shared memory / RDMA', 'Commodity machines: cheaper, but fail more often'],
            ['Network', 'Special topologies (mesh, torus), all nodes close together', 'IP + Ethernet (Clos), possibly across continents over the internet'],
            ['Philosophy', 'Escalate partial failure into total failure', 'Tolerate partial failure in software']
          ],
          cap: 'Same word, “cluster”, very different assumptions about faults.'
        },
        { t: 'p', x: 'The bigger the system, the more certain it is that *something* is broken right now. If your fault-handling strategy is “give up”, a large cluster spends most of its life recovering instead of working. Tolerating faults also pays off in operations: you can do a rolling upgrade one node at a time, or just kill a sluggish VM and request a fresh one.' },
        { t: 'h', x: 'Building a reliable system from unreliable components' },
        { t: 'p', x: 'It sounds like a system can only be as reliable as its weakest link. That is false, and computing has done it for decades: error-correcting codes recover from flipped bits on a noisy radio link, and TCP builds a clean ordered byte stream on top of IP, which may drop, delay, duplicate and reorder packets.' },
        {
          t: 'flow', cols: 4, rows: 1,
          cap: 'Each layer absorbs some faults so the layer above has fewer to reason about.',
          nodes: [
            { id: 'ph', label: 'Noisy link', sub: 'flipped bits', col: 0, row: 0, color: 'red' },
            { id: 'ip', label: 'IP packets', sub: 'drops, delays,\nduplicates, reorders', col: 1, row: 0, color: 'amber' },
            { id: 'tcp', label: 'TCP', sub: 'ack, retransmit,\ndedupe, reorder', col: 2, row: 0, color: 'blue' },
            { id: 'app', label: 'Your app', sub: 'ordered byte stream', col: 3, row: 0, color: 'green' }
          ],
          edges: [
            { from: 'ph', to: 'ip' },
            { from: 'ip', to: 'tcp' },
            { from: 'tcp', to: 'app' }
          ]
        },
        { t: 'callout', kind: 'warn', x: 'The limit: TCP can’t remove **delay**, and it can’t tell you whether the last request reached the application before the connection died. Higher layers shrink the set of faults you must think about; they never make it empty.' },
        { t: 'callout', kind: 'tip', x: 'Even a three-node system needs a partial-failure plan. Small clusters are “mostly fine” right up until the day they aren’t, and then nobody knows what the software is supposed to do.' }
      ]
    },
    {
      id: 'network-faults',
      title: 'Unreliable networks & network faults',
      tldr: 'Send a request and get no reply, and you can’t tell whether it was lost, the node is dead, or the reply was lost. Networks really do fail, even inside one datacenter.',
      points: [
        'Datacenter networks and the internet are asynchronous packet networks: no promise of delivery or timing.',
        'No reply could mean: request lost or queued, node dead or paused, reply lost or delayed. You can’t tell which.',
        'Real studies: ~12 network faults a month in a mid-size DC; redundancy doesn’t stop misconfiguration.',
        'Links can fail in one direction only.',
        'Handling a fault may just mean showing an error, but it must be defined and tested.'
      ],
      blocks: [
        { t: 'p', x: 'The machines in this book are **shared-nothing**: each has its own memory and disk, and the only way to learn anything about another machine is to send it a message. That is cheap and scales well. The catch: the internet and most datacenter networks are *asynchronous packet networks*. You hand over a packet and the network promises nothing about when it arrives, or whether it arrives at all.' },
        {
          t: 'table',
          head: ['What actually happened', 'Was the request processed?', 'What the sender sees'],
          rows: [
            ['Request lost (cable unplugged)', 'No', 'Nothing'],
            ['Request queued, delivered later', 'Later', 'Nothing (yet)'],
            ['Remote node crashed or powered off', 'No', 'Nothing'],
            ['Remote node paused (e.g. a long GC)', 'Later', 'Nothing (yet)'],
            ['Response lost (switch misconfigured)', 'Yes', 'Nothing'],
            ['Response delayed (overloaded network)', 'Yes', 'Nothing (yet)']
          ],
          cap: 'Six different realities, one observation: silence.'
        },
        {
          t: 'tabs', q: true,
          tabs: [
            {
              label: '1. Request lost',
              blocks: [{
                t: 'seq', q: true, cap: 'The request never reaches the server. Client waits, then times out.',
                actors: [{ name: 'Client', color: 'teal' }, { name: 'Server', color: 'blue' }],
                steps: [
                  { from: 'Client', to: 'Server', label: 'request', lost: true, color: 'red' },
                  { note: 'Client waits… timeout. No reply.', over: ['Client'], color: 'amber' },
                  { note: 'Server never saw it', over: ['Server'], color: 'gray' }
                ]
              }]
            },
            {
              label: '2. Node down',
              blocks: [{
                t: 'seq', q: true, cap: 'The server is dead. Client waits, then times out.',
                actors: [{ name: 'Client', color: 'teal' }, { name: 'Server', color: 'blue' }],
                steps: [
                  { crash: 'Server' },
                  { from: 'Client', to: 'Server', label: 'request', lost: true, color: 'red' },
                  { note: 'Client waits… timeout. No reply.', over: ['Client'], color: 'amber' }
                ]
              }]
            },
            {
              label: '3. Response lost',
              blocks: [{
                t: 'seq', q: true, cap: 'The server did the work. Only the reply was lost, yet the client sees exactly the same silence.',
                actors: [{ name: 'Client', color: 'teal' }, { name: 'Server', color: 'blue' }],
                steps: [
                  { from: 'Client', to: 'Server', label: 'transfer $10' },
                  { from: 'Server', to: 'Server', label: 'debit applied' },
                  { from: 'Server', to: 'Client', label: 'ok', lost: true, color: 'red', dashed: true },
                  { note: 'Client waits… timeout. No reply.', over: ['Client'], color: 'amber' },
                  { note: 'Money already moved!', over: ['Server'], color: 'red' }
                ]
              }]
            },
            {
              label: '4. Just slow',
              blocks: [{
                t: 'seq', q: true, cap: 'Nobody failed; the server was paused and the reply arrives after the client gave up.',
                actors: [{ name: 'Client', color: 'teal' }, { name: 'Server', color: 'blue' }],
                steps: [
                  { from: 'Client', to: 'Server', label: 'request', slow: true },
                  { note: 'Server stuck in a 30 s GC pause', over: ['Server'], color: 'amber' },
                  { note: 'Client times out at 5 s, assumes failure', over: ['Client'], color: 'red' },
                  { from: 'Server', to: 'Client', label: 'ok (30 s late)', slow: true, dashed: true, color: 'green' }
                ]
              }]
            }
          ]
        },
        { t: 'callout', kind: 'key', q: true, x: 'From the sender’s point of view all of these look **identical**: no response yet. A timeout tells you to stop waiting, not what happened. The request may even still be sitting in a queue and arrive after you gave up.' },
        { t: 'h', x: 'How common are network faults?' },
        {
          t: 'ul',
          items: [
            'One study of a medium-sized datacenter saw about **12 network faults a month**; half cut off a single machine, half a whole rack.',
            'Adding redundant switches and load balancers helps less than you’d hope, because **human error** (misconfiguration) is a top cause and redundancy doesn’t protect against it.',
            'Public clouds such as EC2 are notorious for transient glitches; well-run private DCs are calmer, but nobody is immune.',
            'A faulty switch upgrade once triggered a topology reconfiguration that delayed packets for **over a minute**. Sharks have bitten undersea cables.'
          ]
        },
        { t: 'callout', kind: 'gotcha', x: 'Links can be **one-way**. A network interface that drops every inbound packet but happily sends outbound ones exists in the wild. “I can reach you” never implies “you can reach me”, a fact that matters a lot for failure detection later in this chapter.' },
        { t: 'p', x: 'The book says *network fault* instead of *network partition* (netsplit) to avoid confusion with storage partitions (shards, chapter 6). Whatever you call it, if your software has no defined, tested behaviour for a network fault, arbitrarily bad things can happen: a cluster that deadlocks forever even after the network heals, or even deletes your data.' },
        { t: 'callout', kind: 'tip', x: '**Handling a fault is not the same as tolerating it.** On a normally reliable network, “show the user an error until it recovers” can be a perfectly valid policy. What isn’t valid is not knowing what your system does. Inject network faults deliberately in tests (the idea behind Chaos Monkey).' },
        { t: 'callout', kind: 'interview', x: 'Say it as a rule: “a remote call can fail three ways (request lost, node dead, reply lost), and the caller can’t tell them apart, so every retried operation has to be safe to repeat.” That sentence sets up idempotency, which comes back in chapters 9 and 11.' }
      ]
    },
    {
      id: 'detecting-faults',
      title: 'Detecting faults',
      tldr: 'Load balancers and failover logic must know which nodes are dead, but the network gives no reliable signal. Fast hints exist; only a timeout (and an app-level reply) is universal.',
      points: [
        'Failure detection drives load-balancer rotation and leader failover.',
        'Helpful hints: connection refused (RST/FIN), crash-notification scripts, switch link status, ICMP unreachable.',
        'None can be relied on: a TCP ack doesn’t mean the application processed the request.',
        'Fallback is always: retry, wait for a timeout, then *suspect* the node is dead.',
        'A “limping” node (alive but crawling) can be worse than a cleanly dead one.'
      ],
      blocks: [
        { t: 'p', x: 'Plenty of machinery needs to answer “is that node dead?”. A load balancer has to take a dead backend out of rotation. A single-leader database has to promote a follower when the leader fails. Because the network can’t separate “node down” from “network down”, you only ever get circumstantial evidence.' },
        {
          t: 'table', q: true,
          head: ['Signal', 'What it tells you', 'Why you can’t rely on it'],
          rows: [
            ['TCP connection refused (RST/FIN)', 'Machine is up, but nothing listens on that port (process crashed)', 'If the node died mid-request you don’t know how much it processed'],
            ['Crash-notification script (HBase does this)', 'Process died but OS is alive, so peers can take over without waiting for a timeout', 'Useless if the whole machine or network is gone'],
            ['Switch / link status', 'Hardware-level link down, e.g. machine powered off', 'Not available over the internet or in a shared cloud DC'],
            ['ICMP “destination unreachable”', 'A router knows the address is unreachable', 'Routers have no magic detection either'],
            ['Timeout', 'You heard nothing for N seconds', 'Slow and imprecise, but it works everywhere']
          ],
          cap: 'Fast feedback is a bonus. The timeout is the safety net.'
        },
        {
          t: 'flow', cols: 5, rows: 1, cw: 180,
          cap: 'The universal failure detector: keep trying, then suspect.',
          nodes: [
            { id: 's', label: 'Send request', col: 0, row: 0, color: 'teal', shape: 'round' },
            { id: 'r', label: 'No reply', sub: 'retry a few times', col: 1, row: 0, color: 'amber' },
            { id: 't', label: 'Timeout expires', col: 2, row: 0, color: 'amber' },
            { id: 'd', label: 'Declare node\n“dead”', sub: 'a guess, not a fact', col: 3, row: 0, color: 'red' },
            { id: 'a', label: 'Act', sub: 'remove from LB,\nfail over', col: 4, row: 0, color: 'blue' }
          ],
          edges: [{ from: 's', to: 'r' }, { from: 'r', to: 't' }, { from: 't', to: 'd' }, { from: 'd', to: 'a' }]
        },
        { t: 'callout', kind: 'key', q: true, x: 'A TCP ack only says the packet reached the OS. To be sure a request was *handled* you need a positive response from the **application** itself. And since errors are optional (you may get nothing at all), always plan for the no-answer case.' },
        { t: 'callout', kind: 'gotcha', title: 'Limping nodes', x: 'A node can be neither dead nor healthy. The classic example: a gigabit NIC that silently drops to about 1 Kb/s because of a driver bug. It answers pings, passes health checks, and wrecks every request routed to it. Latency-aware health checks catch this better than yes/no pings.' },
        { t: 'callout', kind: 'real', x: 'Load-balancer health checks, Kubernetes liveness and readiness probes, and ZooKeeper/etcd session timeouts are all variants of “no answer in time, so assume it’s gone”.' }
      ]
    },
    {
      id: 'timeouts-unbounded-delays',
      title: 'Timeouts and unbounded delays',
      tldr: 'There is no “right” timeout. Too long and failover is slow; too short and slow nodes are falsely declared dead, which shifts load onto others and can cascade. Queueing makes delays unbounded.',
      points: [
        'Long timeout: slow to detect real failures. Short timeout: false positives on mere slowness.',
        'A false “dead” verdict can run an action twice and push load onto healthy nodes (cascading failure).',
        'If delay were bounded by `d` and processing by `r`, a timeout of `2d + r` would be exact. Real systems give you neither bound.',
        'Delay variance comes mostly from queues: switches, busy CPUs, paused VMs, TCP flow control, noisy neighbours.',
        'Measure real round-trip times, or let an adaptive detector (Phi accrual) tune itself.'
      ],
      blocks: [
        { t: 'p', x: 'If a timeout is the only way to detect a fault, how long should it be? A **long timeout** means users stare at spinners (or errors) while you wait to declare a node dead. A **short timeout** reacts fast, but one load spike makes a perfectly healthy node look dead.' },
        { t: 'p', x: 'Falsely declaring a node dead is nastier than it sounds. If the node was mid-way through sending an email and someone else takes over, the email goes out twice. And moving its work to other nodes adds load to nodes that may already be struggling, so they get slow, get declared dead, and everything falls over: a **cascading failure**.' },
        {
          t: 'compare',
          left: { title: 'Short timeout', sub: 'e.g. 200 ms', points: ['+ Real crashes noticed quickly', '- Healthy-but-slow nodes get kicked out', '- Load shifts to others → cascading failure', '- Actions may be performed twice'] },
          right: { title: 'Long timeout', sub: 'e.g. 30 s', points: ['+ Tolerates GC pauses and traffic spikes', '- Users wait a long time before failover', '- Dead node keeps receiving traffic', '- Capacity is wasted during the wait'] }
        },
        { t: 'widget', name: 'timeouts', q: true, cap: 'Try: raise the congestion slider, then move the timeout and watch false positives trade against detection time.' },
        { t: 'callout', kind: 'note', title: 'The fictional bounded network', x: 'Imagine every packet is delivered within `d` or lost, and a live node always responds within `r`. Then any successful request gets its answer within `2d + r`, and silence after that really means failure. Real systems have **neither** guarantee: asynchronous networks have unbounded delay, and servers can’t promise a maximum processing time.' },
        { t: 'h', x: 'Where the variable delay comes from: queueing' },
        { t: 'p', x: 'Like travel time on roads, network delay varies mostly because of **queues**. Packets wait at several points on their way, and the waits get dramatically longer as utilisation approaches 100%.' },
        {
          t: 'flow', q: true, cols: 4, rows: 1,
          cap: 'Every hop has a queue. Add them up and the round-trip time has a long, unpredictable tail.',
          nodes: [
            { id: 'snd', label: 'Sender', sub: 'TCP flow control\nholds data back', col: 0, row: 0, color: 'teal' },
            { id: 'sw', label: 'Switch queue', sub: 'many senders,\none output port', col: 1, row: 0, color: 'amber' },
            { id: 'os', label: 'Receiver OS', sub: 'all cores busy:\nrequest waits', col: 2, row: 0, color: 'amber' },
            { id: 'app', label: 'Application', sub: 'paused? GC? VM\nstolen by a neighbour?', col: 3, row: 0, color: 'red' }
          ],
          edges: [
            { from: 'snd', to: 'sw' }, { from: 'sw', to: 'os' }, { from: 'os', to: 'app' }
          ]
        },
        {
          t: 'ul',
          items: [
            '**Switch queues:** if ports 1, 2 and 4 all send to port 3, the switch feeds them one at a time. If the queue overflows, the packet is dropped and must be resent, even though the network is “fine”.',
            '**CPU queues:** a packet that arrives while all cores are busy waits in the OS until the app can read it.',
            '**Virtualisation:** a VM can be descheduled for tens of ms while another VM uses the core; incoming data just piles up.',
            '**TCP itself:** flow control throttles the sender (queueing before the wire), and a lost packet costs a retransmission timeout that the application experiences as plain latency.',
            '**Noisy neighbours:** in clouds, links, NICs and CPUs are shared, so someone else’s batch job becomes your latency spike.'
          ]
        },
        { t: 'callout', kind: 'warn', x: 'Queueing delay explodes when a system is close to capacity: a system with headroom drains queues quickly, a saturated one builds long queues in seconds. Timeouts tuned in quiet times fail first at peak traffic, exactly when you need failure detection to be sane.' },
        { t: 'h', x: 'Choosing a timeout in practice' },
        {
          t: 'steps',
          items: [
            { title: 'Measure', x: 'record round-trip times for a long period and across many machines to learn the real distribution and jitter.' },
            { title: 'Pick a trade-off', x: 'choose a timeout from that distribution based on how bad a false positive is versus a slow failover for your application.' },
            { title: 'Go adaptive', x: 'better still, continuously measure response times and variance and adjust automatically, e.g. with a **Phi accrual failure detector**.' }
          ]
        },
        { t: 'callout', kind: 'real', x: 'Phi accrual failure detectors are used in Akka and Cassandra. TCP’s own retransmission timeout works on a similar principle: it adapts to measured round-trip times.' },
        {
          t: 'details', title: 'Go deeper: TCP vs UDP',
          blocks: [
            { t: 'p', x: 'Latency-sensitive applications such as video calls and VoIP often use UDP. UDP has no flow control and no retransmission, so it avoids some sources of variable delay (though not switch queues or scheduling delays). It suits data that is worthless once late: a lost audio packet becomes a moment of silence rather than a retransmission that arrives too late to be played.' }
          ]
        },
        { t: 'callout', kind: 'interview', x: '“What should the timeout be?” is a trap question. Answer: “It depends on the latency distribution and the cost of a false positive; I’d use an adaptive detector, add jitter and backoff on retries, and make the failover action safe to run twice.”' }
      ]
    },
    {
      id: 'sync-vs-async-networks',
      title: 'Synchronous vs asynchronous networks',
      tldr: 'Phone networks give guaranteed bandwidth and bounded delay by reserving a circuit per call. The internet shares the wire dynamically for utilisation, so queueing and unbounded delay are the price of being cheap.',
      points: [
        'Circuit switching (old phone network) reserves bandwidth end to end: no queueing, bounded delay.',
        'Packet switching (IP, Ethernet) shares links dynamically, so queues form and delay is unbounded.',
        'Packets win for **bursty** traffic: files, web pages and emails don’t need constant bandwidth.',
        'Bounded delay is possible (QoS, admission control, InfiniBand) but costs utilisation, so it isn’t on in the cloud.',
        'Variable delay is an economic trade-off, not a law of nature.'
      ],
      blocks: [
        { t: 'p', x: 'The fixed-line telephone network almost never drops or delays your voice. Wouldn’t it be nice if data centres worked the same way and we could simply rely on a maximum delay? To see why they don’t, compare how the two kinds of networks share a wire.' },
        {
          t: 'compare', q: true,
          left: { title: 'Circuit switched (phone)', sub: 'synchronous: fixed slot per call', points: ['+ Bandwidth reserved along the whole route for the call’s duration', '+ No queueing, so delay is bounded', '- Idle reservation is wasted for everyone else', '- Bursty transfers need a guessed allocation: too low is slow, too high may be refused'] },
          right: { title: 'Packet switched (IP, Ethernet)', sub: 'asynchronous: share dynamically', points: ['+ Uses whatever capacity is free right now', '+ Great for bursts (web pages, files, emails)', '+ Higher utilisation, so cheaper per byte', '- Packets queue, so delay is unbounded'] }
        },
        {
          t: 'flow', cols: 4, rows: 3,
          cap: 'Top: a circuit gives each call its own reserved lane. Bottom: packets from many senders share one link and queue up when it is busy.',
          nodes: [
            { id: 'ca', label: 'Caller A', col: 0, row: 0, color: 'teal', shape: 'round' },
            { id: 'ci', label: 'Reserved slot', sub: '16 bits / 250 µs,\nalways yours', col: 1.5, row: 0, color: 'green' },
            { id: 'cb', label: 'Caller B', col: 3, row: 0, color: 'teal', shape: 'round' },
            { id: 's1', label: 'Sender 1', col: 0, row: 1.3, color: 'teal', shape: 'round' },
            { id: 's2', label: 'Sender 2', col: 0, row: 2.3, color: 'teal', shape: 'round' },
            { id: 'q', label: 'Shared link', sub: 'queue forms when busy', col: 1.5, row: 1.8, color: 'amber' },
            { id: 'rx', label: 'Receiver', col: 3, row: 1.8, color: 'teal', shape: 'round' }
          ],
          edges: [
            { from: 'ca', to: 'ci' }, { from: 'ci', to: 'cb' },
            { from: 's1', to: 'q' }, { from: 's2', to: 'q' }, { from: 'q', to: 'rx' }
          ]
        },
        { t: 'p', x: 'A TCP connection is not a circuit. A circuit reserves a fixed amount of bandwidth that nobody else may use; TCP grabs whatever is free, adapts as conditions change and uses nothing while idle. Ethernet and IP simply have no concept of a circuit, and that is a feature, not an oversight.' },
        { t: 'p', x: 'Hybrids exist. ATM tried to merge both worlds and InfiniBand adds link-level flow control to reduce queueing. With careful **quality of service** (packet prioritisation) and **admission control** (rate-limiting senders) you can emulate circuits on a packet network and get statistically bounded delay. But none of this is available to you in a public cloud or over the internet.' },
        { t: 'h', x: 'Latency versus utilisation' },
        { t: 'p', x: 'Variable delay is the flip side of dynamic resource sharing. The same trade-off shows up everywhere: threads sharing a CPU wait in a run queue, VMs share cores, services share a network. Static partitioning gives guarantees; dynamic sharing gives efficiency.' },
        {
          t: 'table', q: true,
          head: ['', 'Static partitioning', 'Dynamic sharing'],
          rows: [
            ['Network', 'Circuit: reserved bandwidth', 'Packets: shared wire'],
            ['CPU', 'Fixed cycles per thread, real-time OS', 'Time-slicing, run queues'],
            ['Latency', '✓ Guaranteed, predictable', '✗ Variable, unbounded tail'],
            ['Utilisation / cost', '✗ Wasted when idle, expensive', '✓ High utilisation, cheap']
          ],
          cap: 'Every cloud provider picked the right column. You inherit its latency tail.'
        },
        { t: 'callout', kind: 'key', x: 'Unbounded delays are not a law of physics; they are a **cost/benefit choice**. Because multi-tenant datacentres and the internet are packet-switched with no delay guarantees, there is no “correct” timeout, only ones you determine experimentally.' }
      ]
    },
    {
      id: 'monotonic-vs-time-of-day',
      title: 'Monotonic vs time-of-day clocks',
      tldr: 'Every machine has two clocks. Time-of-day answers “what date is it?” but can jump. Monotonic only goes forward and is for measuring durations on one machine.',
      points: [
        '**Time-of-day** (wall clock, `CLOCK_REALTIME`, `currentTimeMillis`): date and time since the 1970 epoch; synced by NTP; can jump backwards.',
        '**Monotonic** (`CLOCK_MONOTONIC`, `nanoTime`): always moves forward; only differences mean anything.',
        'Measure timeouts, latencies and elapsed time with the monotonic clock, never the wall clock.',
        'Never compare monotonic readings across machines; the absolute value is arbitrary.',
        'NTP may *slew* (speed up or slow down by up to 0.05%) a monotonic clock but never makes it jump.'
      ],
      blocks: [
        { t: 'p', x: 'Software constantly asks time questions. Some are **durations** (has this request timed out? what’s the p99 latency?), others are **points in time** (when was this article published? when does the cache entry expire?). Computers provide two different clocks, and they are good at opposite jobs.' },
        {
          t: 'table', q: true,
          head: ['', 'Time-of-day clock', 'Monotonic clock'],
          rows: [
            ['Answers', '“What date and time is it?”', '“How much time passed between these two moments?”'],
            ['Typical API', '`clock_gettime(CLOCK_REALTIME)`, Java `System.currentTimeMillis()`, Python `time.time()`', '`clock_gettime(CLOCK_MONOTONIC)`, Java `System.nanoTime()`, Python `time.monotonic()`'],
            ['Value', 'Seconds since the epoch (1 Jan 1970 UTC), leap seconds ignored', 'Arbitrary (e.g. nanoseconds since boot)'],
            ['Can jump?', '✗ Yes: NTP resets, leap seconds, manual changes', '✓ Never goes backwards'],
            ['Comparable across machines?', '~ Roughly, if NTP is healthy', '✗ Meaningless'],
            ['Use for', 'Timestamps shown to humans, calendar events', 'Timeouts, latency measurement, rate limiting']
          ]
        },
        { t: 'h', x: 'Worked example: why wall clocks break durations' },
        {
          t: 'table',
          head: ['Real moment', 'Wall clock reads', 'Monotonic reads'],
          rows: [
            ['Request starts', '12:00:00', '5000.0 s'],
            ['10 s later; NTP has just stepped the clock back 3 s', '11:59:57', '5010.0 s'],
            ['Measured duration', '✗ −3 s (negative!)', '✓ 10 s']
          ],
          cap: 'A timeout computed from the wall clock could fire instantly or never.'
        },
        {
          t: 'code', lang: 'python', cap: 'Same code, one line different, very different failure modes.',
          x: 'import time\n\n# ✗ wall clock: can jump when NTP corrects it\nstart = time.time()\ndo_work()\nelapsed = time.time() - start      # may be negative or huge\n\n# ✓ monotonic: only the *difference* is meaningful\nstart = time.monotonic()\ndo_work()\nelapsed = time.monotonic() - start'
        },
        { t: 'callout', kind: 'key', q: true, x: '**Durations → monotonic clock. Points in time → time-of-day clock (and don’t trust it for ordering events across machines, see below).** Monotonic clocks need no synchronisation between nodes, which is exactly why they are safe for local timeouts in a distributed system.' },
        { t: 'callout', kind: 'real', x: 'Go’s `time.Now()` carries a monotonic reading and uses it automatically for `Sub`/`Since`; Java gives you the two clocks as separate calls; Linux exposes both via `clock_gettime`. Resolution is usually microseconds or better for monotonic; time-of-day was coarse on old systems (10 ms steps on older Windows).' },
        { t: 'callout', kind: 'note', x: 'Multi-socket servers may have one timer per CPU, and the OS works to present a single monotonic view across them. It usually succeeds, but take the guarantee with a pinch of salt.' }
      ]
    },
    {
      id: 'clock-sync-accuracy',
      title: 'Clock synchronisation and accuracy',
      tldr: 'Quartz clocks drift, NTP is only as accurate as the network allows, servers lie, and leap seconds and VM pauses distort time. Without serious investment, assume tens to hundreds of ms of error.',
      points: [
        'Quartz drift: Google assumes 200 ppm, which is ~6 ms per 30 s or ~17 s per day without resync.',
        'NTP accuracy is limited by network delay: ≥ ~35 ms best case over the internet, ~1 s spikes under congestion.',
        'Time servers can be wrong (hours off), firewalls can silently block NTP, and leap seconds break assumptions.',
        'VMs and untrusted devices (phones, embedded) make local clocks even less trustworthy.',
        'Microsecond accuracy is possible (GPS + PTP) but takes real money and monitoring.'
      ],
      blocks: [
        { t: 'p', x: 'Monotonic clocks need no synchronisation. Time-of-day clocks are useless unless they are set from NTP or another external source, and that is where the trouble starts: both the hardware and the protocol are far less accurate than most developers assume.' },
        {
          t: 'table', q: true,
          head: ['What goes wrong', 'Effect'],
          rows: [
            ['**Quartz drift** (depends on temperature)', 'Google assumes 200 ppm: ~6 ms per 30 s between syncs, ~17 s if synced once a day'],
            ['**Too far from NTP** server', 'Client refuses to sync or the clock is forcibly reset; software sees time jump'],
            ['**Firewall blocks NTP**', 'Goes unnoticed for a long time while the clock drifts away'],
            ['**Network delay** during sync', 'Internet best case ≈ 35 ms error; congestion spikes to ~1 s'],
            ['**Wrong NTP servers**', 'Some report time hours off; clients query several and discard outliers'],
            ['**Leap seconds**', 'A minute with 59 or 61 seconds crashes software that assumes 60'],
            ['**Virtual machines**', 'A VM paused while another uses the core sees the clock jump forward'],
            ['**Devices you don’t control**', 'Users set phone clocks to the past or future on purpose']
          ],
          cap: 'Hardware clocks and NTP are fickle beasts.'
        },
        {
          t: 'seq', cap: 'Why NTP can’t beat the network: the client can’t know how long the reply spent in transit.',
          actors: [{ name: 'Client', color: 'teal' }, { name: 'NTP server', color: 'blue' }],
          steps: [
            { from: 'Client', to: 'NTP server', label: 'what time is it?', slow: true },
            { from: 'NTP server', to: 'NTP server', label: 'read own clock' },
            { from: 'NTP server', to: 'Client', label: '10:00:00.000', dashed: true, slow: true },
            { note: 'Reply was delayed by queueing; client must guess how long. Error is up to about half the round trip.', over: ['Client', 'NTP server'], color: 'amber' }
          ]
        },
        { t: 'callout', kind: 'example', title: 'Drift in numbers', x: '200 ppm means 200 µs of error per second. Over a day that is 200e-6 × 86,400 s ≈ **17 seconds**. Resync every 30 s and the drift alone is still 200e-6 × 30 = **6 ms**, before counting network error. Two nodes that were “in sync” a moment ago can easily disagree by more than a typical network round trip.' },
        { t: 'p', x: 'Leap seconds deserve a note because they have crashed big systems: a minute can have 59 or 61 seconds, which breaks timing assumptions. The most sane defence is **smearing**: let NTP servers “lie” by stretching the adjustment gradually over a day. NTP server behaviour still varies in practice, so know what your servers do.' },
        { t: 'callout', kind: 'real', x: 'Google and AWS both smear leap seconds. For very high accuracy, finance uses GPS receivers plus the Precision Time Protocol (PTP): the EU’s MiFID II rules required high-frequency traders to stay within 100 µs of UTC. It works, but takes serious expertise; a misconfigured NTP daemon or firewall rule and the error balloons.' },
        { t: 'callout', kind: 'interview', x: 'If a design needs “the same time on all nodes”, say how accurate it must be and where that accuracy comes from. “NTP” is a weak answer; “NTP plus monitoring offsets and evicting nodes that drift” or “bounded uncertainty like TrueTime” is a strong one.' }
      ]
    },
    {
      id: 'clock-ordering-lww',
      title: 'Relying on clocks: timestamps for ordering',
      tldr: 'Wall-clock timestamps can’t reliably order events across machines. Last-write-wins silently drops writes when clocks are slightly off. Use logical clocks or version vectors to order events.',
      points: [
        'Bad clocks fail silently: no crash, just gradually wrong timestamps and quiet data loss.',
        'LWW picks the “newest” timestamp; with even 3 ms skew a causally later write can lose.',
        'LWW can’t tell concurrent writes from sequential ones, and ties need a tiebreaker that can also break causality.',
        'To order events correctly the clock must be far more accurate than the network delay, which NTP is not.',
        'Logical clocks (counters, version vectors) order events by causality without measuring time.'
      ],
      blocks: [
        { t: 'p', x: 'Clocks look simple and are easy to use, so they get relied on. Part of the danger is that bad clocks don’t crash anything: a broken CPU or network is noticed immediately, but a drifting quartz or misconfigured NTP client lets everything seem fine. If software depends on synchronised clocks, the result is usually **silent, subtle data loss**, not an outage.' },
        { t: 'p', x: 'The most tempting misuse is ordering events across nodes: “which of these two writes came last?”. Here is a multi-leader database where it goes wrong even though the clocks are within 3 ms of each other, better than most real deployments.' },
        {
          t: 'seq', q: true,
          cap: 'Client B’s increment is clearly later, but gets an earlier timestamp. Node 2 keeps x = 1 and silently drops x = 2.',
          actors: [{ name: 'Client A', color: 'teal' }, { name: 'Node 1', color: 'blue' }, { name: 'Node 2', color: 'gray' }, { name: 'Node 3', color: 'blue' }, { name: 'Client B', color: 'teal' }],
          steps: [
            { from: 'Client A', to: 'Node 1', label: 'x = 1' },
            { note: 'ts = 42.004', over: ['Node 1'], color: 'amber' },
            { from: 'Node 1', to: 'Node 3', label: 'replicate x = 1', color: 'blue', dashed: true },
            { from: 'Client B', to: 'Node 3', label: 'x = x + 1  (now 2)' },
            { note: 'ts = 42.003 (clock 1 ms behind)', over: ['Node 3'], color: 'amber' },
            { from: 'Node 3', to: 'Node 2', label: 'x = 2 @ 42.003', color: 'blue', dashed: true },
            { from: 'Node 1', to: 'Node 2', label: 'x = 1 @ 42.004', color: 'blue', dashed: true },
            { note: 'Last-write-wins: 42.004 > 42.003 so keep x = 1. B’s write is lost without an error.', over: ['Node 2'], color: 'red' }
          ]
        },
        { t: 'widget', name: 'clocks', q: true, cap: 'Try: let node A’s clock run a few ms ahead of node B’s and see which write LWW keeps. Then switch to the logical clock / version, and scroll down for the TrueTime-interval part.' },
        { t: 'p', x: 'This conflict-resolution strategy is **last write wins** (LWW). It is widely used in multi-leader and leaderless databases such as Cassandra and Riak, with timestamps generated on either the server or the client. It has three fundamental problems:' },
        {
          t: 'ol',
          items: [
            '**Writes vanish.** A node whose clock lags cannot overwrite values written by a node with a fast clock until the skew has elapsed, and the application never hears about the dropped data.',
            '**It can’t see causality.** LWW can’t distinguish “B wrote right after reading A’s write” from “A and B wrote truly concurrently without knowing about each other”. Detecting that needs version vectors.',
            '**Ties.** Two nodes may stamp the same millisecond. A random tiebreaker resolves it but can again violate causality.'
          ]
        },
        { t: 'callout', kind: 'warn', title: 'A packet can arrive before it was sent', x: 'Even with tightly synchronised NTP, a packet sent at 100 ms by the sender’s clock can arrive at 99 ms by the receiver’s clock. To order events by wall clock you need clock error well below network delay, and NTP’s accuracy is limited by that very network delay.' },
        {
          t: 'compare',
          left: { title: 'Physical clocks', sub: 'time-of-day and monotonic', points: ['+ Tell you about real durations and dates', '- Drift, skew and jump', '- Can’t order events across nodes safely'] },
          right: { title: 'Logical clocks', sub: 'counters, version vectors', points: ['+ Track only before/after, which is what ordering needs', '+ Safe regardless of drift', '- Say nothing about wall-clock time'] }
        },
        { t: 'callout', kind: 'tip', x: 'If you must use clock-reliant software, **monitor clock offsets between all machines** and evict any node that drifts too far. You want to notice a broken clock before it silently corrupts data.' },
        {
          t: 'details', title: 'Go deeper: ID generators like Snowflake',
          blocks: [{ t: 'p', x: 'Distributed ID generators such as Twitter’s Snowflake allocate blocks of the ID space to nodes and produce *approximately* increasing unique IDs at scale. They don’t guarantee an order consistent with causality, because blocks are handed out on a longer timescale than reads and writes happen. Good enough for primary keys, not for correctness-critical ordering.' }]
        },
        { t: 'callout', kind: 'interview', x: '“How do you resolve conflicting writes?” Don’t stop at LWW. Say: “LWW with wall-clock timestamps can drop acknowledged writes under clock skew, so I’d use version vectors or a single leader, and accept LWW only where losing a write is fine (e.g. a cache).”' }
      ]
    },
    {
      id: 'truetime-snapshots',
      title: 'Confidence intervals, TrueTime & global snapshots',
      tldr: 'A clock reading is not a point but a range. Spanner’s TrueTime returns [earliest, latest]; if two intervals don’t overlap their order is certain, and Spanner waits out the uncertainty before committing.',
      points: [
        'Microsecond digits in a timestamp are fake precision when the real error is milliseconds.',
        'Most APIs hide the uncertainty; **TrueTime** exposes it as `[earliest, latest]`.',
        'Non-overlapping intervals prove ordering; overlapping ones mean “can’t tell”.',
        'Spanner deliberately waits (“commit wait”) for the interval length so later transactions can’t overlap.',
        'Google keeps the wait short (~7 ms) with GPS receivers or atomic clocks in each datacentre.'
      ],
      blocks: [
        { t: 'p', x: 'You can read a clock with nanosecond resolution, but that says nothing about accuracy. With an NTP server on the public internet, tens of ms is about the best you can hope for, and congestion can push the error past 100 ms. So think of a reading as a **range** with a confidence level: “95% sure it’s between 10.3 and 10.5 seconds past the minute”. Anything finer than the range is noise.' },
        { t: 'p', x: 'Unfortunately, `clock_gettime()` hands you one number and no error bar, so you can’t tell whether the uncertainty is five milliseconds or five years. A famous exception is Google’s **TrueTime** API in Spanner: you ask for the time and get back two values, `earliest` and `latest`, with the true time guaranteed to lie between them. The width depends on how long ago the local quartz was last corrected by a reference clock.' },
        {
          t: 'table', q: true,
          head: ['Interval A', 'Interval B', 'Overlap?', 'Conclusion'],
          rows: [
            ['[10.0, 10.2]', '[10.3, 10.5]', 'No', '✓ B definitely happened after A'],
            ['[10.0, 10.4]', '[10.3, 10.5]', 'Yes', '✗ Can’t tell which came first']
          ],
          cap: 'The only safe comparison: A.latest < B.earliest.'
        },
        { t: 'h', x: 'Using it: global snapshots in Spanner' },
        { t: 'p', x: 'Snapshot isolation (chapter 7) needs a transaction ID that only goes up and respects causality: if B read A’s write, B’s ID must be larger. On one node a counter does the job. Across many nodes and datacentres, a global counter is a coordination bottleneck for lots of small transactions.' },
        { t: 'p', x: 'Using synchronised timestamps as transaction IDs avoids the coordination, if the uncertainty can be handled. Spanner does this: before committing a read-write transaction it **waits for the length of the uncertainty interval**. After that wait, any transaction that could possibly read the data has an interval entirely after the commit timestamp, so their intervals can’t overlap.' },
        {
          t: 'seq', q: true,
          cap: 'Commit wait: Spanner burns a few milliseconds so timestamps are guaranteed to reflect causality.',
          actors: [{ name: 'Txn T1', color: 'teal' }, { name: 'Spanner', color: 'blue' }, { name: 'Later txn T2', color: 'teal' }],
          steps: [
            { from: 'Txn T1', to: 'Spanner', label: 'commit' },
            { from: 'Spanner', to: 'Spanner', label: 'ts = TT.now().latest' },
            { note: 'Commit wait: hold until TT.now().earliest > ts (about the clock uncertainty, ~7 ms)', over: ['Txn T1', 'Spanner'], color: 'amber' },
            { from: 'Spanner', to: 'Txn T1', label: 'committed @ ts', dashed: true, color: 'green' },
            { from: 'Later txn T2', to: 'Spanner', label: 'start, read x' },
            { note: 'T2’s interval begins after ts, so it sees T1 and the order is provable', over: ['Spanner', 'Later txn T2'], color: 'green' }
          ]
        },
        { t: 'callout', kind: 'tip', x: 'The interactive widget in the previous topic has a TrueTime-style section: widen the clock uncertainty and watch two writes’ intervals start to overlap, which is the point where you can no longer say which came first.' },
        { t: 'callout', kind: 'key', x: 'Trade-off: the **narrower the clock uncertainty, the shorter the commit wait**, so Google spends money on GPS receivers and atomic clocks per datacentre to get ~7 ms. Cheap clocks would make every write painfully slow.' },
        { t: 'callout', kind: 'real', x: 'Spanner (and Cloud Spanner) is the flagship user of TrueTime. Using clock synchronisation for distributed transactions is still rare outside Google. CockroachDB has no atomic clocks, so it works with a configurable maximum clock offset (500 ms by default) and nodes that drift too far from the others shut themselves down.' },
        { t: 'callout', kind: 'interview', x: 'If asked “how does Spanner get external consistency?”: “TrueTime exposes clock uncertainty as an interval; Spanner assigns commit timestamps and waits out the uncertainty (commit wait) so that non-overlapping intervals imply real-time order.”' }
      ]
    },
    {
      id: 'process-pauses',
      title: 'Process pauses',
      tldr: 'A process can freeze for seconds or minutes (GC, VM suspend, swap, SIGSTOP) at any line of code and never notice. Anything that assumes “I checked a moment ago, so it’s still true” is unsafe.',
      points: [
        'Pauses come from stop-the-world GC, VM suspension/live migration, CPU steal, slow disk I/O, swapping, SIGSTOP.',
        'A paused node can be declared dead, replaced, and then wake up still believing it’s in charge.',
        'Check-then-act on a lease or clock is a race, even with perfect clocks.',
        'Hard real-time guarantees exist (airbags) but cost enormous effort and throughput; servers don’t get them.',
        'Mitigate GC by treating it as a planned outage: drain traffic, collect, resume (or restart often).'
      ],
      blocks: [
        { t: 'p', x: 'Say a database has one leader per partition, and only the leader may accept writes. How does a leader know it is still the leader? A common answer is a **lease**: a lock with a timeout, granted by the other nodes. The leader keeps renewing it; if the leader dies, the lease lapses and someone else takes over. Now look at a typical request loop.' },
        {
          t: 'code', lang: 'java', cap: 'It looks careful. It has two bugs.',
          x: 'while (true) {\n    request = nextRequest();\n\n    // keep at least 10 s of lease in hand\n    if (lease.expiryMillis - System.currentTimeMillis() < 10_000) {\n        lease = lease.renew();\n    }\n\n    if (lease.isValid()) {\n        process(request);   // what if we froze 15 s right before this line?\n    }\n}'
        },
        {
          t: 'ol',
          items: [
            '**It relies on synchronised clocks.** The expiry time was computed on another machine but is compared to the local wall clock.',
            '**Check-then-act has a gap.** Even if you switch to a local monotonic clock, nothing guarantees little time passes between checking the lease and acting on it.'
          ]
        },
        {
          t: 'flow', q: true, cols: 3, rows: 2,
          cap: 'The paused thread doesn’t know it was paused. By the time it acts, the world has moved on.',
          nodes: [
            { id: 'chk', label: 'Check lease', sub: '10 s still left. Valid!', col: 0, row: 0, color: 'green' },
            { id: 'pz', label: 'Frozen for 15 s', sub: 'GC · VM · swap, then wakes', col: 1, row: 0, color: 'amber' },
            { id: 'act', label: 'process(request)', sub: 'lease already expired', col: 2, row: 0, color: 'red' },
            { id: 'oth', label: 'Another node', sub: 'took over as leader', col: 1, row: 1.2, color: 'blue' }
          ],
          edges: [
            { from: 'chk', to: 'pz' }, { from: 'pz', to: 'act' },
            { from: 'oth', to: 'act', label: 'two leaders!', color: 'red', style: 'dashed' }
          ]
        },
        { t: 'h', x: 'Why would a thread freeze that long?' },
        {
          t: 'table',
          head: ['Cause', 'What happens'],
          rows: [
            ['Stop-the-world **GC**', 'All threads halt; pauses of minutes have been seen. Even “concurrent” collectors must stop the world occasionally'],
            ['**VM suspend / live migration**', 'Whole machine frozen, memory saved or copied; length is arbitrary'],
            ['**Steal time** / context switch', 'The hypervisor runs another VM on your core; heavy load means long run queues'],
            ['**Synchronous disk I/O**', 'Even hidden: a lazy class load or a network disk (EBS) can stall you; I/O and GC pauses stack'],
            ['**Swapping / thrashing**', 'A plain memory access becomes a page fault to disk; servers often disable paging for this reason'],
            ['**SIGSTOP** (Ctrl-Z)', 'Process gets no CPU until SIGCONT, and an operator might send it by accident'],
            ['Laptop lid closed', 'End-user devices suspend at any moment']
          ],
          cap: 'Any of these can preempt a thread at any line and resume it later without it noticing.'
        },
        { t: 'callout', kind: 'key', q: true, x: '**A node must assume it can be paused at any point, for any length of time.** While it sleeps the rest of the cluster moves on, may declare it dead, and it only notices when it next looks at a clock. Mutexes and atomics don’t help: there is no shared memory, only unreliable messages.' },
        { t: 'h', x: 'Response-time guarantees: is real-time really real?' },
        { t: 'p', x: 'Pauses can be eliminated, if you try hard enough. Safety-critical software such as airbag controllers, flight control and robots has **hard deadlines**: missing one means failure. That requires a real-time OS with guaranteed CPU slices, documented worst-case execution time for every library call, restricted or no dynamic memory allocation, and vast testing.' },
        {
          t: 'compare',
          left: { title: 'Hard real-time', sub: 'embedded, safety-critical', points: ['+ Provable deadlines in all circumstances', '- Restricts languages, libraries, tools', '- Very expensive; often lower throughput', 'Not the same as “high-performance”'] },
          right: { title: '“Real-time” on the web', sub: 'push updates, stream processing', points: ['No hard deadline, just “fast and fresh”', '+ Cheap, general-purpose stack', '- Must tolerate pauses and clock instability', 'This is what your servers are'] }
        },
        { t: 'h', x: 'Limiting the damage from GC' },
        { t: 'p', x: 'You can soften pauses without real-time guarantees. Runtimes can often predict when a GC is coming, so the idea is to treat it like a **brief planned outage**:' },
        {
          t: 'steps',
          items: [
            { title: 'Runtime warns', x: 'the node says “I need a GC soon”.' },
            { title: 'Drain', x: 'the load balancer stops sending it new requests while it finishes in-flight ones.' },
            { title: 'Collect', x: 'GC runs with no requests in progress, so clients never see the pause and tail latency drops.' },
            { title: 'Rejoin', x: 'node goes back into rotation.' }
          ]
        },
        { t: 'p', x: 'A variant: use GC only for short-lived objects (cheap to collect) and **restart processes periodically**, one at a time, before long-lived objects accumulate, just like a rolling upgrade. Some financial trading systems use these tricks. They reduce the impact of pauses; they never prove they’re gone, so correctness must not depend on them.' },
        { t: 'callout', kind: 'interview', x: 'When you propose leader leases or locks, mention process pauses yourself: “the old leader might wake up after its lease expired, so I’d add fencing tokens.” That’s the next topic.' }
      ]
    },
    {
      id: 'truth-is-majority',
      title: 'The truth is defined by the majority',
      tldr: 'A node can’t trust its own view: it may be the one that’s partitioned or paused. So decisions, including “node X is dead”, go to a vote, and a majority quorum’s verdict wins.',
      points: [
        'Asymmetric faults and GC pauses show a node can be alive yet be declared dead, and not know it.',
        'A single node can’t be the sole authority; it might fail or be wrong about itself.',
        'Use a **quorum**: a strict majority (> half). Only one majority can exist, so no conflicting decisions.',
        'If a majority declares you dead, you are dead; step down.',
        '3 nodes tolerate 1 failure, 5 tolerate 2: tolerating `f` failures takes `2f + 1` nodes.'
      ],
      blocks: [
        { t: 'p', x: 'Three nightmares show why a node can’t trust its own judgement:' },
        {
          t: 'cards',
          items: [
            { title: 'One-way link', x: 'A node receives everything but all its replies are dropped. Others stop hearing it, declare it dead, and it can only shout “I’m not dead!” into the void.' },
            { title: 'Semi-disconnected', x: 'It notices its messages are never acked and suspects the network, but still gets declared dead and can’t do anything about it.' },
            { title: 'Long GC pause', x: 'Threads freeze for a minute, everyone else buries it, then it wakes up thinking hardly any time passed and cheerfully carries on talking.' }
          ]
        },
        { t: 'p', x: 'The moral: a distributed system can’t depend on one node’s opinion, since that node may fail, or be wrong about itself, at any moment. So decisions are made by **voting** among nodes: a **quorum**. That covers even the decision “node X is dead”. If a quorum says so, X must be treated as dead *even though it feels very alive*, and it has to step down.' },
        {
          t: 'flow', q: true, cols: 4, rows: 2,
          cap: 'A network fault splits 5 nodes into 3 + 2. Only the side with a majority may make decisions, and there can never be two majorities.',
          nodes: [
            { id: 'n1', label: 'Node 1', col: 0, row: 0, color: 'green', shape: 'round' },
            { id: 'n2', label: 'Node 2', col: 1, row: 0, color: 'green', shape: 'round' },
            { id: 'n3', label: 'Node 3', col: 0.5, row: 1.3, color: 'green', shape: 'round' },
            { id: 'n4', label: 'Node 4', col: 3, row: 0, color: 'red', shape: 'round' },
            { id: 'n5', label: 'Node 5', col: 3, row: 1.3, color: 'red', shape: 'round' }
          ],
          groups: [
            { label: 'Majority: 3 of 5, can decide', nodes: ['n1', 'n2', 'n3'], color: 'green' },
            { label: 'Minority: must stall', nodes: ['n4', 'n5'], color: 'red' }
          ],
          edges: [
            { from: 'n1', to: 'n2', both: true, color: 'green' },
            { from: 'n1', to: 'n3', both: true, color: 'green' },
            { from: 'n2', to: 'n3', both: true, color: 'green' },
            { from: 'n4', to: 'n5', both: true, color: 'red' },
            { from: 'n2', to: 'n4', label: 'network fault', color: 'red', style: 'dashed', arrow: false },
            { from: 'n3', to: 'n5', color: 'red', style: 'dashed', arrow: false }
          ]
        },
        {
          t: 'table', q: true,
          head: ['Cluster size', 'Majority needed', 'Failures tolerated'],
          rows: [['3', '2', '1'], ['4', '3', '1'], ['5', '3', '2'], ['7', '4', '3']],
          cap: 'Majority = more than half. Even sizes add cost, not tolerance: 4 nodes survive no more failures than 3.'
        },
        { t: 'p', x: 'A majority quorum is both **available** (it keeps working when a few nodes fail) and **safe** (two disjoint majorities can’t exist, so no two conflicting decisions). Other quorum shapes exist, but strict majority is by far the most common. Chapter 9 builds consensus on exactly this idea.' },
        { t: 'callout', kind: 'real', x: 'etcd, ZooKeeper, Consul and Raft-based systems all use majority quorums, which is why they run with 3 or 5 (rarely 7) nodes and why losing the majority makes them stop accepting writes rather than guess.' },
        { t: 'callout', kind: 'interview', x: '“Why 3 or 5 nodes and not 4?” — “Quorum is a strict majority, so 4 nodes still tolerate only 1 failure but cost more and have more ways to split 2–2. Odd sizes give the best fault tolerance per node.”' }
      ]
    },
    {
      id: 'leader-lock-fencing',
      title: 'The leader, the lock & fencing tokens',
      tldr: 'A lease or lock alone can’t guarantee exclusivity: a paused holder wakes up and acts. Fix it with fencing tokens: each grant gets a higher number, and the **resource** rejects any write with an older one.',
      points: [
        'Many things must be unique: one leader per partition, one holder of a lock, one owner of a username.',
        'A node that *believes* it is the chosen one may no longer be: its lease expired during a pause.',
        'Without protection, the stale holder and the new holder both write, and data gets corrupted.',
        '**Fencing:** the lock service issues an ever-increasing token with each grant.',
        'The storage service tracks the highest token seen and rejects lower ones. It can’t rely on clients checking themselves.'
      ],
      blocks: [
        { t: 'p', x: 'Systems often need “exactly one”: one leader per partition (to avoid split brain), one client holding a lock on a file, one user registering a particular username. But a node believing it holds the role doesn’t mean a quorum agrees. It might have been the leader, been declared dead after a GC pause or network blip, and replaced; it just doesn’t know yet.' },
        { t: 'p', x: 'If such a node keeps acting as “the chosen one” and others believe it, the system does something wrong. This is not theoretical: HBase once had exactly this data-corruption bug. Here it is with a lease-protected file:' },
        {
          t: 'tabs', q: true,
          tabs: [
            {
              label: 'Broken: lease only',
              blocks: [{
                t: 'seq', q: true,
                cap: 'Client 1 is paused past its lease expiry, wakes up, and still writes. The file is corrupted.',
                actors: [{ name: 'Client 1', color: 'teal' }, { name: 'Lock service', color: 'purple' }, { name: 'Storage', color: 'blue' }, { name: 'Client 2', color: 'teal' }],
                steps: [
                  { from: 'Client 1', to: 'Lock service', label: 'get lease' },
                  { from: 'Lock service', to: 'Client 1', label: 'granted', dashed: true, color: 'green' },
                  { note: 'GC pause; lease expires', over: ['Client 1'], color: 'amber' },
                  { from: 'Client 2', to: 'Lock service', label: 'get lease' },
                  { from: 'Lock service', to: 'Client 2', label: 'granted', dashed: true, color: 'green' },
                  { from: 'Client 2', to: 'Storage', label: 'write' },
                  { note: 'wakes up, thinks lease is valid', over: ['Client 1'], color: 'amber' },
                  { from: 'Client 1', to: 'Storage', label: 'write (stale!)', color: 'red' },
                  { note: 'Both wrote: file corrupted', over: ['Storage'], color: 'red' }
                ]
              }]
            },
            {
              label: 'Fixed: fencing tokens',
              blocks: [{
                t: 'seq', q: true,
                cap: 'Every grant carries a higher token. Storage remembers the highest seen and rejects the stale write.',
                actors: [{ name: 'Client 1', color: 'teal' }, { name: 'Lock service', color: 'purple' }, { name: 'Storage', color: 'blue' }, { name: 'Client 2', color: 'teal' }],
                steps: [
                  { from: 'Lock service', to: 'Client 1', label: 'lease + token 33', dashed: true, color: 'green' },
                  { note: 'GC pause; lease expires', over: ['Client 1'], color: 'amber' },
                  { from: 'Lock service', to: 'Client 2', label: 'lease + token 34', dashed: true, color: 'green' },
                  { from: 'Client 2', to: 'Storage', label: 'write, token 34' },
                  { from: 'Storage', to: 'Client 2', label: 'ok', dashed: true, color: 'green' },
                  { note: 'highest token seen = 34', over: ['Storage'], color: 'blue' },
                  { from: 'Client 1', to: 'Storage', label: 'write, token 33', color: 'red' },
                  { from: 'Storage', to: 'Client 1', label: 'REJECTED: 33 < 34', dashed: true, color: 'red' }
                ]
              }]
            }
          ]
        },
        { t: 'widget', name: 'lease-fencing', q: true, cap: 'Try: run the 18 s pause with “Storage accepts any write” (corruption), then switch to “Fencing tokens checked” and run again.' },
        { t: 'p', x: 'A **fencing token** is just a number the lock service increments on every grant. Each client attaches its token to every request; the storage service remembers the highest token it has processed and refuses anything lower. The stale client is “fenced off” without having to realise it lost the lease.' },
        {
          t: 'code', lang: 'python', cap: 'The check lives in the resource, not in the client.',
          x: 'class Storage:\n    highest_token = 0\n\n    def write(self, token, data):\n        if token < self.highest_token:\n            raise Rejected(f"stale token {token} < {self.highest_token}")\n        self.highest_token = token\n        self.apply(data)'
        },
        { t: 'callout', kind: 'warn', x: 'The resource itself must **take an active role** and check tokens. Clients checking their own lock status is not enough, because the paused client believes it is fine. For stores with no token support you can sometimes smuggle the token into the file name. Making servers distrust clients is good practice anyway: clients are often run by people whose priorities differ from yours.' },
        { t: 'callout', kind: 'real', x: 'ZooKeeper provides monotonically increasing values (`zxid`, `cversion`) usable as fencing tokens; etcd’s revision numbers serve the same role. A plain Redis `SET NX PX` lock hands out no such token, so it is fine as an efficiency optimisation but not for correctness-critical mutual exclusion.' },
        { t: 'callout', kind: 'interview', x: 'For any design with a leader, lease or lock, ask: “what stops the old holder from acting after it’s been replaced?” Answer with an epoch / fencing token that the downstream resource checks. Raft terms and Kafka leader epochs are the same idea.' }
      ]
    },
    {
      id: 'byzantine-faults',
      title: 'Byzantine faults',
      tldr: 'We assume nodes may be slow or dead but never lie. Byzantine fault tolerance handles nodes that send arbitrary or malicious messages, needs > 2/3 honest nodes, and is rarely worth it inside your own datacentre.',
      points: [
        'Fencing tokens stop an *inadvertently* stale node; a node that deliberately lies could forge a token.',
        'Byzantine fault = node behaves arbitrarily or maliciously (the Byzantine Generals Problem).',
        'BFT protocols need more than two-thirds of nodes honest: 4 nodes tolerate 1 traitor.',
        'Relevant for aerospace (radiation bit flips) and blockchains / multi-party systems; not for typical backends.',
        'Cheap defences against *weak* lying: checksums, input validation, asking several NTP servers.'
      ],
      blocks: [
        { t: 'p', x: 'This book assumes nodes are **unreliable but honest**: they may be slow, dead or out of date, but a node that *does* answer is telling the truth as it knows it. Byzantine faults drop that assumption. A node may claim to have received a message it never got, or tell two peers different stories. The Byzantine Generals Problem asks how loyal generals can agree on a plan when some are traitors who send conflicting messages and you don’t know which.' },
        {
          t: 'flow', cols: 3, rows: 3,
          cap: 'A Byzantine node tells different peers different things; the honest ones can’t tell who’s lying.',
          nodes: [
            { id: 'x', label: 'Faulty node', sub: 'sends arbitrary data', col: 0, row: 1, color: 'red' },
            { id: 'a', label: 'Node A', sub: 'heard “commit”', col: 2, row: 0, color: 'blue' },
            { id: 'b', label: 'Node B', sub: 'heard “abort”', col: 2, row: 2, color: 'blue' }
          ],
          edges: [
            { from: 'x', to: 'a', label: 'commit', color: 'red' },
            { from: 'x', to: 'b', label: 'abort', color: 'red' },
            { from: 'a', to: 'b', label: 'who is lying?', style: 'dashed', both: true, color: 'amber' }
          ]
        },
        {
          t: 'table', q: true,
          head: ['Situation', 'Why', 'Need BFT?'],
          rows: [
            ['Flight-control computers', 'Radiation can corrupt memory/registers, and failure is catastrophic', '✓ Yes, with hardware support'],
            ['Blockchains / multi-organisation networks', 'Mutually distrusting parties, no central authority', '✓ Yes (that is what blockchains are)'],
            ['Your own datacentre', 'You control every node; radiation is negligible', '✗ No: too costly, trust your nodes'],
            ['Browsers and mobile clients', 'Users may be malicious', '✗ Not BFT: the server is the authority; validate input, escape output'],
            ['Software bugs or an attacker with one node', 'All nodes run the same code, so one exploit breaks all', '✗ BFT can’t help; use authentication, access control, encryption, firewalls']
          ],
          cap: 'In most server-side data systems the cost of BFT outweighs the benefit.'
        },
        { t: 'p', x: 'A system is Byzantine fault-tolerant if it keeps working correctly even when some nodes malfunction or disobey the protocol. The price is steep: protocols are complicated, and most need a **supermajority (more than two-thirds) of nodes to be correct**. With four nodes at most one may be faulty. To defend against *bugs* you would need independent implementations of the same software and hope the bug appears in only one.' },
        { t: 'h', x: 'Weak forms of lying: cheap and worth it' },
        {
          t: 'cards',
          items: [
            { title: 'Checksums', x: 'TCP/UDP checksums sometimes miss corrupted packets from bad hardware or buggy drivers; add application-level checksums.' },
            { title: 'Validate input', x: 'Check ranges and size limits on user input (public apps must; internal services should at least sanity-check).' },
            { title: 'Many NTP servers', x: 'Query several servers and take the range most agree on, so one wrong server is an outlier.' }
          ]
        },
        { t: 'callout', kind: 'key', x: 'Not full BFT, but pragmatic. These measures won’t stop a determined adversary; they catch honest mistakes: corruption, bugs and misconfiguration.' },
        { t: 'callout', kind: 'interview', x: 'If asked about Byzantine failures, say: “inside a trusted datacentre I assume crash faults and use authentication plus validation at the edge; BFT consensus only if participants don’t trust each other, e.g. a public blockchain.”' }
      ]
    },
    {
      id: 'system-models',
      title: 'System models',
      tldr: 'To reason about an algorithm you state what it may assume: timing (synchronous, partially synchronous, asynchronous) and node failures (crash-stop, crash-recovery, Byzantine). Partial synchrony + crash-recovery is the realistic default.',
      points: [
        'A **system model** is a formal list of what faults an algorithm tolerates.',
        'Timing: **synchronous** (bounded delays, unrealistic), **partially synchronous** (usually bounded, sometimes not), **asynchronous** (no timing assumptions, no timeouts).',
        'Node failures: **crash-stop** (gone forever), **crash-recovery** (returns; disk survives, memory lost), **Byzantine**.',
        'Best model of the real world: partially synchronous with crash-recovery.',
        'Algorithms can be *proven* correct within a model.'
      ],
      blocks: [
        { t: 'p', x: 'Algorithms have to work on lots of different hardware and software, so we can’t reason about every real fault individually. Instead we formalise a **system model**, an abstraction describing what an algorithm may assume. Within a model, correctness can be proven, which means reliable behaviour is achievable even if the underlying system promises very little. There are two axes: timing and node failures.' },
        {
          t: 'table', q: true,
          head: ['Axis', 'Model', 'Assumes', 'Realistic?'],
          rows: [
            ['Timing', '**Synchronous**', 'Bounded network delay, bounded pauses, bounded clock error (not zero, just never above a known limit)', '✗ No; unbounded delays and pauses do happen'],
            ['Timing', '**Partially synchronous**', 'Behaves synchronously *most* of the time, occasionally exceeds the bounds arbitrarily', '✓ Yes, matches most real systems'],
            ['Timing', '**Asynchronous**', 'No timing assumptions at all, not even clocks or timeouts', '~ Very restrictive but some algorithms exist'],
            ['Node failure', '**Crash-stop**', 'A node can only fail by crashing, and never returns', '~ Simple, a bit idealised'],
            ['Node failure', '**Crash-recovery**', 'Node may crash and come back; disk survives, memory is lost', '✓ Yes, the usual choice'],
            ['Node failure', '**Byzantine**', 'Nodes may do anything, including deceive', '~ Only for hostile or radiation-prone settings']
          ],
          cap: 'For most real systems, use partial synchrony + crash-recovery.'
        },
        {
          t: 'flow', cols: 4, rows: 1,
          cap: 'Timing models as a spectrum: the more you assume, the easier the algorithm and the less realistic the model.',
          nodes: [
            { id: 'sy', label: 'Synchronous', sub: 'strong assumptions', col: 0, row: 0, color: 'amber' },
            { id: 'ps', label: 'Partially synchronous', sub: 'realistic', col: 1.5, row: 0, color: 'green', w: 170 },
            { id: 'as', label: 'Asynchronous', sub: 'no assumptions', col: 3, row: 0, color: 'blue' }
          ],
          edges: [
            { from: 'sy', to: 'ps', label: 'relax bounds\nsometimes' },
            { from: 'ps', to: 'as', label: 'relax bounds\nentirely' }
          ]
        },
        { t: 'callout', kind: 'note', title: 'What “partially synchronous” means precisely', x: 'Network, process and clock behaviour are well bounded most of the time, and occasionally become arbitrarily bad. Crucially, the model assumes the system *eventually* returns to a synchronous state: an outage lasts a finite time and is then repaired. Liveness arguments (next topic) rely on that.' },
        { t: 'callout', kind: 'key', q: true, x: 'The most useful model for real systems: **partially synchronous + crash-recovery**. Timeouts work *usually*, so the algorithm may use them for progress, but it must stay **correct** even when they are wrong, and it must survive nodes that crash and reboot with only their disk intact.' },
        { t: 'callout', kind: 'interview', x: 'State your model out loud in a design: “I’m assuming crash-recovery nodes with durable disks, and a network that is usually timely but can partition.” Then say what you give up when the assumption fails.' }
      ]
    },
    {
      id: 'safety-liveness-reality',
      title: 'Correctness: safety, liveness & reality',
      tldr: 'An algorithm is correct if it satisfies its properties in its system model. Safety (“nothing bad ever happens”) must hold always; liveness (“something good eventually happens”) may need caveats. Real systems still break the model’s assumptions.',
      points: [
        'Specify correctness as properties, e.g. fencing tokens: uniqueness, monotonic sequence, availability.',
        '**Safety**: violation can be pinpointed in time and can’t be undone. It must hold in *all* situations.',
        '**Liveness**: usually contains “eventually”; may be conditional (e.g. only while a majority is up).',
        'Real systems violate model assumptions (corrupt disks, amnesia), so code for the “impossible” and alert a human.',
        'Proofs and testing complement each other.'
      ],
      blocks: [
        { t: 'p', x: 'How do you even say an algorithm is “correct”? Describe its **properties**. A sorting algorithm’s property: for any two outputs, the left one is smaller. For a fencing-token generator we might require:' },
        {
          t: 'ul',
          items: [
            '**Uniqueness:** no two requests receive the same token.',
            '**Monotonic sequence:** if request *x* finished before request *y* began, token(x) < token(y).',
            '**Availability:** any node that asks for a token and doesn’t crash eventually gets an answer.'
          ]
        },
        { t: 'p', x: 'The third property is of a different kind, and the difference is the key to reasoning about hard system models: the first two are **safety** properties, the third is a **liveness** property.' },
        {
          t: 'compare', q: true,
          left: { title: 'Safety', sub: '“nothing bad happens”', points: ['Uniqueness, monotonic sequence, “no two leaders in the same term”', 'If violated, you can point to the exact moment', 'Damage can’t be undone', 'Must hold **always**, even if every node crashes or the network is down'] },
          right: { title: 'Liveness', sub: '“something good eventually happens”', points: ['Availability, “a request eventually gets a reply”, eventual consistency', 'Often contains the word “eventually”', 'May be unmet now but can still be met later', 'May have caveats: only if a majority is up and the network recovers'] }
        },
        {
          t: 'table',
          head: ['Property', 'Type', 'Why'],
          rows: [
            ['Never hand out the same fencing token twice', 'Safety', 'A duplicate is a specific irreversible event'],
            ['Never two leaders in the same term', 'Safety', 'Split brain can corrupt data at a specific time'],
            ['A request to a live node eventually gets a response', 'Liveness', 'Not yet is fine; “never” is the failure'],
            ['Replicas eventually converge', 'Liveness', 'Eventual consistency is a liveness property']
          ]
        },
        { t: 'callout', kind: 'key', x: 'Why bother separating them? Hard system models (crashes, partitions, unbounded delays) make progress impossible sometimes. So we demand **safety unconditionally** and give **liveness** conditions: “we only guarantee a response while a majority is alive and the network eventually heals”, which is exactly what partial synchrony provides.' },
        { t: 'h', x: 'Mapping models to reality' },
        { t: 'p', x: 'Models are abstractions, and reality bites back. A crash-recovery algorithm assumes disk data survives a crash, but disks get corrupted, wiped by misconfiguration, or (via a firmware bug) fail to be recognised after a reboot. Quorum algorithms assume a node remembers what it acknowledged; a node with **amnesia** breaks the quorum condition and the algorithm’s guarantees with it.' },
        { t: 'callout', kind: 'warn', x: 'Theory may declare some events “impossible”. Production code must still *notice* them. Even if the handler is just “log loudly, halt, call a human”, that beats continuing silently on corrupted assumptions. That is, arguably, the difference between computer science and software engineering.' },
        { t: 'p', x: 'None of this makes models worthless. They distil real-world chaos into a small set of faults you can reason about systematically, and proving an algorithm correct in a model uncovers problems that might lurk for years until unusual timing triggers them. A proof doesn’t guarantee your *implementation* is right; theory and testing are equally important.' },
        { t: 'callout', kind: 'interview', x: 'When you state a guarantee, label it: “**Safety:** never two writers for the same key. **Liveness:** writes succeed as long as a majority is reachable; during a partition the minority side rejects writes.” That one sentence shows you understand the trade-off.' }
      ]
    },
  ],
  cheatsheet: {
    title: 'Distributed-systems trouble: cheat sheet',
    blocks: [
      {
        t: 'table', q: true,
        head: ['What can go wrong', 'Symptom', 'How to defend'],
        rows: [
          ['**Message lost / reply lost**', 'Caller gets silence; can’t know if it happened', 'Timeouts + retries, with **idempotent** operations and an application-level ack'],
          ['**Slow network / queueing**', 'Unbounded delay; false “dead” verdicts', 'Measure RTT distribution; adaptive (Phi accrual) timeouts; backoff and jitter; don’t shed load onto struggling peers'],
          ['**Network fault / one-way link**', 'Cluster splits; node deemed dead but alive', 'Majority quorum decides; minority stalls; inject faults in tests (Chaos Monkey)'],
          ['**Limping node**', 'Alive, answers pings, but crawling', 'Latency-aware health checks, outlier ejection'],
          ['**Clock drift / jump**', 'LWW drops writes; leases and TTLs misjudged', 'Monotonic clock for durations; logical clocks / version vectors for ordering; monitor offsets; evict drifting nodes'],
          ['**Need real-time ordering**', 'Can’t tell A before B if intervals overlap', 'Bounded uncertainty (TrueTime) + commit wait, or avoid wall-clock ordering entirely'],
          ['**Process pause (GC, VM, swap)**', 'Old leader / lock holder wakes up and acts', '**Fencing tokens** checked by the resource; lease margin; drain before GC; restart periodically'],
          ['**Node lies (Byzantine)**', 'Arbitrary or malicious messages', 'Usually out of scope: checksums, input validation, authN/Z. BFT only for blockchains / aerospace'],
          ['**Storage amnesia / corruption**', 'Breaks quorum and crash-recovery assumptions', 'Checksums, replicas, detect and halt for a human instead of continuing silently']
        ],
        cap: 'Anything that can go wrong will. Pick the defence per row.'
      },
      {
        t: 'table', q: true,
        head: ['System model', 'Assumes', 'Realistic?', 'Notes'],
        rows: [
          ['**Synchronous**', 'Bounded delay, pauses and clock error', '✗ No', 'Easy to design for; broken by reality'],
          ['**Partially synchronous**', 'Bounded most of the time; sometimes arbitrarily bad; eventually recovers', '✓ Yes', 'Timeouts for liveness, correctness regardless. Default choice'],
          ['**Asynchronous**', 'No timing assumptions at all (no clocks)', '~ Rarely', 'Very restrictive; cannot use timeouts'],
          ['**Crash-stop**', 'Nodes fail only by crashing, forever', '~ Simplified', 'Easy proofs'],
          ['**Crash-recovery**', 'Nodes crash and come back; disk kept, memory lost', '✓ Yes', 'Default node model; breaks if disks lose data'],
          ['**Byzantine**', 'Nodes may lie or act maliciously', '~ Special cases', 'Needs > 2/3 honest nodes; costly'],
          ['**Safety vs liveness**', 'Safety always holds; liveness is conditional', '✓ Use both', 'Label every guarantee']
        ],
        cap: 'System-model cheat table. Reach for “partially synchronous + crash-recovery” unless you have a reason not to.'
      },
      {
        t: 'table',
        head: ['I need to…', 'Use'],
        rows: [
          ['Measure elapsed time, timeouts, latency', 'Monotonic clock'],
          ['Show a date/time to humans, log timestamps', 'Time-of-day clock, NTP-synced (but only as accurate as NTP)'],
          ['Order events across machines', 'Logical clocks / version vectors, or a single leader / consensus; **not** wall clocks'],
          ['Get a consistent global snapshot', 'TrueTime-style bounded clock uncertainty + commit wait (Spanner)'],
          ['Make sure only one actor acts (lock, leader)', 'Lease **plus fencing token** checked by the resource'],
          ['Decide a node is dead or elect a leader', 'Majority quorum (3 or 5 nodes), never a single node’s opinion'],
          ['Keep it simple', 'A single machine, if it fits; a lot can run on one box today']
        ],
        cap: 'Which tool for which job.'
      }
    ]
  },
  recall: [
    { q: 'What is a partial failure, and why does it make distributed systems hard?', a: 'Some parts of the system are broken while others work, and the same operation may sometimes succeed and sometimes fail unpredictably. You often can’t even tell whether an operation happened, unlike on a single machine where it’s all-or-nothing.' },
    { q: 'You send a request and get no response. Name the possible causes.', a: 'The request was lost or queued; the node crashed or is paused (e.g. GC); or the node did the work and the response was lost or delayed. They are indistinguishable from the sender’s view: only silence.' },
    { q: 'Why is there no “correct” timeout value?', a: 'Asynchronous networks have unbounded delay and servers can pause. A long timeout delays failover; a short one falsely declares slow nodes dead, which can shift load onto others and cascade. Measure RTTs or use an adaptive detector like Phi accrual.' },
    { q: 'Why do datacentre networks use packet switching if circuits give bounded delay?', a: 'Packets share the wire dynamically, giving much higher utilisation and efficiency for bursty traffic. The price is queueing and unbounded delay. Guarantees are a cost/benefit trade-off, not a law of nature.' },
    { q: 'Monotonic vs time-of-day clock: when do you use each?', a: 'Monotonic for measuring durations (timeouts, latency) on one machine: it never jumps back. Time-of-day for dates and human-readable timestamps; it may jump (NTP) and shouldn’t be used to measure elapsed time or order events across nodes.' },
    { q: 'Client B’s write happened after client A’s but LWW keeps A’s. How?', a: 'Timestamps come from different machines’ clocks. B’s node was a millisecond behind, so its later write got an earlier timestamp and LWW silently dropped it. Fix with version vectors or logical clocks, or avoid LWW for data you can’t lose.' },
    { q: 'What does TrueTime return, and how does Spanner use it?', a: 'An interval [earliest, latest] guaranteed to contain the real time. Non-overlapping intervals prove ordering. Spanner waits out the uncertainty (commit wait) before committing so transaction timestamps reflect causality, with ~7 ms uncertainty thanks to GPS/atomic clocks.' },
    { q: 'What bug does the lease-checking loop in the book have?', a: 'It compares another machine’s expiry time to the local wall clock, and it assumes little time passes between checking the lease and using it. A GC pause or VM suspend can make the lease expire in between, so a second leader may be active.' },
    { q: 'A node pauses for a minute and is replaced. How do you stop it from corrupting data when it wakes up?', a: 'Use fencing tokens: the lock service issues an increasing token per grant, the storage service rejects any write whose token is lower than the highest it has seen. The check must be enforced by the resource, not trusted to the client.' },
    { q: 'Why is “the truth defined by the majority”, and how many nodes do you need to tolerate f failures?', a: 'A node can’t trust its own view (it may be partitioned or paused), so decisions need a majority quorum; there can be only one majority, so no conflicting decisions. Tolerating f crashes needs 2f + 1 nodes: 3 tolerate 1, 5 tolerate 2.' },
    { q: 'What is a Byzantine fault and do you need to handle it in your own datacentre?', a: 'A node behaving arbitrarily, including lying or being malicious. Usually no: you control your nodes, and BFT is costly (needs >2/3 honest). It matters for aerospace and blockchains; elsewhere use checksums, validation and authentication.' },
    { q: 'Name the three timing models and the node-failure models. Which is most realistic?', a: 'Timing: synchronous, partially synchronous, asynchronous. Nodes: crash-stop, crash-recovery, Byzantine. Partially synchronous with crash-recovery is the best fit for real systems.' },
    { q: 'Safety vs liveness: define each and say which can have caveats.', a: 'Safety: nothing bad happens; violations are pinpointable and irreversible, and must hold always. Liveness: something good eventually happens (e.g. a response); it may depend on conditions such as a majority being up and the network eventually healing.' }
  ]
}); /*__END__*/
