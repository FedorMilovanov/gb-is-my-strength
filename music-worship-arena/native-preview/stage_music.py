"""Pure staging helpers for the disposable native music proof."""
from pathlib import Path
import re
import shutil
import hashlib
import json
import html
import math
from urllib.parse import urlsplit
import posixpath

NATIVE_ROUTE = "/music-native-preview/iustin/"
STATIC_ROOT = "/music-worship-arena/music/"
ARTICLE = "history/iustin.html"
LEGACY_REFERENCE = "scripts/music-worship-arena/fixtures/iustin-legacy.html"
LEGACY_READER = {"css/gbs-engine.css", "js/gbs-engine.js"}
OVERVIEWS = {"index.html", "psalms/index.html", "ot/index.html"}
PREFERENCE_KEY = "gb:arena:music:preferences:v1"
HREF = re.compile(r'''(?i)\bhref\s*=\s*(["'])(.*?)\1''')


def preview_html(text, relative):
    """Keep overview markup intact; rewrite only links to the old Reader."""
    if not re.search(r'<meta\s+name="robots"\s+content="[^"]*\bnoindex\b', text, re.I):
        raise ValueError(f"Missing noindex: {relative}")
    if re.search(r'\bdata-pagefind-body\b', text):
        raise ValueError(f"Unexpected indexable preview: {relative}")
    count = 0

    def rewrite(match):
        nonlocal count
        q, href = match.groups()
        u = urlsplit(href)
        if u.scheme or u.netloc or not u.path:
            return match.group(0)
        if u.path == NATIVE_ROUTE:
            count += 1
            return match.group(0)
        if u.path.startswith(STATIC_ROOT):
            target = u.path[len(STATIC_ROOT):]
        elif u.path.startswith('/'):
            return match.group(0)
        else:
            target = posixpath.normpath(posixpath.join(posixpath.dirname(relative), u.path))
        if target != ARTICLE:
            return match.group(0)
        count += 1
        suffix = ('?' + u.query if u.query else '') + ('#' + u.fragment if u.fragment else '')
        return f'href={q}{NATIVE_ROUTE}{suffix}{q}'

    text = HREF.sub(rewrite, text)
    body_pattern = re.compile(r'<body(?=[\s>])[^>]*>', re.I)
    body_matches = list(body_pattern.finditer(text))
    bodies = len(body_matches)
    if bodies == 1:
        tag = body_matches[0].group(0)
        if 'data-pagefind-ignore' in tag and 'data-pagefind-ignore="all"' not in tag:
            raise ValueError(f"Invalid Pagefind ignore contract: {relative}")
        if 'data-pagefind-ignore="all"' not in tag:
            text = body_pattern.sub(lambda m: m.group(0).replace('<body', '<body data-pagefind-ignore="all"', 1), text, count=1)
    if bodies != 1 or not count:
        raise ValueError(f"Missing body or native article links: {relative}")
    return text, count


def bind_canonical_theme_html(text, relative):
    """Validate canonical source assets without rewriting the preview."""
    def position(asset):
        matches = list(re.finditer(re.escape(asset) + r'\?v=[0-9a-f]{8}["\']', text))
        if len(matches) != 1:
            raise ValueError(f"Expected one versioned canonical asset {asset}: {relative}")
        return matches[0].start()

    head = position('/js/reader-preferences-head.js')
    tokens = position('/css/reader-preferences.css')
    font = position('/fonts/fonts.css')
    runtime = position('/js/reader-preferences.js')
    overlay = position('/js/site-utils.js')
    preview = re.search(r'<script src="[^"]*preview-ui\.js[^"]*"></script>', text)
    if not preview or not head < tokens < font < runtime < preview.start() or overlay >= preview.start():
        raise ValueError(f"Canonical asset order changed: {relative}")
    if PREFERENCE_KEY in text or 'data-theme=' in text or re.search(r'localStorage\.(?:getItem|setItem)', text):
        raise ValueError(f"Parallel theme owner remains in overview: {relative}")
    return text


def bind_canonical_theme_css(text, relative):
    """Validate that editorial selectors consume the shared theme attribute."""
    count = text.count('data-reader-theme=')
    if not count or 'data-theme=' in text:
        raise ValueError(f"Noncanonical theme selectors: {relative}")
    return text, count


def bind_canonical_preview_js(text):
    """Validate that active runtime has no independent reader preference owner."""
    if any(token in text for token in (PREFERENCE_KEY, 'localStorage', 'function preferences(', 'function setPreferences(', 'data-theme')):
        raise ValueError("Parallel preview preference storage")
    for marker in ('window.GBReaderPreferences', 'owner.setTheme(editionTheme.value', 'owner.subscribe(sync)',
                   'window.OverlayRuntime', 'window.GBMusicPreview = {openDialog:openDialog,closeDialog:closeDialog};'):
        if marker not in text:
            raise ValueError("Missing canonical runtime contract: " + marker)
    return text


