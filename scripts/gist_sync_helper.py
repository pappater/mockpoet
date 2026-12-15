#!/usr/bin/env python3
"""
Shared Gist + Local Repository Publishing Helper for mockpoet.
- Requires only GEMINI_API_KEY to generate content.
- GIST_TOKEN and collection *_GIST_ID secrets are optional:
  * If GIST_ID is omitted/empty and GIST_TOKEN is available, it reuses any gist_id already
    recorded in docs/<slug>/chapters.json or automatically creates a new public Gist once.
  * If GIST_TOKEN is missing/unavailable, it gracefully publishes directly to
    docs/<slug>/ and public/docs/<slug>/ so GitHub Actions commits & Pages always succeed.
"""

import json
import os
import re
import sys
import urllib.request
from pathlib import Path
from typing import Callable, Dict, List, Optional, Tuple

from github import Github, GithubException, InputFileContent


def _parse_json_safely(raw_text: str) -> dict:
    try:
        parsed = json.loads(raw_text or "{}")
        return parsed if isinstance(parsed, dict) else {}
    except Exception:
        repaired = re.sub(r'("|\d|true|false|null)\s*\n(\s*)"', r'\1,\n\2"', raw_text or "{}")
        repaired = re.sub(r",\s*([}\]])", r"\1", repaired)
        try:
            parsed = json.loads(repaired)
            return parsed if isinstance(parsed, dict) else {}
        except Exception:
            return {}


def _lookup_config_gist_id(
    root_dir: Path,
    slug: str,
    config_key: Optional[str] = None,
) -> str:
    """
    Reads src/config.js (then config.js) to resolve a collection's gist.id even when
    docs/<slug>/chapters.json in git has not been updated.
    """
    entry_pat = re.compile(r"^ {4}([a-zA-Z0-9_]+):\s*\{([\s\S]*?)^ {4}\}", re.MULTILINE)
    for rel_path in ("src/config.js", "config.js"):
        cfg_path = root_dir / rel_path
        content = load_text(cfg_path)
        if not content:
            continue
        for m in entry_pat.finditer(content):
            key = m.group(1)
            block = m.group(2)
            id_m = re.search(r"\bid:\s*(['\"])([^'\"]*)\1", block)
            gid = id_m.group(2).strip() if id_m else ""
            if not gid:
                continue
            if config_key and key == config_key:
                return gid
            if slug:
                lp_m = re.search(r"\blocalPath:\s*(['\"])([^'\"]*)\1", block)
                if lp_m and lp_m.group(2).strip() == f"docs/{slug}":
                    return gid
    return ""


def fetch_public_gist_catalog(gist_id: str, username: str = "pappater", timeout: int = 8) -> dict:
    if not gist_id:
        return {}
    url = f"https://gist.githubusercontent.com/{username}/{gist_id}/raw/chapters.json"
    try:
        req = urllib.request.Request(url, headers={"User-Agent": "mockpoet-gist-sync/1.0"})
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return _parse_json_safely(resp.read().decode("utf-8", errors="replace"))
    except Exception:
        return {}


def _merge_catalog_meta(base_meta: dict, remote_meta: dict) -> dict:
    if not isinstance(remote_meta, dict) or not remote_meta:
        return dict(base_meta or {})
    merged = dict(base_meta or {})
    for k, v in remote_meta.items():
        if k != "chapters" and v is not None:
            merged[k] = v

    by_num: Dict[int, dict] = {}
    for ch in (base_meta or {}).get("chapters") or []:
        if isinstance(ch, dict) and isinstance(ch.get("chapter"), int):
            by_num[ch["chapter"]] = dict(ch)
    for ch in remote_meta.get("chapters") or []:
        if isinstance(ch, dict) and isinstance(ch.get("chapter"), int):
            num = ch["chapter"]
            by_num[num] = {**by_num.get(num, {}), **ch}
    merged["chapters"] = [by_num[k] for k in sorted(by_num.keys())]
    merged["total_chapters"] = len(merged["chapters"])
    return merged


def is_collection_completed(
    *,
    docs_dir: Path,
    gist_env_var: str,
    root_dir: Optional[Path] = None,
    config_key: Optional[str] = None,
) -> bool:
    local_meta = load_json_file(docs_dir / "chapters.json") or {}
    if local_meta.get("completed", False):
        return True
    resolved_root = root_dir or docs_dir.parent.parent
    gist_id = (
        (os.environ.get(gist_env_var) or "").strip()
        or (local_meta.get("gist_id") or "").strip()
        or _lookup_config_gist_id(resolved_root, docs_dir.name, config_key)
    )
    if gist_id:
        remote_meta = fetch_public_gist_catalog(gist_id)
        if remote_meta.get("completed", False):
            return True
    return False


