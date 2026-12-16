/**
 * Pure pairwise ranking engine.
 * Shared by the browser app and Node self-check tests.
 */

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
 * Compute sorted results from tasks and votes map ({ "i-j": winnerIndex }).
 * Ties in total wins are broken by head-to-head wins among the tied group;
 * remaining ties share the same rank and are flagged with `tied: true`.
 */
export function computeResults(tasks, votes) {
  const wins = tasks.map(() => 0);
  for (const [key, winner] of Object.entries(votes)) {
    const [a, b] = key.split('-').map(Number);
    if (winner === a || winner === b) {
      if (winner >= 0 && winner < tasks.length) wins[winner] += 1;
    }
  }

  const items = tasks.map((task, index) => ({
    index,
    task,
    wins: wins[index],
    h2h: 0,
    rank: 1,
    tied: false,
  }));

  // Group by total wins to compute head-to-head tie-breaker within each group
  const byWins = new Map();
  for (const item of items) {
    if (!byWins.has(item.wins)) byWins.set(item.wins, []);
    byWins.get(item.wins).push(item);
  }

  for (const group of byWins.values()) {
    if (group.length < 2) continue;
    for (let a = 0; a < group.length; a++) {
      for (let b = a + 1; b < group.length; b++) {
        const winner = votes[pairKey(group[a].index, group[b].index)];
        if (winner === group[a].index) group[a].h2h += 1;
        else if (winner === group[b].index) group[b].h2h += 1;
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

export function formatResultsText(results, format = 'plain') {
  if (format === 'markdown') {
    return results
      .map((r) => `${r.rank}. **${r.task}** — ${r.wins} ${r.wins === 1 ? 'win' : 'wins'}${r.tied ? ' *(tied)*' : ''}`)
      .join('\n');
  }
  return results
    .map((r) => `${r.rank}. ${r.task} (${r.wins} ${r.wins === 1 ? 'win' : 'wins'}${r.tied ? ', tied' : ''})`)
    .join('\n');
}
