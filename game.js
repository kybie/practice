/* ===== WATER PATH — game.js ===== */

// --- Sound System (Web Audio API — no external files) ---
let audioCtx = null;
let soundEnabled = true;

function getAudioCtx() {
  if (!audioCtx) {
    try { audioCtx = new (window.AudioContext || window.webkitAudioContext)(); } catch(e) {}
  }
  return audioCtx;
}

function playSound(type) {
  if (!soundEnabled) return;
  const ctx = getAudioCtx();
  if (!ctx) return;
  // Resume context if suspended (browser autoplay policy)
  if (ctx.state === 'suspended') ctx.resume();

  try {
    if (type === 'cellSelect') {
      // Pleasant rising click — cell selected
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain); gain.connect(ctx.destination);
      osc.type = 'sine';
      osc.frequency.setValueAtTime(440, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(660, ctx.currentTime + 0.08);
      gain.gain.setValueAtTime(0.3, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.12);
      osc.start(ctx.currentTime); osc.stop(ctx.currentTime + 0.12);
    } else if (type === 'cellError') {
      // Low buzz — invalid move
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain); gain.connect(ctx.destination);
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(180, ctx.currentTime);
      osc.frequency.setValueAtTime(120, ctx.currentTime + 0.1);
      gain.gain.setValueAtTime(0.2, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.2);
      osc.start(ctx.currentTime); osc.stop(ctx.currentTime + 0.2);
    } else if (type === 'win') {
      // Ascending arpeggio — level complete!
      const notes = [523, 659, 784, 1047]; // C5, E5, G5, C6
      notes.forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.connect(gain); gain.connect(ctx.destination);
        osc.type = 'sine';
        osc.frequency.value = freq;
        const t = ctx.currentTime + i * 0.12;
        gain.gain.setValueAtTime(0, t);
        gain.gain.linearRampToValueAtTime(0.3, t + 0.05);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.4);
        osc.start(t); osc.stop(t + 0.4);
      });
    } else if (type === 'gameOver') {
      // Sad descending tones — game over
      const notes = [392, 349, 311, 261]; // G4, F4, Eb4, C4
      notes.forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.connect(gain); gain.connect(ctx.destination);
        osc.type = 'triangle';
        osc.frequency.value = freq;
        const t = ctx.currentTime + i * 0.18;
        gain.gain.setValueAtTime(0, t);
        gain.gain.linearRampToValueAtTime(0.25, t + 0.05);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.5);
        osc.start(t); osc.stop(t + 0.5);
      });
    } else if (type === 'click') {
      // Soft click — generic button press
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain); gain.connect(ctx.destination);
      osc.type = 'sine';
      osc.frequency.value = 520;
      gain.gain.setValueAtTime(0.15, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.06);
      osc.start(ctx.currentTime); osc.stop(ctx.currentTime + 0.06);
    }
  } catch(e) {}
}

function toggleSound() {
  soundEnabled = !soundEnabled;
  const btn = $('sound-toggle-btn');
  if (btn) btn.textContent = soundEnabled ? '🔊 Sound On' : '🔇 Sound Off';
}

// --- Game State ---
let gridSize = 8;
let obstacleCount = 8;
let maxWater = 15;
let villageEmoji = '🏠';

let grid = [];
let selectedPath = [];
let lives = 3;
let level = 1;
let totalPoints = 0;
let highscore = 0;
let waterUsed = 0;
let gameActive = false;
let submittedThisAttempt = false;
let pathStart = null;
let pathEnd = null;

