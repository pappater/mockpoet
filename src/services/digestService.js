import { CONFIG } from '../config';
import { fetchChaptersData } from './api';
import { getChapterSlug } from '../utils/slugify';

const UPSTREAM_NICHE_QUOTES_URL =
  'https://raw.githubusercontent.com/pappater/niche/main/public/quotes.json';
const UPSTREAM_THIRUKKURAL_URL =
  'https://raw.githubusercontent.com/tk120404/thirukkural/master/thirukkural.json';

const FALLBACK_ENGLISH_WORDS = [
  { word: 'PSITHURISM', ipa: '/ˈsɪθ.jʊə.rɪ.zəm/', definition: 'The sound of wind rustling through trees and dry leaves.', example: 'Evening psithurism moved across the quiet courtyard.' },
  { word: 'APRICITY', ipa: '/əˈprɪs.ɪ.ti/', definition: 'The warmth of the sun felt on a cold winter day.', example: 'A brief hour of apricity coaxed readers onto the stone steps.' },
  { word: 'PETRICHOR', ipa: '/ˈpɛt.rɪ.kɔːr/', definition: 'The earthy fragrance released when warm rain falls on parched ground.', example: 'By dusk, petrichor rose through the open shutters.' },
  { word: 'VELLEITY', ipa: '/vɛˈliː.ɪ.ti/', definition: 'A wish or inclination strong enough to be felt, yet too faint to spur action.', example: 'Leaving the harbor town remained a fond velleity.' },
  { word: 'PALIMPSEST', ipa: '/ˈpæl.ɪmp.sɛst/', definition: 'Something reused or altered that still bears traces of its earlier form.', example: 'Every port city reads like a palimpsest of half-erased alphabets.' },
  { word: 'SEMPITERNAL', ipa: '/ˌsɛm.pɪˈtɜː.nəl/', definition: 'Eternal and unchanging; having neither beginning nor foreseeable end.', example: 'The lighthouse kept its sempiternal measure against the tide.' },
  { word: 'LIMINAL', ipa: '/ˈlɪm.ɪ.nəl/', definition: 'Relating to a threshold or transitional moment between two states.', example: 'Rain at dawn turns the verandah into a liminal room.' },
  { word: 'SONOROUS', ipa: '/ˈsɒn.ər.əs/', definition: 'Imposingly deep and full in sound; rich in resonance.', example: 'A sonorous bell opened the evening reading across the square.' },
  { word: 'HALCYON', ipa: '/ˈhæl.si.ən/', definition: 'Idyllically calm, peaceful, and untroubled.', example: 'They remembered halcyon afternoons beside the old bookshop.' },
  { word: 'SUSURRUS', ipa: '/suːˈsʌr.əs/', definition: 'A soft whispering or rustling sound.', example: 'The susurrus of turning pages filled the hall.' },
];

const FALLBACK_TAMIL_WORDS = [
  { word: 'அந்தி', transliteration: 'Andhi', meaning: 'Twilight; the amber threshold between day and dusk.', tamilMeaning: 'பகலும் இரவும் சந்திக்கும் மாலைப் பொழுது' },
  { word: 'மௌனம்', transliteration: 'Mounam', meaning: 'Deliberate silence; stillness that speaks more clearly than speech.', tamilMeaning: 'பேசாமல் இருக்கும் ஆழ்ந்த அமைதி' },
  { word: 'நெய்தல்', transliteration: 'Neithal', meaning: 'Coastal Sangam landscape symbolizing longing beside sea and salt marsh.', tamilMeaning: 'கடலும் கடல் சார்ந்த நிலமும்' },
  { word: 'சாரல்', transliteration: 'Saaral', meaning: 'Fine mist-like drizzle drifting sideways on a cool breeze.', tamilMeaning: 'காற்றோடு வீசும் மெல்லிய மழைத் துளிகள்' },
  { word: 'நினைவு', transliteration: 'Ninaivu', meaning: 'Remembrance; the quiet return of a place or voice inside thought.', tamilMeaning: 'மனதில் மீட்டெடுக்கும் நினைவு' },
  { word: 'தென்றல்', transliteration: 'Thendral', meaning: 'Gentle southern breeze carrying ease after heat.', tamilMeaning: 'தெற்கிலிருந்து வீசும் குளிர்ந்த காற்று' },
  { word: 'ஒளி', transliteration: 'Oli', meaning: 'Light, clarity, or inner radiance.', tamilMeaning: 'இருளை நீக்கும் பிரகாசம்' },
  { word: 'மருதம்', transliteration: 'Marutham', meaning: 'Fertile riverine farmland in classical Tamil Sangam poetics.', tamilMeaning: 'வயலும் வயல் சார்ந்த வளமான நிலம்' },
];

const FALLBACK_WEBSITES = [
  { title: 'D-Vision Creative', url: 'https://www.awwwards.com/websites/', displayUrl: 'awwwards.com', note: 'There is peace in the look and feel of a calm webpage. Do not hurry; just scroll.', tag: 'Interactive Editorial' },
  { title: 'The Pudding — Visual Essays', url: 'https://pudding.cool/', displayUrl: 'pudding.cool', note: 'Data journalism set with patient pacing, hand-tuned typography, and crisp narrative scrolls.', tag: 'Visual Storytelling' },
  { title: 'SiteInspire — Minimalist Showcase', url: 'https://www.siteinspire.com/', displayUrl: 'siteinspire.com', note: 'Minimalist grid discipline where negative space carries as much structure as ink.', tag: 'Grid & Type' },
  { title: 'Are.na — Explore Channels', url: 'https://www.are.na/explore', displayUrl: 'are.na', note: 'An unhurried index of visual research, typographic fragments, and reader collections.', tag: 'Curatorial Web' },
  { title: 'Typewolf — Web Typography', url: 'https://www.typewolf.com/', displayUrl: 'typewolf.com', note: 'Daily type specimens demonstrating how serif and sans pairings shape reading mood.', tag: 'Typography' },
];

