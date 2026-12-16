"""Pure staging helpers for the disposable native music proof."""
from pathlib import Path
import re
import shutil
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
    text, bodies = re.subn(r'<body(?=[\s>])', '<body data-pagefind-ignore="all"', text, count=1, flags=re.I)
    if bodies != 1 or not count:
        raise ValueError(f"Missing body or native article links: {relative}")
    return text, count


def bind_canonical_theme_html(text, relative):
    """Replace the preview's parallel preference bootstrap with GB's canonical owner."""
    text, removed = re.subn(
        r'<script>\s*try\s*\{\s*var a=JSON\.parse\(localStorage\.getItem\(.*?</script>',
        '',
        text,
        count=1,
        flags=re.S,
    )
    if removed != 1:
        raise ValueError(f"Expected one isolated preview theme bootstrap: {relative}")

    font_entry = re.compile(r'<link rel="stylesheet" href="/fonts/fonts\.css(?:\?v=[0-9a-f]{8})?">')
    if len(list(font_entry.finditer(text))) != 1:
        raise ValueError(f"Expected one canonical font entrypoint: {relative}")
    text = font_entry.sub(lambda m: '<script src="/js/reader-preferences-head.js"></script>\n' + m.group(0), text, count=1)

    preview_script = re.compile(r'<script src="[^"]*preview-ui\.js[^"]*"></script>')
    matches = list(preview_script.finditer(text))
    if len(matches) != 1:
        raise ValueError(f"Expected one preview UI runtime: {relative}")
    text = preview_script.sub(
        lambda m: '<script src="/js/reader-preferences.js"></script>\n' + m.group(0),
        text,
        count=1,
    )
    if PREFERENCE_KEY in text or 'data-theme=' in text:
        raise ValueError(f"Parallel theme owner remains in overview: {relative}")
    if text.index('/js/reader-preferences-head.js') > text.index('/fonts/fonts.css'):
        raise ValueError(f"Canonical first-paint script is too late: {relative}")
    if text.index('/js/reader-preferences.js') > text.index('preview-ui.js'):
        raise ValueError(f"Canonical runtime must precede preview UI: {relative}")
    return text


def bind_canonical_theme_css(text, relative):
    """Move only theme attribute selectors to the canonical data-reader-theme root."""
    count = text.count('data-theme=')
    if not count:
        raise ValueError(f"No legacy theme selectors found: {relative}")
    text = text.replace('data-theme=', 'data-reader-theme=')
    if 'data-theme=' in text:
        raise ValueError(f"Legacy theme selector remains: {relative}")
    return text, count


def bind_canonical_preview_js(text):
    """Keep shared dialog mechanics, remove preview-owned prefs/bookmarks."""
    start = text.find("  var PREFS =")
    end = text.find("  // The same disclosure controller", start)
    if start < 0 or end <= start:
        raise ValueError("Preview preference block boundary changed")
    owner = """  // One canonical owner for theme and reading preferences.
  var editionTheme = document.getElementById('editionTheme');
  var owner = window.GBReaderPreferences;
  if (editionTheme && owner) {
    function sync(prefs) { editionTheme.value = prefs.theme; }
    sync(owner.get());
    owner.subscribe(sync);
    editionTheme.addEventListener('change', function () {
      owner.setTheme(editionTheme.value, {source:'music-edition'});
    });
    window.addEventListener('pageshow', function () { sync(owner.get()); });
  }

"""
    text = text[:start] + owner + text[end:]
    old_api = "  window.GBMusicPreview = {preferences:preferences,setPreferences:setPreferences,getBookmark:getBookmark,setBookmark:setBookmark,openDialog:openDialog,closeDialog:closeDialog};"
    new_api = "  window.GBMusicPreview = {openDialog:openDialog,closeDialog:closeDialog};"
    if text.count(old_api) != 1:
        raise ValueError("Preview API boundary changed")
    text = text.replace(old_api, new_api, 1)
    if PREFERENCE_KEY in text or "function preferences(" in text or "function setPreferences(" in text:
        raise ValueError("Preview preference storage survived canonicalization")
    return text


def stage_music(source, static, body_file, canonical_body=None, legacy_article=None):
    source, static, body_file = map(Path, (source, static, body_file))
    actual = {p.relative_to(source).as_posix() for p in source.rglob('*.html')}
    if actual != OVERVIEWS:
        raise ValueError(f"Unexpected HTML topology: {sorted(actual)}")

    if legacy_article is None:
        legacy_article = Path(__file__).resolve().parents[2] / LEGACY_REFERENCE
    article = Path(legacy_article).read_text(encoding="utf-8")
    match = re.search(r'<article class="rd-body">([\s\S]*?)</article>', article)
    if not match:
        raise ValueError('Demo article body boundary changed')
    body = match.group(1)
    relative_body_links = [
        value for value in re.findall(r'''(?i)\b(?:href|src)\s*=\s*["']([^"']+)''', body)
        if not value.startswith(('#', '/', 'http:', 'https:', 'mailto:', 'tel:', 'data:'))
    ]
    if relative_body_links:
        raise ValueError(f"Article body has unresolved relative assets: {relative_body_links}")

    if canonical_body is None:
        repo_root = Path(__file__).resolve().parents[2]
        canonical_body = repo_root / "src/components/music-native-preview/IustinArticleBody.astro"
    canonical_body = Path(canonical_body)
    if not canonical_body.is_file() or canonical_body.read_text(encoding="utf-8") != body:
        raise ValueError("Tracked native article body differs from the CANTUS source article")

    transformed = {}
    for rel in sorted(OVERVIEWS):
        html, count = preview_html((source / rel).read_text(encoding='utf-8'), rel)
        html = bind_canonical_theme_html(html, rel)
        transformed[rel] = (html, count)

    def omit(directory, names):
        base = Path(directory).relative_to(source)
        return {name for name in names if (base / name).as_posix() in LEGACY_READER | {ARTICLE}}

    shutil.copytree(source, static, ignore=omit)
    for rel, (html, _) in transformed.items():
        (static / rel).write_text(html, encoding='utf-8')

    for rel in ("css/dept.css", "psalms/css/main.css"):
        path = static / rel
        text, _ = bind_canonical_theme_css(path.read_text(encoding='utf-8'), rel)
        path.write_text(text, encoding='utf-8')

    preview_runtime = static / "js/preview-ui.js"
    preview_runtime.write_text(
        bind_canonical_preview_js(preview_runtime.read_text(encoding='utf-8')),
        encoding='utf-8',
    )

    body_file.parent.mkdir(parents=True, exist_ok=False)
    shutil.copy2(canonical_body, body_file)
    return {rel: count for rel, (_, count) in transformed.items()}


if __name__ == "__main__":
    raise SystemExit("Import stage_music from stage.py; do not invoke this module directly.")