// Country data (10 levels) with themed obstacle emojis
const levelCountries = [
  { country: 'Ethiopia', flag: '🇪🇹', emojis: ['🦁','🐘','🌾','🦒','🌿'], fact: 'In Ethiopia, 60% of the population lacks access to safe water.' },
  { country: 'Kenya', flag: '🇰🇪', emojis: ['🦓','🦬','☀️','🌾','🦛'], fact: 'In Kenya, women walk an average of 6 hours a day to collect water.' },
  { country: 'Uganda', flag: '🇺🇬', emojis: ['🦍','🐦','🌴','🦎','🌿'], fact: 'In Uganda, 21 million people lack access to safe water.' },
  { country: 'Bangladesh', flag: '🇧🇩', emojis: ['🐘','🚣','🌾','🦅','🌊'], fact: 'In Bangladesh, 21 million people drink water from contaminated sources.' },
  { country: 'Haiti', flag: '🇭🇹', emojis: ['🌴','🏖️','🥭','🌺','🦎'], fact: 'In Haiti, only 55% of the population has access to safe drinking water.' },
  { country: 'Guatemala', flag: '🇬🇹', emojis: ['🌋','🦜','🌺','🌽','🦎'], fact: 'In Guatemala, 1.7 million people lack access to safe water.' },
  { country: 'Nepal', flag: '🇳🇵', emojis: ['🏔️','🐘','🙏','🌸','🦯'], fact: 'In Nepal, 7% of the population relies on unsafe water sources.' },
  { country: 'Cambodia', flag: '🇰🇭', emojis: ['🐘','🌾','🦚','🏛️','🌿'], fact: 'In Cambodia, 25% of the population lacks clean water access.' },
  { country: 'Zimbabwe', flag: '🇿🇼', emojis: ['🦁','🐘','🌾','🦓','🌿'], fact: 'In Zimbabwe, 2.5 million people need clean water access.' },
  { country: 'DR Congo', flag: '🇨🇩', emojis: ['🦍','🌴','🦎','🐍','🌿'], fact: 'In DR Congo, only 46% have access to safe water sources.' }
];

// --- Deterministic obstacle layouts for levels 1-10 ---
// Each layout: array of [row, col] pairs that are ALWAYS obstacles
// Layouts are designed to be solvable with path from top-left to bottom-right.
const levelLayouts = [
  // Level 1: 8 obstacles, easy path
  { fixed: [[0,2],[0,4],[1,5],[2,3],[3,6],[4,1],[5,4],[6,2]], extra: 0 },
  // Level 2: 8 obstacles
  { fixed: [[0,3],[1,1],[2,5],[3,7],[4,2],[5,6],[6,0],[6,4]], extra: 0 },
  // Level 3: 9 obstacles
  { fixed: [[0,1],[1,4],[2,6],[3,2],[4,5],[5,1],[6,7],[7,3],[2,3]], extra: 0 },
  // Level 4: 9 obstacles
  { fixed: [[0,5],[1,2],[2,7],[3,1],[4,6],[5,3],[6,0],[6,5],[7,2]], extra: 0 },
  // Level 5: 10 obstacles
  { fixed: [[0,3],[0,6],[1,1],[2,4],[3,7],[4,2],[5,5],[6,0],[6,6],[7,4]], extra: 0 },
  // Level 6: 10 obstacles
  { fixed: [[0,2],[0,5],[1,7],[2,3],[3,6],[4,1],[5,4],[6,2],[6,7],[7,5]], extra: 0 },
  // Level 7: 11 obstacles
  { fixed: [[0,4],[1,1],[1,6],[2,3],[3,7],[4,2],[5,5],[6,0],[6,4],[7,6],[3,0]], extra: 0 },
  // Level 8: 11 obstacles
  { fixed: [[0,1],[0,6],[1,3],[2,5],[3,2],[4,7],[5,4],[6,1],[6,6],[7,3],[4,0]], extra: 0 },
  // Level 9: 12 obstacles
  { fixed: [[0,3],[0,5],[1,7],[2,2],[3,4],[3,6],[4,1],[5,5],[6,0],[6,3],[7,6],[5,2]], extra: 0 },
  // Level 10: 12 obstacles
  { fixed: [[0,2],[0,6],[1,4],[2,1],[2,7],[3,3],[4,5],[5,2],[5,6],[6,0],[6,4],[7,7]], extra: 0 },
];

// --- DOM Helpers ---
const $ = (id) => document.getElementById(id);
const $$ = (sel) => document.querySelectorAll(sel);

// Grid keyboard navigation state
let currentFocus = { r: 0, c: 0 };

// --- Init ---
document.addEventListener('DOMContentLoaded', () => {
  loadHighscore();
  clearGameState(); // clear any corrupted saved game
  hideGameOverModal(); // hide any leftover game-over modal
  showMainMenu();
  renderGrassBlades();
  initGame();
  $('main-menu').addEventListener('click', handleMainMenuClick);
  document.addEventListener('click', handleDocumentClick);
  // Keyboard navigation on grid
  const gridEl = $('grid');
  if (gridEl) {
    gridEl.addEventListener('keydown', handleGridKeydown);
  }
});

