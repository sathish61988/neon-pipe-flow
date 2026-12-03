// 30 Progressive Cyberpunk Pipe Levels + Flow Solver
// Port bitmask: N=1, E=2, S=4, W=8

export const DIR = { N: 1, E: 2, S: 4, W: 8 };
export const DIRS = [
  { bit: DIR.N, opp: DIR.S, dr: -1, dc: 0 },
  { bit: DIR.E, opp: DIR.W, dr: 0, dc: 1 },
  { bit: DIR.S, opp: DIR.N, dr: 1, dc: 0 },
  { bit: DIR.W, opp: DIR.E, dr: 0, dc: -1 },
];

// Base port masks at rotation 0
export const BASE_MASK = {
  empty: 0,
  block: 0,
  source: DIR.E,
  outlet: DIR.W,
  straight: DIR.N | DIR.S,
  elbow: DIR.N | DIR.E,
  tee: DIR.N | DIR.E | DIR.W,
  cross: DIR.N | DIR.E | DIR.S | DIR.W,
};

export function rotateMask(mask, rot) {
  let m = mask;
  const steps = ((rot % 4) + 4) % 4;
  for (let i = 0; i < steps; i++) {
    let next = 0;
    if (m & DIR.N) next |= DIR.E;
    if (m & DIR.E) next |= DIR.S;
    if (m & DIR.S) next |= DIR.W;
    if (m & DIR.W) next |= DIR.N;
    m = next;
  }
  return m;
}

export function getTileMask(tile) {
  if (!tile || tile.type === 'empty' || tile.type === 'block') return 0;
  return rotateMask(BASE_MASK[tile.type], tile.rot);
}

// Seeded PRNG (mulberry32)
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function findTypeAndRotForMask(mask) {
  const types = ['straight', 'elbow', 'tee', 'cross'];
  for (const type of types) {
    for (let rot = 0; rot < 4; rot++) {
      if (rotateMask(BASE_MASK[type], rot) === mask) {
        return { type, rot };
      }
    }
  }
  return null;
}

function getDirectionBit(dr, dc) {
  if (dr === -1 && dc === 0) return DIR.N;
  if (dr === 0 && dc === 1) return DIR.E;
  if (dr === 1 && dc === 0) return DIR.S;
  if (dr === 0 && dc === -1) return DIR.W;
  return 0;
}

function buildRandomPath(size, start, end, rng, minLen) {
  // Randomized DFS with backtracking to get a winding path
  for (let attempt = 0; attempt < 60; attempt++) {
    const visited = Array.from({ length: size }, () => Array(size).fill(false));
    const path = [];
    function dfs(r, c) {
      visited[r][c] = true;
      path.push([r, c]);
      if (r === end[0] && c === end[1]) {
        return path.length >= minLen;
      }
      const neighbors = DIRS.map(d => [r + d.dr, c + d.dc]).filter(
        ([nr, nc]) => nr >= 0 && nr < size && nc >= 0 && nc < size && !visited[nr][nc]
      );
      // Shuffle neighbors
      for (let i = neighbors.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [neighbors[i], neighbors[j]] = [neighbors[j], neighbors[i]];
      }
      for (const [nr, nc] of neighbors) {
        if (dfs(nr, nc)) return true;
      }
      path.pop();
      visited[r][c] = false;
      return false;
    }
    if (dfs(start[0], start[1])) return path;
  }
  // Fallback deterministic snake path
  const fallback = [];
  for (let c = start[1]; c <= end[1]; c++) fallback.push([start[0], c]);
  const stepR = end[0] >= start[0] ? 1 : -1;
  for (let r = start[0] + stepR; r !== end[0] + stepR; r += stepR) fallback.push([r, end[1]]);
  return fallback;
}

