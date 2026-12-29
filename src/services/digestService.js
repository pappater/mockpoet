import { CONFIG } from '../config';
import { fetchChaptersData, registerCacheReset } from './api';
import { getChapterSlug } from '../utils/slugify';
import {
  CURATED_WORD_BANKS,
  EXTRA_UNIQUE_ENTRIES,
  lookupWordMeaning,
} from '../data/wordSearchGlossary';
import { getPocketNoteForDate } from '../data/pocketNotes';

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
  { word: 'CREPUSCULAR', ipa: '/krɪˈpʌs.kjʊ.lər/', definition: 'Of, resembling, or active during twilight.', example: 'Crepuscular birds traced low arcs above the wet tiles.' },
  { word: 'VERDANT', ipa: '/ˈvɜː.dənt/', definition: 'Lushly green with thriving vegetation.', example: 'Two weeks of rain turned the dry ridge verdant.' },
  { word: 'QUOTIDIAN', ipa: '/kwɒˈtɪd.i.ən/', definition: 'Occurring every day; quiet, ordinary, and habitual.', example: 'She found small comedy inside the most quotidian bus rides.' },
  { word: 'TACITURN', ipa: '/ˈtæs.ɪ.tɜːn/', definition: 'Habitually reserved in speech; speaking little by nature.', example: 'The taciturn stationmaster answered only with a lantern nod.' },
  { word: 'SANGUINE', ipa: '/ˈsæŋ.ɡwɪn/', definition: 'Steadily optimistic even during uncertain weather.', example: 'Despite delayed ferries, the fisherman stayed sanguine.' },
  { word: 'NUMINOUS', ipa: '/ˈnjuː.mɪ.nəs/', definition: 'Charged with quiet wonder or a sense of sacred presence.', example: 'The granite corridor felt numinous just before sunrise.' },
  { word: 'PELLUCID', ipa: '/pəˈluː.sɪd/', definition: 'Translucently clear in water, light, or prose.', example: 'Her pellucid essay explained tides without clutter.' },
  { word: 'AUBADE', ipa: '/əʊˈbɑːd/', definition: 'A morning song or poem greeting the dawn.', example: 'Sparrows sang a ragged aubade along the railway fence.' },
  { word: 'NOCTURNE', ipa: '/ˈnɒk.tɜːn/', definition: 'A dreamy artistic piece evocative of night.', example: 'He sketched a charcoal nocturne of boats under low cloud.' },
  { word: 'MELLIFLUOUS', ipa: '/mɛˈlɪf.lu.əs/', definition: 'Smoothly sweet and musical to hear.', example: 'A mellifluous flute floated down from the upper balcony.' },
  { word: 'REVERIE', ipa: '/ˈrɛv.ər.i/', definition: 'A state of being pleasantly lost in thought.', example: 'The whistle snapped him out of a sunlit reverie.' },
  { word: 'OBLIQUE', ipa: '/əˈbliːk/', definition: 'Slanting, indirect, or angled away from the straight line.', example: 'Oblique winter light stretched every shadow across the brick.' },
  { word: 'CADENCE', ipa: '/ˈkeɪ.dəns/', definition: 'The rhythmic rise and fall of voice or music.', example: 'The poet read slowly, trusting the cadence of short vowels.' },
  { word: 'PATINA', ipa: '/ˈpæt.ɪ.nə/', definition: 'The soft surface sheen acquired by age and careful handling.', example: 'Decades of use gave the brass compass a warm patina.' },
  { word: 'VESPERS', ipa: '/ˈvɛs.pəz/', definition: 'Quiet evening prayers, bells, or twilight stillness.', example: 'Harbor traffic thinned noticeably around vespers.' },
  { word: 'GOSSAMER', ipa: '/ˈɡɒs.ə.mər/', definition: 'Delicately fine, airy, and translucent like cobweb silk.', example: 'Gossamer mist drifted past the banyan roots.' },
  { word: 'HINTERLAND', ipa: '/ˈhɪn.tə.lænd/', definition: 'The quiet inland region lying beyond a port or city edge.', example: 'Grain carts rolled in daily from the red-soil hinterland.' },
  { word: 'IRIDESCENT', ipa: '/ˌɪr.ɪˈdɛs.ənt/', definition: 'Showing shifting rainbow colors as the viewing angle changes.', example: 'Rainwater turned briefly iridescent under streetlamps.' },
  { word: 'OPALINE', ipa: '/ˈəʊ.pə.laɪn/', definition: 'Milky and softly luminous like polished opal.', example: 'Opaline clouds pooled along the river bend at six.' },
  { word: 'PENUMBRA', ipa: '/pɪˈnʌm.brə/', definition: 'The half-lit fringe encircling a darker shadow.', example: 'She sat reading inside the lamp’s warm penumbra.' },
  { word: 'QUIESCENT', ipa: '/kwɪˈɛs.ənt/', definition: 'Temporarily still, dormant, and quietly at rest.', example: 'By afternoon heat, the entire marketplace grew quiescent.' },
  { word: 'SYLVAN', ipa: '/ˈsɪl.vən/', definition: 'Belonging to deep woods and leafy shade.', example: 'The narrow track vanished into a cool sylvan hollow.' },
  { word: 'TERROIR', ipa: '/tɛˈrwɑːr/', definition: 'The distinctive character imparted by local soil and climate.', example: 'Every journal carries the unmistakable terroir of its city.' },
  { word: 'ALACRITY', ipa: '/əˈlæk.rɪ.ti/', definition: 'Brisk and cheerful readiness to act.', example: 'The apprentice sorted brass type with uncommon alacrity.' },
  { word: 'FLANEUR', ipa: '/flæˈnɜː/', definition: 'An observant stroller who wanders cities solely to notice.', example: 'A rainy Sunday suits the patient flaneur best.' },
  { word: 'FUGACIOUS', ipa: '/fjʊˈɡeɪ.ʃəs/', definition: 'Quick to vanish; elusive and short-lived.', example: 'A fugacious breeze cooled the terrace for ten seconds.' },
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
  { word: 'குறிஞ்சி', transliteration: 'Kurinji', meaning: 'Misty mountainous Sangam terrain tied to union and rare bloom.', tamilMeaning: 'மலையும் மலை சார்ந்த நிலமும்' },
  { word: 'முல்லை', transliteration: 'Mullai', meaning: 'Forest and jasmine pastureland of patient waiting in Sangam verse.', tamilMeaning: 'காடும் காடு சார்ந்த நிலமும்' },
  { word: 'பாலை', transliteration: 'Paalai', meaning: 'Sun-parched wasteland evoking separation and endurance.', tamilMeaning: 'வறண்ட சுரமும் சுரம் சார்ந்த நிலமும்' },
  { word: 'விடியல்', transliteration: 'Vidiyal', meaning: 'First break of dawn when night releases the sky.', tamilMeaning: 'இரவு முடிந்து பகல் தொடங்கும் அதிகாலை' },
  { word: 'வைகறை', transliteration: 'Vaigarai', meaning: 'Predawn hour before sunrise, prized for quiet study.', tamilMeaning: 'சூரிய உதயத்திற்கு முந்தைய மெல்லிய பொழுது' },
  { word: 'நிழல்', transliteration: 'Nizhal', meaning: 'Cooling shade or quiet shadow cast by trees and memory.', tamilMeaning: 'வெயிலில் இருந்து காக்கும் நிழல்' },
  { word: 'தூறல்', transliteration: 'Thooral', meaning: 'Soft intermittent drizzle speckling rooftops and leaves.', tamilMeaning: 'மெல்லியதாகத் துளிர்விடும் மழை' },
  { word: 'ஓடை', transliteration: 'Odai', meaning: 'Slender stream winding gently through hills or groves.', tamilMeaning: 'சிறிய நீரோடை' },
  { word: 'பனி', transliteration: 'Pani', meaning: 'Morning dew or drifting hill mist.', tamilMeaning: 'குளிர்காலத்தில் படரும் மெல்லிய ஈரப்பதம்' },
  { word: 'கனவு', transliteration: 'Kanavu', meaning: 'Dream; quiet hope sketched behind closed eyelids.', tamilMeaning: 'தூக்கத்திலும் விழிப்பிலும் தோன்றும் கற்பனை' },
  { word: 'ஆறுதல்', transliteration: 'Aarudhal', meaning: 'Gentle consolation that softens sharp grief.', tamilMeaning: 'மனக் கவலையைத் தணிக்கும் அன்பு' },
  { word: 'நேசம்', transliteration: 'Nesam', meaning: 'Warm affection free of pretense or hurry.', tamilMeaning: 'தூய அன்பும் நட்புறவும்' },
  { word: 'அமைதி', transliteration: 'Amaidhi', meaning: 'Unruffled calm settling over a room or conscience.', tamilMeaning: 'சலனமில்லாத நிதானமான நிலை' },
  { word: 'தனிமை', transliteration: 'Thanimai', meaning: 'Restorative solitude chosen for reflection.', tamilMeaning: 'தனியாக இருந்து சிந்திக்கும் அமைதி' },
  { word: 'மணம்', transliteration: 'Manam', meaning: 'Lingering fragrance of jasmine, rain-soaked earth, or sandal.', tamilMeaning: 'இனிய வாசனை' },
  { word: 'சுடர்', transliteration: 'Sudar', meaning: 'Steady small flame of an oil lamp.', tamilMeaning: 'விளக்கின் ஒளிவீசும் தீப்பிழம்பு' },
  { word: 'சுவடு', transliteration: 'Suvadu', meaning: 'Footprint or lingering trace left behind.', tamilMeaning: 'கடந்து சென்றதின் அடையாளம்' },
  { word: 'சாளரம்', transliteration: 'Saalaram', meaning: 'Window framing shifting clouds and neighborhood sounds.', tamilMeaning: 'காற்றும் வெளிச்சமும் புகும் ஜன்னல்' },
  { word: 'திண்ணை', transliteration: 'Thinnai', meaning: 'Traditional shaded porch bench welcoming passersby.', tamilMeaning: 'வீட்டின் முகப்பில் இருக்கும் அமரும் மேடை' },
  { word: 'கடிதம்', transliteration: 'Kaditham', meaning: 'Handwritten letter carrying voice across distance.', tamilMeaning: 'எழுத்து மூலம் அனுப்பும் செய்தி' },
  { word: 'பொழுது', transliteration: 'Pozhudhu', meaning: 'Fleeting span of day or treasured hour.', tamilMeaning: 'நாளின் ஒரு குறிப்பிட்ட நேரம்' },
  { word: 'நிலா', transliteration: 'Nilaa', meaning: 'Moonlight spilling silver across courtyards.', tamilMeaning: 'இரவு வானின் குளிர்ந்த ஒளி' },
  { word: 'விண்மீன்', transliteration: 'Vinmeen', meaning: 'Star shining faintly beyond city haze.', tamilMeaning: 'வானில் மின்னும் நட்சத்திரம்' },
  { word: 'மேகம்', transliteration: 'Megam', meaning: 'Monsoon cloud gathering slowly above hills.', tamilMeaning: 'மழையைச் சுமக்கும் வானக் கூட்டம்' },
  { word: 'தாளம்', transliteration: 'Thaalam', meaning: 'Measured rhythmic pulse beneath song or prose.', tamilMeaning: 'இசையின் கால அளவு ஒழுங்கு' },
  { word: 'அகல்', transliteration: 'Agal', meaning: 'Clay oil lamp shaped simply for warm light.', tamilMeaning: 'மண்ணால் செய்யப்பட்ட சிறு விளக்கு' },
  { word: 'மொழி', transliteration: 'Mozhi', meaning: 'Language carrying memory across generations.', tamilMeaning: 'உணர்வைப் பகிரும் சொற்களின் அமைப்பு' },
  { word: 'ஓசை', transliteration: 'Osai', meaning: 'Natural sound, chime, or resonant hush.', tamilMeaning: 'காதுக்கு எட்டும் ஒலி' },
];

