#!/usr/bin/env python3
"""Regression tests for the mandatory authored Journal PDF completeness floor."""
import importlib.util
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

SPEC = importlib.util.spec_from_file_location(
    "journal_print_pdf", Path(__file__).with_name("journal-print-pdf.py"))
PDF = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(PDF)

KEYS = {f"history/{paper}/{theme}/{mode}" for paper in ("A4", "Letter")
        for theme in ("light", "dark") for mode in ("js", "nojs")}
KEY = "history/A4/light/js"


class WordFloorTest(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.path = self.root / "data" / "journal-print-word-floor.json"
        self.path.parent.mkdir()

    def write(self, payload):
        self.path.write_text(json.dumps(payload), encoding="utf-8")

    def test_committed_registry(self):
        self.assertEqual(set(PDF.word_floor()), KEYS)

    def test_valid_registry(self):
        floors = {key: 3659 for key in KEYS}
        self.write({"floors": floors})
        self.assertEqual(PDF.word_floor(self.path), floors)

    def test_missing_registry(self):
        with self.assertRaisesRegex(ValueError, "Invalid PDF word-floor registry"):
            PDF.word_floor(self.path)

    def test_malformed_registry(self):
        self.path.write_text("{", encoding="utf-8")
        with self.assertRaisesRegex(ValueError, "Invalid PDF word-floor registry"):
            PDF.word_floor(self.path)

    def test_invalid_shapes_and_values(self):
        floors = {key: 3659 for key in KEYS}
        variants = [[], {}, {"floors": []},
                    {"floors": {k: v for k, v in floors.items() if k != KEY}},
                    {"floors": {**floors, "history/unknown/light/js": 3659}}]
        variants += [{"floors": {**floors, KEY: value}}
                     for value in (0, -1, True, 3659.0, "3659", None)]
        for payload in variants:
            with self.subTest(payload=payload):
                self.write(payload)
                with self.assertRaisesRegex(ValueError, "Invalid PDF word-floor registry"):
                    PDF.word_floor(self.path)

    def test_analyze_fails_before_inspection(self):
        self.write({"floors": {}})
        with patch.object(PDF, "ROOT", self.root), patch.object(PDF, "inspect") as inspect:
            report = PDF.analyze({"head": "fixture", "cases": []})
        inspect.assert_not_called()
        self.assertEqual(report["cases"], [])
        self.assertIn("Invalid PDF word-floor registry", report["problems"][0])

    @patch.dict("os.environ", {"GITHUB_ACTIONS": "false"})
    def test_authored_threshold_is_unchanged(self):
        self.write({"floors": {key: 3659 for key in KEYS}})
        case = {"kind": "history", "paper": "A4", "theme": "light",
                "javaScriptEnabled": True, "pdf": "fixture.pdf",
                "dom": {"companion": {"title": "fixture"}}}
        valid = {"paperSizeCorrect": True, "allPagesHaveText": True,
                 "headingFirstPage": True, "companionTogether": True,
                 "missingSourceTitles": [], "missingSourceBoundaries": [],
                 "printedScreenControls": [], "sourceTitles": 1,
                 "sourceBoundaries": 1, "reviewWarningFirstPage": None,
                 "holdPrinted": False, "rawResearchHandoffUrlPrinted": False,
                 "internalResearchWordingPrinted": False, "lastPageWords": 83}
        for words, should_fail in ((3275, True), (3604, True), (3605, False), (3659, False)):
            with self.subTest(words=words), patch.object(PDF, "ROOT", self.root), \
                 patch.object(PDF, "inspect", return_value={**valid, "totalPageWords": words}):
                report = PDF.analyze({"head": "fixture", "cases": [case]})
                failures = report["cases"][0]["failures"]
                self.assertEqual(any("printed word total collapsed" in f for f in failures), should_fail)


if __name__ == "__main__":
    unittest.main(verbosity=2)
