const STRAIGHT_DIRECTIONS = [
  [0, 1],   // right
  [1, 0],   // down
  [0, -1],  // left
  [-1, 0],  // up
];

const DIAGONAL_DIRECTIONS = [
  [1, 1],   // down-right
  [-1, 1],  // up-right
  [1, -1],  // down-left
  [-1, -1], // up-left
];

const DIRECTIONS = [...DIAGONAL_DIRECTIONS, ...STRAIGHT_DIRECTIONS];

// Reverse & diagonal-heavy directions for Hard mode
const HARD_REVERSE_AND_DIAG = [
  [1, 1],
  [-1, 1],
  [1, -1],
  [-1, -1],
  [-1, -1],
  [1, -1],
  [0, -1],
  [-1, 0],
];

const LETTER_POOL = 'EEEEEEEEEEEEAAAAAAAARRRRRRTTTTTTIIIIIIOOOOOONNNNNNSSSSSSLLLLCCCUUDDMPGHBYFVWKZXJQ';

export const WORD_SEARCH_DIFFICULTIES = {
  standard: {
    key: 'standard',
    label: 'Standard',
    gridSize: 12,
    maxWords: 10,
    minDiagonalRatio: 0.4,
    description: '12×12 · Includes diagonal words',
  },
  hard: {
    key: 'hard',
    label: 'Hard',
    gridSize: 14,
    maxWords: 12,
    minDiagonalRatio: 0.58,
    description: '14×14 · Heavy diagonals, reverse & decoys',
  },
};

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

function sanitizeWords(rawWords, maxLen, maxCount = 10) {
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
    if (out.length >= maxCount) break;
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

function tryPlaceWithDirections(grid, word, dirPool, rng, attempts = 240) {
  const gridSize = grid.length;
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    const [dr, dc] = dirPool[Math.floor(rng() * dirPool.length)];
    const row = Math.floor(rng() * gridSize);
    const col = Math.floor(rng() * gridSize);
    if (canPlaceWord(grid, word, row, col, dr, dc)) {
      return placeWord(grid, word, row, col, dr, dc);
    }
  }
  return null;
}

/**
 * Generates a deterministic Word Search puzzle for a given date, word list, grid size, and difficulty.
 * Ensures a generous mix of diagonal (and reverse on Hard) placements instead of only horizontal/vertical.
 */