def _set_github_env(name: str, value: str) -> None:
    env_file = (os.environ.get("GITHUB_ENV") or "").strip()
    if not env_file:
        return
    try:
        with open(env_file, "a", encoding="utf-8") as fh:
            fh.write(f"{name}={value}\n")
    except Exception:
        pass


def sanitize_gist_files(files: dict) -> dict:
    sanitized = {}
    for name, value in (files or {}).items():
        if value is None:
            sanitized[name] = None
        elif isinstance(value, InputFileContent):
            sanitized[name] = value
        elif isinstance(value, dict):
            sanitized[name] = InputFileContent(value.get("content", str(value)))
        else:
            sanitized[name] = InputFileContent(str(value))
    return sanitized


def load_text(filepath: Path) -> Optional[str]:
    try:
        return filepath.read_text(encoding="utf-8")
    except FileNotFoundError:
        return None


def save_text(filepath: Path, content: str) -> None:
    filepath.parent.mkdir(parents=True, exist_ok=True)
    filepath.write_text(content, encoding="utf-8")


def load_json_file(filepath: Path) -> Optional[dict]:
    try:
        return json.loads(filepath.read_text(encoding="utf-8"))
    except (FileNotFoundError, json.JSONDecodeError):
        return None


def require_gemini_key() -> str:
    api_key = (os.environ.get("GEMINI_API_KEY") or "").strip()
    if not api_key:
        print(
            "ERROR: Missing required secret GEMINI_API_KEY. "
            "Add GEMINI_API_KEY in GitHub Repository Settings -> Secrets and variables -> Actions.",
            file=sys.stderr,
        )
        sys.exit(1)
    return api_key


class GeminiGenerationError(RuntimeError):
    """Raised when all Gemini candidate models fail after retries."""


DEFAULT_GEMINI_MODELS = [
    "gemini-4-hydrogen",
    "gemini-3.5-flash-lite",
    "gemini-2.5-flash",
]


def _is_permanent_gemini_error(exc: Exception) -> bool:
    msg = str(exc or "").upper()
    return any(
        token in msg
        for token in (
            "404",
            "NOT_FOUND",
            "400",
            "INVALID_ARGUMENT",
            "403",
            "PERMISSION_DENIED",
            "API_KEY_INVALID",
            "NO LONGER AVAILABLE",
        )
    )


def _is_transient_gemini_error(exc: Exception) -> bool:
    msg = str(exc or "").upper()
    return any(
        token in msg
        for token in (
            "503",
            "UNAVAILABLE",
            "429",
            "RESOURCE_EXHAUSTED",
            "500",
            "INTERNAL",
            "502",
            "504",
            "DEADLINE_EXCEEDED",
            "HIGH DEMAND",
            "TEMPORARY",
            "TIMEOUT",
            "TIMED OUT",
            "CONNECTION",
        )
    )


def generate_text_with_gemini(
    api_key: str,
    prompt: str,
    preferred_model: Optional[str] = None,
    max_attempts_per_model: int = 3,
) -> str:
    """
    Generates text using google-genai, trying preferred_model (or GEMINI_MODEL) first,
    retrying transient 503/429 spikes with backoff, and falling back across active models.
    Raises GeminiGenerationError if all candidate models fail.
    """
    import random
    import time
    from google import genai

    primary = (preferred_model or os.environ.get("GEMINI_MODEL") or "gemini-4-hydrogen").strip()
    candidates: List[str] = []
    for m in [primary, *DEFAULT_GEMINI_MODELS]:
        if m == "gemini-2.5-flash-lite":
            m = "gemini-3.5-flash-lite"
        if m and m not in candidates:
            candidates.append(m)

    client = genai.Client(api_key=api_key)
    errors: List[str] = []
    for model_name in candidates:
        for attempt in range(1, max(1, max_attempts_per_model) + 1):
            try:
                response = client.models.generate_content(model=model_name, contents=prompt)
                text = (getattr(response, "text", None) or "").strip()
                if text:
                    if model_name != primary or attempt > 1:
                        print(f"INFO: Generated using model '{model_name}' (attempt {attempt}).")
                    return text
                err_msg = f"{model_name}: empty response text"
                if attempt < max_attempts_per_model:
                    delay = min(15.0, (2 ** attempt) * 1.5 + random.uniform(0.2, 1.0))
                    print(f"WARNING: Model '{model_name}' returned empty output (attempt {attempt}/{max_attempts_per_model}); retrying in {delay:.1f}s...")
                    time.sleep(delay)
                    continue
                errors.append(err_msg)
            except Exception as exc:
                permanent = _is_permanent_gemini_error(exc)
                transient = _is_transient_gemini_error(exc) and not permanent
                if transient and attempt < max_attempts_per_model:
                    delay = min(20.0, (2 ** attempt) * 2.0 + random.uniform(0.3, 1.4))
                    print(
                        f"WARNING: Model '{model_name}' hit temporary error (attempt {attempt}/{max_attempts_per_model}): {exc}; "
                        f"retrying in {delay:.1f}s..."
                    )
                    time.sleep(delay)
                    continue
                errors.append(f"{model_name}: {exc}")
                print(f"WARNING: Model '{model_name}' failed ({exc}); trying next fallback model...")
                break

    raise GeminiGenerationError(
        "All Gemini models failed:\n  - " + "\n  - ".join(errors)
    )


