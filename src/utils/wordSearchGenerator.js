const DIRECTIONS = [
  [0, 1],   // right
  [1, 0],   // down
  [1, 1],   // down-right
  [-1, 1],  // up-right
  [0, -1],  // left
  [-1, 0],  // up
  [1, -1],  // down-left
  [-1, -1], // up-left
];

const LETTER_POOL = 'EEEEEEEEEEEEAAAAAAAARRRRRRTTTTTTIIIIIIOOOOOONNNNNNSSSSSSLLLLCCCUUDDMPGHBYFVWKZXJQ';

function createRng(seedStr) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < seedStr.length; i += 1) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return () => {
    h += 0x6d2b79f5;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function sanitizeWords(rawWords, maxLen) {
  const seen = new Set();
  const out = [];
  for (const item of rawWords || []) {
    const clean = String(item || '')
      .replace(/[^A-Za-z]/g, '')
      .toUpperCase();
    if (clean.length >= 3 && clean.length <= maxLen && !seen.has(clean)) {
      seen.add(clean);
      out.push(clean);
    }
    if (out.length >= 10) break;
  }
  return out;
}

function canPlaceWord(grid, word, row, col, dr, dc) {
  const size = grid.length;
  const endR = row + dr * (word.length - 1);
  const endC = col + dc * (word.length - 1);
  if (endR < 0 || endR >= size || endC < 0 || endC >= size) return false;
  for (let i = 0; i < word.length; i += 1) {
    const ch = grid[row + dr * i][col + dc * i];
    if (ch !== '' && ch !== word[i]) return false;
  }
  return true;
}

function placeWord(grid, word, row, col, dr, dc) {
  const coords = [];
  for (let i = 0; i < word.length; i += 1) {
    const r = row + dr * i;
    const c = col + dc * i;
    grid[r][c] = word[i];
    coords.push({ row: r, col: c });
  }
  return coords;
}

/**
 * Generates a deterministic 12x12 Word Search puzzle for a given date & word list.
 */
export function buildWordSearchPuzzle(dateStr, rawWords, gridSize = 12) {
  const words = sanitizeWords(rawWords, gridSize);
  const rng = createRng(`mockpoet-ws-${dateStr}-${words.join(',')}`);
  const grid = Array.from({ length: gridSize }, () => Array(gridSize).fill(''));
  const placements = {};

  // Place longest words first for maximum success
  const sorted = [...words].sort((a, b) => b.length - a.length);

  for (const word of sorted) {
    let placed = false;
    // Prefer readable forward directions first, then reverse/diagonal
    const weightedDirs = [
      [0, 1],
      [1, 0],
      [1, 1],
      [0, 1],
      [1, 0],
      ...DIRECTIONS,
    ];

    for (let attempt = 0; attempt < 220; attempt += 1) {
      const [dr, dc] = weightedDirs[Math.floor(rng() * weightedDirs.length)];
      const row = Math.floor(rng() * gridSize);
      const col = Math.floor(rng() * gridSize);
      if (canPlaceWord(grid, word, row, col, dr, dc)) {
        placements[word] = placeWord(grid, word, row, col, dr, dc);
        placed = true;
        break;
      }
    }

    // Deterministic exhaustive fallback scan if random probes missed
    if (!placed) {
      outer: for (let r = 0; r < gridSize; r += 1) {
        for (let c = 0; c < gridSize; c += 1) {
          for (const [dr, dc] of DIRECTIONS) {
            if (canPlaceWord(grid, word, r, c, dr, dc)) {
              placements[word] = placeWord(grid, word, r, c, dr, dc);
              placed = true;
              break outer;
            }
          }
        }
      }
    }
  }

  // Fill remaining cells with balanced uppercase letters
  for (let r = 0; r < gridSize; r += 1) {
    for (let c = 0; c < gridSize; c += 1) {
      if (grid[r][c] === '') {
        grid[r][c] = LETTER_POOL[Math.floor(rng() * LETTER_POOL.length)];
      }
    }
  }

  const placedWords = words.filter((w) => Array.isArray(placements[w]));
  return {
    size: gridSize,
    grid,
    words: placedWords,
    placements,
  };
}

/**
 * Computes straight grid cells from (startRow, startCol) toward (endRow, endCol),
 * snapping cleanly to the nearest horizontal, vertical, or 45-degree diagonal axis.
 */
export function getLineCells(startRow, startCol, endRow, endCol) {
  const dr = endRow - startRow;
  const dc = endCol - startCol;

  if (dr === 0 && dc === 0) {
    return [{ row: startRow, col: startCol }];
  }

  let stepR = 0;
  let stepC = 0;
  let steps = 0;

  if (dr === 0) {
    stepC = dc > 0 ? 1 : -1;
    steps = Math.abs(dc);
  } else if (dc === 0) {
    stepR = dr > 0 ? 1 : -1;
    steps = Math.abs(dr);
  } else if (Math.abs(dr) === Math.abs(dc)) {
    stepR = dr > 0 ? 1 : -1;
    stepC = dc > 0 ? 1 : -1;
    steps = Math.abs(dr);
  } else {
    // Snap to closest 8-way angle so pointer drags feel effortless
    const angle = Math.atan2(dr, dc);
    const octant = Math.round(angle / (Math.PI / 4));
    const snapped = octant * (Math.PI / 4);
    stepR = Math.round(Math.sin(snapped));
    stepC = Math.round(Math.cos(snapped));
    steps = Math.max(Math.abs(dr), Math.abs(dc));
  }

  const cells = [];
  for (let i = 0; i <= steps; i += 1) {
    cells.push({ row: startRow + stepR * i, col: startCol + stepC * i });
  }
  return cells;
}

/**
 * Checks whether the selected cells spell any target word forwards or backwards.
 */
export function resolveSelectedWord(grid, cells, targetWords) {
  if (!Array.isArray(cells) || cells.length < 2) return null;
  const size = grid.length;
  for (const cell of cells) {
    if (cell.row < 0 || cell.row >= size || cell.col < 0 || cell.col >= size) {
      return null;
    }
  }
  const forward = cells.map((c) => grid[c.row][c.col]).join('');
  const reverse = forward.split('').reverse().join('');
  const targetSet = new Set(targetWords || []);
  if (targetSet.has(forward)) return forward;
  if (targetSet.has(reverse)) return reverse;
  return null;
}

export function describePlacementDirection(coords) {
  if (!Array.isArray(coords) || coords.length < 2) return 'Horizontal';
  const dr = coords[1].row - coords[0].row;
  const dc = coords[1].col - coords[0].col;
  if (dr === 0) return 'Horizontal';
  if (dc === 0) return 'Vertical';
  return 'Diagonal';
}

export function computeWordSearchStreak(progressMap, issueDates = []) {
  let solvedCount = 0;
  for (const val of Object.values(progressMap || {})) {
    if (val?.completed) solvedCount += 1;
  }

  let streak = 0;
  for (const dateStr of issueDates) {
    if (progressMap?.[dateStr]?.completed) {
      streak += 1;
    } else {
      break;
    }
  }
  return { solvedCount, streak };
}
