"""Test the W13 single-route and canonical preference-owner staging contract."""
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
import sys
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "music-worship-arena/native-preview"))
from stage_music import (
    ARTICLE, LEGACY_READER, NATIVE_ROUTE, OVERVIEWS, PREFERENCE_KEY,
    bind_canonical_preview_js, bind_canonical_theme_css,
    bind_canonical_theme_html, preview_html, stage_music,
)

BOOTSTRAP = """<script>
try {
  var a=JSON.parse(localStorage.getItem('gb:arena:music:preferences:v1')||'{}')||{};
  var c=JSON.parse(localStorage.getItem('gb:reader-preferences:v1')||'{}')||{};
  document.documentElement.setAttribute('data-theme',a.theme||c.theme||'light');
} catch (_) {}
</script>"""

PREVIEW_JS = """(function () {
  'use strict';
  var root = document.documentElement;
  var PREFS = 'gb:arena:music:preferences:v1';
  function preferences() { return {}; }
  function setPreferences(patch) { return {}; }
  function getBookmark(id) { return false; }
  function setBookmark(id, value) {}
  // The same disclosure controller owns both navigation bars, without competing listeners.
  var disclosures = [];
  function openDialog() {}
  function closeDialog() {}
  window.GBMusicPreview = {preferences:preferences,setPreferences:setPreferences,getBookmark:getBookmark,setBookmark:setBookmark,openDialog:openDialog,closeDialog:closeDialog};
})();"""

def overview_fixture(rel, href):
    return f'''<!doctype html>
<html lang="ru"><head>
<meta name="robots" content="noindex, nofollow">
{BOOTSTRAP}
<link rel="stylesheet" href="/fonts/fonts.css">
</head><body>
<a href="{href}">Article</a>
<select id="editionTheme"></select>
<script src="../js/preview-ui.js?v=test"></script>
</body></html>'''


