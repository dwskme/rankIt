import { pairKey, generatePairs, parseBulkTasks, computeResults, formatResultsText } from './rank.js';

const CONSENT_KEY = 'rankit_consent_v1';
const STORAGE_KEY = 'rankit_workspace_v2';
const THEME_KEY = 'rankit_theme_v2';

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

const CRITERIA_PROMPTS = {
  first: 'Which should you do first?',
  impact: 'Which has the highest impact?',
  urgent: 'Which is more urgent?',
  quickwin: 'Which is the quicker win?',
};

const VALID_THEMES = new Set(Object.keys(THEME_LABELS));
const $ = (id) => document.getElementById(id);

const els = {
  layout: document.querySelector('.layout'),
  themeMenu: $('theme-menu'),
  themeLabel: $('theme-label'),
  themeOptions: $('theme-options'),
  privacyBar: $('privacy-bar'),
  btnPrivacyAccept: $('btn-privacy-accept'),
  btnPrivacyDecline: $('btn-privacy-decline'),
  listsBar: $('lists-bar'),
  listsPills: $('lists-pills'),
  btnNewList: $('btn-new-list'),
  storageStatus: $('storage-status'),
  viewSetup: $('view-setup'),
  viewCompare: $('view-compare'),
  viewResults: $('view-results'),
  taskForm: $('task-form'),
  taskInput: $('task-input'),
  btnToggleBulk: $('btn-toggle-bulk'),
  bulkBox: $('bulk-box'),
  bulkInput: $('bulk-input'),
  btnBulkAdd: $('btn-bulk-add'),
  btnBulkCancel: $('btn-bulk-cancel'),
  criteriaPills: $('criteria-pills'),
  customPromptInput: $('custom-prompt-input'),
  taskWarning: $('task-warning'),
  taskList: $('task-list'),
  emptyState: $('empty-state'),
  btnStart: $('btn-start'),
  btnClear: $('btn-clear'),
  progressLabel: $('progress-label'),
  progressPct: $('progress-pct'),
  progressFill: $('progress-fill'),
  progressTrack: document.querySelector('.progress-track'),
  roundBadge: $('round-badge'),
  promptLabel: $('prompt-label'),
  cardLeft: $('card-left'),
  cardRight: $('card-right'),
  textLeft: $('text-left'),
  textRight: $('text-right'),
  btnUndo: $('btn-undo'),
  btnBackSetup: $('btn-back-setup'),
  focusSpotlight: $('focus-spotlight'),
  spotlightTask: $('spotlight-task'),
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

function createList(name = 'Today') {
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name,
    tasks: [],
    mode: 'setup',      // 'setup' | 'compare' | 'results'
    rankMode: 'quick',  // 'quick' | 'dual' (Impact + Urgency)
    criterion: 'first',
    customPrompt: '',
    votes: {},          // primary votes (or Impact in dual mode)
    urgencyVotes: {},   // secondary votes (Urgency in dual mode)
    history: [],        // [{ axis: 'primary'|'urgency', key: 'i-j' }]
    done: [],           // array of completed task indices
  };
}

function defaultWorkspace() {
  const first = createList('Today');
  return {
    activeId: first.id,
    lists: [first],
    showMatrix: true,
  };
}

// Privacy state: 'accepted' | 'declined' | null (not chosen yet)
let consent = null;
try {
  const storedConsent = localStorage.getItem(CONSENT_KEY);
  if (storedConsent === 'accepted') consent = 'accepted';
} catch {
  consent = 'declined';
}

let workspace = loadWorkspace();
let toastTimer = null;

function loadWorkspace() {
  if (consent !== 'accepted') return defaultWorkspace();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultWorkspace();
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed.lists) || parsed.lists.length === 0) return defaultWorkspace();
    return { ...defaultWorkspace(), ...parsed };
  } catch {
    return defaultWorkspace();
  }
}

function saveWorkspace() {
  if (consent !== 'accepted') return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(workspace));
  } catch {
    // shortcut: ignore storage quota errors
  }
}

