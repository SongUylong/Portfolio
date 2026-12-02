#!/usr/bin/env python3
"""Build the link-preview card (assets/og.jpg, 1200x630).

Takes the cartoon from index.html, freezes it in the waving pose (pose.json holds the
rig output captured from the live page), lays it out with the name, and renders a PNG
with headless Brave. Run from anywhere: python3 _src/og/build_og.py
"""
import json, os, re, subprocess

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
BRAVE = "/Applications/Brave Browser.app/Contents/MacOS/Brave Browser"

html = open(os.path.join(ROOT, "index.html")).read()
svg = re.search(r'<svg id="sequence".*?</svg>', html, re.S).group(0)
pose = json.load(open(os.path.join(HERE, "pose.json")))


def setattrs(m):
    tag, el_id = m.group(0), m.group(1)
    for k, v in pose.get(el_id, {}).items():
        if re.search(rf'\s{k}="', tag):
            tag = re.sub(rf'\s{k}="[^"]*"', f' {k}="{v}"', tag, count=1)
        else:
            tag = tag.replace(f'id="{el_id}"', f'id="{el_id}" {k}="{v}"', 1)
    return tag


svg = re.sub(r'<[a-zA-Z]+[^>]*\sid="([^"]+)"[^>]*?/?>', setattrs, svg)
# no page background or camera: the card draws its own background and crops the figure
svg = re.sub(r'<rect width="1600" height="900"[^>]*/>', "", svg)
svg = re.sub(r'<circle id="bgGlow"[^>]*/>', "", svg)
svg = svg.replace('viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice"',
                  'viewBox="290 70 860 950" preserveAspectRatio="xMidYMax slice"')
svg = svg.replace('class="breathe"', "")

card = f"""<!DOCTYPE html><html><head><meta charset="utf-8"><style>
@font-face {{ font-family: Chewy; src: url("../../assets/fonts/chewy.woff2"); }}
@font-face {{ font-family: Montserrat; font-weight: 400 700; src: url("../../assets/fonts/montserrat.woff2"); }}
@font-face {{ font-family: "Roboto Mono"; font-weight: 400 600; src: url("../../assets/fonts/roboto-mono.woff2"); }}
html, body {{ margin: 0; width: 1200px; height: 630px; overflow: hidden; }}
.card {{ position: relative; width: 1200px; height: 630px; overflow: hidden; color: #f3f7ff;
  font-family: Montserrat, sans-serif;
  background:
    radial-gradient(520px 420px at 78% 40%, rgba(255,81,0,.34), transparent 70%),
    radial-gradient(560px 520px at 0% 30%, rgba(33,150,243,.38), transparent 70%),
    linear-gradient(115deg, #001029 0%, #06204a 55%, #11305f 100%); }}
.grid {{ position: absolute; inset: 0; opacity: .5;
  background-image: linear-gradient(rgba(120,170,255,.08) 1px, transparent 1px),
                    linear-gradient(90deg, rgba(120,170,255,.08) 1px, transparent 1px);
  background-size: 40px 40px; }}
.fig {{ position: absolute; right: 10px; bottom: 0; width: 600px; height: 630px; }}
.fig svg {{ width: 100%; height: 100%; display: block; }}
#arm .fo {{ fill: none; stroke: #c98a7e; stroke-width: 14; stroke-linecap: round; stroke-linejoin: round; }}
#arm .fs {{ fill: none; stroke: #f4c6ad; stroke-width: 10.4; stroke-linecap: round; stroke-linejoin: round; }}
#arm #fo0 {{ stroke-width: 12; }} #arm #fs0 {{ stroke-width: 8.6; }}
#arm #fo2 {{ stroke-width: 14.6; }} #arm #fs2 {{ stroke-width: 11; }}
#arm #thO, #arm #thO2 {{ stroke-width: 16; }} #arm #thS {{ stroke-width: 12.2; }}
.txt {{ position: absolute; left: 72px; top: 0; bottom: 0; width: 560px; display: flex; flex-direction: column; justify-content: center; }}
.logo {{ width: 64px; height: 64px; border-radius: 14px; margin-bottom: 34px; }}
.hi {{ font-family: "Roboto Mono", monospace; font-size: 22px; letter-spacing: .08em; color: #daff3e; margin: 0 0 10px; }}
h1 {{ font-family: Chewy, sans-serif; font-weight: 400; font-size: 96px; line-height: .95; margin: 0; letter-spacing: .01em; }}
h2 {{ font-size: 34px; font-weight: 700; margin: 18px 0 0; color: #ff8a3d; }}
p {{ font-size: 23px; line-height: 1.45; margin: 22px 0 0; color: rgba(228,237,253,.9); max-width: 500px; }}
.url {{ position: absolute; left: 72px; bottom: 44px; font-family: "Roboto Mono", monospace; font-size: 20px;
  color: rgba(190,208,238,.85); letter-spacing: .04em; }}
.url b {{ color: #daff3e; font-weight: 600; }}
</style></head><body><div class="card"><div class="grid"></div>
<div class="fig">{svg}</div>
<div class="txt">
  <img class="logo" src="../../assets/img/logo.png" alt="">
  <div class="hi">HI, I'M</div>
  <h1>Song Uylong</h1>
  <h2>Full-Stack Developer</h2>
  <p>I code it and I design it.</p>
</div>
<div class="url"><b>&gt;</b> portfolio.uylonglab.xyz</div>
</div></body></html>"""

out_html = os.path.join(HERE, "og.html")
open(out_html, "w").write(card)
png = os.path.join(HERE, "og-render.png")
subprocess.run([BRAVE, "--headless=new", "--disable-gpu", "--hide-scrollbars", "--force-device-scale-factor=1",
                "--allow-file-access-from-files", f"--screenshot={png}", "--window-size=1200,630",
                "--virtual-time-budget=3000", "file://" + out_html], check=True, capture_output=True)
subprocess.run(["magick", png, "-strip", "-quality", "88", os.path.join(ROOT, "assets", "og.jpg")], check=True)
os.remove(png)
print("wrote assets/og.jpg")
