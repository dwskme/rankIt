/**
 * Pure pairwise ranking engine.
 * Shared by the browser app and Node self-check tests.
 */

export const MIN_TASKS = 2;
export const MAX_TASKS = 8;

export function pairKey(i, j) {
  return i < j ? `${i}-${j}` : `${j}-${i}`;
}

export function generatePairs(count) {
  const pairs = [];
  for (let i = 0; i < count; i++) {
    for (let j = i + 1; j < count; j++) {
      pairs.push([i, j]);
    }
  }
  return pairs;
}

/**
 * Parse a multi-line brain-dump into clean task strings.
 * Strips leading bullets (-, *, •) and numbered list prefixes (1., 2)).
 */
export function parseBulkTasks(raw, maxLen = 40) {
  if (!raw || typeof raw !== 'string') return [];
  return raw
    .split(/\r?\n/)
    .map((line) => line.replace(/^\s*(?:[-*•]+|\d+[.)])\s+/, '').trim())
    .filter(Boolean)
    .map((line) => line.slice(0, maxLen));
}

/**
 * Compute sorted results from tasks and votes map ({ "i-j": winnerIndex }).
 * Supports optional secondary votes map (e.g. Impact + Urgency dual mode).
 * Ties in total wins are broken by head-to-head wins among the tied group;
 * remaining ties share the same rank and are flagged with `tied: true`.
 */
export function computeResults(tasks, votes, secondaryVotes = null) {
  const primaryWins = tasks.map(() => 0);
  const secondaryWins = tasks.map(() => 0);

  const tally = (map, target) => {
    if (!map) return;
    for (const [key, winner] of Object.entries(map)) {
      const [a, b] = key.split('-').map(Number);
      if ((winner === a || winner === b) && winner >= 0 && winner < tasks.length) {
        target[winner] += 1;
      }
    }
  };

  tally(votes, primaryWins);
  tally(secondaryVotes, secondaryWins);

  const items = tasks.map((task, index) => ({
    index,
    task,
    wins: primaryWins[index] + secondaryWins[index],
    impactWins: primaryWins[index],
    urgencyWins: secondaryVotes ? secondaryWins[index] : null,
    h2h: 0,
    rank: 1,
    tied: false,
  }));

  const byWins = new Map();
  for (const item of items) {
    if (!byWins.has(item.wins)) byWins.set(item.wins, []);
    byWins.get(item.wins).push(item);
  }

  for (const group of byWins.values()) {
    if (group.length < 2) continue;
    for (let a = 0; a < group.length; a++) {
      for (let b = a + 1; b < group.length; b++) {
        const key = pairKey(group[a].index, group[b].index);
        for (const map of secondaryVotes ? [votes, secondaryVotes] : [votes]) {
          const winner = map[key];
          if (winner === group[a].index) group[a].h2h += 1;
          else if (winner === group[b].index) group[b].h2h += 1;
        }
      }
    }
  }

  items.sort((a, b) => b.wins - a.wins || b.h2h - a.h2h || a.index - b.index);

  for (let i = 0; i < items.length; i++) {
    if (i > 0 && items[i].wins === items[i - 1].wins && items[i].h2h === items[i - 1].h2h) {
      items[i].rank = items[i - 1].rank;
      items[i].tied = true;
      items[i - 1].tied = true;
    } else {
      items[i].rank = i + 1;
    }
  }

  return items;
}

export function formatResultsText(results, format = 'plain', doneSet = new Set()) {
  if (format === 'markdown') {
    return results
      .map((r) => {
        const check = doneSet.has(r.index) ? '[x]' : '[ ]';
        return `- ${check} **#${r.rank} ${r.task}** — ${r.wins} ${r.wins === 1 ? 'win' : 'wins'}${r.tied ? ' *(tied)*' : ''}`;
      })
      .join('\n');
  }
  return results
    .map((r) => {
      const done = doneSet.has(r.index) ? ' [done]' : '';
      return `${r.rank}. ${r.task}${done} (${r.wins} ${r.wins === 1 ? 'win' : 'wins'}${r.tied ? ', tied' : ''})`;
    })
    .join('\n');
}