def _extract_num_from_filename(filename: str, prefix: str) -> Optional[int]:
    if not (filename.startswith(prefix) and filename.endswith(".md")):
        return None
    act_scene_match = re.match(r"^act_(\d+)_scene_(\d+)\.md$", filename)
    if act_scene_match:
        act_num = int(act_scene_match.group(1))
        scene_num = int(act_scene_match.group(2))
        return (act_num - 1) * 4 + scene_num
    stem = filename[len(prefix) : -3]
    match = re.search(r"(\d+)$", stem)
    return int(match.group(1)) if match else None


def resolve_gist_and_next_number(
    *,
    docs_dir: Path,
    file_prefix: str,
    gist_env_var: str,
    gist_description: str,
    root_dir: Optional[Path] = None,
    config_key: Optional[str] = None,
) -> Tuple[Optional[object], str, int, dict]:
    """
    Loads local + Gist metadata & connects to (or auto-creates) a GitHub Gist when GIST_TOKEN is set.
    Returns: (gist_obj_or_None, resolved_gist_id, next_item_number, merged_meta)
    """
    existing_meta = load_json_file(docs_dir / "chapters.json") or {}
    local_chapters = existing_meta.get("chapters") or []

    local_nums = []
    filename_to_num: Dict[str, int] = {}
    for ch in local_chapters:
        if isinstance(ch, dict) and isinstance(ch.get("chapter"), int):
            local_nums.append(ch["chapter"])
            if ch.get("filename"):
                filename_to_num[ch["filename"]] = ch["chapter"]
    if docs_dir.exists():
        for path in docs_dir.glob(f"{file_prefix}*.md"):
            num = filename_to_num.get(path.name) or _extract_num_from_filename(path.name, file_prefix)
            if num is not None:
                local_nums.append(num)

    resolved_root = root_dir or docs_dir.parent.parent
    env_gist_id = (os.environ.get(gist_env_var) or "").strip()
    meta_gist_id = (existing_meta.get("gist_id") or "").strip()
    cfg_gist_id = _lookup_config_gist_id(resolved_root, docs_dir.name, config_key)
    gist_id = env_gist_id or meta_gist_id or cfg_gist_id
    gist_token = (os.environ.get("GIST_TOKEN") or "").strip()

    gist = None
    gist_nums = []

    if gist_token:
        try:
            gh = Github(gist_token)
            if gist_id:
                gist = gh.get_gist(gist_id)
            else:
                # Auto-create a public Gist seeded with existing local markdown/README files
                seed_files = {}
                readme = load_text(docs_dir / "README.md")
                if readme:
                    seed_files["README.md"] = InputFileContent(readme)
                if docs_dir.exists():
                    for md_path in sorted(docs_dir.glob(f"{file_prefix}*.md")):
                        seed_files[md_path.name] = InputFileContent(
                            md_path.read_text(encoding="utf-8")
                        )
                if not seed_files:
                    seed_files["README.md"] = InputFileContent(f"# {gist_description}\n")
                gist = gh.get_user().create_gist(
                    public=True,
                    files=seed_files,
                    description=gist_description,
                )
                gist_id = gist.id
                print(
                    f"Created public Gist automatically ({gist_id}). "
                    f"Optional: save as repository secret {gist_env_var}."
                )

            if "chapters.json" in gist.files:
                gist_meta = _parse_json_safely(gist.files["chapters.json"].content or "{}")
                if gist_meta:
                    existing_meta = _merge_catalog_meta(existing_meta, gist_meta)
                    for ch in existing_meta.get("chapters") or []:
                        if isinstance(ch, dict) and isinstance(ch.get("chapter"), int):
                            gist_nums.append(ch["chapter"])
                            if ch.get("filename"):
                                filename_to_num[ch["filename"]] = ch["chapter"]

            for fname in gist.files.keys():
                num = filename_to_num.get(fname) or _extract_num_from_filename(fname, file_prefix)
                if num is not None:
                    gist_nums.append(num)
        except GithubException as exc:
            print(
                f"WARNING: GitHub Gist sync unavailable ({exc.status if hasattr(exc, 'status') else exc}); "
                "continuing with repository-only publishing."
            )
            gist = None
        except Exception as exc:
            print(
                f"WARNING: GitHub Gist sync failed ({exc}); "
                "continuing with repository-only publishing."
            )
            gist = None
    else:
        print(
            "INFO: GIST_TOKEN not configured; publishing directly to repository docs/ and public/docs/."
        )

    if gist is None and gist_id:
        public_meta = fetch_public_gist_catalog(gist_id)
        if public_meta:
            existing_meta = _merge_catalog_meta(existing_meta, public_meta)
            for ch in existing_meta.get("chapters") or []:
                if isinstance(ch, dict) and isinstance(ch.get("chapter"), int):
                    gist_nums.append(ch["chapter"])

    all_nums = local_nums + gist_nums
    next_num = (max(all_nums) + 1) if all_nums else 1
    return gist, gist_id, next_num, existing_meta