function activeList() {
  return workspace.lists.find((l) => l.id === workspace.activeId) || workspace.lists[0];
}

function initTheme() {
  let saved = null;
  if (consent === 'accepted') {
    try { saved = localStorage.getItem(THEME_KEY); } catch {}
  }
  applyTheme(saved && VALID_THEMES.has(saved) ? saved : 'neobrutal', false);
}

function applyTheme(theme, persist = true) {
  const safeTheme = VALID_THEMES.has(theme) ? theme : 'neobrutal';
  document.documentElement.setAttribute('data-theme', safeTheme);
  els.themeLabel.textContent = THEME_LABELS[safeTheme];
  els.themeOptions.querySelectorAll('.theme-opt').forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.value === safeTheme);
  });
  if (persist && consent === 'accepted') {
    try { localStorage.setItem(THEME_KEY, safeTheme); } catch {}
  }
}

function showToast(msg) {
  els.toast.textContent = msg;
  els.toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => els.toast.classList.remove('show'), 2000);
}

function resetVotes(list) {
  list.votes = {};
  list.urgencyVotes = {};
  list.history = [];
  list.done = [];
}

function getNextMatch(list) {
  const pairs = generatePairs(list.tasks.length);
  for (const [i, j] of pairs) {
    if (list.votes[pairKey(i, j)] === undefined) return { axis: 'primary', pair: [i, j] };
  }
  if (list.rankMode === 'dual') {
    for (const [i, j] of pairs) {
      if (list.urgencyVotes[pairKey(i, j)] === undefined) return { axis: 'urgency', pair: [i, j] };
    }
  }
  return null;
}

function totalMatchupsFor(list) {
  const n = list.tasks.length;
  const base = (n * (n - 1)) / 2;
  return list.rankMode === 'dual' ? base * 2 : base;
}

function render() {
  const list = activeList();
  const count = list.tasks.length;
  const totalPairs = totalMatchupsFor(list);

  if (count < 2 && list.mode !== 'setup') list.mode = 'setup';

  renderPrivacyAndLists(list);

  els.viewSetup.classList.toggle('hidden', list.mode !== 'setup');
  els.viewCompare.classList.toggle('hidden', list.mode !== 'compare');
  els.viewResults.classList.toggle('hidden', list.mode !== 'results');

  renderSetup(list, count, totalPairs);
  if (list.mode === 'compare') renderCompare(list, totalPairs);
  if (list.mode === 'results') renderResults(list, totalPairs);
  renderTriangle(list, count);

  saveWorkspace();
}

function renderPrivacyAndLists(current) {
  els.privacyBar.classList.toggle('hidden', consent !== null);
  els.listsBar.classList.toggle('hidden', consent !== 'accepted');

  if (consent === 'accepted') {
    els.listsPills.innerHTML = '';
    workspace.lists.forEach((l) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `list-pill${l.id === current.id ? ' is-active' : ''}`;
      btn.textContent = l.name;
      btn.addEventListener('click', () => {
        workspace.activeId = l.id;
        render();
      });

      if (workspace.lists.length > 1) {
        const del = document.createElement('span');
        del.className = 'list-del';
        del.textContent = '✕';
        del.title = `Delete ${l.name}`;
        del.addEventListener('click', (e) => {
          e.stopPropagation();
          workspace.lists = workspace.lists.filter((item) => item.id !== l.id);
          if (workspace.activeId === l.id) workspace.activeId = workspace.lists[0].id;
          render();
        });
        btn.appendChild(del);
      }
      els.listsPills.appendChild(btn);
    });
    els.storageStatus.innerHTML = 'Saved locally in your browser · <button type="button" class="footer-link" id="btn-disable-save">Switch to session only</button>';
    $('btn-disable-save')?.addEventListener('click', () => {
      consent = 'declined';
      try {
        localStorage.removeItem(CONSENT_KEY);
        localStorage.removeItem(STORAGE_KEY);
        localStorage.removeItem(THEME_KEY);
      } catch {}
      workspace.lists = [activeList()];
      workspace.activeId = workspace.lists[0].id;
      showToast('Switched to session-only mode');
      render();
    });
  } else {
    els.storageStatus.innerHTML = 'Session-only mode (nothing saved) · <button type="button" class="footer-link" id="btn-enable-save">Save lists locally</button>';
    $('btn-enable-save')?.addEventListener('click', () => {
      consent = 'accepted';
      try { localStorage.setItem(CONSENT_KEY, 'accepted'); } catch {}
      saveWorkspace();
      showToast('Local saving enabled!');
      render();
    });
  }
}

