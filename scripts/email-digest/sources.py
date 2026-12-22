#!/usr/bin/env python3
"""
Multi-source content adapters for the MOCKPOET Daily Digest.
Pulls cleanly (with per-process caching) from Gists & live sources:
  1. Curated artwork Gist (d4a84a46d9339d63be6ce67c9f752105)
  2. Thirukkural 1,330 Gist / upstream dataset
  3. Niche famous quotes Gist (from pappater/niche public/quotes.json)
  4. Gemini API for live English & Tamil Word of the Day + daily link-free News & Almanac briefs
  5. siteurls-58c30 Firebase project (Website of the Day)
  6. words-movies Firebase project (Movie script lines & Book lines)
  7. mockpoet repository works + Stray Ink Gist (4 dispatches)
  8. Global cities & coordinates (Lat/Long) + Daily Word Search word set
"""

import json
import os
import re
import sys
import unicodedata
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent.parent
DOCS_ROOT = ROOT_DIR / "docs"
SCRIPTS_DIR = Path(__file__).resolve().parent
sys.path.insert(0, str(SCRIPTS_DIR.parent))
sys.path.insert(0, str(SCRIPTS_DIR))

CURATED_IMAGES_GIST_ID = os.environ.get(
    "CURATED_IMAGES_GIST_ID", "d4a84a46d9339d63be6ce67c9f752105"
)
STRAY_INK_GIST_ID = os.environ.get(
    "STRAY_INK_GIST_ID", "eee4d7cb1f5b2b0c67473ff483b9d43a"
)
THIRUKKURAL_GIST_ID = os.environ.get("THIRUKKURAL_GIST_ID", "").strip()
NICHE_QUOTES_GIST_ID = (
    os.environ.get("NICHE_QUOTES_GIST_ID") or "94d4e69eb365c0bde1af10fe053d10ac"
).strip()
GEMINI_MODEL = os.environ.get("GEMINI_MODEL", "gemini-4-hydrogen")
SITE_URL = os.environ.get("SITE_URL", "https://pappater.github.io/mockpoet/")

_CACHE = {}

FALLBACK_ENGLISH_WORDS = [
    {"word": "PSITHURISM", "ipa": "/ˈsɪθ.jʊə.rɪ.zəm/", "partOfSpeech": "noun", "definition": "The sound of wind rustling through trees and dry leaves.", "example": "We stood in silence as evening psithurism moved across the courtyard."},
    {"word": "APRICITY", "ipa": "/əˈprɪs.ɪ.ti/", "partOfSpeech": "noun", "definition": "The warmth of the sun felt on a cold winter day.", "example": "A brief hour of apricity coaxed readers onto the stone steps."},
    {"word": "PETRICHOR", "ipa": "/ˈpɛt.rɪ.kɔːr/", "partOfSpeech": "noun", "definition": "The earthy fragrance released when warm rain falls on parched ground.", "example": "By dusk, petrichor rose faster than anyone could shut the windows."},
    {"word": "VELLEITY", "ipa": "/vɛˈliː.ɪ.ti/", "partOfSpeech": "noun", "definition": "A wish strong enough to be felt, yet too faint to spur action.", "example": "His promise to leave the coastal town remained a fond velleity."},
    {"word": "PALIMPSEST", "ipa": "/ˈpæl.ɪmp.sɛst/", "partOfSpeech": "noun", "definition": "Something reused or altered that still carries visible traces of its earlier form.", "example": "Every old harbour city reads like a palimpsest of half-erased alphabets."},
    {"word": "SEMPITERNAL", "ipa": "/ˌsɛm.pɪˈtɜː.nəl/", "partOfSpeech": "adjective", "definition": "Eternal and unchanging; having neither beginning nor foreseeable end.", "example": "The lighthouse kept its sempiternal measure against the tide."},
    {"word": "LIMINAL", "ipa": "/ˈlɪm.ɪ.nəl/", "partOfSpeech": "adjective", "definition": "Relating to a threshold or transitional moment between two states.", "example": "Rain at dawn turns the verandah into a liminal room between night and waking."},
    {"word": "SONOROUS", "ipa": "/ˈsɒn.ər.əs/", "partOfSpeech": "adjective", "definition": "Imposingly deep and full in sound; rich in resonance.", "example": "A sonorous bell opened the evening reading across the square."},
    {"word": "HALCYON", "ipa": "/ˈhæl.si.ən/", "partOfSpeech": "adjective", "definition": "Idyllically calm, peaceful, and untroubled.", "example": "They remembered those halcyon afternoons beside the old harbor bookstore."},
    {"word": "SUSURRUS", "ipa": "/suːˈsʌr.əs/", "partOfSpeech": "noun", "definition": "A soft whispering or rustling sound.", "example": "The susurrus of pages turning filled the reading room."},
    {"word": "CREPUSCULAR", "ipa": "/krɪˈpʌs.kjʊ.lər/", "partOfSpeech": "adjective", "definition": "Of, resembling, or active during twilight.", "example": "Crepuscular birds traced low arcs above the wet tile roofs."},
    {"word": "VERDANT", "ipa": "/ˈvɜː.dənt/", "partOfSpeech": "adjective", "definition": "Lushly green with thriving vegetation.", "example": "Two weeks of monsoon turned the dry ridge verdant."},
    {"word": "QUOTIDIAN", "ipa": "/kwɒˈtɪd.i.ən/", "partOfSpeech": "adjective", "definition": "Occurring every day; quiet, ordinary, and habitual.", "example": "She found small comedy inside the most quotidian bus rides."},
    {"word": "LACHRYMOSE", "ipa": "/ˈlæk.rɪ.məʊs/", "partOfSpeech": "adjective", "definition": "Tearful or inclined to awaken gentle sorrow.", "example": "The final violin passage stayed lachrymose without turning melodramatic."},
    {"word": "EFFLORESCENCE", "ipa": "/ˌɛf.ləˈrɛs.əns/", "partOfSpeech": "noun", "definition": "A sudden flowering or luminous unfolding.", "example": "Spring brought an efflorescence of roadside cassia overnight."},
    {"word": "TACITURN", "ipa": "/ˈtæs.ɪ.tɜːn/", "partOfSpeech": "adjective", "definition": "Habitually reserved in speech; speaking little by nature.", "example": "The taciturn stationmaster answered only with a lantern nod."},
    {"word": "SANGUINE", "ipa": "/ˈsæŋ.ɡwɪn/", "partOfSpeech": "adjective", "definition": "Steadily optimistic even during uncertain weather.", "example": "Despite delayed ferries, the fisherman stayed sanguine about the tide."},
    {"word": "NUMINOUS", "ipa": "/ˈnjuː.mɪ.nəs/", "partOfSpeech": "adjective", "definition": "Charged with quiet wonder or a sense of sacred presence.", "example": "The granite corridor felt numinous just before sunrise."},
    {"word": "PERIPATETIC", "ipa": "/ˌpɛr.ɪ.pəˈtɛt.ɪk/", "partOfSpeech": "adjective", "definition": "Wandering or travelling steadily from place to place.", "example": "He kept a peripatetic library packed in two canvas satchels."},
    {"word": "CHIMERICAL", "ipa": "/kaɪˈmɪə.rɪ.kəl/", "partOfSpeech": "adjective", "definition": "Born of vivid imagination; alluring yet unrealizable.", "example": "Building a glass opera house on sand seemed delightfully chimerical."},
    {"word": "SOLILOQUY", "ipa": "/səˈlɪl.ə.kwi/", "partOfSpeech": "noun", "definition": "A spoken thought delivered aloud to oneself.", "example": "Over steaming tea, he muttered a brief soliloquy about misplaced spectacles."},
    {"word": "ALACRITY", "ipa": "/əˈlæk.rɪ.ti/", "partOfSpeech": "noun", "definition": "Brisk and cheerful readiness to act.", "example": "The apprentice sorted the brass type with uncommon alacrity."},
    {"word": "PELLUCID", "ipa": "/pəˈluː.sɪd/", "partOfSpeech": "adjective", "definition": "Translucently clear in water, light, or prose.", "example": "Her pellucid essay explained tides without a single clumsy sentence."},
    {"word": "INCANDESCENT", "ipa": "/ˌɪn.kænˈdɛs.ənt/", "partOfSpeech": "adjective", "definition": "Glowing vividly with heat, light, or emotion.", "example": "An incandescent strip of horizon lingered after the storm passed."},
    {"word": "AUBADE", "ipa": "/əʊˈbɑːd/", "partOfSpeech": "noun", "definition": "A morning song or poem greeting the dawn.", "example": "Sparrows sang a ragged aubade along the railway fence."},
    {"word": "NOCTURNE", "ipa": "/ˈnɒk.tɜːn/", "partOfSpeech": "noun", "definition": "A dreamy artistic piece evocative of night.", "example": "He sketched a charcoal nocturne of fishing boats under low cloud."},
    {"word": "EPHEMERAL", "ipa": "/ɪˈfɛm.ər.əl/", "partOfSpeech": "adjective", "definition": "Lasting for a brief, fleeting span of time.", "example": "Chalk drawings on the pavement are ephemeral by design."},
    {"word": "MELLIFLUOUS", "ipa": "/mɛˈlɪf.lu.əs/", "partOfSpeech": "adjective", "definition": "Smoothly sweet and musical to hear.", "example": "A mellifluous flute floated down from the upper balcony."},
    {"word": "REVERIE", "ipa": "/ˈrɛv.ər.i/", "partOfSpeech": "noun", "definition": "A state of being pleasantly lost in thought.", "example": "The conductor’s whistle snapped him out of a sunlit reverie."},
    {"word": "SERENDIPITY", "ipa": "/ˌsɛr.ənˈdɪp.ɪ.ti/", "partOfSpeech": "noun", "definition": "The knack of discovering something fortunate by chance.", "example": "Finding a first edition tucked under cookbooks felt like pure serendipity."},
    {"word": "OBLIQUE", "ipa": "/əˈbliːk/", "partOfSpeech": "adjective", "definition": "Slanting, indirect, or angled away from the straight line.", "example": "Oblique winter light stretched every shadow across the brick wall."},
    {"word": "UMBRAGE", "ipa": "/ˈʌm.brɪdʒ/", "partOfSpeech": "noun", "definition": "Shadowy shelter, or a flash of quiet resentment.", "example": "The old oak cast broad umbrage over the reading bench."},
    {"word": "DAPPLE", "ipa": "/ˈdæp.əl/", "partOfSpeech": "verb", "definition": "To mark a surface with shifting spots of light and shade.", "example": "Mango leaves dappled the verandah floor by ten o’clock."},
    {"word": "WISTFUL", "ipa": "/ˈwɪst.fəl/", "partOfSpeech": "adjective", "definition": "Touched with gentle longing or affectionate regret.", "example": "She cast one wistful look at the departing coastal train."},
    {"word": "GLIMMER", "ipa": "/ˈɡlɪm.ər/", "partOfSpeech": "verb", "definition": "To shine faintly with a wavering, unsteady light.", "example": "Lanterns began to glimmer along the flooded lane."},
    {"word": "CADENCE", "ipa": "/ˈkeɪ.dəns/", "partOfSpeech": "noun", "definition": "The rhythmic rise and fall of voice or music.", "example": "The poet read slowly, trusting the cadence of short vowels."},
    {"word": "PATINA", "ipa": "/ˈpæt.ɪ.nə/", "partOfSpeech": "noun", "definition": "The soft surface sheen acquired by age and careful handling.", "example": "Decades of use gave the brass compass a warm patina."},
    {"word": "VESPERS", "ipa": "/ˈvɛs.pəz/", "partOfSpeech": "noun", "definition": "Quiet evening prayers, bells, or twilight stillness.", "example": "Harbor traffic thinned noticeably around vespers."},
    {"word": "FUGACIOUS", "ipa": "/fjʊˈɡeɪ.ʃəs/", "partOfSpeech": "adjective", "definition": "Quick to vanish; elusive and short-lived.", "example": "A fugacious breeze cooled the terrace for barely ten seconds."},
    {"word": "ARCADIAN", "ipa": "/ɑːˈkeɪ.di.ən/", "partOfSpeech": "adjective", "definition": "Suggesting simple, rustic harmony and ease.", "example": "The hillside village retained an unhurried Arcadian calm."},
    {"word": "CACHET", "ipa": "/ˈkæʃ.eɪ/", "partOfSpeech": "noun", "definition": "Distinctive prestige or a mark of quiet authenticity.", "example": "The tiny corner press carried effortless literary cachet."},
    {"word": "DENOUEMENT", "ipa": "/ˌdeɪ.nuːˈmɒ̃/", "partOfSpeech": "noun", "definition": "The calm untangling of threads at a story’s close.", "example": "The play resisted noise, preferring a hushed denouement."},
    {"word": "ENCLAVE", "ipa": "/ˈɛn.kleɪv/", "partOfSpeech": "noun", "definition": "A sheltered distinct district enclosed within a larger whole.", "example": "The courtyard formed a quiet enclave off the busy bazaar."},
    {"word": "FLANEUR", "ipa": "/flæˈnɜː/", "partOfSpeech": "noun", "definition": "An observant stroller who wanders cities solely to notice.", "example": "A rainy Sunday suits the patient flaneur better than sunshine."},
    {"word": "GOSSAMER", "ipa": "/ˈɡɒs.ə.mər/", "partOfSpeech": "adjective", "definition": "Delicately fine, airy, and translucent like cobweb silk.", "example": "Gossamer mist drifted past the banyan aerial roots."},
    {"word": "HINTERLAND", "ipa": "/ˈhɪn.tə.lænd/", "partOfSpeech": "noun", "definition": "The quiet inland region lying beyond a port or city edge.", "example": "Grain carts rolled in daily from the red-soil hinterland."},
    {"word": "IRIDESCENT", "ipa": "/ˌɪr.ɪˈdɛs.ənt/", "partOfSpeech": "adjective", "definition": "Showing shifting rainbow colors as the viewing angle changes.", "example": "Oil on the wet street turned briefly iridescent under sodium lamps."},
    {"word": "JUXTAPOSE", "ipa": "/ˌdʒʌk.stəˈpəʊz/", "partOfSpeech": "verb", "definition": "To place contrasting things side by side for sharper effect.", "example": "The layout juxtaposed bold serif headlines with calm white margin."},
    {"word": "KEEN", "ipa": "/kiːn/", "partOfSpeech": "adjective", "definition": "Finely sharpened in perception, edge, or wind.", "example": "A keen coastal gust cleared every ribbon of haze."},
    {"word": "LABYRINTH", "ipa": "/ˈlæb.ər.ɪnθ/", "partOfSpeech": "noun", "definition": "An intricate maze of winding corridors and turns.", "example": "Secondhand stalls formed a fragrant labyrinth of old paper."},
    {"word": "MONOLITH", "ipa": "/ˈmɒn.ə.lɪθ/", "partOfSpeech": "noun", "definition": "A single massive stone or imposing unified structure.", "example": "The dark granite cliff rose like a weathered monolith."},
    {"word": "NEBULOUS", "ipa": "/ˈnɛb.jʊ.ləs/", "partOfSpeech": "adjective", "definition": "Hazy, indistinct, and drifting like cloud vapor.", "example": "Early drafts stay usefully nebulous before editing sharpens them."},
    {"word": "OPALINE", "ipa": "/ˈəʊ.pə.laɪn/", "partOfSpeech": "adjective", "definition": "Milky and softly luminous like polished opal.", "example": "Opaline clouds pooled along the river bend at six."},
    {"word": "PENUMBRA", "ipa": "/pɪˈnʌm.brə/", "partOfSpeech": "noun", "definition": "The half-lit fringe encircling a darker shadow.", "example": "She sat reading right inside the lamp’s warm penumbra."},
    {"word": "QUIESCENT", "ipa": "/kwɪˈɛs.ənt/", "partOfSpeech": "adjective", "definition": "Temporarily still, dormant, and quietly at rest.", "example": "By afternoon heat, the entire marketplace grew quiescent."},
    {"word": "RESONANT", "ipa": "/ˈrɛz.ə.nənt/", "partOfSpeech": "adjective", "definition": "Echoing deeply with lasting sound or emotional weight.", "example": "A single resonant line lingered well after the book shut."},
    {"word": "SYLVAN", "ipa": "/ˈsɪl.vən/", "partOfSpeech": "adjective", "definition": "Belonging to deep woods and leafy shade.", "example": "The narrow track vanished into a cool sylvan hollow."},
    {"word": "TERROIR", "ipa": "/tɛˈrwɑːr/", "partOfSpeech": "noun", "definition": "The distinctive character imparted by local soil and climate.", "example": "Every literary journal carries the unmistakable terroir of its city."},
    {"word": "UNDULATE", "ipa": "/ˈʌn.djʊ.leɪt/", "partOfSpeech": "verb", "definition": "To rise and fall smoothly in wave-like motion.", "example": "Paddy stalks began to undulate beneath the evening squall."},
    {"word": "VERNACULAR", "ipa": "/vəˈnæk.jʊ.lər/", "partOfSpeech": "noun", "definition": "The everyday spoken idiom native to a place.", "example": "Sharp dialogue draws its pulse directly from street vernacular."},
]

