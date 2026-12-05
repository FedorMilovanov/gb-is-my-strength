#!/usr/bin/env python3
import hashlib
import json
import re
import sys
import unicodedata
from pathlib import Path

import pdfplumber

EVIDENCE = Path(sys.argv[1] if len(sys.argv) > 1 else '/tmp/a06-2349-evidence')
MARKERS = ['SOLI DEO GLORIA', 'Telegram', 'Email', 'Нашли неточность']


def norm(text):
    return re.sub(r'[\s\u00ad\u200b-\u200d]+', '', unicodedata.normalize('NFKC', text)).lower()


def sha(text):
    return hashlib.sha256(text.encode('utf-8')).hexdigest()


def marker_positions(page, marker):
    target = norm(marker)
    words = page.extract_words(use_text_flow=True, keep_blank_chars=False)
    for index, word in enumerate(words):
        candidate = norm(word['text'])
        if candidate and candidate in target:
            window = words[max(0, index - 3):min(len(words), index + 8)]
            joined = norm(' '.join(item['text'] for item in window))
            if target in joined:
                return {
                    'text': ' '.join(item['text'] for item in window),
                    'x0': min(item['x0'] for item in window),
                    'top': min(item['top'] for item in window),
                    'x1': max(item['x1'] for item in window),
                    'bottom': max(item['bottom'] for item in window),
                }
    return None


def analyze_pdf(file):
    with pdfplumber.open(file) as pdf:
        pages = []
        for index, page in enumerate(pdf.pages, start=1):
            text = page.extract_text(layout=True) or ''
            pages.append({
                'page': index,
                'width': page.width,
                'height': page.height,
                'textSha256': sha(text),
                'normalizedTextSha256': sha(norm(text)),
                'characters': len(page.chars),
                'words': len(page.extract_words()),
                'markers': {marker: norm(marker) in norm(text) for marker in MARKERS},
            })
        final_page = pdf.pages[-1]
        words = final_page.extract_words(use_text_flow=True, keep_blank_chars=False)
        chars = final_page.chars
        geometry = {
            'page': len(pdf.pages),
            'width': final_page.width,
            'height': final_page.height,
            'wordCount': len(words),
            'charCount': len(chars),
            'bounds': {
                'x0': min((item['x0'] for item in words), default=None),
                'top': min((item['top'] for item in words), default=None),
                'x1': max((item['x1'] for item in words), default=None),
                'bottom': max((item['bottom'] for item in words), default=None),
            },
            'markerPositions': {marker: marker_positions(final_page, marker) for marker in MARKERS},
            'fonts': sorted({f"{char.get('fontname')}@{round(float(char.get('size', 0)), 2)}" for char in chars}),
        }
        return {
            'file': file.name,
            'bytes': file.stat().st_size,
            'sha256': hashlib.sha256(file.read_bytes()).hexdigest(),
            'pageCount': len(pdf.pages),
            'pages': pages,
            'allMarkersPresent': all(any(page['markers'][marker] for page in pages) for marker in MARKERS),
            'finalTwoPagesMarkers': {
                marker: any(page['markers'][marker] for page in pages[-2:]) for marker in MARKERS
            },
            'finalPageGeometry': geometry,
        }


result = {
    'schema': 'a06-2349-pdf-analysis-v1',
    'extractor': 'pdfplumber 0.11.11 / pdfminer.six 20260107',
    'markers': MARKERS,
    'files': {},
    'parity': {},
}
for file in sorted(EVIDENCE.glob('*-copy-*.pdf')):
    result['files'][file.name] = analyze_pdf(file)

for mode in ('direct', 'menu'):
    first = result['files'][f'{mode}-copy-1.pdf']
    second = result['files'][f'{mode}-copy-2.pdf']
    result['parity'][mode] = {
        'pageCountEqual': first['pageCount'] == second['pageCount'],
        'perPageTextEqual': [a['textSha256'] == b['textSha256'] for a, b in zip(first['pages'], second['pages'])],
        'normalizedPerPageTextEqual': [a['normalizedTextSha256'] == b['normalizedTextSha256'] for a, b in zip(first['pages'], second['pages'])],
        'allFinalMarkersInBoth': first['allMarkersPresent'] and second['allMarkersPresent'],
    }

result['parity']['directVsMenu'] = {
    'pageCountEqual': result['files']['direct-copy-1.pdf']['pageCount'] == result['files']['menu-copy-1.pdf']['pageCount'],
    'perPageNormalizedTextEqual': [
        a['normalizedTextSha256'] == b['normalizedTextSha256']
        for a, b in zip(result['files']['direct-copy-1.pdf']['pages'], result['files']['menu-copy-1.pdf']['pages'])
    ],
}

out = EVIDENCE / 'pdf-analysis.json'
out.write_text(json.dumps(result, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
print(json.dumps({
    'pageCounts': {name: value['pageCount'] for name, value in result['files'].items()},
    'parity': result['parity'],
    'finalGeometry': {name: value['finalPageGeometry'] for name, value in result['files'].items()},
}, ensure_ascii=False, indent=2))