export function getLevelConfig(levelNumber) {
  const lvl = Math.max(1, Math.floor(Number(levelNumber) || 1));
  let size = 4;
  let timeLimit = 60;
  let blockCount = 0;
  let sectorName = '4×4 NEON GRID';
  let themeColor = '#00f5ff';

  if (lvl <= 5) {
    size = 4;
    timeLimit = 65 - (lvl - 1) * 3;
    blockCount = lvl >= 4 ? 1 : 0;
    sectorName = '4×4 ACCESS NODE';
    themeColor = '#00f5ff';
  } else if (lvl <= 12) {
    size = 5;
    timeLimit = 75 - Math.floor((lvl - 6) * 2);
    blockCount = Math.min(3, Math.floor((lvl - 5) / 2));
    sectorName = '5×5 PLASMA CORE';
    themeColor = '#00ff9d';
  } else if (lvl <= 20) {
    size = 6;
    timeLimit = 90 - Math.floor((lvl - 13) * 2);
    blockCount = 2 + Math.floor((lvl - 13) / 3);
    sectorName = '6×6 CYBER MATRIX';
    themeColor = '#ff2a85';
  } else if (lvl <= 30) {
    size = 7;
    timeLimit = 105 - Math.floor((lvl - 21) * 1.5);
    blockCount = 3 + Math.floor((lvl - 21) / 3);
    sectorName = '7×7 OVERDRIVE GRID';
    themeColor = '#a855f7';
  } else if (lvl <= 45) {
    size = 8;
    timeLimit = Math.max(70, 115 - Math.floor((lvl - 31) * 1.5));
    blockCount = Math.min(8, 4 + Math.floor((lvl - 31) / 3));
    sectorName = '8×8 HYPER MATRIX';
    themeColor = '#38bdf8';
  } else {
    size = 9;
    timeLimit = Math.max(85, 130 - Math.floor(((lvl - 46) % 15) * 2));
    blockCount = Math.min(10, 5 + Math.floor((lvl - 46) / 4));
    sectorName = '9×9 INFINITE CORE';
    themeColor = '#f59e0b';
  }

  return { lvl, size, timeLimit: Math.round(timeLimit), blockCount, sectorName, themeColor };
}

