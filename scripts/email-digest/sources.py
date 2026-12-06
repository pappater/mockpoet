#!/usr/bin/env python3
"""
Multi-source content adapters for the Pappater Daily Digest.
Pulls cleanly (with per-process caching so multi-issue generation completes in ~1s) from:
  1. Curated artwork Gist (d4a84a46d9339d63be6ce67c9f752105)
  2. Thirukkural 1,330 Gist / local dataset
  3. Gemini API for live English & Tamil Word of the Day
  4. siteurls-58c30 Firebase project (Awwwards / Website of the Day)
  5. words-movies Firebase project (Movie script lines & Book lines)
  6. mockpoet repository works + Stray Ink Gist (4 dispatches + daily quote)
  7. Global cities & coordinates (Lat/Long)
"""

import json
import os
import re
import sys
import unicodedata
import urllib.error
import urllib.request
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent.parent
DOCS_ROOT = ROOT_DIR / "docs"
SCRIPTS_DIR = Path(__file__).resolve().parent
sys.path.insert(0, str(SCRIPTS_DIR.parent))

CURATED_IMAGES_GIST_ID = os.environ.get(
    "CURATED_IMAGES_GIST_ID", "d4a84a46d9339d63be6ce67c9f752105"
)
STRAY_INK_GIST_ID = os.environ.get(
    "STRAY_INK_GIST_ID", "eee4d7cb1f5b2b0c67473ff483b9d43a"
)
THIRUKKURAL_GIST_ID = os.environ.get("THIRUKKURAL_GIST_ID", "").strip()
GEMINI_MODEL = os.environ.get("GEMINI_MODEL", "gemini-4-hydrogen")
SITE_URL = os.environ.get("SITE_URL", "https://pappater.github.io/mockpoet/")

_CACHE = {}

FALLBACK_ENGLISH_WORDS = [
    {
        "word": "PSITHURISM",
        "ipa": "/ˈsɪθ.jʊə.rɪ.zəm/",
        "partOfSpeech": "noun",
        "definition": "The sound of wind rustling through trees and dry leaves.",
        "example": "We stood in silence as evening psithurism moved across the courtyard.",
    },
    {
        "word": "APRICITY",
        "ipa": "/əˈprɪs.ɪ.ti/",
        "partOfSpeech": "noun",
        "definition": "The warmth of the sun felt on a cold winter day.",
        "example": "A brief hour of apricity coaxed readers onto the stone steps.",
    },
    {
        "word": "PETRICHOR",
        "ipa": "/ˈpɛt.rɪ.kɔːr/",
        "partOfSpeech": "noun",
        "definition": "The earthy fragrance released when warm rain falls on parched ground.",
        "example": "By dusk, petrichor rose faster than anyone could shut the windows.",
    },
    {
        "word": "VELLEITY",
        "ipa": "/vɛˈliː.ɪ.ti/",
        "partOfSpeech": "noun",
        "definition": "A wish or inclination strong enough to be felt, yet too faint to spur action.",
        "example": "His promise to leave the coastal town remained a fond velleity.",
    },
    {
        "word": "PALIMPSEST",
        "ipa": "/ˈpæl.ɪmp.sɛst/",
        "partOfSpeech": "noun",
        "definition": "Something reused or altered that still carries visible traces of its earlier form.",
        "example": "Every old harbour city reads like a palimpsest of half-erased alphabets.",
    },
    {
        "word": "SEMPITERNAL",
        "ipa": "/ˌsɛm.pɪˈtɜː.nəl/",
        "partOfSpeech": "adjective",
        "definition": "Eternal and unchanging; having neither beginning nor foreseeable end.",
        "example": "The lighthouse kept its sempiternal measure against the tide.",
    },
    {
        "word": "LIMINAL",
        "ipa": "/ˈlɪm.ɪ.nəl/",
        "partOfSpeech": "adjective",
        "definition": "Relating to a threshold or transitional moment between two states.",
        "example": "Rain at dawn turns the verandah into a liminal room between night and waking.",
    },
    {
        "word": "SONOROUS",
        "ipa": "/ˈsɒn.ər.əs/",
        "partOfSpeech": "adjective",
        "definition": "Imposingly deep and full in sound; rich in resonance.",
        "example": "A sonorous bell opened the evening reading across the square.",
    },
    {
        "word": "HALCYON",
        "ipa": "/ˈhæl.si.ən/",
        "partOfSpeech": "adjective",
        "definition": "Idyllically calm, peaceful, and untroubled.",
        "example": "They remembered those halcyon afternoons beside the old harbor bookstore.",
    },
    {
        "word": "SUSURRUS",
        "ipa": "/suːˈsʌr.əs/",
        "partOfSpeech": "noun",
        "definition": "A soft whispering or rustling sound.",
        "example": "The susurrus of pages turning filled the reading room.",
    },
]

