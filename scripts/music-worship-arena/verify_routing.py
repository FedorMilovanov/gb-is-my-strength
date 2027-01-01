"""Test the W13 single-route and canonical preference-owner staging contract."""
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
import hashlib
import json
import re
import sys
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "music-worship-arena/native-preview"))
from stage_music import (
    ARTICLE, LEGACY_READER, NATIVE_ROUTE, OVERVIEWS, PREFERENCE_KEY,
    bind_canonical_preview_js, bind_canonical_theme_css,
    bind_canonical_theme_html, preview_html, stage_music, verify_editorial_body, editorial_word_count,
)

CANONICAL_HEAD = '<script src="/js/reader-preferences-head.js?v=12345678"></script>\n<link rel="stylesheet" href="/css/reader-preferences.css?v=12345678">'
PREVIEW_JS = """(function () {
  var owner = window.GBReaderPreferences;
  var editionTheme = document.getElementById('editionTheme');
  function sync(prefs) { editionTheme.value = prefs.theme; }
  owner.subscribe(sync);
  owner.setTheme(editionTheme.value, {source:'music-edition'});
  var runtime = window.OverlayRuntime;
  function openDialog() {}
  function closeDialog() {}
  window.GBMusicPreview = {openDialog:openDialog,closeDialog:closeDialog};
})();"""

