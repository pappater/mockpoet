import { fetchDigestArchive } from './digestService';

export const BITMAP_EPOCH_DATE = '2026-11-08';
export const MIN_INITIAL_BITMAPS = 30;

const ATMOSPHERIC_STUDIES = [
  'Morning Light',
  'Still Water',
  'After Rain',
  'Noon Shadow',
  'Dusk Drift',
  'Late Monsoon',
  'First Breeze',
  'Quiet Courtyard',
  'Cool Stone',
  'Silver Ripple',
  'Open Meridian',
  'Twilight Study',
];

export const BITMAP_MOTIFS = [
  {
    sceneKey: 'bayer_book',
    sceneLabel: 'Open Folio & Ribbon',
    category: 'Reading Room',
    titles: [
      'Open Folio & Swaying Bookmark',
      'Margin Notes Under Desk Lamp',
      'First Edition in Still Air',
      'Uncut Pages at Midnight',
    ],
    captions: [
      'Two curved signatures settling open while a woven bookmark keeps the reader’s place.',
      'Animated ink leaf study paired with serialized fiction and bilingual notebooks.',
    ],
    collectionKey: 'paper_lantern',
    collectionTitle: 'The Paper Lantern',
  },
  {
    sceneKey: 'bayer_aperture',
    sceneLabel: 'Cinema Aperture',
    category: 'Cinema & Sight',
    titles: [
      'Watching Aperture Study',
      'Projector Iris in Rain',
      'Second-Act Frame Focus',
      'Nocturne Lens & Blink',
    ],
    captions: [
      'Tracking iris that follows cursor movement and radiates concentric sound rings.',
      'Monochrome optical study drawn in crisp ink squares and gentle motion.',
    ],
    collectionKey: 'clockmakers_alibi',
    collectionTitle: "The Clockmaker's Alibi",
  },
  {
    sceneKey: 'bayer_lantern',
    sceneLabel: 'Monsoon Lantern',
    category: 'Coastal Verse',
    titles: [
      'Harbour Paper Lantern',
      'Veranda Wind & Warm Glow',
      'Tidewall Lantern Sway',
      'Dusk Above Mylapore Steps',
    ],
    captions: [
      'Ribbed paper lantern swinging gently in evening sea breeze above coastal stone.',
      'Paired with short stories and coastal verse written along the Bay of Bengal.',
    ],
    collectionKey: 'salt_and_amber',
    collectionTitle: 'Salt & Amber',
  },
  {
    sceneKey: 'bayer_broadcast',
    sceneLabel: 'Twin Reel Broadcast',
    category: 'Audio & Verse',
    titles: [
      'Evening Wireless Dispatch',
      'Shortwave Tamil Verse',
      'Signal Over Pulicat',
      'Station Midnight Relay',
    ],
    captions: [
      'Dual monitor enclosures emitting pulsing carrier arcs across twilight air.',
      'Composed as a visual companion to Stray Ink and daily radio dispatches.',
    ],
    collectionKey: 'tamil_poetry',
    collectionTitle: 'காற்றில் கலந்த கவிதை (Tamil Poetry)',
  },
  {
    sceneKey: 'bayer_telemetry',
    sceneLabel: 'Acoustic Sound Meter',
    category: 'Field Notes',
    titles: [
      'Six-Band Rain Spectrum',
      'Quiet Room Sound Study',
      'Late-Night Ink Meter',
      'Cadence Study No. 04',
    ],
    captions: [
      'Animated vertical bars sampling rain rhythm and sentence cadence in gentle motion.',
      'Drawn with fine crosshairs, stippled dots, and solid ink blocks.',
    ],
    collectionKey: 'curious_ledger',
    collectionTitle: 'The Curious Ledger',
  },
  {
    sceneKey: 'bayer_lighthouse',
    sceneLabel: 'Harbour Beacon',
    category: 'Coastal Verse',
    titles: [
      'Point Calimere Beam',
      'Salt Wind & Moving Tide',
      'Fog-Bound Breakwater Light',
      'Shoal Marker at 02:00',
    ],
    captions: [
      'Rotating maritime searchlight sweeping across three sinusoidal ocean swells.',
      'Companion plate to maritime tales and nocturnal coastal diaries.',
    ],
    collectionKey: 'indifferent_shore',
    collectionTitle: 'The Indifferent Shore',
  },
  {
    sceneKey: 'bayer_typewriter',
    sceneLabel: 'Mechanical Typewriter',
    category: 'Print Craft',
    titles: [
      'Fresh Galley on Platen',
      'Midnight Keys & Margin',
      'Draft No. 12 In Progress',
      'Manual Carriage Return',
    ],
    captions: [
      'Twelve round mechanical keys tapping rhythmically beneath a rising draft sheet.',
      'Salute to independent lead type, plain text, and daily broadsheet dispatch craft.',
    ],
    collectionKey: 'sun_also_rises_again',
    collectionTitle: 'The Sun Also Rises Again',
  },
  {
    sceneKey: 'bayer_terraces',
    sceneLabel: 'Flooded Terraces',
    category: 'Architecture',
    titles: [
      'Contour Water Steps',
      'Monsoon Hill Terraces',
      'Ridgeline Mist & Bunds',
      'Dawn Over Stepped Fields',
    ],
    captions: [
      'Layered contour embankments holding sky reflection and slow-moving mountain mist.',
      'Explores ancient landscape geometry and unnamed systems of water craft.',
    ],
    collectionKey: 'before_it_had_a_name',
    collectionTitle: 'Before It Had a Name',
  },
  {
    sceneKey: 'bayer_monolith',
    sceneLabel: 'Viewfinder Monolith',
    category: 'Architecture',
    titles: [
      'Cropped Granite Monolith',
      'Orbital Corner Marks',
      'Courtyard Stone Pillar',
      'Concrete Shadow Study',
    ],
    captions: [
      'Framed within four typographic crop brackets while orbital index markers circle steadily.',
      'Honors architectural concrete proportions rendered in crisp monochrome ink.',
    ],
    collectionKey: 'monsoon_street',
    collectionTitle: 'Glass Houses on Monsoon Street',
  },
  {
    sceneKey: 'bayer_clockwork',
    sceneLabel: 'Railway Chronometer',
    category: 'Time & Mystery',
    titles: [
      'Platform Clock & Pendulum',
      'Alibi Measured in Seconds',
      'Brass Pocket Movement',
      'Fog-Bound Station Dial',
    ],
    captions: [
      'Dual watch hands sweeping across a beveled face above a ticking pendulum arc.',
      'Tied to chamber mysteries and serialized drama in the mockpoet catalog.',
    ],
    collectionKey: 'clockmakers_alibi',
    collectionTitle: "The Clockmaker's Alibi",
  },
  {
    sceneKey: 'bayer_astrolabe',
    sceneLabel: 'Orbital Astrolabe',
    category: 'Science & Sky',
    titles: [
      'Meridian Sighting Ring',
      'Solstice Transit Dial',
      'Southern Sky Astrolabe',
      'Deep-Space Bearing Plate',
    ],
    captions: [
      'Counter-rotating brass sighting rings charting planetary transit and meridian angles.',
      'Connects celestial observations with daily Almanac and Pocket Wisdom notes.',
    ],
    collectionKey: 'pocket_wisdom',
    collectionTitle: 'Pocket Wisdom & Kurals',
  },
  {
    sceneKey: 'bayer_rain_window',
    sceneLabel: 'Monsoon Casement',
    category: 'Field Notes',
    titles: [
      'Rain Streaks on Teak Frame',
      'Casement in Late Squall',
      'Glass Pane Condensation',
      'Study by Wet Veranda',
    ],
    captions: [
      'Steadily falling raindrops across divided glass panes lit from an overcast garden.',
      'Minimalist weather study paired with quiet essays and rainy-day dispatches.',
    ],
    collectionKey: 'morning_editorial',
    collectionTitle: 'The Morning Editorial',
  },
  {
    sceneKey: 'bayer_flock',
    sceneLabel: 'Estuary Flight',
    category: 'Pond & Fauna',
    titles: [
      'Waders Over Pulicat Dusk',
      'Shorebirds Against Tidal Flat',
      'Migratory Line at Low Tide',
      'Evening Wingbeat Across Lagoon',
    ],
    captions: [
      'Migrating birds crossing an open coastal horizon in loose, shifting V-formations.',
      'Companion plate to coastal verse and delta wetland field notes.',
    ],
    collectionKey: 'thinai_thuligal',
    collectionTitle: 'திணைத் துளிகள் (Thinai Drops)',
  },
  {
    sceneKey: 'bayer_pond',
    sceneLabel: 'Sunlit Courtyard Pond',
    category: 'Pond & Fauna',
    titles: [
      'Courtyard Pond · Fish & Turtles',
      'Stone Tank · Drifting Turtles',
      'Sunlit Shadow Over Schooling Minnows',
      'Still Tank · Surface Ripples',
    ],
    captions: [
      'Turtles drifting unhurriedly beneath diagonal afternoon shadows while small fish weave through quiet currents. Click the water to ripple, or zoom in closely.',
      'A serene monochrome pond study inspired by temple-tank waters: zoom in to watch turtle shells and tiny fins, or drag gently across the surface.',
    ],
    collectionKey: 'thinai_thuligal',
    collectionTitle: 'திணைத் துளிகள் (Thinai Drops)',
  },
];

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