def editorial_word_count(text):
    """Count body text and section headings, before the bibliography and imprint."""
    parts = text.split('<h2 id="sources">')
    if len(parts) != 2 or not parts[0].strip():
        raise ValueError("Missing or repeated sources boundary")
    # Captions are an illustration credit, outside the reading estimate.
    prose = re.sub(r'<figcaption>.*?</figcaption>', ' ', parts[0], flags=re.S)
    plain = html.unescape(re.sub(r'<[^>]+>', ' ', prose))
    return len(re.findall(r'[^\W\d_]+', plain))


def verify_editorial_body(legacy_article, canonical_body, contract_path=None):
    """Preserve the historical witness; admit only explicitly pinned draft bytes."""
    legacy_article, canonical_body = map(Path, (legacy_article, canonical_body))
    archive_bytes = legacy_article.read_bytes()
    archived = archive_bytes.decode("utf-8")
    match = re.search(r'<article class="rd-body">([\s\S]*?)</article>', archived)
    if not match:
        raise ValueError("Demo article body boundary changed")
    historical = match.group(1)
    active_bytes = canonical_body.read_bytes()
    active = active_bytes.decode("utf-8")
    if contract_path is None:
        if active != historical:
            raise ValueError("Tracked native article body differs from the CANTUS source article")
    else:
        contract = json.loads(Path(contract_path).read_text(encoding="utf-8"))
        digest = lambda b: hashlib.sha256(b).hexdigest()
        if contract.get("schemaVersion") != 1 or contract.get("state") != "editorial-draft-not-approved":
            raise ValueError("Unsupported or approved editorial contract")
        for field, raw in (("historicalFixtureSha256", archive_bytes),
                           ("historicalBodySha256", historical.encode("utf-8")),
                           ("activeBodySha256", active_bytes)):
            if contract.get(field) != digest(raw):
                raise ValueError("Editorial identity mismatch: " + field)
        anchors = lambda text: re.findall(r'\bid="([^"]+)"', text)
        old_ids, new_ids = anchors(historical), anchors(active)
        # New chapters may be inserted. The archived anchors must survive in order.
        if (old_ids != contract.get("historicalAnchors") or new_ids != contract.get("anchors")
                or len(new_ids) != len(set(new_ids))
                or [key for key in new_ids if key in old_ids] != old_ids):
            raise ValueError("Editorial anchor identity mismatch")
        text, removed = re.subn(r'<p class="demo-note">[\s\S]*?</p>', "", active)
        if removed != 1:
            raise ValueError("Editorial draft marker missing or duplicated")
        words = editorial_word_count(text)
        if contract.get("wordCount") != words or contract.get("wordsPerMinute") != 180 or contract.get("readingMinutes") != math.ceil(words / 180):
            raise ValueError("Editorial reading estimate mismatch")
    for body in (historical, active):
        links = re.findall(r"""(?i)\b(?:href|src)\s*=\s*["']([^"']+)""", body)
        if any(not value.startswith(('#', '/', 'http:', 'https:', 'mailto:', 'tel:', 'data:')) for value in links):
            raise ValueError("Article body has unresolved relative assets")
    return active


def stage_music(source, static, body_file, canonical_body=None, legacy_article=None, editorial_contract=None):
    source, static, body_file = map(Path, (source, static, body_file))
    actual = {p.relative_to(source).as_posix() for p in source.rglob('*.html')}
    if actual != OVERVIEWS:
        raise ValueError(f"Unexpected HTML topology: {sorted(actual)}")

    if legacy_article is None:
        legacy_article = Path(__file__).resolve().parents[2] / LEGACY_REFERENCE
    if canonical_body is None:
        repo_root = Path(__file__).resolve().parents[2]
        canonical_body = repo_root / "src/components/music-native-preview/IustinArticleBody.astro"
    canonical_body = Path(canonical_body)
    verify_editorial_body(legacy_article, canonical_body, editorial_contract)

    transformed = {}
    for rel in sorted(OVERVIEWS):
        original = (source / rel).read_text(encoding='utf-8')
        html, count = preview_html(original, rel)
        if html != original:
            raise ValueError(f"Source overview requires an implicit staging rewrite: {rel}")
        bind_canonical_theme_html(original, rel)
        transformed[rel] = count
    for rel in ("css/dept.css", "psalms/css/main.css"):
        bind_canonical_theme_css((source / rel).read_text(encoding='utf-8'), rel)
    bind_canonical_preview_js((source / "js/preview-ui.js").read_text(encoding='utf-8'))

    def omit(directory, names):
        base = Path(directory).relative_to(source)
        return {name for name in names if (base / name).as_posix() in LEGACY_READER | {ARTICLE}}

    shutil.copytree(source, static, ignore=omit)
    # The current source files are canonical; copytree preserves their bytes.
    body_file.parent.mkdir(parents=True, exist_ok=False)
    shutil.copy2(canonical_body, body_file)
    return transformed


if __name__ == "__main__":
    raise SystemExit("Import stage_music from stage.py; do not invoke this module directly.")
