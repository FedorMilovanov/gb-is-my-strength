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


class FakeStructureDocument:
    def __init__(self, objects, toc=None):
        self.objects = objects
        self.toc = [] if toc is None else toc

    def pdf_catalog(self):
        return 1

    def xref_get_key(self, xref, key):
        return self.objects.get(xref, {}).get(key, ("null", "null"))

    def get_toc(self):
        return self.toc


def valid_structure_objects():
    return {
        1: {
            "StructTreeRoot": ("xref", "2 0 R"),
            "MarkInfo": ("dict", "<</Type/MarkInfo/Marked true>>"),
            "Lang": ("string", "ru"),
        },
        2: {"Type": ("name", "/StructTreeRoot"), "K": ("xref", "3 0 R")},
        3: {
            "Type": ("name", "/StructElem"),
            "S": ("name", "/Document"),
            "K": ("array", "[4 0 R 5 0 R]"),
        },
        4: {
            "Type": ("name", "/StructElem"),
            "S": ("name", "/Figure"),
            "Alt": ("string", "Обложка документа"),
            "K": ("int", "1"),
        },
        5: {
            "Type": ("name", "/StructElem"),
            "S": ("name", "/Figure"),
            "Alt": ("string", "Диаграмма финансовых результатов"),
            "K": ("int", "2"),
        },
    }


class StructureTreeTest(unittest.TestCase):
    def test_valid_tagged_structure(self):
        result = PDF.inspect_structure(FakeStructureDocument(valid_structure_objects()), "journal")
        self.assertTrue(result["taggedPdf"])
        self.assertEqual(result["documentLanguage"], "ru")
        self.assertEqual(result["figureCount"], 2)
        self.assertEqual(result["figureMissingAlt"], 0)
        self.assertEqual(result["nestedFigureCount"], 0)
        self.assertEqual(result["structureProblems"], [])

    def test_missing_figure_alt_fails_closed(self):
        objects = valid_structure_objects()
        objects[5].pop("Alt")
        result = PDF.inspect_structure(FakeStructureDocument(objects), "journal")
        self.assertEqual(result["figureMissingAlt"], 1)
        self.assertTrue(any("missing non-empty /Alt" in problem for problem in result["structureProblems"]))

    def test_nested_figure_fails_closed(self):
        objects = valid_structure_objects()
        objects[3]["K"] = ("xref", "4 0 R")
        objects[4]["K"] = ("xref", "5 0 R")
        result = PDF.inspect_structure(FakeStructureDocument(objects), "journal")
        self.assertEqual(result["nestedFigureCount"], 1)
        self.assertTrue(any("nested Figure" in problem for problem in result["structureProblems"]))

    def test_untagged_or_wrong_language_fails_closed(self):
        objects = valid_structure_objects()
        objects[1].pop("StructTreeRoot")
        result = PDF.inspect_structure(FakeStructureDocument(objects), "journal")
        self.assertFalse(result["taggedPdf"])
        self.assertTrue(any("missing /StructTreeRoot" in problem for problem in result["structureProblems"]))
        objects = valid_structure_objects()
        objects[1]["Lang"] = ("string", "en")
        result = PDF.inspect_structure(FakeStructureDocument(objects), "journal")
        self.assertTrue(any("/Lang (ru)" in problem for problem in result["structureProblems"]))

    def test_unreviewed_outline_is_rejected(self):
        result = PDF.inspect_structure(FakeStructureDocument(valid_structure_objects(), toc=[[1, "Heading", 1]]), "journal")
        self.assertTrue(any("uncurated document outline" in problem for problem in result["structureProblems"]))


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
        valid = {"structure": {"structureProblems": []},
                 "paperSizeCorrect": True, "allPagesHaveText": True,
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
