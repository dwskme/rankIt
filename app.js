import { pairKey, generatePairs, computeResults, formatResultsText } from './rank.js';

const STORAGE_KEY = 'rankit_state_v1';
const THEME_KEY = 'rankit_theme_v2';
const VALID_THEMES = new Set([
  'neobrutal', 'glass', 'linear', 'cyberpunk',
  'bauhaus', 'editorial', 'neumorph', 'arcade',
]);

const THEME_LABELS = {
  neobrutal: 'Neo-Brutalism',
  glass: 'Glassmorphism',
  linear: 'Linear Dark',
  cyberpunk: 'Cyberpunk HUD',
  bauhaus: 'Bauhaus Primary',
  editorial: 'Warm Editorial',
  neumorph: 'Soft Neumorphism',
  arcade: 'Retro Arcade',
};

const $ = (id) => document.getElementById(id);

const els = {
  layout: document.querySelector('.layout'),
  themeMenu: $('theme-menu'),
  themeLabel: $('theme-label'),
  themeOptions: $('theme-options'),
  viewSetup: $('view-setup'),
  viewCompare: $('view-compare'),
  viewResults: $('view-results'),
  taskForm: $('task-form'),
  taskInput: $('task-input'),
  taskWarning: $('task-warning'),
  taskList: $('task-list'),
  emptyState: $('empty-state'),
  btnStart: $('btn-start'),
  btnClear: $('btn-clear'),
  progressLabel: $('progress-label'),
  progressPct: $('progress-pct'),
  progressFill: $('progress-fill'),
  progressTrack: document.querySelector('.progress-track'),
  cardLeft: $('card-left'),
  cardRight: $('card-right'),
  textLeft: $('text-left'),
  textRight: $('text-right'),
  btnUndo: $('btn-undo'),
  btnBackSetup: $('btn-back-setup'),
  resultsSummary: $('results-summary'),
  resultsList: $('results-list'),
  btnCopyPlain: $('btn-copy-plain'),
  btnCopyMd: $('btn-copy-md'),
  btnRecompare: $('btn-recompare'),
  btnEditAfter: $('btn-edit-after'),
  matrixSection: $('matrix-section'),
  matrixBody: $('matrix-body'),
  triangleGrid: $('triangle-grid'),
  btnToggleMatrix: $('btn-toggle-matrix'),
  toast: $('toast'),
};

function defaultState() {
  return {
    tasks: [],
    mode: 'setup', // 'setup' | 'compare' | 'results'
    votes: {},     // { "i-j": winnerIndex }
    history: [],   // array of pairKeys in order voted (for Undo)
    showMatrix: true,
  };
}

let state = loadState();
let toastTimer = null;

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultState();
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed.tasks)) return defaultState();
    return { ...defaultState(), ...parsed };
  } catch {
    return defaultState();
  }
}

function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // shortcut: ignore storage quota errors, upgrade if multi-list history is added
  }
}

function initTheme() {
  const saved = localStorage.getItem(THEME_KEY);
  const theme = saved && VALID_THEMES.has(saved) ? saved : 'neobrutal';
  applyTheme(theme, false);
}

function applyTheme(theme, persist = true) {
  const safeTheme = VALID_THEMES.has(theme) ? theme : 'neobrutal';
  document.documentElement.setAttribute('data-theme', safeTheme);
  els.themeLabel.textContent = THEME_LABELS[safeTheme];
  els.themeOptions.querySelectorAll('.theme-opt').forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.value === safeTheme);
  });
  if (persist) {
    try { localStorage.setItem(THEME_KEY, safeTheme); } catch {}
  }
}

function showToast(msg) {
  els.toast.textContent = msg;
  els.toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => els.toast.classList.remove('show'), 2000);
}

function getNextPair() {
  const pairs = generatePairs(state.tasks.length);
  for (const [i, j] of pairs) {
    if (state.votes[pairKey(i, j)] === undefined) return [i, j];
  }
  return null;
}

function resetVotes() {
  state.votes = {};
  state.history = [];
}

function render() {
  const count = state.tasks.length;
  const totalPairs = (count * (count - 1)) / 2;

  if (count < 2 && state.mode !== 'setup') state.mode = 'setup';

  els.viewSetup.classList.toggle('hidden', state.mode !== 'setup');
  els.viewCompare.classList.toggle('hidden', state.mode !== 'compare');
  els.viewResults.classList.toggle('hidden', state.mode !== 'results');

  renderSetup(count, totalPairs);
  if (state.mode === 'compare') renderCompare(totalPairs);
  if (state.mode === 'results') renderResults(totalPairs);
  renderTriangle(count);

  saveState();
}