function renderSetup(list, count, totalPairs) {
  document.querySelectorAll('.mode-btn').forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.mode === list.rankMode);
  });

  els.criteriaPills.classList.toggle('hidden', list.rankMode === 'dual');
  els.criteriaPills.querySelectorAll('.pill').forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.crit === list.criterion);
  });
  els.customPromptInput.classList.toggle('hidden', list.rankMode === 'dual' || list.criterion !== 'custom');
  if (els.customPromptInput.value !== list.customPrompt) {
    els.customPromptInput.value = list.customPrompt;
  }

  els.taskList.innerHTML = '';
  list.tasks.forEach((task, i) => {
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
      list.tasks.splice(i, 1);
      resetVotes(list);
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
    els.taskWarning.textContent = `${count} tasks = ${totalPairs} matchups. You can rank them all, or trim to ≤10 for a faster session.`;
    els.taskWarning.classList.remove('hidden');
  } else {
    els.taskWarning.classList.add('hidden');
  }
}

function renderCompare(list, totalPairs) {
  const next = getNextMatch(list);
  if (!next) {
    list.mode = 'results';
    render();
    return;
  }

  const done = list.history.length;
  const pct = totalPairs ? Math.round((done / totalPairs) * 100) : 0;
  els.progressLabel.textContent = `Matchup ${done + 1} of ${totalPairs}`;
  els.progressPct.textContent = `${pct}%`;
  els.progressFill.style.width = `${pct}%`;
  els.progressTrack.setAttribute('aria-valuenow', String(pct));

  if (list.rankMode === 'dual') {
    els.roundBadge.classList.remove('hidden');
    els.roundBadge.textContent = next.axis === 'primary' ? 'Round 1 of 2 · Impact' : 'Round 2 of 2 · Urgency';
    els.promptLabel.textContent = next.axis === 'primary' ? 'Which has the higher impact?' : 'Which is more urgent?';
  } else {
    els.roundBadge.classList.add('hidden');
    els.promptLabel.textContent =
      list.criterion === 'custom' && list.customPrompt.trim()
        ? list.customPrompt.trim()
        : CRITERIA_PROMPTS[list.criterion] || CRITERIA_PROMPTS.first;
  }

  const [i, j] = next.pair;
  els.textLeft.textContent = list.tasks[i];
  els.textRight.textContent = list.tasks[j];
  els.btnUndo.disabled = list.history.length === 0;
}

function renderResults(list, totalPairs) {
  const secondary = list.rankMode === 'dual' ? list.urgencyVotes : null;
  const results = computeResults(list.tasks, list.votes, secondary);
  const doneSet = new Set(list.done || []);

  const nextUp = results.find((r) => !doneSet.has(r.index));
  els.spotlightTask.textContent = nextUp ? nextUp.task : 'All tasks completed!';
  els.resultsSummary.textContent = `${doneSet.size}/${results.length} done · ${totalPairs} matchups`;
  els.resultsList.innerHTML = '';

  results.forEach((item) => {
    const isDone = doneSet.has(item.index);
    const li = document.createElement('li');
    li.className = `result-row${item.rank === 1 && !isDone ? ' is-top' : ''}${isDone ? ' is-done' : ''}`;

    const check = document.createElement('input');
    check.type = 'checkbox';
    check.className = 'result-check';
    check.checked = isDone;
    check.setAttribute('aria-label', `Mark ${item.task} done`);
    check.addEventListener('change', () => {
      if (check.checked) doneSet.add(item.index);
      else doneSet.delete(item.index);
      list.done = [...doneSet];
      render();
    });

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
    score.textContent =
      item.urgencyWins !== null
        ? `${item.wins}W (${item.impactWins}I·${item.urgencyWins}U)`
        : `${item.wins} ${item.wins === 1 ? 'win' : 'wins'}`;

    li.append(check, rank, task, score);
    els.resultsList.appendChild(li);
  });
}