FALLBACK_TAMIL_WORDS = [
    {"word": "அந்தி", "transliteration": "Andhi", "meaning": "Twilight; the amber threshold between afternoon heat and nightfall.", "tamilMeaning": "பகலும் இரவும் சந்திக்கும் மாலைப் பொழுது", "example": "அந்தி சாயும் நேரத்தில் தெரு விளக்குகள் ஒவ்வொன்றாகத் திறந்தன."},
    {"word": "மௌனம்", "transliteration": "Mounam", "meaning": "Deliberate silence; stillness that speaks more clearly than speech.", "tamilMeaning": "பேசாமல் இருக்கும் ஆழ்ந்த அமைதி", "example": "கடிதத்தின் வரிகளுக்கு நடுவே ஒரு நீண்ட மௌனம் தங்கியிருந்தது."},
    {"word": "நெய்தல்", "transliteration": "Neithal", "meaning": "Coastal Sangam landscape symbolizing longing beside sea and salt marsh.", "tamilMeaning": "கடலும் கடல் சார்ந்த நிலமும் (பிரிவுத் துயரம்)", "example": "அலைகளின் ஓசை நெய்தல் திணையின் ஏக்கத்தை நினைவூட்டியது."},
    {"word": "சாரல்", "transliteration": "Saaral", "meaning": "Fine mist-like drizzle drifting sideways on a cool breeze.", "tamilMeaning": "காற்றோடு வீசும் மெல்லிய மழைத் துளிகள்", "example": "மலைப்பாதை முழுவதும் குளிர்ந்த சாரல் கம்பளம் விரித்திருந்தது."},
    {"word": "நினைவு", "transliteration": "Ninaivu", "meaning": "Remembrance; the quiet return of a place or voice inside thought.", "tamilMeaning": "கடந்த காலத்தை மனதில் மீட்டெடுக்கும் எண்ணம்", "example": "பழைய புத்தகத்தின் நடுவே இருந்த உலர்ந்த இலை ஒரு நினைவை எழுப்பியது."},
    {"word": "தென்றல்", "transliteration": "Thendral", "meaning": "Gentle southern breeze carrying ease after heat.", "tamilMeaning": "தெற்கிலிருந்து வீசும் குளிர்ந்த மெல்லிய காற்று", "example": "மாலைத் தென்றல் திறந்த சாளரங்களின் திரைகளை மெதுவாக அசைத்தது."},
    {"word": "ஒளி", "transliteration": "Oli", "meaning": "Light, clarity, or inner radiance.", "tamilMeaning": "இருளை நீக்கும் பிரகாசம்", "example": "அதிகாலை ஒளி கடற்கரை மணலில் மெல்லிய நிழல்களை வரைந்தது."},
    {"word": "மருதம்", "transliteration": "Marutham", "meaning": "Fertile riverine farmland in classical Tamil Sangam poetics.", "tamilMeaning": "வயலும் வயல் சார்ந்த வளமான நிலம்", "example": "விடியற்காலையில் மருத நிலம் பசுமையாக மின்னியது."},
    {"word": "குறிஞ்சி", "transliteration": "Kurinji", "meaning": "Misty mountainous Sangam terrain tied to union and rare bloom.", "tamilMeaning": "மலையும் மலை சார்ந்த நிலமும்", "example": "பனி மூடிய குறிஞ்சிப் பாதை அமைதியாக நீண்டது."},
    {"word": "முல்லை", "transliteration": "Mullai", "meaning": "Forest and jasmine pastureland of patient waiting in Sangam verse.", "tamilMeaning": "காடும் காடு சார்ந்த நிலமும்", "example": "மழைத்துளி விழுந்ததும் முல்லைக் கொடிகள் மணத்தன."},
    {"word": "பாலை", "transliteration": "Paalai", "meaning": "Sun-parched wasteland evoking separation and endurance.", "tamilMeaning": "வறண்ட சுரமும் சுரம் சார்ந்த நிலமும்", "example": "வெப்பமான பாலை வெளியில் நிழல் மரம் ஓர் ஆறுதல்."},
    {"word": "விடியல்", "transliteration": "Vidiyal", "meaning": "First break of dawn when night releases the sky.", "tamilMeaning": "இரவு முடிந்து பகல் தொடங்கும் அதிகாலை", "example": "விடியல் பொழுதில் தெரு முழுவதும் குளிர்ந்த அமைதி."},
    {"word": "வைகறை", "transliteration": "Vaigarai", "meaning": "Predawn hour before sunrise, prized for quiet study.", "tamilMeaning": "சூரிய உதயத்திற்கு முந்தைய மெல்லிய பொழுது", "example": "வைகறையில் எழுந்து படிக்கும் பழக்கம் மனதைத் தெளிவுபடுத்தும்."},
    {"word": "நிழல்", "transliteration": "Nizhal", "meaning": "Cooling shade or quiet shadow cast by trees and memory.", "tamilMeaning": "வெயிலில் இருந்து காக்கும் தணல் நீக்கும் நிழல்", "example": "பழைய ஆலமர நிழலில் வழிப்போக்கர்கள் இளைப்பாறினர்."},
    {"word": "தளிர்கள்", "transliteration": "Thalirgal", "meaning": "Fresh tender leaves unfurling after rain.", "tamilMeaning": "புதிதாகத் துளிர்க்கும் மென்மையான இலைகள்", "example": "முதல் மழையில் செடிகள் முழுவதும் தளிர்கள் தோன்றின."},
    {"word": "அலை", "transliteration": "Alai", "meaning": "Sea wave or gentle ripple of sound and emotion.", "tamilMeaning": "கடலில் எழும்பித் தணியும் நீரின் ஓட்டம்", "example": "இரவு முழுவதும் அலைகள் கரையோடு பேசின."},
    {"word": "மழை", "transliteration": "Mazhai", "meaning": "Monsoon rain bringing relief, earth scent, and song.", "tamilMeaning": "வானத்திலிருந்து பொழியும் நீர்", "example": "திடீர் மழையால் தெருவோரத் தேநீர்க்கடை நிரம்பியது."},
    {"word": "தூறல்", "transliteration": "Thooral", "meaning": "Soft intermittent drizzle speckling rooftops and leaves.", "tamilMeaning": "மெல்லியதாகத் துளிர்விடும் மழை", "example": "தூறல் நின்றதும் வானில் மெல்லிய வானவில் தெரிந்தது."},
    {"word": "கவிதை", "transliteration": "Kavithai", "meaning": "Poem; distilled language carried by image and cadence.", "tamilMeaning": "உணர்வும் ஓசையும் இணைந்த சொல்லாக்கம்", "example": "ஒரு சிறு கவிதை முழு மாலையையும் மாற்றவல்லது."},
    {"word": "எழுத்து", "transliteration": "Ezhuthu", "meaning": "Letter, script, or the quiet craft of writing.", "tamilMeaning": "ஒலியைக் குறிக்கும் வரிவடிவம் மற்றும் எழுத்தாக்கம்", "example": "அவனது எளிய எழுத்தில் ஆழமான உண்மை இருந்தது."},
    {"word": "ஓடை", "transliteration": "Odai", "meaning": "Slender stream winding gently through hills or groves.", "tamilMeaning": "சிறிய நீரோடை அல்லது அருவியின் வழி", "example": "கற்களைத் தடவிச் செல்லும் ஓடையின் சத்தம் இனிமையாக இருந்தது."},
    {"word": "பனி", "transliteration": "Pani", "meaning": "Morning dew or drifting hill mist.", "tamilMeaning": "குளிர்காலத்தில் படரும் மெல்லிய ஈரப்பதம்", "example": "புல்நுனிகளில் பனித்துளிகள் முத்துகளைப் போலத் திகழ்ந்தன."},
    {"word": "கனவு", "transliteration": "Kanavu", "meaning": "Dream; quiet hope sketched behind closed eyelids.", "tamilMeaning": "தூக்கத்திலும் விழிப்பிலும் தோன்றும் கற்பனை", "example": "காலையில் நினைவில் நின்ற கனவு ஒரு கதையானது."},
    {"word": "ஆறுதல்", "transliteration": "Aarudhal", "meaning": "Gentle consolation that softens sharp grief.", "tamilMeaning": "மனக் கவலையைத் தணிக்கும் அன்பு", "example": "அவள் சொன்ன இரண்டு வார்த்தைகள் பெரிய ஆறுதலாக இருந்தன."},
    {"word": "நேசம்", "transliteration": "Nesam", "meaning": "Warm affection free of pretense or hurry.", "tamilMeaning": "தூய அன்பும் நட்புறவும்", "example": "பழைய நண்பர்களின் நேசம் காலத்தால் மங்குவதில்லை."},
    {"word": "இனிமை", "transliteration": "Inimai", "meaning": "Sweetness of speech, melody, or unhurried company.", "tamilMeaning": "மனதுக்கு மகிழ்ச்சி தரும் மென்மை", "example": "அவரது குரலின் இனிமை அறையை நிரப்பியது."},
    {"word": "அமைதி", "transliteration": "Amaidhi", "meaning": "Unruffled calm settling over a room or conscience.", "tamilMeaning": "சலனமில்லாத நிதானமான நிலை", "example": "நூலகத்தின் அமைதியில் பக்கங்கள் புரளும் ஓசை கேட்டது."},
    {"word": "வழி", "transliteration": "Vazhi", "meaning": "Path, journey, or quiet way forward.", "tamilMeaning": "பயணிக்கும் பாதை அல்லது முறை", "example": "மழைக்குப் பிறகு காட்டு வழி தெளிவாகத் தெரிந்தது."},
    {"word": "தனிமை", "transliteration": "Thanimai", "meaning": "Restorative solitude chosen for reflection.", "tamilMeaning": "தனியாக இருந்து சிந்திக்கும் அமைதியான நிலை", "example": "தனிமையில் தான் சில எண்ணங்கள் தெளிவாக வடிவம் பெறுகின்றன."},
    {"word": "துளி", "transliteration": "Thuli", "meaning": "A single drop of rain, ink, or bright memory.", "tamilMeaning": "மிகச் சிறிய நீர்த்துளி அல்லது பகுதி", "example": "வெள்ளைத் தாளில் விழுந்த மைத்துளி ஒரு பூவானது."},
    {"word": "மணம்", "transliteration": "Manam", "meaning": "Lingering fragrance of jasmine, rain-soaked earth, or sandal.", "tamilMeaning": "இனிய வாசனை", "example": "ஈர மண்ணின் மணம் அனைவரையும் சாளரத்திற்கு அழைத்தது."},
    {"word": "சிறகு", "transliteration": "Siragu", "meaning": "Wing; a quiet emblem of flight and imagination.", "tamilMeaning": "பறவைகளின் பறக்கும் இறக்கை", "example": "புத்தகங்கள் மனதுக்குப் புதிய சிறகுகளைத் தருகின்றன."},
    {"word": "வானம்", "transliteration": "Vaanam", "meaning": "Open sky stretching above roofs and sea.", "tamilMeaning": "நமக்கு மேலே விரிந்த ஆகாயம்", "example": "மாலை வானம் செம்மஞ்சள் நிறத்தில் ஒளிர்ந்தது."},
    {"word": "பறவை", "transliteration": "Paravai", "meaning": "Bird carrying dawn across courtyard trees.", "tamilMeaning": "வானில் பறக்கும் உயிரினம்", "example": "ஒரு சிறு பறவை சாளர ஓரத்தில் நின்று பாடியது."},
    {"word": "கடல்", "transliteration": "Kadal", "meaning": "Boundless sea keeping its patient tidal clock.", "tamilMeaning": "விரிந்த உப்பு நீர் நிலை", "example": "கடலின் ஆழம் இரவு வானைப் போல அமைதியானது."},
    {"word": "நதி", "transliteration": "Nadhi", "meaning": "River stitching distant towns into one basin.", "tamilMeaning": "ஓயாமல் ஓடும் பெரும் நீரோட்டம்", "example": "நதிக்கரைப் படிகள் மாலையில் குளிர்ச்சியாக இருந்தன."},
    {"word": "வேர்", "transliteration": "Ver", "meaning": "Root anchoring tall trees and family stories.", "tamilMeaning": "மரத்தை மண்ணில் தாங்கும் அடிப்பகுதி", "example": "பழைய மரத்தின் வேர்கள் பாறையைத் தழுவி நின்றன."},
    {"word": "சுடர்", "transliteration": "Sudar", "meaning": "Steady small flame of an oil lamp.", "tamilMeaning": "விளக்கின் ஒளிவீசும் தீப்பிழம்பு", "example": "காற்றிலும் சுடர் அசையாமல் எரிந்தது."},
    {"word": "காலம்", "transliteration": "Kaalam", "meaning": "Time, season, and the slow measure of craft.", "tamilMeaning": "நிகழ்வுகளின் தொடர்ச்சியான ஓட்டம்", "example": "காலம் எல்லாக் கேள்விகளுக்கும் மெதுவாகப் பதில் தரும்."},
    {"word": "அறிவு", "transliteration": "Arivu", "meaning": "Discernment, quiet learning, and tested insight.", "tamilMeaning": "உண்மையை உணரும் நுண்ணிய உணர்வு", "example": "பயணமும் வாசிப்பும் அறிவை விரிவாக்குகின்றன."},
    {"word": "உவமை", "transliteration": "Uvamai", "meaning": "Simile or poetic mirror joining two images.", "tamilMeaning": "ஒன்றை மற்றொன்றோடு ஒப்பிடும் இலக்கிய அணி", "example": "சங்கப் பாடல்களின் உவமைகள் இன்றும் புத்துணர்ச்சி தருகின்றன."},
    {"word": "ஓசை", "transliteration": "Osai", "meaning": "Natural sound, chime, or resonant hush.", "tamilMeaning": "காதுக்கு எட்டும் ஒலி", "example": "தூரத்தில் கேட்ட கோவில் மணி ஓசை மனதை அமைதிப்படுத்தியது."},
    {"word": "சுவடு", "transliteration": "Suvadu", "meaning": "Footprint or lingering trace left behind.", "tamilMeaning": "கடந்து சென்றதின் அடையாளம்", "example": "மணலில் பதிந்த சுவடுகளை அலைகள் அழித்தன."},
    {"word": "முடிச்சு", "transliteration": "Mudichu", "meaning": "Small knot or turning crux inside a plot.", "tamilMeaning": "இணைப்பு அல்லது சிக்கலான தருணம்", "example": "கதையின் நுட்பமான முடிச்சு இறுதியில் அழகாக அவிழ்ந்தது."},
    {"word": "கதவு", "transliteration": "Kadhavu", "meaning": "Wooden door opening between street and shelter.", "tamilMeaning": "வீட்டின் நுழைவாயில் தடுப்பு", "example": "பழைய மரக் கதவு திறந்ததும் ஏலக்காய் மணம் வந்தது."},
    {"word": "சாளரம்", "transliteration": "Saalaram", "meaning": "Window framing shifting clouds and neighborhood sounds.", "tamilMeaning": "காற்றும் வெளிச்சமும் புகும் ஜன்னல்", "example": "சாளர வழியே மழைச் சாரல் உள்ளே எட்டிப் பார்த்தது."},
    {"word": "திண்ணை", "transliteration": "Thinnai", "meaning": "Traditional shaded porch bench welcoming passersby.", "tamilMeaning": "வீட்டின் முகப்பில் இருக்கும் அமரும் மேடை", "example": "மாலையில் திண்ணையில் அமர்ந்து பழைய கதைகள் பேசினர்."},
    {"word": "கடிதம்", "transliteration": "Kaditham", "meaning": "Handwritten letter carrying voice across distance.", "tamilMeaning": "எழுத்து மூலம் அனுப்பும் செய்தி", "example": "நண்பரின் நீண்ட கடிதம் மகிழ்ச்சியான ஆச்சரியமாக இருந்தது."},
    {"word": "பொழுது", "transliteration": "Pozhudhu", "meaning": "Fleeting span of day or treasured hour.", "tamilMeaning": "நாளின் ஒரு குறிப்பிட்ட நேரம்", "example": "அந்தச் சாயங்காலப் பொழுது நீண்ட நாட்கள் நினைவில் இருந்தது."},
    {"word": "விளக்கு", "transliteration": "Vilakku", "meaning": "Lamp warming an evening room with steady glow.", "tamilMeaning": "இருளைப் போக்கும் ஒளி கருவி", "example": "மாலை நேரத்தில் வாசல் விளக்கு ஏற்றப்பட்டது."},
    {"word": "நிலா", "transliteration": "Nilaa", "meaning": "Moonlight spilling silver across courtyards.", "tamilMeaning": "இரவு வானின் குளிர்ந்த ஒளி", "example": "முழு நிலா ஒளியில் மொட்டை மாடி அமைதியாக மின்னியது."},
    {"word": "விண்மீன்", "transliteration": "Vinmeen", "meaning": "Star shining faintly beyond city haze.", "tamilMeaning": "வானில் மின்னும் நட்சத்திரம்", "example": "மழைக்குப் பிறகு விண்மீன்கள் தெளிவாகத் தெரிந்தன."},
    {"word": "மேகம்", "transliteration": "Megam", "meaning": "Monsoon cloud gathering slowly above hills.", "tamilMeaning": "மழையைச் சுமக்கும் வானக் கூட்டம்", "example": "கருமேகங்கள் சூழ்ந்ததும் காற்று குளிர்ந்தது."},
    {"word": "மண்", "transliteration": "Mann", "meaning": "Living earth holding scent, seed, and memory.", "tamilMeaning": "உயிர்களைத் தாங்கும் பூமியின் மேற்பரப்பு", "example": "முதல் துளி பட்டதும் மண் வாசனை எங்கும் பரவியது."},
    {"word": "புயல்", "transliteration": "Puyal", "meaning": "Coastal storm testing harbors and patience.", "tamilMeaning": "வேகமான காற்றும் மழையும் கொண்ட புயல்", "example": "புயல் கரையைக் கடந்ததும் காலை வானம் தெளிந்தது."},
    {"word": "இசை", "transliteration": "Isai", "meaning": "Music weaving stillness and movement together.", "tamilMeaning": "இனிய ஓசைகளின் ஒழுங்கமைப்பு", "example": "புல்லாங்குழல் இசை மாலையை ஆழமாக்கியது."},
    {"word": "தாளம்", "transliteration": "Thaalam", "meaning": "Measured rhythmic pulse beneath song or prose.", "tamilMeaning": "இசையின் கால அளவு ஒழுங்கு", "example": "மழைத்துளிகளின் தாளம் ஜன்னலில் கேட்டது."},
    {"word": "செடி", "transliteration": "Sedi", "meaning": "Small green plant growing quietly beside stone.", "tamilMeaning": "மண்ணில் வளரும் சிறு தாவரம்", "example": "சுவர் ஓரத்துச் செடி மீண்டும் பூக்கத் தொடங்கியது."},
    {"word": "அகல்", "transliteration": "Agal", "meaning": "Clay oil lamp shaped simply for warm light.", "tamilMeaning": "மண்ணால் செய்யப்பட்ட சிறு விளக்கு", "example": "வாசலில் வரிசையாக அகல் விளக்குகள் ஒளிர்ந்தன."},
    {"word": "மொழி", "transliteration": "Mozhi", "meaning": "Language carrying memory across generations.", "tamilMeaning": "உணர்வைப் பகிரும் சொற்களின் அமைப்பு", "example": "தாய்மொழியின் அழகு அன்றாடப் பழமொழிகளில் வாழ்கிறது."},
]

FALLBACK_WEBSITES = [
    {"title": "The Public Domain Review", "url": "https://publicdomainreview.org/", "displayUrl": "publicdomainreview.org", "note": "Illustrated essays celebrating curious forgotten books, prints, and archival ephemera in the public commons.", "tag": "Archival Journal"},
    {"title": "The Pudding — Visual Essays", "url": "https://pudding.cool/", "displayUrl": "pudding.cool", "note": "Data journalism set with patient pacing, hand-tuned typography, and crisp narrative scrolls.", "tag": "Visual Storytelling"},
    {"title": "SiteInspire — Minimalist Showcase", "url": "https://www.siteinspire.com/", "displayUrl": "siteinspire.com", "note": "Minimalist grid discipline where negative space carries as much structure as ink.", "tag": "Grid & Type"},
    {"title": "Are.na — Explore Channels", "url": "https://www.are.na/explore", "displayUrl": "are.na", "note": "An unhurried index of visual research, typographic fragments, and reader collections.", "tag": "Curatorial Web"},
    {"title": "Typewolf — Web Typography", "url": "https://www.typewolf.com/", "displayUrl": "typewolf.com", "note": "Daily type specimens demonstrating how serif and sans pairings shape reading mood.", "tag": "Typography"},
    {"title": "Letterform Archive", "url": "https://letterformarchive.org/", "displayUrl": "letterformarchive.org", "note": "A tactile sanctuary of historic posters, concrete poetry, and lead-type specimens.", "tag": "Type History"},
    {"title": "Fonts In Use", "url": "https://fontsinuse.com/", "displayUrl": "fontsinuse.com", "note": "A public index documenting real-world typography from paperbacks to civic signage.", "tag": "Type Index"},
    {"title": "The Marginalian", "url": "https://www.themarginalian.org/", "displayUrl": "themarginalian.org", "note": "Long-form reflections weaving science, literature, philosophy, and botanical notebooks.", "tag": "Literary Criticism"},
    {"title": "Craig Mod — Roden & Notebooks", "url": "https://craigmod.com/", "displayUrl": "craigmod.com", "note": "Field dispatches from long walks, photobooks, and durable independent publishing.", "tag": "Walk & Print"},
    {"title": "Low-Tech Magazine", "url": "https://solar.lowtechmagazine.com/", "displayUrl": "solar.lowtechmagazine.com", "note": "Solar-powered web journal paired with textured ink imagery and quiet simplicity.", "tag": "Minimal Web"},
    {"title": "Present & Correct", "url": "https://www.presentandcorrect.com/blogs/journal", "displayUrl": "presentandcorrect.com", "note": "Stationery archaeology celebrating ruled graph paper, stamps, and European office order.", "tag": "Paper & Objects"},
    {"title": "The Brand Identity", "url": "https://the-brandidentity.com/", "displayUrl": "the-brandidentity.com", "note": "Tightly edited Swiss-inflected design writing focused on editorial systems and print craft.", "tag": "Design Press"},
    {"title": "Dense Discovery", "url": "https://www.densediscovery.com/", "displayUrl": "densediscovery.com", "note": "Thoughtful weekly curation of humane software, architecture books, and print zines.", "tag": "Indie Web"},
    {"title": "Coudal Fresh Signals", "url": "https://www.coudal.com/", "displayUrl": "coudal.com", "note": "Long-running Chicago studio notebook pointing toward strange and joyful corners of the web.", "tag": "Studio Notebook"},
    {"title": "Httpster — Web Inspiration", "url": "https://httpster.net/", "displayUrl": "httpster.net", "note": "Clean gallery of independent studio websites with bold type hierarchies and honest HTML.", "tag": "Web Showcase"},
    {"title": "Web Design Museum", "url": "https://www.webdesignmuseum.org/", "displayUrl": "webdesignmuseum.org", "note": "Preserving pixel fonts, table layouts, and early browser interfaces from the 1990s onward.", "tag": "Web Archive"},
    {"title": "Kottke.org", "url": "https://kottke.org/", "displayUrl": "kottke.org", "note": "Nearly three decades of daily human-filtered observations across cinema, maps, and books.", "tag": "Human Linklog"},
    {"title": "Aeon Magazine", "url": "https://aeon.co/essays", "displayUrl": "aeon.co", "note": "Unhurried philosophical and historical essays crafted to be read in a single quiet sitting.", "tag": "Long-Form Essays"},
    {"title": "Works in Progress", "url": "https://worksinprogress.co/", "displayUrl": "worksinprogress.co", "note": "Detailed essays on infrastructure, metallurgy, public transit, and the history of progress.", "tag": "History & Systems"},
    {"title": "Quanta Magazine", "url": "https://www.quantamagazine.org/", "displayUrl": "quantamagazine.org", "note": "Illuminating journalism on physics, prime numbers, biology, and theoretical computer science.", "tag": "Science Reporting"},
    {"title": "Noema Magazine", "url": "https://www.noemamag.com/", "displayUrl": "noemamag.com", "note": "Cross-cultural essays examining cities, ecology, planetary governance, and thought.", "tag": "World Ideas"},
    {"title": "Cabinet Magazine", "url": "https://www.cabinetmagazine.org/", "displayUrl": "cabinetmagazine.org", "note": "Art and material culture quarterly exploring unusual artifacts, clouds, fences, and shadows.", "tag": "Material Culture"},
    {"title": "The Paris Review Daily", "url": "https://www.theparisreview.org/blog/", "displayUrl": "theparisreview.org", "note": "Writers' interviews, manuscript drafts, and sharp short reflections on literary craft.", "tag": "Letters & Fiction"},
    {"title": "Lapham's Quarterly", "url": "https://www.laphamsquarterly.org/", "displayUrl": "laphamsquarterly.org", "note": "Primary historical voices gathered across centuries around a single enduring human theme.", "tag": "Historical Reader"},
    {"title": "Emergence Magazine", "url": "https://emergencemagazine.org/", "displayUrl": "emergencemagazine.org", "note": "Interactive audio-visual essays connecting ecology, language, and sacred geography.", "tag": "Place & Ecology"},
    {"title": "Poets.org — Poem-a-Day", "url": "https://poets.org/poem-a-day", "displayUrl": "poets.org", "note": "Daily contemporary and archival verse accompanied by poet notes and reading audio.", "tag": "Daily Verse"},
    {"title": "Hundred Rabbits", "url": "https://100r.co/", "displayUrl": "100r.co", "note": "Off-grid software craft, lightweight illustration tools, and maritime field notes from a sailboat.", "tag": "Frugal Computing"},
    {"title": "David Rumsey Map Collection", "url": "https://www.davidrumsey.com/", "displayUrl": "davidrumsey.com", "note": "More than a hundred thousand high-resolution historical globes, sea charts, and city plans.", "tag": "Cartography"},
    {"title": "Internet Archive Books", "url": "https://archive.org/details/texts", "displayUrl": "archive.org", "note": "An open digital library safeguarding out-of-print editions, pamphlets, and dictionaries.", "tag": "Open Library"},
    {"title": "Project Gutenberg", "url": "https://www.gutenberg.org/", "displayUrl": "gutenberg.org", "note": "Plain-text and cleanly typeset public-domain classics readable on every screen.", "tag": "Plain Text Classics"},
    {"title": "Tamil Virtual Academy", "url": "https://www.tamilvu.org/", "displayUrl": "tamilvu.org", "note": "Digital treasury of Sangam poetry, Thirukkural commentaries, and palm-leaf lexicons.", "tag": "Tamil Heritage"},
    {"title": "Europeana Collections", "url": "https://www.europeana.eu/en", "displayUrl": "europeana.eu", "note": "Cross-archive federation spanning botanical watercolors, theater playbills, and maps.", "tag": "Museum Commons"},
    {"title": "Colossal Art Archive", "url": "https://www.thisiscolossal.com/", "displayUrl": "thisiscolossal.com", "note": "Daily dispatches on printmaking, kinetic sculpture, glassblowing, and public art.", "tag": "Visual Craft"},
    {"title": "It's Nice That", "url": "https://www.itsnicethat.com/", "displayUrl": "itsnicethat.com", "note": "Editorial coverage of illustration, typography, book design, and independent studios.", "tag": "Graphic Arts"},
    {"title": "Spoon & Tamago", "url": "https://www.spoon-tamago.com/", "displayUrl": "spoon-tamago.com", "note": "Thoughtful reporting on Japanese joinery, poster design, ceramics, and street architecture.", "tag": "Craft & Form"},
    {"title": "MUBI Notebook", "url": "https://mubi.com/en/notebook", "displayUrl": "mubi.com", "note": "International cinema criticism, poster restorations, and director field notebooks.", "tag": "Cinema Journal"},
    {"title": "The Criterion Current", "url": "https://www.criterion.com/current", "displayUrl": "criterion.com", "note": "Essays on restoration, film score craft, cinematography, and world repertory cinema.", "tag": "Film Criticism"},
    {"title": "Hyperallergic", "url": "https://hyperallergic.com/", "displayUrl": "hyperallergic.com", "note": "Independent reporting on exhibitions, conservation debates, artists' books, and museums.", "tag": "Art Criticism"},
    {"title": "Brutalist Websites", "url": "https://brutalistwebsites.com/", "displayUrl": "brutalistwebsites.com", "note": "A survey of raw, high-contrast web layouts stripped down to border lines and utility.", "tag": "Brutalist Layout"},
    {"title": "Monoskop Log", "url": "https://monoskop.org/log/", "displayUrl": "monoskop.org", "note": "A collaborative bibliography tracking avant-garde typography, media theory, and zines.", "tag": "Avant-Garde Archive"},
    {"title": "Standard Ebooks", "url": "https://standardebooks.org/", "displayUrl": "standardebooks.org", "note": "Carefully proofread, freshly typeset free editions of classic literature.", "tag": "Digital Typesetting"},
    {"title": "Awwwards Showcase", "url": "https://www.awwwards.com/websites/", "displayUrl": "awwwards.com", "note": "There is peace in the look and feel of a calm webpage. Do not hurry; just scroll.", "tag": "Interactive Editorial"},
    {"title": "Open Culture", "url": "https://www.openculture.com/", "displayUrl": "openculture.com", "note": "Curated lectures, silent cinema restorations, audio poetry, and open syllabi.", "tag": "Open Culture"},
    {"title": "Nautilus Science", "url": "https://nautil.us/", "displayUrl": "nautil.us", "note": "Single-theme issues connecting physics, memory, biology, and literary narrative.", "tag": "Science & Story"},
    {"title": "Longreads", "url": "https://longreads.com/", "displayUrl": "longreads.com", "note": "Curated narrative non-fiction, investigative reporting, and literary profiles.", "tag": "Reported Essays"},
]