function renderSetup(count, totalPairs) {
  els.taskList.innerHTML = '';
  state.tasks.forEach((task, i) => {
    const li = document.createElement('li');
    li.className = 'task-item';

    const badge = document.createElement('span');
    badge.className = 'task-badge';
    badge.textContent = String(i + 1);

    const name = document.createElement('span');
    name.className = 'task-name';
    name.textContent = task;

    const del = document.createElement('button');
    del.type = 'button';
    del.className = 'icon-btn';
    del.setAttribute('aria-label', `Remove ${task}`);
    del.textContent = '✕';
    del.addEventListener('click', () => {
      state.tasks.splice(i, 1);
      resetVotes();
      render();
    });

    li.append(badge, name, del);
    els.taskList.appendChild(li);
  });

  els.emptyState.classList.toggle('hidden', count >= 2);
  els.btnClear.classList.toggle('hidden', count === 0);
  els.btnStart.disabled = count < 2;
  els.btnStart.textContent =
    count >= 2 ? `Start Ranking (${totalPairs} ${totalPairs === 1 ? 'matchup' : 'matchups'})` : 'Start Ranking';

  if (count > 10) {
    els.taskWarning.textContent = `${count} tasks = ${totalPairs} matchups. You can still rank them all, or trim to ≤10 for a faster session.`;
    els.taskWarning.classList.remove('hidden');
  } else {
    els.taskWarning.classList.add('hidden');
  }
}

function renderCompare(totalPairs) {
  const next = getNextPair();
  if (!next) {
    state.mode = 'results';
    render();
    return;
  }

  const done = state.history.length;
  const pct = totalPairs ? Math.round((done / totalPairs) * 100) : 0;
  els.progressLabel.textContent = `Matchup ${done + 1} of ${totalPairs}`;
  els.progressPct.textContent = `${pct}%`;
  els.progressFill.style.width = `${pct}%`;
  els.progressTrack.setAttribute('aria-valuenow', String(pct));

  const [i, j] = next;
  els.textLeft.textContent = state.tasks[i];
  els.textRight.textContent = state.tasks[j];
  els.btnUndo.disabled = state.history.length === 0;
}

function renderResults(totalPairs) {
  const results = computeResults(state.tasks, state.votes);
  els.resultsSummary.textContent = `${totalPairs} matchups completed`;
  els.resultsList.innerHTML = '';

  results.forEach((item) => {
    const li = document.createElement('li');
    li.className = `result-row${item.rank === 1 ? ' is-top' : ''}`;

    const rank = document.createElement('span');
    rank.className = 'rank-num';
    rank.textContent = `#${item.rank}`;

    const task = document.createElement('span');
    task.className = 'result-task';
    task.textContent = item.task;

    if (item.tied) {
      const pill = document.createElement('span');
      pill.className = 'tied-pill';
      pill.textContent = 'tied';
      task.appendChild(pill);
    }

    const score = document.createElement('span');
    score.className = 'result-score';
    score.textContent = `${item.wins} ${item.wins === 1 ? 'win' : 'wins'}`;

    li.append(rank, task, score);
    els.resultsList.appendChild(li);
  });
}

/**
 * Lower-triangular right-triangle matrix:
 * - Diagonal (r === c) holds each task and its live win count.
 * - Below diagonal (c < r) holds each unique matchup (tasks[c] vs tasks[r]).
 */