FALLBACK_TAMIL_WORDS = [
    {
        "word": "அந்தி",
        "transliteration": "Andhi",
        "meaning": "Twilight; the amber threshold between afternoon heat and nightfall.",
        "tamilMeaning": "பகலும் இரவும் சந்திக்கும் மாலைப் பொழுது",
        "example": "அந்தி சாயும் நேரத்தில் தெரு விளக்குகள் ஒவ்வொன்றாகத் திறந்தன.",
    },
    {
        "word": "மௌனம்",
        "transliteration": "Mounam",
        "meaning": "Deliberate silence; stillness that speaks more clearly than speech.",
        "tamilMeaning": "பேசாமல் இருக்கும் ஆழ்ந்த அமைதி",
        "example": "கடிதத்தின் வரிகளுக்கு நடுவே ஒரு நீண்ட மௌனம் தங்கியிருந்தது.",
    },
    {
        "word": "நெய்தல்",
        "transliteration": "Neithal",
        "meaning": "Coastal Sangam landscape symbolizing longing beside sea and salt marsh.",
        "tamilMeaning": "கடலும் கடல் சார்ந்த நிலமும் (பிரிவுத் துயரம்)",
        "example": "அலைகளின் ஓசை நெய்தல் திணையின் ஏக்கத்தை நினைவூட்டியது.",
    },
    {
        "word": "சாரல்",
        "transliteration": "Saaral",
        "meaning": "Fine mist-like drizzle drifting sideways on a cool breeze.",
        "tamilMeaning": "காற்றோடு வீசும் மெல்லிய மழைத் துளிகள்",
        "example": "மலைப்பாதை முழுவதும் குளிர்ந்த சாரல் கம்பளம் விரித்திருந்தது.",
    },
    {
        "word": "நினைவு",
        "transliteration": "Ninaivu",
        "meaning": "Remembrance; the quiet return of a place or voice inside thought.",
        "tamilMeaning": "கடந்த காலத்தை மனதில் மீட்டெடுக்கும் எண்ணம்",
        "example": "பழைய புத்தகத்தின் நடுவே இருந்த உலர்ந்த இலை ஒரு நினைவை எழுப்பியது.",
    },
    {
        "word": "தென்றல்",
        "transliteration": "Thendral",
        "meaning": "Gentle southern breeze carrying ease after heat.",
        "tamilMeaning": "தெற்கிலிருந்து வீசும் குளிர்ந்த மெல்லிய காற்று",
        "example": "மாலைத் தென்றல் திறந்த சாளரங்களின் திரைகளை மெதுவாக அசைத்தது.",
    },
    {
        "word": "ஒளி",
        "transliteration": "Oli",
        "meaning": "Light, clarity, or inner radiance.",
        "tamilMeaning": "இருளை நீக்கும் பிரகாசம்",
        "example": "அதிகாலை ஒளி கடற்கரை மணலில் மெல்லிய நிழல்களை வரைந்தது.",
    },
    {
        "word": "மருதம்",
        "transliteration": "Marutham",
        "meaning": "Fertile riverine farmland in classical Tamil Sangam poetics.",
        "tamilMeaning": "வயலும் வயல் சார்ந்த வளமான நிலம்",
        "example": "விடியற்காலையில் மருத நிலம் பசுமையாக மின்னியது.",
    },
]

