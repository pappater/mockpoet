import { useState, useEffect, useMemo } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import BitmapHalftone from '../components/BitmapHalftone';
import {
  buildDailyBitmapCatalog,
  createUniqueVisitSeed,
  loadEnrichedBitmapCatalog,
} from '../services/bitmapCatalogService';
import './DailyBitmaps.css';

const PRINT_MODES = [
  { key: 'crisp', label: 'Crisp' },
  { key: 'reverie', label: 'Reverie' },
  { key: 'misprint', label: 'Misprint' },
  { key: 'boil', label: 'Boil' },
];

export default function DailyBitmaps() {
  const { bitmapDate } = useParams();
  const navigate = useNavigate();

  const [plates, setPlates] = useState(() => buildDailyBitmapCatalog());
  const [printMode, setPrintMode] = useState('crisp');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [pulseCount, setPulseCount] = useState(0);
  const [visitSeedOffset, setVisitSeedOffset] = useState(() => createUniqueVisitSeed(17));
  const [zoom, setZoom] = useState(1);

  useEffect(() => {
    let cancelled = false;
    loadEnrichedBitmapCatalog()
      .then((enriched) => {
        if (!cancelled && Array.isArray(enriched) && enriched.length) {
          setPlates(enriched);
        }
      })
      .catch(() => {
        // Deterministic 30+ catalog is already loaded synchronously
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const activeIndex = useMemo(() => {
    if (!plates.length) return -1;
    if (bitmapDate === 'pond') {
      const pondIdx = plates.findIndex((p) => p.sceneKey === 'bayer_pond');
      if (pondIdx !== -1) return pondIdx;
    }
    if (bitmapDate) {
      const idx = plates.findIndex((p) => p.date === bitmapDate);
      if (idx !== -1) return idx;
    }
    return 0;
  }, [plates, bitmapDate]);

  const activePlate = activeIndex >= 0 ? plates[activeIndex] : null;

  const activeDate = activePlate?.date || '';
  const defaultMode = activePlate?.printModeDefault || 'crisp';

  useEffect(() => {
    if (activeDate) {
      document.title = `Daily Illustration #${activePlate.plateNumber} (${activeDate}) — mockpoet`;
      setPrintMode(defaultMode);
      setZoom(1);
    } else {
      document.title = 'Daily Illustrations — mockpoet';
    }
  }, [activeDate, defaultMode, activePlate?.plateNumber]);

  const categories = useMemo(() => {
    const uniq = Array.from(new Set(plates.map((p) => p.category)));
    return ['all', ...uniq];
  }, [plates]);

  const filteredPlates = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return plates.filter((p) => {
      if (categoryFilter !== 'all' && p.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        p.sceneLabel.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        (p.caption || '').toLowerCase().includes(q) ||
        (p.collectionTitle || '').toLowerCase().includes(q) ||
        p.date.includes(q) ||
        String(p.plateNumber).includes(q)
      );
    });
  }, [plates, categoryFilter, searchQuery]);

  const selectPlate = (targetDate) => {
    navigate(`/bitmaps/${targetDate}`);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOlder = () => {
    if (activeIndex >= 0 && activeIndex < plates.length - 1) {
      selectPlate(plates[activeIndex + 1].date);
    }
  };

  const handleNewer = () => {
    if (activeIndex > 0) {
      selectPlate(plates[activeIndex - 1].date);
    }
  };

  const stepZoom = (delta) => {
    setZoom((prev) => Math.max(1, Math.min(4, Math.round((prev + delta) * 10) / 10)));
  };

  return (
    <main className="bitmaps-page">
      <div className="bitmaps-shell">
        <header className="bitmaps-page-header">
          <div className="bitmaps-header-copy">
            <div className="checkerboard-header">
              <span className="checker-tile checker-tile--ink">DAILY ARTWORK STUDIO</span>
              <span className="checker-tile">{plates.length} DAILY PLATES</span>
              <span className="checker-tile">UNIQUE EVERY VISIT</span>
            </div>
            <h1 className="bitmaps-page-title">Daily Animated Illustrations</h1>
            <p className="bitmaps-page-subtitle">
              Animated monochrome ink studies generated uniquely for each visit.
              Click the canvas for water ripples, double-click or use +/− to zoom in, and drag when zoomed.
            </p>
          </div>
        </header>

        {activePlate && (
          <section className="bitmap-stage-grid" aria-label="Featured daily illustration">
            <div className="bitmap-stage-canvas-box">
              <div className="bitmap-stage-topbar">
                <span>
                  PLATE #{String(activePlate.plateNumber).padStart(2, '0')} · {activePlate.isToday ? `TODAY (${activePlate.date})` : activePlate.date}
                </span>
                <span>{activePlate.sceneLabel.toUpperCase()}</span>
              </div>

              <div className="bitmap-stage-viewport">
                <BitmapHalftone
                  key={`${activePlate.date}-${printMode}`}
                  scene={activePlate.sceneKey}
                  seed={activePlate.seed + visitSeedOffset}
                  printMode={printMode}
                  width={560}
                  height={340}
                  bufferWidth={132}
                  bufferHeight={82}
                  zoomable={true}
                  zoom={zoom}
                  onZoomChange={setZoom}
                  onPulse={() => setPulseCount((c) => c + 1)}
                  className="bitmap-stage-canvas"
                  ariaLabel={`${activePlate.title} — animated ink illustration (${zoom.toFixed(1)}x zoom)`}
                />

                <div className="bitmap-zoom-hud" role="group" aria-label="Illustration zoom controls">
                  <button
                    type="button"
                    className="bitmap-zoom-btn"
                    onClick={() => stepZoom(-0.5)}
                    disabled={zoom <= 1}
                    aria-label="Zoom out"
                    title="Zoom out"
                  >
                    −
                  </button>
                  <button
                    type="button"
                    className="bitmap-zoom-btn bitmap-zoom-readout"
                    onClick={() => setZoom(1)}
                    disabled={zoom <= 1}
                    aria-label="Reset zoom to 1x"
                    title="Reset zoom"
                  >
                    {zoom.toFixed(1)}×
                  </button>
                  <button
                    type="button"
                    className="bitmap-zoom-btn"
                    onClick={() => stepZoom(0.5)}
                    disabled={zoom >= 4}
                    aria-label="Zoom in"
                    title="Zoom in"
                  >
                    +
                  </button>
                </div>
              </div>

              <div className="bitmap-mode-bar" role="group" aria-label="Ink style">
                <span className="bitmap-mode-label">INK STYLE</span>
                <div className="bitmap-mode-tabs">
                  {PRINT_MODES.map((m) => (
                    <button
                      key={m.key}
                      type="button"
                      className={`bitmap-mode-btn ${printMode === m.key ? 'active' : ''}`}
                      onClick={() => setPrintMode(m.key)}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
                <div className="bitmap-stage-actions">
                  <button
                    type="button"
                    className="bitmap-pulse-btn"
                    onClick={() => setVisitSeedOffset(createUniqueVisitSeed(pulseCount + 1))}
                  >
                    New Variation
                  </button>
                  <button
                    type="button"
                    className="bitmap-pulse-btn"
                    onClick={() => setPulseCount((c) => c + 1)}
                  >
                    Send Pulse
                  </button>
                </div>
              </div>
            </div>

            <aside className="bitmap-stage-details">
              <div className="bitmap-spec-list">
                <div className="bitmap-spec-row">
                  <span className="bitmap-spec-k">SERIES TITLE</span>
                  <h2 className="bitmap-stage-title">{activePlate.title}</h2>
                </div>
                <div className="bitmap-spec-row">
                  <span className="bitmap-spec-k">CATEGORY</span>
                  <strong>{activePlate.category}</strong>
                </div>
                <div className="bitmap-spec-row">
                  <span className="bitmap-spec-k">MEDIUM</span>
                  <strong>Animated Monochrome Ink</strong>
                </div>
                <div className="bitmap-spec-row">
                  <span className="bitmap-spec-k">PAIRED COLLECTION</span>
                  <Link to={`/reader/${activePlate.collectionKey}`} className="bitmap-inline-link">
                    {activePlate.collectionTitle} ↗
                  </Link>
                </div>
              </div>

              <p className="bitmap-stage-caption">{activePlate.caption}</p>

              <div className="bitmap-stage-links">
                <Link to={`/digest/${activePlate.date}`} className="bitmap-nav-btn">
                  Open Digest Issue ↗
                </Link>
                <Link to={`/word-search/${activePlate.date}`} className="bitmap-nav-btn">
                  Open Daily Word Search ↗
                </Link>
              </div>

              <div className="bitmap-date-stepper" aria-label="Step between daily illustrations">
                <button
                  type="button"
                  className="bitmap-step-btn"
                  onClick={handleOlder}
                  disabled={activeIndex < 0 || activeIndex >= plates.length - 1}
                >
                  &larr; Previous Day
                </button>
                <select
                  className="bitmap-date-select"
                  aria-label="Choose illustration edition date"
                  value={activePlate.date}
                  onChange={(e) => selectPlate(e.target.value)}
                >
                  {plates.map((p) => (
                    <option key={p.date} value={p.date}>
                      #{p.plateNumber} · {p.date}{p.isToday ? ' (Today)' : ''}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  className="bitmap-step-btn"
                  onClick={handleNewer}
                  disabled={activeIndex <= 0}
                >
                  Next Day &rarr;
                </button>
              </div>
            </aside>
          </section>
        )}

        <section className="bitmaps-archive-section" aria-label="30-day animated illustration archive">
          <div className="bitmaps-archive-header">
            <div>
              <h2 className="bitmaps-archive-heading">Daily Plate Index ({plates.length} Editions)</h2>
              <p className="bitmaps-archive-sub">
                A new animated plate is added automatically every day. Click any card to inspect full-size.
              </p>
            </div>

            <div className="bitmaps-archive-controls">
              <div className="bitmaps-filter-tabs" role="tablist" aria-label="Filter illustrations by category">
                {categories.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    role="tab"
                    aria-selected={categoryFilter === cat}
                    className={`bitmaps-filter-tab ${categoryFilter === cat ? 'active' : ''}`}
                    onClick={() => setCategoryFilter(cat)}
                  >
                    {cat === 'all' ? 'All' : cat}
                  </button>
                ))}
              </div>
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search plate, motif, caption, date…"
                aria-label="Search daily illustrations"
                className="bitmaps-archive-search"
              />
            </div>
          </div>

          <div className="bitmaps-grid">
            {filteredPlates.map((plate) => {
              const isSelected = plate.date === activePlate?.date;
              return (
                <button
                  key={plate.date}
                  type="button"
                  onClick={() => selectPlate(plate.date)}
                  className={`bitmap-card ${isSelected ? 'is-active' : ''}`}
                  aria-current={isSelected ? 'date' : undefined}
                >
                  <div className="bitmap-card-head">
                    <span>#{String(plate.plateNumber).padStart(2, '0')}</span>
                    <span>{plate.isToday ? 'Today' : plate.date}</span>
                  </div>
                  <div className="bitmap-card-canvas-wrap">
                    <BitmapHalftone
                      scene={plate.sceneKey}
                      seed={plate.seed + visitSeedOffset}
                      printMode={plate.printModeDefault}
                      width={260}
                      height={150}
                      interactive={false}
                      className="bitmap-card-canvas"
                      ariaLabel={`${plate.title} thumbnail`}
                    />
                  </div>
                  <div className="bitmap-card-foot">
                    <strong>{plate.title}</strong>
                    <span>{plate.category} · {isSelected ? 'Viewing' : 'Inspect →'}</span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      </div>
    </main>
  );
}