FALLBACK_MOVIE_SCRIPTS = [
    {"line": "You never know what you're gonna get.", "source": "Forrest Gump"},
    {"line": "After all, tomorrow is another day.", "source": "Gone with the Wind"},
    {"line": "We accept the love we think we deserve.", "source": "The Perks of Being a Wallflower"},
    {"line": "What we do in life echoes in eternity.", "source": "Gladiator"},
    {"line": "Carpe diem. Seize the day, boys. Make your lives extraordinary.", "source": "Dead Poets Society"},
    {"line": "In case I don't see ya, good afternoon, good evening, and good night.", "source": "The Truman Show"},
    {"line": "Our lives are defined by opportunities, even the ones we miss.", "source": "The Curious Case of Benjamin Button"},
    {"line": "Why do we fall? So that we can learn to pick ourselves up.", "source": "Batman Begins"},
]

FALLBACK_BOOK_LINES = [
    {"line": "You know, they spring from the growing artistic instincts of the young.", "source": "The Brothers Karamazov"},
    {"line": "In the midst of winter, I found there was, within me, an invincible summer.", "source": "Return to Tipasa — Albert Camus"},
    {"line": "A universe where nothing is lost, yet everything must be reimagined each morning.", "source": "Invisible Cities — Italo Calvino"},
    {"line": "One must still have chaos in oneself to be able to give birth to a dancing star.", "source": "Thus Spoke Zarathustra"},
    {"line": "So we beat on, boats against the current, borne back ceaselessly into the past.", "source": "The Great Gatsby"},
    {"line": "To pay attention, this is our endless and proper work.", "source": "Mary Oliver"},
    {"line": "I am no bird; and no net ensnares me: I am a free human being with an independent will.", "source": "Jane Eyre"},
    {"line": "Tomorrow is always fresh, with no mistakes in it yet.", "source": "Anne of Green Gables"},
]

FALLBACK_LOCATIONS = [
    {"place": "Provincetown, Massachusetts", "latlong": "42.0584° N, 70.1786° W"},
    {"place": "Mylapore, Chennai", "latlong": "13.0368° N, 80.2676° E"},
    {"place": "Dhanushkodi, Tamil Nadu", "latlong": "9.1792° N, 79.4183° E"},
    {"place": "Kyoto, Japan", "latlong": "35.0116° N, 135.7681° E"},
    {"place": "Alfama, Lisbon", "latlong": "38.7117° N, 9.1303° W"},
    {"place": "Kodaikanal, Western Ghats", "latlong": "10.2381° N, 77.4892° E"},
    {"place": "Buenos Aires, Argentina", "latlong": "34.6037° S, 58.3816° W"},
    {"place": "Oaxaca de Juárez, Mexico", "latlong": "17.0732° N, 96.7266° W"},
    {"place": "Sintra, Portugal", "latlong": "38.8029° N, 9.3817° W"},
    {"place": "Pondicherry Promenade", "latlong": "11.9341° N, 79.8355° E"},
]


def slugify(text):
    if not text:
        return ""
    value = unicodedata.normalize("NFC", str(text)).lower().strip()
    value = re.sub(r"\s+", "_", value)
    value = "".join(
        ch for ch in value
        if ch in ("_", "-") or unicodedata.category(ch)[0] in ("L", "M", "N")
    )
    return re.sub(r"__+", "_", value).strip("_")


def get_chapter_slug(entry):
    return slugify(entry.get("chapter_name")) or f"entry_{entry.get('chapter', '')}"


def fetch_json_url(url, timeout=8, headers=None):
    req = urllib.request.Request(
        url,
        headers={
            "Accept": "application/json",
            "User-Agent": "mockpoet-digest-generator",
            **(headers or {}),
        },
    )
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return json.loads(resp.read().decode("utf-8", errors="replace"))


def _is_image_url(url):
    u = str(url or "").strip().lower()
    if not u.startswith(("http://", "https://")):
        return False
    clean_path = u.split("?")[0].split("#")[0]
    return not clean_path.endswith((".mp4", ".webm", ".mov", ".m4v"))


def load_curated_archive_items():
    if "curated_items" in _CACHE:
        return _CACHE["curated_items"]

    gist_token = (os.environ.get("GIST_TOKEN") or "").strip()
    headers = {"Authorization": f"token {gist_token}"} if gist_token else {}
    items = []

    raw_direct_url = (
        f"https://gist.githubusercontent.com/pappater/{CURATED_IMAGES_GIST_ID}/raw/curated-archive.json"
    )
    try:
        raw = fetch_json_url(raw_direct_url, timeout=15)
        if isinstance(raw, list):
            items = [
                it for it in raw
                if isinstance(it, dict) and _is_image_url(it.get("imageUrl"))
            ]
    except Exception:
        items = []

    if not items:
        try:
            meta = fetch_json_url(
                f"https://api.github.com/gists/{CURATED_IMAGES_GIST_ID}",
                timeout=12,
                headers=headers,
            )
            files = meta.get("files") or {}
            if "curated-archive.json" in files:
                finfo = files["curated-archive.json"]
                if finfo.get("raw_url"):
                    raw = fetch_json_url(finfo["raw_url"], timeout=15)
                elif finfo.get("content"):
                    raw = json.loads(finfo["content"])
                else:
                    raw = []
                if isinstance(raw, list):
                    items = [
                        it for it in raw
                        if isinstance(it, dict) and _is_image_url(it.get("imageUrl"))
                    ]
        except Exception as exc:
            print(f"WARNING: Could not fetch curated image Gist {CURATED_IMAGES_GIST_ID}: {exc}")

    _CACHE["curated_items"] = items
    return items


def derive_apt_picture_title(raw_title, creator="", source_label="", image_url=""):
    text = str(raw_title or "").strip()
    text = re.sub(r"https?://\S*", "", text)
    text = re.sub(r"www\.\S*", "", text)
    text = re.sub(r"[#@][A-Za-z0-9_]+", "", text)
    text = re.sub(r"\b(check out|full video|youtube|watch here|follow us|link in bio)\b.*$", "", text, flags=re.IGNORECASE)
    text = re.sub(
        r"^(the\s+animation\s+that\s+shows|an?\s+animation\s+of|an?\s+photograph\s+of|photograph\s+of|an?\s+image\s+of|image\s+of|an?\s+illustration\s+of|an?\s+picture\s+of|still\s+from|poster\s+for|cover\s+for|this\s+image\s+shows)\s+(the|an|a)?\s*",
        "",
        text,
        flags=re.IGNORECASE,
    )
    text = re.sub(r"\s+", " ", text).strip(" -–—:;,.'\"")

    # Trim dangling half-words when source string was sliced at ~80 chars
    words = text.split()
    if len(str(raw_title or "")) >= 74 and len(words) > 4:
        words = words[:-1]
    while words and words[-1].lower().strip(".,;:") in (
        "a", "an", "the", "of", "in", "on", "to", "with", "and", "or", "for", "from", "by", "at", "into", "is", "are", "was", "were", "i", "it"
    ):
        words.pop()

    # Keep first crisp clause and 2-6 apt words
    joined = " ".join(words).strip(" -–—:;,.")
    clause = re.split(r"[.;!|\n]|—", joined)[0].strip()
    clause_words = [w for w in clause.split() if w]
    if len(clause_words) > 6:
        clause_words = clause_words[:6]
        while clause_words and clause_words[-1].lower() in ("the", "a", "an", "of", "in", "on", "to", "with", "and", "for"):
            clause_words.pop()
    clean = " ".join(clause_words).strip(" -–—:;,.")

    if len(clean) >= 4:
        # Capitalize leading character while preserving proper nouns/existing style
        return clean[0].upper() + clean[1:]

    if creator:
        return f"Study by {str(creator).strip()[:34]}"
    if source_label:
        return f"{str(source_label).strip()[:32]} Plate"
    return "Archival Visual Study"


def select_curated_images(rng, exclude_urls=None):
    exclude = set(exclude_urls or ())
    items = load_curated_archive_items()
    fresh = [it for it in items if it.get("imageUrl") not in exclude]
    pool = fresh if len(fresh) >= 12 else items
    if not pool:
        return {
            "heroImages": [],
            "triptychImages": [],
            "posterShowcase": {"moviePoster": None, "albumCover": None},
        }

    def norm_img(it):
        raw_t = (it.get("title") or "Curated Archive Plate").strip()
        creator = (it.get("creator") or "").strip()
        src_lbl = (it.get("sourceLabel") or it.get("source") or "").strip()
        img_u = it.get("imageUrl", "").strip()
        return {
            "id": it.get("id", ""),
            "title": derive_apt_picture_title(raw_t, creator=creator, source_label=src_lbl, image_url=img_u),
            "creator": creator,
            "sourceLabel": src_lbl,
            "sourceUrl": (it.get("sourceUrl") or it.get("creditUrl") or "").strip(),
            "imageUrl": img_u,
            "kind": it.get("kind", "still"),
        }

    stills = [it for it in pool if it.get("kind") in ("still", "figure")]
    if len(stills) < 7:
        stills = list(pool)

    museum_pool = [
        it for it in pool
        if any(lbl in (it.get("sourceLabel") or "") for lbl in ("V&A", "Met", "Cleveland", "Art Institute"))
    ]
    graphic_pool = [
        it for it in pool
        if any(lbl in (it.get("sourceLabel") or "").lower() for lbl in ("risograph", "typography", "graphic", "poster", "motion"))
    ]

    picked_urls = set()

    def pick_unique(candidates, count):
        shuffled = list(candidates)
        rng.shuffle(shuffled)
        out = []
        for it in shuffled:
            u = it.get("imageUrl")
            if u and u not in picked_urls:
                picked_urls.add(u)
                out.append(norm_img(it))
                if len(out) == count:
                    return out
        for it in pool:
            u = it.get("imageUrl")
            if u and u not in picked_urls:
                picked_urls.add(u)
                out.append(norm_img(it))
                if len(out) == count:
                    break
        return out

    hero_images = pick_unique(stills, 2)
    triptych_images = pick_unique(museum_pool if len(museum_pool) >= 5 else stills, 3)
    poster_candidates = pick_unique(museum_pool or pool, 1)
    album_candidates = pick_unique(graphic_pool or pool, 1)

    return {
        "heroImages": hero_images,
        "triptychImages": triptych_images,
        "posterShowcase": {
            "moviePoster": poster_candidates[0] if poster_candidates else None,
            "albumCover": album_candidates[0] if album_candidates else None,
        },
    }


def load_thirukkural_list():
    if "kurals" in _CACHE:
        return _CACHE["kurals"]

    kurals = []
    try:
        from seed_thirukkural_gist import load_or_fetch_thirukkural

        data = load_or_fetch_thirukkural(gist_id=THIRUKKURAL_GIST_ID)
        raw_list = data.get("kurals") if isinstance(data, dict) else data
        if isinstance(raw_list, list) and raw_list:
            kurals = raw_list
    except Exception as exc:
        print(f"WARNING: Could not load Thirukkural catalog ({exc}).")

    _CACHE["kurals"] = kurals
    return kurals


def select_kural_of_the_day(rng, used_numbers=None):
    kurals = load_thirukkural_list()
    if not kurals:
        return {
            "number": 391,
            "line1": "கற்க கசடறக் கற்பவை கற்றபின்",
            "line2": "நிற்க அதற்குத் தக.",
            "meaning": "Learn faultlessly what is worth learning; having learnt, walk firmly in its path.",
            "adikaram": "கல்வி",
            "adikaramTranslation": "Learning",
        }
    used = set(used_numbers or ())
    fresh = [k for k in kurals if k.get("number") not in used]
    picked = rng.choice(fresh or kurals)
    return {
        "number": picked.get("number"),
        "line1": picked.get("line1", ""),
        "line2": picked.get("line2", ""),
        "meaning": picked.get("meaning") or picked.get("explanation") or "",
        "explanation": picked.get("explanation", ""),
        "transliteration": picked.get("transliteration", ""),
        "adikaram": picked.get("adikaram", ""),
        "adikaramTranslation": picked.get("adikaramTranslation", ""),
    }


def _extract_json_block(text):
    cleaned = (text or "").strip()
    cleaned = re.sub(r"^```(?:json)?\s*", "", cleaned)
    cleaned = re.sub(r"\s*```$", "", cleaned)
    start = cleaned.find("{")
    end = cleaned.rfind("}")
    if start != -1 and end > start:
        return json.loads(cleaned[start : end + 1])
    return json.loads(cleaned)


def generate_words_of_the_day(rng, recent_words=None, use_gemini=True):
    used = {str(w).strip().lower() for w in (recent_words or ()) if w}
    api_key = (os.environ.get("GEMINI_API_KEY") or "").strip()

    if use_gemini and api_key:
        avoid_list = sorted(list(used))
        avoid_hint = ", ".join(avoid_list[:120]) or "none"
        target_letter = rng.choice("ABCDEFGHIJKLMNOPQRSTUVWY")
        for attempt in range(2):
            retry_note = (
                " IMPORTANT: Your previous suggestion repeated an already-used word. Pick completely different words."
                if attempt > 0
                else ""
            )
            prompt = (
                "Generate today's paired Word of the Day for an editorial literary newsletter (MOCKPOET).\n"
                "Choose genuinely fresh, uncommon vocabulary — avoid cliché newsletter favorites like "
                "petrichor, palimpsest, liminal, apricity, vellichor, or halcyon.\n"
                f"To encourage variety, consider an English word starting near '{target_letter}' (optional if another fresh letter fits better).{retry_note}\n"
                "Return STRICT valid JSON only (no markdown fences, no commentary) matching this exact schema:\n"
                "{\n"
                '  "english": {\n'
                '    "word": "UPPERCASE RARE OR EVOCATIVE ENGLISH WORD",\n'
                '    "ipa": "/IPA pronunciation/",\n'
                '    "partOfSpeech": "noun | verb | adjective",\n'
                '    "definition": "Concise 1-sentence literary definition (max 18 words).",\n'
                '    "example": "One short evocative sentence using the word."\n'
                "  },\n"
                '  "tamil": {\n'
                '    "word": "தமிழ் சொல் (single authentic literary/poetic Tamil word)",\n'
                '    "transliteration": "Latin transliteration",\n'
                '    "meaning": "Concise English definition (max 14 words).",\n'
                '    "tamilMeaning": "குறுகிய தமிழ் விளக்கம்",\n'
                '    "example": "ஒரு சிறிய தமிழ் வாக்கியம்."\n'
                "  }\n"
                "}\n"
                f"STRICTLY DO NOT repeat any of these previously used words: {avoid_hint}."
            )
            try:
                from gist_sync_helper import generate_text_with_gemini

                raw = generate_text_with_gemini(api_key, prompt, preferred_model=GEMINI_MODEL)
                parsed = _extract_json_block(raw)
                eng = parsed.get("english") or {}
                tam = parsed.get("tamil") or {}
                eng_w = str(eng.get("word") or "").strip().upper()
                tam_w = str(tam.get("word") or "").strip()
                tam_tr = str(tam.get("transliteration") or "").strip()
                if eng_w and eng.get("definition") and tam_w and tam.get("meaning"):
                    eng_dup = eng_w.lower() in used
                    tam_dup = tam_w.lower() in used or (tam_tr and tam_tr.lower() in used)
                    if (eng_dup or tam_dup) and attempt == 0:
                        print(f"INFO: Gemini returned repeated word ({eng_w} / {tam_w}); retrying once.")
                        target_letter = rng.choice("BCDEFGHJKLMNOQRSTVW")
                        continue
                    if eng_dup or tam_dup:
                        print(f"INFO: Gemini repeated word ({eng_w} / {tam_w}); filling unused fallback.")
                        break
                    return {
                        "english": {
                            "word": eng_w,
                            "ipa": str(eng.get("ipa", "")).strip(),
                            "partOfSpeech": str(eng.get("partOfSpeech", "")).strip(),
                            "definition": str(eng["definition"]).strip(),
                            "example": str(eng.get("example", "")).strip(),
                        },
                        "tamil": {
                            "word": tam_w,
                            "transliteration": tam_tr,
                            "meaning": str(tam["meaning"]).strip(),
                            "tamilMeaning": str(tam.get("tamilMeaning", "")).strip(),
                            "example": str(tam.get("example", "")).strip(),
                        },
                        "generatedByGemini": True,
                    }
            except Exception as exc:
                print(f"WARNING: Gemini word-of-the-day generation failed ({exc}); using curated bank.")
                break

    eng_fresh = [w for w in FALLBACK_ENGLISH_WORDS if w["word"].strip().lower() not in used]
    tam_fresh = [
        w
        for w in FALLBACK_TAMIL_WORDS
        if w["word"].strip().lower() not in used
        and w.get("transliteration", "").strip().lower() not in used
    ]
    return {
        "english": dict(rng.choice(eng_fresh or FALLBACK_ENGLISH_WORDS)),
        "tamil": dict(rng.choice(tam_fresh or FALLBACK_TAMIL_WORDS)),
        "generatedByGemini": False,
    }


