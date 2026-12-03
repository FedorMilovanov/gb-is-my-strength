#!/usr/bin/env python3
"""Verify live Journal/G3 TOC destinations against actual Chromium print PDFs.

This is a semantic pagination guard, not a PDF/UA or accessibility conformance test.
It derives section targets and headings from the built HTML, then requires each
named PDF destination to land on the physical page containing its complete heading.
The G3 wind-down section additionally keeps its authored opening paragraph with it.
"""
from __future__ import annotations

import argparse
import json
import sys
import unicodedata
from collections import defaultdict
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote

import fitz


VOID_TAGS = {
    "area", "base", "br", "col", "embed", "hr", "img", "input", "link",
    "meta", "param", "source", "track", "wbr",
}


class Node:
    def __init__(self, tag: str, attrs: dict[str, str | None], parent: "Node | None" = None):
        self.tag = tag
        self.attrs = attrs
        self.parent = parent
        self.children: list[Node | str] = []

    def walk(self):
        yield self
        for child in self.children:
            if isinstance(child, Node):
                yield from child.walk()

    def text_content(self) -> str:
        parts: list[str] = []
        for child in self.children:
            parts.append(child.text_content() if isinstance(child, Node) else child)
        return " ".join(" ".join(parts).split())

    def has_class(self, name: str) -> bool:
        return name in (self.attrs.get("class") or "").split()


