"""Traces the hair and the hands of the illustrated character into vector paths for toon.js.

Usage: python3 -I _src/build_rig.py [--check out.png]    (from the repo root; needs `potrace`)

Source: _design/frames/v2/*.png (1024x1536, green screen). Output: rig.js.
Everything else on the figure (face, suit, sleeves, glasses) is drawn in toon.js.
Each path is a flat list [x, y, then x1 y1 x2 y2 x y per cubic] in art pixels;
hands are stored relative to the wrist with the forearm pointing along +x.
"""
import json
import math
import re
import subprocess
import sys
import tempfile
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "_design/frames/v2"
UP = 4

SKIN, LIGHT, SHADE, LINE = "#fdc18c", "#ffd6b0", "#ea8e60", "#c9694a"
# name: frame, outline around the hand, wrist centre, forearm direction (degrees)
HANDS = {
    "open": ("wave", [(176, 300), (372, 300), (372, 470), (300, 520), (252, 552), (240, 562), (184, 540)], (214, 550), -71),
    "chin": ("think", [(437, 586), (445, 578), (459, 550), (465, 515), (467, 490), (471, 474), (473, 455), (467, 428),
                       (467, 421), (474, 419), (484, 424), (494, 438), (499, 461), (512, 455), (530, 446), (550, 434),
                       (575, 427), (600, 421), (611, 424), (610, 432), (597, 440), (578, 445), (560, 450), (546, 458),
                       (534, 468), (531, 474), (572, 473), (578, 480), (577, 498), (582, 506), (580, 521), (583, 532),
                       (580, 548), (567, 560), (552, 564), (537, 580), (511, 592), (503, 604), (498, 616)], (468, 601), -64),
    "palm": ("present", [(822, 775), (1016, 775), (1016, 880), (852, 884), (826, 850)], (839, 854), -20),
    "point": ("point", [(795, 585), (984, 585), (984, 740), (846, 738), (800, 690)], (822, 710), -47),
    "thumb": ("thumbs", [(296, 488), (432, 488), (432, 700), (350, 700), (333, 712), (300, 665)], (316, 680), -42),
    "flat": ("heart", [(420, 612), (612, 612), (612, 740), (540, 790), (462, 800), (424, 742)], (444, 769), -34),
    "touch": ("glasses", [(375, 498), (384, 475), (396, 425), (404, 396), (416, 381), (449, 354), (496, 309), (506, 303),
                          (514, 308), (515, 322), (503, 341), (483, 366), (466, 385), (481, 387), (486, 397), (484, 405),
                          (491, 411), (492, 425), (495, 435), (492, 448), (480, 464), (469, 467), (453, 496), (447, 502),
                          (431, 511), (427, 526)], (401, 512), -61),
    "tuck": ("cross", [(584, 794), (680, 794), (680, 850), (640, 854), (599, 862)], (592, 831), -10),
    "arm": ("cross", [(280, 742), (330, 742), (378, 770), (404, 830), (345, 833), (280, 800)], (392, 832), -148),
    "rest": ("rest", [(214, 1252), (286, 1252), (316, 1330), (316, 1446), (214, 1446)], (252, 1257), 90),
}
HAIR_BOX = [(318, 55), (700, 55), (700, 300), (640, 300), (622, 338), (614, 338), (616, 277), (606, 271), (590, 258),
            (440, 258), (424, 268), (407, 277), (409, 338), (400, 338), (384, 300), (318, 300)]


def rgb(h):
    return np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], np.float32)


def load(name):
    im = Image.open(SRC / f"{name}.png").convert("RGB")
    return np.asarray(im).astype(np.float32)


def alpha(a):
    d = a[..., 1] - np.maximum(a[..., 0], a[..., 2])
    return 1 - np.clip((d - 20) / 50, 0, 1)


def poly(shape, pts):
    m = Image.new("L", (shape[1], shape[0]), 0)
    ImageDraw.Draw(m).polygon([tuple(p) for p in pts], fill=255)
    return np.asarray(m) > 127


