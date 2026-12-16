import assert from 'node:assert/strict';
import { pairKey, generatePairs, parseBulkTasks, computeResults, formatResultsText } from './rank.js';

// 1. Pair generation
assert.deepEqual(generatePairs(0), []);
assert.deepEqual(generatePairs(1), []);
assert.deepEqual(generatePairs(4), [
  [0, 1], [0, 2], [0, 3],
  [1, 2], [1, 3],
  [2, 3],
]);
assert.equal(pairKey(2, 0), '0-2');

// 2. Bulk paste parsing
assert.deepEqual(
  parseBulkTasks('- Fix login bug\n  * Write docs\n1. Ship landing page\n2) Call designer\n\n  • Clean inbox  '),
  ['Fix login bug', 'Write docs', 'Ship landing page', 'Call designer', 'Clean inbox']
);

// 3. Clear linear ranking: B > C > A
const linear = computeResults(['A', 'B', 'C'], {
  '0-1': 1,
  '0-2': 2,
  '1-2': 1,
});
assert.deepEqual(linear.map((r) => [r.rank, r.task, r.wins, r.tied]), [
  [1, 'B', 2, false],
  [2, 'C', 1, false],
  [3, 'A', 0, false],
]);

// 4. Head-to-head tie-breaker
const h2hTieBreak = computeResults(['A', 'B', 'C', 'D'], {
  '0-1': 1,
  '0-2': 0,
  '0-3': 0,
  '1-2': 1,
  '1-3': 3,
  '2-3': 2,
});
assert.deepEqual(h2hTieBreak.map((r) => [r.rank, r.task, r.wins, r.tied]), [
  [1, 'B', 2, false],
  [2, 'A', 2, false],
  [3, 'C', 1, false],
  [4, 'D', 1, false],
]);

// 5. Circular 3-way tie
const circular = computeResults(['A', 'B', 'C'], {
  '0-1': 0,
  '1-2': 1,
  '0-2': 2,
});
assert.deepEqual(circular.map((r) => [r.rank, r.task, r.wins, r.tied]), [
  [1, 'A', 1, true],
  [1, 'B', 1, true],
  [1, 'C', 1, true],
]);

// 6. Dual-axis (Impact + Urgency) scoring
const dual = computeResults(
  ['A', 'B', 'C'],
  { '0-1': 0, '0-2': 0, '1-2': 1 }, // Impact: A=2, B=1, C=0
  { '0-1': 1, '0-2': 2, '1-2': 1 }  // Urgency: B=2, C=1, A=0 -> Total: B=3, A=2, C=1
);
assert.deepEqual(dual.map((r) => [r.rank, r.task, r.wins, r.impactWins, r.urgencyWins]), [
  [1, 'B', 3, 1, 2],
  [2, 'A', 2, 2, 0],
  [3, 'C', 1, 0, 1],
]);

// 7. Export formatting with completed tasks
assert.equal(
  formatResultsText(linear, 'plain', new Set([1])),
  '1. B [done] (2 wins)\n2. C (1 win)\n3. A (0 wins)'
);
assert.equal(
  formatResultsText(linear.slice(0, 2), 'markdown', new Set([1])),
  '- [x] **#1 B** — 2 wins\n- [ ] **#2 C** — 1 win'
);

console.log('All rank.js tests passed!');
