/* Book structure (fixed). Chapter content lives in content/chNN.js */
DDIA.book = {
  title: 'Designing Data-Intensive Applications',
  author: 'Martin Kleppmann',
  parts: [
    { n: 1, title: 'Foundations of Data Systems', blurb: 'What a single machine has to get right: reliability, data models, storage engines, and encoding.', chapters: [1, 2, 3, 4] },
    { n: 2, title: 'Distributed Data', blurb: 'What changes when data lives on many machines: replication, partitioning, transactions, faults, and consensus.', chapters: [5, 6, 7, 8, 9] },
    { n: 3, title: 'Derived Data', blurb: 'Building whole systems out of specialised parts: batch, streams, and the future of data architecture.', chapters: [10, 11, 12] }
  ],
  chapters: {
    1: { id: 'ch01', title: 'Reliable, Scalable, and Maintainable Applications' },
    2: { id: 'ch02', title: 'Data Models and Query Languages' },
    3: { id: 'ch03', title: 'Storage and Retrieval' },
    4: { id: 'ch04', title: 'Encoding and Evolution' },
    5: { id: 'ch05', title: 'Replication' },
    6: { id: 'ch06', title: 'Partitioning' },
    7: { id: 'ch07', title: 'Transactions' },
    8: { id: 'ch08', title: 'The Trouble with Distributed Systems' },
    9: { id: 'ch09', title: 'Consistency and Consensus' },
    10: { id: 'ch10', title: 'Batch Processing' },
    11: { id: 'ch11', title: 'Stream Processing' },
    12: { id: 'ch12', title: 'The Future of Data Systems' }
  }
};
