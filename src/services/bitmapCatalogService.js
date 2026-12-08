import { fetchDigestArchive } from './digestService';

export const BITMAP_EPOCH_DATE = '2026-11-08';
export const MIN_INITIAL_BITMAPS = 30;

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
      'Bayer-dithered leaf study paired with serialized fiction and bilingual notebooks.',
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
      'Tracking iris that follows cursor movement and radiates concentric acoustic rings.',
      'Monochrome optical study drawn on a 92×76 offscreen buffer with ordered dithering.',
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
    sceneLabel: 'Acoustic CRT Monitor',
    category: 'Field Notes',
    titles: [
      'Six-Band Rain Spectrum',
      'Quiet Room Oscilloscope',
      'Late-Night Ink Meter',
      'Cadence Terminal No. 04',
    ],
    captions: [
      'Animated vertical harmonic bars sampling rhythm and sentence cadence in real time.',
      'Ordered into Bayer crosshairs, halftone dots, and solid ink blocks.',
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
      'Honors brutalist concrete proportions rendered in crisp 1-bit monochrome ink.',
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

function hashSeed(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) % 10000;
}

export function getTodayUtcDateStr(now = new Date()) {
  const dt = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  return formatIsoDateUtc(dt);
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
  const title = motif.titles[cycle % motif.titles.length];
  const caption = motif.captions[cycle % motif.captions.length];

  return {
    plateNumber,
    date: cleanDate,
    dateLabel: formatReadableDate(cleanDate),
    title,
    category: motif.category,
    sceneKey: motif.sceneKey,
    sceneLabel: motif.sceneLabel,
    caption,
    seed: hashSeed(`bitmap-${cleanDate}-${plateNumber}`),
    printModeDefault: cycle % 3 === 1 ? 'reverie' : 'crisp',
    collectionKey: motif.collectionKey,
    collectionTitle: motif.collectionTitle,
    isToday: cleanDate === todayStr,
  };
}

/**
 * Generates at least 30 initial daily animated Bayer bitmap plates ending on today,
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