FALLBACK_WEBSITES = [
    {
        "title": "D-Vision Creative",
        "url": "https://www.awwwards.com/websites/",
        "displayUrl": "awwwards.com",
        "note": "There is peace in the look and feel of a calm webpage. Do not hurry; just scroll.",
        "moreUrl": "https://www.awwwards.com/sites-of-the-day/",
        "tag": "Interactive Editorial",
    },
    {
        "title": "The Pudding — Visual Essays",
        "url": "https://pudding.cool/",
        "displayUrl": "pudding.cool",
        "note": "Data journalism set with patient pacing, hand-tuned typography, and crisp narrative scrolls.",
        "moreUrl": "https://www.awwwards.com/websites/storytelling/",
        "tag": "Visual Storytelling",
    },
    {
        "title": "SiteInspire — Minimalist Showcase",
        "url": "https://www.siteinspire.com/",
        "displayUrl": "siteinspire.com",
        "note": "Minimalist grid discipline where negative space carries as much structure as ink.",
        "moreUrl": "https://www.awwwards.com/websites/minimal/",
        "tag": "Grid & Type",
    },
    {
        "title": "Are.na — Explore Channels",
        "url": "https://www.are.na/explore",
        "displayUrl": "are.na",
        "note": "An unhurried index of visual research, typographic fragments, and reader collections.",
        "moreUrl": "https://www.awwwards.com/",
        "tag": "Curatorial Web",
    },
    {
        "title": "Typewolf — Web Typography",
        "url": "https://www.typewolf.com/",
        "displayUrl": "typewolf.com",
        "note": "Daily type specimens demonstrating how serif and sans pairings shape reading mood.",
        "moreUrl": "https://www.awwwards.com/websites/typography/",
        "tag": "Typography",
    },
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
        return {
            "id": it.get("id", ""),
            "title": (it.get("title") or "Curated Archive Plate").strip(),
            "creator": (it.get("creator") or "").strip(),
            "sourceLabel": (it.get("sourceLabel") or it.get("source") or "").strip(),
            "sourceUrl": (it.get("sourceUrl") or it.get("creditUrl") or "").strip(),
            "imageUrl": it.get("imageUrl", "").strip(),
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
    if THIRUKKURAL_GIST_ID:
        try:
            url = f"https://gist.githubusercontent.com/pappater/{THIRUKKURAL_GIST_ID}/raw/thirukkural.json"
            data = fetch_json_url(url, timeout=12)
            raw_list = data.get("kurals") if isinstance(data, dict) else data
            if isinstance(raw_list, list) and raw_list:
                kurals = raw_list
        except Exception as exc:
            print(f"WARNING: Could not load Thirukkural Gist {THIRUKKURAL_GIST_ID}: {exc}")

    if not kurals:
        for path in (
            DOCS_ROOT / "digest" / "thirukkural.json",
            ROOT_DIR / "public" / "data" / "thirukkural.json",
        ):
            if path.exists():
                try:
                    data = json.loads(path.read_text(encoding="utf-8"))
                    raw_list = data.get("kurals") if isinstance(data, dict) else data
                    if isinstance(raw_list, list) and raw_list:
                        kurals = raw_list
                        break
                except Exception:
                    pass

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
        avoid_hint = ", ".join(sorted(list(used))[:25]) or "none"
        prompt = (
            "Generate today's paired Word of the Day for an editorial literary newsletter (PAPPATER).\n"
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
            f"Avoid repeating these recent words: {avoid_hint}."
        )
        try:
            from gist_sync_helper import generate_text_with_gemini

            raw = generate_text_with_gemini(api_key, prompt, preferred_model=GEMINI_MODEL)
            parsed = _extract_json_block(raw)
            eng = parsed.get("english") or {}
            tam = parsed.get("tamil") or {}
            if eng.get("word") and eng.get("definition") and tam.get("word") and tam.get("meaning"):
                return {
                    "english": {
                        "word": str(eng["word"]).strip().upper(),
                        "ipa": str(eng.get("ipa", "")).strip(),
                        "partOfSpeech": str(eng.get("partOfSpeech", "")).strip(),
                        "definition": str(eng["definition"]).strip(),
                        "example": str(eng.get("example", "")).strip(),
                    },
                    "tamil": {
                        "word": str(tam["word"]).strip(),
                        "transliteration": str(tam.get("transliteration", "")).strip(),
                        "meaning": str(tam["meaning"]).strip(),
                        "tamilMeaning": str(tam.get("tamilMeaning", "")).strip(),
                        "example": str(tam.get("example", "")).strip(),
                    },
                    "generatedByGemini": True,
                }
        except Exception as exc:
            print(f"WARNING: Gemini word-of-the-day generation failed ({exc}); using curated bank.")

    eng_fresh = [w for w in FALLBACK_ENGLISH_WORDS if w["word"].lower() not in used]
    tam_fresh = [w for w in FALLBACK_TAMIL_WORDS if w["word"].lower() not in used]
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
    collections = [c for c in [custom_col, "sites", "urls", "awwwards"] if c]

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
            or "Selected from the Awwwards web design archive."
        ).strip()
        normalized.append(
            {
                "title": title,
                "url": url,
                "displayUrl": re.sub(r"^https?://(www\.)?", "", url).rstrip("/"),
                "screenshotUrl": (raw.get("screenshotUrl") or raw.get("imageUrl") or raw.get("image") or "").strip(),
                "note": note,
                "moreUrl": (raw.get("moreUrl") or raw.get("awwwardsUrl") or "https://www.awwwards.com/websites/").strip(),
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
        return dict(rng.choice(fresh or normalized))

    fresh_fb = [w for w in FALLBACK_WEBSITES if w["url"] not in used]
    picked = dict(rng.choice(fresh_fb or FALLBACK_WEBSITES))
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


def _read_markdown_for_entry(folder, entry):
    fname = entry.get("filename", "")
    cache_key = f"md:{folder}:{fname}"
    if cache_key in _CACHE:
        return _CACHE[cache_key]

    text = ""
    md_path = DOCS_ROOT / folder / fname
    if md_path.exists():
        text = md_path.read_text(encoding="utf-8")
    elif entry.get("url"):
        try:
            req = urllib.request.Request(
                entry["url"], headers={"User-Agent": "mockpoet-digest-generator"}
            )
            with urllib.request.urlopen(req, timeout=8) as resp:
                text = resp.read().decode("utf-8", errors="replace")
        except Exception:
            pass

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


def _load_mockpoet_dispatch_pool():
    if "dispatch_pool" in _CACHE:
        return _CACHE["dispatch_pool"]

    sources = [
        ("paper-lantern", "paper_lantern", "The Paper Lantern"),
        ("curious-ledger", "curious_ledger", "The Curious Ledger"),
        ("salt-and-amber", "salt_and_amber", "Salt & Amber"),
        ("tamil-poetry", "tamil_poetry", "Tamil Poetry"),
        ("clockmakers-alibi", "clockmakers_alibi", "The Clockmaker's Alibi"),
        ("monsoon-street", "monsoon_street", "Glass Houses on Monsoon Street"),
        ("flying-banana", "flying_banana", "Flying Banana"),
    ]
    base = SITE_URL.rstrip("/")
    pool = []

    for folder, novel_key, label in sources:
        meta_path = DOCS_ROOT / folder / "chapters.json"
        if not meta_path.exists():
            continue
        meta = json.loads(meta_path.read_text(encoding="utf-8"))
        for ch in meta.get("chapters") or []:
            title = (ch.get("chapter_name") or "").strip()
            if not title:
                continue
            route = f"/reader/{novel_key}/{get_chapter_slug(ch)}"
            pool.append((folder, label, ch, f"{base}{route}", route))

    try:
        meta = fetch_json_url(
            f"https://gist.githubusercontent.com/pappater/{STRAY_INK_GIST_ID}/raw/chapters.json",
            timeout=8,
        )
        for ch in (meta.get("chapters") or [])[-4:]:
            title = (ch.get("chapter_name") or "").strip()
            if title:
                route = "/stray-ink"
                pool.append(("stray-ink", "Stray Ink", ch, f"{base}{route}", route))
    except Exception:
        pass

    _CACHE["dispatch_pool"] = pool
    return pool


def fetch_mockpoet_dispatches(rng, used_titles=None):
    used = {str(t).strip().lower() for t in (used_titles or ()) if t}
    pool = list(_load_mockpoet_dispatch_pool())
    rng.shuffle(pool)

    dispatches = []
    picked_collections = set()

    for folder, label, ch, full_url, route in pool:
        title = (ch.get("chapter_name") or "").strip()
        if title.lower() in used or label in picked_collections:
            continue
        raw_md = _read_markdown_for_entry(folder, ch)
        summary = _summarize_markdown(raw_md, max_chars=250) or f"{title} — featured work in {label} on mockpoet."
        picked_collections.add(label)
        dispatches.append(
            {
                "number": len(dispatches) + 1,
                "title": title,
                "collection": label,
                "summary": summary,
                "path": route,
                "url": full_url,
            }
        )
        if len(dispatches) == 4:
            break

    if len(dispatches) < 4:
        seen = {d["title"] for d in dispatches}
        for folder, label, ch, full_url, route in pool:
            title = (ch.get("chapter_name") or "").strip()
            if title in seen:
                continue
            raw_md = _read_markdown_for_entry(folder, ch)
            summary = _summarize_markdown(raw_md, max_chars=250) or f"{title} — featured work in {label} on mockpoet."
            seen.add(title)
            dispatches.append(
                {
                    "number": len(dispatches) + 1,
                    "title": title,
                    "collection": label,
                    "summary": summary,
                    "path": route,
                    "url": full_url,
                }
            )
            if len(dispatches) == 4:
                break

    return dispatches


def _load_quote_candidates():
    if "quote_pool" in _CACHE:
        return _CACHE["quote_pool"]

    meta_path = DOCS_ROOT / "pocket-wisdom" / "chapters.json"
    candidates = []
    if meta_path.exists():
        meta = json.loads(meta_path.read_text(encoding="utf-8"))
        for entry in meta.get("chapters") or []:
            q = (entry.get("quote") or "").strip()
            if not q:
                q = _summarize_markdown(_read_markdown_for_entry("pocket-wisdom", entry), max_chars=220)
            if q:
                candidates.append(
                    {
                        "text": q,
                        "author": entry.get("chapter_name") or "Pocket Wisdom",
                        "path": f"/reader/pocket_wisdom/{get_chapter_slug(entry)}",
                    }
                )
    if not candidates:
        candidates.append(
            {
                "text": "What we do not hurry past becomes a landmark; what we label too quickly becomes invisible.",
                "author": "On Unhurried Attention",
                "path": "/reader/pocket_wisdom",
            }
        )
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
