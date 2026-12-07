#!/usr/bin/env python3
"""Read actual Journal PDFs; emulated print DOM alone cannot prove pagination.

Requires PyMuPDF in the selected Python environment; never installs or skips it.
Used by journal-editorial-browser.mjs --suite=print (and full Chromium suite).
An optional earlier capture also checks text, typography and unaffected geometry.
"""
import argparse
from collections import Counter
import hashlib
import json
import os
from pathlib import Path
import re
import unicodedata

try:
    import fitz
except ImportError as error:
    raise SystemExit("Journal PDF checks require PyMuPDF; select --pdf-python or configure PYTHONPATH.") from error

ROOT = Path(__file__).resolve().parents[2]
PAPER_POINTS = {"A4": (595.28, 841.89), "Letter": (612, 792)}
# Authored completeness floor. A printed surface may not drop below this share of
# its committed word total; see data/journal-print-word-floor.json for the numbers
# and their provenance. The floor is authored, not derived from the run under test.
WORD_FLOOR_SHARE = 0.985
JOURNAL_MIN_LAST_PAGE_WORDS = 30


def resolve(value):
    item = Path(value)
    return item if item.is_absolute() else ROOT / item


def word_floor(path=None):
    """The authored completeness registry is mandatory; never disable a gate."""
    path = ROOT / "data" / "journal-print-word-floor.json" if path is None else Path(path)
    try:
        payload = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError) as error:
        raise ValueError(f"Invalid PDF word-floor registry {path}: {error}") from error
    floors = payload.get("floors") if isinstance(payload, dict) else None
    if not isinstance(floors, dict):
        raise ValueError(f"Invalid PDF word-floor registry {path}: floors must be an object")
    expected = {f"history/{paper}/{theme}/{mode}" for paper in PAPER_POINTS
                for theme in ("light", "dark") for mode in ("js", "nojs")}
    if set(floors) != expected:
        raise ValueError(f"Invalid PDF word-floor registry {path}: missing keys "
                         f"{sorted(expected - set(floors))}; unexpected keys {sorted(set(floors) - expected)}")
    for name, value in floors.items():
        if type(value) is not int or value <= 0:
            raise ValueError(f"Invalid PDF word-floor registry {path}: {name} must be a positive integer")
    return floors


def normalize(text, *, fold=False):
    value = re.sub(r"\s+|\u00ad", "", unicodedata.normalize("NFKC", text))
    return value.casefold() if fold else value


def digest(value):
    return hashlib.sha256(json.dumps(value, ensure_ascii=False, separators=(",", ":")).encode()).hexdigest()


def key(case):
    return (case["kind"], case["paper"], case["theme"], case["javaScriptEnabled"])


def floor_key(case):
    """Human-readable matrix key used by data/journal-print-word-floor.json."""
    return "{}/{}/{}/{}".format(case["kind"], case["paper"], case["theme"],
                                "js" if case["javaScriptEnabled"] else "nojs")


def missing_source_boundaries(dom, all_text):
    """Match every boundary in its own bibliography entry, not anywhere in prose."""
    titles = dom["sourceTitles"]
    boundaries = dom.get("sourceBoundaries", [])
    if not boundaries:
        return []
    start = all_text.find(normalize("Источники истории", fold=True))
    if start < 0 or len(titles) != len(boundaries):
        return list(boundaries)
    cursor = start
    missing = []
    for index, (title, boundary) in enumerate(zip(titles, boundaries)):
        needle = normalize(title, fold=True)
        position = all_text.find(needle, cursor)
        if position < 0:
            missing.append(boundary)
            continue
        cursor = position + len(needle)
        next_position = (all_text.find(normalize(titles[index + 1], fold=True), cursor)
                         if index + 1 < len(titles) else
                         all_text.find(normalize("Кризисы руководства — отдельная история", fold=True), cursor))
        if next_position < 0 or not boundary.strip() or normalize(boundary, fold=True) not in all_text[cursor:next_position]:
            missing.append(boundary)
    return missing


def measure_last_page(document):
    """Emit CI-readable geometry when a paper gate fails.

    Raised through stderr as a GitHub annotation so the exact per-page word
    counts stay diagnosable without access to downloaded artifacts.
    """
    pages = []
    for page in document:
        text = page.get_text(sort=True)
        pages.append({"page": page.number + 1, "words": len(text.split()),
                      "size": [round(page.rect.width, 2), round(page.rect.height, 2)]})
    return pages


def structure_children(document, xref):
    """Return indirect StructElem candidates from a structure element's /K entry."""
    kind, value = document.xref_get_key(xref, "K")
    if kind == "xref":
        match = re.match(r"\s*(\d+)\s+\d+\s+R", value)
        return [int(match.group(1))] if match else []
    if kind == "array":
        return [int(match.group(1)) for match in re.finditer(r"(\d+)\s+\d+\s+R", value)]
    return []