const FALLBACK_MOVIES = [
  { line: "You never know what you're gonna get.", source: 'Forrest Gump' },
  { line: 'After all, tomorrow is another day.', source: 'Gone with the Wind' },
  { line: 'We accept the love we think we deserve.', source: 'The Perks of Being a Wallflower' },
  { line: 'What we do in life echoes in eternity.', source: 'Gladiator' },
  { line: 'Carpe diem. Seize the day, boys. Make your lives extraordinary.', source: 'Dead Poets Society' },
  { line: "In case I don't see ya, good afternoon, good evening, and good night.", source: 'The Truman Show' },
  { line: 'Our lives are defined by opportunities, even the ones we miss.', source: 'The Curious Case of Benjamin Button' },
  { line: 'Why do we fall? So that we can learn to pick ourselves up.', source: 'Batman Begins' },
];

const FALLBACK_BOOKS = [
  { line: 'You know, they spring from the growing artistic instincts of the young.', source: 'The Brothers Karamazov' },
  { line: 'In the midst of winter, I found there was, within me, an invincible summer.', source: 'Return to Tipasa — Albert Camus' },
  { line: 'A universe where nothing is lost, yet everything must be reimagined each morning.', source: 'Invisible Cities — Italo Calvino' },
  { line: 'One must still have chaos in oneself to be able to give birth to a dancing star.', source: 'Thus Spoke Zarathustra' },
  { line: 'So we beat on, boats against the current, borne back ceaselessly into the past.', source: 'The Great Gatsby' },
  { line: 'To pay attention, this is our endless and proper work.', source: 'Mary Oliver' },
  { line: 'I am no bird; and no net ensnares me.', source: 'Jane Eyre' },
  { line: 'Tomorrow is always fresh, with no mistakes in it yet.', source: 'Anne of Green Gables' },
];

const FALLBACK_LOCATIONS = [
  { place: 'Provincetown, Massachusetts', latlong: '42.0584° N, 70.1786° W' },
  { place: 'Mylapore, Chennai', latlong: '13.0368° N, 80.2676° E' },
  { place: 'Dhanushkodi, Tamil Nadu', latlong: '9.1792° N, 79.4183° E' },
  { place: 'Kyoto, Japan', latlong: '35.0116° N, 135.7681° E' },
  { place: 'Alfama, Lisbon', latlong: '38.7117° N, 9.1303° W' },
  { place: 'Kodaikanal, Western Ghats', latlong: '10.2381° N, 77.4892° E' },
  { place: 'Buenos Aires, Argentina', latlong: '34.6037° S, 58.3816° W' },
  { place: 'Oaxaca de Juárez, Mexico', latlong: '17.0732° N, 96.7266° W' },
  { place: 'Sintra, Portugal', latlong: '38.8029° N, 9.3817° W' },
  { place: 'Pondicherry Promenade', latlong: '11.9341° N, 79.8355° E' },
];

const FALLBACK_QUOTES = [
  { text: 'What we do not hurry past becomes a landmark; what we label too quickly becomes invisible.', author: 'On Unhurried Attention' },
  { text: 'Literature is news that stays news.', author: 'Ezra Pound' },
  { text: 'The real voyage of discovery consists not in seeking new landscapes, but in having new eyes.', author: 'Marcel Proust' },
  { text: 'Words are a lens to focus one’s mind.', author: 'Ayn Rand' },
];