def trace(mask, turd=60, opt=6):
    """mask: float 0..1 at art size -> list of flat cubic paths in art pixels."""
    h, w = mask.shape
    big = Image.fromarray((np.clip(mask, 0, 1) * 255).astype(np.uint8)).resize((w * UP, h * UP), Image.BICUBIC)
    big = big.filter(ImageFilter.GaussianBlur(5.5)).point(lambda v: 0 if v > 127 else 255).convert("1")
    with tempfile.TemporaryDirectory() as t:
        big.save(f"{t}/a.pbm")
        subprocess.run(["potrace", "-b", "svg", "-u", "1", "-t", str(turd), "-O", str(opt), "-a", "1.25",
                        "-o", f"{t}/a.svg", f"{t}/a.pbm"], check=True)
        svg = Path(f"{t}/a.svg").read_text()
    out = []
    H = h * UP
    for d in re.findall(r'<path d="([^"]+)"', svg):
        tok = re.findall(r"[a-zA-Z]|-?\d+\.?\d*", d)
        i, x, y, cmd, cur = 0, 0.0, 0.0, "", None

        def num():
            nonlocal i
            i += 1
            return float(tok[i - 1])
        sx = sy = 0.0
        while i < len(tok):
            if tok[i].isalpha():
                cmd = tok[i]
                i += 1
                if cmd in "zZ":
                    x, y = sx, sy
                    continue
            if cmd in "Mm":
                nx, ny = num(), num()
                x, y = (x + nx, y + ny) if cmd == "m" else (nx, ny)
                sx, sy = x, y
                cur = [x, y]
                out.append(cur)
                cmd = "l" if cmd == "m" else "L"
            elif cmd in "Ll":
                nx, ny = num(), num()
                nx, ny = (x + nx, y + ny) if cmd == "l" else (nx, ny)
                cur += [x + (nx - x) / 3, y + (ny - y) / 3, x + 2 * (nx - x) / 3, y + 2 * (ny - y) / 3, nx, ny]
                x, y = nx, ny
            elif cmd in "Cc":
                p = [num() for _ in range(6)]
                if cmd == "c":
                    p = [p[k] + (x if k % 2 == 0 else y) for k in range(6)]
                cur += p
                x, y = p[4], p[5]
    return [[(v if k % 2 == 0 else H - v) / UP for k, v in enumerate(p)] for p in out]


def classify(a, inside, colors):
    cols = np.stack([rgb(c) for c in colors])
    d = ((a[..., None, :] - cols) ** 2).sum(-1)
    return np.where(inside, d.argmin(-1), -1)


def blend(m):
    return np.asarray(Image.fromarray((m * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.6))) / 255.0


def hand(name):
    frame, pts, (wx, wy), ang = HANDS[name]
    a = load(frame)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    # skin and its shading: warm, not the orange tie or rim light, not white cloth, not navy
    skin = (r > 140) & (r - b > 38) & (b > 48) & (g > 70)
    inside = poly(a.shape, pts) & skin & (alpha(a) > 0.5)
    k = classify(a, inside, [SKIN, LIGHT, SHADE, LINE])
    layers = [(SKIN, inside, 3000), (LIGHT, k == 1, 1100), (SHADE, k >= 2, 700), (LINE, k == 3, 620)]
    ca, sa = math.cos(math.radians(-ang)), math.sin(math.radians(-ang))
    out = []
    for col, m, turd in layers:
        ps = trace(blend(m), turd)
        loc = []
        for p in ps:
            q = []
            for x, y in zip(p[::2], p[1::2]):
                dx, dy = x - wx, y - wy
                q += [round(dx * ca - dy * sa, 1), round(dx * sa + dy * ca, 1)]
            loc.append(q)
        if loc:
            out.append([col, loc])
    return out


def hair():
    a = load("rest")
    al = alpha(a) > 0.5
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    box = poly(a.shape, HAIR_BOX) & al
    blue = box & (b > 150) & (b - r > 70)
    orange = box & (r > 170) & (g < 185) & (b < 70) & (r - g > 50)
    dark = box & (np.maximum(np.maximum(r, g), b) < 92)
    base = dark | blue | orange
    deep = dark & ((r + g + b) < 88)
    out = []
    for col, m, turd in [("#262436", dark, 900), ("#14131f", deep, 2200), ("#1c7dfb", blue, 500), ("#fa8204", orange, 500)]:
        ps = trace(blend(m), turd)
        out.append([col, [[round(v, 1) for v in p] for p in ps]])
    return out


def main():
    with ProcessPoolExecutor() as pool:
        h = pool.submit(hair)
        hands = dict(zip(HANDS, pool.map(hand, HANDS)))
        rig = {"hair": h.result(), "hands": hands}
    js = "/* Built by _src/build_rig.py. Traced hair and hands of the figure. */\nwindow.TOON_RIG=" + \
         json.dumps(rig, separators=(",", ":")).replace(".0,", ",").replace(".0]", "]") + ";\n"
    (ROOT / "rig.js").write_text(js)
    npt = lambda ls: sum(len(p) // 2 for _, ps in ls for p in ps)
    print("rig.js", len(js) // 1024, "KB; hair pts", npt(rig["hair"]), {n: npt(h) for n, h in rig["hands"].items()})


if __name__ == "__main__":
    main()
