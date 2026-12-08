import { sound } from './audio.js';
import {
  BASE_MASK,
  DIR,
  computeFlow,
  generateLevel,
  getLevelConfig,
} from './levels.js';

const STORAGE_KEY = 'neon_pipe_flow_save_v1';
const TOTAL_LEVELS = 30;
const WINNERS_RTDB_URL = 'https://tapzone-arcade-default-rtdb.asia-southeast1.firebasedatabase.app/winners.json';
const _reportedWinKeys = new Set();
function getPlayerDisplayName() {
  try {
    const q = new URLSearchParams(window.location.search).get('uname');
    if (q && q.trim()) {
      const clean = q.trim().slice(0, 24);
      try { localStorage.setItem('tz_verified_name', clean); } catch (_) {}
      return clean;
    }
  } catch (_) {}
  try {
    const tgFirst = window.Telegram?.WebApp?.initDataUnsafe?.user?.first_name;
    if (tgFirst && String(tgFirst).trim()) return String(tgFirst).trim().slice(0, 24);
  } catch (_) {}
  try {
    const lsName = localStorage.getItem('tz_verified_name');
    if (lsName && lsName.trim() && lsName.trim() !== 'Explorer') return lsName.trim().slice(0, 24);
  } catch (_) {}
  return 'Player';
}
function getPlayerUid() {
  try {
    const tgId = window.Telegram?.WebApp?.initDataUnsafe?.user?.id;
    if (tgId) return String(tgId);
    const q = new URLSearchParams(window.location.search).get('uid');
    if (q && q.trim() && q.trim() !== 'guest_browser') {
      try { localStorage.setItem('tz_uid', q.trim()); } catch (_) {}
      return q.trim();
    }
    const ls = localStorage.getItem('tz_verified_uid') || localStorage.getItem('tz_uid');
    if (ls && ls.trim() && ls.trim() !== 'guest_browser') return ls.trim();
    const generated = 'web_' + Math.random().toString(36).slice(2, 10);
    localStorage.setItem('tz_uid', generated);
    return generated;
  } catch (_) {}
  return 'web_' + Math.random().toString(36).slice(2, 10);
}
function reportLiveWinner(gameTitle, rewardText, eventKey) {
  try {
    if (!rewardText) return;
    if (eventKey) {
      if (_reportedWinKeys.has(eventKey)) return;
      _reportedWinKeys.add(eventKey);
    }
    fetch(WINNERS_RTDB_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: getPlayerDisplayName(),
        game: gameTitle,
        reward: String(rewardText).trim(),
        uid: getPlayerUid(),
        ts: Date.now(),
      }),
      keepalive: true,
    }).catch(() => {});
  } catch (_) {}
}
const TELEGRAM_SHARE_URL =
  'https://t.me/share/url?url=' +
  encodeURIComponent('https://t.me/TapZoneArcadeBot/neonpipe') +
  '&text=' +
  encodeURIComponent('Play Neon Pipe Flow! Connect the cybernetic plasma conduits across 30 levels.');

function initTelegramWebApp() {
  try {
    const tg = window.Telegram?.WebApp;
    if (tg) {
      tg.ready?.();
      tg.expand?.();
    }
  } catch {}
}

function openShareUrl() {
  sound.playClick();
  try {
    const tg = window.Telegram?.WebApp;
    if (tg && typeof tg.openTelegramLink === 'function') {
      tg.openTelegramLink(TELEGRAM_SHARE_URL);
      return;
    }
  } catch {}
  window.open(TELEGRAM_SHARE_URL, '_blank', 'noopener,noreferrer');
}

function openArcadeLobby() {
  sound.playClick();
  const arcadeUrl = 'https://t.me/TapZoneArcadeBot/arcade';
  try {
    const tg = window.Telegram?.WebApp;
    if (tg && typeof tg.openTelegramLink === 'function') {
      tg.openTelegramLink(arcadeUrl);
      return;
    }
  } catch {}
  window.open(arcadeUrl, '_blank', 'noopener,noreferrer');
}

function loadSave() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        unlocked: Math.max(1, Number(parsed.unlocked) || 1),
        stars: parsed.stars && typeof parsed.stars === 'object' ? parsed.stars : {},
        muted: Boolean(parsed.muted),
      };
    }
  } catch {}
  return { unlocked: 1, stars: {}, muted: false };
}

function writeSave(save) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(save));
  } catch {}
}

const state = {
  save: loadSave(),
  screen: 'title',
  levelNum: 1,
  level: null,
  timeLeft: 60,
  moves: 0,
  paused: false,
  hasMadeFirstMove: false,
  won: false,
  timedOut: false,
  winSurgeTimer: 0,
  particles: [],
  adCallback: null,
  adTimerId: null,
  lastFrameTime: performance.now(),
};

sound.setMuted(state.save.muted);

// DOM elements
const screens = {
  title: document.getElementById('screen-title'),
  levels: document.getElementById('screen-levels'),
  game: document.getElementById('screen-game'),
};