def _probe_firestore_docs(project_id, sa_json, collections):
    docs = []
    if sa_json:
        try:
            from google.cloud import firestore
            from google.oauth2 import service_account

            info = json.loads(sa_json)
            creds = service_account.Credentials.from_service_account_info(info)
            client = firestore.Client(project=info.get("project_id") or project_id, credentials=creds)
            for col_name in collections:
                snaps = list(client.collection(col_name).limit(150).stream())
                if snaps:
                    for snap in snaps:
                        d = snap.to_dict() or {}
                        d["_id"] = snap.id
                        docs.append(d)
                    return docs, col_name
        except Exception as exc:
            print(f"WARNING: Firestore client read failed for {project_id}: {exc}")

    # Only probe default public Firestore collection if explicit collection or opt-in probe
    for col_name in collections[:3]:
        url = f"https://firestore.googleapis.com/v1/projects/{project_id}/databases/(default)/documents/{col_name}?pageSize=50"
        try:
            data = fetch_json_url(url, timeout=4)
            raw_docs = data.get("documents") or []
            if raw_docs:
                for rd in raw_docs:
                    parsed = {}
                    for k, val_obj in (rd.get("fields") or {}).items():
                        for vt in ("stringValue", "integerValue", "doubleValue", "booleanValue"):
                            if vt in val_obj:
                                parsed[k] = val_obj[vt]
                                break
                    if parsed:
                        docs.append(parsed)
                if docs:
                    return docs, col_name
        except Exception:
            pass
    return [], None


def _probe_rtdb_or_gist(rtdb_url, auth_token, gist_id):
    if gist_id:
        try:
            meta = fetch_json_url(f"https://api.github.com/gists/{gist_id}", timeout=8)
            for finfo in (meta.get("files") or {}).values():
                raw_url = finfo.get("raw_url")
                if raw_url:
                    loaded = fetch_json_url(raw_url, timeout=8)
                    if isinstance(loaded, list):
                        return loaded
                    if isinstance(loaded, dict):
                        return list(loaded.values())
        except Exception as exc:
            print(f"WARNING: Could not read Gist {gist_id}: {exc}")

    if rtdb_url and auth_token:
        try:
            sep = "&" if "?" in rtdb_url else "?"
            full_url = f"{rtdb_url.rstrip('/')}/.json{sep}auth={auth_token}"
            loaded = fetch_json_url(full_url, timeout=6)
            if isinstance(loaded, list):
                return [x for x in loaded if x]
            if isinstance(loaded, dict):
                out = []
                for v in loaded.values():
                    if isinstance(v, list):
                        out.extend(x for x in v if x)
                    elif isinstance(v, dict):
                        out.append(v)
                return out
        except Exception as exc:
            print(f"WARNING: Could not read RTDB {rtdb_url}: {exc}")
    return []


def _load_all_websites():
    if "websites_pool" in _CACHE:
        return _CACHE["websites_pool"]

    sa_json = (os.environ.get("SITEURLS_FIREBASE_SERVICE_ACCOUNT") or "").strip()
    custom_col = (os.environ.get("SITEURLS_COLLECTION") or "").strip()
    collections = [
        c
        for c in [custom_col, "sites", "urls", "awwwards", "websites", "siteurls", "items", "links"]
        if c
    ]

    items, _ = _probe_firestore_docs("siteurls-58c30", sa_json, collections)
    source_tag = "siteurls-58c30"
    if not items:
        items = _probe_rtdb_or_gist(
            os.environ.get("SITEURLS_RTDB_URL", "https://siteurls-58c30.firebaseio.com"),
            os.environ.get("SITEURLS_RTDB_AUTH", ""),
            os.environ.get("SITEURLS_GIST_ID", ""),
        )

    normalized = []
    for raw in items:
        if not isinstance(raw, dict):
            continue
        url = (raw.get("url") or raw.get("link") or raw.get("href") or raw.get("siteUrl") or "").strip()
        if not url.startswith("http"):
            continue
        title = (raw.get("title") or raw.get("name") or url).strip()
        note = (
            raw.get("description")
            or raw.get("note")
            or raw.get("tagline")
            or "Selected from the web design archive."
        ).strip()
        normalized.append(
            {
                "title": title,
                "url": url,
                "displayUrl": re.sub(r"^https?://(www\.)?", "", url).rstrip("/"),
                "screenshotUrl": (raw.get("screenshotUrl") or raw.get("imageUrl") or raw.get("image") or "").strip(),
                "note": note,
                "tag": (raw.get("tag") or raw.get("category") or "Website of the Day").strip(),
                "source": source_tag,
            }
        )

    _CACHE["websites_pool"] = normalized
    return normalized


def fetch_website_of_the_day(rng, used_urls=None):
    used = {str(u).strip() for u in (used_urls or ()) if u}
    normalized = _load_all_websites()
    if normalized:
        fresh = [w for w in normalized if w["url"] not in used]
        pool = list(fresh or normalized)
        rng.shuffle(pool)
        return dict(rng.choice(pool))

    fresh_fb = [w for w in FALLBACK_WEBSITES if w["url"] not in used]
    pool_fb = list(fresh_fb or FALLBACK_WEBSITES)
    rng.shuffle(pool_fb)
    picked = dict(rng.choice(pool_fb))
    picked["source"] = "curated-fallback"
    return picked


def _load_all_words_movies():
    if "words_movies_pool" in _CACHE:
        return _CACHE["words_movies_pool"]

    sa_json = (os.environ.get("WORDS_MOVIES_FIREBASE_SERVICE_ACCOUNT") or "").strip()
    custom_col = (os.environ.get("WORDS_MOVIES_COLLECTION") or "").strip()
    collections = [c for c in [custom_col, "words", "movies", "quotes"] if c]

    items, _ = _probe_firestore_docs("words-movies", sa_json, collections)
    if not items:
        items = _probe_rtdb_or_gist(
            os.environ.get("WORDS_MOVIES_RTDB_URL", "https://words-movies.firebaseio.com"),
            os.environ.get("WORDS_MOVIES_RTDB_AUTH", ""),
            os.environ.get("WORDS_MOVIES_GIST_ID", ""),
        )

    movie_candidates = []
    book_candidates = []
    for raw in items:
        if not isinstance(raw, dict):
            continue
        text = (raw.get("line") or raw.get("quote") or raw.get("text") or raw.get("word") or "").strip()
        source = (raw.get("source") or raw.get("title") or raw.get("movie") or raw.get("book") or raw.get("author") or "").strip()
        if not text:
            continue
        kind = str(raw.get("type") or raw.get("category") or "").lower()
        entry = {"line": text, "source": source or "Archive"}
        if "book" in kind or raw.get("book"):
            book_candidates.append(entry)
        elif "movie" in kind or "film" in kind or raw.get("movie"):
            movie_candidates.append(entry)
        else:
            if len(movie_candidates) <= len(book_candidates):
                movie_candidates.append(entry)
            else:
                book_candidates.append(entry)

    result = (movie_candidates, book_candidates)
    _CACHE["words_movies_pool"] = result
    return result


def fetch_words_movies(rng, used_lines=None):
    used = {str(x).strip().lower() for x in (used_lines or ()) if x}
    movie_candidates, book_candidates = _load_all_words_movies()

    movie_pick = rng.choice(
        [m for m in movie_candidates if m["line"].lower() not in used]
        or movie_candidates
        or [m for m in FALLBACK_MOVIE_SCRIPTS if m["line"].lower() not in used]
        or FALLBACK_MOVIE_SCRIPTS
    )
    book_pick = rng.choice(
        [b for b in book_candidates if b["line"].lower() not in used]
        or book_candidates
        or [b for b in FALLBACK_BOOK_LINES if b["line"].lower() not in used]
        or FALLBACK_BOOK_LINES
    )
    return {
        "movieScript": dict(movie_pick),
        "bookLines": dict(book_pick),
    }


def _load_config_gist_map():
    if "config_gist_map" in _CACHE:
        return _CACHE["config_gist_map"]

    by_key = {}
    by_folder = {}
    cfg_path = ROOT_DIR / "src" / "config.js"
    if cfg_path.exists():
        try:
            text = cfg_path.read_text(encoding="utf-8")
            pattern = re.compile(
                r"^ {4}([a-zA-Z0-9_]+):\s*\{([\s\S]*?)^ {4}\}",
                re.MULTILINE,
            )
            for match in pattern.finditer(text):
                key = match.group(1)
                block = match.group(2)
                id_m = re.search(r"\bid:\s*['\"]([^'\"]*)['\"]", block)
                user_m = re.search(r"\busername:\s*['\"]([^'\"]*)['\"]", block)
                lp_m = re.search(r"\blocalPath:\s*['\"]docs/([^'\"]+)['\"]", block)
                gid = id_m.group(1).strip() if id_m else ""
                user = (user_m.group(1).strip() if user_m else "") or "pappater"
                if gid:
                    by_key[key] = (user, gid)
                    if lp_m:
                        by_folder[lp_m.group(1).strip()] = (user, gid)
        except Exception:
            pass

    result = {"by_key": by_key, "by_folder": by_folder}
    _CACHE["config_gist_map"] = result
    return result


def _resolve_collection_gist(folder, novel_key=None):
    gist_map = _load_config_gist_map()
    if novel_key and novel_key in gist_map["by_key"]:
        return gist_map["by_key"][novel_key]
    if folder and folder in gist_map["by_folder"]:
        return gist_map["by_folder"][folder]
    return ("pappater", "")


def _parse_json_safely_digest(raw_text):
    try:
        parsed = json.loads(raw_text or "{}")
        return parsed if isinstance(parsed, dict) else None
    except Exception:
        repaired = re.sub(r'("|\d|true|false|null)\s*\n(\s*)"', r'\1,\n\2"', raw_text or "{}")
        repaired = re.sub(r",\s*([}\]])", r"\1", repaired)
        try:
            parsed = json.loads(repaired)
            return parsed if isinstance(parsed, dict) else None
        except Exception:
            return None


def _fetch_catalog_json_from_gist(gist_id, username="pappater"):
    if not gist_id:
        return None
    raw_url = f"https://gist.githubusercontent.com/{username}/{gist_id}/raw/chapters.json"
    try:
        req = urllib.request.Request(
            raw_url,
            headers={"Accept": "application/json", "User-Agent": "mockpoet-digest-generator"},
        )
        with urllib.request.urlopen(req, timeout=10) as resp:
            parsed = _parse_json_safely_digest(resp.read().decode("utf-8", errors="replace"))
            if parsed and isinstance(parsed.get("chapters"), list):
                return parsed
    except Exception:
        pass

    gist_token = (os.environ.get("GIST_TOKEN") or "").strip()
    headers = {"Authorization": f"token {gist_token}"} if gist_token else {}
    try:
        meta = fetch_json_url(
            f"https://api.github.com/gists/{gist_id}",
            timeout=10,
            headers=headers,
        )
        finfo = (meta.get("files") or {}).get("chapters.json") or {}
        if finfo.get("content"):
            parsed = _parse_json_safely_digest(finfo["content"])
            if parsed and isinstance(parsed.get("chapters"), list):
                return parsed
        if finfo.get("raw_url"):
            req = urllib.request.Request(
                finfo["raw_url"],
                headers={"Accept": "application/json", "User-Agent": "mockpoet-digest-generator"},
            )
            with urllib.request.urlopen(req, timeout=10) as resp:
                parsed = _parse_json_safely_digest(resp.read().decode("utf-8", errors="replace"))
                if parsed and isinstance(parsed.get("chapters"), list):
                    return parsed
    except Exception:
        pass
    return None


def _read_markdown_for_entry(folder, entry, novel_key=None):
    fname = entry.get("filename", "")
    cache_key = f"md:{folder}:{fname}"
    if cache_key in _CACHE:
        return _CACHE[cache_key]

    text = ""
    if entry.get("url"):
        try:
            req = urllib.request.Request(
                entry["url"], headers={"User-Agent": "mockpoet-digest-generator"}
            )
            with urllib.request.urlopen(req, timeout=8) as resp:
                text = resp.read().decode("utf-8", errors="replace")
        except Exception:
            text = ""

    username, gist_id = _resolve_collection_gist(folder, novel_key=novel_key)
    bundle = entry.get("bundle")
    if not text and bundle and fname and gist_id:
        bcache_key = f"bundle:{gist_id}:{bundle}"
        bundle_data = _CACHE.get(bcache_key)
        if bundle_data is None:
            try:
                bundle_data = fetch_json_url(
                    f"https://gist.githubusercontent.com/{username}/{gist_id}/raw/{urllib.parse.quote(bundle)}",
                    timeout=10,
                )
            except Exception:
                bundle_data = {}
            _CACHE[bcache_key] = bundle_data if isinstance(bundle_data, dict) else {}
        if isinstance(bundle_data, dict) and isinstance(bundle_data.get(fname), str):
            text = bundle_data[fname]

    if not text and fname and gist_id:
        try:
            raw_fname_url = (
                f"https://gist.githubusercontent.com/{username}/{gist_id}/raw/"
                f"{urllib.parse.quote(fname)}"
            )
            req = urllib.request.Request(
                raw_fname_url, headers={"User-Agent": "mockpoet-digest-generator"}
            )
            with urllib.request.urlopen(req, timeout=8) as resp:
                text = resp.read().decode("utf-8", errors="replace")
        except Exception:
            text = ""

    if not text and fname:
        md_path = DOCS_ROOT / folder / fname
        if md_path.exists():
            text = md_path.read_text(encoding="utf-8")

    _CACHE[cache_key] = text
    return text


def _summarize_markdown(raw_md, max_chars=260):
    stripped = re.sub(r"<!--[\s\S]*?-->", "", raw_md or "").strip()
    stripped = re.sub(r"^#\s+.*$", "", stripped, count=1, flags=re.MULTILINE).strip()
    blocks = [b.strip() for b in re.split(r"\n\s*\n", stripped) if b.strip()]
    joined = " ".join(
        re.sub(r"[*_`>#]", "", " ".join(b.splitlines())).strip()
        for b in blocks[:2]
    ).strip()
    if len(joined) <= max_chars:
        return joined
    cutoff = joined[: max_chars - 1]
    space = cutoff.rfind(" ")
    if space > max_chars // 2:
        cutoff = cutoff[:space]
    return cutoff.rstrip(" ,;:-") + "…"


SERIAL_QUEUE = [
    ("novel-gist", "weight_of_promises", "The Weight of Promises", "Novel"),
    ("stranger-novel", "indifferent_shore", "The Indifferent Shore", "Novel"),
    ("werewolf-novel", "moonbound_devotion", "Moonbound Devotion", "Novel"),
    ("hemingway-novel", "sun_also_rises_again", "The Sun Also Rises Again", "Novel"),
    ("clueless-mind", "clueless_mind", "Clueless Mind", "Novel"),
    ("satire-novel", "bureaucratic_odyssey", "The Bureaucratic Odyssey", "Novel"),
    ("quiet-engines", "quiet_engines", "The Quiet Engines", "Non-Fiction"),
    ("before-it-had-a-name", "before_it_had_a_name", "Before It Had a Name", "Non-Fiction"),
    ("clockmakers-alibi", "clockmakers_alibi", "The Clockmaker's Alibi", "Drama"),
    ("monsoon-street", "monsoon_street", "Glass Houses on Monsoon Street", "Drama"),
    ("farce-drama", "absurd_ascent", "The Absurd Ascent", "Drama"),
]


def _load_catalog_items(folder, novel_key, label):
    cache_key = f"cat:{folder}"
    if cache_key in _CACHE:
        return _CACHE[cache_key]

    meta = None
    username, gist_id = _resolve_collection_gist(folder, novel_key=novel_key)
    if gist_id:
        meta = _fetch_catalog_json_from_gist(gist_id, username=username)

    if meta is None:
        meta_path = DOCS_ROOT / folder / "chapters.json"
        if meta_path.exists():
            try:
                meta = json.loads(meta_path.read_text(encoding="utf-8"))
            except Exception:
                meta = None

    entries = []
    if isinstance(meta, dict):
        try:
            base = SITE_URL.rstrip("/")
            for ch in meta.get("chapters") or []:
                title = (ch.get("chapter_name") or "").strip()
                if not title or not isinstance(ch.get("chapter"), int):
                    continue
                slug = get_chapter_slug(ch)
                encoded_slug = urllib.parse.quote(slug, safe="_-")
                entries.append(
                    {
                        "folder": folder,
                        "novelKey": novel_key,
                        "collection": label,
                        "chapter": ch,
                        "chapterNum": ch["chapter"],
                        "title": title,
                        "path": f"/reader/{novel_key}/{slug}",
                        "url": f"{base}/reader/{novel_key}/{encoded_slug}",
                    }
                )
            entries.sort(key=lambda item: item["chapterNum"])
        except Exception:
            entries = []

    _CACHE[cache_key] = entries
    return entries


NOTES_RESERVED_CODES = {
    "assets", "dist", "src", "post", "posts", "home", "archive", "shortener",
    "links", "link", "notes", "blog", "app", "docs", "index", "404",
}

FALLBACK_NOTES_POSTS = [
    {
        "title": "L'Eclisse",
        "summary": "Notes on sparse frames, quiet afternoon streets, and how stillness between brief exchanges carries emotional weight.",
        "url": "https://pappater.github.io/notes/d05t",
    },
    {
        "title": "Panruti",
        "summary": "Early morning waiting at a provincial bus stand, reading town nameboards and choosing a road out of curiosity.",
        "url": "https://pappater.github.io/notes/3mk8",
    },
    {
        "title": "Amma Vanthal",
        "summary": "Reflections while listening to a classic Tamil novel about memory, household duty, and unvoiced regret.",
        "url": "https://pappater.github.io/notes/kxev",
    },
    {
        "title": "Archive of a Clueless Man",
        "summary": "Watching a tea master draw long arcs into glass tumblers while small morning routines fold into memory.",
        "url": "https://pappater.github.io/notes/cek1",
    },
    {
        "title": "Like a Blind Fish",
        "summary": "Short observational notes on drifting through crowded streets and noticing small gestures others walk past.",
        "url": "https://pappater.github.io/notes/a2cy",
    },
    {
        "title": "Rest in Peace, Snail",
        "summary": "A brief field note along wet pavement after rain on slow movement, fragile shells, and urban attention.",
        "url": "https://pappater.github.io/notes/nzjv",
    },
    {
        "title": "The Sub-Registrar's Verandah",
        "summary": "A quiet scene outside an old public verandah of ceiling fans, stamped ledgers, and patient waiting.",
        "url": "https://pappater.github.io/notes/rev1",
    },
    {
        "title": "Frames & Street Logs",
        "summary": "Single-frame street observations gathered across quiet walks, shopfronts, and passing evening light.",
        "url": "https://pappater.github.io/notes/porh",
    },
]


def _base36_encode(num):
    digits = "0123456789abcdefghijklmnopqrstuvwxyz"
    if num == 0:
        return "0"
    out = []
    while num:
        num, rem = divmod(num, 36)
        out.append(digits[rem])
    return "".join(reversed(out))


def _hash_post_id_base36(post_id, salt=0):
    h = (2166136261 ^ salt) & 0xFFFFFFFF
    for ch in post_id:
        h = ((h ^ ord(ch)) * 16777619) & 0xFFFFFFFF
    return _base36_encode(h).rjust(4, "0")[-4:]


def _humanize_post_filename(filename):
    clean = re.sub(r"(\.md)+$", "", filename or "", flags=re.IGNORECASE)
    clean = re.sub(r"^\d{4}-\d{2}-\d{2}-?", "", clean)
    clean = re.sub(r"-\d{4}-\d{2}-\d{2}$", "", clean)
    if not clean:
        return "Selected Note"
    small = {"a", "an", "and", "as", "at", "but", "by", "for", "in", "of", "on", "or", "the", "to", "vs", "with"}
    words = [w for w in re.split(r"[-_]+", clean) if w]
    formatted = []
    for idx, word in enumerate(words):
        if word.isupper() and any(ch.isalpha() for ch in word) and len(word) >= 2:
            formatted.append(word)
        else:
            low = word.lower()
            if 0 < idx < len(words) - 1 and low in small:
                formatted.append(low)
            else:
                formatted.append(low[:1].upper() + low[1:])
    return " ".join(formatted) or "Selected Note"


def _scrub_anonymous_text(text):
    cleaned = str(text or "")
    cleaned = re.sub(r"\bpappater\b", "", cleaned, flags=re.IGNORECASE)
    cleaned = re.sub(r"\bin\s+transit\b", "", cleaned, flags=re.IGNORECASE)
    cleaned = re.sub(r"/{2,}", " ", cleaned)
    cleaned = re.sub(r"assets/\S+", "", cleaned)
    cleaned = re.sub(r"https?://\S+", "", cleaned)
    cleaned = re.sub(r"\s{2,}", " ", cleaned).strip(" -–—:;,.")
    return cleaned


