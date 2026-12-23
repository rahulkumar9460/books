DDIA.chapter({
  id: 'ch02',
  num: 2,
  title: 'Data Models and Query Languages',
  tagline: 'Documents, tables and graphs: how the shape of your data picks the database',
  why: 'The data model decides what is easy, what is slow and what is painful for the whole life of a system. This chapter compares the document, relational and graph models (and the query languages that come with them) so you can choose on purpose and defend the choice in a design discussion.',
  overview: [
    {
      t: 'flow',
      cap: 'Chapter map: the shape of your relationships picks the model; each model comes with its own query language.',
      nodes: [
        { id: 'real', label: 'Real world\n→ app objects', col: 0, row: 1, color: 'teal', shape: 'round' },
        { id: 'doc', label: 'Document model', sub: 'trees, locality', col: 1, row: 0, color: 'blue' },
        { id: 'rel', label: 'Relational model', sub: 'tables, joins', col: 1, row: 1, color: 'green' },
        { id: 'gr', label: 'Graph model', sub: 'everything relates', col: 1, row: 2, color: 'purple' },
        { id: 'q1', label: 'Aggregation\npipeline', sub: 'was: MapReduce', col: 2, row: 0, color: 'blue' },
        { id: 'q2', label: 'SQL', sub: 'declarative + optimizer', col: 2, row: 1, color: 'green' },
        { id: 'q3', label: 'Cypher, SPARQL,\nDatalog', col: 2, row: 2, color: 'purple' },
        { id: 'pick', label: 'Choose by\nrelationship shape', col: 3, row: 1, color: 'amber', shape: 'round' }
      ],
      edges: [
        { from: 'real', to: 'doc', label: 'tree-shaped' },
        { from: 'real', to: 'rel', label: 'joins' },
        { from: 'real', to: 'gr', label: 'connected' },
        { from: 'doc', to: 'q1' },
        { from: 'rel', to: 'q2' },
        { from: 'gr', to: 'q3' },
        { from: 'q1', to: 'pick' },
        { from: 'q2', to: 'pick' },
        { from: 'q3', to: 'pick' }
      ]
    },
    { t: 'callout', kind: 'key', title: 'The one idea of this chapter', x: 'Every data model is a bet about how your data is related. **Document** bets on trees that are loaded whole, **relational** bets on joins across many-to-one and many-to-many links, **graph** bets that anything may connect to anything. Pick the model whose bet matches your data, and prefer **declarative** queries so the database can optimise for you.' }
  ],
  topics: [
    {
      id: 'birth-of-nosql',
      title: 'The birth of NoSQL',
      tldr: '“NoSQL” was a 2009 meetup hashtag, not a technology. It labels a wave of non-relational stores that now live alongside relational databases (polyglot persistence).',
      points: [
        'The relational model (Codd, 1970) won because it hid storage details behind tables and SQL, and it generalised far beyond banking.',
        'Earlier challengers (hierarchical, network, object, XML databases) all faded; NoSQL is the first one to really stick.',
        'Four drivers: scale and write throughput, open source, specialised queries, frustration with rigid schemas.',
        'Polyglot persistence: use a relational DB plus other stores, each for what it does best.'
      ],
      blocks: [
        { t: 'p', x: 'For about 25–30 years the relational model (data in tables of rows, queried with SQL) was the default. It started in business data processing (bookings, payroll, invoices) and then turned out to fit almost everything: social networks, e-commerce, SaaS. Every rival that showed up got hyped and then faded.' },
        {
          t: 'flow', q: true,
          cap: 'Each challenger promised to replace tables. The relational model outlasted all of them; NoSQL is the one that stuck around as a complement.',
          nodes: [
            { id: 'h', label: 'Hierarchical\nIMS, network', sub: '1960s–70s', col: 0, row: 0, color: 'gray' },
            { id: 'r', label: 'Relational\n+ SQL', sub: '1970 → still dominant', col: 1, row: 0, color: 'green' },
            { id: 'o', label: 'Object, XML\ndatabases', sub: '1980s–2000s', col: 2, row: 0, color: 'gray' },
            { id: 'n', label: 'NoSQL', sub: '2009 → coexists', col: 3, row: 0, color: 'amber', shape: 'round' }
          ],
          edges: [
            { from: 'h', to: 'r' },
            { from: 'r', to: 'o', style: 'dashed' },
            { from: 'o', to: 'n', style: 'dashed' }
          ]
        },
        { t: 'p', x: 'The name is unfortunate: it started as a catchy Twitter hashtag for a 2009 meetup about open-source, distributed, non-relational databases. It was later reinterpreted as “Not Only SQL”. There is no single “NoSQL technology”: a key-value store, a document database and a graph database have almost nothing in common except *not being a classic RDBMS*.' },
        { t: 'h', x: 'What drove adoption' },
        {
          t: 'cards',
          items: [
            { title: 'Scale', x: 'Datasets or write rates beyond one machine, with easy partitioning (Cassandra, DynamoDB).' },
            { title: 'Open source', x: 'A preference for free software over commercial database licences.' },
            { title: 'Special queries', x: 'Graph traversals, key lookups, time series, search that SQL handles awkwardly.' },
            { title: 'Flexible schema', x: 'Frustration with rigid schemas; want a more dynamic, expressive model.' }
          ]
        },
        { t: 'callout', kind: 'key', q: true, title: 'Polyglot persistence', x: 'Different workloads want different stores, so real systems usually run a relational database **alongside** other datastores: for example PostgreSQL for orders and money, a document or key-value store for profiles and sessions, a search index for text. The question is never “SQL or NoSQL?” but “what access pattern does *this* data need?”' },
        { t: 'callout', kind: 'interview', x: 'Don’t say “SQL doesn’t scale”. Scale-out relational systems exist (sharded MySQL with Vitess, Spanner, CockroachDB). Start from the access pattern and the relationships in the data, name the model that fits, and only then talk about scale.' }
      ]
    },
    {
      id: 'object-relational-mismatch',
      title: 'The object-relational mismatch',
      tldr: 'App code works with nested objects; tables are flat. Bridging the two is boilerplate that ORMs reduce but cannot fully hide. A JSON document maps to an object tree almost directly.',
      points: [
        'A résumé is a tree: one user, many positions, many schools, some contact info (one-to-many relationships).',
        'Relational answer: shred the tree into tables linked by foreign keys; loading one profile means several queries or a multi-way join.',
        'Inside SQL you can also use structured/JSON columns (queryable) or a JSON text blob (opaque to the database).',
        'The document model keeps the tree in one record: better locality, less translation code.'
      ],
      blocks: [
        { t: 'p', x: 'Most code is written with objects, but relational databases store rows in flat tables. Translating between the two is a clumsy layer, often called the **impedance mismatch** (a term borrowed from electronics). ORMs such as ActiveRecord, Hibernate, JPA and SQLAlchemy remove the boilerplate, but the two models still differ underneath.' },
        { t: 'p', x: 'Take a LinkedIn-style profile. First and last name appear once, so they are columns. But a person has *several* jobs, *several* schools and *any number* of contact entries. That is a **one-to-many** relationship from the user to those items, and there are a few ways to store it.' },
        {
          t: 'tabs', q: true,
          tabs: [
            {
              label: 'Relational: shredded',
              blocks: [{
                t: 'flow',
                cap: 'The classic normalised schema: one table per kind of item, each pointing back to users with a foreign key.',
                nodes: [
                  { id: 'u', label: 'users', sub: 'one row per person', col: 1, row: 1, color: 'blue', shape: 'db' },
                  { id: 'p', label: 'positions', sub: 'job_title, org', col: 0, row: 0, color: 'gray', shape: 'db' },
                  { id: 'e', label: 'education', sub: 'school, years', col: 2, row: 0, color: 'gray', shape: 'db' },
                  { id: 'c', label: 'contact_info', sub: 'type, url', col: 1, row: 2, color: 'gray', shape: 'db' }
                ],
                edges: [
                  { from: 'p', to: 'u', label: 'user_id (FK)' },
                  { from: 'e', to: 'u', label: 'user_id (FK)' },
                  { from: 'c', to: 'u', label: 'user_id (FK)' }
                ]
              }]
            },
            {
              label: 'Document: one tree',
              blocks: [{
                t: 'flow',
                cap: 'The same data as one JSON document: the tree structure is explicit and one read returns everything.',
                nodes: [
                  { id: 'u', label: 'User 251', sub: 'name, region_id…', col: 0, row: 1, color: 'blue' },
                  { id: 'p', label: 'positions[ ]', col: 1, row: 0, color: 'green' },
                  { id: 'e', label: 'education[ ]', col: 1, row: 1, color: 'green' },
                  { id: 'c', label: 'contact_info{ }', col: 1, row: 2, color: 'green' },
                  { id: 'p1', label: 'Gates Foundation\nMicrosoft', col: 2, row: 0, color: 'plain' },
                  { id: 'e1', label: 'Harvard\nLakeside School', col: 2, row: 1, color: 'plain' },
                  { id: 'c1', label: 'blog, twitter', col: 2, row: 2, color: 'plain' }
                ],
                edges: [
                  { from: 'u', to: 'p' }, { from: 'u', to: 'e' }, { from: 'u', to: 'c' },
                  { from: 'p', to: 'p1' }, { from: 'e', to: 'e1' }, { from: 'c', to: 'c1' }
                ],
                groups: [{ label: 'one document', nodes: ['u', 'p', 'e', 'c', 'p1', 'e1', 'c1'], color: 'blue' }]
              }]
            }
          ]
        },
        {
          t: 'code', lang: 'json', cap: 'The profile as one JSON document (shortened)',
          x: `{
  "user_id": 251,
  "first_name": "Bill",
  "last_name": "Gates",
  "region_id": "us:91",
  "industry_id": 131,
  "positions": [
    { "job_title": "Co-chair", "organization": "Bill & Melinda Gates Foundation" },
    { "job_title": "Co-founder, Chairman", "organization": "Microsoft" }
  ],
  "education": [
    { "school_name": "Harvard University", "start": 1973, "end": 1975 }
  ],
  "contact_info": { "blog": "http://thegatesnotes.com" }
}`
        },
        { t: 'h', x: 'Three ways to store multi-valued data in SQL' },
        {
          t: 'table',
          head: ['Approach', 'How it works', 'Query inside it?', 'Catch'],
          rows: [
            ['Separate tables + FKs', 'Normalised: one row per position or school', '✓ full SQL', 'Joins (or several queries) to rebuild one profile'],
            ['Structured / JSON column', 'PostgreSQL `jsonb`, MySQL `JSON`, XML types', '✓ indexable inside', 'DB-specific; weaker constraints on the nested part'],
            ['JSON text blob', 'Serialise to a TEXT column, app parses it', '✗ opaque to the DB', 'You can’t filter or index on nested values']
          ]
        },
        { t: 'callout', kind: 'warn', title: 'ORMs leak', x: 'An ORM hides SQL, not the cost of it. Loading a list of users and then touching `user.positions` for each one silently fires one query per user (the classic **N+1 query** problem). The mismatch shows up as performance, not as a compile error.' }
      ]
    },
    {
      id: 'many-to-one-many-to-many',
      title: 'Many-to-one and many-to-many relationships',
      tldr: 'Store human-meaningful data once and reference it by ID (normalisation). Joins make that easy in SQL; documents are tree-shaped, so these references push the join into your application.',
      points: [
        'Why `region_id` and not "Greater Seattle Area"? Consistent spelling, no ambiguity, update in one place, localisation, better search.',
        'Normalisation = no duplicated human-meaningful data. IDs carry no meaning, so they never need to change.',
        'One-to-many nests inside a document; many-to-one and many-to-many need references resolved by a join or extra queries.',
        'Data tends to become more connected as features land (companies as entities, recommendations), so a join-free model gets stretched.'
      ],
      blocks: [
        { t: 'p', x: 'In the résumé, `region_id` and `industry_id` are IDs, not the strings “Greater Seattle Area” and “Philanthropy”. A free-text field would be simpler, so why the ID? Because a standardised list (picked from a drop-down) gives you consistent spelling, no ambiguity between same-named cities, one place to fix a name, translations per viewer, and smarter search (a search for Washington state can match Seattle).' },
        {
          t: 'compare', q: true,
          left: { title: 'Store the text', sub: '"Greater Seattle Area" in every profile', points: ['+ One read, no join needed', '- Copied into every record: spelling drift, ambiguity', '- A rename means rewriting every document that has it', '- The database can’t know Seattle is in Washington'] },
          right: { title: 'Store an ID', sub: 'region_id → one regions row', points: ['+ Name lives in exactly one place: update once', '+ The ID never changes, even if the name does', '+ Enables localisation and hierarchical search', '- Needs a join or second lookup to display the name'] }
        },
        { t: 'callout', kind: 'key', q: true, title: 'Normalisation in one sentence', x: 'If you are duplicating a value that could live in one place, the schema is not normalised. Keep the human-meaningful value once, and point at it with a meaningless ID. The price is that reads must **follow the reference** (join).' },
        { t: 'p', x: 'Here is the catch. Relational databases make references cheap: joins are a first-class feature. Document databases are built for one-to-many trees, so references to *other* documents are an afterthought: joins are weak or missing, and you emulate them with extra queries from application code. For tiny, slow-changing lists like regions, you can cache them in memory, but the work has still moved from the database to your code.' },
        { t: 'h', x: 'Data gets more connected over time' },
        { t: 'p', x: 'Even if version 1 fits a join-free document model, features pull the data together. Two typical changes to the résumé:' },
        {
          t: 'ul',
          items: [
            '**Organisations and schools as entities**: “Microsoft” stops being a string and becomes a page with a logo and an employee list. Many users now point at one organisation (many-to-one, and from the organisation’s side, one-to-many).',
            '**Recommendations**: one user writes a recommendation for another and it must show the author’s *current* photo. That is a reference to another user’s profile, so users now reference users (many-to-many).'
          ]
        },
        {
          t: 'flow',
          cap: 'After those features each box can still be a document, but the arrows between them are references that need joins (or app-side lookups) to follow.',
          nodes: [
            { id: 'u', label: 'User 251', sub: 'Bill Gates', col: 0, row: 1, color: 'blue' },
            { id: 'o', label: 'Organisation', sub: 'Microsoft', col: 1.4, row: 0, color: 'green' },
            { id: 's', label: 'School', sub: 'Harvard', col: 1.4, row: 1, color: 'green' },
            { id: 'r', label: 'Recommendation', sub: 'text + author ref', col: 1.4, row: 2, color: 'amber' },
            { id: 'u2', label: 'User 77', sub: 'also at Microsoft', col: 2.8, row: 0, color: 'blue' },
            { id: 'a', label: 'User 12', sub: 'the author', col: 2.8, row: 2, color: 'blue' }
          ],
          edges: [
            { from: 'u', to: 'o', label: 'worked at' },
            { from: 'u', to: 's', label: 'studied at' },
            { from: 'u', to: 'r', label: 'received' },
            { from: 'u2', to: 'o', label: 'worked at' },
            { from: 'r', to: 'a', label: 'written by' }
          ]
        },
        { t: 'callout', kind: 'example', title: 'What a rename costs', x: 'Suppose 2 million profiles store the string “Greater Seattle Area” and the city is officially renamed. With text you rewrite 2 million documents (and some copies get missed, so now your data disagrees with itself). With an ID you update one row in `regions`.' },
        { t: 'widget', name: 'doc-vs-rel', q: true, cap: 'Try: load one profile in each model, then rename an organisation and compare the number of reads and writes.' },
        { t: 'callout', kind: 'gotcha', x: 'Choosing a document database because “it’s just JSON” works until you add followers, tags or recommendations. Then you are hand-writing joins and consistency code in the application. Check the relationship shapes **up front**.' },
        { t: 'callout', kind: 'interview', x: 'Denormalising on purpose is a legitimate design move (Twitter-style timeline fan-out, cached counts). Say it explicitly: “I’m duplicating X to make reads cheap, and *this* job keeps the copies in sync.” We come back to this in Part III (derived data).' }
      ]
    },
    {
      id: 'repeating-history',
      title: 'Are document databases repeating history?',
      tldr: 'Documents are the 1960s hierarchical model reborn: great for trees, weak for many-to-many. The 1970s answers were CODASYL (hand-walked access paths) and relational (the optimizer picks the path). Relational won.',
      points: [
        'IBM’s IMS (1960s) stored a tree of nested records, much like JSON: good for one-to-many, no joins, painful for many-to-many.',
        'CODASYL (network model) let a record have several parents, but you navigated “access paths” by hand with a cursor.',
        'Changing the data layout meant rewriting every query that used the old path, so the model was rigid.',
        'Relational puts all data “in the open” in tables; the query optimizer, built once, chooses the access path.',
        'Document DBs only copied the hierarchy for nesting. For many-to-one/many-to-many they use IDs resolved at read time, like relational.'
      ],
      blocks: [
        { t: 'p', x: 'The debate about how to represent many-to-many relationships is much older than NoSQL. The big database of the 1970s was IBM’s **IMS** (built for Apollo stock-keeping, released 1968, still running on mainframes). It used the **hierarchical model**: all data is a tree of records nested inside records, which looks a lot like JSON.' },
        { t: 'p', x: 'Like document databases, IMS handled one-to-many well and many-to-many badly, and it had no joins. Developers had to choose between duplicating data (denormalising) and manually following references from record to record. These are the same problems people hit with document databases today. Two fixes competed through the 1970s: the **network model** and the **relational model**.' },
        { t: 'h', x: 'The network model (CODASYL)' },
        { t: 'p', x: 'CODASYL generalised the tree: a record can have *multiple* parents, so “Greater Seattle Area” can be one record that every resident links to. But the links were not foreign keys: they were closer to **pointers** stored on disk. The only way to reach a record was to follow an **access path** from a root record along those chains.' },
        {
          t: 'flow', q: true,
          cap: 'CODASYL in a picture: to find the Seattle philanthropists you walk the “lives in” chain by hand with a cursor and test each record. If the paths change, so does every query.',
          nodes: [
            { id: 'reg', label: 'Region', sub: 'Greater Seattle', col: 0, row: 0, color: 'amber' },
            { id: 'ind', label: 'Industry', sub: 'Philanthropy', col: 0, row: 2, color: 'amber' },
            { id: 'u1', label: 'User 251', sub: 'two parents', col: 1.1, row: 1, color: 'blue' },
            { id: 'u2', label: 'User 252', col: 2.4, row: 1, color: 'blue' },
            { id: 'u3', label: 'User 253', col: 3.7, row: 1, color: 'blue' }
          ],
          edges: [
            { from: 'reg', to: 'u1', label: 'first resident' },
            { from: 'ind', to: 'u1', label: 'first member' },
            { from: 'u1', to: 'u2', label: 'next', color: 'blue' },
            { from: 'u2', to: 'u3', label: 'next', color: 'blue' }
          ]
        },
        { t: 'p', x: 'Manual access paths squeezed the most out of 1970s hardware (think tape drives with slow seeks). But if you had no path to the data you wanted, you were stuck, and changing a path meant rewriting a lot of hand-written query code. Even the CODASYL committee compared it to navigating an *n*-dimensional data space.' },
        { t: 'h', x: 'The relational answer' },
        { t: 'p', x: 'The relational model lays everything out in the open: a table is just a collection of rows. You can read any rows matching an arbitrary condition, look up by key, or insert a row without worrying about links to other tables. The access path still exists, but the **query optimizer** chooses it automatically, so you rarely think about it. Add a new index and existing queries use it with no code change.' },
        {
          t: 'compare',
          left: { title: 'CODASYL: you pick the path', sub: 'network model', points: ['+ Can be tuned for one specific query', '- Programmer tracks every access path', '- Layout change means rewriting queries', '- Imperative, cursor-style code'] },
          right: { title: 'Relational: optimizer picks it', sub: 'declare what you want', points: ['+ Optimizer built once, every app benefits', '+ New index helps old queries automatically', '+ Any query shape is possible', '- Optimizer is complex and occasionally wrong'] }
        },
        { t: 'callout', kind: 'key', q: true, x: 'Relational’s big insight: build the query optimizer **once** and let every application share it. Hand-coding an access path for one query is easier than writing an optimizer, but the general solution wins in the long run.' },
        { t: 'h', x: 'So where do document databases stand?' },
        {
          t: 'table', q: true,
          head: ['Model', 'Structure', 'One-to-many', 'Many-to-one / many-to-many', 'Queries'],
          rows: [
            ['Hierarchical (IMS)', 'Tree, one parent per record', '✓ natural', '✗ duplicate data or resolve by hand', 'Imperative tree walking'],
            ['Network (CODASYL)', 'Records with pointer links', '✓ natural', '~ possible, but hand-managed access paths', 'Imperative cursor navigation'],
            ['Relational', 'Tables + foreign keys', '~ shredded across tables', '✓ joins', 'Declarative SQL, optimizer plans'],
            ['Document', 'Nested JSON/BSON', '✓ nesting', '~ IDs resolved in app, weak joins', 'Query by field + app-side joins']
          ]
        },
        { t: 'p', x: 'Document databases went back to the hierarchical model in one way: they nest one-to-many data inside the parent record. For many-to-one and many-to-many, they and relational databases look alike: the related item is referenced by an identifier (a *foreign key* or a *document reference*) that is resolved at read time with a join or follow-up query. Document databases have not followed CODASYL’s pointer-chasing path.' },
        { t: 'callout', kind: 'note', x: 'One subtle difference: in CODASYL the “join” was effectively done at **insert time** (you wired up the pointers). In relational and document databases it is done at **query time**, even when foreign-key constraints are enforced.' },
        { t: 'callout', kind: 'interview', x: 'If someone proposes a document store for data that is mostly many-to-many, you can point out this is the problem IMS had in the 1960s. Then ask who will maintain the references and the denormalised copies.' }
      ]
    },
    {
      id: 'relational-vs-document',
      title: 'Relational vs document today: which gives simpler code?',
      tldr: 'Documents win on schema flexibility, locality and fit for tree-shaped data. Relational wins on joins and many-to-one/many-to-many. “Simpler code” depends on how connected your data really is.',
      points: [
        'Tree of one-to-many relationships, usually loaded whole (profile, order with line items): the document model is a good fit.',
        'Shredding a document into many tables creates clumsy schemas and extra code.',
        'Document limits: you cannot point directly at a nested item, and joins are weak.',
        'Many-to-many relationships make documents awkward, relational acceptable, graphs most natural.'
      ],
      blocks: [
        { t: 'p', x: 'Databases differ in plenty of ways (fault tolerance in Ch. 5, concurrency in Ch. 7), but in this chapter we only compare **data models**. The document camp argues for schema flexibility, better performance through locality, and a model closer to application objects. The relational camp answers with better joins and first-class many-to-one and many-to-many.' },
        {
          t: 'compare', q: true,
          left: { title: 'Document model fits when…', sub: 'MongoDB, Couchbase, Firestore', points: ['+ Data is a tree, loaded as a whole', '+ Items vary in shape (heterogeneous)', '+ Few or no many-to-many links', '- Can’t refer to a nested item directly', '- Joins weak, denormalisation burden on you'] },
          right: { title: 'Relational model fits when…', sub: 'PostgreSQL, MySQL, SQL Server', points: ['+ Many-to-one and many-to-many links', '+ You need ad hoc queries across entities', '+ Constraints and joins enforced by the DB', '- Tree-shaped data gets shredded', '- Object/table translation layer'] }
        },
        { t: 'p', x: 'If the data looks like a document (a tree of one-to-many links, normally loaded all at once), a document model is a good idea. Splitting such a tree across `positions`, `education` and `contact_info` tables is called **shredding**, and it often leads to cumbersome schemas and more code.' },
        { t: 'p', x: 'The document model has limits. You cannot refer directly to a nested item; you say “the second entry in user 251’s positions list”, much like an access path in the hierarchical model. That is fine as long as documents are not deeply nested.' },
        {
          t: 'table',
          head: ['Shape of the relationships', 'Document', 'Relational', 'Graph'],
          rows: [
            ['Tree of one-to-many, loaded whole', '✓ natural', '~ shredded', '~ overkill'],
            ['Many-to-one lookups (region, industry)', '⚠ app-side join', '✓ join', '✓ edge'],
            ['Many-to-many (followers, recommendations)', '✗ awkward', '✓ acceptable', '✓ natural'],
            ['Variable-depth traversals (friends of friends)', '✗ painful', '⚠ recursive CTE', '✓ natural'],
            ['Event log, no relationships at all', '✓ fine', '✓ fine', '~ unnecessary']
          ],
          cap: 'How well each model fits each relationship shape'
        },
        { t: 'callout', kind: 'example', title: 'When missing joins don’t hurt', x: 'An analytics app that records *which events happened when* may never need many-to-many relationships, so a document store without joins is perfectly comfortable. The same store would be a poor fit for a social network with friends, groups and recommendations.' },
        { t: 'callout', kind: 'warn', x: 'If you do have many-to-many data you can reduce the need for joins by denormalising, but then your code must keep the copies consistent. Emulating joins with several round trips moves complexity into the app and is usually slower than a join inside the database.' },
        { t: 'callout', kind: 'key', q: true, x: 'There is no universal answer. For highly connected data: **document is awkward, relational acceptable, graph most natural.** Decide from the relationships in your data, not from hype.' }
      ]
    },
    {
      id: 'schema-flexibility',
      title: 'Schema flexibility: schema-on-read vs schema-on-write',
      tldr: '“Schemaless” is misleading: there is always an implicit schema in the code that reads the data. The real choice is schema-on-read (the app interprets) vs schema-on-write (the database enforces).',
      points: [
        'Document stores and JSON columns usually don’t enforce a schema; readers get no guarantees about fields.',
        'Schema-on-read ≈ dynamic typing; schema-on-write ≈ static typing. Both are legitimate trade-offs.',
        'Changing a format: documents → write new shape and handle old shape in code; relational → ALTER TABLE + backfill.',
        'Schema-on-read shines for heterogeneous data or formats you don’t control; elsewhere a schema documents and enforces structure.'
      ],
      blocks: [
        { t: 'p', x: 'Most document databases (and JSON columns in relational ones) don’t validate what you store: any keys and values are accepted, so readers can’t assume which fields exist. People call this *schemaless*, but that’s misleading, because the code that reads the data assumes some structure. The schema is **implicit** and not enforced by the database.' },
        {
          t: 'flow', q: true,
          cap: 'Same data, different place where the structure is enforced.',
          nodes: [
            { id: 'w1', label: 'App writes', col: 0, row: 0, color: 'teal', shape: 'round' },
            { id: 'd1', label: 'DB checks schema', sub: 'rejects non-conforming', col: 1, row: 0, color: 'blue' },
            { id: 's1', label: 'Stored rows', sub: 'all the same shape', col: 2, row: 0, color: 'green', shape: 'db' },
            { id: 'r1', label: 'Reader code', sub: 'simple, can trust fields', col: 3, row: 0, color: 'gray' },
            { id: 'w2', label: 'App writes', col: 0, row: 1.35, color: 'teal', shape: 'round' },
            { id: 'd2', label: 'DB accepts anything', col: 1, row: 1.35, color: 'blue' },
            { id: 's2', label: 'Old + new shapes', sub: 'mixed in one collection', col: 2, row: 1.35, color: 'amber', shape: 'db' },
            { id: 'r2', label: 'Reader code', sub: 'handles every shape', col: 3, row: 1.35, color: 'gray' }
          ],
          edges: [
            { from: 'w1', to: 'd1' }, { from: 'd1', to: 's1' }, { from: 's1', to: 'r1' },
            { from: 'w2', to: 'd2' }, { from: 'd2', to: 's2' }, { from: 's2', to: 'r2' }
          ],
          groups: [
            { label: 'Schema-on-write (relational)', nodes: ['w1', 'd1', 's1', 'r1'], color: 'green' },
            { label: 'Schema-on-read (document)', nodes: ['w2', 'd2', 's2', 'r2'], color: 'amber' }
          ]
        },
        { t: 'p', x: 'The analogy: schema-on-read is like dynamic type checking (checked at runtime, when you read), schema-on-write is like static type checking (checked up front, when you write). Programmers have argued about this for decades; databases are no different, and neither side is always right.' },
        { t: 'h', x: 'Changing a format: split `name` into `first_name` + `last_name`' },
        {
          t: 'tabs', q: true,
          tabs: [
            {
              label: 'Document DB (on read)',
              blocks: [
                { t: 'p', x: 'Start writing the new fields right away, and make the reading code tolerate old documents.' },
                { t: 'code', lang: 'js', x: `// old documents only have "name"
if (user && user.name && !user.first_name) {
  user.first_name = user.name.split(" ")[0];
}` }
              ]
            },
            {
              label: 'Relational (on write)',
              blocks: [
                { t: 'p', x: 'Run a migration so every row matches the new schema.' },
                { t: 'code', lang: 'sql', x: `ALTER TABLE users ADD COLUMN first_name text;
UPDATE users SET first_name = split_part(name, ' ', 1);  -- PostgreSQL
UPDATE users SET first_name = substring_index(name, ' ', 1);  -- MySQL` }
              ]
            }
          ]
        },
        { t: 'p', x: 'Schema changes have a reputation for being slow and needing downtime. That’s only partly deserved. `ALTER TABLE ... ADD COLUMN` is usually near-instant (older MySQL copied the whole table; newer MySQL and PostgreSQL versions have fast paths, and tools like gh-ost and pt-online-schema-change exist for the hard cases). The slow part is the `UPDATE` backfill that rewrites every row; if that hurts, leave the column `NULL` and fill it at read time, exactly like the document approach.' },
        {
          t: 'compare',
          left: { title: 'Schema-on-read helps when…', points: ['Many object types, impractical to give each a table', 'Structure is dictated by an external system that may change anytime', 'You are exploring and the format is still moving'] },
          right: { title: 'Schema-on-write helps when…', points: ['All records are expected to have the same structure', 'You want the DB to enforce required fields and types', 'You want the schema as living documentation'] }
        },
        { t: 'callout', kind: 'real', x: 'The two worlds blur: MongoDB can attach a JSON Schema validator to a collection (schema-on-write for documents), and PostgreSQL lets you keep a loose `jsonb` column inside a strict table (schema-on-read inside a schema).' },
        { t: 'callout', kind: 'gotcha', x: 'With schema-on-read, every old document shape you ever wrote must be handled by your code forever (or until you run a backfill). The flexibility is real, but the cost is deferred to the readers.' }
      ]
    },
    {
      id: 'locality-and-convergence',
      title: 'Data locality and the convergence of models',
      tldr: 'A document is stored as one contiguous blob: one read gets everything, but you load and rewrite the whole thing. Meanwhile relational and document databases are copying each other’s features.',
      points: [
        'Locality helps when you usually need most of a document at once (e.g. render a profile page).',
        'Cost: the DB reads the whole document even for one field, and usually rewrites it all on update. Keep documents small.',
        'Locality isn’t unique to documents: Spanner interleaved tables, Oracle cluster tables, Bigtable column families.',
        'Convergence: Postgres/MySQL got JSON columns; document DBs got joins and schema validation. Hybrids are a good path.'
      ],
      blocks: [
        { t: 'p', x: 'A document is typically stored as one continuous string (JSON, XML or a binary form such as MongoDB’s BSON). If your app usually needs the entire document, say to render a page, that **storage locality** is a real advantage: one lookup instead of several index lookups across tables and the disk seeks that come with them.' },
        {
          t: 'compare', q: true,
          left: { title: 'Locality pays off when…', points: ['+ You read most of the document at once', '+ Documents are small and bounded', '+ Updates keep the encoded size the same'] },
          right: { title: 'Locality hurts when…', points: ['- You need a tiny part of a huge document (whole thing is loaded)', '- Every update rewrites the whole document (in place only if the size is unchanged)', '- Documents keep growing (append-heavy arrays)'] }
        },
        { t: 'callout', kind: 'tip', x: 'Rule of thumb: keep documents fairly small and avoid writes that make them grow. An ever-growing array inside one document (for example every comment on a viral post) is a classic mistake. Make those separate records.' },
        { t: 'p', x: 'Grouping related data for locality is not unique to documents:' },
        {
          t: 'cards',
          items: [
            { title: 'Spanner', x: 'Schema can declare that child-table rows are interleaved (stored next to) their parent row.' },
            { title: 'Oracle', x: 'Multi-table index cluster tables store related rows from different tables together.' },
            { title: 'Bigtable family', x: 'Column families (Cassandra, HBase) group columns that are read together.' }
          ]
        },
        { t: 'h', x: 'The models are converging' },
        { t: 'p', x: 'Relational systems added JSON/XML types with indexing and queries inside the documents: PostgreSQL (`json`/`jsonb`), MySQL 5.7+ (`JSON`), IBM DB2. On the other side, document databases picked up relational-style features: join-like queries (MongoDB’s `$lookup`), client-side reference resolution in some drivers, and optional schema validation.' },
        {
          t: 'flow', q: true,
          cap: 'Each side borrows the other’s best idea. A hybrid lets you use documents where data is tree-shaped and tables where it is relational.',
          nodes: [
            { id: 'r', label: 'Relational DB', sub: '+ JSON columns', col: 0, row: 0.5, color: 'green' },
            { id: 'h', label: 'Hybrid\n(your app)', sub: 'best of both', col: 1.6, row: 0.5, color: 'amber', shape: 'round' },
            { id: 'd', label: 'Document DB', sub: '+ joins, validation', col: 3.2, row: 0.5, color: 'blue' }
          ],
          edges: [
            { from: 'r', to: 'h', label: 'adds documents' },
            { from: 'd', to: 'h', label: 'adds joins' }
          ]
        },
        { t: 'callout', kind: 'real', x: 'A very common production pattern: relational tables for the core entities and relationships, plus a `jsonb` column for the loosely structured “extra attributes”. You get constraints and joins where you need them and flexibility where you don’t.' }
      ]
    },
    {
      id: 'declarative-vs-imperative',
      title: 'Query languages: declarative vs imperative',
      tldr: 'Declarative (SQL) states *what* data you want; imperative code states *how* to get it. Declarative queries are shorter, hide engine internals so the database can optimise freely, and parallelise well.',
      points: [
        'Imperative = step-by-step instructions (loops, variables, order). Declarative = describe the pattern/conditions of the result.',
        'The query optimizer decides indexes, join methods and execution order, so engines can get faster without changing your queries.',
        'Declarative gives the database freedom: it may reorder rows or compact storage because the query never promised an order.',
        'Declarative queries parallelise across cores and machines far more easily than ordered loops.'
      ],
      blocks: [
        { t: 'p', x: 'When SQL arrived it brought a new style: you describe the result, not the procedure. IMS and CODASYL queried imperatively, with application code (often COBOL) looping over records one at a time. Compare “return only the sharks” in three notations:' },
        {
          t: 'tabs',
          tabs: [
            { label: 'Imperative (JS)', blocks: [{ t: 'code', lang: 'js', x: `function getSharks() {
  var sharks = [];
  for (var i = 0; i < animals.length; i++) {
    if (animals[i].family === "Sharks") {
      sharks.push(animals[i]);
    }
  }
  return sharks;
}` }] },
            { label: 'SQL', blocks: [{ t: 'code', lang: 'sql', x: `SELECT * FROM animals WHERE family = 'Sharks';` }] },
            { label: 'Relational algebra', blocks: [{ t: 'code', lang: 'text', x: `sharks = σ family = "Sharks" (animals)

-- σ (sigma) is the selection operator:
-- keep only the rows matching the condition` }] }
          ]
        },
        {
          t: 'flow', q: true,
          cap: 'You say what you want; the optimizer picks the how. Add an index or upgrade the engine and the same query gets faster.',
          nodes: [
            { id: 'q', label: 'Declarative query', sub: 'what, not how', col: 0, row: 0.5, color: 'teal', shape: 'round' },
            { id: 'o', label: 'Query optimizer', sub: 'picks the plan', col: 1.25, row: 0.5, color: 'blue' },
            { id: 'p1', label: 'Plan A', sub: 'index scan', col: 2.5, row: 0, color: 'green' },
            { id: 'p2', label: 'Plan B', sub: 'full scan, parallel', col: 2.5, row: 1, color: 'gray' },
            { id: 'r', label: 'Same result', col: 3.75, row: 0.5, color: 'amber', shape: 'round' }
          ],
          edges: [
            { from: 'q', to: 'o' },
            { from: 'o', to: 'p1', label: 'chosen' },
            { from: 'o', to: 'p2', label: 'rejected', style: 'dashed' },
            { from: 'p1', to: 'r' },
            { from: 'p2', to: 'r', style: 'dashed' }
          ]
        },
        { t: 'h', x: 'Why declarative wins' },
        {
          t: 'cards',
          items: [
            { title: 'Concise', x: 'Typically shorter and easier to work with than an imperative API.' },
            { title: 'Hides engine details', x: 'No promise about row order, indexes or storage layout, so the DB can change them safely.' },
            { title: 'Parallelisable', x: 'Only the result pattern is specified, so the DB may run it across cores and machines.' }
          ]
        },
        { t: 'callout', kind: 'example', title: 'Why order promises matter', x: 'Say the database wants to reclaim free disk space by moving records around, which changes the order animals come back in. With SQL that is safe: the query never promised an order. With imperative code the database can never be sure the loop isn’t relying on that order, so it can’t risk it. Being *less* powerful is what gives the engine room to optimise.' },
        { t: 'callout', kind: 'interview', x: 'When you hear “why not just write the loop in application code?”, the answer is the optimizer. Mention `EXPLAIN` to inspect the plan and an index to change it without touching the query.' }
      ]
    },
    {
      id: 'declarative-web',
      title: 'Declarative queries on the web (CSS and XSL)',
      tldr: 'The same advantage shows up in browsers: a CSS rule declares which elements to style and the browser keeps it correct, while imperative DOM code is long, brittle and can’t be optimised by the vendor.',
      points: [
        'CSS `li.selected > p` and XSL `li[@class=\'selected\']/p` are declarative patterns that select elements.',
        'The imperative JavaScript equivalent is longer and harder to read.',
        'It also has bugs the declarative version doesn’t: the style isn’t removed when the class changes.',
        'Browser vendors can speed up CSS/XPath without breaking pages; hand-written loops would need rewriting.'
      ],
      blocks: [
        { t: 'p', x: 'Imagine a navigation menu where the current page’s item has the class `selected`, and you want the page title (the `<p>` inside it) to get a blue background. Which elements should match? Those `<p>` whose direct parent is an `<li class="selected">`.' },
        {
          t: 'flow', q: true,
          cap: 'The rule `li.selected > p` is a pattern over the tree. The browser finds every match, and stops matching when the class is removed.',
          nodes: [
            { id: 'ul', label: 'ul', sub: 'navigation list', col: 0, row: 0.5, color: 'gray' },
            { id: 'l1', label: 'li.selected', sub: 'class = selected', col: 1.4, row: 0, color: 'green' },
            { id: 'l2', label: 'li', sub: 'no class', col: 1.4, row: 1, color: 'gray' },
            { id: 'p1', label: 'p: Sharks', sub: 'match → blue', col: 2.8, row: 0, color: 'green' },
            { id: 'p2', label: 'p: Whales', sub: 'no match', col: 2.8, row: 1, color: 'gray' }
          ],
          edges: [
            { from: 'ul', to: 'l1' }, { from: 'ul', to: 'l2' },
            { from: 'l1', to: 'p1', label: 'li.selected > p', color: 'green' },
            { from: 'l2', to: 'p2', label: 'not selected', style: 'dashed' }
          ]
        },
        {
          t: 'tabs',
          tabs: [
            { label: 'CSS', blocks: [{ t: 'code', lang: 'text', x: `li.selected > p {
  background-color: blue;
}` }] },
            { label: 'XSL / XPath', blocks: [{ t: 'code', lang: 'text', x: `<xsl:template match="li[@class='selected']/p">
  <fo:block background-color="blue">
    <xsl:apply-templates/>
  </fo:block>
</xsl:template>` }] },
            { label: 'Imperative DOM', blocks: [{ t: 'code', lang: 'js', x: `var lis = document.getElementsByTagName("li");
for (var i = 0; i < lis.length; i++) {
  if (lis[i].className === "selected") {
    var children = lis[i].childNodes;
    for (var j = 0; j < children.length; j++) {
      var c = children[j];
      if (c.nodeType === Node.ELEMENT_NODE && c.tagName === "P") {
        c.setAttribute("style", "background-color: blue");
      }
    }
  }
}` }] }
          ]
        },
        { t: 'p', x: 'The JavaScript works but it is awful, and not just because it is long:' },
        {
          t: 'ul',
          items: [
            '**It doesn’t stay correct.** If the user clicks another page and `selected` moves, the blue stays on the old item until the whole page reloads. With CSS the browser notices the rule no longer applies and removes the style immediately.',
            '**You can’t pick up improvements.** To use `getElementsByClassName` or `document.evaluate()` for speed you must rewrite the code, whereas browser vendors can make CSS and XPath faster without breaking anyone.'
          ]
        },
        { t: 'callout', kind: 'key', x: 'A declarative language is not only shorter: it is **self-maintaining** (re-evaluated when the data changes) and **upgradable** (the engine can improve under it). That’s the same reason SQL beat imperative database APIs.' }
      ]
    },
    {
      id: 'mapreduce-querying',
      title: 'MapReduce querying',
      tldr: 'MapReduce sits between declarative and imperative: you write small pure map and reduce functions and the framework runs them across many documents or machines. Most systems later added a declarative pipeline instead.',
      points: [
        '`map` is called once per matching document and emits key-value pairs; the framework groups by key; `reduce` combines the values of each key.',
        'Both functions must be pure (no side effects, no extra queries) so the engine can run them anywhere, in any order, and retry them.',
        'Writing two coordinated functions is harder than one query, and the optimizer can’t see inside your code.',
        'MongoDB added the declarative aggregation pipeline (2.2): NoSQL tends to reinvent SQL in disguise.'
      ],
      blocks: [
        { t: 'p', x: 'MapReduce is a programming model for bulk processing across many machines, popularised by Google. Some NoSQL stores (MongoDB, CouchDB) offered a limited form for read-only queries over many documents. It is neither fully declarative nor fully imperative: the *logic* of the query is code snippets that the framework calls repeatedly. (Chapter 10 covers MapReduce in depth.)' },
        { t: 'p', x: 'The running example: a marine biologist logs an observation every time animals are seen, and wants the number of sharks sighted per month.' },
        {
          t: 'flow', q: true,
          cap: 'MapReduce on the shark report: map emits (month, count) per observation; the framework groups by key; reduce sums each group.',
          nodes: [
            { id: 'd1', label: 'Observation', sub: '25 Dec 1995, 3 sharks', col: 0, row: 0, color: 'teal', shape: 'db' },
            { id: 'd2', label: 'Observation', sub: '12 Dec 1995, 4 sharks', col: 0, row: 1, color: 'teal', shape: 'db' },
            { id: 'm1', label: 'map()', sub: 'emit("1995-12", 3)', col: 1, row: 0, color: 'blue' },
            { id: 'm2', label: 'map()', sub: 'emit("1995-12", 4)', col: 1, row: 1, color: 'blue' },
            { id: 'g', label: 'Group by key', sub: '"1995-12" → [3, 4]', col: 2, row: 0.5, color: 'amber' },
            { id: 'r', label: 'reduce()', sub: 'sum → 7', col: 3, row: 0.5, color: 'green' }
          ],
          edges: [
            { from: 'd1', to: 'm1' }, { from: 'd2', to: 'm2' },
            { from: 'm1', to: 'g' }, { from: 'm2', to: 'g' },
            { from: 'g', to: 'r' }
          ]
        },
        { t: 'p', x: 'Here is the same report three ways. Notice how the SQL says *what*, MapReduce spells out *how* in two functions, and the aggregation pipeline brings the declarative style back using JSON syntax.' },
        {
          t: 'tabs',
          tabs: [
            { label: 'SQL (PostgreSQL)', blocks: [{ t: 'code', lang: 'sql', x: `SELECT date_trunc('month', observation_timestamp) AS observation_month,
       sum(num_animals) AS total_animals
FROM observations
WHERE family = 'Sharks'
GROUP BY observation_month;` }] },
            { label: 'MongoDB MapReduce', blocks: [{ t: 'code', lang: 'js', x: `db.observations.mapReduce(
  function map() {
    var year  = this.observationTimestamp.getFullYear();
    var month = this.observationTimestamp.getMonth() + 1;
    emit(year + "-" + month, this.numAnimals);
  },
  function reduce(key, values) {
    return Array.sum(values);
  },
  { query: { family: "Sharks" }, out: "monthlySharkReport" }
);` }] },
            { label: 'Aggregation pipeline', blocks: [{ t: 'code', lang: 'js', x: `db.observations.aggregate([
  { $match: { family: "Sharks" } },
  { $group: {
      _id: {
        year:  { $year:  "$observationTimestamp" },
        month: { $month: "$observationTimestamp" }
      },
      totalAnimals: { $sum: "$numAnimals" }
  } }
]);` }] }
          ]
        },
        { t: 'callout', kind: 'warn', title: 'Pure functions only', x: '`map` and `reduce` must use only their inputs: no extra database queries, no side effects. That restriction is what lets the engine run them on any machine, in any order, and simply re-run them after a failure. They can still parse strings, call libraries and compute things.' },
        { t: 'p', x: 'Two coordinated JavaScript functions are harder to write than one query, and a declarative language gives the optimizer more to work with. That is why MongoDB added the **aggregation pipeline** in 2.2. It is about as expressive as a subset of SQL, with a JSON syntax; the difference is mostly taste.' },
        { t: 'details', title: 'Go deeper: is SQL tied to one machine? Is MapReduce the only way to distribute?', blocks: [
          { t: 'p', x: 'No to both. SQL says nothing about running on a single node: there are many distributed SQL engines, and SQL can be compiled into a pipeline of MapReduce jobs (Chapter 10). MapReduce has no monopoly on distributed query execution. Also, running JavaScript inside a query isn’t unique to MapReduce: some SQL databases can be extended with JavaScript functions too.' }
        ] },
        { t: 'callout', kind: 'real', x: 'MongoDB deprecated its `mapReduce` command in version 5.0 in favour of the aggregation pipeline. The same arc (low-level code → declarative query language) played out with Hadoop MapReduce → Hive/Spark SQL. The moral: a NoSQL system may find itself reinventing SQL in disguise.' }
      ]
    },
    {
      id: 'graph-like-models',
      title: 'Graph-like data models: when everything connects',
      tldr: 'If many-to-many relationships dominate your data, model it as a graph: vertices (things) and edges (relationships). Graphs also store very different kinds of things in one consistent structure.',
      points: [
        'Document fits trees and no relationships; relational handles simple many-to-many; as connections grow complex, a graph is more natural.',
        'A graph is vertices (nodes, entities) and edges (relationships, arcs).',
        'Typical graphs: social network, web links, road or rail networks. Algorithms: shortest path (navigation), PageRank (web).',
        'Graphs needn’t be homogeneous: Facebook stores people, places, events, check-ins and comments as one graph.'
      ],
      blocks: [
        { t: 'p', x: 'Many-to-many relationships are the feature that separates the data models. With mostly one-to-many (tree) data or no relationships, the document model is fine. Simple many-to-many works in a relational database. But when connections become the *point* of the data, with queries like “friends of friends” or “is A reachable from B”, a graph models it most directly.' },
        {
          t: 'cards',
          items: [
            { title: 'Social graph', x: 'Vertices: people. Edges: who knows whom.' },
            { title: 'Web graph', x: 'Vertices: pages. Edges: links. PageRank ranks pages on it.' },
            { title: 'Road / rail network', x: 'Vertices: junctions. Edges: roads. Navigation = shortest path.' }
          ]
        },
        { t: 'p', x: 'Graphs are not limited to one kind of vertex. They are also a uniform way to put completely different objects in one store: Facebook keeps a single graph where vertices are people, locations, events, check-ins and comments, and edges say who is friends with whom, which check-in happened where, who commented on what, and who attended which event.' },
        { t: 'p', x: 'The rest of the chapter uses one example, a graph of two people who emigrated: **Lucy**, born in Idaho (USA), and **Alain**, born in Beaune (France). They are married and live in London. (This is a simplified version of the book’s Figure 2-5. In the full picture France has *départements* and *régions* while the US has *counties* and *states*.)' },
        {
          t: 'flow', q: true, cw: 180,
          cap: 'The running example: people, places, and a chain of WITHIN edges linking each place to bigger regions. Note the different granularity (Lucy’s birthplace is a state, Alain’s a city).',
          nodes: [
            { id: 'eu', label: 'Europe', sub: 'continent', col: 3, row: 0, color: 'blue' },
            { id: 'us', label: 'United States', sub: 'country', col: 0, row: 1, color: 'blue' },
            { id: 'uk', label: 'United Kingdom', sub: 'country', col: 2, row: 1, color: 'blue' },
            { id: 'fr', label: 'France', sub: 'country', col: 4, row: 1, color: 'blue' },
            { id: 'id', label: 'Idaho', sub: 'state', col: 0, row: 2, color: 'green' },
            { id: 'lo', label: 'London', sub: 'city', col: 2, row: 2, color: 'green' },
            { id: 'be', label: 'Beaune', sub: 'city', col: 4, row: 2, color: 'green' },
            { id: 'lu', label: 'Lucy', sub: 'person', col: 1, row: 3, color: 'amber' },
            { id: 'al', label: 'Alain', sub: 'person', col: 3, row: 3, color: 'amber' }
          ],
          edges: [
            { from: 'id', to: 'us', label: 'within' },
            { from: 'lo', to: 'uk', label: 'within' },
            { from: 'uk', to: 'eu', label: 'within' },
            { from: 'fr', to: 'eu', label: 'within' },
            { from: 'be', to: 'fr', label: 'within*' },
            { from: 'lu', to: 'id', label: 'born_in' },
            { from: 'lu', to: 'lo', label: 'lives_in' },
            { from: 'al', to: 'lo', label: 'lives_in' },
            { from: 'al', to: 'be', label: 'born_in' },
            { from: 'lu', to: 'al', label: 'married', arrow: false }
          ]
        },
        { t: 'callout', kind: 'note', x: '`within*` on the Beaune edge stands for a chain (Beaune → Côte-d’Or → Burgundy → France) that the book’s figure spells out. We shorten it here to keep the diagram readable.' },
        { t: 'callout', kind: 'real', x: 'Graph stores and engines: Neo4j (property graph, Cypher), Amazon Neptune (property graph and RDF), JanusGraph, TigerGraph; Datomic (triples + Datalog). Facebook’s TAO serves its social graph at huge scale.' },
        { t: 'callout', kind: 'interview', x: 'Reach for a graph when the **queries** are about paths and neighbourhoods (recommendations, fraud rings, dependency or permission graphs) and the depth is not known in advance. For “list my orders”, a graph adds nothing.' }
      ]
    },
    {
      id: 'property-graphs',
      title: 'Property graphs',
      tldr: 'A property graph has vertices and edges, both carrying free-form key-value properties; edges are labelled and directed. You can think of it as just two tables, vertices and edges, with indexes in both directions.',
      points: [
        'Vertex = id + properties + incoming edges + outgoing edges. Edge = id + tail vertex + head vertex + label + properties.',
        'Any vertex can link to any other; there’s no schema restricting what can relate to what.',
        'Given a vertex you can efficiently find incoming and outgoing edges, so you traverse forward and backward.',
        'Labels let one graph hold many kinds of relationships; graphs evolve easily as features are added.'
      ],
      blocks: [
        {
          t: 'compare', q: true,
          left: { title: 'Vertex', sub: 'a thing', points: ['A unique ID', 'A set of outgoing edges', 'A set of incoming edges', 'Properties (key-value pairs)'] },
          right: { title: 'Edge', sub: 'a relationship', points: ['A unique ID', 'Tail vertex (where it starts)', 'Head vertex (where it ends)', 'A label: the kind of relationship', 'Properties (key-value pairs)'] }
        },
        { t: 'p', x: 'The easiest way to see how this works is to implement it in a relational database: two tables. Properties go in a JSON column, and there are indexes on both ends of the edges so you can walk either direction.' },
        {
          t: 'code', lang: 'sql', cap: 'A property graph as two relational tables',
          x: `CREATE TABLE vertices (
  vertex_id   integer PRIMARY KEY,
  properties  json
);
CREATE TABLE edges (
  edge_id     integer PRIMARY KEY,
  tail_vertex integer REFERENCES vertices (vertex_id),
  head_vertex integer REFERENCES vertices (vertex_id),
  label       text,
  properties  json
);
CREATE INDEX edges_tails ON edges (tail_vertex);  -- outgoing edges
CREATE INDEX edges_heads ON edges (head_vertex);  -- incoming edges`
        },
        {
          t: 'table', q: true,
          head: ['edge_id', 'tail_vertex', 'head_vertex', 'label', 'meaning'],
          rows: [
            ['10', '1 (Lucy)', '2 (Idaho)', 'born_in', 'Lucy was born in Idaho'],
            ['11', '2 (Idaho)', '3 (United States)', 'within', 'Idaho is in the US'],
            ['12', '1 (Lucy)', '5 (London)', 'lives_in', 'Lucy lives in London']
          ],
          cap: 'Example rows in the `edges` table; vertices 1, 2, 3, 5 hold `{"name": "Lucy"}` etc.'
        },
        { t: 'h', x: 'Three consequences of the model' },
        {
          t: 'cards',
          items: [
            { title: 'No restrictions', x: 'Any vertex can connect to any other. No schema decides what may be associated.' },
            { title: 'Two-way traversal', x: 'Indexes on tail and head mean you can find both incoming and outgoing edges and walk forward or backward.' },
            { title: 'Many relationship kinds', x: 'Different labels in one graph keep a clean model while storing very different facts.' }
          ]
        },
        { t: 'p', x: 'This flexibility handles things that are painful in a traditional relational schema: regional structures that differ per country (French départements and régions vs US counties and states), historical quirks like a country inside a country, and varying granularity (Lucy’s residence is a city, her birthplace only a state). You can even keep extending: add allergens as vertices, link people to allergies and foods to ingredients, and then query “what is safe for each person to eat?”. Graphs are good for **evolvability**.' },
        { t: 'h', x: 'Isn’t this just CODASYL again?' },
        { t: 'p', x: 'At first glance the network model looks the same as a graph database. It isn’t:' },
        {
          t: 'table',
          head: ['', 'CODASYL (network model)', 'Graph database'],
          rows: [
            ['Schema', 'Fixed: which record type may nest in which', 'None: any vertex can link to any vertex'],
            ['Reaching a record', 'Only by following an access path', 'By unique ID, or via an index on a property'],
            ['Order of children', 'Ordered sets the DB must maintain', 'Unordered; sort in the query if needed'],
            ['Queries', 'Imperative, brittle', 'Imperative if you like, but usually declarative (Cypher, SPARQL)']
          ]
        },
        { t: 'callout', kind: 'real', x: 'Facebook’s TAO and Neo4j both use this “labelled, directed, property-carrying edges” shape; AWS Neptune can serve it with openCypher or Gremlin. Gremlin is the imperative alternative to the declarative languages in the next topics.' }
      ]
    },
    {
      id: 'cypher',
      title: 'The Cypher query language',
      tldr: 'Cypher is a declarative query language for property graphs (Neo4j). You draw the pattern you want with ASCII-art arrows and the database finds every match; `*0..` means “follow this edge zero or more times”.',
      points: [
        'Create data with arrow notation: `(Idaho)-[:WITHIN]->(USA)` makes a labelled edge between named vertices.',
        '`MATCH` describes a pattern; unnamed vertices are `()`; `RETURN` picks what to output.',
        '`:WITHIN*0..` is like regex `*`: follow WITHIN edges any number of times, even zero.',
        'It’s declarative: the optimizer may start from people or from the two Location vertices and work backward.'
      ],
      blocks: [
        { t: 'p', x: '**Cypher** was created for the Neo4j database (the name comes from a character in *The Matrix*, not from cryptography). Each vertex gets a symbolic name, and arrows describe edges. Here is part of our example graph being created:' },
        {
          t: 'code', lang: 'cypher', cap: 'Creating vertices and edges',
          x: `CREATE
  (NAmerica:Location {name:'North America', type:'continent'}),
  (USA:Location      {name:'United States',  type:'country'  }),
  (Idaho:Location    {name:'Idaho',          type:'state'    }),
  (Lucy:Person       {name:'Lucy' }),
  (Idaho) -[:WITHIN]->  (USA)  -[:WITHIN]-> (NAmerica),
  (Lucy)  -[:BORN_IN]-> (Idaho)`
        },
        { t: 'p', x: 'Now the interesting question: **find the names of all the people who emigrated from the United States to Europe**. That means: a person with a `BORN_IN` edge to some place that is (directly or indirectly) within the US, *and* a `LIVES_IN` edge to a place within Europe.' },
        {
          t: 'code', lang: 'cypher', q: true, cap: 'Who was born in the US and lives in Europe?',
          x: `MATCH
  (person) -[:BORN_IN]->  () -[:WITHIN*0..]-> (us:Location {name:'United States'}),
  (person) -[:LIVES_IN]-> () -[:WITHIN*0..]-> (eu:Location {name:'Europe'})
RETURN person.name`
        },
        {
          t: 'steps',
          items: [
            { title: 'Bind the person', x: '`(person)` can be any vertex; `-[:BORN_IN]->` follows an outgoing BORN_IN edge to an unnamed place `()`.' },
            { title: 'Climb the hierarchy', x: '`-[:WITHIN*0..]->` follows WITHIN edges zero or more times until it reaches the Location named “United States”.' },
            { title: 'Repeat for residence', x: 'The same person must also have a LIVES_IN edge that leads, through WITHIN edges, to “Europe”.' },
            { title: 'Return', x: 'For every vertex satisfying both patterns, output its `name` property.' }
          ]
        },
        { t: 'widget', name: 'graph-traverse', q: true, cap: 'Try: run “born in the US, lives in Europe” and step through the traversal: climb the WITHIN edges, then match BORN_IN and LIVES_IN.' },
        { t: 'h', x: 'The optimizer can run this either way' },
        {
          t: 'compare',
          left: { title: 'Plan A: start from people', sub: 'the way the query reads', points: ['Scan every person', 'Check each one’s birthplace and residence chains', 'Keep those matching both', '- Slow if there are millions of people'] },
          right: { title: 'Plan B: start from places', sub: 'work backward with an index', points: ['Index on `name` finds “United States” and “Europe”', 'Follow incoming WITHIN edges to collect every place in each', 'Follow incoming BORN_IN / LIVES_IN to people', '+ Usually far fewer vertices touched'] }
        },
        { t: 'callout', kind: 'key', x: 'As with any declarative language you don’t pick the plan. The optimizer chooses whichever it predicts is cheapest, and you just write the pattern.' },
        { t: 'callout', kind: 'note', x: 'Graph querying is now being standardised: SQL:2023 added property-graph pattern matching (SQL/PGQ) and ISO released **GQL** (2024), a Cypher-style language. The pattern-with-arrows idea is here to stay.' }
      ]
    },
    {
      id: 'graph-queries-in-sql',
      title: 'Graph queries in SQL',
      tldr: 'You can store a graph in SQL tables and query it, but variable-length traversal needs recursive common table expressions (`WITH RECURSIVE`), which get long and clumsy compared to Cypher’s `*0..`.',
      points: [
        'Relational queries usually know their joins up front; graph traversals have an unknown number of hops.',
        'Since SQL:1999, `WITH RECURSIVE` expresses variable-length paths (PostgreSQL, DB2, Oracle, SQL Server).',
        'The book’s emigrant query: 4 lines of Cypher vs 29 lines of recursive SQL.',
        'Moral: different data models are designed for different use cases; pick one suited to the application.'
      ],
      blocks: [
        { t: 'p', x: 'If graph data fits in two relational tables, can SQL query it? Yes, with difficulty. In a normal SQL query you know in advance which joins you need. In a graph query you may have to follow a *variable number* of edges before you find what you want.' },
        { t: 'p', x: 'That is exactly the `:WITHIN*0..` part of the Cypher query: a person’s `LIVES_IN` edge may point at a street, a city, a region, a state, or a country, each several levels below “Europe”. In SQL the tool for that is a **recursive CTE**: start from a seed set of rows, repeatedly join in the next hop, and stop when no new rows appear.' },
        {
          t: 'flow', q: true, cw: 180,
          cap: 'How `in_europe` is built: seed with Europe, then each round adds every vertex that has a WITHIN edge into the current set, until a round adds nothing.',
          nodes: [
            { id: 'r0', label: 'Round 0', sub: 'seed: Europe', col: 0, row: 0, color: 'blue' },
            { id: 'r1', label: 'Round 1', sub: '+ UK, France', col: 1, row: 0, color: 'green' },
            { id: 'r2', label: 'Round 2', sub: '+ England, Burgundy', col: 2, row: 0, color: 'green' },
            { id: 'r3', label: 'Round 3', sub: '+ London, Côte-d’Or', col: 3, row: 0, color: 'green' },
            { id: 'r4', label: 'Round 4', sub: '+ Beaune, then stop', col: 4, row: 0, color: 'amber' }
          ],
          edges: [
            { from: 'r0', to: 'r1' },
            { from: 'r1', to: 'r2' },
            { from: 'r2', to: 'r3' },
            { from: 'r3', to: 'r4' }
          ]
        },
        {
          t: 'tabs', q: true,
          tabs: [
            { label: 'Cypher (4 lines)', blocks: [{ t: 'code', lang: 'cypher', x: `MATCH
  (person) -[:BORN_IN]->  () -[:WITHIN*0..]-> (us:Location {name:'United States'}),
  (person) -[:LIVES_IN]-> () -[:WITHIN*0..]-> (eu:Location {name:'Europe'})
RETURN person.name` }] },
            { label: 'SQL (recursive CTEs)', blocks: [
              { t: 'code', lang: 'sql', x: `WITH RECURSIVE
  in_usa(id) AS (
    SELECT vertex_id FROM vertices WHERE properties->>'name' = 'United States'
    UNION
    SELECT e.tail_vertex FROM edges e
      JOIN in_usa ON e.head_vertex = in_usa.id WHERE e.label = 'within'),
  in_europe(id) AS (
    SELECT vertex_id FROM vertices WHERE properties->>'name' = 'Europe'
    UNION
    SELECT e.tail_vertex FROM edges e
      JOIN in_europe ON e.head_vertex = in_europe.id WHERE e.label = 'within')
SELECT p.properties->>'name'
FROM vertices p
JOIN edges b ON b.tail_vertex = p.vertex_id AND b.label = 'born_in'
             AND b.head_vertex IN (SELECT id FROM in_usa)
JOIN edges l ON l.tail_vertex = p.vertex_id AND l.label = 'lives_in'
             AND l.head_vertex IN (SELECT id FROM in_europe);` },
              { t: 'p', x: 'Condensed from the book’s 29-line version, which builds four sets (`in_usa`, `in_europe`, `born_in_usa`, `lives_in_europe`) and joins them.' }
            ] }
          ]
        },
        { t: 'callout', kind: 'key', q: true, x: 'Same question: ~4 lines in one language, 20–30 in another. The data can be *represented* in any model, but the queries you care about decide which model feels natural. SQL is not “bad”; it simply wasn’t designed around variable-length traversal.' },
        { t: 'callout', kind: 'gotcha', x: 'Recursive CTEs work for modest graphs, but deep traversals over huge edge tables turn into repeated large joins. If “friends within 4 hops” is your core query, test it at realistic scale before committing to SQL.' }
      ]
    },
    {
      id: 'triple-stores-sparql',
      title: 'Triple-stores and SPARQL',
      tldr: 'A triple-store is the property graph model in different words: all data is (subject, predicate, object) statements. SPARQL queries it, and RDF/semantic web are optional baggage you can ignore.',
      points: [
        'A triple is (subject, predicate, object), e.g. (Jim, likes, bananas).',
        'Object is either a primitive value (a property: `(lucy, age, 33)`) or another vertex (an edge: `(lucy, marriedTo, alain)`).',
        'RDF is a data-exchange format whose names are URIs so data from different sites doesn’t clash; the semantic web never really happened, but triples are a fine internal model.',
        'SPARQL (pronounced “sparkle”) is similar to Cypher, and even more concise for this query.'
      ],
      blocks: [
        { t: 'p', x: 'The triple-store model is mostly equivalent to the property graph; it just uses different words. Everything is a three-part statement: **subject**, **predicate** (the verb), **object**. The subject is a vertex. The object is one of two things:' },
        {
          t: 'table', q: true,
          head: ['Object is…', 'Then the triple is…', 'Property-graph equivalent'],
          rows: [
            ['A plain value (string, number)', '(*lucy*, *name*, "Lucy")', 'A property on vertex `lucy`: `{name: "Lucy"}`'],
            ['Another vertex', '(*lucy*, *marriedTo*, *alain*)', 'An edge labelled `marriedTo` from lucy to alain']
          ],
          cap: 'Triples = vertices, properties and edges expressed uniformly'
        },
        { t: 'p', x: 'In the Turtle format, `_:name` is a vertex label that is only meaningful inside the file, and semicolons let you say several things about the same subject:' },
        {
          t: 'code', lang: 'text', cap: 'The example graph as Turtle triples',
          x: `@prefix : <urn:example:>.
_:lucy     a :Person;   :name "Lucy";          :bornIn _:idaho.
_:idaho    a :Location; :name "Idaho";         :type "state";   :within _:usa.
_:usa      a :Location; :name "United States"; :type "country"; :within _:namerica.
_:namerica a :Location; :name "North America"; :type "continent".`
        },
        { t: 'h', x: 'SPARQL and the same query' },
        {
          t: 'tabs', q: true,
          tabs: [
            { label: 'SPARQL', blocks: [{ t: 'code', lang: 'sparql', x: `PREFIX : <urn:example:>

SELECT ?personName WHERE {
  ?person :name ?personName.
  ?person :bornIn  / :within* / :name "United States".
  ?person :livesIn / :within* / :name "Europe".
}` }] },
            { label: 'Cypher', blocks: [{ t: 'code', lang: 'cypher', x: `MATCH
  (person) -[:BORN_IN]->  () -[:WITHIN*0..]-> (us:Location {name:'United States'}),
  (person) -[:LIVES_IN]-> () -[:WITHIN*0..]-> (eu:Location {name:'Europe'})
RETURN person.name` }] }
          ]
        },
        { t: 'p', x: 'Because SPARQL borrowed ideas that Cypher later reused, the two look alike: `?person :bornIn / :within* ?location` corresponds to `(person)-[:BORN_IN]->()-[:WITHIN*0..]->(location)`. Variables start with `?`. And because RDF doesn’t distinguish properties from edges (both are predicates), you can match properties with the same syntax: `?usa :name "United States"` vs Cypher’s `(usa {name:\'United States\'})`.' },
        { t: 'details', title: 'Go deeper: the semantic web and RDF', blocks: [
          { t: 'p', x: 'The **semantic web** idea is simple and reasonable: sites already publish text and pictures for humans, so why not also publish machine-readable data, and let a web of data be combined automatically? **RDF** (Resource Description Framework) was the format for that. It was overhyped in the early 2000s, buried under acronyms and heavy standards, and hasn’t been realised in practice.' },
          { t: 'p', x: 'RDF’s odd-looking quirks come from internet-wide data exchange. Subjects, predicates and objects are often URIs, like `<http://my-company.com/namespace#within>`, so your `within` can’t clash with someone else’s `within`. The URL doesn’t need to resolve; it’s only a namespace. RDF can also be written in a verbose XML syntax; Turtle is much easier to read.' }
        ] },
        { t: 'callout', kind: 'real', x: 'Triples are useful even without the semantic web. Datomic is a triple-like database that explicitly doesn’t claim any link to it (technically it stores 5-tuples, with two extra fields for versioning). Wikidata and many knowledge graphs expose RDF and SPARQL, and Apache Jena converts between RDF formats.' }
      ]
    },
    {
      id: 'datalog',
      title: 'The foundation: Datalog',
      tldr: 'Datalog is an older, rule-based language that Cypher and SPARQL build on. You state facts, then define reusable rules (including recursive ones) and ask questions. It is less handy for one-offs but composes well for complex data.',
      points: [
        'Data is written as facts: `predicate(subject, object)`, e.g. `within(idaho, usa)`.',
        'A rule `head :- body` says: if everything in the body matches, the head is true (and derived).',
        'Variables start with an uppercase letter; rules can call other rules and themselves (recursion).',
        'Used by Datomic (and Cascalog on Hadoop); building a query from small named pieces makes it reusable.'
      ],
      blocks: [
        { t: 'p', x: '**Datalog** was studied heavily by academics in the 1980s. It’s a subset of Prolog, and the data model resembles triples: instead of (*subject*, *predicate*, *object*) you write `predicate(subject, object)`.' },
        {
          t: 'code', lang: 'datalog', cap: 'Facts: a slice of the graph',
          x: `name(namerica, 'North America').   type(namerica, continent).
name(usa, 'United States').        type(usa, country).     within(usa, namerica).
name(idaho, 'Idaho').              type(idaho, state).     within(idaho, usa).
name(lucy, 'Lucy').                born_in(lucy, idaho).`
        },
        { t: 'p', x: 'Cypher and SPARQL jump straight into `SELECT`/`MATCH`. Datalog moves one small step at a time: you define **rules** that create new, derived predicates from stored data or from other rules, a bit like functions calling functions.' },
        {
          t: 'code', lang: 'datalog', q: true, cap: 'Rules 1 and 2 define “within, transitively”; rule 3 builds the migrated query on top',
          x: `within_recursive(Location, Name) :- name(Location, Name).             /* Rule 1 */

within_recursive(Location, Name) :- within(Location, Via),            /* Rule 2 */
                                    within_recursive(Via, Name).

migrated(Name, BornIn, LivingIn) :- name(Person, Name),               /* Rule 3 */
                                    born_in(Person, BornLoc),
                                    within_recursive(BornLoc, BornIn),
                                    lives_in(Person, LivingLoc),
                                    within_recursive(LivingLoc, LivingIn).

?- migrated(Who, 'United States', 'Europe').     /* Who = 'Lucy'. */`
        },
        { t: 'p', x: 'A rule applies if the system finds a match for **all** predicates on the right of `:-`. When it applies, it is as though the left side were added to the database with the variables filled in. Rule 1 says every place is within itself (by name). Rule 2 says: if `Location` is within `Via`, and `Via` is within something named `Name`, so is `Location`. Applying the rules repeatedly derives everything:' },
        {
          t: 'flow', q: true,
          cap: 'Datalog derives “Idaho is within North America” by applying rule 2 twice: each application bridges one `within` edge. Rule 3 then reads off the migrated people.',
          nodes: [
            { id: 'id', label: 'idaho', sub: 'name: Idaho', col: 0, row: 0, color: 'green' },
            { id: 'us', label: 'usa', sub: 'name: United States', col: 1.7, row: 0, color: 'blue' },
            { id: 'na', label: 'namerica', sub: 'name: North America', col: 3.4, row: 0, color: 'blue' }
          ],
          edges: [
            { from: 'id', to: 'us', label: 'within (fact)' },
            { from: 'us', to: 'na', label: 'within (fact)' },
            { from: 'id', to: 'na', label: 'within_recursive (derived)', color: 'amber', style: 'dashed', curve: 60, sides: ['b', 'b'] }
          ]
        },
        {
          t: 'table',
          head: ['Step', 'New facts derived'],
          rows: [
            ['Rule 1', 'within_recursive(namerica, \'North America\'), (usa, \'United States\'), (idaho, \'Idaho\')'],
            ['Rule 2, first time', '(usa, \'North America\'), (idaho, \'United States\')'],
            ['Rule 2, second time', '(idaho, \'North America\')']
          ]
        },
        {
          t: 'tabs',
          tabs: [
            { label: 'Cypher', blocks: [{ t: 'code', lang: 'cypher', x: `MATCH (person) -[:BORN_IN]-> () -[:WITHIN*0..]-> (:Location {name:'United States'}),
      (person) -[:LIVES_IN]-> () -[:WITHIN*0..]-> (:Location {name:'Europe'})
RETURN person.name` }] },
            { label: 'SPARQL', blocks: [{ t: 'code', lang: 'sparql', x: `SELECT ?personName WHERE {
  ?person :name ?personName.
  ?person :bornIn  / :within* / :name "United States".
  ?person :livesIn / :within* / :name "Europe".
}` }] },
            { label: 'Datalog', blocks: [{ t: 'code', lang: 'datalog', x: `?- migrated(Who, 'United States', 'Europe').
/* uses rules 1–3 defined above */` }] }
          ]
        },
        { t: 'callout', kind: 'key', x: 'Datalog needs a different way of thinking and is less convenient for simple one-off queries. In exchange, rules can be **combined and reused** across queries, which copes better when the data and the questions are complex.' },
        { t: 'callout', kind: 'real', x: 'Datomic uses Datalog (with a Clojure-style syntax) as its query language, and Cascalog implements it for large Hadoop datasets. Recursive SQL (`WITH RECURSIVE`) is the closest mainstream cousin.' }
      ]
    },
    /*__NEXT_TOPICS__*/
  ],
  cheatsheet: {
    title: 'Data models cheat sheet',
    blocks: [
      {
        t: 'table',
        head: ['Model', 'Pick it when…', 'Relationships', 'Watch out for', 'Examples'],
        rows: [
          ['Document', 'Self-contained records loaded as a whole; items vary in shape; few links between records', 'One-to-many by nesting', 'Many-to-many means app-side joins; big documents are rewritten whole', 'MongoDB, Couchbase, Firestore, Postgres `jsonb`'],
          ['Relational', 'Structured data; many-to-one and many-to-many; ad hoc queries and constraints matter', 'Foreign keys + joins', 'Tree data gets shredded; migrations; deep traversals are clumsy', 'PostgreSQL, MySQL, SQL Server'],
          ['Property graph', 'Connections are the point; traversals of unknown depth; many entity types in one store', 'Labelled edges', 'Overkill for plain lists; separate system to operate', 'Neo4j, Neptune, JanusGraph'],
          ['Triple-store / Datalog', 'Knowledge graphs; reusable recursive rules; data interchange', '(subject, predicate, object)', 'Steeper learning curve; RDF baggage', 'Datomic, Apache Jena, Wikidata']
        ],
        cap: 'Which data model when',
        q: true
      },
      {
        t: 'table',
        head: ['Language', 'Style', 'Model', 'Remember'],
        rows: [
          ['SQL', 'Declarative', 'Relational', 'Optimizer picks the plan; `WITH RECURSIVE` for variable-length paths'],
          ['MongoDB MapReduce', 'In between (pure JS snippets)', 'Document', 'map emits key/values, reduce combines; deprecated for the pipeline'],
          ['Aggregation pipeline', 'Declarative stages', 'Document', '`$match` → `$group`: SQL-like in JSON syntax'],
          ['Cypher', 'Declarative pattern', 'Property graph', '`(a)-[:LABEL*0..]->(b)`; `*0..` = zero or more hops'],
          ['SPARQL', 'Declarative pattern', 'Triple-store (RDF)', '`?person :bornIn / :within* ?place`; variables start with `?`'],
          ['Datalog', 'Declarative rules', 'Triples / facts', '`head :- body`; recursive rules, reusable and composable']
        ],
        cap: 'Query languages at a glance'
      },
      {
        t: 'cards',
        items: [
          { title: 'Quick decision', x: 'Self-contained tree → document. Entities that reference each other → relational. Paths and neighbourhoods of unknown depth → graph. Mixed → relational + a `jsonb` column, or polyglot persistence.' },
          { title: 'Schema', x: 'Schema-on-read ≈ dynamic typing (app interprets, flexible). Schema-on-write ≈ static typing (DB enforces). “Schemaless” always means an implicit schema.' },
          { title: 'Normalise or not', x: 'Duplicated human-meaningful value = not normalised. IDs = update once, join to read. Denormalise deliberately and own the sync job.' }
        ]
      }
    ]
  },
  recall: [
    { q: 'What is the object-relational (impedance) mismatch?', a: 'Application code uses nested objects while relational databases store flat rows in tables, so a translation layer is needed. ORMs cut boilerplate but don’t hide the differences (for example N+1 queries). A document maps to an object tree more directly.' },
    { q: 'Why store `region_id` instead of the text “Greater Seattle Area”?', a: 'The human-meaningful name is stored once (normalisation), so a rename is one update, spelling stays consistent, ambiguity disappears, and it supports localisation and hierarchical search. The cost is a join or lookup when you display it.' },
    { q: 'Why are many-to-one and many-to-many relationships awkward in document databases?', a: 'Documents are trees of one-to-many data. References to other documents must be resolved by joins, which many document stores lack or support weakly, so you emulate them with extra queries in the app or denormalise and keep copies consistent.' },
    { q: 'How are document databases like IMS, and how are they different from CODASYL?', a: 'Both IMS (hierarchical) and documents nest records in a tree: good for one-to-many, poor for many-to-many. CODASYL let records have multiple parents via pointer-like access paths you navigated by hand. Document databases use IDs resolved at read time, like relational foreign keys, not pointer chasing.' },
    { q: 'What did the relational model do better than CODASYL?', a: 'It laid data out in tables and let a query optimizer pick the access path automatically. You can add an index and every existing query uses it, and the optimizer is built once for all applications.' },
    { q: 'What does “schemaless” really mean, and what are the two schema styles?', a: 'There is always an implicit schema in the code that reads the data. Schema-on-read means the structure is interpreted when read (like dynamic typing); schema-on-write means the database enforces it on write (like static typing).' },
    { q: 'You want to split `name` into `first_name` and `last_name`. How does it differ in a document DB vs a relational DB?', a: 'Document DB: start writing the new fields and have the reading code handle old documents that lack them. Relational: `ALTER TABLE` to add the column, then backfill with `UPDATE` (the slow part on a big table; it can also be filled lazily at read time).' },
    { q: 'When does data locality help, and when does it hurt?', a: 'It helps when you usually need most of a document at once: one read instead of several lookups. It hurts when you only need a small part (the whole document is loaded) or you update it often (usually the whole document is rewritten). Keep documents small.' },
    { q: 'Name three advantages of declarative query languages over imperative code.', a: 'They are more concise, they hide implementation details so the engine can optimise or change layout without breaking queries (no ordering promised), and they parallelise across cores and machines because they only specify the result.' },
    { q: 'Why must MapReduce `map` and `reduce` functions be pure?', a: 'So the framework can run them on any machine, in any order, and re-run them after failure. They may not make extra database queries or have side effects; they only use their input.' },
    { q: 'What are the parts of a property graph, and why index both tail and head vertices?', a: 'Vertices have an ID and properties; edges have an ID, tail vertex, head vertex, label and properties. Indexing both ends lets you find outgoing and incoming edges quickly, so you can traverse forward and backward.' },
    { q: 'Why is “people born in the US who live in Europe” hard in plain SQL and easy in Cypher?', a: 'The number of WITHIN hops is not known in advance. Cypher writes it as `:WITHIN*0..` (zero or more). In SQL you need recursive common table expressions (`WITH RECURSIVE`), which is about 29 lines instead of 4.' },
    { q: 'How does a triple-store map onto a property graph?', a: 'A triple is (subject, predicate, object). If the object is a plain value, it is a property of the subject vertex; if it is another vertex, the predicate is an edge label from subject to object. SPARQL queries it with patterns like `?person :bornIn / :within* ?place`.' },
    { q: 'Scenario: you are designing a social network with “friends of friends within 3 hops” suggestions and a separate store for orders. What do you choose and why?', a: 'A graph (or recursive queries over an edge table) for the highly connected friend relationships, and a relational database for orders, which are structured and need transactions and joins. That is polyglot persistence: choose per access pattern.' }
  ]
});
