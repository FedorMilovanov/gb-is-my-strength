"""Bind only the staged overview pages to the canonical GB preference owner.

The standalone Arena sources and canonical runtime files are never mutated.
"""
from pathlib import Path
import hashlib
import re
from stage_music import OVERVIEWS


def require_replace(text, before, after):
    if text.count(before) != 1:
        raise ValueError(f"Expected one occurrence: {before[:80]}")
    return text.replace(before, after, 1)


def revise_link(html, filename, digest):
    pattern = r'((?:href|src)="[^"]*' + re.escape(filename) + r')(?:\?([^"]*))?(")'
    def change(m):
        return m[1] + "?" + ((m[2] + "&amp;") if m[2] else "") + "native=" + digest + m[3]
    html, count = re.subn(pattern, change, html)
    return html, count


def stage_theme(music, canonical_js):
    music, canonical_js = map(Path, (music, canonical_js))
    def digest(path):
        return hashlib.sha256(path.read_bytes()).hexdigest()[:12]
    head = digest(canonical_js / "reader-preferences-head.js")
    runtime = digest(canonical_js / "reader-preferences.js")
    revisions = {}
    for rel in ("css/dept.css", "psalms/css/main.css"):
        p = music / rel
        s = p.read_text(encoding="utf-8")
        if "data-theme=" not in s:
            raise ValueError(f"Theme selector missing: {rel}")
        p.write_text(s.replace("data-theme=", "data-reader-theme="), encoding="utf-8")
        revisions[p.name] = digest(p)

    p = music / "js/preview-ui.js"
    s = p.read_text(encoding="utf-8")
    a = s.index("  var PREFS =")
    b = s.index("  // The same disclosure controller", a)
    s = s[:a] + """  // One preference owner; staged native edition only.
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

""" + s[b:]
    s = require_replace(s, "preferences:preferences,setPreferences:setPreferences,getBookmark:getBookmark,setBookmark:setBookmark,", "")
    if "localStorage" in s or "gb:arena:music:preferences:v1" in s:
        raise ValueError("Unexpected second owner")
    p.write_text(s, encoding="utf-8")
    revisions[p.name] = digest(p)
    for rel in sorted(OVERVIEWS):
        p = music / rel
        s = p.read_text(encoding="utf-8")
        s, n = re.subn(r"<script>\s*try \{\s*var a=JSON\.parse\(localStorage\.getItem\(.*?</script>", "", s, flags=re.S)
        if n != 1:
            raise ValueError(f"Unexpected preference bootstrap: {rel}")
        link = '<link rel="stylesheet" href="/fonts/fonts.css">'
        s = require_replace(s, link, f'<script src="/js/reader-preferences-head.js?v={head}"></script>\n'+link)
        s, n = re.subn(r'(<script src="[^"]*preview-ui\.js[^"]*"></script>)', f'<script src="/js/reader-preferences.js?v={runtime}"></script>\n'+r'\1', s)
        if n != 1:
            raise ValueError(f"Unexpected overview runtime: {rel}")
        for filename, rev in revisions.items():
            s, count = revise_link(s, filename, rev)
            if filename == "preview-ui.js" and count != 1:
                raise ValueError(f"Missing overview runtime: {rel}")
        if "gb:arena:music:preferences:v1" in s or "data-theme=" in s:
            raise ValueError(f"Second preference owner remains: {rel}")
        p.write_text(s, encoding="utf-8")
    return revisions