let monotonicSeedSeq = 1;
const SEEN_SEEDS_STORAGE_KEY = 'mockpoet_seen_bitmap_seeds_v1';
const MAX_PERSISTED_SEEDS = 240;
const sessionUsedSeeds = new Set();

function loadPersistedSeedHistory() {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return [];
    const raw = window.localStorage.getItem(SEEN_SEEDS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((n) => Number.isFinite(Number(n))).map(Number) : [];
  } catch {
    return [];
  }
}

function savePersistedSeedHistory(list) {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(
      SEEN_SEEDS_STORAGE_KEY,
      JSON.stringify(list.slice(-MAX_PERSISTED_SEEDS))
    );
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export function hashSeed(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) % 100000;
}

function nextCryptoInt() {
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const arr = new Uint32Array(1);
    crypto.getRandomValues(arr);
    return arr[0];
  }
  return Math.floor(Math.random() * 0xffffffff);
}

/**
 * Allocates a guaranteed unique, non-repeating seed across all canvases in the
 * active session as well as recent browser visits.
 */
export function allocateUniqueBitmapSeed(baseSeed = 0) {
  const persistedList = loadPersistedSeedHistory();
  const persistedSet = new Set(persistedList);
  const cleanBase = Math.abs(Math.floor(Number(baseSeed) || 0)) % 1000000;
  const nowBits =
    typeof performance !== 'undefined' && typeof performance.now === 'function'
      ? Math.floor(performance.now() * 1000) >>> 0
      : Date.now() >>> 0;

  let candidate = 0;
  for (let attempt = 0; attempt < 64; attempt += 1) {
    monotonicSeedSeq += 1;
    const entropy = nextCryptoInt();
    const mixed =
      (cleanBase ^ entropy ^ nowBits ^ Math.imul(monotonicSeedSeq + attempt, 2654435761)) >>> 0;
    candidate = (mixed % 90000000) + 100000;
    if (!sessionUsedSeeds.has(candidate) && !persistedSet.has(candidate)) {
      break;
    }
  }

  while (sessionUsedSeeds.has(candidate)) {
    monotonicSeedSeq += 1;
    candidate = ((candidate + monotonicSeedSeq * 7919) % 90000000) + 100000;
  }

  sessionUsedSeeds.add(candidate);
  persistedList.push(candidate);
  savePersistedSeedHistory(persistedList);
  return candidate;
}

