import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  buildWordSearchPuzzle,
  getLineCells,
  resolveSelectedWord,
  describePlacementDirection,
  computeWordSearchStreak,
  expandWordsForHardMode,
  WORD_SEARCH_DIFFICULTIES,
} from '../utils/wordSearchGenerator';
import { saveWordSearchProgressToFirestore } from '../services/firestoreService';
import { EXTRA_UNIQUE_ENTRIES, lookupWordMeaning } from '../data/wordSearchGlossary';
import './WordSearchGame.css';

const FOUND_PALETTE = [
  'ws-found-tint-0',
  'ws-found-tint-1',
  'ws-found-tint-2',
  'ws-found-tint-3',
  'ws-found-tint-4',
  'ws-found-tint-5',
];

const LOCAL_STORAGE_KEY = 'mockpoet_word_search_guest_v1';
const HARD_STORAGE_KEY = 'mockpoet_word_search_hard_v1';
const DIFFICULTY_STORAGE_KEY = 'mockpoet_word_search_difficulty_v1';

function readStoredDifficulty() {
  try {
    const val = localStorage.getItem(DIFFICULTY_STORAGE_KEY);
    return val === 'hard' ? 'hard' : 'standard';
  } catch {
    return 'standard';
  }
}

function readHardProgressMap() {
  try {
    const raw = localStorage.getItem(HARD_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeHardProgressMap(map) {
  try {
    localStorage.setItem(HARD_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors
  }
}

function readGuestProgressMap() {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeGuestProgressMap(map) {
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors
  }
}

function formatDuration(totalSec) {
  const sec = Math.max(0, Math.floor(Number(totalSec) || 0));
  const mins = Math.floor(sec / 60);
  const rem = sec % 60;
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export default function WordSearchGame({
  issueDate,
  themeTitle = '',
  targetWords = [],
  wordMeanings = {},
  user = null,
  onOpenSettings = null,
  progressMap = {},
  onProgressUpdated = null,
  issueDates = [],
}) {
  const [difficulty, setDifficulty] = useState(() => readStoredDifficulty());
  const isHard = difficulty === 'hard';
  const difficultyCfg = WORD_SEARCH_DIFFICULTIES[isHard ? 'hard' : 'standard'];

  const handleChangeDifficulty = (nextDiff) => {
    const normalized = nextDiff === 'hard' ? 'hard' : 'standard';
    setDifficulty(normalized);
    try {
      localStorage.setItem(DIFFICULTY_STORAGE_KEY, normalized);
    } catch {
      // Ignore storage quota errors
    }
  };

  const baseWordsSignature = (targetWords || []).join(',');
  const expanded = useMemo(() => {
    if (!isHard) {
      return { words: targetWords || [], extraMeanings: {} };
    }
    return expandWordsForHardMode(
      issueDate || '2026-12-07',
      targetWords,
      EXTRA_UNIQUE_ENTRIES,
      difficultyCfg.maxWords
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isHard, issueDate, baseWordsSignature, difficultyCfg.maxWords]);

  const effectiveMeanings = useMemo(
    () => (isHard ? { ...expanded.extraMeanings, ...(wordMeanings || {}) } : wordMeanings || {}),
    [isHard, expanded.extraMeanings, wordMeanings]
  );

  const wordsSignature = expanded.words.join(',');
  const puzzle = useMemo(
    () =>
      buildWordSearchPuzzle(
        issueDate || '2026-12-07',
        expanded.words,
        difficultyCfg.gridSize,
        difficulty
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [issueDate, wordsSignature, difficultyCfg.gridSize, difficulty]
  );

  const diagonalCount = useMemo(() => {
    let count = 0;
    for (const coords of Object.values(puzzle.placements || {})) {
      if (Array.isArray(coords) && coords.length >= 2) {
        const dr = coords[1].row - coords[0].row;
        const dc = coords[1].col - coords[0].col;
        if (dr !== 0 && dc !== 0) count += 1;
      }
    }
    return count;
  }, [puzzle.placements]);

  const savedEntry = isHard ? null : progressMap?.[issueDate] || null;
  const [foundWords, setFoundWords] = useState([]);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [anchorCell, setAnchorCell] = useState(null);
  const [hoverCell, setHoverCell] = useState(null);
  const [isDragging, setIsDragging] = useState(false);
  const [hintInfo, setHintInfo] = useState(null);
  const [feedbackMsg, setFeedbackMsg] = useState('');
  const [syncState, setSyncState] = useState('idle');
  const [selectedMeaningWord, setSelectedMeaningWord] = useState(null);
  const [showAllMeanings, setShowAllMeanings] = useState(false);

  const gridRef = useRef(null);
  const anchorCellRef = useRef(null);
  const hoverCellRef = useRef(null);
  const isDraggingRef = useRef(false);
  const dragMovedRef = useRef(false);
  const prevPuzzleKeyRef = useRef('');
  const prevUserIdRef = useRef('');

  anchorCellRef.current = anchorCell;
  hoverCellRef.current = hoverCell;
  isDraggingRef.current = isDragging;

  const foundSet = useMemo(() => new Set(foundWords), [foundWords]);
  const isCompleted = puzzle.words.length > 0 && foundWords.length >= puzzle.words.length;

  const updateSelection = useCallback((nextAnchor, nextHover) => {
    anchorCellRef.current = nextAnchor;
    hoverCellRef.current = nextHover;
    setAnchorCell(nextAnchor);
    setHoverCell(nextHover);
  }, []);

  // Separate puzzle navigation from auth identity transitions so signing in never wipes active guest progress
  const userId = user?.uid || '';
  const puzzleKey = `${issueDate}::${difficulty}::${wordsSignature}`;

  useEffect(() => {
    const puzzleChanged = prevPuzzleKeyRef.current !== puzzleKey;
    const prevUserId = prevUserIdRef.current;
    const userIdChanged = prevUserId !== userId;

    prevPuzzleKeyRef.current = puzzleKey;
    prevUserIdRef.current = userId;

    if (isHard) {
      if (puzzleChanged) {
        const hardEntry = readHardProgressMap()?.[issueDate] || null;
        const validHard = (hardEntry?.foundWords || []).filter((w) => puzzle.words.includes(w));
        setFoundWords(validHard);
        setElapsedSeconds(Number(hardEntry?.elapsedSeconds) || 0);
        updateSelection(null, null);
        isDraggingRef.current = false;
        dragMovedRef.current = false;
        setIsDragging(false);
        setHintInfo(null);
        setFeedbackMsg('');
        setSyncState('idle');
        setSelectedMeaningWord(puzzle.words[0] || null);
        setShowAllMeanings(false);
      }
      return;
    }

    const validSaved = (savedEntry?.foundWords || []).filter((w) => puzzle.words.includes(w));
    const guestEntry = readGuestProgressMap()?.[issueDate] || null;
    const validGuest = (guestEntry?.foundWords || []).filter((w) => puzzle.words.includes(w));

    if (puzzleChanged) {
      if (userId) {
        const mergedWords = Array.from(new Set([...validSaved, ...validGuest]));
        setFoundWords(mergedWords);
        const savedElapsed = Number(savedEntry?.elapsedSeconds) || 0;
        const guestElapsed = Number(guestEntry?.elapsedSeconds) || 0;
        setElapsedSeconds(Math.max(savedElapsed, guestElapsed));
      } else {
        const fallbackWords = validSaved.length > 0 ? validSaved : validGuest;
        setFoundWords(fallbackWords);
        setElapsedSeconds(
          Number(savedEntry?.elapsedSeconds) || Number(guestEntry?.elapsedSeconds) || 0
        );
      }

      updateSelection(null, null);
      isDraggingRef.current = false;
      dragMovedRef.current = false;
      setIsDragging(false);
      setHintInfo(null);
      setFeedbackMsg('');
      setSyncState('idle');
      setSelectedMeaningWord(puzzle.words[0] || null);
      setShowAllMeanings(false);
      return;
    }

    if (userIdChanged) {
      if (!prevUserId && userId) {
        // Guest signed in while viewing this puzzle: preserve & merge active words + guest storage + savedEntry
        setFoundWords((prev) => {
          const merged = Array.from(new Set([...prev, ...validSaved, ...validGuest]));
          return merged.length === prev.length && merged.every((w, idx) => w === prev[idx])
            ? prev
            : merged;
        });
        const bestElapsed = Math.max(
          Number(savedEntry?.elapsedSeconds) || 0,
          Number(guestEntry?.elapsedSeconds) || 0
        );
        if (bestElapsed > 0) {
          setElapsedSeconds((prev) => Math.max(prev, bestElapsed));
        }
        setSyncState('idle');
      } else if (prevUserId && !userId) {
        // Signed out back to guest mode: show guest cache instead of retaining private account words
        setFoundWords(validGuest);
        setElapsedSeconds(Number(guestEntry?.elapsedSeconds) || 0);
        setSyncState('idle');
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [puzzleKey, userId]);

  // Sync external Firestore progress load after initial mount without disrupting active clicks or wiping progress
  useEffect(() => {
    if (isHard || !savedEntry) return;
    const validSaved = (savedEntry.foundWords || []).filter((w) => puzzle.words.includes(w));
    setFoundWords((prev) => {
      if (savedEntry.completed === false && validSaved.length === 0 && (Number(savedEntry.elapsedSeconds) || 0) === 0) {
        return prev.length === 0 ? prev : [];
      }
      const next = userId
        ? Array.from(new Set([...prev, ...validSaved]))
        : validSaved;
      if (next.length === prev.length && next.every((w, i) => w === prev[i])) {
        return prev;
      }
      return next;
    });
    if (savedEntry.elapsedSeconds > 0) {
      setElapsedSeconds((prev) => (prev === 0 ? Number(savedEntry.elapsedSeconds) || 0 : prev));
    }
  }, [isHard, savedEntry, puzzle.words, userId]);

  // Quiet elapsed counter while puzzle is open and unfinished
  useEffect(() => {
    if (isCompleted || !puzzle.words.length) return undefined;
    const id = setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(id);
  }, [isCompleted, puzzle.words.length, issueDate]);

  const activeSelectionCells = useMemo(() => {
    if (!anchorCell) return [];
    const end = hoverCell || anchorCell;
    return getLineCells(anchorCell.row, anchorCell.col, end.row, end.col);
  }, [anchorCell, hoverCell]);

  const activeKeySet = useMemo(() => {
    const s = new Set();
    for (const c of activeSelectionCells) {
      s.add(`${c.row}:${c.col}`);
    }
    return s;
  }, [activeSelectionCells]);

  // Map each cell on board to its first found color class
  const foundCellClassMap = useMemo(() => {
    const map = new Map();
    foundWords.forEach((word, idx) => {
      const coords = puzzle.placements[word] || [];
      const cls = FOUND_PALETTE[idx % FOUND_PALETTE.length];
      coords.forEach(({ row, col }) => {
        const key = `${row}:${col}`;
        if (!map.has(key)) map.set(key, cls);
      });
    });
    return map;
  }, [foundWords, puzzle.placements]);

  const persistProgress = useCallback(
    async (nextFoundWords, nextElapsed) => {
      const completed = puzzle.words.length > 0 && nextFoundWords.length >= puzzle.words.length;
      const payload = {
        puzzleDate: issueDate,
        foundWords: nextFoundWords,
        totalWords: puzzle.words.length,
        completed,
        elapsedSeconds: nextElapsed,
      };

      if (isHard) {
        const hardMap = readHardProgressMap();
        hardMap[issueDate] = { ...payload, difficulty: 'hard' };
        writeHardProgressMap(hardMap);
        return;
      }

      if (onProgressUpdated) {
        onProgressUpdated(issueDate, payload);
      }

      if (!user) {
        const guestMap = readGuestProgressMap();
        guestMap[issueDate] = payload;
        writeGuestProgressMap(guestMap);
        return;
      }

      setSyncState('saving');
      try {
        const ok = await saveWordSearchProgressToFirestore(issueDate, payload, user);
        setSyncState(ok ? 'saved' : 'idle');
      } catch {
        setSyncState('error');
      }
    },
    [isHard, issueDate, onProgressUpdated, puzzle.words.length, user]
  );

  const commitSelection = useCallback(
    (startCell, endCell) => {
      const cells = getLineCells(startCell.row, startCell.col, endCell.row, endCell.col);
      const remaining = puzzle.words.filter((w) => !foundSet.has(w));
      const matched = resolveSelectedWord(puzzle.grid, cells, remaining);

      if (matched) {
        const nextFound = [...foundWords, matched];
        setFoundWords(nextFound);
        setHintInfo(null);
        setSelectedMeaningWord(matched);
        setFeedbackMsg(
          nextFound.length >= puzzle.words.length
            ? `Solved all ${puzzle.words.length} words for ${issueDate}.`
            : `Found ${matched}`
        );
        updateSelection(null, null);
        persistProgress(nextFound, elapsedSeconds);
        return true;
      }

      if (cells.length >= 2) {
        setFeedbackMsg('Not on today’s word list.');
      }
      return false;
    },
    [
      elapsedSeconds,
      foundSet,
      foundWords,
      issueDate,
      persistProgress,
      puzzle.grid,
      puzzle.words,
      updateSelection,
    ]
  );

  const finalizePointerRelease = useCallback(
    (targetRow, targetCol) => {
      const currentAnchor = anchorCellRef.current;
      if (!isDraggingRef.current || !currentAnchor) return;

      isDraggingRef.current = false;
      setIsDragging(false);

      // Mobile touch browsers implicitly capture pointer events on the start button;
      // use tracked hoverCellRef if pointer moved across letters during drag.
      const resolvedEnd =
        dragMovedRef.current && hoverCellRef.current
          ? hoverCellRef.current
          : typeof targetRow === 'number' && typeof targetCol === 'number'
            ? { row: targetRow, col: targetCol }
            : hoverCellRef.current || currentAnchor;

      dragMovedRef.current = false;

      if (resolvedEnd.row === currentAnchor.row && resolvedEnd.col === currentAnchor.col) {
        // Stay locked on source letter for two-click selection mode
        const sourceLetter = puzzle.grid?.[currentAnchor.row]?.[currentAnchor.col] || '';
        setFeedbackMsg(`Source '${sourceLetter}' selected — tap or drag to the last letter.`);
        return;
      }

      commitSelection(currentAnchor, resolvedEnd);
      updateSelection(null, null);
    },
    [commitSelection, puzzle.grid, updateSelection]
  );

  // Global pointerup / pointercancel cleanup if finger or mouse releases outside grid or on gap
  useEffect(() => {
    if (!isDragging) return undefined;
    const onWindowUp = () => {
      finalizePointerRelease();
    };
    window.addEventListener('pointerup', onWindowUp);
    window.addEventListener('pointercancel', onWindowUp);
    return () => {
      window.removeEventListener('pointerup', onWindowUp);
      window.removeEventListener('pointercancel', onWindowUp);
    };
  }, [isDragging, finalizePointerRelease]);

  const handleCellPointerDown = (row, col, e) => {
    if (e && typeof e.button === 'number' && e.button !== 0) return;
    if (isCompleted) return;

    const currentAnchor = anchorCellRef.current;
    if (currentAnchor && !isDraggingRef.current) {
      // Second click completes two-click selection, or clears anchor if tapping exact same source letter
      if (currentAnchor.row === row && currentAnchor.col === col) {
        updateSelection(null, null);
        setFeedbackMsg('');
        return;
      }
      commitSelection(currentAnchor, { row, col });
      updateSelection(null, null);
      return;
    }

    const source = { row, col };
    dragMovedRef.current = false;
    isDraggingRef.current = true;
    updateSelection(source, source);
    setIsDragging(true);

    const sourceLetter = puzzle.grid?.[row]?.[col] || '';
    setFeedbackMsg(`Source '${sourceLetter}' highlighted — drag or tap the ending letter.`);
  };

  const handleCellPointerEnter = (row, col) => {
    if (!isDraggingRef.current && !anchorCellRef.current) return;
    if (
      anchorCellRef.current &&
      (anchorCellRef.current.row !== row || anchorCellRef.current.col !== col)
    ) {
      dragMovedRef.current = true;
    }
    hoverCellRef.current = { row, col };
    setHoverCell({ row, col });
  };

  // Supports mobile touch dragging even when touch pointer stays implicitly captured on start cell
  const handleGridPointerMove = (e) => {
    if (!isDraggingRef.current || !anchorCellRef.current) return;
    if (typeof document.elementFromPoint !== 'function') return;
    const el = document.elementFromPoint(e.clientX, e.clientY);
    const cellEl = el?.closest?.('[data-row][data-col]');
    if (!cellEl) return;
    const r = Number(cellEl.getAttribute('data-row'));
    const c = Number(cellEl.getAttribute('data-col'));
    if (!Number.isInteger(r) || !Number.isInteger(c)) return;
    if (
      hoverCellRef.current?.row === r &&
      hoverCellRef.current?.col === c
    ) {
      return;
    }
    if (anchorCellRef.current.row !== r || anchorCellRef.current.col !== c) {
      dragMovedRef.current = true;
    }
    hoverCellRef.current = { row: r, col: c };
    setHoverCell({ row: r, col: c });
  };

  const handleCellPointerUp = (row, col, e) => {
    e?.stopPropagation?.();
    finalizePointerRelease(row, col);
  };

  const handleCellKeyDown = (row, col, e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    e.preventDefault();
    if (isCompleted) return;
    const currentAnchor = anchorCellRef.current;
    if (!currentAnchor) {
      const source = { row, col };
      updateSelection(source, source);
      const sourceLetter = puzzle.grid?.[row]?.[col] || '';
      setFeedbackMsg(`Source '${sourceLetter}' selected — press Enter on the last letter.`);
    } else if (currentAnchor.row === row && currentAnchor.col === col) {
      updateSelection(null, null);
      setFeedbackMsg('');
    } else {
      commitSelection(currentAnchor, { row, col });
      updateSelection(null, null);
    }
  };

  const handleShowHint = () => {
    const remaining = puzzle.words.filter((w) => !foundSet.has(w));
    if (!remaining.length) return;
    const target = remaining[0];
    const coords = puzzle.placements[target] || [];
    if (!coords.length) return;
    const first = coords[0];
    const dir = describePlacementDirection(coords);
    setHintInfo({
      word: target,
      row: first.row,
      col: first.col,
      direction: dir,
    });
    setFeedbackMsg(
      `Hint for ${target}: starts at Row ${first.row + 1}, Col ${first.col + 1} (${dir}).`
    );
  };

  const handleResetPuzzle = () => {
    setFoundWords([]);
    setElapsedSeconds(0);
    updateSelection(null, null);
    isDraggingRef.current = false;
    dragMovedRef.current = false;
    setIsDragging(false);
    setHintInfo(null);
    setFeedbackMsg('Board cleared for a fresh run.');
    persistProgress([], 0);
  };

  const { solvedCount, streak } = useMemo(
    () => computeWordSearchStreak(progressMap, issueDates),
    [progressMap, issueDates]
  );

  const activeMeaningWord =
    selectedMeaningWord && puzzle.words.includes(selectedMeaningWord)
      ? selectedMeaningWord
      : puzzle.words[0] || null;
  const activeMeaningText = activeMeaningWord
    ? lookupWordMeaning(activeMeaningWord, effectiveMeanings)
    : '';

  return (
    <section
      id="daily-word-search"
      className="ws-section"
      aria-label={`Daily Word Search for ${issueDate}`}
    >
      <header className="ws-header">
        <div className="ws-title-group">
          <p className="ws-kicker">
            DAILY WORD SEARCH &middot; {issueDate} &middot; {puzzle.size}&times;{puzzle.size}
          </p>
          <h2 className="ws-heading">{themeTitle || 'Editorial Word Search'}</h2>
          <p className="ws-instructions">
            Words run across, down, diagonal{diagonalCount > 0 ? ` (${diagonalCount} diagonal)` : ''}, and backwards. Tap first &amp; last letter, or drag straight across.
          </p>
        </div>

        <div className="ws-metrics-bar">
          <div className="ws-difficulty-toggle" role="group" aria-label="Word Search difficulty">
            {['standard', 'hard'].map((key) => {
              const cfg = WORD_SEARCH_DIFFICULTIES[key];
              const active = difficulty === key;
              return (
                <button
                  key={key}
                  type="button"
                  className={`ws-difficulty-btn ${active ? 'active' : ''}`}
                  aria-pressed={active}
                  title={cfg.description}
                  onClick={() => handleChangeDifficulty(key)}
                >
                  {cfg.label}
                </button>
              );
            })}
          </div>
          <div className="ws-metric-box">
            <span className="ws-metric-label">Found</span>
            <strong className="ws-metric-value">
              {foundWords.length} / {puzzle.words.length}
            </strong>
          </div>
          <div className="ws-metric-box">
            <span className="ws-metric-label">Time</span>
            <strong className="ws-metric-value">{formatDuration(elapsedSeconds)}</strong>
          </div>
          {user && (
            <div className="ws-metric-box">
              <span className="ws-metric-label">Record</span>
              <strong className="ws-metric-value">
                {solvedCount} solved{streak > 0 ? ` · ${streak}d streak` : ''}
              </strong>
            </div>
          )}
        </div>
      </header>

      <div className="ws-workspace">
        <div
          ref={gridRef}
          className={`ws-grid ${isHard ? 'ws-grid--hard' : ''}`}
          role="grid"
          aria-label="Word search letter grid"
          style={{ gridTemplateColumns: `repeat(${puzzle.size}, minmax(0, 1fr))` }}
          onPointerMove={handleGridPointerMove}
          onPointerLeave={() => {
            if (!isDraggingRef.current && anchorCellRef.current) {
              setHoverCell(anchorCellRef.current);
              hoverCellRef.current = anchorCellRef.current;
            }
          }}
        >
          {puzzle.grid.map((rowArr, rIdx) =>
            rowArr.map((letter, cIdx) => {
              const key = `${rIdx}:${cIdx}`;
              const isAnchor = anchorCell?.row === rIdx && anchorCell?.col === cIdx;
              const isSelected = activeKeySet.has(key);
              const foundClass = foundCellClassMap.get(key) || '';
              const isHintCell = hintInfo && hintInfo.row === rIdx && hintInfo.col === cIdx;
              return (
                <button
                  key={key}
                  type="button"
                  role="gridcell"
                  data-row={rIdx}
                  data-col={cIdx}
                  aria-label={`Row ${rIdx + 1} Column ${cIdx + 1}: ${letter}`}
                  aria-pressed={isSelected || Boolean(foundClass)}
                  className={[
                    'ws-cell',
                    foundClass,
                    isHintCell ? 'ws-cell--hint' : '',
                    isSelected ? 'ws-cell--selected' : '',
                    isAnchor ? 'ws-cell--anchor' : '',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                  onPointerDown={(e) => handleCellPointerDown(rIdx, cIdx, e)}
                  onPointerEnter={() => handleCellPointerEnter(rIdx, cIdx)}
                  onPointerUp={(e) => handleCellPointerUp(rIdx, cIdx, e)}
                  onKeyDown={(e) => handleCellKeyDown(rIdx, cIdx, e)}
                >
                  {letter}
                </button>
              );
            })
          )}
        </div>

        <aside className="ws-sidebar" aria-label="Target word bank and puzzle controls">
          <div className="ws-wordbank-head">
            <h3 className="ws-wordbank-title">Words to Find</h3>
            {user ? (
              <span className="ws-sync-label">
                {syncState === 'saving'
                  ? 'Saving...'
                  : syncState === 'error'
                    ? 'Sync retry queued'
                    : 'Synced to account'}
              </span>
            ) : (
              onOpenSettings && (
                <button
                  type="button"
                  className="ws-signin-link"
                  onClick={onOpenSettings}
                >
                  Sign in to save progress
                </button>
              )
            )}
          </div>

          <ul className="ws-word-list">
            {puzzle.words.map((word) => {
              const idx = foundWords.indexOf(word);
              const solved = idx !== -1;
              const isMeaningActive = activeMeaningWord === word;
              return (
                <li key={word} className="ws-word-list-row">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedMeaningWord(word);
                      setShowAllMeanings(false);
                    }}
                    className={`ws-word-item ${solved ? 'ws-word-item--solved' : ''} ${
                      isMeaningActive ? 'ws-word-item--inspecting' : ''
                    }`}
                    aria-pressed={isMeaningActive}
                    title="Tap to view word meaning"
                  >
                    <span className="ws-word-check" aria-hidden="true">
                      {solved ? '✓' : '·'}
                    </span>
                    <span className="ws-word-text">{word}</span>
                  </button>
                </li>
              );
            })}
          </ul>

          {activeMeaningWord && (
            <div className="ws-meaning-box" aria-live="polite">
              <div className="ws-meaning-head">
                <span className="ws-meaning-word">{activeMeaningWord}</span>
                <button
                  type="button"
                  className="ws-meaning-toggle"
                  onClick={() => setShowAllMeanings((prev) => !prev)}
                >
                  {showAllMeanings ? 'Single meaning' : 'All meanings'}
                </button>
              </div>
              {showAllMeanings ? (
                <dl className="ws-all-meanings-list">
                  {puzzle.words.map((w) => (
                    <div key={w} className="ws-all-meanings-row">
                      <dt>{w}</dt>
                      <dd>{lookupWordMeaning(w, effectiveMeanings) || 'Literary vocabulary entry.'}</dd>
                    </div>
                  ))}
                </dl>
              ) : (
                <p className="ws-meaning-def">
                  {activeMeaningText || 'Tap any word above to view its definition.'}
                </p>
              )}
            </div>
          )}

          {feedbackMsg && (
            <p className="ws-feedback" role="status" aria-live="polite">
              {feedbackMsg}
            </p>
          )}

          {isCompleted && (
            <div className="ws-victory-box">
              <strong>Edition Puzzle Complete</strong>
              <span>
                Finished in {formatDuration(elapsedSeconds)}.
                {user
                  ? ' Saved to your reader archive.'
                  : ' Sign in via Settings to keep a cross-device streak.'}
              </span>
            </div>
          )}

          <div className="ws-actions-row">
            <button
              type="button"
              className="ws-btn"
              onClick={handleShowHint}
              disabled={isCompleted}
            >
              Hint
            </button>
            <button
              type="button"
              className="ws-btn ws-btn--ghost"
              onClick={handleResetPuzzle}
            >
              Reset
            </button>
          </div>
        </aside>
      </div>
    </section>
  );
}