class DocumentTree(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.root = Node("document", {})
        self.stack = [self.root]

    def handle_starttag(self, tag, attrs):
        node = Node(tag, dict(attrs), self.stack[-1])
        self.stack[-1].children.append(node)
        if tag not in VOID_TAGS:
            self.stack.append(node)

    def handle_startendtag(self, tag, attrs):
        self.stack[-1].children.append(Node(tag, dict(attrs), self.stack[-1]))

    def handle_endtag(self, tag):
        for index in range(len(self.stack) - 1, 0, -1):
            if self.stack[index].tag == tag:
                del self.stack[index:]
                return

    def handle_data(self, data):
        if data:
            self.stack[-1].children.append(data)


def normalize(value: str) -> str:
    value = unicodedata.normalize("NFKC", value).casefold()
    return "".join(character for character in value if character.isalnum())


def read_toc_targets(html_path: Path):
    if not html_path.is_file():
        raise ValueError(f"built route is missing: {html_path}")
    parser = DocumentTree()
    parser.feed(html_path.read_text(encoding="utf-8"))
    nodes = list(parser.root.walk())

    ids: dict[str, list[Node]] = defaultdict(list)
    for node in nodes:
        value = node.attrs.get("id")
        if value:
            ids[value].append(node)

    toc_roots = [node for node in nodes if "data-journal-contents" in node.attrs]
    if len(toc_roots) != 1:
        raise ValueError(f"{html_path}: expected exactly one data-journal-contents root, found {len(toc_roots)}")
    navs = [node for node in toc_roots[0].walk() if node.tag == "nav"]
    if len(navs) != 1:
        raise ValueError(f"{html_path}: expected exactly one TOC nav, found {len(navs)}")

    links = [node for node in navs[0].walk() if node.tag == "a" and (node.attrs.get("href") or "").startswith("#")]
    targets = []
    seen_hrefs = set()
    for link in links:
        target_id = unquote((link.attrs.get("href") or "")[1:])
        if not target_id:
            raise ValueError(f"{html_path}: empty fragment in TOC")
        if target_id in seen_hrefs:
            raise ValueError(f"{html_path}: duplicate TOC fragment #{target_id}")
        seen_hrefs.add(target_id)
        matches = ids.get(target_id, [])
        if len(matches) != 1:
            raise ValueError(f"{html_path}: TOC target #{target_id} resolves to {len(matches)} DOM IDs")
        target = matches[0]
        # The first h2 is the TOC section heading; later h2s may belong to nested charts.
        headings = [node for node in target.walk() if node.tag == "h2"]
        if not headings:
            raise ValueError(f"{html_path}: TOC target #{target_id} has no h2 heading")
        heading = headings[0].text_content()
        if not normalize(heading):
            raise ValueError(f"{html_path}: TOC target #{target_id} has an empty h2")

        opening_paragraph = None
        if target_id == "wind-down":
            prose_nodes = [node for node in target.walk() if node.has_class("prose")]
            if len(prose_nodes) != 1:
                raise ValueError(f"{html_path}: #wind-down expected one .prose wrapper, found {len(prose_nodes)}")
            paragraphs = [node for node in prose_nodes[0].walk() if node.tag == "p"]
            if not paragraphs:
                raise ValueError(f"{html_path}: #wind-down has no authored opening paragraph")
            words = paragraphs[0].text_content().split()
            if len(words) < 13:
                raise ValueError(f"{html_path}: #wind-down opening paragraph is too short for a stable prefix")
            opening_paragraph = " ".join(words[:13])
        targets.append({"id": target_id, "heading": heading, "opening_paragraph": opening_paragraph})

    if not targets:
        raise ValueError(f"{html_path}: TOC contains no fragment targets")
    return targets


def main() -> int:
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--dist", type=Path, default=Path("dist"))
    cli.add_argument("--capture", type=Path, required=True)
    cli.add_argument("--output", type=Path, default=Path("reports/g3-history-paper/print/semantic-pagination.json"))
    args = cli.parse_args()

    capture = json.loads(args.capture.read_text(encoding="utf-8"))
    cases = [case for case in capture.get("cases", []) if case.get("kind") in {"dossier", "history"}]
    expected_cases = {
        (kind, paper, theme, js)
        for kind in ("dossier", "history")
        for paper in ("A4", "Letter")
        for theme in ("light", "dark")
        for js in (True, False)
    }
    actual_cases = {
        (case.get("kind"), case.get("paper"), case.get("theme"), case.get("javaScriptEnabled"))
        for case in cases
    }
    failures: list[dict] = []
    expected_targets = {"dossier": 11, "history": 10}
    if actual_cases != expected_cases or len(cases) != len(expected_cases):
        failures.append({"type": "case-matrix", "expected": sorted(map(str, expected_cases)), "actual": sorted(map(str, actual_cases))})

    targets_by_kind = {}
    route_paths = {
        "dossier": args.dist / "journal/dossiers/g3/index.html",
        "history": args.dist / "journal/dossiers/g3/history/index.html",
    }
    for kind, route_path in route_paths.items():
        try:
            targets_by_kind[kind] = read_toc_targets(route_path)
            if len(targets_by_kind[kind]) != expected_targets[kind]:
                failures.append({"type": "toc-target-count", "kind": kind,
                                 "expected": expected_targets[kind], "actual": len(targets_by_kind[kind])})
        except Exception as error:
            failures.append({"type": "built-dom", "kind": kind, "error": str(error)})

    heading_checks = 0
    intro_checks = 0
    case_results = []
    capture_dir = args.capture.parent
    for case in cases:
        kind = case["kind"]
        targets = targets_by_kind.get(kind)
        if targets is None:
            continue
        pdf_path = capture_dir / Path(case["pdf"]).name
        result = {
            "kind": kind,
            "paper": case.get("paper"),
            "theme": case.get("theme"),
            "javaScriptEnabled": case.get("javaScriptEnabled"),
            "pdf": str(pdf_path),
            "targets": len(targets),
            "headingPass": 0,
            "windDownIntroPass": None,
            "failures": [],
        }
        if not pdf_path.is_file():
            failure = {"type": "missing-pdf", "path": str(pdf_path)}
            failures.append(failure)
            result["failures"].append(failure)
            case_results.append(result)
            continue

        try:
            document = fitz.open(pdf_path)
            names = document.resolve_names()
            for target in targets:
                target_id = target["id"]
                heading_checks += 1
                destination = names.get(target_id)
                if destination is None:
                    failure = {"type": "missing-pdf-destination", "target": target_id}
                    failures.append({**failure, "case": {key: result[key] for key in ("kind", "paper", "theme", "javaScriptEnabled", "pdf")}})
                    result["failures"].append(failure)
                    continue
                page_number = destination.get("page", -1)
                if not isinstance(page_number, int) or page_number < 0 or page_number >= len(document):
                    failure = {"type": "invalid-pdf-destination-page", "target": target_id, "page": page_number}
                    failures.append({**failure, "case": {key: result[key] for key in ("kind", "paper", "theme", "javaScriptEnabled", "pdf")}})
                    result["failures"].append(failure)
                    continue
                page_text = normalize(document[page_number].get_text("text"))
                heading_normalized = normalize(target["heading"])
                heading_position = page_text.find(heading_normalized)
                heading_on_page = heading_position >= 0
                if not heading_on_page:
                    failure = {"type": "heading-not-on-destination-page", "target": target_id, "page": page_number + 1, "heading": target["heading"]}
                    failures.append({**failure, "case": {key: result[key] for key in ("kind", "paper", "theme", "javaScriptEnabled", "pdf")}})
                    result["failures"].append(failure)
                else:
                    result["headingPass"] += 1

                if target_id == "wind-down":
                    intro_checks += 1
                    intro_normalized = normalize(target["opening_paragraph"])
                    intro_position = page_text.find(intro_normalized, heading_position + len(heading_normalized)) if heading_on_page else -1
                    if intro_position < 0:
                        failure = {"type": "opening-paragraph-not-after-heading-on-destination-page", "target": target_id, "page": page_number + 1, "prefix": target["opening_paragraph"]}
                        failures.append({**failure, "case": {key: result[key] for key in ("kind", "paper", "theme", "javaScriptEnabled", "pdf")}})
                        result["failures"].append(failure)
                        result["windDownIntroPass"] = False
                    else:
                        result["windDownIntroPass"] = True
            document.close()
        except Exception as error:
            failure = {"type": "pdf-inspection-error", "error": str(error)}
            failures.append({**failure, "case": {key: result[key] for key in ("kind", "paper", "theme", "javaScriptEnabled", "pdf")}})
            result["failures"].append(failure)
        case_results.append(result)

    target_count = sum(len(targets) for targets in targets_by_kind.values())
    expected_heading_checks = sum(expected_targets.values()) * 8
    report = {
        "cases": len(cases),
        "targetsPerKind": {kind: len(targets) for kind, targets in targets_by_kind.items()},
        "headingDestinationChecks": heading_checks,
        "expectedHeadingDestinationChecks": expected_heading_checks,
        "windDownIntroChecks": intro_checks,
        "failures": failures,
        "caseResults": case_results,
    }
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    if failures:
        print(json.dumps(report, ensure_ascii=False, indent=2))
        return 1
    if heading_checks != report["expectedHeadingDestinationChecks"] or intro_checks != 8 or target_count != sum(expected_targets.values()):
        print(json.dumps(report, ensure_ascii=False, indent=2))
        print("ERROR: incomplete semantic pagination coverage")
        return 1

    print(
        f"PASS: {heading_checks}/{heading_checks} live TOC heading destinations; "
        f"{intro_checks}/{intro_checks} wind-down opening paragraphs; "
        f"{len(cases)}/{len(expected_cases)} actual dossier/history PDFs; 0 problems."
    )
    print(f"Report: {args.output}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