// --- Grid Keyboard Navigation ---
function handleGridKeydown(e) {
  const gridEl = $('grid');
  if (!gridEl) return;

  const { r, c } = currentFocus;
  let nr = r, nc = c;

  switch (e.key) {
    case 'ArrowUp':    nr = Math.max(0, r - 1); e.preventDefault(); break;
    case 'ArrowDown':  nr = Math.min(gridSize - 1, r + 1); e.preventDefault(); break;
    case 'ArrowLeft':  nc = Math.max(0, c - 1); e.preventDefault(); break;
    case 'ArrowRight': nc = Math.min(gridSize - 1, c + 1); e.preventDefault(); break;
    case 'Enter':
    case ' ':
      e.preventDefault();
      selectCellAt(nr, nc);
      return;
    default:
      return;
  }

  // Move focus
  currentFocus = { r: nr, c: nc };
  const cells = gridEl.querySelectorAll('.cell');
  const idx = nr * gridSize + nc;
  if (cells[idx]) {
    // Remove tabindex from all, set on current
    cells.forEach(cell => cell.setAttribute('tabindex', '-1'));
    cells[idx].setAttribute('tabindex', '0');
    cells[idx].focus();
  }
  gridEl.classList.add('keyboard-nav');
}

// Select a cell by grid coords (used by keyboard and click)
function selectCellAt(r, c) {
  const gridEl = $('grid');
  if (!gridEl || !gameActive || submittedThisAttempt) return;
  const cells = gridEl.querySelectorAll('.cell');
  const idx = r * gridSize + c;
  const cellEl = cells[idx];
  if (!cellEl) return;
  handleCellClick(cellEl);
}

function handleMainMenuClick(e) {
  const id = e.target.id;
  if (id === 'start-game-btn') {
    hideMainMenu();
    resetGame();
    saveGameState();
  } else if (id === 'resume-game-btn') {
    hideMainMenu();
    loadGameState();
    renderGrid();
    updateUI();
  } else if (id === 'how-to-play-close-btn') {
    $('how-to-play-box').style.display = 'none';
  } else if (id === 'important-rules-close-btn') {
    $('important-rules-box').style.display = 'none';
  }
}

function handleDocumentClick(e) {
  const gridEl = $('grid');
  if (!gridEl) return;

  // Cheat: Skip to next level
  if (e.target.id === 'cheat-level-btn') {
    e.stopPropagation();
    nextLevel();
    return;
  }
  // Cheat: Remove 1 life
  if (e.target.id === 'cheat-life-btn') {
    e.stopPropagation();
    lives = Math.max(0, lives - 1);
    updateUI();
    saveGameState();
    if (lives <= 0) setTimeout(gameOver, 300);
    return;
  }
  // Cheat: Add 1 life
  if (e.target.id === 'cheat-addlife-btn') {
    e.stopPropagation();
    lives = Math.min(3, lives + 1);
    updateUI();
    saveGameState();
    return;
  }
  // Cheat: Clear saved game
  if (e.target.id === 'cheat-clear-btn') {
    e.stopPropagation();
    clearGameState();
    level = 1;
    totalPoints = 0;
    resetGame();
    return;
  }

  // Submit button
  if (e.target.id === 'submit-btn') {
    e.stopPropagation();
    submitPath();
    return;
  }
  // Reset button
  if (e.target.id === 'reset-btn') {
    e.stopPropagation();
    resetPath();
    return;
  }
  // Next level button
  if (e.target.id === 'next-btn') {
    e.stopPropagation();
    nextLevel();
    return;
  }
  // Main menu button
  if (e.target.id === 'main-menu-btn') {
    e.stopPropagation();
    showMainMenu();
    return;
  }
  // Cell click
  if (e.target.classList.contains('cell')) {
    handleCellClick(e.target);
  }
}

// --- Main Menu ---
function showMainMenu() {
  const menu = $('main-menu');
  menu.style.display = 'flex';
  const resumeBtn = $('resume-game-btn');
  if (resumeBtn) {
    resumeBtn.style.display = localStorage.getItem('savedGame') ? 'block' : 'none';
  }
  // Hide game area so it doesn't show through the menu
  const gridEl = $('grid');
  if (gridEl) gridEl.style.display = 'none';
  const dashEl = document.querySelector('.dashboard');
  if (dashEl) dashEl.style.display = 'none';
  // Ensure any popups are hidden
  hidePopup();
  hideGameOverModal();
}

