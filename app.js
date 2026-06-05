(function () {
  'use strict';

  const SUPPORTED_LOCALES = ['ru', 'en'];
  const DEFAULT_LOCALE = 'en';
  /** Set to 0 to skip fake delay; replace with real preload tasks in `tasks`. */
  const LOADING_EMULATE_MS = 3000;

  const STORAGE_KEY = 'equi_best_score';
  const GAME_DURATION = 60;
  const GRID_COLS = 4;
  const GRID_ROWS = 4;
  const GRID_SIZE = 16;
  const PAIRS_PER_ROUND = 3;

  function detectLocale() {
    const params = new URLSearchParams(window.location.search);
    const fromQuery = params.get('lang');
    if (fromQuery) {
      const base = fromQuery.toLowerCase().split('-')[0];
      if (SUPPORTED_LOCALES.includes(base)) return base;
    }
    const candidates = navigator.languages && navigator.languages.length
      ? navigator.languages
      : [navigator.language];
    for (let i = 0; i < candidates.length; i++) {
      const tag = candidates[i];
      if (!tag) continue;
      const lower = tag.toLowerCase();
      const base = lower.split('-')[0];
      if (SUPPORTED_LOCALES.includes(lower)) return lower;
      if (SUPPORTED_LOCALES.includes(base)) return base;
    }
    return DEFAULT_LOCALE;
  }

  function resolveMessages(locale) {
    const bundle = window.TMA_I18N;
    if (!bundle || typeof bundle !== 'object') {
      console.error('Missing window.TMA_I18N — load locales/messages.js before this script.');
      return {};
    }
    const chosen = bundle[locale] || bundle[DEFAULT_LOCALE];
    if (chosen && typeof chosen === 'object') return chosen;
    return bundle[DEFAULT_LOCALE] && typeof bundle[DEFAULT_LOCALE] === 'object'
      ? bundle[DEFAULT_LOCALE]
      : {};
  }

  let messages = {};

  function t(key) {
    const parts = key.split('.');
    let cur = messages;
    for (let i = 0; i < parts.length; i++) {
      if (cur == null || typeof cur !== 'object') return key;
      cur = cur[parts[i]];
    }
    if (typeof cur === 'string' || typeof cur === 'number') return String(cur);
    return key;
  }

  const activeLocale = detectLocale();
  messages = resolveMessages(activeLocale);
  document.documentElement.lang = activeLocale === 'ru' ? 'ru' : 'en';

  const EQUIVALENCE_GROUPS = [
    ['0.75', '$0.75', '3/4', '¾', '750 мл', '75%'],
    ['0.5', '$0.50', '1/2', '½', '50%', '500 мл'],
    ['0.25', '$0.25', '1/4', '¼', '25%', '250 мл'],
    ['1', '100%', '1.0', '1:1', '1000 мл'],
    ['0.33', '1/3', '⅓', '≈33%', '33.3%'],
    ['0.67', '2/3', '⅔', '≈67%', '66.7%'],
    ['0.2', '1/5', '20%', '2/10'],
    ['0.4', '2/5', '40%', '4/10'],
    ['0.6', '3/5', '60%', '6/10'],
    ['0.8', '4/5', '80%', '8/10'],
    ['0.1', '10%', '1/10', '10‰'],
    ['0.125', '1/8', '12.5%'],
    ['0.375', '3/8', '37.5%'],
    ['0.625', '5/8', '62.5%'],
    ['0.875', '7/8', '87.5%'],
    ['1.5', '3/2', '150%', '1½'],
    ['2', '200%', '2.0', '2:1'],
    ['0.05', '5%', '1/20', '5‰'],
    ['0.75 л', '3/4 л', '750 мл'],
    ['0.5 л', '500 мл', '1/2 л', '½ л'],
    ['0.25 л', '250 мл', '1/4 л', '¼ л'],
    ['1 кг', '1000 г'],
    ['0.5 кг', '500 г', '500г', '½ кг'],
    ['15 мин', '¼ ч', '0.25 ч', '900 с'],
    ['30 мин', '½ ч', '0.5 ч', 'полчаса'],
    ['45 мин', '3/4 ч', '0.75 ч', '¾ ч'],
    ['90°', 'π/2', 'прямой угол', '1/4 оборота'],
    ['180°', 'π', '½ оборота', 'развёрнутый'],
    ['360°', '2π', 'полный оборот', '1 оборот'],
    ['1 м', '100 см', '1000 мм'],
    ['1 км', '1000 м', '100000 см'],
    ['1 см', '10 мм', '0.01 м'],
    ['1 м²', '10000 см²', '100 дм²'],
    ['1 дм²', '100 см²', '0.01 м²'],
    ['€1', '1 евро', '100 центов'],
    ['$1', '1 доллар', '100 центов'],
    ['1 руб', '100 коп', '1₽'],
    ['2:1', '200%', 'в 2 раза'],
    ['1:2', '50%', 'половина'],
    ['0.01', '1%', '1/100', '1¢'],
    ['0.02', '2%', '1/50'],
    ['0.12', '12%', '12/100'],
    ['0.15', '15%', '3/20'],
    ['0.35', '35%', '7/20'],
    ['0.45', '45%', '9/20'],
    ['0.55', '55%', '11/20'],
    ['0.65', '65%', '13/20'],
    ['0.85', '85%', '17/20'],
    ['0.95', '95%', '19/20'],
  ];

  let state = {
    score: 0,
    timeLeft: GAME_DURATION,
    selected: [],
    openPositions: [],
    cells: [],
    correctPairsThisRound: 0,
    timerId: null,
  };

  const $ = (id) => document.getElementById(id);
  const screenStart = $('screen-start');
  const screenGame = $('screen-game');
  const screenFinish = $('screen-finish');
  const hexGrid = $('hex-grid');
  const timerEl = $('timer');
  const scoreCountEl = $('score-count');
  const gameScoreLabelEl = $('game-score-label');
  const errorToast = $('error-toast');
  const finishScoreEl = $('finish-score');
  const btnStart = $('btn-start');
  const btnRepeat = $('btn-repeat');

  function applyStaticCopy() {
    document.title = t('meta.title');
    $('start-title').textContent = t('start.title');
    $('start-desc').textContent = t('start.description');
    btnStart.textContent = t('start.buttonStart');
    gameScoreLabelEl.textContent = t('game.scoreLabel');
    errorToast.textContent = t('game.errorToast');
    hexGrid.setAttribute('aria-label', t('game.gridAriaLabel'));
    $('finish-title').textContent = t('finish.title');
    $('finish-score-label').textContent = t('finish.scoreLabel');
    btnRepeat.textContent = t('finish.buttonEndTraining');
  }

  function getBestScore() {
    try {
      return parseInt(localStorage.getItem(STORAGE_KEY) || '0', 10);
    } catch (_) {
      return 0;
    }
  }

  function setBestScore(n) {
    try {
      localStorage.setItem(STORAGE_KEY, String(n));
    } catch (_) {}
  }

  function showScreen(screen) {
    [screenStart, screenGame, screenFinish].forEach((el) => el.classList.remove('active'));
    screen.classList.add('active');
    document.body.classList.toggle('finish-active', screen === screenFinish);
  }

  function shuffle(arr) {
    const a = [...arr];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  /** Индексы элементов группы с уникальным текстом (без дублей вроде «100 см» / «100 см»). */
  function getUniqueValueIndices(group) {
    const seen = new Set();
    const indices = [];
    for (let i = 0; i < group.length; i++) {
      const value = group[i];
      if (seen.has(value)) continue;
      seen.add(value);
      indices.push(i);
    }
    return indices;
  }

  function pickTwoDistinctIndices(group, usedValues) {
    const available = getUniqueValueIndices(group).filter((i) => !usedValues.has(group[i]));
    if (available.length < 2) return null;
    const shuffled = shuffle(available);
    return [shuffled[0], shuffled[1]];
  }

  function buildRound() {
    const pairCount = PAIRS_PER_ROUND;
    const openCount = pairCount * 2;

    const positions = shuffle(Array.from({ length: GRID_SIZE }, (_, i) => i)).slice(0, openCount);

    const eligibleGroups = EQUIVALENCE_GROUPS.filter((g) => getUniqueValueIndices(g).length >= 2);
    const roundGroups = shuffle(eligibleGroups).slice(0, pairCount);
    if (roundGroups.length < pairCount) return buildRound();

    const cells = [];
    const usedValues = new Set();

    for (let p = 0; p < pairCount; p++) {
      const group = roundGroups[p];
      const two = pickTwoDistinctIndices(group, usedValues);
      if (!two) return buildRound();

      const valueA = group[two[0]];
      const valueB = group[two[1]];
      usedValues.add(valueA);
      usedValues.add(valueB);

      const groupId = group.join('|');
      cells.push({ value: valueA, groupId });
      cells.push({ value: valueB, groupId });
    }

    return { positions, cells: shuffle(cells), correctPairsCount: pairCount };
  }

  function renderHexField() {
    hexGrid.innerHTML = '';
    hexGrid.className = 'hex-field';
    hexGrid.style.setProperty('--grid-cols', String(GRID_COLS));
    hexGrid.style.setProperty('--grid-rows', String(GRID_ROWS));

    const positionToCell = {};
    state.openPositions.forEach((gridIdx, i) => {
      positionToCell[gridIdx] = i;
    });

    for (let gridIndex = 0; gridIndex < GRID_SIZE; gridIndex++) {
      const cellEl = document.createElement('div');
      cellEl.className = 'hex-cell';
      cellEl.dataset.gridIndex = String(gridIndex);

      const cellIndex = positionToCell[gridIndex];
      if (cellIndex !== undefined) {
        const data = state.cells[cellIndex];
        cellEl.classList.add('open');
        cellEl.textContent = data.value;
        cellEl.dataset.cellIndex = String(cellIndex);
        cellEl.dataset.groupId = data.groupId;
        cellEl.addEventListener('click', () => onHexClick(cellIndex));
      }

      hexGrid.appendChild(cellEl);
    }
  }

  function onHexClick(cellIndex) {
    const data = state.cells[cellIndex];
    if (!data || data.matched) return;

    const el = hexGrid.querySelector(`[data-cell-index="${cellIndex}"]`);
    if (!el || el.classList.contains('matched')) return;

    if (state.selected.length === 2) return;

    if (state.selected.indexOf(cellIndex) >= 0) {
      state.selected = state.selected.filter((i) => i !== cellIndex);
      el.classList.remove('selected');
      return;
    }

    state.selected.push(cellIndex);
    el.classList.add('selected');

    if (state.selected.length === 2) {
      const [a, b] = state.selected;
      const cellA = state.cells[a];
      const cellB = state.cells[b];
      if (cellA.groupId === cellB.groupId) {
        state.score++;
        if (scoreCountEl) scoreCountEl.textContent = state.score;
        state.cells[a].matched = true;
        state.cells[b].matched = true;
        state.selected = [];
        const matchedCount = state.cells.filter((c) => c.matched).length;
        const isLastPair = matchedCount === state.correctPairsThisRound * 2;

        if (isLastPair) {
          playRoundComplete();
        } else {
          hexGrid.querySelector(`[data-cell-index="${a}"]`)?.classList.add('matched');
          hexGrid.querySelector(`[data-cell-index="${b}"]`)?.classList.add('matched');
        }
      } else {
        errorToast?.classList.add('visible');
        const elA = hexGrid.querySelector(`[data-cell-index="${a}"]`);
        const elB = hexGrid.querySelector(`[data-cell-index="${b}"]`);
        elA?.classList.add('error');
        elB?.classList.add('error');
        setTimeout(() => {
          errorToast?.classList.remove('visible');
          elA?.classList.remove('selected', 'error');
          elB?.classList.remove('selected', 'error');
          state.selected = [];
        }, 800);
      }
    }
  }

  const ROUND_COMPLETE_MS = 800;

  function playRoundComplete() {
    hexGrid.querySelectorAll('.hex-cell.selected').forEach((el) => el.classList.remove('selected'));
    hexGrid.classList.add('round-complete');
    setTimeout(() => nextRound(), ROUND_COMPLETE_MS);
  }

  function nextRound() {
    hexGrid.classList.remove('round-complete');
    const round = buildRound();
    state.openPositions = round.positions;
    state.cells = round.cells;
    state.correctPairsThisRound = round.correctPairsCount;
    state.selected = [];
    renderHexField();
  }

  function tick() {
    state.timeLeft--;
    if (timerEl) {
      timerEl.textContent = state.timeLeft;
      timerEl.classList.remove('warning', 'danger');
      if (state.timeLeft <= 10) timerEl.classList.add('danger');
      else if (state.timeLeft <= 20) timerEl.classList.add('warning');
    }
    if (state.timeLeft <= 0) {
      clearInterval(state.timerId);
      state.timerId = null;
      endGame();
    }
  }

  function startGame() {
    state.score = 0;
    state.timeLeft = GAME_DURATION;
    state.selected = [];
    const round = buildRound();
    state.openPositions = round.positions;
    state.cells = round.cells;
    state.correctPairsThisRound = round.correctPairsCount;
    if (state.timerId) clearInterval(state.timerId);

    if (scoreCountEl) scoreCountEl.textContent = '0';
    if (timerEl) {
      timerEl.textContent = '60';
      timerEl.classList.remove('warning', 'danger');
    }
    renderHexField();
    state.timerId = setInterval(tick, 1000);
    showScreen(screenGame);
  }

  function endGame() {
    const best = getBestScore();
    if (state.score > best) setBestScore(state.score);
    if (finishScoreEl) finishScoreEl.textContent = state.score;
    showScreen(screenFinish);
  }

  applyStaticCopy();

  btnStart?.addEventListener('click', startGame);
  btnRepeat?.addEventListener('click', () => { showScreen(screenStart); });

  if (typeof window.Telegram?.WebApp !== 'undefined') {
    const tg = window.Telegram.WebApp;
    tg.ready();
    tg.expand();
    tg.enableClosingConfirmation();
  }

  window.TMA_LOADING.run({
    title: t('meta.title'),
    status: t('loading.status'),
    icon: '✦',
    emulateMs: LOADING_EMULATE_MS,
    onReady: function () {
      showScreen(screenStart);
    },
  });
})();