def sync_config_gist_id(root_dir: Path, config_key: str, gist_id: str) -> None:
    """
    Ensures src/config.js and config.js have the active gist_id for `config_key`.
    """
    if not gist_id or not config_key:
        return

    pattern = re.compile(
        rf"(^[ \t]*{re.escape(config_key)}:\s*\{{[\s\S]*?gist:\s*\{{[\s\S]*?\bid:\s*)(['\"])([^'\"]*)(\2)",
        re.MULTILINE,
    )
    for rel_path in ("src/config.js", "config.js"):
        cfg_path = root_dir / rel_path
        content = load_text(cfg_path)
        if not content:
            continue
        match = pattern.search(content)
        if not match or match.group(3) == gist_id:
            continue
        updated = (
            content[: match.start(3)]
            + gist_id
            + content[match.end(3) :]
        )
        save_text(cfg_path, updated)
        print(f"Updated {rel_path} ({config_key}.gist.id = {gist_id})")


def publish_entry_and_sync_catalog(
    *,
    docs_dir: Path,
    public_docs_dir: Path,
    file_prefix: str,
    filename: str,
    entry_content: str,
    entry_meta: dict,
    base_catalog_meta: dict,
    gist: Optional[object],
    gist_id: str,
    gist_description: str,
    parse_gist_file_fn: Optional[Callable[[str, str, str, str], Optional[dict]]] = None,
    ensure_ascii: bool = True,
    extra_gist_files: Optional[Dict[str, str]] = None,
    config_key: Optional[str] = None,
    root_dir: Optional[Path] = None,
) -> dict:
    """
    Publishes the generated entry to GitHub Gist as the single source of truth
    (uploading any missing local seed files too), and updates chapters.json on Gist.
    Falls back to saving the entry + catalog to repository docs/ and public/docs/
    only when Gist publishing is unavailable.
    """
    # 1. Load existing entries from local chapters.json AND Gist chapters.json (Gist wins on newer fields)
    existing_local = load_json_file(docs_dir / "chapters.json") or {}
    merged_by_num: Dict[int, dict] = {}
    filename_to_num: Dict[str, int] = {}
    for item in existing_local.get("chapters") or []:
        if isinstance(item, dict) and isinstance(item.get("chapter"), int):
            merged_by_num[item["chapter"]] = dict(item)
            if item.get("filename"):
                filename_to_num[item["filename"]] = item["chapter"]

    if gist is not None and "chapters.json" in gist.files:
        gist_catalog = _parse_json_safely(gist.files["chapters.json"].content or "{}")
        for item in gist_catalog.get("chapters") or []:
            if isinstance(item, dict) and isinstance(item.get("chapter"), int):
                num = item["chapter"]
                merged_by_num[num] = {**merged_by_num.get(num, {}), **dict(item)}
                if item.get("filename"):
                    filename_to_num[item["filename"]] = num

    filename_to_num[filename] = entry_meta["chapter"]

    # 2. Upload new entry (plus any missing local seed/support files) to Gist and collect Gist raw URLs
    uploaded_to_gist = False
    refreshed = None
    if gist is not None and gist_id:
        try:
            gist_token = (os.environ.get("GIST_TOKEN") or "").strip()
            upload_files: Dict[str, str] = {filename: entry_content}

            # Seed existing local files into Gist if not already present on Gist
            if docs_dir.exists():
                for md_path in sorted(docs_dir.glob(f"{file_prefix}*.md")):
                    if md_path.name not in gist.files:
                        upload_files[md_path.name] = md_path.read_text(encoding="utf-8")

            readme = load_text(docs_dir / "README.md")
            if readme and "README.md" not in gist.files:
                upload_files["README.md"] = readme

            for extra_name, extra_content in (extra_gist_files or {}).items():
                if extra_content is not None:
                    upload_files[extra_name] = extra_content

            gist.edit(
                description=gist_description,
                files=sanitize_gist_files(upload_files),
            )

            refreshed = Github(gist_token).get_gist(gist_id)
            for fname, gfile in refreshed.files.items():
                num = filename_to_num.get(fname) or _extract_num_from_filename(fname, file_prefix)
                if num is None:
                    continue
                if parse_gist_file_fn:
                    parsed = parse_gist_file_fn(
                        fname,
                        gfile.content or "",
                        gfile.raw_url or "",
                        f"https://gist.github.com/{gist_id}#{fname}",
                    )
                    if parsed:
                        existing = merged_by_num.get(num, {})
                        merged_by_num[num] = {
                            **existing,
                            **{k: v for k, v in parsed.items() if v is not None and v != ""},
                        }
                elif num in merged_by_num:
                    merged_by_num[num]["url"] = gfile.raw_url or merged_by_num[num].get("url", "")
                    merged_by_num[num]["gist_url"] = f"https://gist.github.com/{gist_id}#{fname}"

            if entry_meta["chapter"] in merged_by_num:
                # Preserve explicit metadata fields (like difficulty/topic/act/scene/language/quote)
                for k, v in entry_meta.items():
                    if v is not None and (k not in ("url", "gist_url") or not merged_by_num[entry_meta["chapter"]].get(k)):
                        merged_by_num[entry_meta["chapter"]][k] = v
            else:
                gfile = refreshed.files.get(filename)
                full_entry = dict(entry_meta)
                if gfile:
                    full_entry["url"] = gfile.raw_url or ""
                    full_entry["gist_url"] = f"https://gist.github.com/{gist_id}#{filename}"
                merged_by_num[entry_meta["chapter"]] = full_entry

            uploaded_to_gist = True
            print(f"✓ Published {filename} to Gist: https://gist.github.com/{gist_id}#{filename}")
        except Exception as exc:
            print(f"WARNING: Could not update Gist ({exc}); falling back to repository docs/.")
            merged_by_num[entry_meta["chapter"]] = dict(entry_meta)
            refreshed = None
    else:
        merged_by_num[entry_meta["chapter"]] = dict(entry_meta)

    ordered_chapters: List[dict] = [merged_by_num[k] for k in sorted(merged_by_num.keys())]

    catalog = dict(base_catalog_meta)
    catalog["total_chapters"] = len(ordered_chapters)
    catalog["gist_id"] = gist_id or catalog.get("gist_id", "")
    catalog["chapters"] = ordered_chapters

    catalog_json = json.dumps(catalog, indent=2, ensure_ascii=ensure_ascii)

    # Keep config files synced when gist_id is known
    if gist_id and config_key:
        sync_config_gist_id(root_dir or docs_dir.parent.parent, config_key, gist_id)

    if refreshed is not None and uploaded_to_gist:
        try:
            refreshed.edit(files=sanitize_gist_files({"chapters.json": catalog_json}))
            _set_github_env("FALLBACK_COMMIT_DOCS", "false")
        except Exception as exc:
            print(f"WARNING: Could not update chapters.json on Gist ({exc}); falling back to repository docs/.")
            uploaded_to_gist = False

    # 3. Only write entry/catalog to repository docs/ & public/docs/ when Gist publishing was unavailable
    if not uploaded_to_gist:
        save_text(docs_dir / filename, entry_content)
        save_text(public_docs_dir / filename, entry_content)
        save_text(docs_dir / "chapters.json", catalog_json)
        save_text(public_docs_dir / "chapters.json", catalog_json)
        readme = load_text(docs_dir / "README.md")
        if readme and not (public_docs_dir / "README.md").exists():
            save_text(public_docs_dir / "README.md", readme)
        _set_github_env("FALLBACK_COMMIT_DOCS", "true")

    return catalog