def _extract_notes_frontmatter_and_summary(raw_md, filename):
    text = str(raw_md or "").strip()
    title = ""
    if text.startswith("---"):
        end_idx = text.find("\n---", 3)
        if end_idx != -1:
            fm = text[3:end_idx]
            body = text[end_idx + 4 :]
            m = re.search(r'^title:\s*["\']?(.+?)["\']?\s*$', fm, flags=re.MULTILINE)
            if m:
                title = m.group(1).strip().strip("\"' ")
        else:
            body = text
    else:
        body = text

    if not title:
        h1 = re.search(r"^#\s+(.+)$", body, flags=re.MULTILINE)
        title = h1.group(1).strip() if h1 else _humanize_post_filename(filename)

    title = _scrub_anonymous_text(title) or _humanize_post_filename(filename)
    body = re.sub(r"!\[[^\]]*\]\([^)]+\)", " ", body)
    body = re.sub(r"\[([^\]]+)\]\([^)]+\)", r"\1", body)
    body = _scrub_anonymous_text(re.sub(r"[#*>`_\[\]]", " ", body))
    if len(body) > 200:
        cut = body[:199]
        sp = cut.rfind(" ")
        body = (cut[:sp] if sp > 90 else cut).rstrip(" ,;:-") + "…"
    return title, body


def _load_notes_blog_pool():
    if "notes_blog_pool" in _CACHE:
        return _CACHE["notes_blog_pool"]

    gist_token = (os.environ.get("GIST_TOKEN") or "").strip()
    headers = {"Authorization": f"token {gist_token}"} if gist_token else {}
    entries = []
    try:
        tree_data = fetch_json_url(
            "https://api.github.com/repos/pappater/notes/git/trees/main?recursive=1",
            timeout=8,
            headers=headers,
        )
        raw_posts = []
        for node in (tree_data.get("tree") or []):
            p = node.get("path") or ""
            if node.get("type") == "blob" and p.startswith("_posts/") and p.endswith(".md"):
                fname = p.split("/")[-1]
                # Skip series scaffolding or overly raw internal stubs
                if "mockpoet" in fname.lower() or "ottraikal" in fname.lower():
                    continue
                pid = re.sub(r"(\.md)+$", "", p[len("_posts/") :], flags=re.IGNORECASE).replace("/", "--")
                dm = re.search(r"(\d{4}-\d{2}-\d{2})", fname)
                raw_posts.append(
                    {
                        "id": pid,
                        "date": dm.group(1) if dm else "2025-01-01",
                        "filename": fname,
                        "path": p,
                    }
                )

        raw_posts.sort(key=lambda x: (x["date"], x["filename"]))
        used_codes = set(NOTES_RESERVED_CODES)
        for item in raw_posts:
            salt = 0
            code = _hash_post_id_base36(item["id"], salt)
            while code in used_codes:
                salt += 1
                code = _hash_post_id_base36(item["id"], salt)
            used_codes.add(code)
            item["code"] = code
            entries.append(item)
    except Exception as exc:
        print(f"WARNING: Could not fetch notes post tree ({exc}); using curated notes fallback.")

    _CACHE["notes_blog_pool"] = entries
    return entries


def _pick_notes_blog_dispatch(rng, dispatch_num, used_titles_lower, used_urls=None):
    used_u = {str(u).strip() for u in (used_urls or ()) if u}
    pool = _load_notes_blog_pool()

    if pool:
        candidates = [
            it
            for it in pool
            if f"https://pappater.github.io/notes/{it['code']}" not in used_u
        ] or list(pool)
        rng.shuffle(candidates)
        for candidate in candidates[:8]:
            try:
                raw_url = (
                    "https://raw.githubusercontent.com/pappater/notes/main/"
                    + urllib.parse.quote(candidate["path"])
                )
                req = urllib.request.Request(
                    raw_url, headers={"User-Agent": "mockpoet-digest-generator/1.0"}
                )
                with urllib.request.urlopen(req, timeout=6) as resp:
                    raw_md = resp.read().decode("utf-8", errors="replace")
                title, summary = _extract_notes_frontmatter_and_summary(raw_md, candidate["filename"])
                if not title or title.lower() in used_titles_lower or len(summary) < 40:
                    continue
                if "pappater" in summary.lower() or "in transit" in summary.lower():
                    continue
                return {
                    "number": dispatch_num,
                    "category": "Field Note",
                    "title": title,
                    "collection": "Selected Note",
                    "summary": summary,
                    "url": f"https://pappater.github.io/notes/{candidate['code']}",
                }
            except Exception:
                continue

    fresh_fb = [
        fb
        for fb in FALLBACK_NOTES_POSTS
        if fb["title"].lower() not in used_titles_lower and fb["url"] not in used_u
    ] or FALLBACK_NOTES_POSTS
    picked = dict(rng.choice(fresh_fb))
    return {
        "number": dispatch_num,
        "category": "Field Note",
        "title": picked["title"],
        "collection": "Selected Note",
        "summary": picked["summary"],
        "url": picked["url"],
    }


def _load_english_poetry_pool():
    if "eng_poetry_pool" in _CACHE:
        return _CACHE["eng_poetry_pool"]

    sources = [
        ("salt-and-amber", "salt_and_amber", "Salt & Amber"),
        ("hydrogen-jukebox", "hydrogen_jukebox", "Hydrogen Jukebox"),
        ("of-old-man", "of_old_man", "Of Old Man"),
        ("wandering-minstrel", "wandering_minstrel", "Wandering Minstrel"),
    ]
    pool = []
    for folder, key, label in sources:
        pool.extend(_load_catalog_items(folder, key, label))

    try:
        base = SITE_URL.rstrip("/")
        meta = fetch_json_url(
            f"https://gist.githubusercontent.com/pappater/{STRAY_INK_GIST_ID}/raw/chapters.json",
            timeout=8,
        )
        for ch in (meta.get("chapters") or [])[-8:]:
            title = (ch.get("chapter_name") or "").strip()
            lang = str(ch.get("language") or "English").lower()
            if title and "tamil" not in lang:
                pool.append(
                    {
                        "folder": "stray-ink",
                        "novelKey": "stray_ink",
                        "collection": "Stray Ink",
                        "chapter": ch,
                        "chapterNum": ch.get("chapter") or 0,
                        "title": title,
                        "path": "/stray-ink",
                        "url": f"{base}/stray-ink",
                    }
                )
    except Exception:
        pass

    _CACHE["eng_poetry_pool"] = pool
    return pool


def _load_tamil_poetry_pool():
    if "tamil_poetry_pool" in _CACHE:
        return _CACHE["tamil_poetry_pool"]

    pool = []
    pool.extend(_load_catalog_items("tamil-poetry", "tamil_poetry", "Tamil Poetry"))
    pool.extend(_load_catalog_items("thinai-thuligal", "thinai_thuligal", "திணைத் துளிகள் (Thinai Drops)"))
    _CACHE["tamil_poetry_pool"] = pool
    return pool


def _load_world_frontpage_snapshot():
    if "world_frontpage_snapshot" in _CACHE:
        return _CACHE["world_frontpage_snapshot"]

    items = []
    meta = None
    username, gist_id = _resolve_collection_gist("world-frontpage", novel_key="world_frontpage")
    if not gist_id:
        gist_id = (os.environ.get("WORLD_FRONTPAGE_GIST_ID") or "").strip()

    if gist_id:
        try:
            snap = fetch_json_url(
                f"https://gist.githubusercontent.com/{username}/{gist_id}/raw/trending_latest.json",
                timeout=8,
            )
            if isinstance(snap, dict) and isinstance(snap.get("items"), list):
                items = [it for it in snap["items"] if isinstance(it, dict) and it.get("url")]
        except Exception:
            items = []
        if not items:
            meta = _fetch_catalog_json_from_gist(gist_id, username=username)

    if not items:
        if meta is None:
            meta_path = DOCS_ROOT / "world-frontpage" / "chapters.json"
            if meta_path.exists():
                try:
                    meta = json.loads(meta_path.read_text(encoding="utf-8"))
                except Exception:
                    meta = None
        if isinstance(meta, dict):
            chapters = meta.get("chapters") or []
            for ch in reversed(chapters):
                if isinstance(ch, dict) and isinstance(ch.get("items"), list) and ch["items"]:
                    items = [it for it in ch["items"] if isinstance(it, dict) and it.get("url")]
                    break

    cleaned = []
    for it in items:
        url = _safe_http_url(it.get("url") or "")
        title = _strip_links(it.get("title") or "")
        if not url or not title:
            continue
        domain = _strip_links(it.get("domain") or "") or _source_label_from_url("web", url)
        cleaned.append(
            {
                "title": title,
                "url": url,
                "domain": domain,
                "category": _strip_links(it.get("category") or "Trending Web") or "Trending Web",
                "summary": _strip_links(it.get("summary") or "") or f"Trending across {domain}.",
            }
        )

    _CACHE["world_frontpage_snapshot"] = cleaned
    return cleaned


def fetch_world_frontpage_links(rng, limit=6):
    pool = list(_load_world_frontpage_snapshot())
    if not pool:
        for fb in FALLBACK_WEBSITES[:limit]:
            pool.append(
                {
                    "title": fb["title"],
                    "url": fb["url"],
                    "domain": fb["displayUrl"],
                    "category": fb["tag"],
                    "summary": fb["note"],
                }
            )
    return pool[:limit]


def _load_unified_essay_pool():
    if "unified_essay_pool" in _CACHE:
        return _CACHE["unified_essay_pool"]

    pool = []
    pool.extend(_load_catalog_items("curious-ledger", "curious_ledger", "The Curious Ledger"))
    pool.extend(_load_catalog_items("tech-essays", "tech_ledger", "The Silicon Ledger"))
    pool.extend(_load_catalog_items("morning-editorial", "morning_editorial", "The Morning Editorial"))
    _CACHE["unified_essay_pool"] = pool
    return pool


def _pick_random_dispatch(rng, candidates, category_label, dispatch_num, used_lower):
    if not candidates:
        return None
    fresh = [c for c in candidates if c["title"].lower() not in used_lower]
    pool = list(fresh or candidates)
    picked = rng.choice(pool)
    ch = picked["chapter"]
    raw_md = _read_markdown_for_entry(picked["folder"], ch)
    summary = (
        _summarize_markdown(raw_md, max_chars=210)
        or f"{picked['title']} — featured in {picked['collection']} on mockpoet."
    )
    return {
        "number": dispatch_num,
        "category": category_label,
        "title": picked["title"],
        "collection": picked["collection"],
        "novelKey": picked["novelKey"],
        "chapterNumber": picked["chapterNum"],
        "summary": summary,
        "path": picked["path"],
        "url": picked["url"],
    }


def _select_next_serial_entry(previous_cursor=None):
    series_catalogs = []
    for folder, key, label, kind in SERIAL_QUEUE:
        chapters = _load_catalog_items(folder, key, label)
        if chapters:
            series_catalogs.append((folder, key, label, kind, chapters))

    if not series_catalogs:
        return None, None

    target_series_idx = 0
    target_ch_idx = 0

    if isinstance(previous_cursor, dict) and previous_cursor.get("seriesKey"):
        prev_key = previous_cursor["seriesKey"]
        prev_ch = int(previous_cursor.get("chapterNum") or 0)
        found_series_idx = next(
            (idx for idx, item in enumerate(series_catalogs) if item[1] == prev_key),
            None,
        )
        if found_series_idx is not None:
            chapters = series_catalogs[found_series_idx][4]
            next_idx = next(
                (i for i, item in enumerate(chapters) if item["chapterNum"] > prev_ch),
                None,
            )
            if next_idx is not None:
                target_series_idx = found_series_idx
                target_ch_idx = next_idx
            else:
                target_series_idx = (found_series_idx + 1) % len(series_catalogs)
                target_ch_idx = 0

    folder, key, label, kind, chapters = series_catalogs[target_series_idx]
    picked = chapters[target_ch_idx]
    ch = picked["chapter"]
    raw_md = _read_markdown_for_entry(folder, ch)
    summary = (
        _summarize_markdown(raw_md, max_chars=210)
        or f"{picked['title']} — sequential installment in {label}."
    )
    unit = "Scene" if kind == "Drama" else "Chapter"
    category_label = f"{kind} · {unit} {picked['chapterNum']} of {len(chapters)}"

    dispatch = {
        "number": 0,
        "category": category_label,
        "title": picked["title"],
        "collection": label,
        "novelKey": key,
        "chapterNumber": picked["chapterNum"],
        "summary": summary,
        "path": picked["path"],
        "url": picked["url"],
    }
    cursor = {
        "seriesKey": key,
        "title": label,
        "seriesType": kind,
        "chapterNum": picked["chapterNum"],
        "totalInSeries": len(chapters),
        "seriesIndex": target_series_idx,
    }
    return dispatch, cursor


def build_structured_dispatches(rng, used_titles=None, previous_cursor=None, used_urls=None):
    used_lower = {str(t).strip().lower() for t in (used_titles or ()) if t}
    dispatches = []

    single_slots = [
        ("Essay", _load_unified_essay_pool()),
        ("How-To Guide", _load_catalog_items("everyday-manual", "everyday_manual", "The Everyday Manual")),
        ("Stream of Consciousness", _load_catalog_items("unedited-hour", "unedited_hour", "The Unedited Hour")),
        ("English Poetry", _load_english_poetry_pool()),
        ("Tamil Poetry", _load_tamil_poetry_pool()),
    ]

    for cat_label, pool in single_slots:
        item = _pick_random_dispatch(rng, pool, cat_label, len(dispatches) + 1, used_lower)
        if item:
            used_lower.add(item["title"].lower())
            dispatches.append(item)

    wf_items = _load_catalog_items("world-frontpage", "world_frontpage", "The World Frontpage")
    if wf_items:
        latest_wf = wf_items[-1]
        links = _load_world_frontpage_snapshot()
        if links:
            lead_titles = " · ".join(li["title"] for li in links[:2])
            wf_summary = f"Worldwide trending reads today without category limits: {lead_titles}."
        else:
            raw_wf_md = _read_markdown_for_entry(latest_wf["folder"], latest_wf["chapter"])
            wf_summary = (
                _summarize_markdown(raw_wf_md, max_chars=210)
                or f"{latest_wf['title']} — curated trending reads from across the web."
            )
        dispatches.append(
            {
                "number": len(dispatches) + 1,
                "category": "World Frontpage",
                "title": latest_wf["title"],
                "collection": "The World Frontpage",
                "novelKey": "world_frontpage",
                "chapterNumber": latest_wf["chapterNum"],
                "summary": wf_summary,
                "path": latest_wf["path"],
                "url": latest_wf["url"],
            }
        )

    blog_item = _pick_notes_blog_dispatch(
        rng,
        len(dispatches) + 1,
        used_lower,
        used_urls=used_urls,
    )
    if blog_item:
        used_lower.add(blog_item["title"].lower())
        dispatches.append(blog_item)

    serial_item, next_cursor = _select_next_serial_entry(previous_cursor=previous_cursor)
    if serial_item:
        serial_item["number"] = len(dispatches) + 1
        dispatches.append(serial_item)

    return dispatches, next_cursor


def fetch_mockpoet_dispatches(rng, used_titles=None, previous_cursor=None, used_urls=None):
    dispatches, _ = build_structured_dispatches(
        rng,
        used_titles=used_titles,
        previous_cursor=previous_cursor,
        used_urls=used_urls,
    )
    return dispatches


FALLBACK_NICHE_QUOTES = [
    {"text": "The invariable mark of wisdom is to see the miraculous in the common.", "author": "Ralph Waldo Emerson", "source": "niche"},
    {"text": "To pay attention, this is our endless and proper work.", "author": "Mary Oliver", "source": "niche"},
    {"text": "Do not hurry; do not rest.", "author": "Johann Wolfgang von Goethe", "source": "niche"},
    {"text": "What we do not see is often what holds together what we see.", "author": "Simone Weil", "source": "niche"},
    {"text": "In the midst of winter, I found there was, within me, an invincible summer.", "author": "Albert Camus", "source": "niche"},
    {"text": "Literature is news that stays news.", "author": "Ezra Pound", "source": "niche"},
    {"text": "How we spend our days is, of course, how we spend our lives.", "author": "Annie Dillard", "source": "niche"},
    {"text": "Details make perfection, and perfection is not a detail.", "author": "Leonardo da Vinci", "source": "niche"},
    {"text": "We read to know we are not alone.", "author": "William Nicholson", "source": "niche"},
    {"text": "Simplicity is about subtracting the obvious and adding the meaningful.", "author": "John Maeda", "source": "niche"},
    {"text": "One must still have chaos in oneself to be able to give birth to a dancing star.", "author": "Friedrich Nietzsche", "source": "niche"},
    {"text": "The real voyage of discovery consists not in seeking new landscapes, but in having new eyes.", "author": "Marcel Proust", "source": "niche"},
]


def _load_quote_candidates():
    if "quote_pool" in _CACHE:
        return _CACHE["quote_pool"]

    candidates = []
    try:
        from seed_niche_quotes_gist import load_or_fetch_niche_quotes

        niche_list = load_or_fetch_niche_quotes(gist_id=NICHE_QUOTES_GIST_ID)
        all_niche = []
        for item in niche_list:
            q = (item.get("quote") or item.get("text") or "").strip()
            a = (item.get("author") or "Unknown").strip()
            if q:
                all_niche.append({"text": q, "author": a, "source": "niche"})
        crisp = [c for c in all_niche if len(c["text"]) <= 280]
        candidates = crisp or all_niche
    except Exception as exc:
        print(f"WARNING: Could not load niche quotes ({exc}); using curated niche quotes.")

    if not candidates:
        candidates = list(FALLBACK_NICHE_QUOTES)
    _CACHE["quote_pool"] = candidates
    return candidates


def fetch_daily_quote(rng, used_quotes=None):
    used = {str(q).strip().lower() for q in (used_quotes or ()) if q}
    candidates = _load_quote_candidates()
    fresh = [c for c in candidates if c["text"].lower() not in used]
    return dict(rng.choice(fresh or candidates))


def select_latlong(rng, used_places=None):
    used = {str(p).strip().lower() for p in (used_places or ()) if p}
    fresh = [loc for loc in FALLBACK_LOCATIONS if loc["place"].lower() not in used]
    return dict(rng.choice(fresh or FALLBACK_LOCATIONS))


def _strip_links(text):
    cleaned = re.sub(r"<[^>]+>", " ", str(text or ""))
    import html as _html

    cleaned = _html.unescape(cleaned)
    cleaned = re.sub(r"\[([^\]]+)\]\((https?://[^)]+)\)", r"\1", cleaned)
    cleaned = re.sub(r"https?://\S+", "", cleaned)
    cleaned = re.sub(r"\bwww\.[A-Za-z0-9\-._~:/?#\[\]@!$&'()*+,;=%]+", "", cleaned)
    cleaned = re.sub(r"\s{2,}", " ", cleaned).strip()
    return cleaned


_FEED_SOURCE_NAMES = {
    "tn": "The Hindu",
    "india": "The Hindu",
    "world": "BBC News",
    "tech": "BBC Technology",
    "ai": "TechCrunch",
}


def _safe_http_url(url):
    u = str(url or "").strip()
    if u.startswith(("http://", "https://")):
        return u
    return ""


def _source_label_from_url(feed_key, url):
    if feed_key in _FEED_SOURCE_NAMES:
        return _FEED_SOURCE_NAMES[feed_key]
    try:
        host = urllib.parse.urlparse(url).netloc.lower()
        return re.sub(r"^www\.", "", host) or "News Source"
    except Exception:
        return "News Source"


def _fetch_rss_items(feed_key, url, limit=12):
    cache_key = f"rss:{feed_key}"
    if cache_key in _CACHE:
        return _CACHE[cache_key]

    import xml.etree.ElementTree as ET

    items = []
    try:
        req = urllib.request.Request(
            url,
            headers={"User-Agent": "mockpoet-digest-generator/1.0"},
        )
        with urllib.request.urlopen(req, timeout=8) as resp:
            root = ET.fromstring(resp.read())
        for node in root.findall(".//item")[:limit]:
            title = _strip_links(node.findtext("title") or "")
            desc = _strip_links(node.findtext("description") or "")
            link_url = _safe_http_url(node.findtext("link") or "")
            if title and not title.lower().startswith("sponsored"):
                items.append(
                    {
                        "headline": title,
                        "detail": desc if desc and desc.lower() != title.lower() else title,
                        "sourceName": _source_label_from_url(feed_key, link_url),
                        "sourceUrl": link_url,
                    }
                )
    except Exception as exc:
        print(f"WARNING: Could not fetch RSS feed {feed_key} ({exc})")

    _CACHE[cache_key] = items
    return items