def overview_fixture(rel, href):
    return f'''<!doctype html>
<html lang="ru"><head>
<meta charset="utf-8">
{CANONICAL_HEAD}
<meta name="robots" content="noindex, nofollow">
<link rel="stylesheet" href="/fonts/fonts.css?v=14332eea">
</head><body data-pagefind-ignore="all">
<a href="{href}">Article</a>
<select id="editionTheme"></select>
<script src="/js/site-utils.js?v=12345678"></script>
<script src="/js/reader-preferences.js?v=12345678"></script>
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

    def test_canonical_theme_html_no_rewrite(self):
        html = overview_fixture('index.html', NATIVE_ROUTE)
        result = bind_canonical_theme_html(html, 'index.html')
        self.assertEqual(html, result)
        self.assertNotIn(PREFERENCE_KEY, result)
        self.assertLess(result.index('reader-preferences-head.js'), result.index('/fonts/fonts.css'))
        self.assertLess(result.index('reader-preferences.js'), result.index('preview-ui.js'))
        self.assertEqual(preview_html(html, 'index.html'), (html, 1))

    def test_canonical_theme_rejects_bad_asset_revision(self):
        html = overview_fixture('index.html', NATIVE_ROUTE)
        for invalid in ('invalid', '123456789', ''):
            with self.subTest(invalid=invalid):
                with self.assertRaises(ValueError):
                    bind_canonical_theme_html(html.replace('14332eea', invalid), 'index.html')
        with self.assertRaises(ValueError):
            bind_canonical_theme_html(html.replace(CANONICAL_HEAD, CANONICAL_HEAD + CANONICAL_HEAD), 'index.html')

    def test_canonical_css_uses_only_reader_theme(self):
        css = 'html[data-reader-theme="dark"] .a{color:red}[data-theme-set]{display:block}'
        result, count = bind_canonical_theme_css(css, 'dept.css')
        self.assertEqual(count, 1)
        self.assertEqual(result, css)
        with self.assertRaises(ValueError):
            bind_canonical_theme_css(css.replace('data-reader-theme=', 'data-theme='), 'dept.css')

    def test_canonical_preview_runtime_keeps_dialog_only(self):
        result = bind_canonical_preview_js(PREVIEW_JS)
        self.assertEqual(result, PREVIEW_JS)
        self.assertNotIn(PREFERENCE_KEY, result)
        self.assertIn('window.GBMusicPreview = {openDialog:openDialog,closeDialog:closeDialog};', result)
        with self.assertRaises(ValueError):
            bind_canonical_preview_js(PREVIEW_JS + 'localStorage.setItem("other", "x");')
        with self.assertRaises(ValueError):
            bind_canonical_preview_js(PREVIEW_JS.replace('window.OverlayRuntime','window.IndependentRuntime'))

    def test_legacy_html_theme_bootstrap_rejected(self):
        html = overview_fixture('index.html', NATIVE_ROUTE)
        with self.assertRaises(ValueError):
            bind_canonical_theme_html(html.replace('</head>', '<script>localStorage.getItem("theme");</script></head>'), 'index.html')
        with self.assertRaises(ValueError):
            bind_canonical_theme_html(html.replace('data-pagefind-ignore="all"', 'data-theme="dark"'), 'index.html')

    def test_staged_w07_topology_body_and_canonical_owner(self):
        with TemporaryDirectory() as tmp:
            root = Path(tmp)
            source, static = root / 'source', root / 'public' / 'music'
            body_file = root / 'src' / 'components' / 'music-native-preview' / 'IustinArticleBody.astro'
            payload = '<h2 id="sources">Источники</h2><p>Текст</p><a href="/about/">О проекте</a>'
            for rel in OVERVIEWS:
                p = source / rel
                p.parent.mkdir(parents=True, exist_ok=True)
                href = NATIVE_ROUTE
                p.write_text(overview_fixture(rel, href), encoding='utf-8')
            for rel in LEGACY_READER | {'img/cover.jpg'}:
                p = source / rel
                p.parent.mkdir(parents=True, exist_ok=True)
                p.write_text('asset', encoding='utf-8')
            for rel in ('css/dept.css', 'psalms/css/main.css'):
                p = source / rel
                p.parent.mkdir(parents=True, exist_ok=True)
                p.write_text('html[data-reader-theme="dark"] .a{color:red}', encoding='utf-8')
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
            self.assertTrue(all((source / rel).read_bytes() == (static / rel).read_bytes() for rel in OVERVIEWS | {'css/dept.css', 'psalms/css/main.css', 'js/preview-ui.js'}))
            self.assertTrue(all('reader-preferences-head.js' in (static / rel).read_text(encoding='utf-8') for rel in OVERVIEWS))
            self.assertTrue(all('reader-preferences.js' in (static / rel).read_text(encoding='utf-8') for rel in OVERVIEWS))
            self.assertNotIn(PREFERENCE_KEY, (static / 'js/preview-ui.js').read_text(encoding='utf-8'))
            self.assertIn('data-reader-theme=', (static / 'css/dept.css').read_text(encoding='utf-8'))
            self.assertIn('data-reader-theme=', (static / 'psalms/css/main.css').read_text(encoding='utf-8'))

    def test_reject_noncanonical_source_before_copy(self):
        with TemporaryDirectory() as tmp:
            root = Path(tmp)
            source, static = root / 'source', root / 'public'
            for rel in OVERVIEWS:
                p = source / rel
                p.parent.mkdir(parents=True, exist_ok=True)
                p.write_text(overview_fixture(rel, NATIVE_ROUTE).replace(' data-pagefind-ignore="all"', ''), encoding='utf-8')
            legacy, canonical = root / 'legacy.html', root / 'body.astro'
            legacy.write_text('<article class="rd-body"><p>Body</p></article>', encoding='utf-8')
            canonical.write_text('<p>Body</p>', encoding='utf-8')
            with self.assertRaisesRegex(ValueError, 'implicit staging rewrite'):
                stage_music(source, static, root / 'out/body.astro', canonical, legacy)
            self.assertFalse(static.exists())

    def test_versioned_editorial_body_and_immutable_history(self):
        repo = Path(__file__).resolve().parents[2]
        legacy = repo / "scripts/music-worship-arena/fixtures/iustin-legacy.html"
        canonical = repo / "src/components/music-native-preview/IustinArticleBody.astro"
        contract = repo / "music-worship-arena/native-preview/iustin-editorial-contract.json"
        current = canonical.read_text(encoding="utf-8")
        self.assertEqual(verify_editorial_body(legacy, canonical, contract), current)
        with self.assertRaisesRegex(ValueError, "differs from"):
            verify_editorial_body(legacy, canonical)
        spec = json.loads(contract.read_text(encoding="utf-8"))
        revision = spec
        digests = set()
        while revision:
            self.assertNotIn(revision["activeBodySha256"], digests)
            digests.add(revision["activeBodySha256"])
            revision = revision.get("previousDraft") or revision.get("earlierDraft")
        self.assertGreaterEqual(len(digests), 4)
        self.assertEqual((spec["wordCount"], spec["wordsPerMinute"], spec["readingMinutes"]), (3727, 180, 21))
        config = canonical.parent / "series/musicSeriesConfig.ts"
        declared = re.findall(r"^export\s+const\s+readingMinutes\s*=\s*(\d+)\s*;", config.read_text(encoding="utf-8"), re.MULTILINE)
        self.assertEqual(declared, [str(spec["readingMinutes"])])
        with TemporaryDirectory() as tmp:
            root = Path(tmp)
            archive, body, pin = root / "legacy.html", root / "body.astro", root / "pin.json"
            archive.write_bytes(legacy.read_bytes())
            body.write_bytes(canonical.read_bytes())
            def check(specification, expected):
                pin.write_text(json.dumps(specification), encoding="utf-8")
                with self.assertRaisesRegex(ValueError, expected):
                    verify_editorial_body(archive, body, pin)
            body.write_bytes(canonical.read_bytes() + b" ")
            check(spec, "activeBodySha256")
            body.write_bytes(canonical.read_bytes())
            archive.write_bytes(legacy.read_bytes() + b" ")
            check(spec, "historicalFixtureSha256")
            archive.write_bytes(legacy.read_bytes())
            check(dict(spec, historicalBodySha256="0"*64), "historicalBodySha256")
            check(dict(spec, state="approved"), "Unsupported")
            check(dict(spec, anchors=spec["anchors"][::-1]), "anchor identity")
            check(dict(spec, historicalAnchors=[]), "anchor identity")
            for changed in (current.replace('id="singing"', 'id="renamed"'),
                            current.replace('id="table"', 'id="voices"')):
                body.write_bytes(changed.encode())
                check(dict(spec, anchors=re.findall(r'\bid="([^"]+)"', changed),
                           activeBodySha256=hashlib.sha256(body.read_bytes()).hexdigest()), "anchor identity")
            body.write_bytes(canonical.read_bytes())
            for wrong_minutes in (spec["readingMinutes"] - 1, spec["readingMinutes"] + 1):
                check(dict(spec, readingMinutes=wrong_minutes), "reading estimate")
            check(dict(spec, wordCount=spec["wordCount"]+1), "reading estimate")
            changed = current.replace('class="demo-note"', 'class="other"')
            self.assertNotEqual(changed, current)
            body.write_text(changed, encoding="utf-8", newline="\n")
            check(dict(spec, activeBodySha256=hashlib.sha256(body.read_bytes()).hexdigest()), "draft marker")
            changed = current + '<a href="missing.html">x</a>'
            body.write_text(changed, encoding="utf-8", newline="\n")
            check(dict(spec, activeBodySha256=hashlib.sha256(body.read_bytes()).hexdigest()), "relative assets")

    def test_reject_unknown_html(self):
        with TemporaryDirectory() as tmp:
            source = Path(tmp) / 'source'
            source.mkdir()
            (source / 'unexpected.html').write_text('unexpected', encoding='utf-8')
            with self.assertRaises(ValueError):
                stage_music(source, Path(tmp) / 'public', Path(tmp) / 'body.html')
            self.assertFalse((Path(tmp) / 'public').exists())


class MusicEdition(unittest.TestCase):
    repo = Path(__file__).resolve().parents[2]
    base = repo / 'music-worship-arena/music'
    components = repo / 'src/components/music-native-preview'

    def test_collections_and_local_navigation(self):
        hub = (self.base / 'index.html').read_text(encoding="utf-8")
        psalms = (self.base / 'psalms/index.html').read_text(encoding="utf-8")
        self.assertNotIn('href="css/home.css', hub)
        self.assertIn('href="css/music-home.css?v=', hub)
        self.assertTrue((self.base / 'css/music-home.css').is_file())
        self.assertEqual(hub.count('<a class="h-row__link"'), 11)
        self.assertNotIn('aria-disabled="true"', hub)
        self.assertNotIn('h-row--soon', hub)
        self.assertEqual(hub.count('class="h-epoch"'), 8)
        self.assertEqual(hub.count('class="h-article__card d-reveal"'), 3)
        self.assertEqual(psalms.count('class="toc-row"'), 10)
        for anchor in ('gimny', 'authors', 'russian-hymnody'):
            self.assertIn(f'href="psalms/index.html#{anchor}"', hub)
            self.assertIn(f'class="toc-row" href="#{anchor}"', psalms)
        for rel in OVERVIEWS:
            source = (self.base / rel).read_text(encoding="utf-8")
            self.assertEqual(preview_html(source, rel)[0], source)
            bind_canonical_theme_html(source, rel)
            ids = re.findall(r'\sid="([^"]+)"', source)
            self.assertEqual(len(ids), len(set(ids)), rel)
            for anchor in re.findall(r'href="#([^"]+)"', source):
                self.assertIn(anchor, ids, rel)
        self.assertEqual(re.findall(r'Книга [IV]+ · Пс\. (\d+–\d+)', psalms),
                         ["1–40", "41–71", "72–88", "89–105", "106–150"])
        for wrong in ("Госполя", "антифональный параллелизм", "Октослов"):
            self.assertNotIn(wrong, psalms)

    def test_all_native_routes_excluded(self):
        hub = (self.base / 'index.html').read_text(encoding="utf-8")
        own = json.loads((self.repo / 'migration/page-ownership.json').read_text(encoding="utf-8"))["routes"]
        frame = (self.components / 'MusicArticle.astro').read_text(encoding="utf-8")
        self.assertIn('data-music-preview="private"', frame)
        self.assertNotIn('<body data-pagefind-ignore', frame)
        self.assertIn('data-reader-cover-fit="contain"', frame)
        self.assertIn('</div>\n          <figcaption class="cantus-origin">', frame)
        self.assertIn('name="robots" content="noindex, nofollow, noarchive"', frame)
        self.assertEqual(frame.count("<SeriesReaderChrome "), 1)
        for slug in ('iustin', 'veni-emmanuel', 'golos-obshchiny'):
            route = f'/music-native-preview/{slug}/'
            source = f'src/pages/music-native-preview/{slug}/index.astro'
            self.assertIn(f'href="{route}"', hub)
            self.assertIn("<MusicArticle", (self.repo / source).read_text(encoding="utf-8"))
            self.assertEqual(own[route], dict(owner='astro-noindex', source=source, status='build-only', risk=2))
            profile = json.loads((self.repo / f'data/route-profiles/music-native-preview-{slug}.json').read_text(encoding='utf-8'))
            self.assertEqual((profile['route'], profile['source'], profile['currentStatus']), (route, source, 'build-only'))
            self.assertEqual(profile['publicationContract']['participatesIn'], [])

    def test_psalter_guided_reading(self):
        page = (self.base / "psalms/index.html").read_text(encoding="utf-8")
        section = page.split('id="audio">', 1)[1].split('</section>', 1)[0]
        self.assertNotRegex(page, "Аудиоархив|аудио пока нет|В подготовке|<audio")
        self.assertEqual(section.count('class="audio-topic reveal"'), 3)
        exercises = re.findall(r'href="/music-native-preview/([^/]+)/#([^"]+)"', section)
        self.assertEqual(exercises, [("iustin", "sunday"), ("golos-obshchiny", "psalm-118"),
                                     ("veni-emmanuel", "israel")])
        for (_, anchor), stem in zip(exercises, ("Iustin", "Congregation", "Veni")):
            body = (self.components / (stem + "ArticleBody.astro")).read_text(encoding="utf-8")
            self.assertEqual(body.count(f'<h2 id="{anchor}">'), 1)
        self.assertNotIn('width="1200" height="750"', page)
        self.assertIn('src="../covers/forum.jpg"', page)
        self.assertEqual(page.count('class="plate plate--facsimile"'), 5)
        cfg = (self.components / "series/musicSeriesConfig.ts").read_text(encoding="utf-8")
        minutes = re.search(r'export const readingMinutes = (\d+);', cfg).group(1)
        self.assertIn(f'Ранняя Церковь · {minutes} мин чтения', page)

    def test_overview_image_provenance(self):
        from html import escape

        inventory = json.loads((self.base.parent / "overview-images.json").read_text(encoding="utf-8"))
        pages = {name: (self.base / name).read_text(encoding="utf-8") for name in OVERVIEWS}
        archive = {"psalms/img/genevan-psalter-1562-psalm-1.jpg", "psalms/img/walter-1524-frame-0013.jpg"}
        actual = {f.relative_to(self.base).as_posix() for folder in ("img", "psalms/img")
                  for f in (self.base / folder).iterdir() if f.is_file()}
        self.assertEqual(actual, set(inventory) | archive)
        self.assertEqual(len(inventory), 10)
        for key, item in inventory.items():
            with self.subTest(asset=key):
                self.assertEqual(key, item["file"])
                data = (self.base / key).read_bytes()
                self.assertTrue(data.startswith(b"\xff\xd8"))
                self.assertEqual(hashlib.sha256(data).hexdigest(), item["sha256"])
                self.assertTrue(item["credit"] and item["rights"] and item["processing"])
                self.assertRegex(item["sourceSha256"], r"^[a-f0-9]{64}$")
                self.assertTrue(item["source"].startswith("https://"))
                used = [html for html in pages.values() if Path(key).name in html and
                        (key.endswith("-og.jpg") or any(Path(key).name in tag
                         for tag in re.findall(r"<img [^>]+>", html)))]
                self.assertTrue(used)
                for html in used:
                    self.assertIn('href="' + escape(item["record"]) + '"', html)
                if key.endswith("-og.jpg"):
                    self.assertEqual((item["width"], item["height"]), (1200, 675))
                    self.assertIn('property="og:image" content="/music-worship-arena/music/' + key + '"', used[0])
                else:
                    tags = [tag for html in used for tag in re.findall(r"<img [^>]+>", html)
                            if Path(key).name in tag]
                    self.assertTrue(tags)
                    for tag in tags:
                        self.assertIn(f'width="{item["width"]}" height="{item["height"]}"', tag)
        for path in re.findall(r'data-img="([^"]+)"', pages["index.html"]):
            self.assertTrue((self.base / path).is_file(), path)

    def test_reading_estimate_ignores_sources_and_imprint(self):
        text = '<p>Слово и <em>песнь</em> 1710&nbsp;года.</p><h2 id="sources">Сноски</h2>'
        self.assertEqual(editorial_word_count(text + '<aside>Имя редактора</aside>'), 4)
        for malformed in (text + text, '<p>Ни одной границы</p>'):
            with self.assertRaisesRegex(ValueError, "sources boundary"):
                editorial_word_count(malformed)

    def test_series_cards_follow_each_article(self):
        hub = (self.base / 'index.html').read_text(encoding="utf-8")
        cards = re.findall(r'<a class="h-article__card d-reveal" href="/music-native-preview/([^/]+)/">\s*'
                           r'<div class="h-article__k">\s*<span class="d-over">[^<]+ · (\d+) мин</span>', hub)
        expected = []
        for slug, stem in (("iustin", "Iustin"), ("veni-emmanuel", "Veni"), ("golos-obshchiny", "Congregation")):
            text = (self.components / (stem + "ArticleBody.astro")).read_text(encoding="utf-8")
            self.assertEqual(text.count('class="demo-note"'), 1)
            self.assertLess(text.index('id="sources"'), text.index('class="demo-note"'))
            self.assertLess(text.index('id="sources"'), text.index('class="imprint-card"'))
            expected.append((slug, str((editorial_word_count(text) + 179) // 180)))
        self.assertEqual(cards, expected)

    def test_veni_citations_toc_and_duration(self):
        text = (self.components / "VeniArticleBody.astro").read_text(encoding="utf-8")
        cfg = (self.components / "series/musicSeriesConfig.ts").read_text(encoding="utf-8")
        toc = re.findall(r'<h2 id="([^"]+)"><span class="n">[^<]+</span>([^<]+)</h2>', text)
        self.assertEqual(len(toc), 10)
        self.assertEqual(toc, re.findall(r"href:'#([^']+)',label:'([^']+)'", cfg.split('[veniId]:')[1].split('[voiceId]:')[0]))
        self.assertEqual(text.count('class="demo-note"'), 1)
        count = editorial_word_count(text)
        self.assertEqual(count, 3211)
        self.assertIn(f"export const veniMinutes = {(count + 179) // 180};", cfg)
        self.assertNotRegex(text, r'<(audio|video|iframe|embed|object)\b')
        for locator in ("bible.by/syn/52/15/", "bsb10261880?page=276", "bsb11374120?page=92", "Latin 10581", "Latin 17436",
                        "ГХ94Я", "noty-bratstvo.org", ".pdf#page=9", ".pdf#page=140", "bub_gb_2E3Dya5ON5oC", "IA_jstor-3354823", "syn/23/8/", "syn/19/136/", "syn/53/11/",
                        "bJI8AAAAcAAJ&amp;pg=PA244", "5CcPAAAAIAAJ&amp;pg=PA336", "thesaurushymnol02danigoog", "mediaevalhymnsse00neal", "baptist-volga.ru"):
            self.assertIn(locator, text)


    def test_article_covers_share_one_record(self):
        from sync_covers import RECORDS, render_cards
        hub = (self.base / "index.html").read_text(encoding="utf-8")
        self.assertEqual(render_cards(hub), hub)
        records = json.loads(RECORDS.read_text(encoding="utf-8"))
        self.assertEqual(set(records), {"iustin", "veni-emmanuel", "golos-obshchiny"})
        self.assertEqual(len({art["sha256"] for art in records.values()}), 3)
        cfg = (self.components / "series/musicSeriesConfig.ts").read_text(encoding="utf-8")
        for slug, art in records.items():
            self.assertIn(f"hub + covers['{slug}'].file", cfg)
            self.assertTrue(all(art[k] for k in ("artist", "title", "date", "museum", "inventory",
                                                "record", "source", "rights", "context", "alt")))
            self.assertIn(f'width="{art["width"]}" height="{art["height"]}"', hub)
        with self.assertRaises(ValueError):
            render_cards(hub.replace('class="h-article__card d-reveal"', 'class="deleted"', 1))

    def test_local_historical_plates(self):
        native = self.components.parents[2] / "music-worship-arena/native-preview"
        records = json.loads((native / "plates.json").read_text(encoding="utf-8"))
        self.assertEqual(set(records), {"Iustin", "Veni", "Congregation"})
        self.assertEqual({p.name for p in (native / "plates").iterdir()},
                         {r["file"] for r in records.values()})
        for stem, r in records.items():
            body = (self.components / (stem + "ArticleBody.astro")).read_text(encoding="utf-8")
            data = (native / "plates" / r["file"]).read_bytes()
            self.assertEqual(hashlib.sha256(data).hexdigest(), r["sha256"])
            self.assertEqual(len(re.findall(r'<img\b', body, re.I)), 1)
            section = body.split('<h2 id="' + r['section'] + '">')[1].split('<h2')[0]
            self.assertIn(f'<img src="/music-worship-arena/music/plates/{r["file"]}" '
                          f'width="{r["width"]}" height="{r["height"]}"', section)
            self.assertRegex(section, r'<img [^>]*alt="[^"]+"')
            self.assertIn(f'<a href="{r["record"]}">Источник изображения</a>', section)
            self.assertTrue(r['credit'] and r['rights'] and r['original'].startswith('https://upload.wikimedia.org/'))

    def test_iustin_chapters_and_sources(self):
        article = (self.components / "IustinArticleBody.astro").read_text(encoding="utf-8")
        cfg = (self.components / "series/musicSeriesConfig.ts").read_text(encoding="utf-8")
        ids = re.findall(r'<h[23] id="([^"]+)"', article)
        self.assertEqual(ids, re.findall(r"href:'#([^']+)'", cfg.split('[pageId]:')[1].split('[veniId]:')[0]))
        for source in ("0127.htm", "01287.htm", "0104.htm", "0301.htm", "0404.htm",
                       "02092.htm", "syn/19/49/", "syn/65/2/", "syn/41/14/"):
            self.assertIn(source, article)

    def test_congregation_article(self):
        text = (self.components / "CongregationArticleBody.astro").read_text(encoding="utf-8")
        cfg = (self.components / "series/musicSeriesConfig.ts").read_text(encoding="utf-8")
        toc = re.findall(r'<h2 id="([^"]+)"><span class="n">[^<]+</span>([^<]+)</h2>', text)
        self.assertEqual(len(toc), 14)
        self.assertEqual(toc, re.findall(r"href:'#([^']+)',label:'([^']+)'", cfg.split('[voiceId]:')[1]))
        self.assertEqual(text.count('class="demo-note"'), 1)
        self.assertNotRegex(text, r'<(audio|video|iframe|embed|object)\b')
        count = editorial_word_count(text)
        self.assertEqual(count, 4449)
        self.assertIn(f"export const voiceMinutes = {(count + 179) // 180};", cfg)
        for locator in ("syn/42/1/", "syn/41/14/", "syn/44/16/", "syn/58/3/", "conf_09_libro",
                        "Clm 19408", "Hatton 48", "regula-benedicti/15/", "regula-benedicti/45/",
                        "regula-benedicti/20/", "regula-benedicti/21/", "the-most-important-instrument",
                        "110110.htm", "557-currie", "Gen_Psal_intro_Calvin", "briefdisc00marl",
                        "Benjamin%20Keach", "ivan_prohanov_", "syn/19/87/"):
            self.assertIn(locator, text)
        for rel in OVERVIEWS:
            source = (self.base / rel).read_text(encoding='utf-8')
            targets = re.findall(r'href="/music-native-preview/golos-obshchiny/#([^"]+)"', source)
            self.assertTrue(targets, rel)
            self.assertFalse(set(targets) - {key for key, label in toc}, rel)

    def test_every_chronology_and_index_target(self):
        hub = (self.base / "index.html").read_text(encoding="utf-8")
        articles = {"/music-native-preview/" + slug + "/": self.components / (stem + "ArticleBody.astro")
                    for slug, stem in [("iustin", "Iustin"), ("veni-emmanuel", "Veni"),
                                       ("golos-obshchiny", "Congregation")]}
        for cls, size in (("h-index", 11), ("h-epochs", 8)):
            section = hub.split('<section class="' + cls + '"', 1)[1].split('</section>', 1)[0]
            selector = ' class="h-row__link"' if cls == 'h-index' else ''
            hrefs = re.findall('<a' + selector + ' href="([^"]+)"', section)
            self.assertEqual(len(hrefs), size)
            self.assertEqual(len(set(hrefs)), size)
            for href in hrefs:
                slug, _, frag = href.partition('#')
                self.assertIn(slug, [*articles, 'ot/index.html', 'psalms/index.html'])
                doc = articles.get(slug, self.base / slug).read_text(encoding='utf-8')
                if frag:
                    self.assertEqual(doc.count(f'id="{frag}"'), 1, href)


if __name__ == '__main__':
    unittest.main(verbosity=2)