const RICH_FALLBACK_NEWS_BANK = {
  tamilNadu: [
    [
      {
        headline: 'Chennai & Delta Manuscript Libraries Expand Open Tamil Digitisation',
        detail:
          'Community archives across Chennai, Thanjavur, and Madurai are scanning out-of-print twentieth-century Tamil periodicals, music sabha souvenirs, and Sangam commentaries into searchable Unicode editions for students and researchers.',
      },
      {
        headline: 'Northeast Monsoon Bird Surveys Track Recovery at Pulicat and Point Calimere',
        detail:
          'Coastal wetland monitors along Pulicat lagoon and the Gulf of Mannar report steady arrivals of painted storks, flamingos, and shorebirds following cooler northerly winds and restored mangrove tidal channels.',
      },
      {
        headline: 'Handloom Co-operatives in Kanchipuram & Arni Scale Natural-Dye Clusters',
        detail:
          'Regional weaving societies are pairing indigo, madder, and myrobalan natural dye baths with direct apprentice stipends so younger weavers sustain fine korvai silk-cotton border craft.',
      },
    ],
    [
      {
        headline: 'Tamil Nadu Solar-Powered Cold Storage Expands Across Vegetable Belts',
        detail:
          'Farm-gate modular solar chillers deployed across Dindigul, Krishnagiri, and Erode help horticulture collectives cut post-harvest spoilage of tomatoes, greens, and jasmine harvests without diesel backup.',
      },
      {
        headline: 'Heritage Letterpress & Book-Binding Studios Host Youth Typography Walks',
        detail:
          'Historians in George Town and Mylapore are documenting surviving lead-type Tamil fonts and bilingual nineteenth-century printing presses before they disappear from commercial print alleys.',
      },
      {
        headline: 'Cauvery Basin Tank Desilting Strengthens Groundwater Recharge Before Dry Months',
        detail:
          'Village water-user associations report higher post-rain storage retention in linked kulam tanks after clearing silt inlets and reinforcing earthen bunds along minor tributaries.',
      },
    ],
  ],
  india: [
    [
      {
        headline: 'ISRO Advances Reusable Stage Recovery & Small-Satellite Commercial Manifest',
        detail:
          'Engineers in Bengaluru and Sriharikota continue qualifying winged landing guidance systems and modular SSLV upper-stage hardware designed to cut turnaround costs for academic and weather payloads.',
      },
      {
        headline: 'Regional Language Digital Public Tools Add Voice Navigation Across Rural Portals',
        detail:
          'Public-sector engineering teams are integrating low-bandwidth speech recognition across twenty-two scheduled languages so farmers and senior citizens can query welfare, land, and weather records by voice.',
      },
      {
        headline: 'District Solar Microgrids Lower Daytime Irrigation Expenses in Semi-Arid Belts',
        detail:
          'Decentralized feeder solarisation across Maharashtra, Rajasthan, and Tamil Nadu shifts agricultural pumping onto reliable midday solar supply, reducing diesel outlays and grid line losses.',
      },
    ],
    [
      {
        headline: 'Bilingual Independent Book Imprints See Growing Readership Across Tier-2 Cities',
        detail:
          'Publishers across Kochi, Pune, Jaipur, and Chennai are commissioning parallel Tamil, Malayalam, Marathi, and Hindi literary translations with brisk sales at municipal book fairs.',
      },
      {
        headline: 'National Archaeological Survey Documents Restored Stepwells & Temple Water Systems',
        detail:
          'Conservation architects completed structural mapping of centuries-old rain-harvesting stepped tanks across Gujarat, Karnataka, and Tamil Nadu, reviving local urban water buffers.',
      },
      {
        headline: 'Rail Freight Corridors Shift Heavy Industrial Cargo Onto Electrified Dedicated Tracks',
        detail:
          'Faster electric freight schedules between western ports and northern manufacturing hubs cut highway congestion while lowering per-tonne diesel emissions.',
      },
    ],
  ],
  international: [
    [
      {
        headline: 'European & East Asian Rail Operators Trial Single Cross-Border Digital Passes',
        detail:
          'Regional rail networks are standardizing open contactless fare clearing so passengers can cross municipal and national borders without juggling separate ticketing apps.',
      },
      {
        headline: 'Autonomous Deep-Ocean Arvor Floats Expand Southern Hemisphere Thermal Mapping',
        detail:
          'Marine climate institutes launched hundreds of battery-powered profiling floats diving two kilometers below the surface every ten days to measure heat storage across the Indian and Pacific oceans.',
      },
      {
        headline: 'Global Museums Release High-Resolution Public Domain Architectural & Botanical Folios',
        detail:
          'Curatorial consortia opened tens of thousands of uncompressed archival plates—ranging from nineteenth-century botanical watercolors to theater stage drawings—for unrestricted scholarly and creative reuse.',
      },
    ],
    [
      {
        headline: 'Joint Optical & Radio Observatories Track Newly Discovered Temperate Exoplanets',
        detail:
          'Telescopes in Chile, the Canary Islands, and Australia synchronized transit spectroscopy runs to measure atmospheric water vapor and carbon signatures on nearby rocky worlds.',
      },
      {
        headline: 'Mediterranean Cities Scale Shade Corridors & Pale Pavement Coatings for Heat Resilience',
        detail:
          'Municipal planners from Seville to Athens are combining native street trees with reflective mineral road coatings that lower afternoon neighborhood air temperatures by several degrees.',
      },
      {
        headline: 'Cross-National Grid Interconnectors Balance Offshore Wind With Hydro Storage',
        detail:
          'Subsea high-voltage cables linking North Sea wind arrays to pumped mountain reservoirs help smooth evening demand peaks across multiple electrical grids.',
      },
    ],
  ],
  tech: [
    [
      {
        headline: 'Local-First Software & SQLite/CRDT Architectures Gain Everyday Production Adoption',
        detail:
          'Developers are shifting note-taking, design, and inbox tools toward offline-first sync engines stored in local SQLite or IndexedDB files, giving users zero-latency responsiveness and data ownership.',
      },
      {
        headline: 'Browser Engines Standardize WebGPU Compute Shaders & CSS Anchor Positioning',
        detail:
          'New cross-browser web standards allow rich client-side graphics, local inference, and popover layouts natively without heavyweight third-party JavaScript bundles.',
      },
      {
        headline: 'RISC-V Open Silicon Moves Into Quiet Home Servers & Embedded Lab Kits',
        detail:
          'Low-wattage fanless development boards built around the open RISC-V instruction set are making self-hosted storage and university architecture labs more affordable.',
      },
    ],
    [
      {
        headline: 'Closed-Loop Lithium & Graphite Recycling Scales Commercial Cell Recovery',
        detail:
          'Clean-tech refiners are adopting hydrometallurgical recovery that reclaims battery-grade nickel, cobalt, and lithium at lower furnace temperatures than conventional smelting.',
      },
      {
        headline: 'Independent Publishers Return to Plain-Text Feeds, Static Sites & RSS Readers',
        detail:
          'Minimalist writers and engineers are pairing static site generators with chronological RSS and Gist-backed archives to avoid algorithmic feed churn and heavy ad trackers.',
      },
      {
        headline: 'Passkey & Hardware-Bound Cryptography Replace SMS One-Time Codes Across Web Apps',
        detail:
          'Wider operating-system support for synced WebAuthn passkeys helps reduce phishing account takeovers while simplifying everyday cross-device login.',
      },
    ],
  ],
  ai: [
    [
      {
        headline: 'Compact Open-Weight Reasoning Models Run Efficiently on Laptop-Class GPUs',
        detail:
          'Advances in quantization, speculative decoding, and curated synthetic training sets allow 7B-to-14B parameter models to handle coding, translation, and summarization locally with modest memory.',
      },
      {
        headline: 'Indic & Tamil Tokenizer Benchmarks Cut Character Fragmentation & Inference Cost',
        detail:
          'New multilingual vocabulary designs pack Tamil agglutinative syllables into fewer tokens per sentence, improving comprehension accuracy while roughly halving latency for regional users.',
      },
      {
        headline: 'Structured Tool-Use & Verifiable Grounding Replace Unchecked Free-Form Answers',
        detail:
          'Engineering teams increasingly wrap language models with strict schema validation, live retrieval grounding, and abstention checks when source evidence is missing.',
      },
    ],
    [
      {
        headline: 'Low-Latency On-Device Speech Synthesis Improves Screen Readers & Audio Editions',
        detail:
          'Lightweight neural voice models running offline generate natural prosody under 80 milliseconds, aiding visually impaired readers and multilingual document narration.',
      },
      {
        headline: 'Test-Time Verification Loops Catch Arithmetic & Code Bugs Before Output Delivery',
        detail:
          'Rather than scaling model weights alone, research labs pair fast draft generators with automated sandbox execution and rubric checkers to solve multi-step engineering tasks.',
      },
      {
        headline: 'Synthetic Biology & Materials Models Accelerate Non-Toxic Battery Electrolyte Screening',
        detail:
          'Graph neural networks trained on crystal-structure simulations let chemists narrow thousands of solid-state electrolyte candidates down to a handful for lab synthesis.',
      },
    ],
  ],
  onThisDay: [
    [
      {
        year: '1941',
        detail:
          'In naval and global history, sudden aerial strikes across the Pacific transformed regional conflicts into a global wartime alliance and accelerated radar and long-range aviation engineering.',
      },
      {
        year: '1972',
        detail:
          'Apollo 17 launched from Kennedy Space Center as the final crewed lunar mission, carrying geologist Harrison Schmitt and capturing the iconic Blue Marble photograph of a fully illuminated Earth.',
      },
      {
        year: '1995',
        detail:
          "NASA's Galileo spacecraft entered orbit around Jupiter after a six-year journey, releasing an atmospheric probe and spending eight years studying Europa, Io, and the giant magnetosphere.",
      },
    ],
    [
      {
        year: '1787',
        detail:
          'Early constitutional ratification debates reached their opening milestone as printed broadsheets distributed complete legislative texts to towns across the Atlantic seaboard.',
      },
      {
        year: '1889',
        detail:
          'Telegraph time-ball stations along Indian Ocean and Atlantic ports unified maritime noon signals, letting navigators calibrate shipboard chronometers accurately at harbor.',
      },
      {
        year: '1953',
        detail:
          'Precision quartz frequency standards began replacing mechanical pendulum clocks in metrology laboratories, paving the way for atomic timekeeping and satellite navigation.',
      },
    ],
  ],
  articleOfTheDay: [
    {
      title: 'Listening to Rain in Classical Tamil Akam & Puram Poetics',
      subtitle: 'Deep Read · Sangam Ecology & Literature',
      paragraphs: [
        'Nearly two thousand years before modern environmental psychology named the link between landscape and mood, classical Tamil poets organized their entire emotional vocabulary around five ecological zones known as the Ainthinai. Rather than abstractly naming grief, anticipation, patience, or union, a Sangam verse simply describes the mountain mist of Kurinji, the rain-drenched pasture of Mullai, the fertile riverbank of Marutham, the salt-wind shore of Neithal, or the parched summer scrub of Palai.',
        'Because every flower, bird, drumbeat, and time of day carried shared symbolic meaning, poets could say astonishingly much in just four or five lines. When jasmine buds open at dusk under light drizzle in Mullai poetry, every reader recognizes patient constancy—someone waiting faithfully for a traveler’s promised return before heavy monsoon rains close mountain passes. Geography stops behaving like passive scenery and becomes a grammatical mirror of inner life.',
        'For modern readers inundated with blunt prose, returning to Sangam poetics offers a lesson in economy and sensory trust. Notice how cleanly external weather—petrichor rising off dry red earth, a heron standing motionless in tidal mud—carries human feeling without melodrama. Attention to the exact world outside the window remains one of literature’s surest paths inward.',
      ],
      keyTakeaway:
        'By mapping human emotions onto five distinct terrains, seasons, and botanical cues, Sangam poetry achieves extraordinary emotional precision in very few words.',
    },
    {
      title: 'Why Slow Notebooks & Personal Archives Outlast Algorithmic Feeds',
      subtitle: 'Deep Read · Memory, Reading & Craft',
      paragraphs: [
        'Social timelines reward speed and novelty, yet human memory consolidates ideas through revisit and slow association. When everything you read washes past inside an endless vertical stream, sharp passages feel urgent for thirty seconds and vanish completely by Friday. Maintaining a private commonplace book or small dated archive breaks that amnesia by giving thoughts a permanent address.',
        'Historically, writers from Montaigne and Marcus Aurelius to Tamil palm-leaf commentators kept working notebooks not to perform wisdom for strangers, but to test arguments against their own changing judgment over years. Copying out a sharp line from a novel alongside a movie quote, a local latitude, or an unfamiliar word creates unexpected cross-links months later.',
        'In software and web publishing too, small durable artifacts—plain-text markdown chapters, clean RSS feeds, readable broadsheets with zero clutter—preserve agency over time. Instead of chasing tomorrow’s noisy platform, you quietly accumulate a searchable trail of what genuinely taught you something.',
      ],
      keyTakeaway:
        'Collecting concise quotes, observations, and essays in a slow, chronological archive turns fleeting daily reading into durable long-term insight.',
    },
  ],
  funFacts: [
    [
      {
        topic: 'Voyager 1 Signal Budget',
        detail:
          'At more than twenty-four billion kilometers from Earth, Voyager 1’s radio signal takes over twenty-two hours each way and arrives at deep-space dishes with less than a billionth of a billionth of a watt of power—yet careful error-correcting codes keep telemetry intact.',
      },
      {
        topic: 'Octopus RNA Editing',
        detail:
          'Unlike mammals that rarely rewrite genetic instructions after transcription, coleoid octopuses and squids extensively recode their own RNA on the fly, letting their nervous systems adapt membrane proteins rapidly across shifting ocean temperatures.',
      },
      {
        topic: 'Earthenware Honey',
        detail:
          'Archaeologists have opened three-thousand-year-old sealed honey jars that remained unspoiled because honey is naturally hygroscopic (pulling water out of bacteria), mildly acidic, and produces trace hydrogen peroxide enzymes.',
      },
    ],
    [
      {
        topic: 'Unbroken Tamil Type Continuity',
        detail:
          'Across two millennia, Tamil shifted smoothly from Brahmi rock inscriptions to Chola copper plates, wooden letterpress blocks, and modern OpenType shaping engines while keeping the core vowel-consonant syllabic structure readable across eras.',
      },
      {
        topic: 'Botanical Berry Paradox',
        detail:
          'In botany, a true berry develops from a single flower ovary with seeds embedded inside the flesh—making bananas, kiwis, and eggplants true berries, while strawberries and raspberries are aggregate accessory fruits whose seeds sit outside.',
      },
      {
        topic: 'Forests & Rain Nucleation',
        detail:
          'Coastal forests release natural volatile compounds called terpenes alongside microscopic fungal spores that act as cloud condensation nuclei, helping humid sea breezes form rain droplets over hills.',
      },
    ],
  ],
};