export function generateLevel(levelNumber) {
  const cfg = getLevelConfig(levelNumber);
  const { lvl, size, timeLimit, blockCount, sectorName, themeColor } = cfg;
  const rng = mulberry32(0x9e3779b9 ^ (lvl * 2654435761));

  // Pick source on left edge or top-left, outlet on right edge or bottom-right
  const startR = Math.floor(rng() * size);
  const endR = Math.floor(rng() * size);
  const start = [startR, 0];
  const end = [endR, size - 1];
  const minLen = Math.min(size * size - 2, size * 2 + Math.floor(lvl / 3));

  const path = buildRandomPath(size, start, end, rng, minLen);
  const masks = Array.from({ length: size }, () => Array(size).fill(0));
  const onPath = Array.from({ length: size }, () => Array(size).fill(false));

  for (let i = 0; i < path.length; i++) {
    const [r, c] = path[i];
    onPath[r][c] = true;
    if (i > 0) {
      const [pr, pc] = path[i - 1];
      masks[r][c] |= getDirectionBit(pr - r, pc - c);
    }
    if (i < path.length - 1) {
      const [nr, nc] = path[i + 1];
      masks[r][c] |= getDirectionBit(nr - r, nc - c);
    }
  }

  const grid = Array.from({ length: size }, (_, r) =>
    Array.from({ length: size }, (_, c) => ({
      r,
      c,
      type: 'empty',
      rot: 0,
      solutionRot: 0,
      visualAngle: 0,
      fixed: false,
      onPath: onPath[r][c],
      energized: false,
      flowDist: -1,
      hintLocked: false,
    }))
  );

  // Set source and outlet
  const srcDir = masks[start[0]][start[1]];
  let srcRot = 0;
  for (let rot = 0; rot < 4; rot++) {
    if (rotateMask(BASE_MASK.source, rot) === srcDir) { srcRot = rot; break; }
  }
  grid[start[0]][start[1]] = {
    ...grid[start[0]][start[1]],
    type: 'source',
    rot: srcRot,
    solutionRot: srcRot,
    visualAngle: srcRot * 90,
    fixed: true,
  };

  const outDir = masks[end[0]][end[1]];
  let outRot = 0;
  for (let rot = 0; rot < 4; rot++) {
    if (rotateMask(BASE_MASK.outlet, rot) === outDir) { outRot = rot; break; }
  }
  grid[end[0]][end[1]] = {
    ...grid[end[0]][end[1]],
    type: 'outlet',
    rot: outRot,
    solutionRot: outRot,
    visualAngle: outRot * 90,
    fixed: true,
  };

  // Set main path pipes (upgrade some straights/elbows into tees on higher levels for visual variety)
  for (let i = 1; i < path.length - 1; i++) {
    const [r, c] = path[i];
    let mask = masks[r][c];
    // On level 6+, occasionally add a third port (tee) pointing to a non-path neighbor
    if (lvl >= 6 && rng() < 0.25) {
      const extra = DIRS.find(d => !(mask & d.bit));
      if (extra) mask |= extra.bit;
    }
    const spec = findTypeAndRotForMask(mask);
    if (spec) {
      grid[r][c].type = spec.type;
      grid[r][c].solutionRot = spec.rot;
      grid[r][c].rot = spec.rot;
    }
  }

  // Fill remaining cells with blocks or decoy pipes
  let placedBlocks = 0;
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (grid[r][c].type !== 'empty') continue;
      if (placedBlocks < blockCount && rng() < 0.35) {
        grid[r][c].type = 'block';
        grid[r][c].fixed = true;
        placedBlocks++;
      } else {
        const pool = lvl >= 8 ? ['straight', 'elbow', 'tee'] : ['straight', 'elbow'];
        const t = pool[Math.floor(rng() * pool.length)];
        const rot = Math.floor(rng() * 4);
        grid[r][c].type = t;
        grid[r][c].rot = rot;
        grid[r][c].solutionRot = rot;
      }
    }
  }

  // Scramble rotatable path tiles so the puzzle isn't already solved
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const tile = grid[r][c];
      if (tile.fixed || tile.type === 'empty' || tile.type === 'block' || tile.type === 'cross') continue;
      const maxRot = tile.type === 'straight' ? 2 : 4;
      const offset = 1 + Math.floor(rng() * (maxRot - 1));
      tile.rot = (tile.solutionRot + offset) % 4;
      tile.visualAngle = tile.rot * 90;
    }
  }

  // Safety check: if by some chance it's already solved, rotate one path tile
  let flow = computeFlow(grid, size);
  if (flow.outletReached && path.length > 2) {
    const [mr, mc] = path[Math.floor(path.length / 2)];
    grid[mr][mc].rot = (grid[mr][mc].rot + 1) % 4;
    grid[mr][mc].visualAngle = grid[mr][mc].rot * 90;
    flow = computeFlow(grid, size);
  }

  return {
    levelNumber: lvl,
    size,
    timeLimit,
    sectorName,
    themeColor,
    grid,
    source: start,
    outlet: end,
    path,
    flow,
  };
}

export function computeFlow(grid, size) {
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      grid[r][c].energized = false;
      grid[r][c].flowDist = -1;
    }
  }

  let sourceTile = null;
  let outletTile = null;
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (grid[r][c].type === 'source') sourceTile = grid[r][c];
      if (grid[r][c].type === 'outlet') outletTile = grid[r][c];
    }
  }
  if (!sourceTile) return { energizedCount: 0, outletReached: false };

  const queue = [sourceTile];
  sourceTile.energized = true;
  sourceTile.flowDist = 0;
  let energizedCount = 1;

  while (queue.length > 0) {
    const cur = queue.shift();
    const curMask = getTileMask(cur);
    for (const d of DIRS) {
      if (!(curMask & d.bit)) continue;
      const nr = cur.r + d.dr;
      const nc = cur.c + d.dc;
      if (nr < 0 || nr >= size || nc < 0 || nc >= size) continue;
      const next = grid[nr][nc];
      if (next.energized) continue;
      const nextMask = getTileMask(next);
      if (nextMask & d.opp) {
        next.energized = true;
        next.flowDist = cur.flowDist + 1;
        energizedCount++;
        queue.push(next);
      }
    }
  }

  return {
    energizedCount,
    outletReached: Boolean(outletTile && outletTile.energized),
  };
}
