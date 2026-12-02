#!/bin/sh
# Rebuild the CV PDF, the on-site preview image and its clickable link map, then the page.
set -e
cd "$(dirname "$0")/../.."
typst compile _src/cv/cv.typ assets/Song_Uylong_CV.pdf
tmp=$(mktemp -d)
pdftoppm -r 150 -png -singlefile assets/Song_Uylong_CV.pdf "$tmp/cv"
magick "$tmp/cv.png" -quality 82 assets/img/cv-preview.webp
rm -rf "$tmp"
python3 -W ignore - <<'PY'
import json, pymupdf
pg = pymupdf.open("assets/Song_Uylong_CV.pdf")[0]
W, H = pg.rect.width, pg.rect.height
links = [dict(u=l["uri"], x=round(l["from"].x0 / W * 100, 2), y=round(l["from"].y0 / H * 100, 2),
              w=round(l["from"].width / W * 100, 2), h=round(l["from"].height / H * 100, 2))
         for l in pg.get_links() if l.get("uri")]
json.dump(links, open("_src/cv/links.json", "w"), indent=0)
print(len(links), "links")
PY
python3 _src/build_page.py