function renderTriangle(list, count) {
  const visible = count >= 2;
  els.matrixSection.classList.toggle('hidden', !visible);
  els.layout.classList.toggle('has-matrix', visible);
  if (!visible) return;

  els.matrixBody.classList.toggle('hidden', !workspace.showMatrix);
  els.btnToggleMatrix.textContent = workspace.showMatrix ? 'Hide' : 'Show';
  els.btnToggleMatrix.setAttribute('aria-expanded', String(workspace.showMatrix));
  if (!workspace.showMatrix) return;

  const nextMatch = list.mode === 'compare' ? getNextMatch(list) : null;
  const activeVotes = nextMatch && nextMatch.axis === 'urgency' ? list.urgencyVotes : list.votes;
  const wins = list.tasks.map(() => 0);

  const countMap = (map) => {
    for (const [key, winner] of Object.entries(map || {})) {
      const [a, b] = key.split('-').map(Number);
      if (winner === a || winner === b) wins[winner] += 1;
    }
  };
  countMap(list.votes);
  if (list.rankMode === 'dual') countMap(list.urgencyVotes);

  els.triangleGrid.style.gridTemplateColumns = `repeat(${count}, minmax(78px, 1fr))`;
  const frag = document.createDocumentFragment();

  for (let r = 0; r < count; r++) {
    for (let c = 0; c <= r; c++) {
      const cell = document.createElement('div');
      cell.style.gridRow = String(r + 1);
      cell.style.gridColumn = String(c + 1);

      if (r === c) {
        cell.className = 'tri-cell tri-diag';
        cell.title = `${list.tasks[r]} — ${wins[r]} ${wins[r] === 1 ? 'win' : 'wins'}`;

        const label = document.createElement('span');
        label.className = 'tri-diag-label';
        label.textContent = list.tasks[r];

        const score = document.createElement('span');
        score.className = 'tri-diag-wins';
        score.textContent = String(wins[r]);

        cell.append(label, score);
      } else {
        const key = pairKey(c, r);
        const winner = activeVotes[key];
        const isActive = nextMatch && nextMatch.pair[0] === c && nextMatch.pair[1] === r;

        cell.className = 'tri-cell tri-match';
        cell.title = `${list.tasks[c]} vs ${list.tasks[r]}`;

        if (isActive) {
          cell.classList.add('tri-active');
          const vs = document.createElement('span');
          vs.textContent = 'VS';
          cell.append(vs);
        } else if (winner !== undefined) {
          cell.classList.add('tri-voted');
          const name = document.createElement('span');
          name.className = 'tri-winner-name';
          name.textContent = list.tasks[winner];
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
  const list = activeList();
  const next = getNextMatch(list);
  if (!next) return;
  const [i, j] = next.pair;
  const key = pairKey(i, j);
  const winner = side === 'left' ? i : j;
  if (next.axis === 'urgency') list.urgencyVotes[key] = winner;
  else list.votes[key] = winner;
  list.history.push({ axis: next.axis, key });
  render();
}

function undo() {
  const list = activeList();
  const last = list.history.pop();
  if (!last) return;
  if (last.axis === 'urgency') delete list.urgencyVotes[last.key];
  else delete list.votes[last.key];
  list.mode = 'compare';
  render();
}

async function copyResults(format) {
  const list = activeList();
  const secondary = list.rankMode === 'dual' ? list.urgencyVotes : null;
  const results = computeResults(list.tasks, list.votes, secondary);
  const text = formatResultsText(results, format, new Set(list.done || []));
  try {
    await navigator.clipboard.writeText(text);
    showToast(format === 'markdown' ? 'Copied Markdown!' : 'Copied checklist!');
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

els.btnPrivacyAccept.addEventListener('click', () => {
  consent = 'accepted';
  try { localStorage.setItem(CONSENT_KEY, 'accepted'); } catch {}
  saveWorkspace();
  showToast('Lists will save locally on this device');
  render();
});

els.btnPrivacyDecline.addEventListener('click', () => {
  consent = 'declined';
  showToast('Session-only mode active');
  render();
});

els.btnNewList.addEventListener('click', () => {
  const name = prompt('New list name (e.g. Work, Weekend):');
  if (!name || !name.trim()) return;
  const created = createList(name.trim().slice(0, 24));
  workspace.lists.push(created);
  workspace.activeId = created.id;
  render();
});

els.taskForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const value = els.taskInput.value.trim();
  if (!value) return;
  const list = activeList();
  list.tasks.push(value);
  els.taskInput.value = '';
  resetVotes(list);
  render();
  els.taskInput.focus();
});

els.btnToggleBulk.addEventListener('click', () => {
  els.bulkBox.classList.toggle('hidden');
  if (!els.bulkBox.classList.contains('hidden')) els.bulkInput.focus();
});

els.btnBulkCancel.addEventListener('click', () => {
  els.bulkBox.classList.add('hidden');
  els.bulkInput.value = '';
});

els.btnBulkAdd.addEventListener('click', () => {
  const parsed = parseBulkTasks(els.bulkInput.value);
  if (!parsed.length) return;
  const list = activeList();
  list.tasks.push(...parsed);
  resetVotes(list);
  els.bulkInput.value = '';
  els.bulkBox.classList.add('hidden');
  showToast(`Added ${parsed.length} ${parsed.length === 1 ? 'task' : 'tasks'}`);
  render();
});

document.querySelectorAll('.mode-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    const list = activeList();
    if (list.rankMode === btn.dataset.mode) return;
    list.rankMode = btn.dataset.mode;
    resetVotes(list);
    render();
  });
});

els.criteriaPills.addEventListener('click', (e) => {
  const pill = e.target.closest('.pill');
  if (!pill) return;
  const list = activeList();
  list.criterion = pill.dataset.crit;
  render();
  if (list.criterion === 'custom') els.customPromptInput.focus();
});

els.customPromptInput.addEventListener('input', (e) => {
  activeList().customPrompt = e.target.value;
  saveWorkspace();
});

els.btnStart.addEventListener('click', () => {
  const list = activeList();
  if (list.tasks.length < 2) return;
  list.mode = getNextMatch(list) ? 'compare' : 'results';
  render();
});

els.btnClear.addEventListener('click', () => {
  const list = activeList();
  list.tasks = [];
  resetVotes(list);
  list.mode = 'setup';
  render();
});

els.cardLeft.addEventListener('click', () => vote('left'));
els.cardRight.addEventListener('click', () => vote('right'));
els.btnUndo.addEventListener('click', undo);

els.btnBackSetup.addEventListener('click', () => {
  activeList().mode = 'setup';
  render();
});

els.btnEditAfter.addEventListener('click', () => {
  activeList().mode = 'setup';
  render();
});

els.btnRecompare.addEventListener('click', () => {
  const list = activeList();
  resetVotes(list);
  list.mode = 'compare';
  render();
});

els.btnCopyPlain.addEventListener('click', () => copyResults('plain'));
els.btnCopyMd.addEventListener('click', () => copyResults('markdown'));

els.btnToggleMatrix.addEventListener('click', () => {
  workspace.showMatrix = !workspace.showMatrix;
  render();
});

document.addEventListener('keydown', (e) => {
  const list = activeList();
  if (list.mode !== 'compare') return;
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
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
