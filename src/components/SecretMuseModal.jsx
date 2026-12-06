import { useState, useEffect, useRef, useCallback } from 'react';
import './SecretMuseModal.css';

const SECRET_VERSES = [
  {
    text: 'Every unread book on your shelf is just a quiet friend waiting for rain.',
    tag: 'Pocket Note I',
  },
  {
    text: 'Write the sentence you were afraid to admit at noon; keep only the half that trembles.',
    tag: 'Pocket Note II',
  },
  {
    text: 'Between two chapters of silence, a single comma holds an entire season.',
    tag: 'Pocket Note III',
  },
  {
    text: 'The lantern does not argue with the fog—it simply stays lit until morning.',
    tag: 'Pocket Note IV',
  },
  {
    text: 'Read slowly enough to hear the ink dry on the second syllable.',
    tag: 'Pocket Note V',
  },
  {
    text: 'Some stories end on the page; the best ones follow you into the kitchen for tea.',
    tag: 'Pocket Note VI',
  },
  {
    text: 'Even an old clock keeps honest time twice a day, out of stubbornness alone.',
    tag: 'Pocket Note VII',
  },
  {
    text: 'In Tamil verse, one short line can carry an ocean if you leave room for breath.',
    tag: 'Pocket Note VIII',
  },
];

function playTypeTick(audioCtxRef, isBell = false) {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    if (!audioCtxRef.current) {
      audioCtxRef.current = new AudioCtx();
    }
    const ctx = audioCtxRef.current;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    if (isBell) {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(1180, now);
      gain.gain.setValueAtTime(0.05, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.35);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.36);
    } else {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(240 + Math.random() * 90, now);
      gain.gain.setValueAtTime(0.028, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.03);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.035);
    }
  } catch {
    // Web Audio unavailable
  }
}

export default function SecretMuseModal({ isOpen, onClose, onRandomRead, onOpenStrayInk }) {
  const [verseIdx, setVerseIdx] = useState(() => Math.floor(Math.random() * SECRET_VERSES.length));
  const [typedCount, setTypedCount] = useState(0);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const audioCtxRef = useRef(null);

  const currentVerse = SECRET_VERSES[verseIdx];

  const drawNextVerse = useCallback(() => {
    setVerseIdx((prev) => (prev + 1 + Math.floor(Math.random() * (SECRET_VERSES.length - 1))) % SECRET_VERSES.length);
    setTypedCount(0);
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    setTypedCount(0);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      setTypedCount(currentVerse.text.length);
      return undefined;
    }

    if (typedCount >= currentVerse.text.length) return undefined;

    const timer = setTimeout(() => {
      const next = typedCount + 1;
      setTypedCount(next);
      if (soundEnabled) {
        if (next === currentVerse.text.length) {
          playTypeTick(audioCtxRef, true);
        } else if (currentVerse.text[next - 1] !== ' ' && next % 2 === 0) {
          playTypeTick(audioCtxRef, false);
        }
      }
    }, 28);

    return () => clearTimeout(timer);
  }, [isOpen, typedCount, currentVerse.text, soundEnabled]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const revealedText = currentVerse.text.slice(0, typedCount);
  const isDone = typedCount >= currentVerse.text.length;

  return (
    <div className="secret-muse-backdrop" onClick={onClose} role="dialog" aria-modal="true" aria-label="The Midnight Typewriter">
      <div className="secret-muse-card" onClick={(e) => e.stopPropagation()}>
        <div className="secret-muse-top">
          <span className="secret-muse-tag">{currentVerse.tag}</span>
          <div className="secret-muse-top-actions">
            <button
              type="button"
              className="secret-muse-icon-btn"
              onClick={() => setSoundEnabled((prev) => !prev)}
            >
              {soundEnabled ? 'Sound on' : 'Muted'}
            </button>
            <button
              type="button"
              className="secret-muse-close"
              onClick={onClose}
              aria-label="Close secret drawer"
            >
              ✕
            </button>
          </div>
        </div>

        <p className="secret-muse-quote">
          &ldquo;{revealedText}
          {!isDone && <span className="secret-muse-caret" aria-hidden="true">|</span>}
          {isDone && <>&rdquo;</>}
        </p>

        <div className="secret-muse-actions">
          <button type="button" className="secret-muse-btn-primary" onClick={drawNextVerse}>
            Another line
          </button>
          {onRandomRead && (
            <button
              type="button"
              className="secret-muse-btn-secondary"
              onClick={() => {
                onClose();
                onRandomRead();
              }}
            >
              Surprise story →
            </button>
          )}
          {onOpenStrayInk && (
            <button
              type="button"
              className="secret-muse-btn-secondary"
              onClick={() => {
                onClose();
                onOpenStrayInk();
              }}
            >
              Stray Ink ↗
            </button>
          )}
        </div>

        <p className="secret-muse-hint">
          Found the hidden typewriter · Type &ldquo;muse&rdquo; anytime
        </p>
      </div>
    </div>
  );
}