/**
 * Generates a unique random seed per visit/call so illustrations always vary on visit.
 */
export function createUniqueVisitSeed(baseSeed = 0) {
  return allocateUniqueBitmapSeed(baseSeed);
}

export function getTodayUtcDateStr(now = new Date()) {
  const dt = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  return formatIsoDateUtc(dt);
}

export function buildPondStudyPlate(now = new Date()) {
  const cleanDate = getTodayUtcDateStr(now);
  const motif = BITMAP_MOTIFS.find((m) => m.sceneKey === 'bayer_pond') || BITMAP_MOTIFS[0];
  return {
    plateNumber: 0,
    date: cleanDate,
    dateLabel: formatReadableDate(cleanDate),
    title: motif.titles[0],
    category: motif.category,
    sceneKey: motif.sceneKey,
    sceneLabel: motif.sceneLabel,
    caption: motif.captions[0],
    seed: hashSeed(`pond-${cleanDate}-${now.getMinutes()}`),
    printModeDefault: 'crisp',
    collectionKey: motif.collectionKey,
    collectionTitle: motif.collectionTitle,
    isToday: true,
    isPond: true,
  };
}

export function buildDailyBitmapForDate(dateStr, plateNumberOverride = null, now = new Date()) {
  const todayStr = getTodayUtcDateStr(now);
  const dt = parseUtcDate(dateStr || todayStr);
  const cleanDate = formatIsoDateUtc(dt);
  const epochUtc = parseUtcDate(BITMAP_EPOCH_DATE);
  const computedNumber = Math.max(
    1,
    Math.floor((dt.getTime() - epochUtc.getTime()) / 86400000) + 1
  );
  const plateNumber = plateNumberOverride || computedNumber;

  const motifIndex = (plateNumber - 1) % BITMAP_MOTIFS.length;
  const cycle = Math.floor((plateNumber - 1) / BITMAP_MOTIFS.length);
  const motif = BITMAP_MOTIFS[motifIndex];
  const baseTitle = motif.titles[cycle % motif.titles.length];
  const studyTag = ATMOSPHERIC_STUDIES[(plateNumber * 5 + cycle * 3) % ATMOSPHERIC_STUDIES.length];
  const title = cycle === 0 ? baseTitle : `${baseTitle} (${studyTag})`;
  const caption = motif.captions[(cycle + plateNumber) % motif.captions.length];

  return {
    plateNumber,
    date: cleanDate,
    dateLabel: formatReadableDate(cleanDate),
    title,
    category: motif.category,
    sceneKey: motif.sceneKey,
    sceneLabel: motif.sceneLabel,
    caption,
    seed: hashSeed(`bitmap-${cleanDate}-${plateNumber}-${motif.sceneKey}`),
    printModeDefault: cycle % 3 === 1 ? 'reverie' : 'crisp',
    collectionKey: motif.collectionKey,
    collectionTitle: motif.collectionTitle,
    isToday: cleanDate === todayStr,
  };
}

