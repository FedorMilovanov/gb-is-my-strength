"""Physical URI annotation witness, shared by the existing Print Paper gate."""
import argparse
from collections import Counter
import json
import math
import os
import re
import subprocess
from pathlib import Path

import fitz


def inspect_pdf(blob, required):
    if not required or not all(isinstance(uri, str) and uri for uri in required):
        raise ValueError('independent nonempty URI inventory required')
    found = Counter()
    failures = []
    with fitz.open(stream=blob, filetype='pdf') as doc:
        pages = len(doc)
        if pages == 0:
            failures.append('empty PDF')
        for page in doc:
            pairs = []
            bounds = page.rect
            for link in page.get_links():
                if link['kind'] != fitz.LINK_URI:
                    continue
                uri, rect = link.get('uri'), link['from']
                n = page.number + 1
                if not uri or not all(math.isfinite(v) for v in rect) or rect.is_empty:
                    failures.append(f'page {n}: invalid URI rectangle')
                    continue
                found[n, uri] += 1
                if (rect.x0 < bounds.x0 - .1 or rect.y0 < bounds.y0 - .1 or
                        rect.x1 > bounds.x1 + .1 or rect.y1 > bounds.y1 + .1):
                    failures.append(f'page {n}: outside page: {uri}')
                for other_uri, other in pairs:
                    area = (rect & other).get_area()
                    if uri != other_uri and area > .1:
                        failures.append(f'page {n}: distinct URI overlap {area:.3f}pt²: {uri} | {other_uri}')
                pairs.append((uri, rect))
    out = subprocess.run(['pdfinfo', '-url', '-'], input=blob, check=True,
                         capture_output=True, env={**os.environ, 'LC_ALL': 'C'}).stdout.decode('utf-8')
    independent = Counter()
    for line in out.splitlines():
        if not line.strip() or re.fullmatch(r'Page\s+Type\s+URL', line.strip()):
            continue
        match = re.fullmatch(r'\s*(\d+)\s+Annotation\s+(\S+)\s*', line)
        if not match:
            raise ValueError(f'unknown pdfinfo row: {line!r}')
        independent[int(match[1]), match[2]] += 1
    if independent != found:
        failures.append('independent URI multiset disagreement')
    targets = {uri for _, uri in found}
    missing = set(required) - targets
    if missing:
        failures.append('required URI lost: ' + ', '.join(sorted(missing)))
    return {'pages': pages, 'annotations': sum(found.values()), 'targets': sorted(targets),
            'failureCount': len(failures), 'failures': failures[:30]}


def self_test():
    a, b = 'https://example.test/a', 'https://example.test/b'
    r1, r2 = (20, 50, 50, 70), (60, 50, 90, 70)
    overlap, touching = (35, 55, 65, 65), (50, 50, 80, 70)
    def make(items, rotation=0, crop=None):
        with fitz.open() as doc:
            for links in items:
                page = doc.new_page(width=200, height=300)
                for uri, rect in links:
                    page.insert_link({'kind': fitz.LINK_URI, 'from': fitz.Rect(rect), 'uri': uri})
                if crop:
                    page.set_cropbox(fitz.Rect(crop))
                page.set_rotation(rotation)
            return doc.tobytes()
    cases = [
        ('disjoint', [[(a,r1),(b,r2)]], 0, None, True),
        ('overlap', [[(a,r1),(b,overlap)]], 0, None, False),
        ('same-target fragments', [[(a,r1),(a,overlap),(b,(90,50,120,70))]], 0, None, True),
        ('touching', [[(a,r1),(b,touching)]], 0, None, True),
        ('separate sheets', [[(a,r1)],[(b,r1)]], 0, None, True),
        ('missing B', [[(a,r1)]], 0, None, False),
        ('empty inventory', [[]], 0, None, False),
        ('outside page', [[(a,r1),(b,(180,50,220,70))]], 0, None, False),
        ('90 rotation', [[(a,r1),(b,r2)]], 90, None, True),
        ('270 overlap', [[(a,r1),(b,overlap)]], 270, None, False),
        ('repeated A plus B', [[(a,r1),(a,r1),(b,r2)]], 0, None, True),
        ('repeated A missing B', [[(a,r1),(a,r1)]], 0, None, False),
        ('crop clipping', [[(a,r1),(b,(150,240,190,280))]], 0, (0,0,180,270), False),
        ('offset crop rotated', [[(a,r1),(b,r2)]], 90, (10,10,180,270), True),
    ]
    for name, items, rotation, crop, valid in cases:
        result = inspect_pdf(make(items, rotation, crop), {a,b})
        if (result['failureCount'] == 0) != valid:
            raise AssertionError(f'{name}: {result}')
        if 'independent URI multiset disagreement' in result['failures']:
            raise AssertionError(f'{name}: parsers disagree')
    print(f'Physical URI geometry: {len(cases)}/{len(cases)} actual PDF controls PASS')


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--self-test', action='store_true')
    parser.add_argument('--pdf', type=Path)
    parser.add_argument('--required-json')
    args = parser.parse_args()
    if args.self_test:
        self_test()
        return 0
    if not args.pdf or not args.required_json:
        parser.error('PDF and independent required URI list are mandatory')
    required = json.loads(args.required_json)
    if not isinstance(required, list) or len(set(required)) != len(required):
        parser.error('required URIs must be a unique list')
    result = inspect_pdf(args.pdf.read_bytes(), required)
    print(json.dumps(result, ensure_ascii=False))
    return 1 if result['failureCount'] else 0


if __name__ == '__main__':
    raise SystemExit(main())
