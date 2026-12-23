#!/usr/bin/env python3
"""Build the link-preview card (assets/og.jpg, 1200x630).

The figure is the one on the page: toon.js draws it, frozen in the waving pose.
Run from anywhere: python3 _src/og/build_og.py
Then bump og.jpg?v= in index.html (three places) so apps fetch the new card.
Needs playwright-core and its headless Chromium (set PLAYWRIGHT_CORE / CHROMIUM if they moved).
Do not point it at Brave: a headless copy makes macOS think Eric's own Brave is already open.
"""
import json
import os
import subprocess

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
CHROMIUM = os.environ.get("CHROMIUM", os.path.expanduser(
    "~/.cache/ms-playwright-local/chromium_headless_shell-1255/chrome-headless-shell-mac-arm64/chrome-headless-shell"))
PLAYWRIGHT = os.environ.get("PLAYWRIGHT_CORE", os.path.expanduser(
    "~/code/salaIntern/sala-sprint/node_modules/playwright-core"))

CARD = """<!DOCTYPE html><html class="motion"><head><meta charset="utf-8"><style>
@font-face { font-family: Chewy; src: url("../../assets/fonts/chewy.woff2"); }
@font-face { font-family: Montserrat; font-weight: 400 700; src: url("../../assets/fonts/montserrat.woff2"); }
@font-face { font-family: "Roboto Mono"; font-weight: 400 600; src: url("../../assets/fonts/roboto-mono.woff2"); }
html, body { margin: 0; width: 1200px; height: 630px; overflow: hidden; }
.card { position: relative; width: 1200px; height: 630px; overflow: hidden; color: #f3f7ff; font-family: Montserrat, sans-serif;
  background:
    radial-gradient(520px 460px at 76% 44%, rgba(255,81,0,.46), transparent 72%),
    radial-gradient(560px 520px at 0% 30%, rgba(33,150,243,.42), transparent 70%),
    linear-gradient(115deg, #001029 0%, #06204a 55%, #11305f 100%); }
.grid { position: absolute; inset: 0; opacity: .6;
  background-image: linear-gradient(rgba(120,170,255,.08) 1px, transparent 1px), linear-gradient(90deg, rgba(120,170,255,.08) 1px, transparent 1px);
  background-size: 44px 44px; }
#stage { position: absolute; left: -9999px; top: 0; width: 1200px; height: 3000px; }
#fig { position: absolute; right: 0; bottom: 0; width: 680px; height: 630px; }
.prop { position: absolute; }
.txt { position: absolute; left: 72px; top: 0; bottom: 34px; width: 560px; display: flex; flex-direction: column; justify-content: center; }
.logo { width: 64px; height: 64px; box-sizing: border-box; padding: 8px; object-fit: contain; background: #fff; border-radius: 15px; margin-bottom: 26px; box-shadow: 0 0 34px rgba(255,81,0,.4); }
.hi { font-family: "Roboto Mono", monospace; font-size: 23px; letter-spacing: .08em; color: #daff3e; margin: 0 0 8px; }
h1 { font-family: Chewy, sans-serif; font-weight: 400; font-size: 112px; line-height: .88; margin: 0; letter-spacing: .01em; }
h1 b { display: block; font-weight: 400; color: #ff5100; text-shadow: 3px 0 0 rgba(33,150,243,.55); }
h2 { font-size: 34px; font-weight: 700; margin: 26px 0 0; }
p { font-size: 23px; line-height: 1.45; margin: 8px 0 0; color: rgba(228,237,253,.9); }
.url { position: absolute; left: 72px; bottom: 34px; font-family: "Roboto Mono", monospace; font-size: 20px; color: rgba(190,208,238,.9); letter-spacing: .04em; }
.url b { color: #daff3e; font-weight: 600; }
</style></head><body><div class="card"><div class="grid"></div>
<img class="prop" src="../../assets/props/pencil.webp" style="left:548px;top:46px;width:92px" alt="">
<img class="prop" src="../../assets/props/rocket.webp" style="left:1058px;top:38px;width:112px" alt="">
<canvas id="fig" width="1360" height="1260"></canvas>
<div class="txt">
  <img class="logo" src="../../assets/img/logo.png" alt="">
  <div class="hi">HI, I'M</div>
  <h1>Song <b>Uylong</b></h1>
  <h2>Full-Stack Developer</h2>
  <p>I code it and I design it.</p>
</div>
<div class="url"><b>&gt;</b> portfolio.uylonglab.xyz</div>
<div id="stage"><canvas id="figure"></canvas></div>
</div>
<script src="../../rig.js"></script><script src="../../toon.js"></script>
<script>
  Toon.measure();
  Toon._freeze("contact");
  // copy the upper body: art pixels (left, top) at `zoom` card pixels each
  const src = document.getElementById("figure"), out = document.getElementById("fig"), k = src.width / 1084, zoom = 0.78, left = 66, top_ = 34;
  out.getContext("2d").drawImage(src, (left + 30) * k, (top_ + 110) * k, 680 / zoom * k, 630 / zoom * k, 0, 0, 1360, 1260);
  document.fonts.ready.then(() => { document.title = "ready"; });
</script></body></html>"""

out_html = os.path.join(HERE, "og.html")
with open(out_html, "w") as f:
    f.write(CARD)
png = os.path.join(HERE, "og-render.png")
shot = """
const { chromium } = require(%s);
(async () => {
  const b = await chromium.launch({ executablePath: %s, headless: true });
  try {
  const p = await b.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 2 });
  p.on('pageerror', (e) => { console.error(e.message); process.exitCode = 1; });
  await p.goto(%s); await p.waitForFunction(() => document.title === 'ready' && [...document.images].every((i) => i.complete && i.naturalWidth));
  await p.screenshot({ path: %s });
  } finally { await b.close(); }
})();
""" % tuple(json.dumps(v) for v in (PLAYWRIGHT, CHROMIUM, "file://" + out_html, png))
subprocess.run(["node", "-e", shot], check=True, timeout=60)
subprocess.run(["magick", png, "-resize", "1200x630", "-strip", "-quality", "90", os.path.join(ROOT, "assets", "og.jpg")], check=True)
os.remove(png)
print("wrote assets/og.jpg")