function hideMainMenu() {
  const menu = $('main-menu');
  if (menu) menu.style.display = 'none';
  // Show game area
  const gridEl = $('grid');
  if (gridEl) gridEl.style.display = 'grid';
  const dashEl = document.querySelector('.dashboard');
  if (dashEl) dashEl.style.display = 'flex';
}

// --- Game Init ---
function initGame() {
  clearGameState(); // always start fresh, no carryover
  resetGame();
}

function resetGame() {
  gameActive = true;
  selectedPath = [];
  lives = 3;
  waterUsed = 0;
  submittedThisAttempt = false;
  generateGrid();
  renderGrid();
  updateUI();
  hidePopup();
  hideGameOverModal();
}

function generateGrid() {
  grid = [];
  for (let r = 0; r < gridSize; r++) {
    grid[r] = [];
    for (let c = 0; c < gridSize; c++) {
      grid[r][c] = { type: 'empty', emoji: null };
    }
  }
  // Well at top-left
  grid[0][0] = { type: 'well', emoji: '💧' };
  // Village at bottom-right
  grid[gridSize-1][gridSize-1] = { type: 'village', emoji: villageEmoji };
  pathStart = { r: 0, c: 0 };
  pathEnd = { r: gridSize-1, c: gridSize-1 };

  // Get current country's emoji set
  const levelCountry = levelCountries[(level - 1) % levelCountries.length];

  // Place obstacles - deterministic for levels 1-10
  if (level >= 1 && level <= 10) {
    const layout = levelLayouts[level - 1];
    for (const [r, c] of layout.fixed) {
      if (r >= 0 && r < gridSize && c >= 0 && c < gridSize && grid[r][c].type === 'empty') {
        grid[r][c] = { type: 'obstacle', emoji: levelCountry.emojis[(r * gridSize + c) % levelCountry.emojis.length] };
      }
    }
  } else {
    // Random for levels beyond 10 - use generic nature emojis
    const genericEmojis = ['⛰️','🏔️','🌋','🪨','🌳','🌲'];
    let placed = 0;
    let attempts = 0;
    const maxAttempts = 500;
    const targetObstacles = obstacleCount + Math.floor(level / 3);
    while (placed < targetObstacles && attempts < maxAttempts) {
      attempts++;
      const r = Math.floor(Math.random() * gridSize);
      const c = Math.floor(Math.random() * gridSize);
      if (grid[r][c].type !== 'empty') continue;
      grid[r][c] = { type: 'obstacle', emoji: genericEmojis[Math.floor(Math.random() * genericEmojis.length)] };
      if (!hasPath(grid)) {
        grid[r][c] = { type: 'empty', emoji: null };
      } else {
        placed++;
      }
    }
  }
}

// BFS pathfinding
function hasPath(g) {
  const visited = Array.from({ length: gridSize }, () => Array(gridSize).fill(false));
  const queue = [{ r: 0, c: 0 }];
  visited[0][0] = true;

  while (queue.length > 0) {
    const { r, c } = queue.shift();
    if (r === gridSize-1 && c === gridSize-1) return true;
    const dirs = [[0,1],[0,-1],[1,0],[-1,0]];
    for (const [dr, dc] of dirs) {
      const nr = r + dr, nc = c + dc;
      if (nr >= 0 && nr < gridSize && nc >= 0 && nc < gridSize && !visited[nr][nc] && g[nr][nc].type !== 'obstacle') {
        visited[nr][nc] = true;
        queue.push({ r: nr, c: nc });
      }
    }
  }
  return false;
}

