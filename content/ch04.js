DDIA.chapter({
  id: 'ch04',
  num: 4,
  title: 'Encoding and Evolution',
  tagline: 'Turning data into bytes, and changing it without breaking old code or old data',
  why: 'Every network call, file, database row and queue message is bytes that some process encoded and another decoded, possibly months apart and running different code versions. Pick the wrong format or evolve it carelessly and a routine deploy corrupts data or takes the system down. This chapter gives you the rules for evolving schemas safely and for choosing an encoding.',
  overview: [
    {
      t: 'flow', cap: 'Chapter map: change forces compatibility, formats provide it, dataflow modes decide where it matters', cols: 4.4, rows: 2,
      nodes: [
        { id: 'chg', label: 'Code and data\nkeep changing', col: 0, row: 0.5, color: 'amber' },
        { id: 'roll', label: 'Rolling upgrades', sub: 'old + new code coexist', col: 1, row: 0.5, color: 'blue' },
        { id: 'comp', label: 'Backward +\nforward compat', sub: 'the core requirement', col: 2, row: 0.5, color: 'green' },
        { id: 'fmt', label: 'Encoding formats', sub: 'JSON · Protobuf · Avro', col: 3.4, row: 0, color: 'purple' },
        { id: 'flow', label: 'Dataflow modes', sub: 'DB · REST/RPC · messages', col: 3.4, row: 1, color: 'teal' }
      ],
      edges: [
        { from: 'chg', to: 'roll' },
        { from: 'roll', to: 'comp', label: 'forces' },
        { from: 'comp', to: 'fmt', label: 'provided by' },
        { from: 'comp', to: 'flow', label: 'matters in' }
      ]
    },
    { t: 'callout', kind: 'key', title: 'The one idea of this chapter', x: 'Old and new versions of your code will always run at the same time, and old and new data will always sit side by side. So every format you send or store must let **new code read old data (backward)** and **old code read new data (forward)**. Schemas, field tags and defaults exist to make that true.' }
  ],
  topics: [
    {
      id: 'rolling-upgrades-compat',
      title: 'Why compatibility matters: rolling upgrades',
      tldr: 'During any deploy, old and new code and old and new data coexist. Formats must therefore be backward compatible (new reads old) and forward compatible (old reads new).',
      points: [
        'A **rolling upgrade** deploys the new version to a few nodes at a time, so v1 and v2 run side by side for minutes or hours.',
        'Mobile and desktop apps are worse: users update when they like, so very old clients keep calling your API for years.',
        '**Backward compatibility**: newer code can read data written by older code. Usually easy, because you know the old format.',
        '**Forward compatibility**: older code can read data written by newer code. Harder, because old code must ignore things it has never heard of.',
        'Compatibility is a relationship between the process that *encodes* the data and the one that *decodes* it.'
      ],
      blocks: [
        { t: 'p', x: 'A new feature usually means a new field or record type, so the data you store and send changes too. In a big system the code cannot change everywhere at the same instant, and you would not want it to: staged rollouts let you notice a bad release on 5% of nodes and stop before it hurts everyone.' },
        { t: 'cards', items: [
          { title: 'Server-side: rolling upgrade', x: 'Deploy v2 to a few nodes, watch health metrics, continue. No downtime, small blast radius, frequent releases. The price: for a while both versions serve traffic and touch the same data.' },
          { title: 'Client-side: at the user’s mercy', x: 'Mobile apps, desktop apps, third-party API consumers. You cannot force an upgrade, so old clients may talk to your newest backend long after you shipped.' }
        ] },
        { t: 'flow', q: true, cap: 'The two directions. Same bytes, two different readers', cols: 4, rows: 2,
          nodes: [
            { id: 'w2', label: 'New code (v2)', sub: 'writes', col: 0, row: 0, color: 'green' },
            { id: 'b1', label: 'Encoded bytes', sub: 'file / DB / message', col: 1.5, row: 0, color: 'gray', shape: 'db' },
            { id: 'r1', label: 'Old code (v1)', sub: 'reads', col: 3, row: 0, color: 'amber' },
            { id: 'w1', label: 'Old code (v1)', sub: 'writes', col: 0, row: 1, color: 'amber' },
            { id: 'b2', label: 'Encoded bytes', sub: 'file / DB / message', col: 1.5, row: 1, color: 'gray', shape: 'db' },
            { id: 'r2', label: 'New code (v2)', sub: 'reads', col: 3, row: 1, color: 'green' }
          ],
          edges: [
            { from: 'w2', to: 'b1' }, { from: 'b1', to: 'r1', color: 'red', label: 'must ignore\nnew stuff' },
            { from: 'w1', to: 'b2' }, { from: 'b2', to: 'r2', color: 'blue', label: 'must handle\nmissing stuff' }
          ],
          groups: [
            { label: 'FORWARD compatibility: old code reads data from NEW code', nodes: ['w2', 'b1', 'r1'], color: 'red' },
            { label: 'BACKWARD compatibility: new code reads data from OLD code', nodes: ['w1', 'b2', 'r2'], color: 'blue' }
          ] },
        { t: 'callout', kind: 'key', q: true, x: 'Backward = new code looks *back* at old data. Forward = old code looks *ahead* at data from a future version. A rolling upgrade needs **both at the same time**.' },
        { t: 'table', head: ['', 'Backward compatible', 'Forward compatible'], rows: [
          ['Who reads', 'Newer code', 'Older code'],
          ['What it reads', 'Data written by older code', 'Data written by newer code'],
          ['Difficulty', '✓ Easy: you wrote the old format, so you can handle it explicitly', '⚠ Hard: old code was written before the new fields existed'],
          ['The trick', 'Fill in defaults for things old data lacks', 'Skip and ignore fields you do not recognise']
        ] },
        { t: 'seq', cap: 'Mid-upgrade: one node is already v2, another still v1, both share a database',
          actors: [{ name: 'Node A (v2)', color: 'green' }, { name: 'Database', color: 'gray' }, { name: 'Node B (v1)', color: 'amber' }],
          steps: [
            { from: 'Node A (v2)', to: 'Database', label: 'write {name, email}' },
            { note: 'email is a field only v2 knows about', over: ['Node A (v2)', 'Database'], color: 'blue' },
            { from: 'Database', to: 'Node B (v1)', label: 'read {name, email}', color: 'red' },
            { note: 'v1 must not choke on unknown email (forward)', over: ['Database', 'Node B (v1)'], color: 'red' },
            { from: 'Node B (v1)', to: 'Database', label: 'write {name}' },
            { from: 'Database', to: 'Node A (v2)', label: 'read {name}', color: 'blue' },
            { note: 'v2 must cope with missing email (backward)', over: ['Node A (v2)', 'Database'], color: 'blue' }
          ] },
        { t: 'callout', kind: 'interview', x: 'When someone proposes “just add a field and deploy”, ask: *what happens when the old version reads this, and when the new version reads old rows?* Naming both directions out loud signals you have been bitten by this before.' }
      ]
    },
    {
      id: 'language-specific-formats',
      title: 'Language-specific formats',
      tldr: 'Built-in serializers (Java Serializable, pickle, Marshal) are convenient but lock you to one language, are a security hole, ignore versioning and are slow. Use them only for transient data.',
      points: [
        'Convenient: save and restore in-memory objects with almost no code.',
        'Locked to one language: other languages (and other companies) cannot read the data.',
        'Security: decoding must instantiate arbitrary classes, so attacker-controlled bytes can lead to remote code execution.',
        'Versioning and efficiency are afterthoughts. Java’s built-in serialization is notoriously slow and bloated.',
        'Rule: fine for very short-lived data, never for storage or inter-service communication.'
      ],
      blocks: [
        { t: 'p', x: 'Programs hold data in memory as objects, structs, hash tables and pointer-linked trees, optimised for the CPU. A file or a network packet needs a self-contained sequence of bytes, because a pointer means nothing to another process. Translating memory to bytes is **encoding** (serialization, marshalling); the reverse is **decoding** (parsing, deserialization, unmarshalling).' },
        { t: 'callout', kind: 'note', x: 'Do not confuse this with *serialization* in transactions (Chapter 7, serializable isolation) or with *encryption*. Here “encoding” just means in-memory structures to bytes.' },
        { t: 'p', x: 'Most languages ship an encoder: Java `Serializable`, Ruby `Marshal`, Python `pickle`, plus libraries like Kryo. They are one-liners, which is exactly why teams reach for them.' },
        { t: 'table', head: ['Language', 'Built-in / popular encoder', 'Typical gotcha'], rows: [
          ['Java', '`java.io.Serializable`, Kryo', '✗ Built-in is slow and bulky; class changes break old bytes'],
          ['Python', '`pickle`', '✗ Loading untrusted pickles runs code'],
          ['Ruby', '`Marshal`', '✗ Tied to Ruby object layouts and versions']
        ] },
        { t: 'cards', q: true, items: [
          { title: 'Language lock-in', x: 'Bytes only make sense to the same language and class definitions. You commit to one stack for as long as the data lives and cannot integrate with other organisations.' },
          { title: 'Security', x: 'To rebuild your objects the decoder instantiates arbitrary classes named in the bytes. If an attacker controls the input, that often means remote code execution.' },
          { title: 'No versioning', x: 'Built for quick save/restore, so forward and backward compatibility are rarely designed in.' },
          { title: 'Slow and bloated', x: 'CPU time and encoded size are an afterthought. Java built-in serialization is a well-known offender.' }
        ] },
        { t: 'code', lang: 'python', cap: 'Never do this with bytes you do not fully trust', x: `import pickle

payload = receive_from_network()      # attacker-controlled bytes
obj = pickle.loads(payload)           # can execute arbitrary code during decoding
# Safe alternative: decode a data-only format (JSON, Protobuf, Avro)
# into plain values and validate them yourself.` },
        { t: 'callout', kind: 'gotcha', x: 'Deserialization of untrusted data is its own entry in the CWE catalogue (CWE-502) and has caused famous breaches in Java application servers and Ruby on Rails. If untrusted bytes reach `pickle.loads` or `ObjectInputStream.readObject`, treat it as a vulnerability.' },
        { t: 'callout', kind: 'tip', x: 'Acceptable uses: a process-local cache, spilling temp state between steps of one short-lived job on the same code version. Anything persisted or sent to another service should use a language-neutral, versionable format (next topics).' }
      ]
    },
    {
      id: 'json-xml-binary',
      title: 'JSON, XML and binary variants',
      tldr: 'JSON, XML and CSV are language-neutral and readable but vague about numbers and binary data. “Binary JSON” like MessagePack saves only a little, because field names are still in every record.',
      points: [
        'JSON, XML and CSV: universal, human-readable, the default for cross-organisation data exchange.',
        'Numbers are ambiguous: XML/CSV cannot tell a number from digit-string; JSON has no int vs float and no precision. IDs above 2^53 break in JavaScript.',
        'No binary strings, so people Base64 them (+33% size). Schemas (JSON Schema, XML Schema) are optional and complex.',
        'MessagePack, BSON and friends keep the JSON data model and still store field names: 81 bytes becomes 66.',
        'For large internal data volumes, a schema-based binary format beats both.'
      ],
      blocks: [
        { t: 'p', x: 'Standard text formats solve the language lock-in problem. JSON won on the web because browsers parse it natively and it is simpler than XML. CSV is the lowest common denominator for tables. All three are readable by humans, which is a real strength when debugging.' },
        { t: 'p', x: 'They also hide several traps. The surprises tend to show up exactly when two systems written in different languages meet.' },
        { t: 'table', q: true, head: ['Trap', 'What goes wrong', 'Typical workaround'], rows: [
          ['Number ambiguity', 'XML/CSV cannot distinguish `1337` from `"1337"` without a schema. JSON has one number type, so no int vs float and no stated precision', 'Agree on types out of band, or use a schema'],
          ['Big integers', 'Integers above 2^53 lose precision in IEEE 754 doubles (JavaScript)', 'Also send the ID as a string'],
          ['Binary data', 'No byte-string type in JSON or XML', 'Base64 inside a string (+33% size, hacky)'],
          ['Optional schemas', 'JSON Schema and XML Schema are powerful but complex, and many JSON tools skip them', 'Hardcode encoding rules in the app (fragile)'],
          ['CSV looseness', 'No schema; what about commas or newlines inside a value? Not all parsers implement the escaping rules', 'Treat column order as an informal contract']
        ] },
        { t: 'callout', kind: 'example', title: 'Real example: tweet IDs', x: 'Twitter IDs are 64-bit integers, which JavaScript cannot represent exactly. The API therefore returns every ID twice, as a JSON number and as a decimal string (`id` and `id_str`), so JS clients can use the safe copy.' },
        { t: 'code', lang: 'json', cap: 'Parsed in JavaScript, the number silently changes', x: `{ "id": 1234567890123456789, "id_str": "1234567890123456789" }
// JSON.parse(...).id  ->  1234567890123456800   (rounded!)
// use id_str` },
        { t: 'p', x: 'Despite all that, these formats are good enough, especially for **data exchange between organisations**: getting two companies to agree on anything is harder than the format’s ugliness. Compactness only starts to matter inside your own walls, once you hold terabytes.' },
        { t: 'h', x: 'Binary variants of JSON: MessagePack' },
        { t: 'p', x: 'JSON is shorter than XML, yet both are bulky. That produced many binary encodings of JSON (MessagePack, BSON, UBJSON, Smile and others) and of XML (WBXML, Fast Infoset). Some add types such as integers and byte strings. None prescribes a schema, so they must store every field name in every record.' },
        { t: 'table', cap: 'Start of the MessagePack encoding of the book’s example record {"userName": "Martin", "favoriteNumber": 1337, "interests": ["daydreaming", "hacking"]}', head: ['Bytes', 'Meaning'], rows: [
          ['`83`', 'object (top 4 bits = `8`) with 3 fields (bottom 4 bits = `3`)'],
          ['`a8` + 8 bytes', 'string of length 8: the *field name* `userName`'],
          ['`a6` + 6 bytes', 'string of length 6: the value `Martin`'],
          ['`ae` + 14 bytes', 'string of length 14: the field name `favoriteNumber`; then `cd 05 39` = 1337 as uint16']
        ] },
        { t: 'bars', q: true, unit: ' bytes', cap: 'Same record: binary JSON barely helps because field names stay in the data', items: [
          { label: 'JSON (no spaces)', value: 81, color: 'red' },
          { label: 'MessagePack', value: 66, color: 'amber' }
        ] },
        { t: 'callout', kind: 'key', x: 'A 20% saving rarely justifies losing readability. To go much smaller, move the field names **out of the data** and into a schema. That is what Thrift, Protocol Buffers and Avro do.' },
        { t: 'callout', kind: 'interview', x: 'Default to JSON over HTTP for public and cross-team APIs (easy to debug, universally supported). Reach for Protobuf or Avro when volume, latency or strict contracts matter, and say why.' }
      ]
    },
    {
      id: 'thrift-protobuf',
      title: 'Thrift and Protocol Buffers',
      tldr: 'Both require a schema and replace field names with numeric field tags, so a record is just a list of (tag, type, value). The same record shrinks from 81 bytes of JSON to about 33.',
      points: [
        'Thrift (Facebook) and Protocol Buffers (Google) both need an IDL schema and generate code in many languages.',
        'The encoded record contains field **tags** (1, 2, 3), not names. Tags are compact aliases for field names.',
        'Thrift has BinaryProtocol (59 bytes) and CompactProtocol (34 bytes); Protobuf has one format (33 bytes).',
        'Compactness comes from tags, packing type and tag into one byte, and **varints** (small numbers take fewer bytes).',
        '`required` vs `optional` changes nothing in the bytes. `required` only adds a runtime check.'
      ],
      blocks: [
        { t: 'p', x: 'Thrift and Protocol Buffers (protobuf) are built on the same idea. You describe your data in a small schema language, run a code generator, and call the generated classes to encode and decode. Field **names** live only in the schema; the bytes carry **tag numbers**.' },
        { t: 'tabs', tabs: [
          { label: 'Thrift IDL', blocks: [{ t: 'code', lang: 'protobuf', x: `struct Person {
  1: required string       userName,
  2: optional i64          favoriteNumber,
  3: optional list<string> interests
}` }] },
          { label: 'Protocol Buffers', blocks: [{ t: 'code', lang: 'protobuf', x: `message Person {
    required string user_name       = 1;
    optional int64  favorite_number = 2;
    repeated string interests       = 3;
}` }] }
        ] },
        { t: 'p', x: 'Each field in the encoded record is a small header (tag + datatype, plus a length where needed) followed by the value. Unset fields are simply left out. Here is protobuf’s encoding of the example record:' },
        { t: 'table', q: true, head: ['Bytes', 'Meaning', 'Size'], rows: [
          ['`0a 06` + `Martin`', 'tag 1, type string, length 6, then the 6 UTF-8 bytes', '8'],
          ['`10 b9 0a`', 'tag 2, type varint, value 1337 in 2 varint bytes', '3'],
          ['`1a 0b` + `daydreaming`', 'tag 3, string, length 11, then the text', '13'],
          ['`1a 07` + `hacking`', 'tag 3 again (this is how `repeated` works), length 7', '9']
        ], cap: 'Total 33 bytes. No field names anywhere.' },
        { t: 'bars', q: true, unit: ' bytes', cap: 'One record, six encodings', items: [
          { label: 'JSON', value: 81, color: 'red' },
          { label: 'MessagePack', value: 66, color: 'amber' },
          { label: 'Thrift BinaryProtocol', value: 59, color: 'amber' },
          { label: 'Thrift CompactProtocol', value: 34, color: 'green' },
          { label: 'Protocol Buffers', value: 33, color: 'green' },
          { label: 'Avro (later)', value: 32, color: 'green' }
        ] },
        { t: 'h', x: 'How the compact formats save bytes' },
        { t: 'ul', items: [
          '**No names**: a 1-byte tag replaces `favoriteNumber` (14 bytes in MessagePack).',
          '**Type and tag share a byte** in Thrift CompactProtocol and protobuf.',
          '**Variable-length integers (varints)**: 7 data bits per byte, the top bit means “more bytes follow”. 1337 needs 2 bytes instead of 8; numbers between −64 and 63 fit in one.'
        ] },
        { t: 'callout', kind: 'note', title: 'required vs optional', x: 'The encoded bytes do not record whether a field was required. The keyword only turns on a check that fails when the field is missing, which catches bugs but, as the next topic shows, makes evolution painful. That is why `required` is discouraged in modern protobuf (proto3 removed it).' },
        { t: 'details', title: 'Go deeper: Thrift’s many encodings', blocks: [
          { t: 'p', x: 'Thrift has several wire formats: BinaryProtocol (type byte, 2-byte field id, explicit lengths; 59 bytes here), CompactProtocol (semantically the same but varint-packed; 34 bytes) and, historically, a C++-only DenseProtocol plus JSON-based variants. Protobuf has exactly one format, which is one reason it is easier to work with.' }
        ] },
        { t: 'callout', kind: 'real', x: 'Protocol Buffers is the wire format of **gRPC** and used throughout Google. Thrift powers Facebook-era services and frameworks such as Finagle at Twitter.' }
      ]
    },
    {
      id: 'field-tags-evolution',
      title: 'Evolving Thrift and protobuf schemas: field tags and datatypes',
      tldr: 'Tags are the field’s identity: rename freely, never renumber or reuse a tag. New fields get new tags and must be optional (or defaulted). Unknown tags are skipped, which gives forward compatibility.',
      points: [
        'Field **names** can change (they are not in the data). Field **tags** can never change, or all existing data is invalid.',
        'Forward compat: old code skips an unknown tag; the datatype annotation says how many bytes to skip.',
        'Backward compat: new code reads old data fine, as long as every field added later is **optional or has a default**.',
        'Removing a field is the mirror image: only optional fields, and **never reuse the tag number**.',
        'Datatype changes can truncate (int32 to int64: new code is fine, old code truncates). Protobuf `optional` to `repeated` is allowed.'
      ],
      blocks: [
        { t: 'p', x: 'An encoded record is just the concatenation of its fields, each labelled with a tag and a type. This simple structure is where all the compatibility rules come from. Think of the tag as the field’s permanent ID, and the name as a label that exists only in source code.' },
        { t: 'flow', q: true, cap: 'Forward compatibility: old code simply skips a tag it does not know', cols: 4, rows: 2,
          nodes: [
            { id: 't1', label: 'tag 1: Martin', col: 0, row: 0, color: 'gray' },
            { id: 't2', label: 'tag 2: 1337', col: 1, row: 0, color: 'gray' },
            { id: 't3', label: 'tag 3: [..]', col: 2, row: 0, color: 'gray' },
            { id: 't4', label: 'tag 4: email', sub: 'new field in v2', col: 3, row: 0, color: 'green' },
            { id: 'known', label: 'Old reader (v1)', sub: 'schema knows tags 1, 2, 3', col: 0.5, row: 1, color: 'blue', span: 2 },
            { id: 'skip', label: 'Unknown tag 4', sub: 'skip N bytes (from type)', col: 3, row: 1, color: 'amber' }
          ],
          edges: [
            { from: 't1', to: 'known' }, { from: 't2', to: 'known' }, { from: 't3', to: 'known' },
            { from: 't4', to: 'skip', color: 'amber' }
          ] },
        { t: 'table', q: true, head: ['Schema change', 'Backward (new reads old)', 'Forward (old reads new)', 'Why'], rows: [
          ['Add optional field, **new tag**', '✓ ok', '✓ ok', 'Old data lacks it, so it stays unset. Old code skips the new tag'],
          ['Add **required** field', '✗ breaks', '✓ ok', 'New code’s required check fails on old data that never wrote it'],
          ['Remove optional field', '✓ ok', '✓ ok', 'Mirror image of adding one'],
          ['Remove **required** field', '✓ ok', '✗ breaks', 'Old code still demands it from new data'],
          ['Rename a field', '✓ ok', '✓ ok', 'Names are not in the bytes'],
          ['Change a tag number', '✗ breaks', '✗ breaks', 'All existing data now means something else'],
          ['**Reuse** a deleted tag for a new field', '✗ breaks', '✗ breaks', 'Old data decodes into the wrong field, silently'],
          ['int32 to int64', '✓ ok', '⚠ truncates', 'Old code puts a big value into a 32-bit variable'],
          ['protobuf optional to repeated', '✓ ok', '⚠ keeps last element', 'Old data = list of 0 or 1 items; old code sees only the last']
        ] },
        { t: 'callout', kind: 'key', x: 'The tag number is a permanent public identifier. Treat it like a database primary key: assigned once, never changed, never recycled, even after the field is deleted.' },
        { t: 'code', lang: 'protobuf', cap: 'Protobuf lets you fence off deleted tags and names so nobody reuses them', x: `message Person {
  reserved 4, 7 to 9;          // tags of removed fields
  reserved "email";            // optional: also reserve the name
  optional string user_name       = 1;
  optional int64  favorite_number = 2;
  repeated string interests       = 3;
}` },
        { t: 'h', x: 'Datatype changes' },
        { t: 'p', x: 'Changing a field’s type may be allowed (read the docs), but values can be truncated or lose precision. Widening 32-bit to 64-bit is fine for new code reading old data (missing high bits are zero). Old code reading new data still has a 32-bit variable, so any big value gets chopped.' },
        { t: 'compare',
          left: { title: 'Protobuf: `repeated`', sub: 'No list type; the same tag just appears many times', points: ['+ Can turn `optional` into `repeated` without breaking data', '+ New code sees a list of 0 or 1 items in old data', '- No nested lists'] },
          right: { title: 'Thrift: `list<T>`', sub: 'A real parameterised list datatype', points: ['+ Supports nested lists', '- Cannot upgrade a single-valued field to multi-valued', '- Single value and list are different types on the wire'] } },
        { t: 'callout', kind: 'gotcha', x: 'The classic production bug is deleting a field and, months later, reusing its tag for something new. Old files, Kafka messages and database rows still carry the old meaning, so old data deserialises into the wrong field with no error at all.' },
        { t: 'callout', kind: 'interview', x: 'For a gRPC API evolution question: “Add new fields with new tags, keep them optional, never renumber, reserve deleted tags, and roll out servers before clients.”' }
      ]
    },
    {
      id: 'avro',
      title: 'Avro: a schema without tags',
      tldr: 'Avro’s schema has no tag numbers and the data has no field markers at all: just values concatenated in schema order. 32 bytes, the smallest of all, but you can only decode with the exact schema that wrote it.',
      points: [
        'Started in 2009 under Hadoop because Thrift did not fit its needs. Two schema syntaxes: Avro IDL for humans, JSON for machines.',
        'No tags and no type markers in the data: just length-prefixed strings, varints and so on, back to back.',
        'To decode you walk the schema in field order, and the schema says what each value is.',
        'So bytes are meaningless without the exact writer’s schema. Avro solves this with schema resolution (next topic).',
        'Nullability is explicit via a `union { null, long }`, not a default.'
      ],
      blocks: [
        { t: 'p', x: 'Avro takes the compactness idea one step further than protobuf. If both sides always know the schema, why even write tags? The record is simply every field’s value in the order the schema declares.' },
        { t: 'tabs', tabs: [
          { label: 'Avro IDL', blocks: [{ t: 'code', lang: 'protobuf', x: `record Person {
    string               userName;
    union { null, long } favoriteNumber = null;
    array<string>        interests;
}` }] },
          { label: 'JSON schema', blocks: [{ t: 'code', lang: 'json', x: `{
  "type": "record",
  "name": "Person",
  "fields": [
    {"name": "userName",       "type": "string"},
    {"name": "favoriteNumber", "type": ["null", "long"], "default": null},
    {"name": "interests",      "type": {"type": "array", "items": "string"}}
  ]
}` }] }
        ] },
        { t: 'table', q: true, head: ['Bytes', 'Meaning', 'Size'], rows: [
          ['`0c` + `Martin`', 'string: length 6 (zigzag varint = `0c`), then the text', '7'],
          ['`02 f2 14`', 'union branch 1 (`long`), then 1337 as a zigzag varint', '3'],
          ['`04`', 'array block with 2 items', '1'],
          ['`16` + `daydreaming`', 'string: length 11, then the text', '12'],
          ['`0e` + `hacking`', 'string: length 7, then the text', '8'],
          ['`00`', 'end of array', '1']
        ], cap: 'Total 32 bytes. Nothing in the data says “this is a string” or “this is field 2”.' },
        { t: 'callout', kind: 'key', x: 'Avro data is not self-describing. Decoding means going through the **writer’s schema** field by field. Read it with a different schema and you get garbage, which is why Avro needs a clear story for how the reader learns the writer’s schema.' },
        { t: 'widget', name: 'encoding-sizes', q: true, cap: 'Try: edit the record and watch the bytes. Compare JSON, MessagePack, Protocol Buffers and Avro, and see where the field names went.' },
        { t: 'details', title: 'Go deeper: zigzag varints', blocks: [
          { t: 'p', x: 'Avro integers are variable-length like protobuf’s, but use **zigzag** encoding so negative numbers stay short: 0, −1, 1, −2, 2 map to 0, 1, 2, 3, 4. That is why the string length 6 is written as `0c` (12) and the array count 2 as `04`. 1337 becomes 2674 = `f2 14`.' }
        ] },
        { t: 'callout', kind: 'interview', x: 'Why is Avro smaller than protobuf? Because it stores nothing but values. The cost: every reader must know the exact writer’s schema, so you need a registry or schema embedded in the file.' }
      ]
    },
    {
      id: 'avro-writer-reader',
      title: 'Avro: the writer’s schema and the reader’s schema',
      tldr: 'Writer and reader may use different schemas as long as they are compatible. The Avro library resolves them side by side: match fields by name, ignore extras, fill defaults for missing ones.',
      points: [
        'The **writer’s schema** is whatever version the encoding app knew. The **reader’s schema** is the version the decoding app is built against.',
        'They do not need to be identical, only compatible. The library translates writer’s format into reader’s format while decoding.',
        'Fields are matched by **name**, so a different field order is no problem.',
        'Field in writer but not reader: **ignored**. Field in reader but not writer: filled from the reader’s **default**.',
        'This replaces tag numbers: names plus defaults carry the compatibility.'
      ],
      blocks: [
        { t: 'p', x: 'This is the key idea of Avro. Encoding uses the schema the writing code happens to know (often compiled in). Decoding is done by code with its own expected schema. The Avro library compares the two and does the mapping.' },
        { t: 'flow', q: true, cap: 'Schema resolution: translate from writer’s layout to reader’s layout', cols: 4, rows: 2,
          nodes: [
            { id: 'ws', label: 'Writer’s schema', sub: 'version the writer knew', col: 0, row: 0, color: 'amber' },
            { id: 'bytes', label: 'Encoded bytes', sub: 'values only', col: 0, row: 1, color: 'gray', shape: 'db' },
            { id: 'res', label: 'Avro library', sub: 'schema resolution', col: 1.5, row: 0.5, color: 'blue' },
            { id: 'rs', label: 'Reader’s schema', sub: 'what the reader expects', col: 3, row: 0, color: 'green' },
            { id: 'obj', label: 'Record', sub: 'in reader’s shape', col: 3, row: 1, color: 'teal', shape: 'round' }
          ],
          edges: [
            { from: 'ws', to: 'res', label: 'how to parse' },
            { from: 'bytes', to: 'res' },
            { from: 'rs', to: 'res', label: 'target shape' },
            { from: 'res', to: 'obj' }
          ] },
        { t: 'table', head: ['Situation', 'Avro does'], rows: [
          ['Field order differs', '✓ Matches by field name, order is irrelevant'],
          ['Field is in writer’s schema, not reader’s', '✓ Ignores it'],
          ['Field is in reader’s schema, not writer’s', '✓ Fills in the reader’s **default**, or fails if there is none'],
          ['Same field, different but convertible type', '✓ Converts (for example int to long)'],
          ['Same field, incompatible type', '✗ Schema resolution fails']
        ] },
        { t: 'callout', kind: 'example', title: 'Worked example', x: 'Writer (v1) has `{userName, favoriteNumber}`. A newer reader (v2) also wants `interests` with default `[]`.\n\nThe reader walks the writer’s schema to decode `userName` and `favoriteNumber`, finds `interests` missing in the bytes and fills in `[]`. No migration, no rewrite of old data. Flip it round (v2 writer, v1 reader) and the extra `interests` is parsed and discarded.' },
        { t: 'callout', kind: 'key', q: true, x: 'Protobuf identifies a field by **tag number** stored in the data. Avro identifies it by **name** found by comparing two schemas. Defaults in the reader’s schema fill the gaps.' }
      ]
    },
    {
      id: 'avro-evolution-rules',
      title: 'Avro schema evolution rules',
      tldr: 'In Avro you may only add or remove a field that has a default value. Add a field without a default and you break backward compat; remove one without a default and you break forward compat.',
      points: [
        'Backward compat = new schema as reader, old as writer. Forward compat = new schema as writer, old as reader.',
        '**Only add or remove fields that have a default.** That one rule keeps both directions safe.',
        'No `optional` / `required`. For nullable fields use a **union with null** (`union { null, long }`) and a `null` default, which makes nullability explicit.',
        'Renaming is possible via **aliases** in the reader’s schema: backward compatible, not forward.',
        'Adding a branch to a union is backward compatible but not forward compatible.'
      ],
      blocks: [
        { t: 'p', x: 'Because reader and writer schemas are matched by name and bridged by defaults, the rules reduce to “does the missing side have something to fall back on?”.' },
        { t: 'table', q: true, head: ['Avro schema change', 'Backward (new reader, old data)', 'Forward (old reader, new data)', 'Why'], rows: [
          ['Add field **with default**', '✓ ok', '✓ ok', 'Default fills the gap; old reader ignores it'],
          ['Add field **without default**', '✗ breaks', '✓ ok', 'New reader has nothing to fill it with'],
          ['Remove field **with default**', '✓ ok', '✓ ok', 'Old reader falls back on its default'],
          ['Remove field **without default**', '✓ ok', '✗ breaks', 'Old reader expects it, has no default'],
          ['Rename field (via alias)', '✓ ok', '✗ breaks', 'Only the new reader knows the alias'],
          ['Add a branch to a union', '✓ ok', '✗ breaks', 'Old reader meets a branch it cannot read'],
          ['Change type (convertible)', '⚠ depends', '⚠ depends', 'Only if Avro can convert, e.g. int to long']
        ] },
        { t: 'code', lang: 'json', cap: 'Nullable field with a default: null must be a branch of the union (and the first one)', x: `{"name": "favoriteNumber", "type": ["null", "long"], "default": null}` },
        { t: 'callout', kind: 'note', x: 'Many languages make every reference nullable by default. Avro does not: you opt in with a union. Slightly more verbose, but it prevents the “null reference” class of bugs by making nullability visible in the schema.' },
        { t: 'h', x: 'The same question in both families' },
        { t: 'compare',
          left: { title: 'Protobuf / Thrift', sub: 'identity = tag number', points: ['Add: new tag, optional or default', 'Remove: only optional, never reuse the tag', 'Rename: free (names are not encoded)', 'Rule of thumb: “never touch a tag”'] },
          right: { title: 'Avro', sub: 'identity = name + defaults', points: ['Add/remove: only with a default', 'Rename: alias, backward only', 'Union branch change: backward only', 'Rule of thumb: “always give it a default”'] } },
        { t: 'widget', name: 'compat', q: true, cap: 'Try: pick a schema change and a format; see what breaks when old code reads new data and when new code reads old data.' },
        { t: 'callout', kind: 'tip', x: 'Automate the check. Keeping every schema version in a registry lets CI reject an incompatible change **before** it is deployed (next topic).' }
      ]
    },
    {
      id: 'avro-writer-schema',
      title: 'Avro: how does the reader get the writer’s schema?',
      tldr: 'You cannot attach the schema to every record (it would dwarf the data). Put it once at the top of a file, store a version ID in each record and look it up in a registry, or negotiate it per connection.',
      points: [
        '**Big file of many records**: write the schema once in the file header (Avro object container file).',
        '**Database with records written over time**: prefix each record with a schema version, keep a table of versions; reader looks up the writer’s schema.',
        '**Network connection**: negotiate the schema version at connection setup (Avro RPC), then use it for the connection’s lifetime.',
        'A schema registry doubles as documentation and lets you check compatibility before deploying.',
        'Version = incrementing integer, or a hash of the schema.'
      ],
      blocks: [
        { t: 'p', x: 'Avro’s trick depends on the reader knowing the writer’s schema. But embedding the full schema in every record would erase the savings from the compact encoding. The answer depends on what you are doing with the bytes.' },
        { t: 'cards', q: true, items: [
          { title: 'Large file, one schema', x: 'Millions of records, all written with the same schema (common in Hadoop). Store the schema **once at the start** of the file. This is the Avro object container file format.' },
          { title: 'Database, many schema versions', x: 'Rows written at different times used different schemas. Put a **version number** in front of every record and keep a table of schemas. LinkedIn’s Espresso works this way.' },
          { title: 'Network connection', x: 'Two processes on a bidirectional connection **negotiate** the schema versions when the connection starts, then reuse them. This is what Avro RPC does.' }
        ] },
        { t: 'flow', q: true, cap: 'Pattern: version id in each message, schemas in a registry', cols: 4, rows: 2,
          nodes: [
            { id: 'p', label: 'Producer', sub: 'knows writer schema v7', col: 0, row: 0, color: 'blue' },
            { id: 'msg', label: '[id=7] payload', sub: 'tiny header + values', col: 1.5, row: 0, color: 'gray', shape: 'round' },
            { id: 'c', label: 'Consumer', sub: 'reader schema v9', col: 3, row: 0, color: 'green' },
            { id: 'reg', label: 'Schema registry', sub: 'id → schema', col: 1.5, row: 1, color: 'purple', shape: 'db' }
          ],
          edges: [
            { from: 'p', to: 'msg', label: 'encode' },
            { from: 'msg', to: 'c', label: 'decode' },
            { from: 'p', to: 'reg', label: 'register v7', color: 'purple', style: 'dashed' },
            { from: 'c', to: 'reg', label: 'fetch schema 7', color: 'purple', style: 'dashed' }
          ] },
        { t: 'p', x: 'The version can be a simple incrementing integer or a hash of the schema. A registry is worth having even outside Avro: it is living documentation of every format in your company, and it lets a build step refuse a schema change that would break readers or writers.' },
        { t: 'callout', kind: 'real', x: 'Confluent Schema Registry is the common implementation for Kafka: each message carries a small header with a schema ID, and producers and consumers fetch schemas by ID and cache them. It can enforce compatibility modes (backward, forward, full) on registration.' },
        { t: 'callout', kind: 'interview', x: 'Asked how to evolve event schemas on Kafka: put schemas in a registry, enforce backward (or full) compatibility in CI, and let consumers upgrade independently of producers.' }
      ]
    },
    {
      id: 'avro-dynamic-codegen',
      title: 'Dynamically generated schemas and code generation',
      tldr: 'With no tag numbers to maintain, Avro schemas can be auto-generated, for instance from a database schema. Thrift/protobuf need hand-maintained tags. Codegen helps static languages, matters little for dynamic ones.',
      points: [
        'Avro’s no-tags design suits **dynamically generated** schemas, e.g. dumping a relational table to a file: one record per table, one field per column.',
        'When the table changes, regenerate the schema; readers match by name, so old and new files stay compatible.',
        'With Thrift/protobuf, someone must maintain the column to tag mapping by hand and never reuse a tag.',
        'Thrift and protobuf rely on **code generation**: great in static languages (types, IDE completion, efficient structures), pointless in dynamic ones.',
        'Avro offers code generation as optional. Container files embed the schema, so they are **self-describing** and can be read without it.'
      ],
      blocks: [
        { t: 'h', x: 'Dynamically generated schemas' },
        { t: 'p', x: 'Say you want to dump a relational database to files in a compact binary format. With Avro, a small tool can translate each table into a record schema (column name becomes field name) and write the data with it. If a column is added or dropped next week, the tool simply regenerates the schema. The reader matches by name, so nothing else changes.' },
        { t: 'compare', q: true,
          left: { title: 'Avro', sub: 'identity = field name', points: ['+ Generate schema from DB columns automatically', '+ Column added/dropped: regenerate, done', '+ Old and new dumps remain mutually readable'] },
          right: { title: 'Protobuf / Thrift', sub: 'identity = field tag', points: ['- Column to tag mapping maintained by hand', '- Must never reuse a tag for another column', '- Auto-generation possible but must be very careful', '- Not a design goal of these tools'] } },
        { t: 'h', x: 'Code generation and dynamically typed languages' },
        { t: 'p', x: 'Thrift and protobuf generate classes from the schema. In Java, C++ or C# that is great: compile-time type checking, IDE autocomplete and efficient in-memory structures. In Python, JavaScript or Ruby there is no compiler to satisfy, so generated code is mostly overhead, and with a dynamically generated schema it is an obstacle between you and the data.' },
        { t: 'callout', kind: 'example', title: 'Self-describing files', x: 'An Avro container file carries its writer’s schema in the header. Open it with the Avro library (or a tool like `avro-tools`) and browse the records the way you would open a JSON file, with no generated classes. Data tools such as Apache Pig could read and write Avro files without the user ever thinking about schemas.' },
        { t: 'table', q: true, head: ['', 'Static language (Java, C#, Go)', 'Dynamic language (Python, JS, Ruby)'], rows: [
          ['Codegen from schema', '✓ useful: types, autocomplete, speed', '✗ little point: nothing to type-check'],
          ['Avro without codegen', '✓ possible, generic records', '✓ natural: just open and read']
        ] },
        { t: 'callout', kind: 'real', x: 'Avro became a staple in the Hadoop and Kafka ecosystems precisely because the pipelines are schema-generic and data-driven. Spark can read and write Avro files, and the container format also appears in data-lake pipelines.' }
      ]
    },
    {
      id: 'merits-of-schemas',
      title: 'The merits of schemas',
      tldr: 'Schema-based binary formats are compact, always-accurate documentation, checkable for compatibility before deploy, and give typed code. They give you schemaless flexibility with stronger guarantees.',
      points: [
        'Much more compact than binary JSON: field names are not in the data.',
        'The schema is required for decoding, so it is **always up to date**, unlike hand-written docs.',
        'A registry of schemas lets you check forward/backward compatibility **before** deploying.',
        'Code generation gives compile-time type checks in static languages.',
        'Not new: ASN.1 (1984) did it with tags; DER is still used for X.509 certificates. It is complex and poorly documented, so avoid it for new apps.'
      ],
      blocks: [
        { t: 'p', x: 'Protobuf, Thrift and Avro have far simpler schema languages than XML Schema or JSON Schema, which can say “this string must match this regex” or “this integer is between 0 and 100”. Simplicity is why they are easy to implement and why so many languages support them. The ideas are old: ASN.1, standardised in 1984, has a very similar tag-based design.' },
        { t: 'p', x: 'Many databases already do the same internally: most have a proprietary binary network protocol, and a vendor driver (ODBC, JDBC) decodes responses into in-memory structures. Schema-based binary encoding is simply that idea made open.' },
        { t: 'compare', q: true,
          left: { title: 'Schema-based binary (Protobuf, Thrift, Avro)', points: ['+ Compact: no field names in data', '+ Schema is accurate, enforced documentation', '+ Compatibility checkable in CI before deploy', '+ Typed generated code', '- Not human-readable: you need a decoder', '- Schema management is extra process'] },
          right: { title: 'Textual / schemaless (JSON, XML, CSV)', points: ['+ Readable with any text editor or curl', '+ No tooling to start with', '+ Universal for cross-organisation exchange', '- Bulky and slow to parse', '- Types and docs live outside the data', '- Compatibility is a matter of convention'] } },
        { t: 'callout', kind: 'key', q: true, x: 'Schema evolution gives you the **same flexibility as schema-on-read JSON databases** (old and new records coexisting), plus better guarantees about your data and better tooling.' },
        { t: 'callout', kind: 'tip', x: 'Plain JSON is not forbidden. If you do use it internally, add a JSON Schema or OpenAPI definition so that types and compatibility are at least checked in CI.' },
        { t: 'callout', kind: 'interview', x: 'A typical answer: JSON over REST at the public edge, Protobuf over gRPC between internal services, Avro (with a schema registry) for events and data-lake files.' }
      ]
    },
    {
      id: 'dataflow-modes',
      title: 'Modes of dataflow: databases, services, messages',
      tldr: 'Compatibility is a relationship between whoever encodes and whoever decodes. There are three common paths: through a database, through service calls (REST/RPC), and through asynchronous messages.',
      points: [
        'Anything that leaves a process (a file, a packet) needs encoding, so every dataflow has an encoder and a decoder.',
        '**Database**: the writer encodes, a later reader (possibly the same app, years later) decodes.',
        '**Service call**: the client encodes a request, the server decodes it, then the reverse for the response.',
        '**Message passing**: a sender encodes, a broker (or actor runtime) carries it, a consumer decodes.',
        'Each mode has different rules about which compatibility direction you need.'
      ],
      blocks: [
        { t: 'p', x: 'So far we looked at formats. But who writes, who reads, and how far apart in time are they? That determines what compatibility you must guarantee.' },
        { t: 'flow', q: true, cap: 'Three ways data flows between processes', cols: 4, rows: 3,
          nodes: [
            { id: 'w', label: 'Writer app', col: 0, row: 0, color: 'blue' },
            { id: 'db', label: 'Database', sub: 'read later, maybe years', col: 1.5, row: 0, color: 'gray', shape: 'db' },
            { id: 'rd', label: 'Reader app', col: 3, row: 0, color: 'green' },
            { id: 'cl', label: 'Client', col: 0, row: 1, color: 'teal', shape: 'round' },
            { id: 'sv', label: 'Service', sub: 'REST / RPC', col: 1.5, row: 1, color: 'blue' },
            { id: 'ps', label: 'Producer', col: 0, row: 2, color: 'amber' },
            { id: 'br', label: 'Message broker', sub: 'queue / topic', col: 1.5, row: 2, color: 'purple', shape: 'db' },
            { id: 'co', label: 'Consumer', col: 3, row: 2, color: 'green' }
          ],
          edges: [
            { from: 'w', to: 'db', label: 'encodes' }, { from: 'db', to: 'rd', label: 'decodes' },
            { from: 'cl', to: 'sv', label: 'request', both: true },
            { from: 'ps', to: 'br', label: 'publish' }, { from: 'br', to: 'co', label: 'deliver' }
          ] },
        { t: 'table', q: true, head: ['Mode', 'Encoder → decoder', 'Time gap', 'Compatibility you need'], rows: [
          ['Database', 'Writer → later reader (even yourself)', 'ms to years', 'Backward **and** forward (rolling upgrades share the DB)'],
          ['REST / RPC', 'Client ↔ server, both directions', 'milliseconds', 'Backward on requests, forward on responses (servers upgrade first)'],
          ['Messages', 'Producer → broker → consumers', 'seconds to days', 'Both: producers and consumers deploy independently']
        ] },
        { t: 'cards', items: [
          { title: 'Database', x: 'A row inserted today is read tomorrow by the same app, or in five years by a service nobody has written yet. Think “message to the future”.' },
          { title: 'Service call', x: 'A browser or mobile app calls an API. You control the server rollout but often not the client’s update schedule.' },
          { title: 'Message passing', x: 'An order event is published once and consumed by billing, email and analytics, each deployed by a different team.' }
        ] },
        { t: 'callout', kind: 'note', x: 'In every mode, compatibility is a relationship between **one process that encodes and another that decodes**, not a property of a single program.' }
      ]
    },
    {
      id: 'dataflow-databases',
      title: 'Dataflow through databases',
      tldr: 'Writing to a database is sending a message to your future self, and to other app versions running at the same time. You need both compat directions, and old code must not drop fields it does not understand.',
      points: [
        'One process writing and a later version of the same process reading = a message to your **future self**: backward compat is a must.',
        'Rolling upgrades and several services sharing a DB mean old code reads rows written by new code: forward compat is needed too.',
        'Trap: old code reads a record, edits it and writes it back. It must **keep unknown fields** intact.',
        'Formats like protobuf and Avro can preserve unknown fields, but mapping to model objects (ORMs, DTOs) often drops them.',
        'Fix: be aware of it; update only the fields you changed, or carry unknown fields through.'
      ],
      blocks: [
        { t: 'p', x: 'With a database, the process that writes encodes the data and the process that reads decodes it. If only one app touches the database, the reader is just a later version of the writer: you are mailing a message to your future self, so new code must read old data (backward).' },
        { t: 'p', x: 'In practice several services or many instances of the same service share a database, and during a rolling upgrade some are old and some new. A row written by new code can be read, and rewritten, by old code, so forward compat is needed as well.' },
        { t: 'seq', q: true, cap: 'The “lost field” bug: old code silently drops what it does not know', actors: [{ name: 'App v2', color: 'green' }, { name: 'Database', color: 'gray' }, { name: 'App v1', color: 'amber' }],
          steps: [
            { from: 'App v2', to: 'Database', label: 'write {name, photo_url}' },
            { from: 'Database', to: 'App v1', label: 'read user' },
            { note: 'decodes into a model with no photo_url field', over: ['Database', 'App v1'], color: 'amber' },
            { from: 'App v1', to: 'Database', label: 'write {name} back', color: 'red' },
            { note: 'photo_url overwritten and gone for good', over: ['Database', 'App v1'], color: 'red' },
            { from: 'Database', to: 'App v2', label: 'read user', dashed: true },
            { note: 'v2 sees no photo, nobody got an error', over: ['App v2', 'Database'], color: 'red' }
          ] },
        { t: 'callout', kind: 'gotcha', x: 'The encoding format may well support keeping unknown fields; your application code can still lose them. If you decode a row into a model object and re-encode the object on save, the field the object does not declare vanishes silently. No exception, no log line.' },
        { t: 'table', head: ['Approach', 'Effect on unknown fields'], rows: [
          ['`UPDATE users SET name = ? WHERE id = ?` (partial update)', '✓ other columns/fields never touched'],
          ['Read-modify-write the whole raw record (JSON map, protobuf with unknown-field retention)', '✓ unknown fields stay intact'],
          ['Decode to a strict model class, re-encode, write the whole row', '✗ unknown fields dropped']
        ], cap: 'Safer and unsafe ways to save changes during a rolling upgrade' },
        { t: 'callout', kind: 'real', x: 'Protobuf parsers keep unknown fields on the parsed message and write them back out on re-serialisation (proto3 only since 3.5). Hand-mapped DTOs or ORMs on top of that are where the data tends to disappear.' },
        { t: 'callout', kind: 'interview', x: 'In a zero-downtime schema change discussion, mention this explicitly: “the two-version window means old code may read and rewrite rows containing new columns, so writes must not blindly overwrite fields they do not own.”' }
      ]
    },
    {
      id: 'data-outlives-code',
      title: 'Data outlives code, and archival storage',
      tldr: 'You can replace app code in minutes, but a database still holds rows written years ago in their old encoding. Rewriting is expensive, so databases rely on schema evolution to make old rows look new.',
      points: [
        'A database holds values written five milliseconds ago and five years ago: **data outlives code**.',
        'Rewriting (migrating) all data into a new schema is expensive on large datasets, so databases avoid it.',
        'Adding a column with a null default usually does not rewrite rows: missing columns are filled in on read.',
        'LinkedIn’s Espresso stores Avro and uses Avro’s evolution rules, so it looks like one schema over mixed on-disk versions.',
        '**Archival snapshots** (backups, warehouse loads) are written in one go, so use the latest schema and an immutable format (Avro container, Parquet).'
      ],
      blocks: [
        { t: 'p', x: 'A server-side deploy replaces all old code within minutes. Database contents are different: a five-year-old row is still there in its original encoding unless someone explicitly rewrote it.' },
        { t: 'flow', q: true, cap: 'Code is replaced in minutes. Data written by old versions stays on disk', cols: 4, rows: 3,
          nodes: [
            { id: 'c1', label: 'Code v1', sub: '2021', col: 0, row: 0, color: 'gray' },
            { id: 'c2', label: 'Code v2', sub: '2023', col: 1.5, row: 0, color: 'gray' },
            { id: 'c3', label: 'Code v3', sub: 'today', col: 3, row: 0, color: 'blue' },
            { id: 'd1', label: 'Rows from v1', sub: 'old encoding', col: 0, row: 1, color: 'amber', shape: 'db' },
            { id: 'd2', label: 'Rows from v2', sub: 'older encoding', col: 1.5, row: 1, color: 'amber', shape: 'db' },
            { id: 'd3', label: 'Rows from v3', sub: 'current', col: 3, row: 1, color: 'green', shape: 'db' },
            { id: 'rd', label: 'v3 code reads all rows', sub: 'schema evolution makes them look like v3', col: 1, row: 2, color: 'blue', span: 2 }
          ],
          edges: [
            { from: 'c1', to: 'c2', label: 'replaced' }, { from: 'c2', to: 'c3', label: 'replaced' },
            { from: 'c1', to: 'd1', style: 'dashed' }, { from: 'c2', to: 'd2', style: 'dashed' }, { from: 'c3', to: 'd3', style: 'dashed' },
            { from: 'd1', to: 'rd' }, { from: 'd2', to: 'rd' }, { from: 'd3', to: 'rd' }
          ] },
        { t: 'p', x: 'Migrating a big table to the new encoding is possible, but expensive: rewriting billions of rows costs I/O, time and risk. So most databases avoid it where they can. For example, adding a column with a `NULL` default is cheap in most relational databases: nothing is rewritten, and when an old row is read the database fills in `NULL` for the missing column.' },
        { t: 'callout', kind: 'warn', x: 'Not every engine is that lazy. MySQL has historically rewritten the whole table for many `ALTER TABLE` changes (newer versions can do some column additions instantly). Always check what your engine’s `ALTER` does on a 500 GB table before running it in production.' },
        { t: 'callout', kind: 'key', q: true, x: 'Schema evolution lets the whole database **appear** to be encoded in a single schema, even though the underlying storage mixes records from many historical versions.' },
        { t: 'callout', kind: 'real', x: 'LinkedIn’s document store Espresso stores records as Avro, so it gets Avro’s schema-evolution rules for free: every record carries a schema version, and readers resolve it against the current schema.' },
        { t: 'h', x: 'Archival storage' },
        { t: 'p', x: 'When you snapshot a database for backup, or copy it into a data warehouse, you are copying everything anyway, so you can re-encode it consistently with the **latest** schema. Because the dump is written once and never changed, an immutable format fits: Avro container files, or a columnar format like Parquet for analytics.' },
        { t: 'table', head: ['', 'Live database', 'Archive / warehouse dump'], rows: [
          ['Mix of schema versions on disk', '⚠ yes, by design', '✓ no: rewritten with the latest schema'],
          ['Updated in place', 'yes', 'no, written once, immutable'],
          ['Good formats', 'Avro with version tags, row formats', 'Avro container files, Parquet (columnar)']
        ] }
      ]
    },
    {
      id: 'rest-soap',
      title: 'Dataflow through services: REST and SOAP',
      tldr: 'Clients call servers’ application-specific APIs over the network. Over HTTP these are web services; the two styles are REST (resources, URLs, plain HTTP, simple) and SOAP (XML, WSDL, heavy tooling).',
      points: [
        'Services expose a restricted, app-specific API (unlike a database’s open-ended queries), which gives **encapsulation**.',
        'Microservices (SOA, rebranded) aim for independent deployability and evolvability, so old and new clients and servers coexist.',
        'Web services appear in three settings: app to backend over the internet, service to service in one organisation, and across organisations.',
        '**REST** is a design philosophy built on HTTP: URLs for resources, HTTP verbs, caching, content negotiation. OpenAPI/Swagger documents it.',
        '**SOAP** is an XML protocol with WSDL and the WS-* stack. It relies on codegen and has interop pain; it is mostly seen in big enterprises.'
      ],
      blocks: [
        { t: 'p', x: 'The most common way for two processes to talk over a network is client and server. The server exposes an API (a **service**); the client connects and makes requests. A server can itself be a client of another service, which is how a large application is split into smaller services by functionality: SOA, rebranded as microservices.' },
        { t: 'p', x: 'Services look like databases (clients submit and query data), but a database allows arbitrary queries in a query language. A service allows only the inputs and outputs the business logic chose, which lets the owning team enforce rules and change internals freely. The goal: each service is owned by one team that can release often, **without coordinating with other teams**. That means old and new versions of clients and servers must keep working together, which brings us back to compatibility.' },
        { t: 'flow', cap: 'Three common web-service settings (HTTP as the transport)', cols: 4, rows: 3,
          nodes: [
            { id: 'app', label: 'Mobile / JS app', col: 0, row: 0, color: 'teal', shape: 'round' },
            { id: 'api', label: 'Backend API', sub: 'over public internet', col: 1.5, row: 0, color: 'blue' },
            { id: 'sa', label: 'Service A', col: 0, row: 1, color: 'blue' },
            { id: 'sb', label: 'Service B', sub: 'same organisation', col: 1.5, row: 1, color: 'blue' },
            { id: 'oa', label: 'Your backend', col: 0, row: 2, color: 'blue' },
            { id: 'ob', label: 'Partner API', sub: 'Stripe, OAuth', col: 1.5, row: 2, color: 'purple' }
          ],
          edges: [
            { from: 'app', to: 'api', label: 'Ajax / native' }, { from: 'sa', to: 'sb', label: 'microservices' }, { from: 'oa', to: 'ob', label: 'cross-organisation' }
          ] },
        { t: 'compare', q: true,
          left: { title: 'REST', sub: 'a philosophy built on HTTP', points: ['+ URLs identify resources; verbs, caching, auth from HTTP itself', '+ Simple formats (usually JSON), little codegen', '+ Easy to test with curl or a browser', '+ OpenAPI (Swagger) for docs and optional codegen', '- No formal contract unless you add one'] },
          right: { title: 'SOAP', sub: 'an XML-based protocol', points: ['+ Formal contract via WSDL, rich WS-* extensions', '+ Strong tooling in Java and .NET', '- Verbose XML, built for generated code, hard to write by hand', '- Interop between vendors often painful', '- Falling out of favour outside large enterprises'] } },
        { t: 'callout', kind: 'note', x: 'SOAP and SOA are unrelated despite the acronyms: SOAP is one specific technology, SOA is a general way to structure systems.' },
        { t: 'callout', kind: 'real', x: 'Stripe, GitHub and most public SaaS APIs are REST-ish JSON over HTTPS. WSDL/SOAP lives on in banking, telecom and ERP integrations.' },
        { t: 'callout', kind: 'interview', x: 'Draw the three settings and note that the third (other companies’ clients) is the hardest to evolve, since you cannot force them to upgrade.' }
      ]
    },
    {
      id: 'rpc-problems',
      title: 'The problems with remote procedure calls',
      tldr: 'RPC makes a network request look like a local function call (location transparency), but a network call can be lost, time out with unknown outcome, run twice on retry, vary wildly in latency, and cannot pass pointers.',
      points: [
        'RPC dates from the 1970s; EJB, RMI, DCOM and CORBA all repeated the same idea and mostly failed.',
        'A local call succeeds, throws or hangs. A remote call has a fourth outcome: **timeout, result unknown**.',
        'Retrying can run the action twice unless the call is **idempotent** or deduplicated.',
        'Latency is far higher and far more variable; arguments must be encoded to bytes; types differ across languages.',
        'So do not pretend a remote service is a local object. REST is partly popular because it does not hide the network.'
      ],
      blocks: [
        { t: 'p', x: 'RPC tries to make `user = userService.get(42)` look the same whether `userService` is a local object or a server across the data center. It is convenient at first, and fundamentally flawed, because a network call is a different kind of thing.' },
        { t: 'table', q: true, head: ['Local function call', 'Network request'], rows: [
          ['Predictable: depends only on your parameters', '✗ Unpredictable: request or response may be lost, remote machine slow or down'],
          ['Returns a value, throws, or never returns (hang/crash)', '✗ Adds a fourth outcome: returns **no result** due to a timeout. Did it happen? You cannot know'],
          ['Called once means executed once', '✗ A retry may run it twice if only the response was lost, unless you add idempotence/dedup'],
          ['Roughly the same duration every time', '✗ Microseconds to many seconds; wildly variable and much slower'],
          ['Pass pointers to memory cheaply', '✗ Every argument must be encoded to bytes; large objects hurt'],
          ['One language, one type system', '✗ Types must be translated between languages (JS number problem again)']
        ] },
        { t: 'seq', q: true, cap: 'The timeout dilemma: a lost response makes a retry dangerous', actors: [{ name: 'Client', color: 'teal' }, { name: 'Payment service', color: 'blue' }],
          steps: [
            { from: 'Client', to: 'Payment service', label: 'charge($10)' },
            { from: 'Payment service', to: 'Payment service', label: 'card charged' },
            { from: 'Payment service', to: 'Client', label: 'ok (response lost)', dashed: true, lost: true, color: 'red' },
            { note: 'Timeout: did the charge happen? Unknown.', over: ['Client', 'Payment service'], color: 'amber' },
            { from: 'Client', to: 'Payment service', label: 'retry charge($10)' },
            { from: 'Payment service', to: 'Payment service', label: 'card charged AGAIN', color: 'red' },
            { note: 'Fix: send an idempotency key; server dedups', over: ['Client', 'Payment service'], color: 'green' }
          ] },
        { t: 'callout', kind: 'key', x: 'There is no way to tell, from the client side, “the request never arrived” from “it arrived and the response was lost”. Design every remote call with timeouts, retries with backoff and **idempotency**.' },
        { t: 'p', x: 'All of this means there is no point in making a remote service look too much like a local object. REST’s appeal is partly that it does not try: it is openly a network protocol. (That has not stopped people from building RPC libraries on top of REST.)' },
        { t: 'callout', kind: 'interview', x: 'When an interviewer asks about retries between services, answer with the timeout dilemma, then give the fix: idempotency keys (or naturally idempotent operations like “set x = 5”), plus timeouts and exponential backoff with jitter.' }
      ]
    },
    {
      id: 'rpc-current',
      title: 'Current directions for RPC',
      tldr: 'RPC is not going away: gRPC (protobuf), Thrift, Avro RPC, Finagle and Rest.li are more honest about the network, with futures and streams. REST wins for public APIs; RPC for internal service-to-service calls.',
      points: [
        'Modern frameworks are built on the encodings from this chapter: gRPC on Protocol Buffers, Finagle on Thrift, Rest.li on JSON over HTTP.',
        'They make the network visible: **futures/promises** for calls that can fail, parallel calls combined easily, **streams** (gRPC) of requests and responses.',
        'Some add **service discovery**: finding the IP and port of a service.',
        'Binary custom RPC is faster than JSON over REST.',
        'REST wins on debuggability (curl, browser), ecosystem (caches, proxies, load balancers) and language support: the usual choice for public APIs.'
      ],
      blocks: [
        { t: 'p', x: 'Despite its flaws RPC survived and matured. The new generation is more explicit that a remote call is not a local one: results come back as **futures** (promises) that can fail, which also makes it simple to fire several requests in parallel and combine the results. gRPC adds **streaming**, where one call becomes a series of requests and responses over time.' },
        { t: 'table', q: true, head: ['Framework', 'Encoding', 'Notes'], rows: [
          ['gRPC', 'Protocol Buffers over HTTP/2', 'Streaming, code generation in many languages'],
          ['Thrift RPC', 'Thrift', 'Included with Thrift; Twitter’s Finagle builds on it'],
          ['Avro RPC', 'Avro', 'Negotiates schemas at connection setup'],
          ['Rest.li', 'JSON over HTTP', 'LinkedIn; futures-based clients'],
          ['REST + JSON', 'JSON / form encoding', 'No codegen needed, works everywhere']
        ] },
        { t: 'compare', q: true,
          left: { title: 'RPC frameworks (gRPC, Thrift…)', sub: 'typical use: inside your own organisation', points: ['+ Compact binary encoding, faster', '+ Strongly typed clients via codegen', '+ Streaming and futures built in', '- Harder to poke at by hand', '- Needs tooling and the same stack on both sides'] },
          right: { title: 'REST + JSON', sub: 'typical use: public and cross-organisation APIs', points: ['+ Experiment with curl or a browser', '+ Every language and platform supports it', '+ Huge ecosystem: caches, proxies, gateways, monitoring', '- Larger and slower on the wire', '- Contract only as good as your docs/OpenAPI'] } },
        { t: 'callout', kind: 'real', x: 'Most large companies converge on REST/JSON at the edge and gRPC (or similar) between internal services. Service discovery is often handled by the platform (Kubernetes DNS, a service mesh, Consul, etc.).' },
        { t: 'callout', kind: 'interview', x: 'Pick by audience: external developers and browsers get REST/JSON, internal high-volume service calls get gRPC. Mention streaming and strongly typed contracts as the reasons.' }
      ]
    },
    {
      id: 'rpc-evolution',
      title: 'Data encoding and evolution for RPC',
      tldr: 'For services you may assume servers upgrade first, clients later, so you need backward compatibility on requests and forward compatibility on responses. API versioning handles breaking changes for clients you do not control.',
      points: [
        'Assume **servers are updated first, clients second**: the new server must read old requests (**backward**), old clients must read new responses (**forward**).',
        'Compatibility is inherited from the encoding: protobuf/Thrift/Avro rules apply to gRPC, Thrift RPC, Avro RPC. SOAP uses XML schemas, with pitfalls.',
        'REST: adding optional request parameters and new response fields is considered compatible.',
        'You cannot force clients to upgrade, so compatibility may need to last years; breaking changes mean running multiple API versions side by side.',
        'Versioning options: version in the URL, in the `Accept` header, or stored per API key on the server.'
      ],
      blocks: [
        { t: 'p', x: 'Services can be deployed independently, which allows a simplification compared with databases: all servers get upgraded first, all clients afterward. You then only need **backward compatibility on requests** and **forward compatibility on responses**.' },
        { t: 'seq', q: true, cap: 'Mid-rollout: the new server has been deployed, clients have not',
          actors: [{ name: 'Old client (v1)', color: 'amber' }, { name: 'New server (v2)', color: 'green' }],
          steps: [
            { from: 'Old client (v1)', to: 'New server (v2)', label: 'request (v1 format)', color: 'blue' },
            { note: 'Server must read old requests: BACKWARD compat', over: ['Old client (v1)', 'New server (v2)'], color: 'blue' },
            { from: 'New server (v2)', to: 'Old client (v1)', label: 'response (v2 format)', color: 'red', dashed: true },
            { note: 'Client must ignore new fields: FORWARD compat', over: ['Old client (v1)', 'New server (v2)'], color: 'red' }
          ] },
        { t: 'ul', items: [
          '**Request** goes old client → new server: new code reading old data = **backward compatibility** is required.',
          '**Response** goes new server → old client: old code reading new data = **forward compatibility** is required.'
        ] },
        { t: 'table', head: ['Approach', 'Compatibility comes from'], rows: [
          ['gRPC / Protocol Buffers', 'Protobuf field-tag rules'],
          ['Thrift RPC', 'Thrift field-tag rules'],
          ['Avro RPC', 'Avro schema resolution rules'],
          ['SOAP', 'XML schemas can evolve, but with subtle pitfalls'],
          ['REST + JSON', 'Convention: add optional request params and new response fields; never remove or repurpose']
        ] },
        { t: 'p', x: 'The big complication is that RPC often crosses organisational boundaries. A provider cannot make third-party clients upgrade, so compatibility may need to hold for a very long time. When a breaking change is unavoidable, the provider ends up running several API versions side by side. There is no consensus on how versioning should work.' },
        { t: 'table', q: true, head: ['Versioning style', 'How it works', 'Trade-off'], rows: [
          ['URL version', '`/v1/orders`, `/v2/orders`', '✓ visible and easy to route and cache; URLs change per version'],
          ['Header', '`Accept: application/vnd.myapi.v2+json`', '✓ stable URLs; ⚠ less visible, harder to test in a browser'],
          ['Per-client setting', 'Server stores the version each API key last used; changed through an admin interface', '✓ clients upgrade on their schedule; ⚠ server-side state and more testing matrix']
        ] },
        { t: 'callout', kind: 'real', x: 'Stripe pins each account to the API version it first used and lets customers upgrade deliberately, translating internally between versions. This is the per-client style.' },
        { t: 'callout', kind: 'tip', x: 'Only ever add. New optional request fields, new response fields. Deprecate, announce, wait, then remove only when metrics show nobody uses them.' }
      ]
    },
    {
      id: 'message-brokers',
      title: 'Message-passing dataflow: message brokers',
      tldr: 'Between RPC and a database sits the message broker: a sender drops a message on a queue or topic and moves on; the broker stores it and delivers it to consumers. Decouples, buffers, retries, fans out.',
      points: [
        'Like RPC: low-latency delivery of a request. Like a database: goes through an intermediary that stores it temporarily.',
        'Benefits over direct RPC: buffering, **redelivery** after crashes, no need to know the recipient’s address, **fan-out**, and sender/receiver decoupling.',
        'Usually **one-way and asynchronous**: the sender does not wait for a reply (replies go on another queue if needed).',
        'Brokers do not enforce a data model: a message is bytes plus metadata, so any encoding works.',
        'With compatible encodings, publishers and consumers can be deployed independently, in any order.'
      ],
      blocks: [
        { t: 'p', x: 'An asynchronous message-passing system works like this: a producer sends a message to a named **queue** or **topic**; the **broker** makes sure it is delivered to one or more consumers or subscribers. There may be many producers and many consumers on a topic. A topic is one-way, but a consumer can publish to another topic (chaining), or to a reply queue that the original sender listens on (request/response, like RPC).' },
        { t: 'flow', q: true, cap: 'A broker decouples producers from consumers', cols: 4, rows: 2,
          nodes: [
            { id: 'p1', label: 'Order service', sub: 'producer', col: 0, row: 0, color: 'blue' },
            { id: 'p2', label: 'Web app', sub: 'producer', col: 0, row: 1, color: 'blue' },
            { id: 'b', label: 'Broker', sub: 'topic: order-created', col: 1.5, row: 0.5, color: 'purple', shape: 'db' },
            { id: 'c1', label: 'Email service', sub: 'consumer', col: 3, row: 0, color: 'green' },
            { id: 'c2', label: 'Analytics', sub: 'consumer', col: 3, row: 1, color: 'green' }
          ],
          edges: [
            { from: 'p1', to: 'b', label: 'publish' }, { from: 'p2', to: 'b' },
            { from: 'b', to: 'c1', label: 'deliver' }, { from: 'b', to: 'c2' }
          ] },
        { t: 'table', q: true, head: ['Advantage over direct RPC', 'Why'], rows: [
          ['Buffering', 'Message waits if the recipient is down or overloaded, which improves reliability'],
          ['Redelivery', 'Broker can resend to a recipient that crashed, so messages are not lost'],
          ['No address needed', 'Sender does not need the recipient’s IP and port (useful when VMs come and go)'],
          ['Fan-out', 'One message can go to several recipients'],
          ['Decoupling', 'The sender publishes and does not care who consumes']
        ] },
        { t: 'callout', kind: 'note', x: 'Messaging is **asynchronous and usually one-way**: the sender sends and forgets. If you need a reply, use a separate reply channel. Do not use a queue as a disguised RPC unless you design for latency and correlation IDs.' },
        { t: 'p', x: 'Brokers do not prescribe a data model. A message is a sequence of bytes with some metadata, so you can use any encoding. If it is both backward and forward compatible you get the most flexibility to evolve and deploy publishers and consumers independently and in any order.' },
        { t: 'callout', kind: 'gotcha', x: 'If a consumer reads a message and republishes it to another topic, it must **preserve unknown fields**, the same bug as in the database topic. Otherwise an old consumer in the middle of a pipeline strips fields added by new producers.' },
        { t: 'callout', kind: 'real', x: 'Established commercial brokers (TIBCO, IBM MQ) have been joined by open-source RabbitMQ, ActiveMQ, NATS and Apache Kafka. Delivery guarantees vary by product and configuration (compared in Chapter 11).' }
      ]
    },
    {
      id: 'actor-frameworks',
      title: 'Distributed actor frameworks',
      tldr: 'The actor model (single-process concurrency via isolated actors passing messages) can be stretched across machines. Location transparency fits better here than in RPC, but rolling upgrades still need compatible message encodings.',
      points: [
        'An **actor** holds local state not shared with anyone and communicates only by asynchronous messages; it processes one message at a time, so no locks or threads to reason about.',
        '**Distributed actors**: same message passing whether the recipient is local or on another node; remote messages are encoded, sent, decoded.',
        'Location transparency works better than in RPC because actors already assume messages may be lost.',
        'It is effectively a message broker plus the actor programming model in one framework.',
        'Rolling upgrades still need forward and backward compatibility of messages, and defaults matter.'
      ],
      blocks: [
        { t: 'p', x: 'The actor model is a way of structuring concurrency within a process. Instead of juggling threads, locks and shared state, you write **actors**, each typically representing one client or entity, with private state that no other actor touches. Actors interact by sending each other messages. Delivery is not guaranteed (messages can be lost), and an actor handles one message at a time, so the framework can schedule each independently.' },
        { t: 'flow', q: true, cap: 'Same programming model, local or remote. The remote hop is encoded v2 to decoded by v1: compatibility needed', cols: 4, rows: 1.5,
          nodes: [
            { id: 'a', label: 'Actor A', sub: 'Node 1 (v2)', col: 0, row: 0.5, color: 'blue' },
            { id: 'b', label: 'Actor B', sub: 'Node 1', col: 1.5, row: 0, color: 'blue' },
            { id: 'c', label: 'Actor C', sub: 'Node 2 (v1)', col: 3, row: 0.5, color: 'amber' }
          ],
          edges: [
            { from: 'a', to: 'b', label: 'in-process' },
            { from: 'a', to: 'c', label: 'encode, send, decode', color: 'red', curve: 40 }
          ] },
        { t: 'p', x: 'In a **distributed actor framework** the same mechanism scales an application over many nodes. If sender and recipient are on different nodes, the message is transparently encoded to bytes, sent and decoded. Location transparency, the failed promise of RPC, works better here, because the model already assumes that messages can be lost, even inside one process. The local/remote mismatch is smaller.' },
        { t: 'callout', kind: 'warn', x: 'During a rolling upgrade a v2 node can send a message to a v1 node and vice versa, so message encodings still need forward and backward compatibility. Check what your actor framework does by default.' },
        { t: 'table', q: true, head: ['Framework', 'Default message encoding (per the book)', 'Rolling upgrade?'], rows: [
          ['Akka', 'Java built-in serialization (no compat)', '⚠ only after swapping in e.g. Protocol Buffers'],
          ['Orleans', 'Custom encoding without rolling-upgrade support', '⚠ needs a new cluster: move traffic across, shut old one down (custom serializers possible)'],
          ['Erlang OTP', 'Erlang records / terms', '⚠ possible but must be planned; record schema changes are hard (maps may help)']
        ], cap: 'Book’s description, circa 2015. Newer releases improved things (e.g. recent Akka disables Java serialization by default and recommends Jackson/Protobuf). Check current docs.' },
        { t: 'callout', kind: 'real', x: 'Akka (JVM), Orleans (.NET) and Erlang/OTP are the classic examples; Erlang’s actor model underpins systems like WhatsApp’s servers and RabbitMQ.' },
        { t: 'callout', kind: 'interview', x: 'If you mention actors in a design, note the honest trade-off: simple concurrency and a natural fit for per-entity state, but message delivery is at-most-once by default and you need a plan for message schema evolution.' }
      ]
    }
  ],
  cheatsheet: {
    title: 'Encoding and evolution cheat sheet',
    blocks: [
      { t: 'table', cap: 'Which encoding when', head: ['Encoding (size of the example)', 'Schema', 'Compatibility via', 'Best for', 'Avoid for'], rows: [
        ['Language built-in: pickle, Serializable (bloated)', 'none', '✗ none', 'Transient in-process data', 'Anything stored, sent or untrusted'],
        ['JSON / XML (81 B)', 'optional', '~ convention', 'Public APIs, cross-org exchange, easy debugging', 'Huge volumes; exact numbers and binary data'],
        ['CSV', 'none', '✗ manual', 'Simple tabular exports', 'Nested data, strict contracts'],
        ['MessagePack / BSON (66 B)', 'none', '~ convention', 'Drop-in smaller JSON', 'When a real schema is an option'],
        ['Thrift / Protobuf (33–34 B)', 'IDL + codegen', '✓ field tags', 'gRPC, internal services, strong contracts', 'Dynamically generated schemas'],
        ['Avro (32 B, smallest)', 'JSON or IDL, codegen optional', '✓ writer + reader schema; names and defaults', 'Hadoop, Kafka events, data-lake files, generated schemas', 'When you cannot track writers’ schemas']
      ] },
      { t: 'table', cap: 'Compatibility rules per format: what is safe', head: ['Change', 'Protobuf / Thrift', 'Avro'], rows: [
        ['Add a field', '✓ with a **new tag**, optional or defaulted', '✓ only **with a default**'],
        ['Remove a field', '✓ only optional; **never reuse its tag**', '✓ only **with a default**'],
        ['Rename a field', '✓ free (names not encoded)', '⚠ alias: backward only'],
        ['Change a type', '⚠ may truncate (int32 to int64)', '⚠ only if Avro can convert'],
        ['Reorder fields', '✓ irrelevant (tags)', '✓ irrelevant (matched by name)'],
        ['Unknown field from newer writer', '✓ skipped via type annotation', '✓ ignored by resolution']
      ] },
      { t: 'table', cap: 'Dataflow modes and what to guarantee', head: ['Mode', 'Compatibility to guarantee', 'Watch out for', 'Typical encodings'], rows: [
        ['Database', 'Backward + forward', 'Data outlives code; old code dropping unknown fields on write-back', 'Avro with version id, protobuf, JSON'],
        ['REST / RPC', 'Backward on requests, forward on responses (servers first)', 'Retries need idempotency; API versions for outside clients', 'JSON (REST), protobuf (gRPC), Avro RPC'],
        ['Message broker', 'Backward + forward', 'Republishing must keep unknown fields', 'Avro + schema registry, protobuf, JSON'],
        ['Actors', 'Backward + forward across versions of nodes', 'Framework default serialization', 'Protobuf or custom plug-in']
      ] }
    ]
  },
  recall: [
    { q: 'Define backward and forward compatibility.', a: '**Backward**: newer code can read data written by older code. **Forward**: older code can read data written by newer code. Rolling upgrades require both at once.' },
    { q: 'Give three reasons not to use Java Serializable or pickle for storage or APIs.', a: 'Locked to one language; decoding arbitrary classes opens the door to **remote code execution**; weak versioning and poor size/speed.' },
    { q: 'How do Protocol Buffers and Thrift achieve smaller encodings?', a: 'A schema lets the data carry numeric **field tags** instead of names, pack type and tag together, and use **varints** for integers (33–34 bytes).' },
    { q: 'In protobuf, which schema changes are safe and which are not?', a: 'Safe: rename a field, add a field with a **new tag** that is optional. Unsafe: change or reuse a tag, add a required field, remove a required field. Never reuse a deleted tag.' },
    { q: 'Why can you not add a `required` field to an existing protobuf/Thrift schema?', a: 'New code would reject old data that does not contain it, because the required check fails. That breaks **backward** compatibility.' },
    { q: 'How does Avro stay compatible if the data has no field markers at all?', a: 'The reader uses both the **writer’s schema** (to parse) and its own **reader’s schema**, matching fields by name, ignoring extras and filling reader defaults for missing ones.' },
    { q: 'What happens in Avro if you add a field with no default value?', a: 'It breaks **backward** compatibility: a new reader meets old data and has nothing to fill the field with. Add/remove only fields that have defaults.' },
    { q: 'How does a reader learn the writer’s schema in Avro?', a: 'Large file: schema once in the file header. Database: a **version number** per record plus a schema table/registry. Network connection: negotiate at connection start.' },
    { q: 'When might you prefer Avro over Protobuf?', a: 'When schemas are generated dynamically (e.g. from database tables), since Avro has no tags to maintain, and in Hadoop/Kafka/data-lake settings with self-describing files and a registry.' },
    { q: 'A user updates a profile photo, then the photo vanishes after another service saves the user record. What likely happened?', a: 'An **old code version** decoded the row into a model without the new `photo_url` field and wrote the whole record back, dropping the unknown field. Preserve unknown fields or do partial updates.' },
    { q: 'What does “data outlives code” mean in practice?', a: 'Code is replaced in minutes but a database still contains rows written years ago in older encodings. Rewriting is costly, so use schema evolution (defaults for missing fields) so old rows read like new.' },
    { q: 'Name three ways RPC differs from a local call.', a: 'Calls can be lost or **time out with unknown outcome**; retries may execute twice, so you need **idempotency**; latency is high and variable; arguments must be encoded and types translated across languages.' },
    { q: 'During an RPC upgrade the servers are updated first. Which compatibility do you need?', a: '**Backward on requests** (new server reads old client’s requests) and **forward on responses** (old clients read new server responses).' },
    { q: 'What do message brokers give you over direct RPC?', a: 'Buffering when the consumer is down, automatic redelivery, no need to know the consumer’s address, fan-out to several consumers, and decoupling of sender from receiver.' }
  ]
});
