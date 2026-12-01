"""Makes the OwnTube Music artwork (web, iOS, Android TV, tvOS): the OwnTube
mark in white on a red disc, on black. Run with ImageMagick installed. Drawn
with ImageMagick's own primitives (its SVG renderer drops stroked paths)."""
import os, subprocess, tempfile

FONT = "/System/Library/Fonts/Supplemental/Arial Rounded Bold.ttf"
A = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../.."))  # apps/
BLACK = "#030303"
RED = "#FF0033"
os.chdir(tempfile.mkdtemp())


def m(*args):
    subprocess.run(["magick", *args], check=True)


# The mark, 1024 square: the OwnTube mark scaled into a red disc.
S = 1024
K = S / 36
C = (18, 18)          # disc centre
MC = (19.9, 18.8)     # the mark's own centre
F = 0.72              # how much of its size it keeps


def p(x, y):
    return f"{((x - MC[0]) * F + C[0]) * K:.1f},{((y - MC[1]) * F + C[1]) * K:.1f}"


triangle = " ".join(p(x, y) for x, y in [(10.6, 10.4), (10.6, 25.7), (23.6, 18.0)])
chevron = " ".join(p(x, y) for x, y in [(22.5, 13.4), (28.6, 18), (22.5, 22.6)])
bar = f"{p(21.2, 25)} {p(29.2, 27.8)}"
r = 13 * K
m("-size", f"{S}x{S}", f"xc:{BLACK}",
  "-fill", RED, "-draw", f"circle {C[0]*K},{C[1]*K} {C[0]*K},{C[1]*K + r}",
  "-fill", "white", "-stroke", "white", "-strokewidth", str(1.2 * K * F),
  "-draw", f"stroke-linejoin round polygon {triangle}",
  "-fill", "none", "-strokewidth", str(2.7 * K * F),
  "-draw", f"stroke-linecap round stroke-linejoin round polyline {chevron}",
  "-fill", "white", "-stroke", "none",
  "-draw", f"roundrectangle {bar} {1.4*K*F},{1.4*K*F}",
  "mark1024.png")
# Rounded tile (transparent corners).
m("mark1024.png", "(", "-size", "1024x1024", "xc:none", "-fill", "white", "-draw",
  "roundrectangle 0,0 1023,1023 270,270", ")", "-compose", "DstIn", "-composite", "tile1024.png")

m("mark1024.png", "-alpha", "off", f"{A}/ios/assets/music/icon.png")
for size, name in [(192, "music-192.png"), (512, "music-512.png"), (180, "music-apple-touch-icon.png")]:
    m("mark1024.png", "-alpha", "off", "-resize", f"{size}x{size}", f"{A}/web/public/{name}")
m("tile1024.png", "-resize", "512x512", f"{A}/tv/assets/music/icon.png")


def wordmark(height, out):
    m("-background", "none", "-font", FONT, "-pointsize", str(height), "-fill", "white", "label:owntube ", "ow.png")
    m("-background", "none", "-font", FONT, "-pointsize", str(height), "-fill", RED, "label:music", "mu.png")
    m("ow.png", "mu.png", "+append", out)


def lockup(w, h, tile_frac, out, bg=None):
    tile = int(h * tile_frac)
    m("tile1024.png", "-resize", f"{tile}x{tile}", "t.png")
    wordmark(int(tile * 0.62), "wm.png")
    gap = int(tile * 0.18)
    ww = int(subprocess.run(["magick", "identify", "-format", "%w", "wm.png"], capture_output=True, text=True, check=True).stdout)
    m("wm.png", "-background", "none", "-gravity", "center", "-extent", f"{ww}x{tile}", "wm2.png")
    m("t.png", "(", "-size", f"{gap}x{tile}", "xc:none", ")", "wm2.png", "-background", "none", "+append", "lk.png")
    m("lk.png", "-resize", f"{int(w*.78)}x{int(h*.7)}>", "lk.png")
    base = ["-size", f"{w}x{h}", f"xc:{bg}"] if bg else ["-size", f"{w}x{h}", "xc:none"]
    m(*base, "lk.png", "-gravity", "center", "-composite", out)


lockup(1280, 720, 0.34, "banner-big.png", BLACK)
m("banner-big.png", "-resize", "320x180", f"{A}/tv/assets/music/banner.png")


def back(w, h, out):
    m("-size", f"{w}x{h}", f"radial-gradient:#3a0010-{BLACK}", out)


for (w, h, suffix) in [(1280, 768, ""), (400, 240, "-small"), (800, 480, "-small@2x")]:
    back(w, h, f"{A}/tv/assets/music/appletv/icon{suffix}-back.png")
    lockup(w, h, 0.36, f"{A}/tv/assets/music/appletv/icon{suffix}-front.png")
for (w, h, name) in [(1920, 720, "top-shelf"), (3840, 1440, "top-shelf@2x"), (2320, 720, "top-shelf-wide"), (4640, 1440, "top-shelf-wide@2x")]:
    lockup(w, h, 0.22, f"{A}/tv/assets/music/appletv/{name}.png", BLACK)
lockup(1008, 216, 0.92, f"{A}/tv/assets/music/logo-wordmark.png")
print("ok")