const el = {
  lblContinueLvl: document.getElementById('lbl-continue-lvl'),
  btnPlay: document.getElementById('btn-play'),
  btnOpenLevels: document.getElementById('btn-open-levels'),
  btnShare: document.getElementById('btn-share'),
  btnMoreGames: document.getElementById('btn-more-games'),
  btnTitleMute: document.getElementById('btn-title-mute'),
  btnLevelsBack: document.getElementById('btn-levels-back'),
  lblClearedCount: document.getElementById('lbl-cleared-count'),
  levelsGrid: document.getElementById('levels-grid'),
  btnHudLevels: document.getElementById('btn-hud-levels'),
  btnHudMute: document.getElementById('btn-hud-mute'),
  hudLevel: document.getElementById('hud-level'),
  hudTimerBox: document.getElementById('hud-timer-box'),
  hudTimer: document.getElementById('hud-timer'),
  hudMoves: document.getElementById('hud-moves'),
  hudSectorName: document.getElementById('hud-sector-name'),
  hudStarsPreview: document.getElementById('hud-stars-preview'),
  hudStarTarget: document.getElementById('hud-star-target'),
  hudFlowStatus: document.getElementById('hud-flow-status'),
  energyChargeFill: document.getElementById('energy-charge-fill'),
  boardCanvas: document.getElementById('boardCanvas'),
  previewCanvas: document.getElementById('previewCanvas'),
  btnRestart: document.getElementById('btn-restart'),
  btnHintAd: document.getElementById('btn-hint-ad'),
  modalWin: document.getElementById('modal-win'),
  winStars: document.getElementById('win-stars'),
  winMoves: document.getElementById('win-moves'),
  winTime: document.getElementById('win-time'),
  btnNextLevel: document.getElementById('btn-next-level'),
  btnWinReplay: document.getElementById('btn-win-replay'),
  btnWinLevels: document.getElementById('btn-win-levels'),
  modalTimeout: document.getElementById('modal-timeout'),
  btnExtraTimeAd: document.getElementById('btn-extra-time-ad'),
  btnTimeoutRetry: document.getElementById('btn-timeout-retry'),
  btnTimeoutLevels: document.getElementById('btn-timeout-levels'),
  modalAd: document.getElementById('modal-ad'),
  adCountdown: document.getElementById('ad-countdown'),
  adRewardPreview: document.getElementById('ad-reward-preview'),
  adProgressFill: document.getElementById('ad-progress-fill'),
  btnAdClaim: document.getElementById('btn-ad-claim'),
};