def inspect_structure(document, surface):
    """Require a tagged Russian PDF and a flat, fully-described Figure inventory.

    This is a bounded structure witness, not a PDF/UA conformance checker.
    """
    expected_figures = {"journal": 2, "dossier": 5, "history": 2}
    problems = []
    tag_counts = Counter()
    figures = []
    nested_figures = []
    seen = set()

    catalog = document.pdf_catalog()
    root_kind, root_value = document.xref_get_key(catalog, "StructTreeRoot")
    tagged = root_kind == "xref"
    root_xref = int(root_value.split()[0]) if tagged else None

    mark_kind, mark_value = document.xref_get_key(catalog, "MarkInfo")
    marked = mark_kind == "dict" and re.search(r"/Marked\s+true\b", mark_value) is not None
    lang_kind, lang_value = document.xref_get_key(catalog, "Lang")
    language = lang_value if lang_kind == "string" else None

    if not tagged:
        problems.append("missing /StructTreeRoot")
    if not marked:
        problems.append("missing /MarkInfo /Marked true")
    if language != "ru":
        problems.append(f"expected document /Lang (ru), found {language!r}")

    def visit(xref, parent_is_figure=False):
        if xref in seen:
            return
        seen.add(xref)
        type_kind, type_value = document.xref_get_key(xref, "Type")
        if type_kind != "name" or type_value != "/StructElem":
            return
        role_kind, role_value = document.xref_get_key(xref, "S")
        role = role_value.lstrip("/") if role_kind == "name" else "Unknown"
        tag_counts[role] += 1
        is_figure = role == "Figure"
        if is_figure:
            alt_kind, alt_value = document.xref_get_key(xref, "Alt")
            has_alt = alt_kind == "string" and alt_value.strip() not in ("", "()", "<>")
            figures.append((xref, has_alt))
            if parent_is_figure:
                nested_figures.append(xref)
        for child in structure_children(document, xref):
            visit(child, parent_is_figure or is_figure)

    if tagged:
        root_type_kind, root_type_value = document.xref_get_key(root_xref, "Type")
        if root_type_kind != "name" or root_type_value != "/StructTreeRoot":
            problems.append("invalid /StructTreeRoot object")
        for child in structure_children(document, root_xref):
            visit(child)

    figure_count = len(figures)
    figure_missing_alt = sum(not has_alt for _, has_alt in figures)
    nested_figure_count = len(nested_figures)
    if tag_counts.get("Document", 0) != 1:
        problems.append(f"expected one Document structure element, found {tag_counts.get('Document', 0)}")
    if figure_count != expected_figures[surface]:
        problems.append(f"expected {expected_figures[surface]} Figure tags, found {figure_count}")
    if figure_missing_alt:
        problems.append(f"{figure_missing_alt} Figure structure element(s) missing non-empty /Alt")
    if nested_figure_count:
        problems.append(f"{nested_figure_count} nested Figure structure element(s)")
    outline_entries = len(document.get_toc())
    if outline_entries:
        problems.append(f"unexpected uncurated document outline ({outline_entries} entries)")

    return {
        "taggedPdf": tagged,
        "documentLanguage": language,
        "figureCount": figure_count,
        "figureMissingAlt": figure_missing_alt,
        "nestedFigureCount": nested_figure_count,
        "outlineEntries": outline_entries,
        "structureTagCounts": dict(sorted(tag_counts.items())),
        "structureProblems": problems,
    }