def _fetch_wikipedia_featured(date_str):
    cache_key = f"wiki_featured:{date_str}"
    if cache_key in _CACHE:
        return _CACHE[cache_key]

    parts = str(date_str).split("-")
    result = {"tfa": None, "onthisday": [], "news": [], "dyk": []}
    if len(parts) != 3:
        _CACHE[cache_key] = result
        return result

    yyyy, mm, dd = parts
    url = f"https://en.wikipedia.org/api/rest_v1/feed/featured/{yyyy}/{mm}/{dd}"
    try:
        data = fetch_json_url(url, timeout=8)
        tfa = data.get("tfa") or {}
        tfa_title = ((tfa.get("titles") or {}).get("normalized") or tfa.get("title") or "").strip()
        tfa_desc = _strip_links(tfa.get("description") or "")
        tfa_extract = _strip_links(tfa.get("extract") or "")

        # Pull richer multi-paragraph intro extract for Article of the Day when available
        paragraphs = []
        if tfa_title:
            try:
                import urllib.parse

                q_url = (
                    "https://en.wikipedia.org/w/api.php?action=query&prop=extracts"
                    "&exintro=1&explaintext=1&redirects=1&format=json&titles="
                    + urllib.parse.quote(tfa_title)
                )
                q_data = fetch_json_url(q_url, timeout=8)
                pages = (q_data.get("query") or {}).get("pages") or {}
                for page in pages.values():
                    full_ext = _strip_links(page.get("extract") or "")
                    if full_ext:
                        paragraphs = [
                            p.strip()
                            for p in re.split(r"\n+", page.get("extract") or "")
                            if len(p.strip()) > 45
                        ]
                        paragraphs = [_strip_links(p) for p in paragraphs[:4]]
                        break
            except Exception:
                pass

        if not paragraphs and tfa_extract:
            paragraphs = [tfa_extract]

        if tfa_title and paragraphs:
            result["tfa"] = {
                "title": tfa_title,
                "subtitle": tfa_desc or "Featured Deep-Dive Essay",
                "paragraphs": paragraphs[:4],
                "keyTakeaway": paragraphs[-1].split(". ")[0].rstrip(".") + "."
                if paragraphs
                else "",
            }

        for ev in (data.get("onthisday") or [])[:6]:
            yr = ev.get("year")
            txt = _strip_links(ev.get("text") or "")
            if txt:
                result["onthisday"].append({"year": str(yr or ""), "detail": txt})

        for nw in (data.get("news") or [])[:6]:
            story = _strip_links(nw.get("story") or "")
            if story:
                first_sent = story.split(". ")[0].strip()
                result["news"].append(
                    {
                        "headline": first_sent[:110],
                        "detail": story,
                        "sourceName": "Wikipedia Current Events",
                        "sourceUrl": "https://en.wikipedia.org/wiki/Portal:Current_events",
                    }
                )

        for item in (data.get("dyk") or [])[:5]:
            txt = _strip_links(item.get("text") or "")
            if txt:
                result["dyk"].append({"topic": "Did You Know", "detail": txt})
    except Exception as exc:
        print(f"WARNING: Could not fetch Wikipedia featured feed for {date_str} ({exc})")

    _CACHE[cache_key] = result
    return result


RICH_FALLBACK_NEWS_BANK = {
    "tamilNadu": [
        [
            {
                "headline": "Chennai & Delta Manuscript Libraries Expand Open Tamil Digitisation",
                "detail": "Community archives across Chennai, Thanjavur, and Madurai are scanning out-of-print twentieth-century Tamil periodicals, music sabha souvenirs, and Sangam commentaries into searchable Unicode editions.",
                "sourceName": "The Hindu",
                "sourceUrl": "https://www.thehindu.com/news/national/tamil-nadu/",
            },
            {
                "headline": "Northeast Monsoon Bird Surveys Track Recovery at Pulicat and Point Calimere",
                "detail": "Coastal wetland monitors along Pulicat lagoon and the Gulf of Mannar report steady arrivals of painted storks, flamingos, and shorebirds along restored mangrove tidal channels.",
                "sourceName": "The Hindu",
                "sourceUrl": "https://www.thehindu.com/news/national/tamil-nadu/",
            },
            {
                "headline": "Handloom Co-operatives in Kanchipuram & Arni Scale Natural-Dye Clusters",
                "detail": "Regional weaving societies are pairing indigo, madder, and myrobalan natural dye baths with apprentice stipends so younger weavers sustain fine korvai silk-cotton border craft.",
                "sourceName": "The Hindu",
                "sourceUrl": "https://www.thehindu.com/news/national/tamil-nadu/",
            },
        ],
        [
            {
                "headline": "Tamil Nadu Solar-Powered Cold Storage Expands Across Vegetable Belts",
                "detail": "Farm-gate modular solar chillers deployed across Dindigul, Krishnagiri, and Erode help horticulture collectives cut post-harvest spoilage of produce and flowers without diesel backup.",
                "sourceName": "The Hindu",
                "sourceUrl": "https://www.thehindu.com/news/national/tamil-nadu/",
            },
            {
                "headline": "Heritage Letterpress & Book-Binding Studios Host Youth Typography Walks",
                "detail": "Historians in George Town and Mylapore are documenting surviving lead-type Tamil fonts and bilingual nineteenth-century printing presses across historic print alleys.",
                "sourceName": "The Hindu",
                "sourceUrl": "https://www.thehindu.com/news/national/tamil-nadu/",
            },
            {
                "headline": "Cauvery Basin Tank Desilting Strengthens Groundwater Recharge Before Dry Months",
                "detail": "Village water-user associations report higher post-rain storage retention in linked kulam tanks after clearing silt inlets and reinforcing earthen bunds.",
                "sourceName": "The Hindu",
                "sourceUrl": "https://www.thehindu.com/news/national/tamil-nadu/",
            },
        ],
    ],
    "india": [
        [
            {
                "headline": "ISRO Advances Reusable Stage Recovery & Small-Satellite Commercial Manifest",
                "detail": "Engineers in Bengaluru and Sriharikota continue qualifying winged landing guidance systems and modular SSLV upper-stage hardware for research and weather payloads.",
                "sourceName": "The Hindu",
                "sourceUrl": "https://www.thehindu.com/news/national/",
            },
            {
                "headline": "Regional Language Digital Public Tools Add Voice Navigation Across Rural Portals",
                "detail": "Public-sector engineering teams are integrating low-bandwidth speech recognition across twenty-two scheduled languages so citizens can query public records by voice.",
                "sourceName": "The Hindu",
                "sourceUrl": "https://www.thehindu.com/news/national/",
            },
            {
                "headline": "District Solar Microgrids Lower Daytime Irrigation Expenses in Semi-Arid Belts",
                "detail": "Decentralized feeder solarisation across Maharashtra, Rajasthan, and Tamil Nadu shifts agricultural pumping onto reliable midday solar supply.",
                "sourceName": "The Hindu",
                "sourceUrl": "https://www.thehindu.com/news/national/",
            },
        ],
        [
            {
                "headline": "Bilingual Independent Book Imprints See Growing Readership Across Tier-2 Cities",
                "detail": "Publishers across Kochi, Pune, Jaipur, and Chennai are commissioning parallel Tamil, Malayalam, Marathi, and Hindi literary translations with brisk sales at municipal book fairs.",
                "sourceName": "The Hindu",
                "sourceUrl": "https://www.thehindu.com/news/national/",
            },
            {
                "headline": "National Archaeological Survey Documents Restored Stepwells & Temple Water Systems",
                "detail": "Conservation architects completed structural mapping of centuries-old rain-harvesting stepped tanks across Gujarat, Karnataka, and Tamil Nadu, reviving local urban water reserves.",
                "sourceName": "The Hindu",
                "sourceUrl": "https://www.thehindu.com/news/national/",
            },
            {
                "headline": "Rail Freight Corridors Shift Heavy Industrial Cargo Onto Electrified Dedicated Tracks",
                "detail": "Faster electric freight schedules between western ports and northern manufacturing hubs cut highway congestion while lowering per-tonne diesel emissions.",
                "sourceName": "The Hindu",
                "sourceUrl": "https://www.thehindu.com/news/national/",
            },
        ],
    ],
    "international": [
        [
            {
                "headline": "European & East Asian Rail Operators Trial Single Cross-Border Digital Passes",
                "detail": "Regional rail networks are standardizing open contactless fare clearing so passengers can cross municipal and national borders without juggling separate ticketing apps.",
                "sourceName": "BBC News",
                "sourceUrl": "https://www.bbc.com/news/world",
            },
            {
                "headline": "Autonomous Deep-Ocean Arvor Floats Expand Southern Hemisphere Thermal Mapping",
                "detail": "Marine climate institutes launched hundreds of battery-powered profiling floats diving two kilometers below the surface every ten days to measure ocean heat storage.",
                "sourceName": "BBC News",
                "sourceUrl": "https://www.bbc.com/news/world",
            },
            {
                "headline": "Global Museums Release High-Resolution Public Domain Architectural & Botanical Folios",
                "detail": "Curatorial consortia opened tens of thousands of uncompressed archival plates—ranging from nineteenth-century botanical watercolors to theater stage drawings—for open reuse.",
                "sourceName": "BBC News",
                "sourceUrl": "https://www.bbc.com/news/world",
            },
        ],
        [
            {
                "headline": "Joint Optical & Radio Observatories Track Newly Discovered Temperate Exoplanets",
                "detail": "Telescopes in Chile, the Canary Islands, and Australia synchronized transit spectroscopy runs to measure atmospheric water vapor and carbon signatures on nearby rocky worlds.",
                "sourceName": "BBC News",
                "sourceUrl": "https://www.bbc.com/news/world",
            },
            {
                "headline": "Mediterranean Cities Scale Shade Corridors & Pale Pavement Coatings for Heat Resilience",
                "detail": "Municipal planners from Seville to Athens are combining native street trees with reflective mineral road coatings that lower afternoon neighborhood temperatures.",
                "sourceName": "BBC News",
                "sourceUrl": "https://www.bbc.com/news/world",
            },
            {
                "headline": "Cross-National Grid Interconnectors Balance Offshore Wind With Hydro Storage",
                "detail": "Subsea high-voltage cables linking North Sea wind arrays to pumped mountain reservoirs help smooth evening demand peaks across multiple electrical grids.",
                "sourceName": "BBC News",
                "sourceUrl": "https://www.bbc.com/news/world",
            },
        ],
    ],
    "tech": [
        [
            {
                "headline": "Local-First Software & SQLite/CRDT Architectures Gain Everyday Production Adoption",
                "detail": "Developers are shifting note-taking, design, and inbox tools toward offline-first sync engines stored in local SQLite or IndexedDB files for instant responsiveness.",
                "sourceName": "BBC Technology",
                "sourceUrl": "https://www.bbc.com/news/technology",
            },
            {
                "headline": "Browser Engines Standardize WebGPU Compute Shaders & CSS Anchor Positioning",
                "detail": "New cross-browser web standards allow rich client-side graphics, local inference, and popover layouts natively without heavyweight third-party JavaScript bundles.",
                "sourceName": "BBC Technology",
                "sourceUrl": "https://www.bbc.com/news/technology",
            },
            {
                "headline": "RISC-V Open Silicon Moves Into Quiet Home Servers & Embedded Lab Kits",
                "detail": "Low-wattage fanless development boards built around the open RISC-V instruction set are making self-hosted storage and university architecture labs more affordable.",
                "sourceName": "BBC Technology",
                "sourceUrl": "https://www.bbc.com/news/technology",
            },
        ],
        [
            {
                "headline": "Closed-Loop Lithium & Graphite Recycling Scales Commercial Cell Recovery",
                "detail": "Clean-tech refiners are adopting hydrometallurgical recovery that reclaims battery-grade nickel, cobalt, and lithium at lower furnace temperatures.",
                "sourceName": "BBC Technology",
                "sourceUrl": "https://www.bbc.com/news/technology",
            },
            {
                "headline": "Independent Publishers Return to Plain-Text Feeds, Static Sites & RSS Readers",
                "detail": "Minimalist writers and engineers are pairing clean static pages with chronological RSS and plain-text archives to avoid algorithmic feed churn.",
                "sourceName": "BBC Technology",
                "sourceUrl": "https://www.bbc.com/news/technology",
            },
            {
                "headline": "Passkey & Hardware-Bound Cryptography Replace SMS One-Time Codes Across Web Apps",
                "detail": "Wider operating-system support for synced WebAuthn passkeys helps reduce phishing account takeovers while simplifying everyday cross-device login.",
                "sourceName": "BBC Technology",
                "sourceUrl": "https://www.bbc.com/news/technology",
            },
        ],
    ],
    "ai": [
        [
            {
                "headline": "Compact Open-Weight Reasoning Models Run Efficiently on Laptop-Class GPUs",
                "detail": "Advances in quantization, speculative decoding, and curated synthetic training sets allow 7B-to-14B parameter models to handle coding and summarization locally.",
                "sourceName": "TechCrunch",
                "sourceUrl": "https://techcrunch.com/category/artificial-intelligence/",
            },
            {
                "headline": "Indic & Tamil Tokenizer Benchmarks Cut Character Fragmentation & Inference Cost",
                "detail": "New multilingual language designs read Tamil syllables cleanly, improving comprehension accuracy and response speed for regional readers.",
                "sourceName": "TechCrunch",
                "sourceUrl": "https://techcrunch.com/category/artificial-intelligence/",
            },
            {
                "headline": "Structured Tool-Use & Verifiable Grounding Replace Unchecked Free-Form Answers",
                "detail": "Engineering teams increasingly wrap language models with strict schema validation, live retrieval grounding, and abstention checks when evidence is missing.",
                "sourceName": "TechCrunch",
                "sourceUrl": "https://techcrunch.com/category/artificial-intelligence/",
            },
        ],
        [
            {
                "headline": "Low-Latency On-Device Speech Synthesis Improves Screen Readers & Audio Editions",
                "detail": "Lightweight neural voice models running offline generate natural prosody under 80 milliseconds, aiding screen readers and multilingual document narration.",
                "sourceName": "TechCrunch",
                "sourceUrl": "https://techcrunch.com/category/artificial-intelligence/",
            },
            {
                "headline": "Test-Time Verification Loops Catch Arithmetic & Code Bugs Before Output Delivery",
                "detail": "Rather than scaling weights alone, labs pair draft generators with automated sandbox execution and rubric checkers to solve multi-step engineering tasks.",
                "sourceName": "TechCrunch",
                "sourceUrl": "https://techcrunch.com/category/artificial-intelligence/",
            },
            {
                "headline": "Materials Models Accelerate Non-Toxic Solid-State Battery Electrolyte Screening",
                "detail": "Graph neural networks trained on crystal-structure simulations let chemists narrow thousands of electrolyte candidates down to a handful for synthesis.",
                "sourceName": "TechCrunch",
                "sourceUrl": "https://techcrunch.com/category/artificial-intelligence/",
            },
        ],
    ],
    "onThisDay": [
        [
            {"year": "1941", "detail": "In naval and global history, sudden aerial strikes across the Pacific transformed regional conflicts into a truly global wartime alliance and accelerated radar and long-range aviation engineering."},
            {"year": "1972", "detail": "Apollo 17 launched from Kennedy Space Center as the final crewed lunar mission, carrying geologist Harrison Schmitt and capturing the iconic 'Blue Marble' photograph of a fully illuminated Earth."},
            {"year": "1995", "detail": "NASA's Galileo spacecraft entered orbit around Jupiter after a six-year journey, releasing an atmospheric probe and spending eight years studying Europa, Io, and the giant magnetosphere."},
        ],
        [
            {"year": "1787", "detail": "Early constitutional ratification debates concluded their first milestone as printed broadsheets distributed full legislative drafts to towns across the Atlantic seaboard."},
            {"year": "1889", "detail": "Early telegraph time-ball stations along Indian Ocean and Atlantic ports unified maritime noon signals, letting navigators calibrate shipboard chronometers to the second."},
            {"year": "1953", "detail": "Precision quartz frequency standards began replacing mechanical pendulum clocks in national metrology labs, paving the way for modern atomic timekeeping and satellite navigation."},
        ],
    ],
    "articleOfTheDay": [
        {
            "title": "Listening to Rain in Classical Tamil Akam & Puram Poetics",
            "subtitle": "Deep Read · Sangam Ecology & Literature",
            "paragraphs": [
                "Nearly two thousand years before modern environmental psychology named the link between landscape and mood, classical Tamil poets organized their entire emotional vocabulary around five ecological zones known as the Ainthinai. Rather than abstractly naming grief, anticipation, patience, or union, a Sangam verse simply describes the mountain mist of Kurinji, the rain-drenched pasture of Mullai, the fertile riverbank of Marutham, the salt-wind shore of Neithal, or the parched summer scrub of Palai.",
                "Because every flower, bird, drumbeat, and time of day carried shared symbolic meaning, poets could say astonishingly much in just four or five lines. When jasmine buds open at dusk under light drizzle in Mullai poetry, every reader recognizes patient constancy—someone waiting faithfully for a traveler’s promised return before the heavy monsoon cuts off mountain passes. Geography stops behaving like passive scenery and becomes a grammatical mirror of inner life.",
                "For modern readers inundated with blunt, over-explained prose, returning to Sangam poetics offers a lesson in economy and sensory trust. Notice how cleanly external weather—petrichor rising off dry red earth, a heron standing motionless in tidal mud—carries human feeling without melodrama. Attention to the exact world outside the window turns out to be one of literature’s oldest paths inward.",
            ],
            "keyTakeaway": "By mapping human emotions onto five distinct terrains, seasons, and botanical cues, Sangam poetry achieves extraordinary emotional precision in very few words.",
        },
        {
            "title": "Why Slow Notebooks & Personal Archives Outlast Algorithmic Feeds",
            "subtitle": "Deep Read · Memory, Reading & Craft",
            "paragraphs": [
                "Social timelines reward speed and novelty, yet human memory consolidates ideas through revisit and slow association. When everything you read washes past inside an endless vertical stream, brilliant passages feel urgent for thirty seconds and vanish completely by Friday. Maintaining a private commonplace book or small dated archive breaks that amnesia by giving thoughts a permanent address.",
                "Historically, writers from Montaigne and Marcus Aurelius to Tamil palm-leaf commentators kept working notebooks not to perform wisdom for strangers, but to test arguments against their own changing judgment over years. Copying out a sharp line from a novel alongside a movie quote, a local latitude, or a strange word creates unexpected cross-links months later.",
                "In software and web publishing too, small durable artifacts—plain-text chapters, clean RSS feeds, readable broadsheets with zero clutter—preserve agency over time. Instead of chasing tomorrow’s noisy platform, you quietly accumulate a searchable trail of what genuinely taught you something.",
            ],
            "keyTakeaway": "Collecting concise quotes, observations, and essays in a slow, chronological archive turns fleeting daily reading into durable long-term insight.",
        },
    ],
    "funFacts": [
        [
            {"topic": "Voyager 1 Signal Budget", "detail": "At more than twenty-four billion kilometers from Earth, Voyager 1’s radio signal takes over twenty-two hours each way and arrives at deep-space dishes with less than a billionth of a billionth of a watt of power—yet careful error-correcting codes keep telemetry intact."},
            {"topic": "Octopus RNA Editing", "detail": "Unlike mammals that rarely rewrite genetic instructions after transcription, coleoid octopuses and squids extensively recode their own RNA on the fly, letting their nervous systems adapt membrane proteins rapidly across shifting ocean temperatures."},
            {"topic": "Earthenware Honey", "detail": "Archaeologists have opened three-thousand-year-old sealed honey jars that remained unspoiled because honey naturally draws away moisture, stays mildly acidic, and produces trace natural preservatives."},
        ],
        [
            {"topic": "Unbroken Tamil Type Continuity", "detail": "Across two millennia, Tamil shifted smoothly from Brahmi rock inscriptions to Chola copper plates, wooden letterpress blocks, and modern digital type while keeping the core vowel-consonant syllabic structure readable across eras."},
            {"topic": "Botanical Berry Paradox", "detail": "In botany, a true berry develops from a single flower ovary with seeds embedded inside the flesh—making bananas, kiwis, and eggplants true berries, while strawberries and raspberries are aggregate accessory fruits whose seeds sit outside."},
            {"topic": "Trees & Cloud Seed Rain", "detail": "Coastal forests release natural volatile compounds called terpenes alongside microscopic fungal spores that serve as cloud condensation nuclei, helping humid sea breezes condense into rain droplets over hills."},
        ],
    ],
}


