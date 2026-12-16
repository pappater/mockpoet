import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { POCKET_NOTES } from '../data/pocketNotes';
import './SecretMuseModal.css';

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

export default function SecretMuseModal({
  isOpen,
  onClose,
  onRandomRead,
  onOpenStrayInk,
  onOpenCollection = null,
  initialNoteId = null,
}) {
  const [noteIdx, setNoteIdx] = useState(() => Math.floor(Math.random() * POCKET_NOTES.length));
  const [typedCount, setTypedCount] = useState(0);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [copied, setCopied] = useState(false);
  const audioCtxRef = useRef(null);

  const currentNote = useMemo(() => POCKET_NOTES[noteIdx] || POCKET_NOTES[0], [noteIdx]);

  const selectNote = useCallback((idx) => {
    setNoteIdx(idx);
    setTypedCount(0);
    setCopied(false);
  }, []);

  const drawNextNote = useCallback(() => {
    setNoteIdx((prev) => (prev + 1 + Math.floor(Math.random() * (POCKET_NOTES.length - 1))) % POCKET_NOTES.length);
    setTypedCount(0);
    setCopied(false);
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    if (initialNoteId) {
      const matched = POCKET_NOTES.findIndex((n) => n.id === initialNoteId);
      if (matched >= 0) {
        setNoteIdx(matched);
      }
    }
    setTypedCount(0);
    setCopied(false);
  }, [isOpen, initialNoteId]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      setTypedCount(currentNote.text.length);
      return undefined;
    }

    if (typedCount >= currentNote.text.length) return undefined;

    const timer = setTimeout(() => {
      const next = typedCount + 1;
      setTypedCount(next);
      if (soundEnabled) {
        if (next === currentNote.text.length) {
          playTypeTick(audioCtxRef, true);
        } else if (currentNote.text[next - 1] !== ' ' && next % 2 === 0) {
          playTypeTick(audioCtxRef, false);
        }
      }
    }, 22);

    return () => clearTimeout(timer);
  }, [isOpen, typedCount, currentNote.text, soundEnabled]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const handleCopy = async () => {
    const snippet = `${currentNote.title}\n"${currentNote.text}"\n— ${currentNote.reflection}`;
    try {
      await navigator.clipboard.writeText(snippet);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  if (!isOpen) return null;

  const revealedText = currentNote.text.slice(0, typedCount);
  const isDone = typedCount >= currentNote.text.length;

  return (
    <div className="secret-muse-backdrop" onClick={onClose} role="dialog" aria-modal="true" aria-label="Pocket Notes Notebook">
      <div className="secret-muse-card" onClick={(e) => e.stopPropagation()}>
        <div className="secret-muse-top">
          <div className="secret-muse-meta">
            <span className="secret-muse-tag">
              Pocket Note {currentNote.roman} · {currentNote.category}
            </span>
            <h2 className="secret-muse-title">{currentNote.title}</h2>
          </div>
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
              aria-label="Close Pocket Notes"
            >
              ✕
            </button>
          </div>
        </div>

        <div className="secret-muse-body-grid">
          <aside className="secret-muse-index" aria-label="Pocket Notes index">
            <div className="secret-muse-index-head">
              <span>NOTEBOOK INDEX</span>
              <span>{POCKET_NOTES.length} NOTES</span>
            </div>
            <div className="secret-muse-index-list">
              {POCKET_NOTES.map((note, idx) => (
                <button
                  key={note.id}
                  type="button"
                  className={`secret-muse-index-item ${idx === noteIdx ? 'active' : ''}`}
                  onClick={() => selectNote(idx)}
                >
                  <span className="secret-muse-item-roman">{note.roman}</span>
                  <span className="secret-muse-item-copy">
                    <strong>{note.title}</strong>
                    <small>{note.category}</small>
                  </span>
                </button>
              ))}
            </div>
          </aside>

          <div className="secret-muse-stage">
            <blockquote className="secret-muse-quote">
              &ldquo;{revealedText}
              {!isDone && <span className="secret-muse-caret" aria-hidden="true">|</span>}
              {isDone && <>&rdquo;</>}
            </blockquote>

            <p className={`secret-muse-reflection ${isDone ? 'visible' : ''}`}>
              {currentNote.reflection}
            </p>

            <div className="secret-muse-actions">
              <button type="button" className="secret-muse-btn-primary" onClick={drawNextNote}>
                Another note
              </button>
              <button type="button" className="secret-muse-btn-outline" onClick={handleCopy}>
                {copied ? 'Copied' : 'Copy note'}
              </button>
              {onOpenCollection && currentNote.relatedKey && (
                <button
                  type="button"
                  className="secret-muse-btn-secondary"
                  onClick={() => {
                    onClose();
                    onOpenCollection(currentNote.relatedKey);
                  }}
                >
                  {currentNote.relatedLabel} →
                </button>
              )}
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
          </div>
        </div>

        <p className="secret-muse-hint">
          Pocket Notes also appear daily in your Email Digest · Type &ldquo;muse&rdquo; anytime
        </p>
      </div>
    </div>
  );
}