def inspect(case):
    with fitz.open(resolve(case["pdf"])) as document:
        structure = inspect_structure(document, case["kind"])
        texts = [page.get_text(sort=True) for page in document]
        folded = [normalize(text, fold=True) for text in texts]
        sizes = [[round(page.rect.width, 2), round(page.rect.height, 2)] for page in document]
        typography, geometry = [], []
        for page in document:
            styled, positioned = [], []
            for block in page.get_text("rawdict", sort=True)["blocks"]:
                for line in block.get("lines", []):
                    for span in line["spans"]:
                        style = (span["font"], round(span["size"], 4), span["flags"], span["color"])
                        for char in span["chars"]:
                            for letter in normalize(char["c"]):
                                token = [letter, *style]
                                styled.append(token)
                                positioned.append([*token, *[round(v, 3) for v in char["bbox"]]])
            typography.extend(styled)
            geometry.append(positioned)
    dom = case["dom"]
    all_text = "".join(folded)
    # Chromium inserts hard Cyrillic line-wrap hyphens in extracted PDF text.
    # Rejoin only those wraps for the boundary witness; retain the existing
    # strict normalized text, typography and geometry hashes for other gates.
    boundary_text = "".join(normalize(re.sub(r"(?<=[А-Яа-яЁё])-[ \t]*\n[ \t]*(?=[А-Яа-яЁё])", "", text), fold=True)
                            for text in texts)
    companion = dom.get("companion")
    locations = {part: [i + 1 for i, text in enumerate(folded) if normalize(companion[part], fold=True) in text]
                 for part in ("label", "title")} if companion else None
    expected_size = PAPER_POINTS[case["paper"]]
    return {
        "structure": structure,
        "pages": len(texts), "pageSizes": sizes,
        "pageWordCounts": [len(text.split()) for text in texts],
        # Detect last-sheet orphans that a mere nonempty-text check misses.
        "lastPageWords": len(texts[-1].split()) if texts else 0,
        # Completeness witness. lastPageWords only watches the final sheet, so a
        # document that silently loses a middle page still looks healthy (see the
        # history/Letter capture where pages 10-11 vanished: 3659 -> 3275 words
        # while lastPageWords stayed at 83). The total is cheap, deterministic and
        # needs no baseline witness in the capture.
        "totalPageWords": sum(len(text.split()) for text in texts),
        # Chromium rounds paper dimensions to device pixels (less than 1.1pt).
        "paperSizeCorrect": bool(sizes) and all(abs(size[i] - expected_size[i]) < 1.1 for size in sizes for i in (0, 1)),
        "allPagesHaveText": bool(texts) and all(text.strip() for text in texts),
        "journalFooterOnLastPage": bool(dom.get("journalFooterText")) and normalize(dom["journalFooterText"], fold=True) in (folded[-1] if folded else ""),
        "headingFirstPage": bool(folded) and normalize(dom["heading"], fold=True) in folded[0],
        "sourceTitles": len(dom["sourceTitles"]),
        "missingSourceTitles": [title for title in dom["sourceTitles"] if normalize(title, fold=True) not in all_text],
        "sourceBoundaries": len(dom.get("sourceBoundaries", [])),
        "missingSourceBoundaries": missing_source_boundaries(dom, boundary_text),
        "printedScreenControls": [label for label in dom.get("screenOnlyLabels", []) if normalize(label, fold=True) in all_text],
        "reviewWarningFirstPage": bool(folded) and normalize(dom["reviewWarning"], fold=True) in folded[0] if dom.get("reviewWarning") else None,
        "holdPrinted": "publication_hold" in all_text,
        # The internal editorial handoff is retained in repository metadata only.
        "rawResearchHandoffUrlPrinted": "github.com/fedormilovanov/research/blob/" in all_text,
        "internalResearchWordingPrinted": bool(re.search(
            r"Принятый\s+редакционный\s+пакет\s+Research|Основание\s+источниковой\s+сверки",
            "".join(texts), re.UNICODE)) if case["kind"] == "history" else None,
        "companionPages": locations,
        "companionTogether": locations is None or len(locations["label"]) == len(locations["title"]) == 1 and locations["label"] == locations["title"],
        # Ignore pagination/whitespace, not words, case, numerals, fonts or sizes.
        "textSha256": digest(normalize("".join(texts))),
        "typographySha256": digest(typography),
        "pageGeometrySha256": digest(geometry),
    }