def generate_news_briefs(rng, date_str, use_gemini=True):
    # Fetch live inputs (RSS cached once per process; Wikimedia per issue date)
    tn_rss = _fetch_rss_items("tn", "https://www.thehindu.com/news/national/tamil-nadu/feeder/default.rss", limit=8)
    in_rss = _fetch_rss_items("india", "https://www.thehindu.com/news/national/feeder/default.rss", limit=8)
    world_rss = _fetch_rss_items("world", "https://feeds.bbci.co.uk/news/world/rss.xml", limit=8)
    tech_rss = _fetch_rss_items("tech", "https://feeds.bbci.co.uk/news/technology/rss.xml", limit=8)
    ai_rss = _fetch_rss_items("ai", "https://techcrunch.com/category/artificial-intelligence/feed/", limit=8)
    wiki = _fetch_wikipedia_featured(date_str)

    if not world_rss and wiki["news"]:
        world_rss = wiki["news"]

    api_key = (os.environ.get("GEMINI_API_KEY") or "").strip()
    if use_gemini and api_key:
        context_blob = json.dumps(
            {
                "date": date_str,
                "tamilNaduHeadlines": tn_rss[:4],
                "indiaHeadlines": in_rss[:4],
                "internationalHeadlines": (world_rss or wiki["news"])[:4],
                "techHeadlines": tech_rss[:4],
                "aiHeadlines": ai_rss[:4],
                "wikipediaOnThisDay": wiki["onthisday"][:4],
                "wikipediaFeaturedArticle": wiki["tfa"],
                "wikipediaDidYouKnow": wiki["dyk"][:3],
            },
            ensure_ascii=False,
        )
        prompt = (
            f"You are senior editor of the MOCKPOET Daily Briefing & Almanac for {date_str}.\n"
            "Using the real feed material below, produce concise, factual current-affairs briefs (1-2 clear sentences per item) AND an insightful Article of the Day, preserving verified sourceUrl and sourceName fields from the feed inputs.\n"
            "Return STRICT valid JSON only matching this exact structure (NO markdown fences):\n"
            "{\n"
            '  "tamilNadu": [{"headline": "...", "detail": "1-2 concise informative sentences", "sourceName": "...", "sourceUrl": "https://..."}, ...3 items],\n'
            '  "india": [{"headline": "...", "detail": "1-2 concise informative sentences", "sourceName": "...", "sourceUrl": "https://..."}, ...3 items],\n'
            '  "international": [{"headline": "...", "detail": "1-2 concise informative sentences", "sourceName": "...", "sourceUrl": "https://..."}, ...3 items],\n'
            '  "tech": [{"headline": "...", "detail": "1-2 concise informative sentences", "sourceName": "...", "sourceUrl": "https://..."}, ...3 items],\n'
            '  "ai": [{"headline": "...", "detail": "1-2 concise informative sentences", "sourceName": "...", "sourceUrl": "https://..."}, ...3 items],\n'
            '  "onThisDay": [{"year": "YYYY", "detail": "1-2 clear sentences explaining the event and impact"}, ...3 items],\n'
            '  "articleOfTheDay": {\n'
            '    "title": "Engaging Title",\n'
            '    "subtitle": "Deep Read · Topic",\n'
            '    "paragraphs": ["Rich paragraph 1 (3-4 sentences)", "Rich paragraph 2 (3-4 sentences)", "Rich paragraph 3 (3-4 sentences)"],\n'
            '    "keyTakeaway": "Crisp 1-2 sentence synthesis"\n'
            "  },\n"
            '  "funFacts": [{"topic": "Short Topic", "detail": "1-2 clear sentences explaining the science/history"}, ...3 items]\n'
            "}\n"
            "IMPORTANT: Only use exact sourceUrl values provided in the live input below (never invent URLs).\n\n"
            f"LIVE SOURCE MATERIAL:\n{context_blob}"
        )
        try:
            from gist_sync_helper import generate_text_with_gemini

            raw = generate_text_with_gemini(api_key, prompt, preferred_model=GEMINI_MODEL)
            parsed = _extract_json_block(raw)
            if isinstance(parsed, dict) and parsed.get("tamilNadu") and parsed.get("articleOfTheDay"):
                feed_sources = {
                    "tamilNadu": tn_rss,
                    "india": in_rss,
                    "international": world_rss or wiki["news"],
                    "tech": tech_rss,
                    "ai": ai_rss,
                }
                clean = {}
                for list_key in ("tamilNadu", "india", "international", "tech", "ai"):
                    rows = parsed.get(list_key) or []
                    allowed_urls = {
                        _safe_http_url(src.get("sourceUrl")): src.get("sourceName", "")
                        for src in (feed_sources.get(list_key) or [])
                        if _safe_http_url(src.get("sourceUrl"))
                    }
                    clean[list_key] = []
                    for idx_r, it in enumerate(rows[:4]):
                        if not (isinstance(it, dict) and (it.get("headline") or it.get("detail"))):
                            continue
                        raw_u = _safe_http_url(it.get("sourceUrl"))
                        if raw_u in allowed_urls:
                            src_url = raw_u
                            src_name = _strip_links(it.get("sourceName") or allowed_urls[raw_u])
                        elif idx_r < len(feed_sources.get(list_key) or []):
                            fallback_feed = feed_sources[list_key][idx_r]
                            src_url = _safe_http_url(fallback_feed.get("sourceUrl"))
                            src_name = _strip_links(fallback_feed.get("sourceName") or "")
                        else:
                            fb_item = RICH_FALLBACK_NEWS_BANK[list_key][0][0]
                            src_url = _safe_http_url(fb_item.get("sourceUrl"))
                            src_name = fb_item.get("sourceName", "")
                        clean[list_key].append(
                            {
                                "headline": _strip_links(it.get("headline") or ""),
                                "detail": _strip_links(it.get("detail") or ""),
                                "sourceName": src_name,
                                "sourceUrl": src_url,
                            }
                        )
                clean["onThisDay"] = [
                    {
                        "year": _strip_links(it.get("year") or ""),
                        "detail": _strip_links(it.get("detail") or ""),
                    }
                    for it in (parsed.get("onThisDay") or [])[:4]
                    if isinstance(it, dict) and it.get("detail")
                ]
                aotd = parsed.get("articleOfTheDay") or {}
                clean["articleOfTheDay"] = {
                    "title": _strip_links(aotd.get("title") or "Article of the Day"),
                    "subtitle": _strip_links(aotd.get("subtitle") or "Deep Read"),
                    "paragraphs": [
                        _strip_links(p)
                        for p in (aotd.get("paragraphs") or [])[:4]
                        if str(p).strip()
                    ],
                    "keyTakeaway": _strip_links(aotd.get("keyTakeaway") or ""),
                }
                clean["funFacts"] = [
                    {
                        "topic": _strip_links(it.get("topic") or "Did You Know"),
                        "detail": _strip_links(it.get("detail") or ""),
                    }
                    for it in (parsed.get("funFacts") or [])[:4]
                    if isinstance(it, dict) and it.get("detail")
                ]
                if clean["tamilNadu"] and clean["articleOfTheDay"]["paragraphs"]:
                    return clean
        except Exception as exc:
            print(f"WARNING: Gemini enriched briefing failed ({exc}); building directly from live RSS + Wikipedia + deep bank.")

    def sanitize_news_list(live_items, fallback_pools):
        if live_items and len(live_items) >= 3:
            picked = list(live_items[:3])
            # Rotate deterministically if RSS has >3 items so older days vary cleanly too
            if len(live_items) > 3:
                start = rng.randrange(0, max(1, len(live_items) - 2))
                picked = live_items[start : start + 3]
            return [
                {
                    "headline": _strip_links(x.get("headline")),
                    "detail": _strip_links(x.get("detail")),
                    "sourceName": _strip_links(x.get("sourceName") or "News Source"),
                    "sourceUrl": _safe_http_url(x.get("sourceUrl")),
                }
                for x in picked
            ]
        return [
            {
                "headline": _strip_links(x.get("headline")),
                "detail": _strip_links(x.get("detail")),
                "sourceName": _strip_links(x.get("sourceName") or "News Source"),
                "sourceUrl": _safe_http_url(x.get("sourceUrl")),
            }
            for x in rng.choice(fallback_pools)
        ]

    on_this_day = (
        wiki["onthisday"][:3]
        if len(wiki["onthisday"]) >= 2
        else rng.choice(RICH_FALLBACK_NEWS_BANK["onThisDay"])
    )
    article = wiki["tfa"] or dict(rng.choice(RICH_FALLBACK_NEWS_BANK["articleOfTheDay"]))
    fun_facts = (
        wiki["dyk"][:3]
        if len(wiki["dyk"]) >= 3
        else rng.choice(RICH_FALLBACK_NEWS_BANK["funFacts"])
    )

    return {
        "tamilNadu": sanitize_news_list(tn_rss, RICH_FALLBACK_NEWS_BANK["tamilNadu"]),
        "india": sanitize_news_list(in_rss, RICH_FALLBACK_NEWS_BANK["india"]),
        "international": sanitize_news_list(world_rss, RICH_FALLBACK_NEWS_BANK["international"]),
        "tech": sanitize_news_list(tech_rss, RICH_FALLBACK_NEWS_BANK["tech"]),
        "ai": sanitize_news_list(ai_rss, RICH_FALLBACK_NEWS_BANK["ai"]),
        "onThisDay": [
            {"year": _strip_links(x.get("year")), "detail": _strip_links(x.get("detail"))}
            for x in on_this_day
        ],
        "articleOfTheDay": {
            "title": _strip_links(article.get("title")),
            "subtitle": _strip_links(article.get("subtitle") or "Deep Read"),
            "paragraphs": [_strip_links(p) for p in (article.get("paragraphs") or [])],
            "keyTakeaway": _strip_links(article.get("keyTakeaway") or ""),
        },
        "funFacts": [
            {"topic": _strip_links(x.get("topic")), "detail": _strip_links(x.get("detail"))}
            for x in fun_facts
        ],
    }


WORD_SEARCH_THEME_BANK = [
    ["KURAL", "MONSOON", "LANTERN", "CHENNAI", "POETRY", "ARCHIVE", "RIVER", "INKWELL", "SONNET", "TAMIL"],
    ["SOLSTICE", "HARBOR", "CHAPTER", "MADRAS", "STARLIGHT", "MARGIN", "LETTER", "GARDEN", "VERSE", "INDIA"],
    ["CAUVERY", "PALIMPSEST", "BANYAN", "PRINTER", "TIMBER", "CANVAS", "FOLIO", "PROSE", "DUSK", "MYLAPORE"],
    ["ANDHI", "NEITHAL", "VOYAGER", "QUARTZ", "CHRONICLE", "BELLS", "COURTYARD", "SAARAL", "PAPER", "READER"],
    ["TYPEFACE", "HORIZON", "COMPASS", "RAIN", "ESSAY", "BALLAD", "THENDRAL", "TEMPLE", "STAGE", "INK"],
]


WORD_SEARCH_DIRECTIONS = [
    (0, 1),   # right
    (1, 0),   # down
    (1, 1),   # down-right
    (-1, 1),  # up-right
    (0, -1),  # left
    (-1, 0),  # up
    (1, -1),  # down-left
    (-1, -1), # up-left
]

WORD_SEARCH_LETTER_POOL = "EEEEEEEEEEEEAAAAAAAARRRRRRTTTTTTIIIIIIOOOOOONNNNNNSSSSSSLLLLCCCUUDDMPGHBYFVWKZXJQ"


def _ws_imul32(a, b):
    return ((a & 0xFFFFFFFF) * (b & 0xFFFFFFFF)) & 0xFFFFFFFF


def _make_ws_rng(seed_str):
    h = 2166136261
    for ch in str(seed_str):
        h ^= ord(ch)
        h = _ws_imul32(h, 16777619)

    def next_float():
        nonlocal h
        h = (h + 0x6D2B79F5) & 0xFFFFFFFF
        t = _ws_imul32(h ^ (h >> 15), 1 | h)
        t = (t ^ ((t + _ws_imul32(t ^ (t >> 7), 61 | t)) & 0xFFFFFFFF)) & 0xFFFFFFFF
        return ((t ^ (t >> 14)) & 0xFFFFFFFF) / 4294967296.0

    return next_float


def _can_place_ws_word(grid, word, row, col, dr, dc):
    size = len(grid)
    end_r = row + dr * (len(word) - 1)
    end_c = col + dc * (len(word) - 1)
    if end_r < 0 or end_r >= size or end_c < 0 or end_c >= size:
        return False
    for idx, ch in enumerate(word):
        cur = grid[row + dr * idx][col + dc * idx]
        if cur != "" and cur != ch:
            return False
    return True


