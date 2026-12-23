"""Builds the light image sets the page actually loads.

Usage: python3 -I _src/build_media.py   (from the repo root)

- assets/props/<name>.{avif,webp}        illustrated props. Source: _design/props/*.png
- assets/img/x/<name>-<w>.avif           smaller card, poster and photo sizes
"""
import re
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
PROP = 440                             # longest side, shown at 220 px or less


def save(im, path, avif_q, webp_q):
    path.parent.mkdir(parents=True, exist_ok=True)
    im.save(path.with_suffix(".avif"), quality=avif_q, speed=3)
    if webp_q:
        im.save(path.with_suffix(".webp"), quality=webp_q, method=6)


def prop(src):
    im = Image.open(src).convert("RGBA")
    # drop the faint haze some renders leave in the empty area
    a = im.getchannel("A").point(lambda v: 0 if v < 14 else v)
    im.putalpha(a)
    im = im.crop(a.getbbox())
    im.thumbnail((PROP, PROP), Image.LANCZOS)
    save(im, ROOT / "assets/props" / src.stem, 60, 82)


def photo(job):
    src, widths = job
    im = Image.open(src)
    im = im.convert("RGBA" if "A" in im.getbands() else "RGB")
    name = src.relative_to(ROOT / "assets/img").with_suffix("").as_posix().replace("/", "-")
    for w in widths:
        w = min(w, im.width)
        out = im if w == im.width else im.resize((w, round(im.height * w / im.width)), Image.LANCZOS)
        save(out, ROOT / "assets/img/x" / f"{name}-{w}", 56, None)


def main():
    img = ROOT / "assets/img"
    html = re.sub(r"<template.*?</template>", "", (ROOT / "index.html").read_text(), flags=re.S)
    used = {ROOT / p for p in re.findall(r'"(assets/img/(?!x/)[^"]+\.webp)"', html)}
    jobs = []
    for p in sorted(used):
        rel = p.relative_to(img).as_posix()
        if rel.startswith("w/") and rel.endswith("-s.webp"):
            jobs.append((p, (280, 560)))
        elif rel.startswith(("p-", "e-")):
            jobs.append((p, (640, 1120)))
        elif rel.startswith(("a-", "h-")):
            jobs.append((p, (280,)))
        elif rel.startswith("logo-") and rel != "logo-sm.webp":
            jobs.append((p, (128,)))
    with ProcessPoolExecutor() as pool:
        list(pool.map(prop, sorted((ROOT / "_design/props").glob("*.png"))))
        list(pool.map(photo, jobs))
    for d in ("props", "img/x"):
        for ext in ("avif", "webp"):
            fs = list((ROOT / "assets" / d).glob(f"*.{ext}"))
            if fs:
                print(f"{d:8} {ext} {len(fs):3} files {sum(f.stat().st_size for f in fs) // 1024} KB")


if __name__ == "__main__":
    main()