/**
 * Generates at least 30 initial daily animated bitmap plates ending on today,
 * automatically adding +1 new edition every calendar day thereafter.
 */
export function buildDailyBitmapCatalog(now = new Date()) {
  const todayStr = getTodayUtcDateStr(now);
  const todayUtc = parseUtcDate(todayStr);
  const epochUtc = parseUtcDate(BITMAP_EPOCH_DATE);

  const diffDays = Math.floor((todayUtc.getTime() - epochUtc.getTime()) / 86400000) + 1;
  const totalPlates = Math.max(MIN_INITIAL_BITMAPS, diffDays);

  const plates = [];
  for (let offset = 0; offset < totalPlates; offset += 1) {
    const dt = new Date(todayUtc.getTime() - offset * 86400000);
    const dateStr = formatIsoDateUtc(dt);
    const plateNumber = totalPlates - offset;
    plates.push(buildDailyBitmapForDate(dateStr, plateNumber, now));
  }
  return plates;
}

export async function loadEnrichedBitmapCatalog(now = new Date()) {
  const base = buildDailyBitmapCatalog(now);
  try {
    const archive = await fetchDigestArchive();
    const byDate = new Map();
    for (const iss of archive?.issues || []) {
      if (!iss?.date) continue;
      if (iss.dailyBitmap || iss.words?.english?.word) {
        byDate.set(iss.date, iss);
      }
    }
    if (!byDate.size) return base;
    return base.map((plate) => {
      const iss = byDate.get(plate.date);
      if (!iss) return plate;
      const custom = iss.dailyBitmap || {};
      const engWord = iss.words?.english?.word;
      return {
        ...plate,
        sceneKey: custom.sceneKey || plate.sceneKey,
        title: custom.title || (engWord ? `${plate.title} · ${engWord}` : plate.title),
        caption: custom.caption || plate.caption,
      };
    });
  } catch {
    return base;
  }
}
