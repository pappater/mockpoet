import { buildWordSearchSpecForIssue, fetchDigestArchive } from './digestService';

export const WORD_SEARCH_EPOCH_DATE = '2026-10-19';
export const MIN_INITIAL_PUZZLES = 50;

const CURATED_THEMED_BANKS = [
  { theme: 'Sangam Landscapes & Coastal Verse', category: 'Tamil Heritage', words: ['KURINJI', 'MULLAI', 'MARUTHAM', 'NEITHAL', 'PALAI', 'SANGAM', 'KURAL', 'POETRY'] },
  { theme: 'Madras Harbour & Twilight Streets', category: 'Places', words: ['MYLAPORE', 'CHENNAI', 'MONSOON', 'LANTERN', 'VERANDA', 'BANYAN', 'CAUVERY', 'HARBOR'] },
  { theme: 'Letterpress & Broadsheet Craft', category: 'Print', words: ['FOLIO', 'INKWELL', 'TYPEFACE', 'MARGIN', 'PRINTER', 'PAPER', 'GALLEY', 'EDITION'] },
  { theme: 'Deep Space & Celestial Timing', category: 'Science', words: ['VOYAGER', 'ECLIPSE', 'HORIZON', 'COMPASS', 'SOLSTICE', 'MERIDIAN', 'QUARTZ', 'ZENITH'] },
  { theme: 'Rain, Earth & Monsoon Scent', category: 'Nature', words: ['PETRICHOR', 'SAARAL', 'THENDRAL', 'ANDHI', 'DRIZZLE', 'TERRACE', 'MOSS', 'RIVER'] },
  { theme: 'Silent Hours & Reading Rooms', category: 'Literature', words: ['MOUNAM', 'SONNET', 'ESSAY', 'CHAPTER', 'PROSE', 'ARCHIVE', 'READER', 'LETTER'] },
  { theme: 'Classical Tamil Architecture', category: 'Tamil Heritage', words: ['GOPURAM', 'MANDAPAM', 'CHOLA', 'BRONZE', 'TEMPLE', 'GRANITE', 'PILLAR', 'LAMP'] },
  { theme: 'Coffeehouse Notes & Marginalia', category: 'Print', words: ['NOTEBOOK', 'PENCIL', 'SCRIPT', 'JOURNAL', 'INDEX', 'FOOTNOTE', 'DRAFT', 'PREFACE'] },
  { theme: 'Ocean Currents & Maritime Charts', category: 'Geography', words: ['LAGOON', 'TIDE', 'ANCHOR', 'BEACON', 'ATOL', 'CURRENT', 'HARBOUR', 'SAILOR'] },
  { theme: 'Botanical Plates & Forest Canopy', category: 'Nature', words: ['JASMINE', 'INDIGO', 'MADDER', 'CANOPY', 'SPORES', 'ORCHID', 'FERN', 'CEDAR'] },
  { theme: 'Cinema Projection & Stage Craft', category: 'Cinema', words: ['CELLULOID', 'REEL', 'MATINEE', 'DIALOGUE', 'CURTAIN', 'CHORUS', 'SILENCE', 'SCREEN'] },
  { theme: 'Handloom Silk & Natural Dyes', category: 'Craft', words: ['WEAVER', 'KORVAI', 'COTTON', 'SILK', 'SPINDLE', 'BORDER', 'LOOM', 'OCHRE'] },
  { theme: 'Clockwork & Observatory Instruments', category: 'Science', words: ['PENDULUM', 'PRISM', 'LENS', 'CHRONICLE', 'OPTICS', 'STARLIGHT', 'TRANSIT', 'ORBIT'] },
  { theme: 'South Indian Culinary & Spice Lore', category: 'Culture', words: ['CARDAMOM', 'TAMARIND', 'GINGER', 'JAGGERY', 'ROAST', 'AROMA', 'VESSEL', 'SPICE'] },
  { theme: 'Open Source & Local-First Web', category: 'Technology', words: ['SQLITE', 'RISCV', 'PASSKEY', 'BROWSER', 'LOCAL', 'STATIC', 'KERNEL', 'TOKEN'] },
  { theme: 'Sabha Music & Acoustic Resonance', category: 'Arts', words: ['TANPURA', 'MRIDANGAM', 'RAGA', 'TALA', 'CADENCE', 'MELODY', 'FLUTE', 'RESONANT'] },
  { theme: 'Mountain Passes & Western Ghats', category: 'Places', words: ['NILGIRIS', 'VALLEY', 'SHOLA', 'TRAIL', 'MIST', 'RIDGE', 'SUMMIT', 'DAWN'] },
  { theme: 'Ancient Manuscripts & Palm Leaves', category: 'Tamil Heritage', words: ['OLAI', 'STYLUS', 'PALIMPSEST', 'SCRIBE', 'CODEX', 'SCROLL', 'GLOSS', 'COPPER'] },
  { theme: 'Atmospheric Phenomena & Sky', category: 'Nature', words: ['TWILIGHT', 'NIMBUS', 'ZEPHYR', 'FROST', 'EMBER', 'AURORA', 'HALCYON', 'SOLAR'] },
  { theme: 'Rare English Lexicon', category: 'Words', words: ['APRICITY', 'VELLEITY', 'SUSURRUS', 'LIMINAL', 'SONOROUS', 'PSITHURISM', 'LILT', 'SERENE'] },
  { theme: 'Independent Bookshops & Binding', category: 'Literature', words: ['STITCH', 'SPINE', 'ENDPAPER', 'IMPRINT', 'NOVEL', 'ANTHOLOGY', 'VERSE', 'SHELF'] },
  { theme: 'Cartography & Coastal Towns', category: 'Places', words: ['LISBON', 'KYOTO', 'OAXACA', 'PULICAT', 'THENI', 'ERODE', 'SALEM', 'MADURAI'] },
  { theme: 'Museum Galleries & Pigment', category: 'Arts', words: ['CANVAS', 'FRESCO', 'COBALT', 'SIENNA', 'PORTRAIT', 'TRIPTYCH', 'ETUDE', 'GALLERY'] },
  { theme: 'Early Printing & Vernacular Press', category: 'History', words: ['LEADTYPE', 'BROADSHEET', 'GAZETTE', 'PRESS', 'PAMPHLET', 'CIRCULAR', 'IMPRESS', 'CHRONOS'] },
  { theme: 'Quiet Cities at Dawn', category: 'Mood', words: ['ALLEY', 'BOULEVARD', 'BELLS', 'STEPWELL', 'FOUNTAIN', 'PLAZA', 'BENCH', 'SHADOW'] },
];