function renderTriangle(count) {
  const visible = count >= 2;
  els.matrixSection.classList.toggle('hidden', !visible);
  els.layout.classList.toggle('has-matrix', visible);
  if (!visible) return;

  els.matrixBody.classList.toggle('hidden', !state.showMatrix);
  els.btnToggleMatrix.textContent = state.showMatrix ? 'Hide' : 'Show';
  els.btnToggleMatrix.setAttribute('aria-expanded', String(state.showMatrix));
  if (!state.showMatrix) return;

  const activePair = state.mode === 'compare' ? getNextPair() : null;
  const wins = state.tasks.map(() => 0);
  for (const [key, winner] of Object.entries(state.votes)) {
    const [a, b] = key.split('-').map(Number);
    if (winner === a || winner === b) wins[winner] += 1;
  }

  els.triangleGrid.style.gridTemplateColumns = `repeat(${count}, minmax(78px, 1fr))`;
  const frag = document.createDocumentFragment();

  for (let r = 0; r < count; r++) {
    for (let c = 0; c <= r; c++) {
      const cell = document.createElement('div');
      cell.style.gridRow = String(r + 1);
      cell.style.gridColumn = String(c + 1);

      if (r === c) {
        cell.className = 'tri-cell tri-diag';
        cell.title = `${state.tasks[r]} — ${wins[r]} ${wins[r] === 1 ? 'win' : 'wins'}`;

        const label = document.createElement('span');
        label.className = 'tri-diag-label';
        label.textContent = state.tasks[r];

        const score = document.createElement('span');
        score.className = 'tri-diag-wins';
        score.textContent = String(wins[r]);

        cell.append(label, score);
      } else {
        // Unique matchup between column task c and row task r (always c < r)
        const key = pairKey(c, r);
        const winner = state.votes[key];
        const isActive = activePair && activePair[0] === c && activePair[1] === r;

        cell.className = 'tri-cell tri-match';
        cell.title = `${state.tasks[c]} vs ${state.tasks[r]}`;

        if (isActive) {
          cell.classList.add('tri-active');
          const vs = document.createElement('span');
          vs.textContent = 'VS';
          cell.append(vs);
        } else if (winner !== undefined) {
          cell.classList.add('tri-voted');
          const name = document.createElement('span');
          name.className = 'tri-winner-name';
          name.textContent = state.tasks[winner];
          cell.append(name);
        } else {
          const dot = document.createElement('span');
          dot.className = 'tri-dir';
          dot.textContent = '·';
          cell.append(dot);
        }
      }

      frag.appendChild(cell);
    }
  }

  els.triangleGrid.replaceChildren(frag);
}

function vote(side) {
  const next = getNextPair();
  if (!next) return;
  const [i, j] = next;
  const key = pairKey(i, j);
  state.votes[key] = side === 'left' ? i : j;
  state.history.push(key);
  render();
}

function undo() {
  const lastKey = state.history.pop();
  if (!lastKey) return;
  delete state.votes[lastKey];
  state.mode = 'compare';
  render();
}

async function copyResults(format) {
  const results = computeResults(state.tasks, state.votes);
  const text = formatResultsText(results, format);
  try {
    await navigator.clipboard.writeText(text);
    showToast(format === 'markdown' ? 'Copied Markdown!' : 'Copied ranked list!');
  } catch {
    showToast('Copy failed — select and copy manually');
  }
}

// Event wiring
els.themeOptions.addEventListener('click', (e) => {
  const btn = e.target.closest('.theme-opt');
  if (!btn) return;
  applyTheme(btn.dataset.value);
  els.themeMenu.open = false;
});

document.addEventListener('click', (e) => {
  if (els.themeMenu.open && !els.themeMenu.contains(e.target)) {
    els.themeMenu.open = false;
  }
});

els.taskForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const value = els.taskInput.value.trim();
  if (!value) return;
  state.tasks.push(value);
  els.taskInput.value = '';
  resetVotes();
  render();
  els.taskInput.focus();
});

els.btnStart.addEventListener('click', () => {
  if (state.tasks.length < 2) return;
  state.mode = getNextPair() ? 'compare' : 'results';
  render();
});

els.btnClear.addEventListener('click', () => {
  state.tasks = [];
  resetVotes();
  state.mode = 'setup';
  render();
});

els.cardLeft.addEventListener('click', () => vote('left'));
els.cardRight.addEventListener('click', () => vote('right'));
els.btnUndo.addEventListener('click', undo);

els.btnBackSetup.addEventListener('click', () => {
  state.mode = 'setup';
  render();
});

els.btnEditAfter.addEventListener('click', () => {
  state.mode = 'setup';
  render();
});

els.btnRecompare.addEventListener('click', () => {
  resetVotes();
  state.mode = 'compare';
  render();
});

els.btnCopyPlain.addEventListener('click', () => copyResults('plain'));
els.btnCopyMd.addEventListener('click', () => copyResults('markdown'));

els.btnToggleMatrix.addEventListener('click', () => {
  state.showMatrix = !state.showMatrix;
  render();
});

document.addEventListener('keydown', (e) => {
  if (state.mode !== 'compare') return;
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;
  if (e.key === '1' || e.key === 'ArrowLeft') {
    e.preventDefault();
    vote('left');
  } else if (e.key === '2' || e.key === 'ArrowRight') {
    e.preventDefault();
    vote('right');
  } else if (e.key === 'Backspace' || (e.key.toLowerCase() === 'z' && !e.metaKey && !e.ctrlKey)) {
    e.preventDefault();
    undo();
  }
});

initTheme();
render();