const FALLBACK_WEBSITES = [
  { title: 'The Public Domain Review', url: 'https://publicdomainreview.org/', displayUrl: 'publicdomainreview.org', note: 'Illustrated essays celebrating curious forgotten books, prints, and archival ephemera in the public commons.', tag: 'Archival Journal' },
  { title: 'The Pudding — Visual Essays', url: 'https://pudding.cool/', displayUrl: 'pudding.cool', note: 'Data journalism set with patient pacing, hand-tuned typography, and crisp narrative scrolls.', tag: 'Visual Storytelling' },
  { title: 'SiteInspire — Minimalist Showcase', url: 'https://www.siteinspire.com/', displayUrl: 'siteinspire.com', note: 'Minimalist grid discipline where negative space carries as much structure as ink.', tag: 'Grid & Type' },
  { title: 'Are.na — Explore Channels', url: 'https://www.are.na/explore', displayUrl: 'are.na', note: 'An unhurried index of visual research, typographic fragments, and reader collections.', tag: 'Curatorial Web' },
  { title: 'Typewolf — Web Typography', url: 'https://www.typewolf.com/', displayUrl: 'typewolf.com', note: 'Daily type specimens demonstrating how serif and sans pairings shape reading mood.', tag: 'Typography' },
  { title: 'Letterform Archive', url: 'https://letterformarchive.org/', displayUrl: 'letterformarchive.org', note: 'A tactile sanctuary of historic posters, concrete poetry, and lead-type specimens.', tag: 'Type History' },
  { title: 'Fonts In Use', url: 'https://fontsinuse.com/', displayUrl: 'fontsinuse.com', note: 'A public index documenting real-world typography from paperbacks to civic signage.', tag: 'Type Index' },
  { title: 'The Marginalian', url: 'https://www.themarginalian.org/', displayUrl: 'themarginalian.org', note: 'Long-form reflections weaving science, literature, philosophy, and botanical notebooks.', tag: 'Literary Criticism' },
  { title: 'Craig Mod — Roden & Notebooks', url: 'https://craigmod.com/', displayUrl: 'craigmod.com', note: 'Field dispatches from long walks, photobooks, and durable independent publishing.', tag: 'Walk & Print' },
  { title: 'Low-Tech Magazine', url: 'https://solar.lowtechmagazine.com/', displayUrl: 'solar.lowtechmagazine.com', note: 'Solar-powered web journal paired with textured ink imagery and quiet simplicity.', tag: 'Minimal Web' },
  { title: 'Present & Correct', url: 'https://www.presentandcorrect.com/blogs/journal', displayUrl: 'presentandcorrect.com', note: 'Stationery archaeology celebrating ruled graph paper, stamps, and European office order.', tag: 'Paper & Objects' },
  { title: 'The Brand Identity', url: 'https://the-brandidentity.com/', displayUrl: 'the-brandidentity.com', note: 'Tightly edited Swiss-inflected design writing focused on editorial systems and print craft.', tag: 'Design Press' },
  { title: 'Dense Discovery', url: 'https://www.densediscovery.com/', displayUrl: 'densediscovery.com', note: 'Thoughtful weekly curation of humane software, architecture books, and print zines.', tag: 'Indie Web' },
  { title: 'Coudal Fresh Signals', url: 'https://www.coudal.com/', displayUrl: 'coudal.com', note: 'Long-running Chicago studio notebook pointing toward strange and joyful corners of the web.', tag: 'Studio Notebook' },
  { title: 'Httpster — Web Inspiration', url: 'https://httpster.net/', displayUrl: 'httpster.net', note: 'Clean gallery of independent studio websites with bold type hierarchies and honest HTML.', tag: 'Web Showcase' },
  { title: 'Web Design Museum', url: 'https://www.webdesignmuseum.org/', displayUrl: 'webdesignmuseum.org', note: 'Preserving pixel fonts, table layouts, and early browser interfaces from the 1990s onward.', tag: 'Web Archive' },
  { title: 'Kottke.org', url: 'https://kottke.org/', displayUrl: 'kottke.org', note: 'Nearly three decades of daily human-filtered observations across cinema, maps, and books.', tag: 'Human Linklog' },
  { title: 'Aeon Magazine', url: 'https://aeon.co/essays', displayUrl: 'aeon.co', note: 'Unhurried philosophical and historical essays crafted to be read in a single quiet sitting.', tag: 'Long-Form Essays' },
  { title: 'Works in Progress', url: 'https://worksinprogress.co/', displayUrl: 'worksinprogress.co', note: 'Detailed essays on infrastructure, metallurgy, public transit, and the history of progress.', tag: 'History & Systems' },
  { title: 'Quanta Magazine', url: 'https://www.quantamagazine.org/', displayUrl: 'quantamagazine.org', note: 'Illuminating journalism on physics, prime numbers, biology, and theoretical computer science.', tag: 'Science Reporting' },
  { title: 'Noema Magazine', url: 'https://www.noemamag.com/', displayUrl: 'noemamag.com', note: 'Cross-cultural essays examining cities, ecology, planetary governance, and thought.', tag: 'World Ideas' },
  { title: 'Cabinet Magazine', url: 'https://www.cabinetmagazine.org/', displayUrl: 'cabinetmagazine.org', note: 'Art and material culture quarterly exploring unusual artifacts, clouds, fences, and shadows.', tag: 'Material Culture' },
  { title: 'The Paris Review Daily', url: 'https://www.theparisreview.org/blog/', displayUrl: 'theparisreview.org', note: 'Writers’ interviews, manuscript drafts, and sharp short reflections on literary craft.', tag: 'Letters & Fiction' },
  { title: "Lapham's Quarterly", url: 'https://www.laphamsquarterly.org/', displayUrl: 'laphamsquarterly.org', note: 'Primary historical voices gathered across centuries around a single enduring human theme.', tag: 'Historical Reader' },
  { title: 'Emergence Magazine', url: 'https://emergencemagazine.org/', displayUrl: 'emergencemagazine.org', note: 'Interactive audio-visual essays connecting ecology, language, and sacred geography.', tag: 'Place & Ecology' },
  { title: 'Poets.org — Poem-a-Day', url: 'https://poets.org/poem-a-day', displayUrl: 'poets.org', note: 'Daily contemporary and archival verse accompanied by poet notes and reading audio.', tag: 'Daily Verse' },
  { title: 'Hundred Rabbits', url: 'https://100r.co/', displayUrl: '100r.co', note: 'Off-grid software craft, lightweight illustration tools, and maritime field notes from a sailboat.', tag: 'Frugal Computing' },
  { title: 'David Rumsey Map Collection', url: 'https://www.davidrumsey.com/', displayUrl: 'davidrumsey.com', note: 'More than a hundred thousand high-resolution historical globes, sea charts, and city plans.', tag: 'Cartography' },
  { title: 'Internet Archive Books', url: 'https://archive.org/details/texts', displayUrl: 'archive.org', note: 'An open digital library safeguarding out-of-print editions, pamphlets, and dictionaries.', tag: 'Open Library' },
  { title: 'Project Gutenberg', url: 'https://www.gutenberg.org/', displayUrl: 'gutenberg.org', note: 'Plain-text and cleanly typeset public-domain classics readable on every screen.', tag: 'Plain Text Classics' },
  { title: 'Tamil Virtual Academy', url: 'https://www.tamilvu.org/', displayUrl: 'tamilvu.org', note: 'Digital treasury of Sangam poetry, Thirukkural commentaries, and palm-leaf lexicons.', tag: 'Tamil Heritage' },
  { title: 'Europeana Collections', url: 'https://www.europeana.eu/en', displayUrl: 'europeana.eu', note: 'Cross-archive federation spanning botanical watercolors, theater playbills, and maps.', tag: 'Museum Commons' },
  { title: 'Colossal Art Archive', url: 'https://www.thisiscolossal.com/', displayUrl: 'thisiscolossal.com', note: 'Daily dispatches on printmaking, kinetic sculpture, glassblowing, and public art.', tag: 'Visual Craft' },
  { title: "It's Nice That", url: 'https://www.itsnicethat.com/', displayUrl: 'itsnicethat.com', note: 'Editorial coverage of illustration, typography, book design, and independent studios.', tag: 'Graphic Arts' },
  { title: 'Spoon & Tamago', url: 'https://www.spoon-tamago.com/', displayUrl: 'spoon-tamago.com', note: 'Thoughtful reporting on Japanese joinery, poster design, ceramics, and street architecture.', tag: 'Craft & Form' },
  { title: 'MUBI Notebook', url: 'https://mubi.com/en/notebook', displayUrl: 'mubi.com', note: 'International cinema criticism, poster restorations, and director field notebooks.', tag: 'Cinema Journal' },
  { title: 'The Criterion Current', url: 'https://www.criterion.com/current', displayUrl: 'criterion.com', note: 'Essays on restoration, film score craft, cinematography, and world repertory cinema.', tag: 'Film Criticism' },
  { title: 'Hyperallergic', url: 'https://hyperallergic.com/', displayUrl: 'hyperallergic.com', note: 'Independent reporting on exhibitions, conservation debates, artists’ books, and museums.', tag: 'Art Criticism' },
  { title: 'Brutalist Websites', url: 'https://brutalistwebsites.com/', displayUrl: 'brutalistwebsites.com', note: 'A survey of raw, high-contrast web layouts stripped down to border lines and utility.', tag: 'Brutalist Layout' },
  { title: 'Monoskop Log', url: 'https://monoskop.org/log/', displayUrl: 'monoskop.org', note: 'A collaborative bibliography tracking avant-garde typography, media theory, and zines.', tag: 'Avant-Garde Archive' },
  { title: 'Standard Ebooks', url: 'https://standardebooks.org/', displayUrl: 'standardebooks.org', note: 'Carefully proofread, freshly typeset free editions of classic literature.', tag: 'Digital Typesetting' },
  { title: 'Awwwards Showcase', url: 'https://www.awwwards.com/websites/', displayUrl: 'awwwards.com', note: 'There is peace in the look and feel of a calm webpage. Do not hurry; just scroll.', tag: 'Interactive Editorial' },
  { title: 'Open Culture', url: 'https://www.openculture.com/', displayUrl: 'openculture.com', note: 'Curated lectures, silent cinema restorations, audio poetry, and open syllabi.', tag: 'Open Culture' },
  { title: 'Nautilus Science', url: 'https://nautil.us/', displayUrl: 'nautil.us', note: 'Single-theme issues connecting physics, memory, biology, and literary narrative.', tag: 'Science & Story' },
  { title: 'Longreads', url: 'https://longreads.com/', displayUrl: 'longreads.com', note: 'Curated narrative non-fiction, investigative reporting, and literary profiles.', tag: 'Reported Essays' },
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
  { text: 'The invariable mark of wisdom is to see the miraculous in the common.', author: 'Ralph Waldo Emerson', source: 'niche' },
  { text: 'To pay attention, this is our endless and proper work.', author: 'Mary Oliver', source: 'niche' },
  { text: 'Do not hurry; do not rest.', author: 'Johann Wolfgang von Goethe', source: 'niche' },
  { text: 'What we do not see is often what holds together what we see.', author: 'Simone Weil', source: 'niche' },
  { text: 'In the midst of winter, I found there was, within me, an invincible summer.', author: 'Albert Camus', source: 'niche' },
  { text: 'Literature is news that stays news.', author: 'Ezra Pound', source: 'niche' },
  { text: 'How we spend our days is, of course, how we spend our lives.', author: 'Annie Dillard', source: 'niche' },
  { text: 'Details make perfection, and perfection is not a detail.', author: 'Leonardo da Vinci', source: 'niche' },
  { text: 'We read to know we are not alone.', author: 'William Nicholson', source: 'niche' },
  { text: 'Simplicity is about subtracting the obvious and adding the meaningful.', author: 'John Maeda', source: 'niche' },
  { text: 'One must still have chaos in oneself to be able to give birth to a dancing star.', author: 'Friedrich Nietzsche', source: 'niche' },
  { text: 'The real voyage of discovery consists not in seeking new landscapes, but in having new eyes.', author: 'Marcel Proust', source: 'niche' },
];