const EXTRA_WORD_POOL = [
  'ALMANAC', 'TIMBER', 'AMBER', 'HARVEST', 'MONOLITH', 'VERDANT', 'NOCTURNE', 'POETICS',
  'MANGROVE', 'SHOREBIRD', 'FLAMINGO', 'KAVERI', 'VAIGAI', 'TAMBRAPARNI', 'PALMYRA', 'NEEM',
  'VERNACULAR', 'EPIC', 'COUPLET', 'METRE', 'STANZA', 'BALLAD', 'ELEGY', 'LYRIC',
  'KILN', 'EARTHEN', 'TERRACOTTA', 'CERAMIC', 'GLAZE', 'PORCELAIN', 'MOSAIC', 'ARCHWAY',
  'TELEGRAPH', 'BEACON', 'SEXTANT', 'ASTROLABE', 'SUNDIAL', 'EQUINOX', 'APOGEE', 'NEBULA',
  'CYPRESS', 'BANYAN', 'TAMIL', 'VALLUVAR', 'KAVITHAI', 'NINAIVU', 'OLI', 'VENTILATOR',
];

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

function parseUtcDate(dateStr) {
  const [y, m, d] = String(dateStr || '').split('-').map(Number);
  return new Date(Date.UTC(y || 2026, (m || 1) - 1, d || 1));
}