function formatTime(sec) {
  const s = Math.max(0, Math.ceil(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

function updateMuteUI() {
  const muted = state.save.muted;
  el.btnTitleMute.textContent = muted ? 'SOUND: OFF' : 'SOUND: ON';
  el.btnHudMute.textContent = muted ? '🔇' : '🔊';
}

function toggleMute() {
  state.save.muted = !state.save.muted;
  sound.setMuted(state.save.muted);
  writeSave(state.save);
  updateMuteUI();
  if (!state.save.muted) sound.playClick();
}

function showScreen(name) {
  state.screen = name;
  const appEl = document.getElementById('app');
  if (appEl) {
    appEl.classList.toggle('mode-gameplay', name !== 'title');
  }
  Object.entries(screens).forEach(([k, node]) => {
    node.classList.toggle('active', k === name);
  });
  if (name === 'title') {
    el.lblContinueLvl.textContent = String(state.save.unlocked).padStart(2, '0');
  } else if (name === 'levels') {
    renderLevelSelect();
  }
}

function hideModals() {
  el.modalWin.classList.add('hidden');
  el.modalTimeout.classList.add('hidden');
  el.modalAd.classList.add('hidden');
}

function renderLevelSelect() {
  const clearedCount = Object.keys(state.save.stars).length;
  el.lblClearedCount.textContent = String(clearedCount);
  el.levelsGrid.innerHTML = '';

  const totalGridLevels = Math.max(TOTAL_LEVELS, Math.ceil((state.save.unlocked + 5) / 5) * 5);
  for (let i = 1; i <= totalGridLevels; i++) {
    const cfg = getLevelConfig(i);
    const unlocked = i <= state.save.unlocked;
    const stars = state.save.stars[i] || 0;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'level-tile';
    if (unlocked) btn.classList.add('unlocked');
    else btn.classList.add('locked');
    if (stars > 0) btn.classList.add('cleared');
    if (i === state.save.unlocked) btn.classList.add('current');

    const starStr = stars > 0 ? '★'.repeat(stars) + '☆'.repeat(3 - stars) : unlocked ? 'READY' : '🔒';
    btn.innerHTML = `
      <span class="level-num">${String(i).padStart(2, '0')}</span>
      <span class="level-size">${cfg.size}×${cfg.size}</span>
      <span class="level-stars">${starStr}</span>
    `;
    btn.disabled = !unlocked;
    btn.addEventListener('click', () => {
      sound.playClick();
      startLevel(i);
    });
    el.levelsGrid.appendChild(btn);
  }
}

function startLevel(levelNumber) {
  hideModals();
  state.levelNum = levelNumber;
  state.level = generateLevel(levelNumber);
  state.timeLeft = state.level.timeLimit;
  state.moves = 0;
  state.paused = false;
  state.hasMadeFirstMove = false;
  state.won = false;
  state.timedOut = false;
  state.winSurgeTimer = 0;
  state.particles = [];

  showScreen('game');
  resizeBoardCanvas();
  updateHud();
}

function updateHud() {
  if (!state.level) return;
  el.hudLevel.textContent = `LV ${String(state.levelNum).padStart(2, '0')}`;
  el.hudTimer.textContent = formatTime(state.timeLeft);
  el.hudTimerBox.classList.toggle('urgent', state.timeLeft <= 10 && !state.won);
  el.hudMoves.textContent = String(state.moves);
  el.hudSectorName.textContent = state.level.sectorName;

  const pathLen = Math.max(2, state.level.path.length);
  const chargePct = state.level.flow.outletReached
    ? 100
    : Math.min(96, Math.round((state.level.flow.energizedCount / pathLen) * 100));
  if (el.energyChargeFill) el.energyChargeFill.style.width = `${chargePct}%`;

  const parMoves = Math.max(4, Math.round(pathLen * 1.5));
  const curStars = state.moves <= parMoves ? 3 : state.moves <= parMoves * 1.6 ? 2 : 1;
  if (el.hudStarsPreview) el.hudStarsPreview.textContent = '★'.repeat(curStars) + '☆'.repeat(3 - curStars);
  if (el.hudStarTarget) el.hudStarTarget.textContent = `≤${parMoves} MOVES`;

  if (state.level.flow.outletReached) {
    el.hudFlowStatus.textContent = 'SURGING 100%';
    el.hudFlowStatus.classList.add('online');
  } else {
    el.hudFlowStatus.textContent = `CHARGE ${chargePct}%`;
    el.hudFlowStatus.classList.remove('online');
  }
}

function spawnSparks(r, c, color, count = 12) {
  const size = state.level.size;
  const cw = el.boardCanvas.width;
  const cell = cw / size;
  const cx = (c + 0.5) * cell;
  const cy = (r + 0.5) * cell;
  for (let i = 0; i < count; i++) {
    const ang = (Math.PI * 2 * i) / count + Math.random() * 0.4;
    const spd = 40 + Math.random() * 110;
    state.particles.push({
      x: cx,
      y: cy,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd,
      life: 0.45 + Math.random() * 0.3,
      maxLife: 0.75,
      color,
      radius: 2 + Math.random() * 2.5,
    });
  }
}

function handleBoardTap(clientX, clientY) {
  if (state.paused || state.won || state.timedOut || !state.level) return;
  const rect = el.boardCanvas.getBoundingClientRect();
  const x = clientX - rect.left;
  const y = clientY - rect.top;
  const size = state.level.size;
  const col = Math.floor((x / rect.width) * size);
  const row = Math.floor((y / rect.height) * size);
  if (row < 0 || row >= size || col < 0 || col >= size) return;

  const tile = state.level.grid[row][col];
  if (!tile || tile.fixed || tile.type === 'empty' || tile.type === 'block' || tile.hintLocked) {
    return;
  }

  if (!state.hasMadeFirstMove) state.hasMadeFirstMove = true;
  const prevCount = state.level.flow.energizedCount;
  tile.rot = (tile.rot + 1) % 4;
  tile.pressScale = 0.88;
  state.moves++;
  sound.playRotate();

  state.level.flow = computeFlow(state.level.grid, size);
  if (state.level.flow.energizedCount > prevCount) {
    sound.playConnect(state.level.flow.energizedCount);
    spawnSparks(row, col, '#00f5ff', 10);
    spawnSparks(row, col, '#00ff9d', 6);
  } else if (tile.energized) {
    spawnSparks(row, col, '#00f5ff', 5);
  }

  updateHud();
  if (state.level.flow.outletReached) {
    triggerLevelWin();
  }
}

function triggerLevelWin() {
  if (state.won) return;
  state.won = true;
  reportLiveWinner('Neon Pipe Flow', `Level ${state.levelNum} Clear`, `npf_lv_${state.levelNum}_${state.moves}`);
  state.winSurgeTimer = 1.1;
  sound.playSurgeWin();
  spawnSparks(state.level.outlet[0], state.level.outlet[1], '#00ff9d', 28);

  const ratio = state.timeLeft / state.level.timeLimit;
  const stars = ratio >= 0.55 ? 3 : ratio >= 0.25 ? 2 : 1;
  const prevStars = state.save.stars[state.levelNum] || 0;
  state.save.stars[state.levelNum] = Math.max(prevStars, stars);
  if (state.levelNum >= state.save.unlocked) {
    state.save.unlocked = state.levelNum + 1;
  }
  writeSave(state.save);

  setTimeout(() => {
    if (!state.won) return;
    el.winStars.textContent = '★'.repeat(stars) + '☆'.repeat(3 - stars);
    el.winMoves.textContent = String(state.moves);
    el.winTime.textContent = formatTime(state.timeLeft);
    el.btnNextLevel.textContent = 'NEXT LEVEL →';
    el.modalWin.classList.remove('hidden');
  }, 850);
}

function triggerTimeOut() {
  state.timedOut = true;
  state.paused = true;
  sound.playTimeOut();
  el.modalTimeout.classList.remove('hidden');
}

// AdsGram Rewarded Ad Flow
const ADSGRAM_BLOCK_ID = '64076';

function getAdsgramBlockId() {
    if (window.__tzAdsgram && typeof window.__tzAdsgram.getBlockId === "function") {
      return window.__tzAdsgram.getBlockId(ADSGRAM_BLOCK_ID);
    }
    try {
      const qBlock = new URLSearchParams(window.location.search).get("blockId");
      if (qBlock && /^\d+$/.test(qBlock.trim())) return String(qBlock.trim());
    } catch (_) {}
    return String(ADSGRAM_BLOCK_ID);
  }

let adToastTimer = null;
function showAdToast(msg) {
  let toast = document.getElementById('ad-status-toast');
  if (!toast) {
    toast = document.createElement('div');
    toast.id = 'ad-status-toast';
    toast.style.cssText = 'position:fixed;bottom:24px;left:50%;transform:translateX(-50%);background:rgba(15,23,42,0.95);color:#f8fafc;padding:10px 16px;border-radius:999px;font-size:13px;font-weight:700;z-index:9999;border:1px solid rgba(56,189,248,0.45);box-shadow:0 8px 24px rgba(0,0,0,0.45);pointer-events:none;transition:opacity 0.2s;';
    document.body.appendChild(toast);
  }
  toast.textContent = msg;
  toast.style.opacity = '1';
  if (adToastTimer) clearTimeout(adToastTimer);
  adToastTimer = setTimeout(() => {
    toast.style.opacity = '0';
  }, 2600);
}

async function showRewardedAd(onReward, onError) {
    if (window.__tzAdsgram) window.__tzAdsgram.hydrateHash();
    if (window.__tzAdsgram && !window.__tzAdsgram.isInsideTelegram()) {
      showToast("Open inside Telegram to watch rewarded ads.");
      if (typeof onError === "function") onError(new Error("outside_telegram"));
      return false;
    }
    const sdk = window.__tzAdsgram
      ? await window.__tzAdsgram.waitForSdk(3000)
      : (window.Adsgram && typeof window.Adsgram.init === "function" ? window.Adsgram : null);
    if (!sdk) {
      showToast("Ad SDK still loading. Try again.");
      if (typeof onError === "function") onError(new Error("adsgram_unavailable"));
      return false;
    }
    const blockId = getAdsgramBlockId();
    try {
      const controller = sdk.init({ blockId: blockId });
      if (!controller || typeof controller.show !== "function") {
        throw new Error("adsgram_controller_invalid");
      }
      const result = await controller.show();
      if (result && result.done === false) {
        if (typeof onError === "function") onError(new Error("ad_skipped"));
        return false;
      }
      if (typeof onReward === "function") onReward(result);
      return true;
    } catch (err) {
      console.error("[AdsGram Error]", blockId, err);
      const msg = (err && (err.description || err.message)) || "Ad not filled right now, try again.";
      showToast(msg);
      if (typeof onError === "function") onError(err);
      return false;
    }
  }

function runRewardedAd(rewardLabel, onReward) {
  state.paused = true;
  showRewardedAd(
    () => {
      state.paused = false;
      sound.playAdReward();
      onReward();
    },
    () => {
      if (!state.timedOut && !state.won) {
        state.paused = false;
      }
    }
  );
}

function applyHintReward() {
  if (!state.level) return;
  const size = state.level.size;
  // Find first path tile not at solutionRot (preferring tiles closest to source)
  let target = null;
  for (const [r, c] of state.level.path) {
    const t = state.level.grid[r][c];
    if (t.fixed || t.type === 'empty' || t.type === 'block') continue;
    const isStraightDone = t.type === 'straight' && t.rot % 2 === t.solutionRot % 2;
    if (!isStraightDone && t.rot !== t.solutionRot) {
      target = t;
      break;
    }
  }
  // Fallback: any rotatable tile not matching solution
  if (!target) {
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        const t = state.level.grid[r][c];
        if (!t.fixed && t.type !== 'empty' && t.type !== 'block' && t.rot !== t.solutionRot) {
          target = t;
          break;
        }
      }
      if (target) break;
    }
  }

  if (target) {
    target.rot = target.solutionRot;
    target.hintLocked = true;
    sound.playHint();
    spawnSparks(target.r, target.c, '#ffd166', 18);
    state.level.flow = computeFlow(state.level.grid, size);
    updateHud();
    if (state.level.flow.outletReached) {
      triggerLevelWin();
    }
  }
}

function applyExtraTimeReward() {
  state.timedOut = false;
  state.paused = false;
  state.timeLeft += 30;
  el.modalTimeout.classList.add('hidden');
  sound.playHint();
  updateHud();
}

// Canvas Rendering
function resizeBoardCanvas() {
  const frame = el.boardCanvas.parentElement;
  if (!frame) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const rect = frame.getBoundingClientRect();
  const side = Math.max(200, Math.floor(Math.min(rect.width, rect.height) - 16));
  el.boardCanvas.width = side * dpr;
  el.boardCanvas.height = side * dpr;
}

function drawPipeArms(ctx, mask, half, thickness, color, glowBlur) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = thickness;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (glowBlur > 0) {
    ctx.shadowColor = color;
    ctx.shadowBlur = glowBlur;
  }
  ctx.beginPath();
  if (mask & DIR.N) {
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -half);
  }
  if (mask & DIR.E) {
    ctx.moveTo(0, 0);
    ctx.lineTo(half, 0);
  }
  if (mask & DIR.S) {
    ctx.moveTo(0, 0);
    ctx.lineTo(0, half);
  }
  if (mask & DIR.W) {
    ctx.moveTo(0, 0);
    ctx.lineTo(-half, 0);
  }
  ctx.stroke();
  ctx.restore();
}