// --- Grid Rendering ---
function renderGrid() {
  const container = $('grid');
  if (!container) return;
  container.innerHTML = '';

  for (let r = 0; r < gridSize; r++) {
    // Each row is a row element
    const rowEl = document.createElement('div');
    rowEl.setAttribute('role', 'row');
    rowEl.style.display = 'contents';

    for (let c = 0; c < gridSize; c++) {
      const cell = document.createElement('div');
      cell.className = 'cell';
      cell.dataset.r = r;
      cell.dataset.c = c;
      cell.setAttribute('role', 'gridcell');
      cell.setAttribute('tabindex', (r === 0 && c === 0) ? '0' : '-1');

      const cellData = grid[r][c];
      cell.textContent = cellData.emoji || '';

      // Build accessible label
      let label = '';
      if (cellData.type === 'well') label = 'Well, start of path';
      else if (cellData.type === 'village') label = 'Village, end of path';
      else if (cellData.type === 'obstacle') label = 'Obstacle, ' + (cellData.emoji || '');
      else label = 'Empty cell, ' + (cellData.emoji || '');

      const isSelected = selectedPath.some(p => p.r === r && p.c === c);
      if (isSelected) {
        cell.classList.add('selected');
        label += '. Selected in path';
      }
      if (cellData.type === 'obstacle') {
        cell.classList.add('obstacle', 'obstacle-highlight');
        label += '. Avoid this cell';
      }

      cell.setAttribute('aria-label', label);
      if (isSelected) cell.setAttribute('aria-selected', 'true');
      else if (cellData.type !== 'obstacle') cell.setAttribute('aria-selected', 'false');

      rowEl.appendChild(cell);
    }
    container.appendChild(rowEl);
  }
}

function handleCellClick(cellEl) {
  if (!gameActive) return;
  if (submittedThisAttempt) return;

  const r = parseInt(cellEl.dataset.r);
  const c = parseInt(cellEl.dataset.c);
  const cellData = grid[r][c];

  // Can't select obstacles
  if (cellData.type === 'obstacle') {
    flashError(cellEl);
    return;
  }

  // Can't select already selected (deselect)
  const alreadyIdx = selectedPath.findIndex(p => p.r === r && p.c === c);
  if (alreadyIdx !== -1) {
    // Deselect this and all after it
    selectedPath = selectedPath.slice(0, alreadyIdx);
    waterUsed = selectedPath.length - 1;
    renderGrid();
    updateUI();
    return;
  }

  // Must be adjacent to last selected
  if (selectedPath.length > 0) {
    const last = selectedPath[selectedPath.length - 1];
    const dr = Math.abs(r - last.r);
    const dc = Math.abs(c - last.c);
    if (dr + dc !== 1) {
      flashError(cellEl);
      return;
    }
  } else {
    // First selection must be the well
    if (r !== 0 || c !== 0) {
      flashError(cellEl);
      return;
    }
  }

  waterUsed = selectedPath.length - 1;
  renderGrid();
  updateUI();
  playSound('cellSelect');
}

function flashError(cellEl) {
  cellEl.classList.add('cell-error');
  setTimeout(() => cellEl.classList.remove('cell-error'), 400);
  playSound('cellError');
}

// --- Path Reset ---
function resetPath() {
  if (selectedPath.length <= 1) return;
  lives--;
  selectedPath = [];
  waterUsed = 0;
  submittedThisAttempt = false;
  renderGrid();
  updateUI();
  saveGameState();
  if (lives <= 0) {
    setTimeout(gameOver, 300);
  }
  playSound('click');
}

// --- Submit Path ---
function submitPath() {
  if (submittedThisAttempt) return;
  if (selectedPath.length === 0) return;

  // Must end at village
  const last = selectedPath[selectedPath.length - 1];
  if (last.r !== gridSize-1 || last.c !== gridSize-1) {
    showPopup('⚠️ Path must reach the village!', 'red');
    return;
  }

  // Check water
  waterUsed = selectedPath.length - 1;
  if (waterUsed > maxWater) {
    showPopup(`⚠️ Not enough water! Used ${waterUsed}/${maxWater} drops.`, 'orange');
    return;
  }

  submittedThisAttempt = true;
  gameActive = false;

  // Calculate points
  const waterBonus = Math.max(0, (maxWater - waterUsed) * 10);
  const levelBonus = level * 50;
  const obstacleBonus = selectedPath.filter(p => grid[p.r][p.c].type === 'obstacle').length * 5;
  const points = 100 + waterBonus + levelBonus - obstacleBonus;
  totalPoints += points;

  if (totalPoints > highscore) highscore = totalPoints;
  saveHighscore();

  const country = levelCountries[(level - 1) % levelCountries.length];
  const msg = `${waterUsed}/${maxWater} drops used\n+${points} pts\n\n${country.country}: ${country.fact}`;
  showPopup(msg, 'green');

  updateUI();
  saveGameState();
  playSound('win');
}