function formatIsoDateUtc(dt) {
  return dt.toISOString().slice(0, 10);
}

function formatReadableDate(dateStr) {
  const dt = parseUtcDate(dateStr);
  return dt.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export function getTodayUtcDateStr(now = new Date()) {
  const dt = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  return formatIsoDateUtc(dt);
}

/**
 * Generates the daily Word Search catalog up to today's date.
 * - Starts with at least 50 initial puzzles ending on today (using epoch 2026-10-19).
 * - Automatically grows by +1 new daily puzzle for every calendar day after 2026-12-07.
 */
export function buildDailyWordSearchCatalog(now = new Date()) {
  const todayStr = getTodayUtcDateStr(now);
  const todayUtc = parseUtcDate(todayStr);
  const epochUtc = parseUtcDate(WORD_SEARCH_EPOCH_DATE);

  const diffDays = Math.floor((todayUtc.getTime() - epochUtc.getTime()) / 86400000) + 1;
  const totalPuzzles = Math.max(MIN_INITIAL_PUZZLES, diffDays);

  const puzzles = [];
  // Generate newest-first (index 0 = today, index totalPuzzles - 1 = oldest #1)
  for (let offset = 0; offset < totalPuzzles; offset += 1) {
    const dt = new Date(todayUtc.getTime() - offset * 86400000);
    const dateStr = formatIsoDateUtc(dt);
    const puzzleNumber = totalPuzzles - offset;
    const rng = createRng(`ws-catalog-${dateStr}`);

    const bank = CURATED_THEMED_BANKS[(puzzleNumber - 1) % CURATED_THEMED_BANKS.length];
    const words = [];
    const seen = new Set();

    // Rotate starting offset inside themed bank + mix in 2 extra words on second cycle so all 50+ days feel distinct
    const cycle = Math.floor((puzzleNumber - 1) / CURATED_THEMED_BANKS.length);
    const bankWords = [...bank.words];
    if (cycle > 0) {
      const shift = Math.floor(rng() * EXTRA_WORD_POOL.length);
      bankWords.splice(
        1,
        0,
        EXTRA_WORD_POOL[shift % EXTRA_WORD_POOL.length],
        EXTRA_WORD_POOL[(shift + 7) % EXTRA_WORD_POOL.length]
      );
    }

    for (const candidate of bankWords) {
      const clean = String(candidate || '').replace(/[^A-Za-z]/g, '').toUpperCase();
      if (clean.length >= 3 && clean.length <= 11 && !seen.has(clean)) {
        seen.add(clean);
        words.push(clean);
      }
      if (words.length >= 8) break;
    }

    puzzles.push({
      puzzleNumber,
      date: dateStr,
      dateLabel: formatReadableDate(dateStr),
      theme: cycle > 0 ? `${bank.theme} · Series ${cycle + 1}` : bank.theme,
      category: bank.category,
      words,
      isToday: offset === 0,
    });
  }

  return puzzles;
}

/**
 * Merges optional digest edition wordSearch specs into the 50+ daily catalog so
 * shared digest dates match cleanly, while remaining instant and deterministic offline.
 */
export async function loadEnrichedWordSearchCatalog(now = new Date()) {
  const base = buildDailyWordSearchCatalog(now);
  try {
    const archive = await fetchDigestArchive();
    const byDate = new Map();
    for (const iss of archive?.issues || []) {
      if (!iss?.date) continue;
      const spec = buildWordSearchSpecForIssue(iss);
      if (spec?.words?.length >= 4) {
        byDate.set(iss.date, {
          theme: spec.theme,
          words: spec.words,
        });
      }
    }
    if (!byDate.size) return base;
    return base.map((puz) => {
      const match = byDate.get(puz.date);
      if (!match) return puz;
      return {
        ...puz,
        theme: match.theme || puz.theme,
        words: match.words,
      };
    });
  } catch {
    return base;
  }
}