const WORD_SEARCH_BANKS = [
  ['KURAL', 'MONSOON', 'LANTERN', 'CHENNAI', 'POETRY', 'ARCHIVE', 'RIVER', 'INKWELL', 'SONNET', 'TAMIL'],
  ['SOLSTICE', 'HARBOR', 'CHAPTER', 'MADRAS', 'STARLIGHT', 'MARGIN', 'LETTER', 'GARDEN', 'VERSE', 'INDIA'],
  ['CAUVERY', 'PALIMPSEST', 'BANYAN', 'PRINTER', 'TIMBER', 'CANVAS', 'FOLIO', 'PROSE', 'DUSK', 'MYLAPORE'],
  ['ANDHI', 'NEITHAL', 'VOYAGER', 'QUARTZ', 'CHRONICLE', 'BELLS', 'COURTYARD', 'SAARAL', 'PAPER', 'READER'],
  ['TYPEFACE', 'HORIZON', 'COMPASS', 'RAIN', 'ESSAY', 'BALLAD', 'THENDRAL', 'TEMPLE', 'STAGE', 'INK'],
];

const FALLBACK_KURALS = [
  {
    number: 391,
    line1: 'கற்க கசடறக் கற்பவை கற்றபின்',
    line2: 'நிற்க அதற்குத் தக.',
    meaning: 'Learn faultlessly what is worth learning; having learnt, walk firmly in its path.',
    adikaram: 'கல்வி',
    adikaramTranslation: 'Learning',
  },
  {
    number: 1,
    line1: 'அகர முதல எழுத்தெல்லாம் ஆதி',
    line2: 'பகவன் முதற்றே உலகு.',
    meaning: 'As the letter A leads all letters, so the primal Maker leads the world.',
    adikaram: 'கடவுள் வாழ்த்து',
    adikaramTranslation: 'Praise of God',
  },
  {
    number: 133,
    line1: 'அகழ்வாரைத் தாங்கும் நிலம்போலத் தம்மை',
    line2: 'இகழ்வார்ப் பொறுத்தல் தலை.',
    meaning: 'As the earth bears those who dig into it, enduring those who scorn us is supreme.',
    adikaram: 'பொறையுடைமை',
    adikaramTranslation: 'Forbearance',
  },
];

