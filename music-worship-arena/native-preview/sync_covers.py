"""Generate the static department cards from the same records as Reader."""
import hashlib
import html
import json
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[2]
HUB = ROOT / "music-worship-arena/music"
RECORDS = ROOT / "src/components/music-native-preview/series/covers.json"


def render_cards(source):
    covers = json.loads(RECORDS.read_text(encoding="utf-8"))
    seen = set()

    def card(match):
        slug = match["slug"]
        art = covers[slug]
        file = art["file"]
        if slug in seen or hashlib.sha256((HUB / file).read_bytes()).hexdigest() != art["sha256"]:
            raise ValueError(f"Duplicate card or invalid artwork for {slug}")
        seen.add(slug)
        return (match["prefix"] + f'<img src="{file}" alt="{html.escape(art["alt"])}" '
                f'loading="lazy" width="{art["width"]}" height="{art["height"]}">')

    result = re.sub(r'(?P<prefix><a class="h-article__card d-reveal" href="/music-native-preview/'
                    r'(?P<slug>[a-z-]+)/">(?:(?!</a>).)*?<div class="h-article__img">\s*)<img [^>]+>',
                    card, source, flags=re.S)
    if seen != set(covers):
        raise ValueError("Missing card for a music article")
    return result


if __name__ == "__main__":
    page = HUB / "index.html"
    page.write_text(render_cards(page.read_text(encoding="utf-8")), encoding="utf-8", newline="\n")