const RICH_FALLBACK_NEWS_BANK = {
  tamilNadu: [
    [
      {
        headline: 'Chennai & Delta Manuscript Libraries Expand Open Tamil Digitisation',
        detail:
          'Community archives across Chennai, Thanjavur, and Madurai are scanning out-of-print twentieth-century Tamil periodicals, music sabha souvenirs, and Sangam commentaries into searchable Unicode editions for students and researchers.',
        sourceName: 'The Hindu',
        sourceUrl: 'https://www.thehindu.com/news/cities/chennai/',
      },
      {
        headline: 'Northeast Monsoon Bird Surveys Track Recovery at Pulicat and Point Calimere',
        detail:
          'Coastal wetland monitors along Pulicat lagoon and the Gulf of Mannar report steady arrivals of painted storks, flamingos, and shorebirds following cooler northerly winds and restored mangrove tidal channels.',
        sourceName: 'The Hindu Tamil Nadu',
        sourceUrl: 'https://www.thehindu.com/news/national/tamil-nadu/',
      },
      {
        headline: 'Handloom Co-operatives in Kanchipuram & Arni Scale Natural-Dye Clusters',
        detail:
          'Regional weaving societies are pairing indigo, madder, and myrobalan natural dye baths with direct apprentice stipends so younger weavers sustain fine korvai silk-cotton border craft.',
        sourceName: 'The New Indian Express',
        sourceUrl: 'https://www.newindianexpress.com/states/tamil-nadu',
      },
    ],
    [
      {
        headline: 'Tamil Nadu Solar-Powered Cold Storage Expands Across Vegetable Belts',
        detail:
          'Farm-gate modular solar chillers deployed across Dindigul, Krishnagiri, and Erode help horticulture collectives cut post-harvest spoilage of tomatoes, greens, and jasmine harvests without diesel backup.',
        sourceName: 'The Hindu Tamil Nadu',
        sourceUrl: 'https://www.thehindu.com/news/national/tamil-nadu/',
      },
      {
        headline: 'Heritage Letterpress & Book-Binding Studios Host Youth Typography Walks',
        detail:
          'Historians in George Town and Mylapore are documenting surviving lead-type Tamil fonts and bilingual nineteenth-century printing presses before they disappear from commercial print alleys.',
        sourceName: 'The Hindu',
        sourceUrl: 'https://www.thehindu.com/news/cities/chennai/',
      },
      {
        headline: 'Cauvery Basin Tank Desilting Strengthens Groundwater Recharge Before Dry Months',
        detail:
          'Village water-user associations report higher post-rain storage retention in linked kulam tanks after clearing silt inlets and reinforcing earthen bunds along minor tributaries.',
        sourceName: 'DT Next',
        sourceUrl: 'https://www.dtnext.in/news/tamilnadu',
      },
    ],
  ],
  india: [
    [
      {
        headline: 'ISRO Advances Reusable Stage Recovery & Small-Satellite Commercial Manifest',
        detail:
          'Engineers in Bengaluru and Sriharikota continue qualifying winged landing guidance systems and modular SSLV upper-stage hardware designed to cut turnaround costs for academic and weather payloads.',
        sourceName: 'ISRO Updates',
        sourceUrl: 'https://www.isro.gov.in/',
      },
      {
        headline: 'Regional Language Digital Public Tools Add Voice Navigation Across Rural Portals',
        detail:
          'Public-sector engineering teams are integrating low-bandwidth speech recognition across twenty-two scheduled languages so farmers and senior citizens can query welfare, land, and weather records by voice.',
        sourceName: 'The Hindu National',
        sourceUrl: 'https://www.thehindu.com/news/national/',
      },
      {
        headline: 'District Solar Microgrids Lower Daytime Irrigation Expenses in Semi-Arid Belts',
        detail:
          'Decentralized feeder solarisation across Maharashtra, Rajasthan, and Tamil Nadu shifts agricultural pumping onto reliable midday solar supply, reducing diesel outlays and grid line losses.',
        sourceName: 'Indian Express',
        sourceUrl: 'https://indianexpress.com/section/india/',
      },
    ],
    [
      {
        headline: 'Bilingual Independent Book Imprints See Growing Readership Across Tier-2 Cities',
        detail:
          'Publishers across Kochi, Pune, Jaipur, and Chennai are commissioning parallel Tamil, Malayalam, Marathi, and Hindi literary translations with brisk sales at municipal book fairs.',
        sourceName: 'Scroll.in',
        sourceUrl: 'https://scroll.in/',
      },
      {
        headline: 'National Archaeological Survey Documents Restored Stepwells & Temple Water Systems',
        detail:
          'Conservation architects completed structural mapping of centuries-old rain-harvesting stepped tanks across Gujarat, Karnataka, and Tamil Nadu, reviving local urban water reserves.',
        sourceName: 'The Hindu National',
        sourceUrl: 'https://www.thehindu.com/news/national/',
      },
      {
        headline: 'Rail Freight Corridors Shift Heavy Industrial Cargo Onto Electrified Dedicated Tracks',
        detail:
          'Faster electric freight schedules between western ports and northern manufacturing hubs cut highway congestion while lowering per-tonne diesel emissions.',
        sourceName: 'Indian Express',
        sourceUrl: 'https://indianexpress.com/section/india/',
      },
    ],
  ],
  international: [
    [
      {
        headline: 'European & East Asian Rail Operators Trial Single Cross-Border Digital Passes',
        detail:
          'Regional rail networks are standardizing open contactless fare clearing so passengers can cross municipal and national borders without juggling separate ticketing apps.',
        sourceName: 'BBC World',
        sourceUrl: 'https://www.bbc.com/news/world',
      },
      {
        headline: 'Autonomous Deep-Ocean Arvor Floats Expand Southern Hemisphere Thermal Mapping',
        detail:
          'Marine climate institutes launched hundreds of battery-powered profiling floats diving two kilometers below the surface every ten days to measure heat storage across the Indian and Pacific oceans.',
        sourceName: 'Reuters World',
        sourceUrl: 'https://www.reuters.com/world/',
      },
      {
        headline: 'Global Museums Release High-Resolution Public Domain Architectural & Botanical Folios',
        detail:
          'Curatorial consortia opened tens of thousands of uncompressed archival plates—ranging from nineteenth-century botanical watercolors to theater stage drawings—for unrestricted scholarly and creative reuse.',
        sourceName: 'Public Domain Review',
        sourceUrl: 'https://publicdomainreview.org/',
      },
    ],
    [
      {
        headline: 'Joint Optical & Radio Observatories Track Newly Discovered Temperate Exoplanets',
        detail:
          'Telescopes in Chile, the Canary Islands, and Australia synchronized transit spectroscopy runs to measure atmospheric water vapor and carbon signatures on nearby rocky worlds.',
        sourceName: 'Nature News',
        sourceUrl: 'https://www.nature.com/news',
      },
      {
        headline: 'Mediterranean Cities Scale Shade Corridors & Pale Pavement Coatings for Heat Resilience',
        detail:
          'Municipal planners from Seville to Athens are combining native street trees with reflective mineral road coatings that lower afternoon neighborhood air temperatures by several degrees.',
        sourceName: 'BBC World',
        sourceUrl: 'https://www.bbc.com/news/world',
      },
      {
        headline: 'Cross-National Grid Interconnectors Balance Offshore Wind With Hydro Storage',
        detail:
          'Subsea high-voltage cables linking North Sea wind arrays to pumped mountain reservoirs help smooth evening demand peaks across multiple electrical grids.',
        sourceName: 'Reuters World',
        sourceUrl: 'https://www.reuters.com/world/',
      },
    ],
  ],
  tech: [
    [
      {
        headline: 'Local-First Software & SQLite/CRDT Architectures Gain Everyday Production Adoption',
        detail:
          'Developers are shifting note-taking, design, and inbox tools toward offline-first sync engines stored in local SQLite or IndexedDB files, giving users zero-latency responsiveness and data ownership.',
        sourceName: 'Hacker News',
        sourceUrl: 'https://news.ycombinator.com/',
      },
      {
        headline: 'Browser Engines Standardize WebGPU Compute Shaders & CSS Anchor Positioning',
        detail:
          'New cross-browser web standards allow rich client-side graphics, local inference, and popover layouts natively without heavyweight third-party JavaScript bundles.',
        sourceName: 'MDN Blog',
        sourceUrl: 'https://developer.mozilla.org/en-US/blog/',
      },
      {
        headline: 'RISC-V Open Silicon Moves Into Quiet Home Servers & Embedded Lab Kits',
        detail:
          'Low-wattage fanless development boards built around the open RISC-V instruction set are making self-hosted storage and university architecture labs more affordable.',
        sourceName: 'Ars Technica',
        sourceUrl: 'https://arstechnica.com/',
      },
    ],
    [
      {
        headline: 'Closed-Loop Lithium & Graphite Recycling Scales Commercial Cell Recovery',
        detail:
          'Clean-tech refiners are adopting hydrometallurgical recovery that reclaims battery-grade nickel, cobalt, and lithium at lower furnace temperatures than conventional smelting.',
        sourceName: 'IEEE Spectrum',
        sourceUrl: 'https://spectrum.ieee.org/',
      },
      {
        headline: 'Independent Publishers Return to Plain-Text Feeds, Static Sites & RSS Readers',
        detail:
          'Minimalist writers and engineers are pairing clean static pages with chronological RSS and plain-text archives to avoid algorithmic feed churn and heavy ad trackers.',
        sourceName: 'Hacker News',
        sourceUrl: 'https://news.ycombinator.com/',
      },
      {
        headline: 'Passkey & Hardware-Bound Cryptography Replace SMS One-Time Codes Across Web Apps',
        detail:
          'Wider operating-system support for synced WebAuthn passkeys helps reduce phishing account takeovers while simplifying everyday cross-device login.',
        sourceName: 'Ars Technica',
        sourceUrl: 'https://arstechnica.com/',
      },
    ],
  ],
  ai: [
    [
      {
        headline: 'Compact Open-Weight Reasoning Models Run Efficiently on Laptop-Class GPUs',
        detail:
          'Advances in quantization, speculative decoding, and curated synthetic training sets allow 7B-to-14B parameter models to handle coding, translation, and summarization locally with modest memory.',
        sourceName: 'Hugging Face Blog',
        sourceUrl: 'https://huggingface.co/blog',
      },
      {
        headline: 'Indic & Tamil Tokenizer Benchmarks Cut Character Fragmentation & Inference Cost',
        detail:
          'New multilingual language designs read Tamil syllables cleanly, improving comprehension accuracy and response speed for regional readers.',
        sourceName: 'AI4Bharat',
        sourceUrl: 'https://ai4bharat.iitm.ac.in/',
      },
      {
        headline: 'Structured Tool-Use & Verifiable Grounding Replace Unchecked Free-Form Answers',
        detail:
          'Engineering teams increasingly wrap language models with strict schema validation, live retrieval grounding, and abstention checks when source evidence is missing.',
        sourceName: 'MIT Technology Review',
        sourceUrl: 'https://www.technologyreview.com/topic/artificial-intelligence/',
      },
    ],
    [
      {
        headline: 'Low-Latency On-Device Speech Synthesis Improves Screen Readers & Audio Editions',
        detail:
          'Lightweight neural voice models running offline generate natural prosody under 80 milliseconds, aiding visually impaired readers and multilingual document narration.',
        sourceName: 'Hugging Face Blog',
        sourceUrl: 'https://huggingface.co/blog',
      },
      {
        headline: 'Test-Time Verification Loops Catch Arithmetic & Code Bugs Before Output Delivery',
        detail:
          'Rather than scaling model weights alone, research labs pair fast draft generators with automated sandbox execution and rubric checkers to solve multi-step engineering tasks.',
        sourceName: 'Quanta Magazine',
        sourceUrl: 'https://www.quantamagazine.org/tag/artificial-intelligence/',
      },
      {
        headline: 'Synthetic Biology & Materials Models Accelerate Non-Toxic Battery Electrolyte Screening',
        detail:
          'Graph neural networks trained on crystal-structure simulations let chemists narrow thousands of solid-state electrolyte candidates down to a handful for lab synthesis.',
        sourceName: 'MIT News AI',
        sourceUrl: 'https://news.mit.edu/topic/artificial-intelligence2',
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
        'In software and web publishing too, small durable artifacts—plain-text chapters, clean RSS feeds, readable broadsheets with zero clutter—preserve agency over time. Instead of chasing tomorrow’s noisy platform, you quietly accumulate a searchable trail of what genuinely taught you something.',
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
          'Archaeologists have opened three-thousand-year-old sealed honey jars that remained unspoiled because honey naturally draws away moisture, stays mildly acidic, and produces trace natural preservatives.',
      },
    ],
    [
      {
        topic: 'Unbroken Tamil Type Continuity',
        detail:
          'Across two millennia, Tamil shifted smoothly from Brahmi rock inscriptions to Chola copper plates, wooden letterpress blocks, and modern digital type while keeping the core vowel-consonant syllabic structure readable across eras.',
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

function getDateBankIndex(dateStr) {
  const [y, m, d] = String(dateStr || '2026-10-19').split('-').map(Number);
  const dt = Date.UTC(y || 2026, (m || 1) - 1, d || 1);
  const epoch = Date.UTC(2026, 9, 19); // 2026-10-19
  const dayOffset = Math.max(0, Math.floor((dt - epoch) / 86400000));
  return dayOffset % CURATED_WORD_BANKS.length;
}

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
  const eng = String(issue?.words?.english?.word || '')
    .replace(/[^A-Za-z]/g, '')
    .toUpperCase();
  const tamTrans = String(issue?.words?.tamil?.transliteration || '')
    .replace(/[^A-Za-z]/g, '')
    .toUpperCase();

  const issueMeanings = {};
  if (issue?.wordSearch?.wordMeanings && typeof issue.wordSearch.wordMeanings === 'object') {
    for (const [k, v] of Object.entries(issue.wordSearch.wordMeanings)) {
      const cleanKey = String(k || '').replace(/[^A-Za-z]/g, '').toUpperCase();
      if (cleanKey && typeof v === 'string' && v.trim()) {
        issueMeanings[cleanKey] = v.trim();
      }
    }
  }
  if (eng && issue?.words?.english?.definition) {
    issueMeanings[eng] = String(issue.words.english.definition).trim();
  }
  if (tamTrans && issue?.words?.tamil?.meaning) {
    issueMeanings[tamTrans] = String(issue.words.tamil.meaning).trim();
  }

  if (issue?.wordSearch?.words?.length >= 4) {
    const wordMeanings = { ...issueMeanings };
    for (const w of issue.wordSearch.words) {
      const clean = String(w || '').replace(/[^A-Za-z]/g, '').toUpperCase();
      if (clean && !wordMeanings[clean]) {
        const m = lookupWordMeaning(clean, issueMeanings);
        if (m) wordMeanings[clean] = m;
      }
    }
    return {
      date: issue.wordSearch.date || dateStr,
      theme: issue.wordSearch.theme || `${eng || 'Daily'} & Literary Dispatch`,
      words: issue.wordSearch.words,
      wordMeanings,
    };
  }

  const bank = CURATED_WORD_BANKS[getDateBankIndex(dateStr)] || CURATED_WORD_BANKS[0];
  const candidatePool = [
    eng,
    tamTrans,
    ...bank.entries.map((e) => e.word),
    ...EXTRA_UNIQUE_ENTRIES.map((e) => e.word),
  ];

  const words = [];
  const seen = new Set();
  const wordMeanings = { ...issueMeanings };

  for (const w of candidatePool) {
    const clean = String(w || '').replace(/[^A-Za-z]/g, '').toUpperCase();
    if (clean.length >= 3 && clean.length <= 11 && !seen.has(clean)) {
      seen.add(clean);
      words.push(clean);
      if (!wordMeanings[clean]) {
        const m = lookupWordMeaning(clean, issueMeanings);
        if (m) wordMeanings[clean] = m;
      }
    }
    if (words.length >= 8) break;
  }

  return {
    date: dateStr,
    theme: bank.theme || `${eng || 'Daily'} & Literary Dispatch`,
    words,
    wordMeanings,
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

function sanitizeHttpUrl(url) {
  const clean = String(url || '').trim();
  if (/^https?:\/\//i.test(clean)) return clean;
  return '';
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
            return { headline: '', detail: stripUrls(item), sourceName: '', sourceUrl: '' };
          }
          if (item && typeof item === 'object') {
            const sourceUrl = sanitizeHttpUrl(item.sourceUrl || item.url || '');
            const sourceName = stripUrls(item.sourceName || '');
            return {
              headline: stripUrls(item.headline || ''),
              detail: stripUrls(item.detail || ''),
              sourceName: sourceName || (sourceUrl ? 'Source' : ''),
              sourceUrl,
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
      sourceName: stripUrls(it.sourceName || '') || (it.sourceUrl ? 'Source' : ''),
      sourceUrl: sanitizeHttpUrl(it.sourceUrl || ''),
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
      sourceName: stripUrls(x.sourceName || 'Wikipedia Current Events'),
      sourceUrl: sanitizeHttpUrl(x.sourceUrl || 'https://en.wikipedia.org/wiki/Portal:Current_events'),
    }));
  }

  if (Array.isArray(liveTech) && liveTech.length >= 2) {
    tech = [
      ...liveTech.slice(0, 2).map((x) => ({
        headline: stripUrls(x.headline),
        detail: stripUrls(x.detail),
        sourceName: stripUrls(x.sourceName || 'Hacker News'),
        sourceUrl: sanitizeHttpUrl(x.sourceUrl || 'https://news.ycombinator.com/'),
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

export function deriveAptPictureTitle(rawTitle, creator = '', sourceLabel = '') {
  let text = String(rawTitle || '').trim();
  text = text
    .replace(/https?:\/\/\S*/gi, '')
    .replace(/www\.\S*/gi, '')
    .replace(/[#@][A-Za-z0-9_]+/g, '')
    .replace(/\b(check out|full video|youtube|watch here|follow us|link in bio)\b.*$/i, '')
    .replace(
      /^(the\s+animation\s+that\s+shows|an?\s+animation\s+of|an?\s+photograph\s+of|photograph\s+of|an?\s+image\s+of|image\s+of|an?\s+illustration\s+of|an?\s+picture\s+of|still\s+from|poster\s+for|cover\s+for|this\s+image\s+shows)\s+(the|an|a)?\s*/i,
      ''
    )
    .replace(/\s+/g, ' ')
    .replace(/^[\s\-–—:;,.'"]+|[\s\-–—:;,.'"]+$/g, '');

  const words = text.split(/\s+/).filter(Boolean);
  if (String(rawTitle || '').length >= 74 && words.length > 4) {
    words.pop();
  }
  const trailingStop = new Set([
    'a', 'an', 'the', 'of', 'in', 'on', 'to', 'with', 'and', 'or', 'for', 'from', 'by', 'at', 'into', 'is', 'are', 'was', 'were', 'i', 'it',
  ]);
  while (words.length && trailingStop.has(words[words.length - 1].toLowerCase().replace(/[.,;:]+$/, ''))) {
    words.pop();
  }

  const joined = words.join(' ').replace(/^[\s\-–—:;,.]+|[\s\-–—:;,.]+$/g, '');
  const clause = joined.split(/[.;!|\n]|—/)[0].trim();
  const clauseWords = clause.split(/\s+/).filter(Boolean).slice(0, 6);
  while (clauseWords.length && trailingStop.has(clauseWords[clauseWords.length - 1].toLowerCase())) {
    clauseWords.pop();
  }
  const clean = clauseWords.join(' ').replace(/^[\s\-–—:;,.]+|[\s\-–—:;,.]+$/g, '');

  if (clean.length >= 4) {
    return clean[0].toUpperCase() + clean.slice(1);
  }
  if (creator) return `Study by ${String(creator).trim().slice(0, 34)}`;
  if (sourceLabel) return `${String(sourceLabel).trim().slice(0, 32)} Plate`;
  return 'Archival Visual Study';
}

function cleanImageEntry(img) {
  if (!img || typeof img !== 'object') return img;
  return {
    ...img,
    title: deriveAptPictureTitle(img.title, img.creator, img.sourceLabel),
  };
}

const FALLBACK_WORLD_FRONTPAGE_ITEMS = [
  {
    title: 'Why Old Cities Stay Cool Without Air Conditioning',
    url: 'https://worksinprogress.co/',
    domain: 'worksinprogress.co',
    category: 'Architecture',
    summary: 'Shaded courtyards, lime plaster, windcatchers, and narrow stone streets work together as passive thermal architecture.',
  },
  {
    title: 'How Honeybees Use Geometry to Pack Cells With Minimum Wax',
    url: 'https://www.quantamagazine.org/',
    domain: 'quantamagazine.org',
    category: 'Mathematics',
    summary: 'Mathematicians examine how rhombic dodecahedra and pentagon transitions minimize structural material inside irregular hives.',
  },
  {
    title: 'The First Map of Every Ocean Trench Measured From Orbit',
    url: 'https://www.nature.com/',
    domain: 'nature.com',
    category: 'Earth Science',
    summary: 'Satellite radar altimetry detects minuscule sea-surface gravity dips created by submerged seamounts and fracture zones.',
  },
  {
    title: 'SQLite and the Quiet Case for Small, Single-File Software',
    url: 'https://news.ycombinator.com/',
    domain: 'news.ycombinator.com',
    category: 'Software',
    summary: 'Why a public-domain single-file library still beats sprawling architectures for durability and simple debugging.',
  },
  {
    title: "Montaigne's Private Library Ceiling and Keeping Doubt Visible",
    url: 'https://publicdomainreview.org/',
    domain: 'publicdomainreview.org',
    category: 'History',
    summary: 'Carved mottoes along sixteenth-century oak rafters reveal how essay writing grew out of honest hesitation.',
  },
];

function sanitizeTrendingWeb(rawItems) {
  if (!Array.isArray(rawItems)) return [];
  const out = [];
  for (const item of rawItems) {
    if (!item || typeof item !== 'object') continue;
    const url = sanitizeHttpUrl(item.url || '');
    const title = stripUrls(item.title || '');
    if (!url || !title) continue;
    let domain = stripUrls(item.domain || '');
    if (!domain) {
      try {
        domain = new URL(url).hostname.replace(/^www\./i, '');
      } catch {
        domain = 'web';
      }
    }
    out.push({
      title,
      url,
      domain,
      category: stripUrls(item.category || 'Trending Web') || 'Trending Web',
      summary: stripUrls(item.summary || '') || `Trending across ${domain}.`,
    });
  }
  return out;
}

function normalizeIssue(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const dateStr = raw.date || '';
  const website = raw.websiteOfTheDay && typeof raw.websiteOfTheDay === 'object'
    ? { ...raw.websiteOfTheDay }
    : {};
  delete website.moreUrl;

  const rawShowcase = raw.posterShowcase && typeof raw.posterShowcase === 'object'
    ? raw.posterShowcase
    : {};

  const normalized = {
    ...raw,
    masthead: 'MOCKPOET',
    heroImages: Array.isArray(raw.heroImages) ? raw.heroImages.map(cleanImageEntry) : raw.heroImages,
    triptychImages: Array.isArray(raw.triptychImages) ? raw.triptychImages.map(cleanImageEntry) : raw.triptychImages,
    posterShowcase: {
      ...rawShowcase,
      moviePoster: rawShowcase.moviePoster ? cleanImageEntry(rawShowcase.moviePoster) : null,
      albumCover: rawShowcase.albumCover ? cleanImageEntry(rawShowcase.albumCover) : null,
    },
    trendingWeb: sanitizeTrendingWeb(raw.trendingWeb),
    websiteOfTheDay: website,
    newsBriefs: sanitizeNewsBriefs(raw.newsBriefs, dateStr),
    pocketNote: raw.pocketNote && raw.pocketNote.text ? raw.pocketNote : getPocketNoteForDate(dateStr),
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
  return Array.from(byDate.values()).sort((a, b) => {
    const dateCmp = String(b.date || '').localeCompare(String(a.date || ''));
    if (dateCmp !== 0) return dateCmp;
    return Number(b.issueNumber || 0) - Number(a.issueNumber || 0);
  });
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

const SERIAL_COLLECTION_SPECS = [
  ['weight_of_promises', 'The Weight of Promises', 'Novel'],
  ['indifferent_shore', 'The Indifferent Shore', 'Novel'],
  ['moonbound_devotion', 'Moonbound Devotion', 'Novel'],
  ['sun_also_rises_again', 'The Sun Also Rises Again', 'Novel'],
  ['clueless_mind', 'Clueless Mind', 'Novel'],
  ['bureaucratic_odyssey', 'The Bureaucratic Odyssey', 'Novel'],
  ['quiet_engines', 'The Quiet Engines', 'Non-Fiction'],
  ['before_it_had_a_name', 'Before It Had a Name', 'Non-Fiction'],
  ['clockmakers_alibi', "The Clockmaker's Alibi", 'Drama'],
  ['monsoon_street', 'Glass Houses on Monsoon Street', 'Drama'],
  ['absurd_ascent', 'The Absurd Ascent', 'Drama'],
];

const FALLBACK_NOTES_BLOG_POSTS = [
  {
    category: 'Field Note',
    collection: 'Selected Note',
    title: "L'Eclisse",
    summary: 'Notes on sparse frames, quiet afternoon streets, and how stillness between brief exchanges carries emotional weight.',
    url: 'https://pappater.github.io/notes/d05t',
  },
  {
    category: 'Field Note',
    collection: 'Selected Note',
    title: 'Panruti',
    summary: 'Early morning waiting at a provincial bus stand, reading town nameboards and choosing a road out of curiosity.',
    url: 'https://pappater.github.io/notes/3mk8',
  },
  {
    category: 'Field Note',
    collection: 'Selected Note',
    title: 'Amma Vanthal',
    summary: 'Reflections while listening to a classic Tamil novel about memory, household duty, and unvoiced regret.',
    url: 'https://pappater.github.io/notes/kxev',
  },
  {
    category: 'Field Note',
    collection: 'Selected Note',
    title: 'Archive of a Clueless Man',
    summary: 'Watching a tea master draw long arcs into glass tumblers while small morning routines fold into memory.',
    url: 'https://pappater.github.io/notes/cek1',
  },
  {
    category: 'Field Note',
    collection: 'Selected Note',
    title: 'Like a Blind Fish',
    summary: 'Short observational notes on drifting through crowded streets and noticing small gestures others walk past.',
    url: 'https://pappater.github.io/notes/a2cy',
  },
  {
    category: 'Field Note',
    collection: 'Selected Note',
    title: 'Rest in Peace, Snail',
    summary: 'A brief field note along wet pavement after rain on slow movement, fragile shells, and urban attention.',
    url: 'https://pappater.github.io/notes/nzjv',
  },
  {
    category: 'Field Note',
    collection: 'Selected Note',
    title: "The Sub-Registrar's Verandah",
    summary: 'A quiet scene outside an old public verandah of ceiling fans, stamped ledgers, and patient waiting.',
    url: 'https://pappater.github.io/notes/rev1',
  },
  {
    category: 'Field Note',
    collection: 'Selected Note',
    title: 'Frames & Street Logs',
    summary: 'Single-frame street observations gathered across quiet walks, shopfronts, and passing evening light.',
    url: 'https://pappater.github.io/notes/porh',
  },
];

async function fetchStructuredDispatchesData() {
  const loadEntries = async (novelKey, label, category = null) => {
    try {
      const data = await fetchChaptersData(novelKey);
      const chapters = Array.isArray(data?.chapters) ? [...data.chapters] : [];
      chapters.sort((a, b) => Number(a?.chapter || 0) - Number(b?.chapter || 0));
      return chapters
        .filter((ch) => ch?.chapter_name)
        .map((ch) => ({
          category: category || label,
          collection: label,
          novelKey,
          chapterNumber: Number(ch.chapter || 0),
          title: ch.chapter_name.trim(),
          summary: `${ch.chapter_name.trim()} — featured work in ${label} on mockpoet.`,
          path: `/reader/${novelKey}/${getChapterSlug(ch)}`,
        }));
    } catch {
      return [];
    }
  };

  const loadWorldFrontpageData = async () => {
    try {
      const data = await fetchChaptersData('world_frontpage');
      const chapters = Array.isArray(data?.chapters) ? [...data.chapters] : [];
      chapters.sort((a, b) => Number(a?.chapter || 0) - Number(b?.chapter || 0));
      const dispatches = chapters
        .filter((ch) => ch?.chapter_name)
        .map((ch) => ({
          category: 'World Frontpage',
          collection: 'The World Frontpage',
          novelKey: 'world_frontpage',
          chapterNumber: Number(ch.chapter || 0),
          title: ch.chapter_name.trim(),
          summary: Array.isArray(ch.items) && ch.items.length
            ? `Worldwide trending reads today without category limits: ${ch.items.slice(0, 2).map((i) => i.title).join(' · ')}.`
            : `${ch.chapter_name.trim()} — featured worldwide trending index on mockpoet.`,
          path: `/reader/world_frontpage/${getChapterSlug(ch)}`,
          items: sanitizeTrendingWeb(ch.items),
        }));
      const latestWithItems = [...dispatches].reverse().find((d) => d.items?.length > 0);
      return {
        dispatches,
        latestItems: latestWithItems?.items || [],
      };
    } catch {
      return { dispatches: [], latestItems: [] };
    }
  };

  const [
    essays,
    techEssays,
    editorials,
    howToGuides,
    streamEntries,
    saltAmber,
    hydrogenJukebox,
    ofOldMan,
    wanderingMinstrel,
    tamilPoetry,
    thinaiDrops,
    worldFrontpageData,
    serialLists,
  ] = await Promise.all([
    loadEntries('curious_ledger', 'The Curious Ledger', 'Essay'),
    loadEntries('tech_ledger', 'The Silicon Ledger', 'Essay'),
    loadEntries('morning_editorial', 'The Morning Editorial', 'Essay'),
    loadEntries('everyday_manual', 'The Everyday Manual', 'How-To Guide'),
    loadEntries('unedited_hour', 'The Unedited Hour', 'Stream of Consciousness'),
    loadEntries('salt_and_amber', 'Salt & Amber', 'English Poetry'),
    loadEntries('hydrogen_jukebox', 'Hydrogen Jukebox', 'English Poetry'),
    loadEntries('of_old_man', 'Of Old Man', 'English Poetry'),
    loadEntries('wandering_minstrel', 'Wandering Minstrel', 'English Poetry'),
    loadEntries('tamil_poetry', 'Tamil Poetry', 'Tamil Poetry'),
    loadEntries('thinai_thuligal', 'திணைத் துளிகள் (Thinai Drops)', 'Tamil Poetry'),
    loadWorldFrontpageData(),
    Promise.all(
      SERIAL_COLLECTION_SPECS.map(async ([key, label, kind]) => ({
        key,
        label,
        kind,
        chapters: await loadEntries(key, label, kind),
      }))
    ),
  ]);

  return {
    singlePools: {
      essay: [...essays, ...techEssays, ...editorials],
      howTo: howToGuides,
      stream: streamEntries,
      engPoetry: [...saltAmber, ...hydrogenJukebox, ...ofOldMan, ...wanderingMinstrel],
      tamilPoetry: [...tamilPoetry, ...thinaiDrops],
      worldFrontpage: worldFrontpageData.dispatches,
    },
    trendingWebItems: worldFrontpageData.latestItems,
    serialSeries: serialLists.filter((s) => s.chapters.length > 0),
  };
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
          const firstLinkUrl = sanitizeHttpUrl(nw?.links?.[0]?.content_urls?.desktop?.page || '');
          return {
            headline: firstSentence.slice(0, 110),
            detail: story,
            sourceName: 'Wikipedia Current Events',
            sourceUrl: firstLinkUrl || 'https://en.wikipedia.org/wiki/Portal:Current_events',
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
    const articleUrl = sanitizeHttpUrl(item.url || '');
    let host = 'Hacker News';
    if (articleUrl) {
      try {
        host = new URL(articleUrl).hostname.replace(/^www\./i, '') || 'Hacker News';
      } catch {
        host = 'Hacker News';
      }
    }
    const fallbackHn = `https://news.ycombinator.com/item?id=${item.id}`;
    out.push({
      headline: cleanTitle,
      detail,
      sourceName: host,
      sourceUrl: articleUrl || fallbackHn,
    });
    if (out.length >= 2) break;
  }
  return out;
}

async function composeLiveGistBackedArchive() {
  const digestCfg = CONFIG.digest || {};
  const username = digestCfg.gistUsername || 'pappater';
  const curatedId = digestCfg.curatedImagesGistId || 'd4a84a46d9339d63be6ce67c9f752105';
  const kuralGistId = (digestCfg.thirukkuralGistId || '').trim();
  const nicheGistId = (digestCfg.nicheQuotesGistId || '94d4e69eb365c0bde1af10fe053d10ac').trim();

  const today = new Date();
  const todayDateStr = new Date(
    Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate())
  )
    .toISOString()
    .slice(0, 10);

  const [curatedRaw, nicheRaw, kuralRaw, structuredDispatches, todayWiki, todayHnTech] = await Promise.all([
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
    fetchStructuredDispatchesData(),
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

  const fallbackSingleSlots = [
    { category: 'Essay', collection: 'The Curious Ledger', title: 'Notes on Attention', summary: 'An essay on unhurried observation and long-form craft.', path: '/reader/curious_ledger' },
    { category: 'How-To Guide', collection: 'The Everyday Manual', title: 'How to Fix a Dripping Kitchen Tap Without Plumbers Tape', summary: 'Practical step-by-step repair notes for calm households.', path: '/reader/everyday_manual' },
    { category: 'Stream of Consciousness', collection: 'The Unedited Hour', title: 'Platform 4 Before the 6:15 Local', summary: 'An unfiltered first-person morning monologue.', path: '/reader/unedited_hour' },
    { category: 'English Poetry', collection: 'Salt & Amber', title: 'Salt & Amber Verse', summary: 'Measured English poetry across twilight and memory.', path: '/reader/salt_and_amber' },
    { category: 'Tamil Poetry', collection: 'Tamil Poetry', title: 'காற்றில் கலந்த கவிதை', summary: 'Daily Tamil verse shaped by Sangam terrain and modern cadence.', path: '/reader/tamil_poetry' },
  ];

  const fallbackWorldFrontpage = {
    category: 'World Frontpage',
    collection: 'The World Frontpage',
    title: 'Worldwide Trending Index — Edition 1',
    summary: 'Worldwide trending reads across science, history, economics, arts, craft, and technology.',
    path: '/reader/world_frontpage',
  };

  const { singlePools, serialSeries, trendingWebItems } = structuredDispatches;
  const activeTrendingWeb = trendingWebItems?.length
    ? trendingWebItems
    : FALLBACK_WORLD_FRONTPAGE_ITEMS;
  const issues = [];
  const totalDays = 30;
  const usedWebsites = new Set();
  const usedTitles = new Set();

  // Track serial progression oldest -> newest so every day advances cleanly by 1 chapter
  let serialSeriesIdx = 0;
  let serialChapterIdx = 0;

  for (let offset = totalDays - 1; offset >= 0; offset -= 1) {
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

    const usedEng = new Set(issues.map((i) => i.words?.english?.word).filter(Boolean));
    const usedTam = new Set(issues.map((i) => i.words?.tamil?.word).filter(Boolean));
    const freshEng = FALLBACK_ENGLISH_WORDS.filter((w) => !usedEng.has(w.word));
    const freshTam = FALLBACK_TAMIL_WORDS.filter((w) => !usedTam.has(w.word));
    const english = pickFrom(freshEng.length ? freshEng : FALLBACK_ENGLISH_WORDS, rng);
    const tamil = pickFrom(freshTam.length ? freshTam : FALLBACK_TAMIL_WORDS, rng);
    const kural = pickFrom(kuralsPool, rng);

    const freshSites = FALLBACK_WEBSITES.filter((w) => !usedWebsites.has(w.url));
    const website = pickFrom(freshSites.length ? freshSites : FALLBACK_WEBSITES, rng);
    if (website?.url) usedWebsites.add(website.url);

    const movieScript = pickFrom(FALLBACK_MOVIES, rng);
    const bookLines = pickFrom(FALLBACK_BOOKS, rng);
    const quote = pickFrom(quotesPool.length ? quotesPool : FALLBACK_QUOTES, rng);
    const latlong = pickFrom(FALLBACK_LOCATIONS, rng);

    const pickRandomSlot = (pool, fb) => {
      const sourcePool = pool?.length ? pool : [fb];
      const fresh = sourcePool.filter((c) => !usedTitles.has(c.title));
      const picked = pickFrom(fresh.length ? fresh : sourcePool, rng) || fb;
      if (picked?.title) usedTitles.add(picked.title);
      return picked;
    };

    const wfSlot = singlePools.worldFrontpage?.length
      ? singlePools.worldFrontpage[singlePools.worldFrontpage.length - 1]
      : fallbackWorldFrontpage;

    const pickedDispatches = [
      pickRandomSlot(singlePools.essay, fallbackSingleSlots[0]),
      pickRandomSlot(singlePools.howTo, fallbackSingleSlots[1]),
      pickRandomSlot(singlePools.stream, fallbackSingleSlots[2]),
      pickRandomSlot(singlePools.engPoetry, fallbackSingleSlots[3]),
      pickRandomSlot(singlePools.tamilPoetry, fallbackSingleSlots[4]),
      wfSlot,
      pickRandomSlot(FALLBACK_NOTES_BLOG_POSTS, FALLBACK_NOTES_BLOG_POSTS[0]),
    ];

    let serialCursor = null;
    if (serialSeries.length) {
      const series = serialSeries[serialSeriesIdx % serialSeries.length];
      const ch = series.chapters[serialChapterIdx] || series.chapters[0];
      const unit = series.kind === 'Drama' ? 'Scene' : 'Chapter';
      const chapterNum = ch.chapterNumber || serialChapterIdx + 1;
      pickedDispatches.push({
        ...ch,
        category: `${series.kind} · ${unit} ${chapterNum} of ${series.chapters.length}`,
      });
      serialCursor = {
        seriesKey: series.key,
        title: series.label,
        seriesType: series.kind,
        chapterNum,
        totalInSeries: series.chapters.length,
        seriesIndex: serialSeriesIdx,
      };
      serialChapterIdx += 1;
      if (serialChapterIdx >= series.chapters.length) {
        serialSeriesIdx = (serialSeriesIdx + 1) % serialSeries.length;
        serialChapterIdx = 0;
      }
    }

    const numberedDispatches = pickedDispatches.map((item, idx) => ({
      number: idx + 1,
      ...item,
    }));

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
        dispatches: numberedDispatches,
        trendingWeb: activeTrendingWeb.slice(0, 6),
        serialCursor,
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

  return issues.reverse();
}

const DIGEST_ARCHIVE_CACHE_PREFIX = 'mockpoet_digest_archive_v1_';
const DIGEST_ARCHIVE_TTL_MS = 15 * 60 * 1000;
const KURAL_CACHE_TTL_MS = 60 * 60 * 1000;

const digestArchiveMemoryCache = new Map();
const inFlightDigestLoads = new Map();
let kuralMemoryCache = null;
let inFlightKuralLoad = null;

export function clearDigestCaches() {
  digestArchiveMemoryCache.clear();
  inFlightDigestLoads.clear();
  kuralMemoryCache = null;
  inFlightKuralLoad = null;
  if (typeof localStorage !== 'undefined') {
    try {
      const toRemove = [];
      for (let i = 0; i < localStorage.length; i += 1) {
        const k = localStorage.key(i);
        if (k && k.startsWith(DIGEST_ARCHIVE_CACHE_PREFIX)) toRemove.push(k);
      }
      toRemove.forEach((k) => localStorage.removeItem(k));
    } catch {
      // ignore storage cleanup errors
    }
  }
}

if (typeof registerCacheReset === 'function') {
  registerCacheReset(clearDigestCaches);
}

function readPersistentDigestCache(cacheKey) {
  if (typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(`${DIGEST_ARCHIVE_CACHE_PREFIX}${cacheKey}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || !parsed.data || !Number.isFinite(parsed.fetchedAt)) return null;
    if (Date.now() - parsed.fetchedAt > DIGEST_ARCHIVE_TTL_MS) return null;
    return parsed;
  } catch {
    return null;
  }
}

function writePersistentDigestCache(cacheKey, data) {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(
      `${DIGEST_ARCHIVE_CACHE_PREFIX}${cacheKey}`,
      JSON.stringify({ data, fetchedAt: Date.now() })
    );
  } catch {
    // ignore storage quota limits
  }
}

/**
 * Loads consolidated MOCKPOET digest archive (last ~30-45 daily issues).
 * Single source of truth: GitHub Gist (`digestArchiveGistId`) with live Gist-backed
 * composition when `digestArchiveGistId` is not yet bootstrapped. Never reads repo JSON files.
 */
export async function fetchDigestArchive({ forceRefresh = false } = {}) {
  const digestCfg = CONFIG.digest || {};
  const username = digestCfg.gistUsername || 'pappater';
  const archiveGistId = (digestCfg.digestArchiveGistId || '').trim();
  const todayKey = new Date().toISOString().slice(0, 10);
  const cacheKey = `${archiveGistId || '__live__'}_${todayKey}`;

  if (!forceRefresh) {
    const mem = digestArchiveMemoryCache.get(cacheKey);
    if (mem && Date.now() - mem.fetchedAt < DIGEST_ARCHIVE_TTL_MS) {
      return mem.data;
    }
    const persisted = readPersistentDigestCache(cacheKey);
    if (persisted?.data) {
      digestArchiveMemoryCache.set(cacheKey, persisted);
      return persisted.data;
    }
    if (inFlightDigestLoads.has(cacheKey)) {
      return inFlightDigestLoads.get(cacheKey);
    }
  }

  const run = (async () => {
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

    const highestIssueNumber = issues.reduce(
      (maxNum, iss) => Math.max(maxNum, Number(iss?.issueNumber || 0)),
      Number(remoteData?.highestIssueNumber || 0)
    );

    const payload = {
      title: 'mockpoet Daily Digest Archive',
      masthead: 'MOCKPOET',
      updatedAt: remoteData?.updatedAt || issues[0]?.date || '',
      totalIssues: issues.length,
      highestIssueNumber,
      issues,
    };

    digestArchiveMemoryCache.set(cacheKey, { data: payload, fetchedAt: Date.now() });
    writePersistentDigestCache(cacheKey, payload);
    return payload;
  })();

  inFlightDigestLoads.set(cacheKey, run);
  try {
    return await run;
  } finally {
    inFlightDigestLoads.delete(cacheKey);
  }
}

/**
 * Fetches all 1,330 Thirukkural couplets directly from the public Gist (or upstream raw URL).
 */
export async function fetchThirukkuralCatalog({ forceRefresh = false } = {}) {
  if (!forceRefresh && kuralMemoryCache && Date.now() - kuralMemoryCache.fetchedAt < KURAL_CACHE_TTL_MS) {
    return kuralMemoryCache.data;
  }
  if (!forceRefresh && inFlightKuralLoad) {
    return inFlightKuralLoad;
  }

  const digestCfg = CONFIG.digest || {};
  const username = digestCfg.gistUsername || 'pappater';
  const kuralGistId = (digestCfg.thirukkuralGistId || '').trim();

  const run = (async () => {
    if (kuralGistId) {
      const data = await fetchJsonSafe(
        `https://gist.githubusercontent.com/${username}/${kuralGistId}/raw/thirukkural.json`
      );
      if (data) {
        kuralMemoryCache = { data, fetchedAt: Date.now() };
        return data;
      }
    }

    const upstream = await fetchJsonSafe(UPSTREAM_THIRUKKURAL_URL);
    if (!upstream) {
      throw new Error('Could not load Thirukkural catalog from Gist.');
    }
    kuralMemoryCache = { data: upstream, fetchedAt: Date.now() };
    return upstream;
  })();

  inFlightKuralLoad = run;
  try {
    return await run;
  } finally {
    inFlightKuralLoad = null;
  }
}