// --- Next Level ---
function nextLevel() {
  hidePopup();
  level++;
  selectedPath = [];
  submittedThisAttempt = false;
  gameActive = true;
  waterUsed = 0;
  maxWater = Math.max(8, 15 - Math.floor(level / 3));
  obstacleCount = Math.min(15, 8 + Math.floor(level / 2));
  generateGrid();
  renderGrid();
  updateUI();
  saveGameState();
}

// --- Game Over ---
function gameOver() {
  gameActive = false;
  clearGameState();
  const best = levelCountries[(level - 1) % levelCountries.length];
  showPopup(`💀 Game Over!\n\nFinal Score: ${totalPoints} pts\nLevel Reached: ${level}\n\nThe water crisis affects every country — ${best.country} included.`, 'red');
  playSound('gameOver');
}

// --- UI Update ---
function updateUI() {
  const livesEl = $('lives');
  if (livesEl) livesEl.textContent = '💧'.repeat(lives);
  const waterEl = $('water');
  if (waterEl) waterEl.textContent = `💧 ${waterUsed} / ${maxWater}`;
  const levelEl = $('level');
  if (levelEl) levelEl.textContent = `Lvl ${level}`;
  const pointsEl = $('points');
  if (pointsEl) pointsEl.textContent = `${totalPoints} pts`;
  const highscoreEl = $('highscore');
  if (highscoreEl) highscoreEl.textContent = `Best: ${highscore}`;
}

// --- Popup ---
function showPopup(msg, color) {
  let overlay = $('popup-overlay');
  let modal = $('popup-modal');
  if (!overlay) {
    overlay = document.createElement('div');
    overlay.id = 'popup-overlay';
    overlay.className = 'popup-overlay';
    document.body.appendChild(overlay);
  }
  if (!modal) {
    modal = document.createElement('div');
    modal.id = 'popup-modal';
    modal.className = 'popup-modal';
    document.body.appendChild(modal);
  }

  let colorStyle = '#27ae60';
  if (color === 'red') colorStyle = '#e74c3c';
  if (color === 'orange') colorStyle = '#e67e22';

  modal.innerHTML = `
    <div class="popup-content" style="color:${colorStyle}">${msg.replace(/\n/g, '<br>')}</div>
    ${!gameActive && lives > 0 ? '<button class="dashboard-btn next" id="next-btn">Next Level 💧</button>' : ''}
    ${lives <= 0 ? '<button class="dashboard-btn" id="main-menu-btn" onclick="showMainMenu()">Try Again</button>' : ''}
  `;
  overlay.style.display = 'flex';
  modal.style.display = 'flex';
}

function hidePopup() {
  const overlay = $('popup-overlay');
  const modal = $('popup-modal');
  if (overlay) overlay.style.display = 'none';
  if (modal) modal.style.display = 'none';
}

function hideGameOverModal() {
  const modal = $('gameover-modal');
  if (modal) modal.style.display = 'none';
}

// --- Grass Blades ---
function renderGrassBlades() {
  const container = $('grass-blades');
  if (!container) return;
  container.innerHTML = '';
  for (let i = 1; i <= 8; i++) {
    const blade = document.createElement('div');
    blade.className = `blade b${i}`;
    blade.style.left = `${(i * 12) - 5}%`;
    container.appendChild(blade);
  }
}

// --- Save / Load ---
function saveGameState() {
  const state = {
    grid, selectedPath, lives, level, totalPoints,
    waterUsed, maxWater, obstacleCount, gameActive, submittedThisAttempt
  };
  localStorage.setItem('savedGame', JSON.stringify(state));
}

function loadGameState() {
  try {
    const state = JSON.parse(localStorage.getItem('savedGame'));
    if (!state || state.lives <= 0) {
      clearGameState();
      return;
    }
    grid = state.grid;
    selectedPath = state.selectedPath || [];
    lives = state.lives;
    level = state.level;
    totalPoints = state.totalPoints;
    waterUsed = state.waterUsed;
    maxWater = state.maxWater;
    obstacleCount = state.obstacleCount;
    gameActive = state.gameActive;
    submittedThisAttempt = state.submittedThisAttempt;
  } catch(e) {
    clearGameState();
  }
}

function clearGameState() {
  localStorage.removeItem('savedGame');
}

function saveHighscore() {
  localStorage.setItem('waterPathHighscore', highscore);
}

function loadHighscore() {
  try {
    const saved = localStorage.getItem('waterPathHighscore');
    if (saved) highscore = parseInt(saved);
  } catch(e) {}
}