export function buildWordSearchPuzzle(dateStr, rawWords, gridSize = 12, difficulty = 'standard') {
  const isHard = difficulty === 'hard';
  const cfg = isHard ? WORD_SEARCH_DIFFICULTIES.hard : WORD_SEARCH_DIFFICULTIES.standard;
  const resolvedSize = Math.max(8, Number(gridSize) || cfg.gridSize);
  const words = sanitizeWords(rawWords, resolvedSize, cfg.maxWords);
  const seedSuffix = isHard ? `-hard-${resolvedSize}` : '';
  const rng = createRng(`mockpoet-ws-${dateStr}${seedSuffix}-${words.join(',')}`);
  const grid = Array.from({ length: resolvedSize }, () => Array(resolvedSize).fill(''));
  const placements = {};

  // Place longest words first for maximum success
  const sorted = [...words].sort((a, b) => b.length - a.length);
  const targetDiagonals = Math.max(
    sorted.length >= 2 ? 1 : 0,
    Math.ceil(sorted.length * cfg.minDiagonalRatio)
  );

  // Choose balanced mix of directions; guarantee diagonal quota up front
  let diagonalPlaced = 0;
  const balancedPool = isHard
    ? [...HARD_REVERSE_AND_DIAG, ...DIAGONAL_DIRECTIONS, [0, 1], [1, 0]]
    : [
        ...DIAGONAL_DIRECTIONS,
        [1, 1],
        [-1, 1],
        [0, 1],
        [1, 0],
        [0, -1],
        [-1, 0],
      ];

  for (let wIdx = 0; wIdx < sorted.length; wIdx += 1) {
    const word = sorted[wIdx];
    const remainingWords = sorted.length - wIdx;
    const mustTryDiagonal = diagonalPlaced < targetDiagonals && (
      isHard
        ? remainingWords <= (targetDiagonals - diagonalPlaced) + 1 || wIdx % 2 === 0
        : remainingWords <= (targetDiagonals - diagonalPlaced) || wIdx % 2 === 0
    );

    let coords = null;
    if (mustTryDiagonal) {
      coords = tryPlaceWithDirections(grid, word, DIAGONAL_DIRECTIONS, rng, 280);
      if (!coords) {
        // Exhaustive diagonal scan before falling back to straight axes
        diagScan: for (let r = 0; r < resolvedSize; r += 1) {
          for (let c = 0; c < resolvedSize; c += 1) {
            for (const [dr, dc] of DIAGONAL_DIRECTIONS) {
              if (canPlaceWord(grid, word, r, c, dr, dc)) {
                coords = placeWord(grid, word, r, c, dr, dc);
                break diagScan;
              }
            }
          }
        }
      }
      if (coords) diagonalPlaced += 1;
    }

    if (!coords) {
      coords = tryPlaceWithDirections(grid, word, balancedPool, rng, 240);
      if (coords) {
        const dr = coords[1].row - coords[0].row;
        const dc = coords[1].col - coords[0].col;
        if (dr !== 0 && dc !== 0) diagonalPlaced += 1;
      }
    }

    // Deterministic exhaustive fallback scan if random probes missed
    if (!coords) {
      outer: for (let r = 0; r < resolvedSize; r += 1) {
        for (let c = 0; c < resolvedSize; c += 1) {
          for (const [dr, dc] of DIRECTIONS) {
            if (canPlaceWord(grid, word, r, c, dr, dc)) {
              coords = placeWord(grid, word, r, c, dr, dc);
              if (dr !== 0 && dc !== 0) diagonalPlaced += 1;
              break outer;
            }
          }
        }
      }
    }

    if (coords) {
      placements[word] = coords;
    }
  }

  // On Hard mode, bias filler letters toward letters appearing inside target words for convincing decoys
  const targetLetters = words.join('');
  const fillerPool = isHard && targetLetters.length > 0
    ? `${LETTER_POOL}${targetLetters}${targetLetters}`
    : LETTER_POOL;

  for (let r = 0; r < resolvedSize; r += 1) {
    for (let c = 0; c < resolvedSize; c += 1) {
      if (grid[r][c] === '') {
        grid[r][c] = fillerPool[Math.floor(rng() * fillerPool.length)];
      }
    }
  }

  const placedWords = words.filter((w) => Array.isArray(placements[w]));
  return {
    size: resolvedSize,
    difficulty: isHard ? 'hard' : 'standard',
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
  if (dr === 0) return dc > 0 ? 'Horizontal →' : 'Horizontal ←';
  if (dc === 0) return dr > 0 ? 'Vertical ↓' : 'Vertical ↑';
  if (dr > 0 && dc > 0) return 'Diagonal ↘';
  if (dr < 0 && dc > 0) return 'Diagonal ↗';
  if (dr > 0 && dc < 0) return 'Diagonal ↙';
  return 'Diagonal ↖';
}

export function expandWordsForHardMode(dateStr, baseWords, candidateEntries = [], targetCount = 12) {
  const seen = new Set();
  const out = [];
  const extraMeanings = {};

  for (const w of baseWords || []) {
    const clean = String(w || '').replace(/[^A-Za-z]/g, '').toUpperCase();
    if (clean.length >= 3 && clean.length <= 13 && !seen.has(clean)) {
      seen.add(clean);
      out.push(clean);
    }
  }

  if (out.length < targetCount && Array.isArray(candidateEntries) && candidateEntries.length > 0) {
    const rng = createRng(`mockpoet-ws-hard-extra-${dateStr}`);
    const pool = [...candidateEntries];
    for (let i = pool.length - 1; i > 0; i -= 1) {
      const j = Math.floor(rng() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    for (const item of pool) {
      const raw = typeof item === 'string' ? item : item?.word;
      const clean = String(raw || '').replace(/[^A-Za-z]/g, '').toUpperCase();
      if (clean.length >= 5 && clean.length <= 13 && !seen.has(clean)) {
        seen.add(clean);
        out.push(clean);
        if (typeof item === 'object' && item?.meaning) {
          extraMeanings[clean] = item.meaning;
        }
      }
      if (out.length >= targetCount) break;
    }
  }

  return { words: out, extraMeanings };
}

export function computeWordSearchStreak(progressMap, issueDates = []) {
  let solvedCount = 0;
  for (const [key, val] of Object.entries(progressMap || {})) {
    if (key.includes('__')) continue;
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
