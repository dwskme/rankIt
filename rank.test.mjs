import assert from 'node:assert/strict';
import { pairKey, generatePairs, computeResults, formatResultsText } from './rank.js';

// 1. Pair generation
assert.deepEqual(generatePairs(0), []);
assert.deepEqual(generatePairs(1), []);
assert.deepEqual(generatePairs(4), [
  [0, 1], [0, 2], [0, 3],
  [1, 2], [1, 3],
  [2, 3],
]);
assert.equal(pairKey(2, 0), '0-2');

// 2. Clear linear ranking: B > C > A
const linear = computeResults(['A', 'B', 'C'], {
  '0-1': 1, // B beats A
  '0-2': 2, // C beats A
  '1-2': 1, // B beats C
});
assert.deepEqual(linear.map((r) => [r.rank, r.task, r.wins, r.tied]), [
  [1, 'B', 2, false],
  [2, 'C', 1, false],
  [3, 'A', 0, false],
]);

// 3. Head-to-head tie-breaker: A and B both have 2 wins, but B beat A directly
// Tasks: A(0), B(1), C(2), D(3)
// A beats C, D (2 wins); B beats A, C (2 wins); D beats B, C (2 wins) -> 3-way tie!
// Let's test 2-way tie: D beats everyone (3), A beats C (1), B beats A (1), C beats B (1) -> 3-way tie
// For 2-way tie: A(0), B(1), C(2), D(3)
// D(3) beats A, B, C (3 wins)
// B(1) beats A, C -> wait, 2 wins. A(0) beats C, ? -> max 3 matches each.
// 4 tasks: A beats C & D (2), B beats A & C (2), D beats B (1), C beats D (1) -> A & B tied at 2, B beat A!
const h2hTieBreak = computeResults(['A', 'B', 'C', 'D'], {
  '0-1': 1, // B beats A
  '0-2': 0, // A beats C
  '0-3': 0, // A beats D
  '1-2': 1, // B beats C
  '1-3': 3, // D beats B
  '2-3': 2, // C beats D
});
assert.deepEqual(h2hTieBreak.map((r) => [r.rank, r.task, r.wins, r.tied]), [
  [1, 'B', 2, false],
  [2, 'A', 2, false],
  [3, 'C', 1, false],
  [4, 'D', 1, false],
]);

// 4. Circular 3-way tie: A > B > C > A (all 1 win, all 1 h2h win -> shared rank #1, tied: true)
const circular = computeResults(['A', 'B', 'C'], {
  '0-1': 0, // A beats B
  '1-2': 1, // B beats C
  '0-2': 2, // C beats A
});
assert.deepEqual(circular.map((r) => [r.rank, r.task, r.wins, r.tied]), [
  [1, 'A', 1, true],
  [1, 'B', 1, true],
  [1, 'C', 1, true],
]);

// 5. Export formatting
assert.equal(
  formatResultsText(linear, 'plain'),
  '1. B (2 wins)\n2. C (1 win)\n3. A (0 wins)'
);
assert.equal(
  formatResultsText(circular.slice(0, 1), 'markdown'),
  '1. **A** — 1 win *(tied)*'
);

console.log('All rank.js tests passed!');