function createSeededRng(seedStr) {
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

function pickFrom(list, rng) {
  if (!Array.isArray(list) || !list.length) return null;
  return list[Math.floor(rng() * list.length)];
}

function formatOrdinalDateLabel(dateStr) {
  const [y, m, d] = String(dateStr).split('-').map(Number);
  const dt = new Date(Date.UTC(y || 2026, (m || 1) - 1, d || 1));
  const day = dt.getUTCDate();
  const suffix =
    day >= 11 && day <= 13 ? 'TH' : { 1: 'ST', 2: 'ND', 3: 'RD' }[day % 10] || 'TH';
  const month = dt.toLocaleString('en-US', { month: 'short', timeZone: 'UTC' }).toUpperCase();
  return `${day}${suffix} ${month} ${dt.getUTCFullYear()}`;
}

export function buildWordSearchSpecForIssue(issue) {
  const dateStr = issue?.date || new Date().toISOString().slice(0, 10);
  if (issue?.wordSearch?.words?.length >= 4) {
    return {
      date: issue.wordSearch.date || dateStr,
      theme: issue.wordSearch.theme || `${issue?.words?.english?.word || 'Daily'} & Literary Dispatch`,
      words: issue.wordSearch.words,
    };
  }
  const rng = createSeededRng(`wordsearch-${dateStr}`);
  const bank = pickFrom(WORD_SEARCH_BANKS, rng) || WORD_SEARCH_BANKS[0];
  const eng = String(issue?.words?.english?.word || '')
    .replace(/[^A-Za-z]/g, '')
    .toUpperCase();
  const tamTrans = String(issue?.words?.tamil?.transliteration || '')
    .replace(/[^A-Za-z]/g, '')
    .toUpperCase();

  const words = [];
  const seen = new Set();
  for (const w of [eng, tamTrans, ...bank]) {
    if (w.length >= 3 && w.length <= 11 && !seen.has(w)) {
      seen.add(w);
      words.push(w);
    }
    if (words.length >= 8) break;
  }

  return {
    date: dateStr,
    theme: `${eng || 'Daily'} & Literary Dispatch`,
    words,
  };
}

function stripUrls(text) {
  return String(text || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g, '$1')
    .replace(/https?:\/\/\S+/g, '')
    .replace(/\bwww\.[A-Za-z0-9\-._~:/?#[\]@!$&'()*+,;=%]+/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function sanitizeNewsBriefs(rawNews, dateStr) {
  if (!rawNews || typeof rawNews !== 'object') {
    return buildNewsBriefsForDate(dateStr);
  }
  const clean = {};
  for (const key of ['tamilNadu', 'india', 'international', 'tech', 'ai']) {
    const val = rawNews[key];
    if (Array.isArray(val)) {
      clean[key] = val
        .map((item) => {
          if (typeof item === 'string') {
            return { headline: '', detail: stripUrls(item) };
          }
          if (item && typeof item === 'object') {
            return {
              headline: stripUrls(item.headline || ''),
              detail: stripUrls(item.detail || ''),
            };
          }
          return null;
        })
        .filter((it) => it && (it.headline || it.detail));
    } else if (typeof val === 'string' && val.trim()) {
      clean[key] = stripUrls(val);
    }
  }

  const otd = rawNews.onThisDay;
  if (Array.isArray(otd)) {
    clean.onThisDay = otd
      .map((item) => {
        if (typeof item === 'string') return { year: '', detail: stripUrls(item) };
        if (item && typeof item === 'object') {
          return { year: stripUrls(item.year || ''), detail: stripUrls(item.detail || '') };
        }
        return null;
      })
      .filter((it) => it && it.detail);
  } else if (typeof otd === 'string' && otd.trim()) {
    clean.onThisDay = stripUrls(otd);
  }

  const aotd = rawNews.articleOfTheDay;
  if (aotd && typeof aotd === 'object' && !Array.isArray(aotd)) {
    clean.articleOfTheDay = {
      title: stripUrls(aotd.title || ''),
      subtitle: stripUrls(aotd.subtitle || ''),
      paragraphs: Array.isArray(aotd.paragraphs)
        ? aotd.paragraphs.map((p) => stripUrls(p)).filter(Boolean)
        : [],
      keyTakeaway: stripUrls(aotd.keyTakeaway || ''),
    };
  } else if (typeof aotd === 'string' && aotd.trim()) {
    clean.articleOfTheDay = stripUrls(aotd);
  }

  const ff = rawNews.funFacts;
  if (Array.isArray(ff)) {
    clean.funFacts = ff
      .map((item) => {
        if (typeof item === 'string') return { topic: '', detail: stripUrls(item) };
        if (item && typeof item === 'object') {
          return { topic: stripUrls(item.topic || ''), detail: stripUrls(item.detail || '') };
        }
        return null;
      })
      .filter((it) => it && it.detail);
  } else if (typeof ff === 'string' && ff.trim()) {
    clean.funFacts = stripUrls(ff);
  }

  if (Object.keys(clean).length === 0) {
    return buildNewsBriefsForDate(dateStr);
  }
  return clean;
}

function buildNewsBriefsForDate(dateStr, wikiFeed = null, liveTech = null) {
  const rng = createSeededRng(`news-${dateStr}`);
  const pickList = (pool) =>
    (pickFrom(pool, rng) || pool[0]).map((it) => ({
      headline: stripUrls(it.headline),
      detail: stripUrls(it.detail),
    }));

  const tamilNadu = pickList(RICH_FALLBACK_NEWS_BANK.tamilNadu);
  const india = pickList(RICH_FALLBACK_NEWS_BANK.india);
  let international = pickList(RICH_FALLBACK_NEWS_BANK.international);
  let tech = pickList(RICH_FALLBACK_NEWS_BANK.tech);
  const ai = pickList(RICH_FALLBACK_NEWS_BANK.ai);

  if (wikiFeed?.news?.length >= 3) {
    international = wikiFeed.news.slice(0, 3).map((x) => ({
      headline: stripUrls(x.headline),
      detail: stripUrls(x.detail),
    }));
  }

  if (Array.isArray(liveTech) && liveTech.length >= 2) {
    tech = [
      ...liveTech.slice(0, 2).map((x) => ({
        headline: stripUrls(x.headline),
        detail: stripUrls(x.detail),
      })),
      ...tech.slice(0, 1),
    ];
  }

  const fallbackOtd = (pickFrom(RICH_FALLBACK_NEWS_BANK.onThisDay, rng) || RICH_FALLBACK_NEWS_BANK.onThisDay[0]).map((x) => ({
    year: stripUrls(x.year),
    detail: stripUrls(x.detail),
  }));
  const onThisDay =
    wikiFeed?.onthisday?.length >= 2
      ? wikiFeed.onthisday.slice(0, 3).map((x) => ({
          year: stripUrls(x.year),
          detail: stripUrls(x.detail),
        }))
      : fallbackOtd;

  const fallbackArticle = pickFrom(RICH_FALLBACK_NEWS_BANK.articleOfTheDay, rng) || RICH_FALLBACK_NEWS_BANK.articleOfTheDay[0];
  const articleSource = wikiFeed?.tfa?.paragraphs?.length ? wikiFeed.tfa : fallbackArticle;
  const articleOfTheDay = {
    title: stripUrls(articleSource.title),
    subtitle: stripUrls(articleSource.subtitle || 'Deep Read'),
    paragraphs: (articleSource.paragraphs || []).map((p) => stripUrls(p)).filter(Boolean),
    keyTakeaway: stripUrls(articleSource.keyTakeaway || ''),
  };

  const fallbackFacts = (pickFrom(RICH_FALLBACK_NEWS_BANK.funFacts, rng) || RICH_FALLBACK_NEWS_BANK.funFacts[0]).map((x) => ({
    topic: stripUrls(x.topic),
    detail: stripUrls(x.detail),
  }));
  const funFacts =
    wikiFeed?.dyk?.length >= 3
      ? wikiFeed.dyk.slice(0, 3).map((x) => ({
          topic: stripUrls(x.topic || 'Did You Know'),
          detail: stripUrls(x.detail),
        }))
      : fallbackFacts;

  return {
    tamilNadu,
    india,
    international,
    tech,
    ai,
    onThisDay,
    articleOfTheDay,
    funFacts,
  };
}

function normalizeIssue(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const dateStr = raw.date || '';
  const website = raw.websiteOfTheDay && typeof raw.websiteOfTheDay === 'object'
    ? { ...raw.websiteOfTheDay }
    : {};
  delete website.moreUrl;

  const normalized = {
    ...raw,
    masthead: 'MOCKPOET',
    websiteOfTheDay: website,
    newsBriefs: sanitizeNewsBriefs(raw.newsBriefs, dateStr),
  };
  normalized.wordSearch = buildWordSearchSpecForIssue(normalized);
  return normalized;
}

function mergeAndSortIssues(primaryList = [], secondaryList = []) {
  const byDate = new Map();
  for (const item of [...secondaryList, ...primaryList]) {
    const clean = normalizeIssue(item);
    if (!clean || !clean.date) continue;
    byDate.set(clean.date, clean);
  }
  return Array.from(byDate.values())
    .sort((a, b) => {
      const dateCmp = String(b.date || '').localeCompare(String(a.date || ''));
      if (dateCmp !== 0) return dateCmp;
      return Number(b.issueNumber || 0) - Number(a.issueNumber || 0);
    })
    .slice(0, 45);
}

async function fetchJsonSafe(url) {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

function isImageUrl(url) {
  const u = String(url || '').trim().toLowerCase();
  if (!u.startsWith('http://') && !u.startsWith('https://')) return false;
  const clean = u.split('?')[0].split('#')[0];
  return !/\.(mp4|webm|mov|m4v)$/.test(clean);
}

async function fetchLiveDispatchesPool() {
  const collections = [
    ['paper_lantern', 'The Paper Lantern'],
    ['curious_ledger', 'The Curious Ledger'],
    ['salt_and_amber', 'Salt & Amber'],
    ['tamil_poetry', 'Tamil Poetry'],
    ['clockmakers_alibi', "The Clockmaker's Alibi"],
    ['monsoon_street', 'Glass Houses on Monsoon Street'],
  ];
  const results = await Promise.all(
    collections.map(async ([novelKey, label]) => {
      try {
        const data = await fetchChaptersData(novelKey);
        const list = Array.isArray(data?.chapters) ? data.chapters.slice(-6) : [];
        return list
          .filter((ch) => ch?.chapter_name)
          .map((ch) => ({
            collection: label,
            title: ch.chapter_name.trim(),
            summary: `${ch.chapter_name.trim()} — featured work in ${label} on mockpoet.`,
            path: `/reader/${novelKey}/${getChapterSlug(ch)}`,
          }));
      } catch {
        return [];
      }
    })
  );
  return results.flat();
}

async function fetchLiveWikiFeaturedForDate(dateStr) {
  const parts = String(dateStr || '').split('-');
  if (parts.length !== 3) return null;
  const [yyyy, mm, dd] = parts;
  const data = await fetchJsonSafe(
    `https://en.wikipedia.org/api/rest_v1/feed/featured/${yyyy}/${mm}/${dd}`
  );
  if (!data || typeof data !== 'object') return null;

  let tfa = null;
  const rawTfa = data.tfa || {};
  const tfaTitle = String(rawTfa?.titles?.normalized || rawTfa?.title || '').trim();
  const tfaDesc = stripUrls(rawTfa?.description || '');
  const tfaExtract = stripUrls(rawTfa?.extract || '');

  let paragraphs = [];
  if (tfaTitle) {
    const qData = await fetchJsonSafe(
      `https://en.wikipedia.org/w/api.php?origin=*&action=query&prop=extracts&exintro=1&explaintext=1&redirects=1&format=json&titles=${encodeURIComponent(tfaTitle)}`
    );
    const pages = qData?.query?.pages || {};
    for (const page of Object.values(pages)) {
      if (page?.extract) {
        paragraphs = String(page.extract)
          .split(/\n+/)
          .map((p) => stripUrls(p))
          .filter((p) => p.length > 45)
          .slice(0, 4);
        if (paragraphs.length) break;
      }
    }
  }
  if (!paragraphs.length && tfaExtract) {
    paragraphs = [tfaExtract];
  }
  if (tfaTitle && paragraphs.length) {
    const lastSentence = paragraphs[paragraphs.length - 1].split('. ')[0].replace(/\.$/, '');
    tfa = {
      title: tfaTitle,
      subtitle: tfaDesc || 'Featured Deep-Dive Essay',
      paragraphs,
      keyTakeaway: lastSentence ? `${lastSentence}.` : '',
    };
  }

  const onthisday = Array.isArray(data.onthisday)
    ? data.onthisday
        .slice(0, 4)
        .map((ev) => ({
          year: String(ev?.year || ''),
          detail: stripUrls(ev?.text || ''),
        }))
        .filter((ev) => ev.detail)
    : [];

  const news = Array.isArray(data.news)
    ? data.news
        .slice(0, 4)
        .map((nw) => {
          const story = stripUrls(nw?.story || '');
          const firstSentence = story.split('. ')[0].trim();
          return {
            headline: firstSentence.slice(0, 110),
            detail: story,
          };
        })
        .filter((nw) => nw.detail)
    : [];

  const dyk = Array.isArray(data.dyk)
    ? data.dyk
        .slice(0, 4)
        .map((item) => ({
          topic: 'Did You Know',
          detail: stripUrls(item?.text || ''),
        }))
        .filter((item) => item.detail)
    : [];

  return { tfa, onthisday, news, dyk };
}

async function fetchLiveHackerNewsTechBriefs() {
  const ids = await fetchJsonSafe('https://hacker-news.firebaseio.com/v0/topstories.json');
  if (!Array.isArray(ids) || !ids.length) return [];
  const items = await Promise.all(
    ids.slice(0, 6).map((id) =>
      fetchJsonSafe(`https://hacker-news.firebaseio.com/v0/item/${id}.json`)
    )
  );
  const out = [];
  for (const item of items) {
    if (!item || !item.title || item.type !== 'story') continue;
    const cleanTitle = stripUrls(item.title);
    const cleanText = stripUrls(item.text || '');
    const score = Number(item.score || 0);
    const comments = Number(item.descendants || 0);
    const detail = cleanText && cleanText.length >= 60
      ? cleanText.slice(0, 280)
      : `Widely discussed across developer communities today (${score} points and ${comments} reader comments) examining practical trade-offs around ${cleanTitle}.`;
    out.push({ headline: cleanTitle, detail });
    if (out.length >= 2) break;
  }
  return out;
}

async function composeLiveGistBackedArchive() {
  const digestCfg = CONFIG.digest || {};
  const username = digestCfg.gistUsername || 'pappater';
  const curatedId = digestCfg.curatedImagesGistId || 'd4a84a46d9339d63be6ce67c9f752105';
  const kuralGistId = (digestCfg.thirukkuralGistId || '').trim();
  const nicheGistId = (digestCfg.nicheQuotesGistId || '').trim();

  const today = new Date();
  const todayDateStr = new Date(
    Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate())
  )
    .toISOString()
    .slice(0, 10);

  const [curatedRaw, nicheRaw, kuralRaw, dispatchesPool, todayWiki, todayHnTech] = await Promise.all([
    fetchJsonSafe(
      `https://gist.githubusercontent.com/${username}/${curatedId}/raw/curated-archive.json`
    ),
    nicheGistId
      ? fetchJsonSafe(
          `https://gist.githubusercontent.com/${username}/${nicheGistId}/raw/niche_quotes.json`
        )
      : fetchJsonSafe(UPSTREAM_NICHE_QUOTES_URL),
    kuralGistId
      ? fetchJsonSafe(
          `https://gist.githubusercontent.com/${username}/${kuralGistId}/raw/thirukkural.json`
        )
      : fetchJsonSafe(UPSTREAM_THIRUKKURAL_URL),
    fetchLiveDispatchesPool(),
    fetchLiveWikiFeaturedForDate(todayDateStr),
    fetchLiveHackerNewsTechBriefs(),
  ]);

  const curatedImages = Array.isArray(curatedRaw)
    ? curatedRaw.filter((it) => it && isImageUrl(it.imageUrl))
    : [];

  const flattenQuotes = (node, acc = []) => {
    if (Array.isArray(node)) {
      for (const child of node) flattenQuotes(child, acc);
    } else if (node && typeof node === 'object') {
      let text = String(node.quote || node.text || '').trim();
      if (text.startsWith('"') && text.endsWith('"') && text.length > 2) {
        text = text.slice(1, -1).trim();
      }
      const author = String(node.author || 'Unknown').trim();
      if (text) acc.push({ text, author, source: 'niche' });
    }
    return acc;
  };
  const allQuotesPool = flattenQuotes(nicheRaw?.quotes ?? nicheRaw);
  const crispQuotesPool = allQuotesPool.filter((q) => q.text.length <= 260);
  const quotesPool = crispQuotesPool.length ? crispQuotesPool : allQuotesPool;

  const kuralsRaw = Array.isArray(kuralRaw?.kurals)
    ? kuralRaw.kurals
    : Array.isArray(kuralRaw?.kural)
      ? kuralRaw.kural.map((item) => ({
          number: item.Number,
          line1: (item.Line1 || '').trim(),
          line2: (item.Line2 || '').trim(),
          meaning: (item.Translation || '').trim(),
          transliteration: `${item.transliteration1 || ''} / ${item.transliteration2 || ''}`.trim(),
          adikaram: (item.adikaram_name || '').trim(),
          adikaramTranslation: (item.adikaram_translation || '').trim(),
        }))
      : [];
  const kuralsPool = kuralsRaw.length ? kuralsRaw : FALLBACK_KURALS;

  const fallbackDispatches = [
    { collection: 'The Paper Lantern', title: 'Lantern on the Pier', summary: 'A quiet short story beside winter tide and harbour lamps.', path: '/reader/paper_lantern' },
    { collection: 'The Curious Ledger', title: 'Notes on Attention', summary: 'An essay on unhurried observation and long-form craft.', path: '/reader/curious_ledger' },
    { collection: 'Salt & Amber', title: 'Salt & Amber Verse', summary: 'Measured English poetry across twilight and memory.', path: '/reader/salt_and_amber' },
    { collection: 'Tamil Poetry', title: 'காற்றில் கலந்த கவிதை', summary: 'Daily Tamil verse shaped by Sangam terrain and modern cadence.', path: '/reader/tamil_poetry' },
  ];

  const issues = [];
  const totalDays = 30;

  for (let offset = 0; offset < totalDays; offset += 1) {
    const dt = new Date(
      Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() - offset)
    );
    const dateStr = dt.toISOString().slice(0, 10);
    const issueNumber = totalDays - offset;
    const rng = createSeededRng(`mockpoet-digest-${dateStr}-${issueNumber}`);

    const pickImgs = (count, shift = 0) => {
      if (!curatedImages.length) return [];
      const out = [];
      const start = Math.floor(rng() * curatedImages.length) + shift;
      for (let i = 0; i < count; i += 1) {
        out.push(curatedImages[(start + i * 7) % curatedImages.length]);
      }
      return out;
    };

    const english = pickFrom(FALLBACK_ENGLISH_WORDS, rng);
    const tamil = pickFrom(FALLBACK_TAMIL_WORDS, rng);
    const kural = pickFrom(kuralsPool, rng);
    const website = pickFrom(FALLBACK_WEBSITES, rng);
    const movieScript = pickFrom(FALLBACK_MOVIES, rng);
    const bookLines = pickFrom(FALLBACK_BOOKS, rng);
    const quote = pickFrom(quotesPool.length ? quotesPool : FALLBACK_QUOTES, rng);
    const latlong = pickFrom(FALLBACK_LOCATIONS, rng);

    const activePool = dispatchesPool.length >= 4 ? dispatchesPool : fallbackDispatches;
    const pickedDispatches = [];
    const startD = Math.floor(rng() * activePool.length);
    for (let i = 0; i < 4; i += 1) {
      const item = activePool[(startD + i * 3) % activePool.length];
      pickedDispatches.push({ number: i + 1, ...item });
    }

    const hero = pickImgs(2, 0);
    const triptych = pickImgs(3, 19);
    const posterPair = pickImgs(2, 41);

    issues.push(
      normalizeIssue({
        issueNumber,
        date: dateStr,
        dateLabel: formatOrdinalDateLabel(dateStr),
        masthead: 'MOCKPOET',
        heroImages: hero,
        words: { english, tamil },
        dispatches: pickedDispatches,
        triptychImages: triptych,
        kural,
        websiteOfTheDay: website,
        movieScript,
        bookLines,
        quote,
        latlong,
        newsBriefs: buildNewsBriefsForDate(
          dateStr,
          offset === 0 ? todayWiki : null,
          offset === 0 ? todayHnTech : null
        ),
        posterShowcase: {
          moviePoster: posterPair[0] || hero[0] || null,
          albumCover: posterPair[1] || hero[1] || null,
        },
      })
    );
  }

  return issues;
}

/**
 * Loads consolidated MOCKPOET digest archive (last ~30-45 daily issues).
 * Single source of truth: GitHub Gist (`digestArchiveGistId`) with live Gist-backed
 * composition when `digestArchiveGistId` is not yet bootstrapped. Never reads repo JSON files.
 */
export async function fetchDigestArchive() {
  const digestCfg = CONFIG.digest || {};
  const username = digestCfg.gistUsername || 'pappater';
  const archiveGistId = (digestCfg.digestArchiveGistId || '').trim();

  let remoteData = null;
  if (archiveGistId) {
    const remoteUrl = `https://gist.githubusercontent.com/${username}/${archiveGistId}/raw/digest_archive.json`;
    remoteData = await fetchJsonSafe(remoteUrl);
  }

  let issues = mergeAndSortIssues(
    Array.isArray(remoteData?.issues) ? remoteData.issues : [],
    []
  );

  if (issues.length === 0) {
    issues = await composeLiveGistBackedArchive();
  }

  if (issues.length === 0) {
    throw new Error('Digest archive is not available yet.');
  }

  return {
    title: 'mockpoet Daily Digest Archive',
    masthead: 'MOCKPOET',
    updatedAt: remoteData?.updatedAt || issues[0]?.date || '',
    totalIssues: issues.length,
    issues,
  };
}

/**
 * Fetches all 1,330 Thirukkural couplets directly from the public Gist (or upstream raw URL).
 */
export async function fetchThirukkuralCatalog() {
  const digestCfg = CONFIG.digest || {};
  const username = digestCfg.gistUsername || 'pappater';
  const kuralGistId = (digestCfg.thirukkuralGistId || '').trim();

  if (kuralGistId) {
    const data = await fetchJsonSafe(
      `https://gist.githubusercontent.com/${username}/${kuralGistId}/raw/thirukkural.json`
    );
    if (data) return data;
  }

  const upstream = await fetchJsonSafe(UPSTREAM_THIRUKKURAL_URL);
  if (!upstream) {
    throw new Error('Could not load Thirukkural catalog from Gist.');
  }
  return upstream;
}
