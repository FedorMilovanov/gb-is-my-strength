"""Exercise the W11 staging transformation without Astro or network access."""
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from stage_music import ARTICLE, LEGACY_READER, NATIVE_ROUTE, OVERVIEWS, preview_html, stage_music


class RoutingContract(unittest.TestCase):
    def test_links_preserve_suffix_and_external_target(self):
        html = '<meta name="robots" content="noindex, nofollow"><body><a href="../history/iustin.html?q=1#sources">A</a><a href="https://example.com/history/iustin.html">B</a></body>'
        result, count = preview_html(html, 'psalms/index.html')
        self.assertEqual(count, 1)
        self.assertIn(f'href="{NATIVE_ROUTE}?q=1#sources"', result)
        self.assertIn('href="https://example.com/history/iustin.html"', result)
        self.assertIn('<body data-pagefind-ignore="all">', result)

    def test_fail_closed_missing_noindex(self):
        with self.assertRaises(ValueError):
            preview_html('<body><a href="history/iustin.html">A</a></body>', 'index.html')

    def test_fail_closed_indexable_body(self):
        with self.assertRaises(ValueError):
            preview_html('<meta name="robots" content="noindex"><body data-pagefind-body><a href="history/iustin.html">A</a></body>', 'index.html')

    def test_staged_topology_and_body_preservation(self):
        with TemporaryDirectory() as tmp:
            root = Path(tmp)
            source, static = root / 'source', root / 'public' / 'music'
            body_file = root / 'src' / 'components' / 'music-native-preview' / 'iustin-demo.html'
            payload = '<h2 id="sources">Источники</h2><p>Текст</p>'
            for rel in OVERVIEWS:
                p = source / rel
                p.parent.mkdir(parents=True, exist_ok=True)
                href = ARTICLE if rel == 'index.html' else '../' + ARTICLE
                p.write_text(f'<meta name="robots" content="noindex"><body><a href="{href}">A</a></body>', encoding='utf-8')
            for rel in LEGACY_READER | {ARTICLE, 'img/cover.jpg'}:
                p = source / rel
                p.parent.mkdir(parents=True, exist_ok=True)
                p.write_text(f'<article class="rd-body">{payload}</article>' if rel == ARTICLE else 'asset', encoding='utf-8')
            counts = stage_music(source, static, body_file)
            self.assertEqual(counts, {rel: 1 for rel in OVERVIEWS})
            self.assertEqual({p.relative_to(static).as_posix() for p in static.rglob('*.html')}, OVERVIEWS)
            self.assertEqual(body_file.read_text(encoding='utf-8'), payload)
            self.assertTrue((source / ARTICLE).is_file())
            self.assertFalse(any((static / rel).exists() for rel in LEGACY_READER))
            self.assertTrue((static / 'img/cover.jpg').is_file())
            self.assertTrue(all(NATIVE_ROUTE in (static / rel).read_text(encoding='utf-8') for rel in OVERVIEWS))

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
