import { useState, useEffect, useMemo, useRef } from 'react';
import {
  buildWordSearchPuzzle,
  getLineCells,
  resolveSelectedWord,
  describePlacementDirection,
  computeWordSearchStreak,
} from '../utils/wordSearchGenerator';
import { saveWordSearchProgressToFirestore } from '../services/firestoreService';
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
  user = null,
  onOpenSettings = null,
  progressMap = {},
  onProgressUpdated = null,
  issueDates = [],
}) {
  const puzzle = useMemo(
    () => buildWordSearchPuzzle(issueDate || '2026-12-07', targetWords, 12),
    [issueDate, targetWords]
  );

  const savedEntry = progressMap?.[issueDate] || null;
  const [foundWords, setFoundWords] = useState([]);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [anchorCell, setAnchorCell] = useState(null);
  const [hoverCell, setHoverCell] = useState(null);
  const [isDragging, setIsDragging] = useState(false);
  const [hintInfo, setHintInfo] = useState(null);
  const [feedbackMsg, setFeedbackMsg] = useState('');
  const [syncState, setSyncState] = useState('idle');

  const gridRef = useRef(null);
  const foundSet = useMemo(() => new Set(foundWords), [foundWords]);
  const isCompleted = puzzle.words.length > 0 && foundWords.length >= puzzle.words.length;

  // Hydrate when issueDate or Firestore/guest savedEntry updates
  useEffect(() => {
    if (savedEntry) {
      const validSaved = (savedEntry.foundWords || []).filter((w) => puzzle.words.includes(w));
      setFoundWords(validSaved);
      setElapsedSeconds(Number(savedEntry.elapsedSeconds) || 0);
    } else if (!user) {
      const guest = readGuestProgressMap()?.[issueDate];
      const validGuest = (guest?.foundWords || []).filter((w) => puzzle.words.includes(w));
      setFoundWords(validGuest);
      setElapsedSeconds(Number(guest?.elapsedSeconds) || 0);
    } else {
      setFoundWords([]);
      setElapsedSeconds(0);
    }
    setAnchorCell(null);
    setHoverCell(null);
    setIsDragging(false);
    setHintInfo(null);
    setFeedbackMsg('');
    setSyncState('idle');
  }, [issueDate, savedEntry, user, puzzle.words]);

  // Quiet elapsed counter while puzzle is open and unfinished
  useEffect(() => {
    if (isCompleted || !puzzle.words.length) return undefined;
    const id = setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(id);
  }, [isCompleted, puzzle.words.length, issueDate]);

  // Global pointerup cleanup in case pointer releases outside grid
  useEffect(() => {
    if (!isDragging) return undefined;
    const onWindowUp = () => {
      setIsDragging(false);
    };
    window.addEventListener('pointerup', onWindowUp);
    return () => window.removeEventListener('pointerup', onWindowUp);
  }, [isDragging]);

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

  const persistProgress = async (nextFoundWords, nextElapsed) => {
    const completed = puzzle.words.length > 0 && nextFoundWords.length >= puzzle.words.length;
    const payload = {
      puzzleDate: issueDate,
      foundWords: nextFoundWords,
      totalWords: puzzle.words.length,
      completed,
      elapsedSeconds: nextElapsed,
    };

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
  };

  const commitSelection = (startCell, endCell) => {
    const cells = getLineCells(startCell.row, startCell.col, endCell.row, endCell.col);
    const remaining = puzzle.words.filter((w) => !foundSet.has(w));
    const matched = resolveSelectedWord(puzzle.grid, cells, remaining);

    if (matched) {
      const nextFound = [...foundWords, matched];
      setFoundWords(nextFound);
      setHintInfo(null);
      setFeedbackMsg(
        nextFound.length >= puzzle.words.length
          ? `Solved all ${puzzle.words.length} words for ${issueDate}.`
          : `Found ${matched}`
      );
      setAnchorCell(null);
      setHoverCell(null);
      persistProgress(nextFound, elapsedSeconds);
      return true;
    }

    if (cells.length >= 2) {
      setFeedbackMsg('Not on today’s word list.');
    }
    return false;
  };

  const handleCellPointerDown = (row, col) => {
    if (isCompleted) return;
    if (anchorCell && !isDragging) {
      // Second click completes two-click selection unless user clicked exact same anchor
      if (anchorCell.row === row && anchorCell.col === col) {
        setAnchorCell(null);
        setHoverCell(null);
        setFeedbackMsg('');
        return;
      }
      commitSelection(anchorCell, { row, col });
      setAnchorCell(null);
      setHoverCell(null);
      return;
    }

    setAnchorCell({ row, col });
    setHoverCell({ row, col });
    setIsDragging(true);
    setFeedbackMsg('');
  };

  const handleCellPointerEnter = (row, col) => {
    if (!isDragging && !anchorCell) return;
    setHoverCell({ row, col });
  };

  const handleCellPointerUp = (row, col) => {
    if (!isDragging || !anchorCell) return;
    setIsDragging(false);
    if (anchorCell.row === row && anchorCell.col === col) {
      // Keep anchor active so user can use two-click mode
      setFeedbackMsg('Tap the last letter to complete this word.');
      return;
    }
    commitSelection(anchorCell, { row, col });
    setAnchorCell(null);
    setHoverCell(null);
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
    setAnchorCell(null);
    setHoverCell(null);
    setHintInfo(null);
    setFeedbackMsg('Board cleared for a fresh run.');
    persistProgress([], 0);
  };

  const { solvedCount, streak } = useMemo(
    () => computeWordSearchStreak(progressMap, issueDates),
    [progressMap, issueDates]
  );

  return (
    <section
      id="daily-word-search"
      className="ws-section"
      aria-label={`Daily Word Search for ${issueDate}`}
    >
      <header className="ws-header">
        <div className="ws-title-group">
          <p className="ws-kicker">DAILY WORD SEARCH &middot; {issueDate}</p>
          <h2 className="ws-heading">{themeTitle || 'Editorial Word Search'}</h2>
          <p className="ws-instructions">
            Drag across letters or tap the first and last letter of each hidden word.
          </p>
        </div>

        <div className="ws-metrics-bar">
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
          className="ws-grid"
          role="grid"
          aria-label="Word search letter grid"
          style={{ gridTemplateColumns: `repeat(${puzzle.size}, minmax(0, 1fr))` }}
          onPointerLeave={() => {
            if (!isDragging && anchorCell) {
              setHoverCell(anchorCell);
            }
          }}
        >
          {puzzle.grid.map((rowArr, rIdx) =>
            rowArr.map((letter, cIdx) => {
              const key = `${rIdx}:${cIdx}`;
              const isSelected = activeKeySet.has(key);
              const foundClass = foundCellClassMap.get(key) || '';
              const isHintCell = hintInfo && hintInfo.row === rIdx && hintInfo.col === cIdx;
              return (
                <button
                  key={key}
                  type="button"
                  role="gridcell"
                  aria-label={`Row ${rIdx + 1} Column ${cIdx + 1}: ${letter}`}
                  aria-pressed={isSelected || Boolean(foundClass)}
                  className={[
                    'ws-cell',
                    foundClass,
                    isSelected ? 'ws-cell--selected' : '',
                    isHintCell ? 'ws-cell--hint' : '',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                  onPointerDown={() => handleCellPointerDown(rIdx, cIdx)}
                  onPointerEnter={() => handleCellPointerEnter(rIdx, cIdx)}
                  onPointerUp={() => handleCellPointerUp(rIdx, cIdx)}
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
              return (
                <li
                  key={word}
                  className={`ws-word-item ${solved ? 'ws-word-item--solved' : ''}`}
                >
                  <span className="ws-word-check" aria-hidden="true">
                    {solved ? '✓' : '·'}
                  </span>
                  <span className="ws-word-text">{word}</span>
                </li>
              );
            })}
          </ul>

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
                {user ? ' Saved to your reader archive.' : ' Sign in via Settings to keep a cross-device streak.'}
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