def build_word_search_puzzle(date_str, raw_words, grid_size=12, difficulty="standard"):
    is_hard = str(difficulty or "").lower() == "hard"
    max_words = 12 if is_hard else 10
    min_diag_ratio = 0.58 if is_hard else 0.40

    seen = set()
    words = []
    for item in raw_words or []:
        clean = re.sub(r"[^A-Za-z]", "", str(item or "")).upper()
        if 3 <= len(clean) <= grid_size and clean not in seen:
            seen.add(clean)
            words.append(clean)
        if len(words) >= max_words:
            break

    seed_suffix = f"-hard-{grid_size}" if is_hard else ""
    rng_fn = _make_ws_rng(f"mockpoet-ws-{date_str}{seed_suffix}-{','.join(words)}")
    grid = [["" for _ in range(grid_size)] for _ in range(grid_size)]
    placed_words = set()

    diag_dirs = [(1, 1), (-1, 1), (1, -1), (-1, -1)]
    weighted_dirs = (
        [*diag_dirs, (-1, -1), (1, -1), (0, -1), (-1, 0), (0, 1), (1, 0)]
        if is_hard
        else [*diag_dirs, (1, 1), (-1, 1), (0, 1), (1, 0), (0, -1), (-1, 0)]
    )

    sorted_words = sorted(words, key=len, reverse=True)
    target_diags = max(1 if len(sorted_words) >= 2 else 0, int(-(-len(sorted_words) * min_diag_ratio // 1)))
    diag_placed = 0

    for idx_w, word in enumerate(sorted_words):
        placed = False
        remaining = len(sorted_words) - idx_w
        must_diag = diag_placed < target_diags and (remaining <= (target_diags - diag_placed) or idx_w % 2 == 0)

        if must_diag:
            for _ in range(280):
                dr, dc = diag_dirs[int(rng_fn() * len(diag_dirs))]
                row = int(rng_fn() * grid_size)
                col = int(rng_fn() * grid_size)
                if _can_place_ws_word(grid, word, row, col, dr, dc):
                    for idx, ch in enumerate(word):
                        grid[row + dr * idx][col + dc * idx] = ch
                    placed_words.add(word)
                    diag_placed += 1
                    placed = True
                    break
            if not placed:
                for r in range(grid_size):
                    if placed:
                        break
                    for c in range(grid_size):
                        if placed:
                            break
                        for dr, dc in diag_dirs:
                            if _can_place_ws_word(grid, word, r, c, dr, dc):
                                for idx, ch in enumerate(word):
                                    grid[r + dr * idx][c + dc * idx] = ch
                                placed_words.add(word)
                                diag_placed += 1
                                placed = True
                                break

        if not placed:
            for _ in range(240):
                dr, dc = weighted_dirs[int(rng_fn() * len(weighted_dirs))]
                row = int(rng_fn() * grid_size)
                col = int(rng_fn() * grid_size)
                if _can_place_ws_word(grid, word, row, col, dr, dc):
                    for idx, ch in enumerate(word):
                        grid[row + dr * idx][col + dc * idx] = ch
                    placed_words.add(word)
                    if dr != 0 and dc != 0:
                        diag_placed += 1
                    placed = True
                    break

        if not placed:
            for r in range(grid_size):
                if placed:
                    break
                for c in range(grid_size):
                    if placed:
                        break
                    for dr, dc in WORD_SEARCH_DIRECTIONS:
                        if _can_place_ws_word(grid, word, r, c, dr, dc):
                            for idx, ch in enumerate(word):
                                grid[r + dr * idx][c + dc * idx] = ch
                            placed_words.add(word)
                            if dr != 0 and dc != 0:
                                diag_placed += 1
                            placed = True
                            break

    filler_pool = (
        WORD_SEARCH_LETTER_POOL + "".join(words) * 2
        if is_hard and words
        else WORD_SEARCH_LETTER_POOL
    )
    for r in range(grid_size):
        for c in range(grid_size):
            if grid[r][c] == "":
                grid[r][c] = filler_pool[int(rng_fn() * len(filler_pool))]

    return {
        "size": grid_size,
        "difficulty": "hard" if is_hard else "standard",
        "grid": grid,
        "words": [w for w in words if w in placed_words],
    }


def build_daily_word_search_spec(date_str, words_obj, rng):
    eng_word = re.sub(r"[^A-Za-z]", "", ((words_obj or {}).get("english") or {}).get("word") or "").upper()
    tam_translit = re.sub(r"[^A-Za-z]", "", ((words_obj or {}).get("tamil") or {}).get("transliteration") or "").upper()
    bank = list(rng.choice(WORD_SEARCH_THEME_BANK))
    picked = []
    seen = set()

    for candidate in [eng_word, tam_translit, *bank]:
        w = str(candidate or "").upper()
        if 3 <= len(w) <= 11 and w not in seen:
            seen.add(w)
            picked.append(w)
        if len(picked) >= 8:
            break

    return {
        "date": date_str,
        "theme": f"{eng_word or 'Daily'} & Literary Dispatch",
        "words": picked,
    }


BAYER_4X4 = [
    [0, 8, 2, 10],
    [12, 4, 14, 6],
    [3, 11, 1, 9],
    [15, 7, 13, 5],
]

BITMAP_MOTIFS = [
    {
        "sceneKey": "bayer_book",
        "sceneLabel": "Open Folio & Ribbon",
        "category": "Reading Room",
        "titles": [
            "Open Folio & Swaying Bookmark",
            "Margin Notes Under Desk Lamp",
            "First Edition in Still Air",
            "Uncut Pages at Midnight",
        ],
        "captions": [
            "Two curved signatures settling open while a woven bookmark keeps the reader's place.",
            "Animated ink leaf study paired with serialized fiction and bilingual notebooks.",
        ],
        "collectionKey": "paper_lantern",
        "collectionTitle": "The Paper Lantern",
    },
    {
        "sceneKey": "bayer_aperture",
        "sceneLabel": "Cinema Aperture",
        "category": "Cinema & Sight",
        "titles": [
            "Watching Aperture Study",
            "Projector Iris in Rain",
            "Second-Act Frame Focus",
            "Nocturne Lens & Blink",
        ],
        "captions": [
            "Tracking iris radiating concentric optical waves inside a crisp monochrome frame.",
            "Monochrome optical study drawn in crisp ink squares and gentle motion.",
        ],
        "collectionKey": "clockmakers_alibi",
        "collectionTitle": "The Clockmaker's Alibi",
    },
    {
        "sceneKey": "bayer_lantern",
        "sceneLabel": "Monsoon Lantern",
        "category": "Coastal Verse",
        "titles": [
            "Harbour Paper Lantern",
            "Veranda Wind & Warm Glow",
            "Tidewall Lantern Sway",
            "Dusk Above Mylapore Steps",
        ],
        "captions": [
            "Ribbed paper lantern swinging gently in evening sea breeze above coastal stone.",
            "Paired with short stories and coastal verse written along the Bay of Bengal.",
        ],
        "collectionKey": "salt_and_amber",
        "collectionTitle": "Salt & Amber",
    },
    {
        "sceneKey": "bayer_broadcast",
        "sceneLabel": "Twin Reel Broadcast",
        "category": "Audio & Verse",
        "titles": [
            "Evening Wireless Dispatch",
            "Shortwave Tamil Verse",
            "Signal Over Pulicat",
            "Station Midnight Relay",
        ],
        "captions": [
            "Dual monitor enclosures emitting pulsing carrier arcs across twilight air.",
            "Composed as a visual companion to Stray Ink and daily radio dispatches.",
        ],
        "collectionKey": "tamil_poetry",
        "collectionTitle": "காற்றில் கலந்த கவிதை (Tamil Poetry)",
    },
    {
        "sceneKey": "bayer_telemetry",
        "sceneLabel": "Acoustic Sound Meter",
        "category": "Field Notes",
        "titles": [
            "Six-Band Rain Spectrum",
            "Quiet Room Sound Study",
            "Late-Night Ink Meter",
            "Cadence Study No. 04",
        ],
        "captions": [
            "Animated vertical bars sampling rain rhythm and sentence cadence in gentle motion.",
            "Drawn with fine crosshairs, stippled dots, and solid ink blocks.",
        ],
        "collectionKey": "curious_ledger",
        "collectionTitle": "The Curious Ledger",
    },
    {
        "sceneKey": "bayer_lighthouse",
        "sceneLabel": "Harbour Beacon",
        "category": "Coastal Verse",
        "titles": [
            "Point Calimere Beam",
            "Salt Wind & Moving Tide",
            "Fog-Bound Breakwater Light",
            "Shoal Marker at 02:00",
        ],
        "captions": [
            "Rotating maritime searchlight sweeping across sinusoidal ocean swells.",
            "Companion plate to maritime tales and nocturnal coastal diaries.",
        ],
        "collectionKey": "indifferent_shore",
        "collectionTitle": "The Indifferent Shore",
    },
    {
        "sceneKey": "bayer_typewriter",
        "sceneLabel": "Mechanical Typewriter",
        "category": "Print Craft",
        "titles": [
            "Fresh Galley on Platen",
            "Midnight Keys & Margin",
            "Draft No. 12 In Progress",
            "Manual Carriage Return",
        ],
        "captions": [
            "Twelve round mechanical keys tapping beneath a rising freshly typed folio sheet.",
            "Salute to independent lead type, plain text, and daily broadsheet dispatch craft.",
        ],
        "collectionKey": "sun_also_rises_again",
        "collectionTitle": "The Sun Also Rises Again",
    },
    {
        "sceneKey": "bayer_monolith",
        "sceneLabel": "Viewfinder Monolith",
        "category": "Architecture",
        "titles": [
            "Cropped Granite Monolith",
            "Orbital Corner Marks",
            "Courtyard Stone Pillar",
            "Concrete Shadow Study",
        ],
        "captions": [
            "Framed within four typographic crop brackets while orbital index markers circle steadily.",
            "Honors architectural concrete proportions rendered in crisp monochrome ink.",
        ],
        "collectionKey": "monsoon_street",
        "collectionTitle": "Glass Houses on Monsoon Street",
    },
    {
        "sceneKey": "bayer_clockwork",
        "sceneLabel": "Railway Chronometer",
        "category": "Time & Mystery",
        "titles": [
            "Platform Clock & Pendulum",
            "Alibi Measured in Seconds",
            "Brass Pocket Movement",
            "Fog-Bound Station Dial",
        ],
        "captions": [
            "Dual watch hands sweeping across a beveled face above a ticking pendulum arc.",
            "Tied to chamber mysteries and serialized drama in the mockpoet catalog.",
        ],
        "collectionKey": "clockmakers_alibi",
        "collectionTitle": "The Clockmaker's Alibi",
    },
    {
        "sceneKey": "bayer_astrolabe",
        "sceneLabel": "Orbital Astrolabe",
        "category": "Science & Sky",
        "titles": [
            "Meridian Sighting Ring",
            "Solstice Transit Dial",
            "Southern Sky Astrolabe",
            "Deep-Space Bearing Plate",
        ],
        "captions": [
            "Counter-rotating sighting rings charting planetary transit and meridian angles.",
            "Connects celestial observations with daily Almanac and Pocket Wisdom notes.",
        ],
        "collectionKey": "pocket_wisdom",
        "collectionTitle": "Pocket Wisdom & Kurals",
    },
]


def _fnv1a_seed(seed_text):
    h = 2166136261
    for ch in str(seed_text):
        h ^= ord(ch)
        h = (h * 16777619) & 0xFFFFFFFF
    return h % 10000


def build_daily_bitmap_spec(date_str, issue_number=1):
    from datetime import datetime as _dt

    epoch = _dt.strptime("2026-11-08", "%Y-%m-%d").date()
    try:
        cur = _dt.strptime(str(date_str)[:10], "%Y-%m-%d").date()
        computed = max(1, (cur - epoch).days + 1)
    except Exception:
        computed = int(issue_number or 1)
    plate_num = int(issue_number or computed)

    motif_idx = (plate_num - 1) % len(BITMAP_MOTIFS)
    cycle = (plate_num - 1) // len(BITMAP_MOTIFS)
    motif = BITMAP_MOTIFS[motif_idx]

    return {
        "plateNumber": plate_num,
        "date": str(date_str)[:10],
        "sceneKey": motif["sceneKey"],
        "sceneLabel": motif["sceneLabel"],
        "category": motif["category"],
        "title": motif["titles"][cycle % len(motif["titles"])],
        "caption": motif["captions"][cycle % len(motif["captions"])],
        "collectionKey": motif["collectionKey"],
        "collectionTitle": motif["collectionTitle"],
        "seed": _fnv1a_seed(f"bitmap-{date_str}-{plate_num}"),
    }


def compute_bayer_bitmap_matrix(scene_key="bayer_book", seed=0, cols=44, rows=26):
    import math as _math

    matrix = []
    for r in range(rows):
        row_bits = []
        ny = (r / (rows - 1)) * 2.0 - 1.0  # -1..1
        for c in range(cols):
            nx = (c / (cols - 1)) * 2.0 - 1.0  # -1..1
            shade = 0.08 * (1.0 - abs(nx * 0.4))

            if scene_key == "bayer_book":
                # Open two-page curved folio + hanging ribbon
                in_left = -0.78 <= nx <= -0.04 and abs(ny) <= (0.58 - 0.14 * abs(nx + 0.4))
                in_right = 0.04 <= nx <= 0.78 and abs(ny) <= (0.58 - 0.14 * abs(nx - 0.4))
                is_ribbon = abs(nx - 0.08) <= 0.055 and -0.45 <= ny <= 0.78
                if is_ribbon:
                    shade = 0.92
                elif in_left or in_right:
                    band = ((r + (seed % 3)) % 4 == 0) and abs(nx) < 0.65 and abs(ny) < 0.4
                    shade = 0.25 if band else 0.78 - 0.25 * abs(ny)
            elif scene_key == "bayer_aperture":
                dist = _math.hypot(nx * 1.15, ny)
                if dist < 0.22:
                    shade = 0.96
                elif dist < 0.56:
                    shade = 0.48 + 0.28 * _math.cos(dist * 9.0)
                elif abs(dist - 0.72) < 0.06 or abs(dist - 0.9) < 0.04:
                    shade = 0.85
            elif scene_key == "bayer_lantern":
                dist = _math.hypot(nx * 1.35, ny * 1.05)
                if dist < 0.62:
                    rib = abs(_math.sin(ny * 8.5))
                    shade = 0.45 + 0.45 * rib
                elif abs(nx) < 0.06 and ny < -0.58:
                    shade = 0.9
                elif abs(nx) < 0.04 and ny > 0.58:
                    shade = 0.88
            elif scene_key == "bayer_broadcast":
                in_box = (0.28 <= abs(nx) <= 0.78) and (-0.28 <= ny <= 0.48)
                arc_dist = _math.hypot(nx, ny + 0.35)
                if in_box:
                    inner = (0.36 <= abs(nx) <= 0.68) and (-0.15 <= ny <= 0.12)
                    shade = 0.22 if inner else 0.86
                elif ny < -0.25 and abs((arc_dist * 10.0) % 2.4 - 1.2) < 0.28:
                    shade = 0.9
            elif scene_key == "bayer_telemetry":
                in_crt = (-0.74 <= nx <= 0.74) and (-0.64 <= ny <= 0.44)
                if in_crt:
                    inner = (-0.62 <= nx <= 0.62) and (-0.5 <= ny <= 0.28)
                    if inner:
                        col_idx = int((nx + 0.62) / 0.21)
                        bar_h = 0.15 + 0.45 * abs(_math.sin(col_idx * 1.15 + seed * 0.1))
                        shade = 0.92 if ny > (0.26 - bar_h) else 0.14
                    else:
                        shade = 0.84
                elif abs(nx) < 0.26 and 0.44 < ny <= 0.74:
                    shade = 0.85
            elif scene_key == "bayer_lighthouse":
                tower = abs(nx) <= (0.11 + (ny + 0.5) * 0.08) and -0.45 <= ny <= 0.55
                beam = ny < -0.25 and nx > 0.05 and abs(ny + 0.45 + (nx - 0.1) * 0.35) < 0.22
                wave = ny > 0.52 and _math.sin(nx * 9.0 + seed) > 0.1
                if tower:
                    shade = 0.94 if (r % 3 != 0) else 0.35
                elif beam:
                    shade = 0.55
                elif wave:
                    shade = 0.82
            elif scene_key == "bayer_typewriter":
                paper = abs(nx) <= 0.46 and -0.82 <= ny <= -0.05
                chassis = abs(nx) <= 0.76 and -0.04 <= ny <= 0.72
                if paper:
                    shade = 0.2 if (r % 3 == 0 and abs(nx) < 0.34) else 0.55
                elif chassis:
                    key_grid = ny > 0.25 and ((c + r) % 2 == 0)
                    shade = 0.32 if key_grid else 0.88
            elif scene_key == "bayer_monolith":
                pillar = abs(nx) <= 0.3 and -0.78 <= ny <= 0.72
                crop = (abs(nx) > 0.62 and abs(ny) > 0.62) and (abs(nx) < 0.84 and abs(ny) < 0.84)
                if pillar:
                    shade = 0.25 if (-0.18 <= nx <= -0.05 and -0.58 <= ny <= 0.38) else 0.88 - 0.25 * nx
                elif crop:
                    shade = 0.92
            elif scene_key == "bayer_clockwork":
                dial = _math.hypot(nx * 1.1, ny + 0.12)
                if dial < 0.58:
                    ring = dial > 0.48
                    hand1 = abs(ny + 0.12) < 0.05 and 0 <= nx < 0.36
                    hand2 = abs(nx) < 0.05 and -0.42 <= ny <= -0.08
                    shade = 0.95 if (ring or hand1 or hand2) else 0.2
                elif abs(nx - 0.12 * _math.sin(seed)) < 0.06 and 0.46 < ny < 0.82:
                    shade = 0.9
            else:  # bayer_astrolabe
                dist = _math.hypot(nx * 1.15, ny)
                if abs(dist - 0.78) < 0.07 or abs(dist - 0.46) < 0.06:
                    shade = 0.92
                elif dist < 0.14 or abs(nx) < 0.035 or abs(ny) < 0.045:
                    shade = 0.88

            threshold = (BAYER_4X4[r & 3][c & 3] + 0.5) / 16.0
            row_bits.append(1 if shade > threshold else 0)
        matrix.append(row_bits)
    return matrix


def render_bayer_bitmap_email_html(bitmap_spec, site_url="https://pappater.github.io/mockpoet/"):
    base_url = str(site_url or "https://pappater.github.io/mockpoet/").rstrip("/")
    date_str = str((bitmap_spec or {}).get("date") or "")
    scene_key = (bitmap_spec or {}).get("sceneKey") or "bayer_book"
    seed = int((bitmap_spec or {}).get("seed") or 0)
    plate_num = int((bitmap_spec or {}).get("plateNumber") or 1)
    title = html_escape_safe((bitmap_spec or {}).get("title") or "Daily Illustration")
    caption = html_escape_safe((bitmap_spec or {}).get("caption") or "")
    scene_label = html_escape_safe((bitmap_spec or {}).get("sceneLabel") or "Ink Study")
    bitmap_url = f"{base_url}/bitmaps/{date_str}" if date_str else f"{base_url}/bitmaps"

    cols, rows = 36, 20
    matrix = compute_bayer_bitmap_matrix(scene_key=scene_key, seed=seed, cols=cols, rows=rows)
    spacer = '<tr style="height:0;line-height:0;font-size:0;">' + ('<td width="7"></td>' * cols) + "</tr>"
    rows_html = [spacer]
    for row in matrix:
        cells = []
        idx = 0
        while idx < cols:
            bit = row[idx]
            run_len = 1
            while idx + run_len < cols and row[idx + run_len] == bit:
                run_len += 1
            bg = "#0E0E0E" if bit else "#F4F4F0"
            span_attr = f' colspan="{run_len}"' if run_len > 1 else ""
            cells.append(f'<td{span_attr} bgcolor="{bg}"></td>')
            idx += run_len
        rows_html.append('<tr height="7">' + "".join(cells) + "</tr>")

    table_mosaic = (
        f'<table role="presentation" cellpadding="0" cellspacing="0" width="{cols * 7}" '
        'style="border-collapse:collapse;border:1px solid #141414;margin:0 auto;background:#F4F4F0;table-layout:fixed;">'
        + "".join(rows_html)
        + "</table>"
    )

    return (
        '<tr><td style="padding:0;border-bottom:1px solid #141414;background:#FAFAF7;">'
        '<table role="presentation" cellpadding="0" cellspacing="0" width="100%"><tr>'
        '<td width="54%" valign="middle" style="padding:16px;border-right:1px solid #141414;background:#F4F4F0;text-align:center;">'
        f'<p style="margin:0 0 10px;font-family:\'IBM Plex Mono\',Consolas,monospace;font-size:10px;font-weight:600;letter-spacing:0.1em;text-transform:uppercase;color:#70706B;">'
        f'PLATE #{plate_num:02d} &middot; {date_str} &middot; {scene_label}</p>'
        f'{table_mosaic}</td>'
        '<td width="46%" valign="top" style="padding:20px 22px;background:#FAFAF7;">'
        '<p style="margin:0 0 6px;font-family:\'IBM Plex Mono\',Consolas,monospace;font-size:10px;font-weight:600;letter-spacing:0.12em;text-transform:uppercase;color:#70706B;">DAILY ILLUSTRATION</p>'
        f'<p style="margin:0 0 8px;font-family:\'Archivo\',-apple-system,BlinkMacSystemFont,sans-serif;font-size:18px;font-weight:700;line-height:1.18;letter-spacing:-0.02em;color:#0E0E0E;">{title}</p>'
        f'<p style="margin:0 0 16px;font-family:Georgia,\'Times New Roman\',serif;font-size:13.5px;line-height:1.58;color:#4D4D49;">{caption}</p>'
        f'<p style="margin:0;"><a href="{bitmap_url}" style="font-family:\'IBM Plex Mono\',Consolas,monospace;font-size:11px;font-weight:600;letter-spacing:0.06em;text-transform:uppercase;color:#0E0E0E;text-decoration:underline;">View animated illustration &rarr;</a></p>'
        '</td></tr></table></td></tr>'
    )


def html_escape_safe(value):
    import html as _html

    return _html.escape(str(value or ""))


POCKET_NOTES = [
    {"id": "pn_01", "roman": "I", "category": "Craft", "title": "The Quiet Desk", "text": "Every unwritten page waits with infinite patience until the tea cools and a single honest sentence asks to be kept.", "reflection": "Keep the morning desktop clear of three extra tabs; one notebook line carried through the day outlasts ten skimmed feeds.", "relatedKey": "unedited_hour", "relatedLabel": "The Unedited Hour"},
    {"id": "pn_02", "roman": "II", "category": "Margin Note", "title": "Between Drafts", "text": "Some stories are built to cross oceans; others exist only to light a stranger’s lantern for four quiet minutes.", "reflection": "Do not dismiss a brief paragraph for lacking epic scale—small domestic scenes are often where memory anchors itself.", "relatedKey": "paper_lantern", "relatedLabel": "The Paper Lantern"},
    {"id": "pn_03", "roman": "III", "category": "Observation", "title": "After the Monsoon", "text": "In the hush after midnight, ordinary furniture remembers every conversation the house pretended to forget.", "reflection": "Listen to how a room changes sound once rain stops tapping the tin roof; texture lives in the pause after motion.", "relatedKey": "salt_and_amber", "relatedLabel": "Salt & Amber"},
    {"id": "pn_04", "roman": "IV", "category": "Solitude", "title": "Ink & Shadow", "text": "To write softly is not to whisper—it is to let the reader hear their own footsteps on the wooden floor of the prose.", "reflection": "Cut the loudest adjective in your final draft and let one concrete verb carry the weight instead.", "relatedKey": "curious_ledger", "relatedLabel": "The Curious Ledger"},
    {"id": "pn_05", "roman": "V", "category": "Passage", "title": "Station Bench", "text": "We carry folded islands inside coat pockets: half-remembered Tamil verses, train tickets, and names that still taste like rain.", "reflection": "A train delayed by twelve minutes is not wasted time if you notice the vendor arranging brass tumblers in the morning sun.", "relatedKey": "tamil_poetry", "relatedLabel": "Tamil Poetry"},
    {"id": "pn_06", "roman": "VI", "category": "Practice", "title": "First Light", "text": "Not every mystery wants solving; the finest chapters leave a half-open window where the morning breeze can enter tomorrow.", "reflection": "Leave tomorrow’s first sentence half-finished tonight so your hand knows where to begin before coffee.", "relatedKey": "morning_editorial", "relatedLabel": "The Morning Editorial"},
    {"id": "pn_07", "roman": "VII", "category": "Syntax", "title": "White Space", "text": "A paragraph is an architectural room: margins are the walls, punctuation the latch, and clarity the uncluttered floor.", "reflection": "Read your work at half speed aloud; wherever your breath stumbles, the reader’s eye was already squinting.", "relatedKey": "everyday_manual", "relatedLabel": "The Everyday Manual"},
    {"id": "pn_08", "roman": "VIII", "category": "Ephemera", "title": "Courtyard Pond", "text": "If you stopped to knock at this hidden courtyard, may your next quiet hour be unhurried and full of good ink.", "reflection": "Slow attention is its own quiet luxury—notice one ordinary object today as if seeing it for the first time.", "relatedKey": "thinai_thuligal", "relatedLabel": "Thinai Drops"},
    {"id": "pn_09", "roman": "IX", "category": "Landscape", "title": "Tinai Rule", "text": "Classical Tamil poets did not name grief directly; they named the late-evening mullai blossom, the wet red earth, and the unlit lamp.", "reflection": "Weather and season carry emotion more faithfully than abstractions ever manage.", "relatedKey": "thinai_thuligal", "relatedLabel": "Thinai Drops"},
    {"id": "pn_10", "roman": "X", "category": "Systems", "title": "Small Tools", "text": "A well-made hinge, a sharp kitchen knife, and a plain text file share the same quiet virtue: they never demand applause while working.", "reflection": "Prefer tools you can still understand five years from now over complex setups that shine only in demos.", "relatedKey": "tech_ledger", "relatedLabel": "The Silicon Ledger"},
    {"id": "pn_11", "roman": "XI", "category": "Memory", "title": "Secondhand Book", "text": "Underlined sentences in a used paperback feel like footprints left on a misty mountain path by someone who climbed earlier that week.", "reflection": "Copy one sentence a week by hand into a pocket notebook; transcription teaches rhythm faster than reading fast.", "relatedKey": "stray_ink", "relatedLabel": "Stray Ink"},
    {"id": "pn_12", "roman": "XII", "category": "Morning", "title": "Six Fifteen Local", "text": "Before the city checks its notifications, bakers, sweepers, and signalmen have already stitched the day together in silence.", "reflection": "Step outside for ten minutes before looking at any screen and watch how the street wakes in layers.", "relatedKey": "morning_editorial", "relatedLabel": "The Morning Editorial"},
    {"id": "pn_13", "roman": "XIII", "category": "Letterpress", "title": "Lead & Rag Paper", "text": "Ink sits differently on paper that has tooth; ideas behave the same way when forced onto a single index card.", "reflection": "If an idea cannot fit legibly on one postcard, it may still be two separate ideas borrowing the same coat.", "relatedKey": "curious_ledger", "relatedLabel": "The Curious Ledger"},
    {"id": "pn_14", "roman": "XIV", "category": "Humor", "title": "Spare Chair", "text": "Seriousness is easy to fake with long words; lightness takes real structural balance, like stacking saucers on a moving bus.", "reflection": "Keep one corner of your day playful and completely unproductive—wit dries up when every hour is audited.", "relatedKey": "flying_banana", "relatedLabel": "Flying Banana"},
    {"id": "pn_15", "roman": "XV", "category": "Harbor", "title": "Low Tide Inventory", "text": "Every harbor town counts two clocks: the municipal hour on the post office wall, and the patient tug of salt water along the stone steps.", "reflection": "Separate urgent chores from seasonal work—trying to hurry a slow craft only chips the chisel.", "relatedKey": "wandering_minstrel", "relatedLabel": "Wandering Minstrel"},
    {"id": "pn_16", "roman": "XVI", "category": "Night Watch", "title": "Blue Hour Lamp", "text": "One warm bulb over an otherwise dark table turns an ordinary kitchen into a reading room until midnight.", "reflection": "Protect half an hour of low light at night for long paragraphs rather than rapid headlines.", "relatedKey": "of_old_man", "relatedLabel": "Of Old Man"},
    {"id": "pn_17", "roman": "XVII", "category": "Travel", "title": "Postmark", "text": "A map tells you how fast you can arrive; a postcard tells you why someone slowed down enough to notice the bakery awning.", "reflection": "Next time you walk a familiar street, look only above the shop signs—you will see an unfamiliar city.", "relatedKey": "hydrogen_jukebox", "relatedLabel": "Hydrogen Jukebox"},
    {"id": "pn_18", "roman": "XVIII", "category": "Civics", "title": "Public Bench", "text": "The health of a neighborhood is measured not by its tallest facade, but by how many strangers sit comfortably without buying anything.", "reflection": "Notice the shaded benches, libraries, and water fountains along your route—shared spaces need quiet defenders.", "relatedKey": "morning_editorial", "relatedLabel": "The Morning Editorial"},
    {"id": "pn_19", "roman": "XIX", "category": "Repair", "title": "Brass Screw", "text": "Fixing a wobbly chair with two toothpicks and wood glue teaches more about patience than buying a flat-pack replacement.", "reflection": "Mend one small household irritation this week instead of stepping around it for another month.", "relatedKey": "everyday_manual", "relatedLabel": "The Everyday Manual"},
    {"id": "pn_20", "roman": "XX", "category": "Vocabulary", "title": "Untranslatable", "text": "Every language keeps special words for local weather—coastal humidity before thunder, or the amber light on mango leaves at four o’clock.", "reflection": "Adopt one precise word from a language you love this month and watch how it sharpens what you notice.", "relatedKey": "pocket_wisdom", "relatedLabel": "Pocket Wisdom"},
    {"id": "pn_21", "roman": "XXI", "category": "Archive", "title": "Pressed Leaf", "text": "Old notebooks are time capsules written by a younger stranger who trusted that today’s version of you would still care about rain.", "reflection": "Date every note you jot down, even two lines on a receipt—future context makes small observations priceless.", "relatedKey": "paper_lantern", "relatedLabel": "The Paper Lantern"},
    {"id": "pn_22", "roman": "XXII", "category": "Music", "title": "Radio Static", "text": "Between two clean stations lies a band of soft silver static where distant violins briefly wander through before fading out.", "reflection": "Transitions between tasks deserve three quiet breaths instead of an immediate jump to the next tab.", "relatedKey": "salt_and_amber", "relatedLabel": "Salt & Amber"},
    {"id": "pn_23", "roman": "XXIII", "category": "Silence", "title": "Library Stairs", "text": "Old stone stairs dip slightly in the center where thousands of unhurried footsteps climbed toward the same quiet shelf.", "reflection": "Repetition without panic wears the cleanest path through hard work.", "relatedKey": "curious_ledger", "relatedLabel": "The Curious Ledger"},
    {"id": "pn_24", "roman": "XXIV", "category": "Evening", "title": "Closing Shutter", "text": "When the hardware shop pulls down its corrugated shutter at dusk, the street keeps the warm smell of linseed oil for another hour.", "reflection": "Close the day deliberately—write down what actually finished rather than only what remains undone.", "relatedKey": "unedited_hour", "relatedLabel": "The Unedited Hour"},
]


def get_pocket_note_for_date(date_str=""):
    safe_date = str(date_str or "").strip() or datetime.now(timezone.utc).strftime("%Y-%m-%d")
    key = f"pocket-note:{safe_date}"
    h = 2166136261
    for ch in key:
        h ^= ord(ch)
        h = (h * 16777619) & 0xFFFFFFFF
    return dict(POCKET_NOTES[h % len(POCKET_NOTES)])


