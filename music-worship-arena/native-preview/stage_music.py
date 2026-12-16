"""Pure staging helpers for the disposable native music proof."""
from pathlib import Path
import re
import shutil
from urllib.parse import urlsplit
import posixpath

NATIVE_ROUTE = "/music-native-preview/iustin/"
STATIC_ROOT = "/music-worship-arena/music/"
ARTICLE = "history/iustin.html"
LEGACY_READER = {"css/gbs-engine.css", "js/gbs-engine.js"}
OVERVIEWS = {"index.html", "psalms/index.html", "ot/index.html"}
HREF = re.compile(r'''(?i)\bhref\s*=\s*(["'])(.*?)\1''')


def preview_html(text, relative):
    """Keep markup intact; rewrite only links to the old Reader."""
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


def stage_music(source, static, body_file):
    source, static, body_file = map(Path, (source, static, body_file))
    actual = {p.relative_to(source).as_posix() for p in source.rglob('*.html')}
    if actual != OVERVIEWS | {ARTICLE}:
        raise ValueError(f"Unexpected HTML topology: {sorted(actual)}")
    article = (source / ARTICLE).read_text(encoding='utf-8')
    match = re.search(r'<article class="rd-body">([\s\S]*?)</article>', article)
    if not match:
        raise ValueError('Demo article body boundary changed')
    transformed = {rel: preview_html((source / rel).read_text(encoding='utf-8'), rel) for rel in sorted(OVERVIEWS)}

    def omit(directory, names):
        base = Path(directory).relative_to(source)
        return {name for name in names if (base / name).as_posix() in LEGACY_READER | {ARTICLE}}

    shutil.copytree(source, static, ignore=omit)
    for rel, (html, _) in transformed.items():
        (static / rel).write_text(html, encoding='utf-8')
    body_file.parent.mkdir(parents=True, exist_ok=False)
    body_file.write_text(match.group(1), encoding='utf-8')
    return {rel: count for rel, (_, count) in transformed.items()}