def analyze(capture, baseline=None):
    try:
        FLOORS = word_floor()
    except ValueError as error:
        return {"head": capture["head"], "baselineHead": baseline["head"] if baseline else None,
                "note": "PDF inspection aborted: authored completeness registry is invalid.",
                "cases": [], "problems": [str(error)]}
    cases = capture["cases"]
    before = {key(case): case for case in baseline["cases"]} if baseline else {}
    problems, results = [], []
    kinds = {case["kind"] for case in cases}
    expected = {(kind, paper, theme, scripting) for kind in kinds for paper in PAPER_POINTS
                for theme in ("light", "dark") for scripting in (True, False)}
    if kinds != {"journal", "dossier", "history"}:
        problems.append("expected exactly three published Journal, G3 crisis and G3 history print surfaces")
    if len(cases) != len(expected) or {key(case) for case in cases} != expected:
        problems.append("missing or duplicate print matrix cases")
    if baseline and (len(before) != len(baseline["cases"]) or set(before) != expected):
        problems.append("baseline must have exactly the same unique matrix cases")
    for case in cases:
        result = {name: case[name] for name in ("kind", "paper", "theme", "javaScriptEnabled", "pdf")}
        failures = []
        try:
            result.update(inspect(case))
            for field in ("paperSizeCorrect", "allPagesHaveText", "headingFirstPage", "companionTogether"):
                if not result[field]:
                    failures.append(field)
            failures.extend(f"tagged PDF structure: {problem}" for problem in result["structure"]["structureProblems"])
            for field in ("missingSourceTitles", "missingSourceBoundaries", "printedScreenControls"):
                if result[field]:
                    failures.append(field)
            if case["kind"] != "journal" and not result["sourceTitles"]:
                failures.append("missing bibliography")
            if case["kind"] == "journal":
                if not result["journalFooterOnLastPage"]:
                    failures.append("Journal landing footer missing from final paper sheet")
                if result["lastPageWords"] < JOURNAL_MIN_LAST_PAGE_WORDS:
                    failures.append(
                        f"near-empty final Journal landing sheet ({result['lastPageWords']} words)"
                    )
            if case["kind"] == "history":
                if result["sourceBoundaries"] != result["sourceTitles"] or not result["sourceBoundaries"]:
                    failures.append("missing historical source-boundary witness")
                if result["reviewWarningFirstPage"] is not None:
                    failures.append("unpublished manuscript warning leaked into printed article")
                if result["holdPrinted"]:
                    failures.append("PUBLICATION_HOLD leaked into published article PDF")
                if result["rawResearchHandoffUrlPrinted"]:
                    failures.append("long internal Research URL leaked into published article PDF")
                if result["internalResearchWordingPrinted"]:
                    failures.append("internal editorial handoff wording leaked into published article PDF")
                if result["lastPageWords"] < 65:
                    failures.append(f"near-empty final historical paper sheet ({result['lastPageWords']} words)")
                floor = FLOORS[floor_key(case)]
                if result["totalPageWords"] < floor * WORD_FLOOR_SHARE:
                    failures.append(
                        f"printed word total collapsed ({floor} -> {result['totalPageWords']} words, "
                        f"floor {floor * WORD_FLOOR_SHARE:.0f})")
                if not case["dom"].get("companion"):
                    failures.append("missing link to 2025–2026 companion dossier")
            if baseline:
                original = inspect(before[key(case)])
                result["baseline"] = {name: original[name] for name in ("pages", "textSha256", "typographySha256", "pageGeometrySha256", "companionPages")}
                for name in ("textSha256", "typographySha256"):
                    if result[name] != original[name]:
                        failures.append(f"baseline {name} changed")
                # Only history may repaginate. Other surfaces must be untouched.
                if case["kind"] != "history" and result["pageGeometrySha256"] != original["pageGeometrySha256"]:
                    failures.append("unaffected public print geometry changed")
        except (OSError, ValueError, KeyError, RuntimeError) as error:
            failures.append(f"PDF analysis error: {error}")
        result["failures"] = failures
        problems.extend(f"{' / '.join(map(str, key(case)))}: {failure}" for failure in failures)
        if failures and os.environ.get("GITHUB_ACTIONS") == "true":
            try:
                with fitz.open(resolve(case["pdf"])) as probe:
                    geometry = measure_last_page(probe)
            except (OSError, ValueError, RuntimeError) as error:  # pragma: no cover - diagnostics only
                geometry = [{"error": str(error)}]
            print("::error title=Journal paper gate::" + json.dumps(
                {"case": list(key(case)), "failures": failures, "pages": geometry},
                ensure_ascii=False, separators=(",", ":")))
        results.append(result)
    return {"head": capture["head"], "baselineHead": baseline["head"] if baseline else None,
            "note": "Tagged-PDF structure plus actual text/style/page witness; not PDF/UA conformance, browser print-dialog, physical-printer or artistic signoff.",
            "cases": results, "problems": problems}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--capture", required=True)
    parser.add_argument("--output", required=True)
    parser.add_argument("--baseline")
    args = parser.parse_args()
    capture_path = resolve(args.capture)
    baseline_path = resolve(args.baseline) if args.baseline else None
    report = analyze(json.loads(capture_path.read_text()), json.loads(baseline_path.read_text()) if baseline_path else None)
    report["captureSha256"] = hashlib.sha256(capture_path.read_bytes()).hexdigest()
    report["baselineCaptureSha256"] = hashlib.sha256(baseline_path.read_bytes()).hexdigest() if baseline_path else None
    output = resolve(args.output)
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n")
    for result in report["cases"]:
        status = "FAIL" if result["failures"] else "PASS"
        print(f"{status} {' / '.join(map(str, key(result)))}: {result.get('pages')} pages, companion {result.get('companionPages')}")
    print(f"{len(report['cases'])} actual PDF cases; {len(report['problems'])} problem(s).")
    for problem in report["problems"]:
        print(problem)
    return int(bool(report["problems"]))


if __name__ == "__main__":
    raise SystemExit(main())