class RoutingContract(unittest.TestCase):
    def test_links_preserve_suffix_and_external_target(self):
        html = '<meta name="robots" content="noindex, nofollow"><body><a href="../history/iustin.html?q=1#sources">A</a><a href="https://example.com/history/iustin.html">B</a></body>'
        result, count = preview_html(html, 'psalms/index.html')
        self.assertEqual(count, 1)
        self.assertIn(f'href="{NATIVE_ROUTE}?q=1#sources"', result)
        self.assertIn('href="https://example.com/history/iustin.html"', result)
        self.assertIn('<body data-pagefind-ignore="all">', result)

    def test_existing_native_target_retains_query_anchor(self):
        html = overview_fixture('index.html', NATIVE_ROUTE + '?q=1#sources')
        result, count = preview_html(html, 'index.html')
        self.assertEqual(count, 1)
        self.assertIn(NATIVE_ROUTE + '?q=1#sources', result)

    def test_fail_closed_missing_noindex(self):
        with self.assertRaises(ValueError):
            preview_html('<body><a href="history/iustin.html">A</a></body>', 'index.html')

    def test_fail_closed_indexable_body(self):
        with self.assertRaises(ValueError):
            preview_html('<meta name="robots" content="noindex"><body data-pagefind-body><a href="history/iustin.html">A</a></body>', 'index.html')

    def test_canonical_theme_html_order_and_legacy_removal(self):
        html = overview_fixture('index.html', 'history/iustin.html')
        result = bind_canonical_theme_html(html, 'index.html')
        self.assertNotIn(PREFERENCE_KEY, result)
        self.assertNotIn('data-theme=', result)
        self.assertLess(result.index('reader-preferences-head.js'), result.index('/fonts/fonts.css'))
        self.assertLess(result.index('reader-preferences.js'), result.index('preview-ui.js'))
        self.assertIn('data-pagefind-ignore="all"', preview_html(html, 'index.html')[0])

    def test_canonical_theme_preserves_generated_font_revision(self):
        html = overview_fixture('index.html', 'history/iustin.html').replace('/fonts/fonts.css"', '/fonts/fonts.css?v=14332eea"')
        result = bind_canonical_theme_html(html, 'index.html')
        self.assertIn('/fonts/fonts.css?v=14332eea"', result)
        self.assertLess(result.index('reader-preferences-head.js'), result.index('/fonts/fonts.css'))
        with self.assertRaises(ValueError):
            bind_canonical_theme_html(html.replace('14332eea', 'invalid'), 'index.html')

    def test_canonical_css_uses_only_reader_theme(self):
        css = 'html[data-theme="dark"] .a{color:red}[data-theme-set]{display:block}'
        result, count = bind_canonical_theme_css(css, 'dept.css')
        self.assertEqual(count, 1)
        self.assertIn('html[data-reader-theme="dark"]', result)
        self.assertIn('[data-theme-set]', result)
        self.assertNotIn('html[data-theme=', result)

    def test_canonical_preview_runtime_keeps_dialog_only(self):
        result = bind_canonical_preview_js(PREVIEW_JS)
        self.assertNotIn(PREFERENCE_KEY, result)
        self.assertNotIn('function preferences(', result)
        self.assertNotIn('function setPreferences(', result)
        self.assertIn('window.GBMusicPreview = {openDialog:openDialog,closeDialog:closeDialog};', result)
        self.assertIn('owner.setTheme(editionTheme.value', result)
        self.assertIn('owner.subscribe(sync)', result)

    def test_staged_w07_topology_body_and_canonical_owner(self):
        with TemporaryDirectory() as tmp:
            root = Path(tmp)
            source, static = root / 'source', root / 'public' / 'music'
            body_file = root / 'src' / 'components' / 'music-native-preview' / 'IustinArticleBody.astro'
            payload = '<h2 id="sources">Источники</h2><p>Текст</p><a href="/about/">О проекте</a>'
            for rel in OVERVIEWS:
                p = source / rel
                p.parent.mkdir(parents=True, exist_ok=True)
                href = ARTICLE if rel == 'index.html' else '../' + ARTICLE
                p.write_text(overview_fixture(rel, href), encoding='utf-8')
            for rel in LEGACY_READER | {'img/cover.jpg'}:
                p = source / rel
                p.parent.mkdir(parents=True, exist_ok=True)
                p.write_text('asset', encoding='utf-8')
            for rel in ('css/dept.css', 'psalms/css/main.css'):
                p = source / rel
                p.parent.mkdir(parents=True, exist_ok=True)
                p.write_text('html[data-theme="dark"] .a{color:red}', encoding='utf-8')
            js = source / 'js/preview-ui.js'
            js.parent.mkdir(parents=True, exist_ok=True)
            js.write_text(PREVIEW_JS, encoding='utf-8')

            tracked_body = root / 'tracked' / 'IustinArticleBody.astro'
            tracked_body.parent.mkdir(parents=True, exist_ok=True)
            tracked_body.write_text(payload, encoding='utf-8')
            legacy = root / "archived-article.html"
            legacy.write_text(f'<article class="rd-body">{payload}</article>', encoding="utf-8")
            counts = stage_music(source, static, body_file, tracked_body, legacy)
            self.assertEqual(counts, {rel: 1 for rel in OVERVIEWS})
            self.assertEqual({p.relative_to(static).as_posix() for p in static.rglob('*.html')}, OVERVIEWS)
            self.assertEqual(body_file.read_text(encoding='utf-8'), payload)
            self.assertFalse((source / ARTICLE).exists())
            self.assertTrue(legacy.is_file())
            self.assertFalse(any((static / rel).exists() for rel in LEGACY_READER))
            self.assertTrue((static / 'img/cover.jpg').is_file())
            self.assertTrue(all(NATIVE_ROUTE in (static / rel).read_text(encoding='utf-8') for rel in OVERVIEWS))
            self.assertTrue(all('reader-preferences-head.js' in (static / rel).read_text(encoding='utf-8') for rel in OVERVIEWS))
            self.assertTrue(all('reader-preferences.js' in (static / rel).read_text(encoding='utf-8') for rel in OVERVIEWS))
            self.assertNotIn(PREFERENCE_KEY, (static / 'js/preview-ui.js').read_text(encoding='utf-8'))
            self.assertIn('data-reader-theme=', (static / 'css/dept.css').read_text(encoding='utf-8'))
            self.assertIn('data-reader-theme=', (static / 'psalms/css/main.css').read_text(encoding='utf-8'))

    def test_reject_unknown_html(self):
        with TemporaryDirectory() as tmp:
            source = Path(tmp) / 'source'
            source.mkdir()
            (source / 'unexpected.html').write_text('unexpected', encoding='utf-8')
            with self.assertRaises(ValueError):
                stage_music(source, Path(tmp) / 'public', Path(tmp) / 'body.html')
            self.assertFalse((Path(tmp) / 'public').exists())


if __name__ == '__main__':
    unittest.main(verbosity=2)