function drawFlowPulses(ctx, mask, half, timeSec, dist, color) {
  const dirs = [
    { bit: DIR.N, x: 0, y: -half },
    { bit: DIR.E, x: half, y: 0 },
    { bit: DIR.S, x: 0, y: half },
    { bit: DIR.W, x: -half, y: 0 },
  ];
  ctx.save();
  ctx.fillStyle = color;
  ctx.shadowColor = color;
  ctx.shadowBlur = 5;
  for (const d of dirs) {
    if (!(mask & d.bit)) continue;
    for (let k = 0; k < 2; k++) {
      const phase = ((timeSec * 1.65 - dist * 0.16 + k * 0.5) % 1 + 1) % 1;
      const px = d.x * phase;
      const py = d.y * phase;
      ctx.beginPath();
      ctx.arc(px, py, Math.max(2, half * 0.068), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawPortCollars(ctx, mask, half, outerW, energized, coreColor) {
  const dirs = [
    { bit: DIR.N, x: 0, y: -half * 0.92, ang: 0 },
    { bit: DIR.E, x: half * 0.92, y: 0, ang: Math.PI / 2 },
    { bit: DIR.S, x: 0, y: half * 0.92, ang: 0 },
    { bit: DIR.W, x: -half * 0.92, y: 0, ang: Math.PI / 2 },
  ];
  ctx.save();
  for (const d of dirs) {
    if (!(mask & d.bit)) continue;
    ctx.save();
    ctx.translate(d.x, d.y);
    ctx.rotate(d.ang);
    ctx.fillStyle = '#243252';
    ctx.strokeStyle = energized ? coreColor : '#4b6394';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(-outerW * 0.62, -outerW * 0.16, outerW * 1.24, outerW * 0.32, 3);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

function getOutletProximity() {
  if (!state.level) return 0;
  const [or, oc] = state.level.outlet;
  const [sr, sc] = state.level.source;
  const maxD = Math.max(1, Math.abs(or - sr) + Math.abs(oc - sc));
  let minD = maxD;
  for (let r = 0; r < state.level.size; r++) {
    for (let c = 0; c < state.level.size; c++) {
      if (state.level.grid[r][c].energized) {
        const d = Math.abs(or - r) + Math.abs(oc - c);
        if (d < minD) minD = d;
      }
    }
  }
  return Math.max(0.12, 1 - minD / maxD);
}

function drawBoard(nowSec) {
  if (!state.level || state.screen !== 'game') return;
  const canvas = el.boardCanvas;
  const ctx = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;
  const size = state.level.size;
  const cell = w / size;
  const neonColor = state.won ? '#00ff9d' : '#00f5ff';
  const outletProximity = getOutletProximity();

  ctx.clearRect(0, 0, w, h);

  // Circuit cell plates
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const x = c * cell;
      const y = r * cell;
      const tile = state.level.grid[r][c];
      const pad = cell * 0.055;

      // Smooth tactile press scale feedback
      if (typeof tile.pressScale !== 'number') tile.pressScale = 1;
      tile.pressScale += (1 - tile.pressScale) * 0.24;
      if (Math.abs(1 - tile.pressScale) < 0.002) tile.pressScale = 1;

      ctx.save();
      ctx.translate(x + cell / 2, y + cell / 2);
      ctx.scale(tile.pressScale, tile.pressScale);
      ctx.translate(-(x + cell / 2), -(y + cell / 2));

      ctx.fillStyle = tile.energized ? 'rgba(0, 245, 255, 0.075)' : 'rgba(13, 20, 42, 0.8)';
      ctx.strokeStyle = tile.hintLocked
        ? 'rgba(255, 209, 102, 0.85)'
        : tile.energized
        ? 'rgba(0, 245, 255, 0.36)'
        : 'rgba(72, 96, 150, 0.28)';
      ctx.lineWidth = tile.hintLocked ? 2.5 : 1.1;

      ctx.beginPath();
      ctx.roundRect(x + pad, y + pad, cell - pad * 2, cell - pad * 2, cell * 0.14);
      ctx.fill();
      ctx.stroke();

      if (tile.type === 'block') {
        // Sleek dark-metal laser-locked blocker tile
        const bPad = cell * 0.13;
        const bx = x + bPad;
        const by = y + bPad;
        const bw = cell - bPad * 2;
        ctx.fillStyle = '#0a0f1e';
        ctx.strokeStyle = '#334155';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.roundRect(bx, by, bw, bw, cell * 0.1);
        ctx.fill();
        ctx.stroke();

        // Corner rivets
        const rv = cell * 0.032;
        const off = cell * 0.08;
        ctx.fillStyle = '#475569';
        [[bx + off, by + off], [bx + bw - off, by + off], [bx + off, by + bw - off], [bx + bw - off, by + bw - off]].forEach(([rx, ry]) => {
          ctx.beginPath();
          ctx.arc(rx, ry, rv, 0, Math.PI * 2);
          ctx.fill();
        });

        // Glowing laser-lock bar
        ctx.save();
        ctx.translate(x + cell / 2, y + cell / 2);
        ctx.strokeStyle = '#ff2a5f';
        ctx.shadowColor = '#ff2a5f';
        ctx.shadowBlur = 6;
        ctx.lineWidth = Math.max(2.5, cell * 0.055);
        ctx.beginPath();
        ctx.moveTo(-bw * 0.26, 0);
        ctx.lineTo(bw * 0.26, 0);
        ctx.stroke();
        ctx.fillStyle = '#ff2a5f';
        ctx.beginPath();
        ctx.arc(0, 0, cell * 0.075, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        ctx.restore();
        continue;
      }

      if (tile.type === 'empty') {
        ctx.restore();
        continue;
      }

      // Smooth angle interpolation
      const targetDeg = tile.rot * 90;
      let diff = ((targetDeg - tile.visualAngle + 540) % 360) - 180;
      if (Math.abs(diff) < 0.5) tile.visualAngle = targetDeg;
      else tile.visualAngle += diff * 0.28;

      ctx.save();
      ctx.translate(x + cell / 2, y + cell / 2);
      ctx.rotate((tile.visualAngle * Math.PI) / 180);

      const baseMask = BASE_MASK[tile.type];
      const half = cell * 0.44;
      const outerW = Math.max(8, cell * 0.26);
      const glassW = Math.max(6, cell * 0.19);
      const coreW = Math.max(2.5, cell * 0.075);

      // Sleek dark-metallic glass tube outer rim + dark glass body
      drawPipeArms(ctx, baseMask, half, outerW, '#2a395c', 0);
      drawPipeArms(ctx, baseMask, half, glassW, '#090f20', 0);

      if (tile.energized) {
        // Crisp glowing neon cyan/emerald inner core (no blurry white wash)
        drawPipeArms(ctx, baseMask, half, coreW + 2.5, neonColor, 6);
        drawPipeArms(ctx, baseMask, half, coreW * 0.65, '#b8ffff', 0);
        drawFlowPulses(ctx, baseMask, half, nowSec, tile.flowDist, '#00ff9d');
      } else {
        // Subtle metallic specular inner rail
        drawPipeArms(ctx, baseMask, half, coreW * 0.85, '#1e2c4d', 0);
      }

      // Crisp metallic connector collars & central joint hub
      drawPortCollars(ctx, baseMask, half, outerW, tile.energized, neonColor);

      ctx.beginPath();
      ctx.arc(0, 0, outerW * 0.5, 0, Math.PI * 2);
      ctx.fillStyle = '#1b2744';
      ctx.strokeStyle = tile.energized ? neonColor : '#3d5282';
      ctx.lineWidth = 1.5;
      ctx.fill();
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(0, 0, coreW * 0.8, 0, Math.PI * 2);
      ctx.fillStyle = tile.energized ? neonColor : '#2c3d66';
      ctx.fill();

      // Distinct IN & OUT Cores
      if (tile.type === 'source') {
        const pulse = 1 + 0.07 * Math.sin(nowSec * 5);
        ctx.save();
        ctx.rotate(-(tile.visualAngle * Math.PI) / 180);
        // Rotating reactor ring
        ctx.strokeStyle = '#00f5ff';
        ctx.shadowColor = '#00f5ff';
        ctx.shadowBlur = 7;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(0, 0, cell * 0.26, nowSec * 2, nowSec * 2 + Math.PI * 1.35);
        ctx.stroke();
        // Cyan reactor core
        ctx.fillStyle = '#00f5ff';
        ctx.beginPath();
        ctx.arc(0, 0, cell * 0.19 * pulse, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#03121e';
        ctx.font = `900 ${Math.round(cell * 0.17)}px sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('IN', 0, 1);
        ctx.restore();
      } else if (tile.type === 'outlet') {
        const isLit = tile.energized;
        const targetCol = isLit ? '#00ff9d' : '#ff2a85';
        const chargeAngle = Math.PI * 2 * (isLit ? 1 : outletProximity);
        ctx.save();
        ctx.rotate(-(tile.visualAngle * Math.PI) / 180);
        // Outer charge track
        ctx.strokeStyle = 'rgba(255, 42, 133, 0.25)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, cell * 0.27, 0, Math.PI * 2);
        ctx.stroke();
        // Active charge arc as power gets closer
        ctx.strokeStyle = targetCol;
        ctx.shadowColor = targetCol;
        ctx.shadowBlur = 7;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, cell * 0.27, -Math.PI / 2, -Math.PI / 2 + chargeAngle);
        ctx.stroke();
        // Core
        ctx.fillStyle = targetCol;
        ctx.beginPath();
        ctx.arc(0, 0, cell * 0.19, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#050711';
        ctx.font = `900 ${Math.round(cell * 0.155)}px sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('OUT', 0, 1);
        ctx.restore();
      }

      ctx.restore();
      ctx.restore();
    }
  }

  // Particles
  for (let i = state.particles.length - 1; i >= 0; i--) {
    const p = state.particles[i];
    const alpha = Math.max(0, p.life / p.maxLife);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = p.color;
    ctx.shadowColor = p.color;
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function drawTitlePreview(nowSec) {
  if (state.screen !== 'title') return;
  const c = el.previewCanvas;
  const ctx = c.getContext('2d');
  const w = c.width;
  const h = c.height;
  ctx.clearRect(0, 0, w, h);

  const pts = [
    [36, 90],
    [100, 90],
    [100, 42],
    [210, 42],
    [210, 134],
    [284, 134],
  ];

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 14;
  ctx.strokeStyle = '#00f5ff';
  ctx.shadowColor = '#00f5ff';
  ctx.shadowBlur = 18;
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
  ctx.stroke();

  ctx.lineWidth = 5;
  ctx.strokeStyle = '#e8ffff';
  ctx.stroke();

  // Animated energy bead along preview circuit
  const t = (nowSec * 0.55) % 1;
  const seg = Math.min(pts.length - 2, Math.floor(t * (pts.length - 1)));
  const localT = t * (pts.length - 1) - seg;
  const px = pts[seg][0] + (pts[seg + 1][0] - pts[seg][0]) * localT;
  const py = pts[seg][1] + (pts[seg + 1][1] - pts[seg][1]) * localT;
  ctx.fillStyle = '#ff2a85';
  ctx.shadowColor = '#ff2a85';
  ctx.shadowBlur = 16;
  ctx.beginPath();
  ctx.arc(px, py, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

const ambientBubbles = Array.from({ length: 24 }, (_, i) => ({
  x: (i * 0.043 + 0.05) % 1,
  y: (i * 0.13 + 0.1) % 1,
  r: 2 + (i % 4) * 1.4,
  speed: 0.035 + (i % 5) * 0.014,
  wobble: i * 0.9,
}));

function drawAmbientFactoryEffects(nowSec, dt) {
  const c = document.getElementById('ambientCanvas');
  if (!c) return;
  if (c.width !== c.clientWidth || c.height !== c.clientHeight) {
    c.width = Math.max(1, c.clientWidth);
    c.height = Math.max(1, c.clientHeight);
  }
  const ctx = c.getContext('2d');
  const w = c.width;
  const h = c.height;
  ctx.clearRect(0, 0, w, h);

  // Subtle rising water bubbles & steam wisps (more vivid on title, softer in gameplay)
  const alphaScale = state.screen === 'title' ? 1 : 0.35;
  ctx.save();
  for (const b of ambientBubbles) {
    b.y -= b.speed * dt;
    if (b.y < -0.05) b.y = 1.05;
    const bx = (b.x + Math.sin(nowSec * 1.4 + b.wobble) * 0.014) * w;
    const by = b.y * h;
    ctx.strokeStyle = `rgba(140, 248, 255, ${0.42 * alphaScale})`;
    ctx.fillStyle = `rgba(0, 245, 255, ${0.14 * alphaScale})`;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.arc(bx, by, b.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

function tick(now) {
  const dt = Math.min(0.05, (now - state.lastFrameTime) / 1000);
  state.lastFrameTime = now;
  const nowSec = now / 1000;

  if (
    state.screen === 'game' &&
    state.hasMadeFirstMove &&
    !state.paused &&
    !state.won &&
    !state.timedOut &&
    el.modalAd.classList.contains('hidden') &&
    el.modalWin.classList.contains('hidden') &&
    el.modalTimeout.classList.contains('hidden')
  ) {
    const prevSec = Math.ceil(state.timeLeft);
    state.timeLeft -= dt;
    if (state.timeLeft <= 0) {
      state.timeLeft = 0;
      updateHud();
      triggerTimeOut();
    } else if (Math.ceil(state.timeLeft) !== prevSec) {
      updateHud();
    }
  }

  for (let i = state.particles.length - 1; i >= 0; i--) {
    const p = state.particles[i];
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt;
    if (p.life <= 0) state.particles.splice(i, 1);
  }

  drawAmbientFactoryEffects(nowSec, dt);
  drawTitlePreview(nowSec);
  drawBoard(nowSec);
  requestAnimationFrame(tick);
}

// Event Listeners
el.btnPlay.addEventListener('click', () => {
  sound.playClick();
  startLevel(state.save.unlocked);
});
el.btnOpenLevels.addEventListener('click', () => {
  sound.playClick();
  showScreen('levels');
});
el.btnShare?.addEventListener('click', openShareUrl);
el.btnMoreGames?.addEventListener('click', openArcadeLobby);
el.btnTitleMute.addEventListener('click', toggleMute);
el.btnHudMute.addEventListener('click', toggleMute);
el.btnLevelsBack.addEventListener('click', () => {
  sound.playClick();
  showScreen('title');
});
el.btnHudLevels.addEventListener('click', () => {
  sound.playClick();
  state.paused = true;
  showScreen('levels');
});
el.btnRestart.addEventListener('click', () => {
  sound.playClick();
  startLevel(state.levelNum);
});

el.btnHintAd.addEventListener('click', () => {
  if (state.won || state.timedOut) return;
  sound.playClick();
  runRewardedAd('UNLOCKING 1 PIPE HINT', applyHintReward);
});

el.btnExtraTimeAd.addEventListener('click', () => {
  sound.playClick();
  runRewardedAd('GRANTING +30s EXTRA TIME', applyExtraTimeReward);
});

el.btnAdClaim.addEventListener('click', () => {
  el.modalAd.classList.add('hidden');
  state.paused = false;
  if (typeof state.adCallback === 'function') {
    const cb = state.adCallback;
    state.adCallback = null;
    cb();
  }
});

function showLevelTransitionAd(onComplete) {
  if (state.adTransitionBusy) return;
  state.adTransitionBusy = true;
  state.paused = true;

  let finished = false;
  let fallbackTimer = null;
  const finishOnce = () => {
    if (finished) return;
    finished = true;
    if (fallbackTimer) clearTimeout(fallbackTimer);
    state.adTransitionBusy = false;
    state.paused = false;
    onComplete();
  };

  if (window.__tzAdsgram) window.__tzAdsgram.hydrateHash();
      if ((window.__tzAdsgram && !window.__tzAdsgram.isInsideTelegram()) || !window.Adsgram || typeof window.Adsgram.init !== "function") {
    finishOnce();
    return;
  }

  fallbackTimer = setTimeout(finishOnce, 5000);
  try {
    const adController = window.Adsgram.init({ blockId: getAdsgramBlockId() });
    if (adController && typeof adController.show === 'function') {
      adController.show()
        .then(finishOnce)
        .catch(finishOnce);
      return;
    }
  } catch {}
  finishOnce();
}

function togglePauseSoundLabel() {
  const btn = document.getElementById('btnPauseSound');
  if (btn) btn.textContent = state.save.muted ? '🔇 SOUND: OFF' : '🔊 SOUND: ON';
}

function pausePipeGame() {
  if (state.screen !== 'game' || state.paused || state.won || state.timedOut || state.adTransitionBusy) return;
  if (!el.modalAd.classList.contains('hidden')) return;
  state.paused = true;
  el.pipeCanvas?.classList.add('is-board-blurred');
  togglePauseSoundLabel();
  document.getElementById('pauseModal')?.classList.remove('hidden');
}

function resumePipeGame() {
  state.paused = false;
  el.pipeCanvas?.classList.remove('is-board-blurred');
  document.getElementById('pauseModal')?.classList.add('hidden');
}

document.getElementById('btnPauseGame')?.addEventListener('click', () => {
  sound.playClick();
  pausePipeGame();
});
document.getElementById('btnPauseResume')?.addEventListener('click', () => {
  sound.playClick();
  resumePipeGame();
});
document.getElementById('btnPauseRestart')?.addEventListener('click', () => {
  sound.playClick();
  resumePipeGame();
  startLevel(state.levelNum);
});
document.getElementById('btnPauseSound')?.addEventListener('click', () => {
  toggleMute();
  togglePauseSoundLabel();
});
document.getElementById('btnPauseLobby')?.addEventListener('click', () => {
  sound.playClick();
  const lobbyUrl = 'https://tapzone-arcade-lobby.vercel.app';
  if (window.Telegram?.WebApp?.openLink) {
    try {
      window.Telegram.WebApp.openLink(lobbyUrl);
      return;
    } catch (_) {}
  }
  window.location.href = lobbyUrl;
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && state.screen === 'game') {
    if (state.paused) resumePipeGame();
    else pausePipeGame();
  }
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden && state.screen === 'game') {
    pausePipeGame();
  }
});

el.btnNextLevel.addEventListener('click', () => {
  sound.playClick();
  const next = state.levelNum + 1;
  showLevelTransitionAd(() => startLevel(next));
});
el.btnWinReplay.addEventListener('click', () => {
  sound.playClick();
  startLevel(state.levelNum);
});
el.btnWinLevels.addEventListener('click', () => {
  sound.playClick();
  hideModals();
  showScreen('levels');
});

el.btnTimeoutRetry.addEventListener('click', () => {
  sound.playClick();
  startLevel(state.levelNum);
});
el.btnTimeoutLevels.addEventListener('click', () => {
  sound.playClick();
  hideModals();
  showScreen('levels');
});

el.boardCanvas.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  handleBoardTap(e.clientX, e.clientY);
});

window.addEventListener('resize', resizeBoardCanvas);

// Init
initTelegramWebApp();
window.addEventListener('load', () => {
  initTelegramWebApp();
});
updateMuteUI();
showScreen('title');
requestAnimationFrame(tick);
