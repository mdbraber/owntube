"""Makes the OwnTube Kids artwork (web, iOS, Android TV, tvOS) from mark.svg.
Run from apps/tv/assets/kids with ImageMagick installed. The chevron is drawn
separately: ImageMagick's SVG renderer drops stroked paths."""
import os, subprocess, tempfile
FONT = "/System/Library/Fonts/Supplemental/Arial Rounded Bold.ttf"
A = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../.."))  # apps/
BLUE = "#2E5FD8"
def m(*args): subprocess.run(["magick", *args], check=True)
os.makedirs(f"{A}/tv/assets/kids/appletv", exist_ok=True)
os.makedirs(f"{A}/ios/assets/kids", exist_ok=True)
HERE = os.path.dirname(os.path.abspath(__file__))
os.chdir(tempfile.mkdtemp())  # scratch files
# The mark, 1024 square: mark.svg plus the chevron.
K = 1024 / 36
chevron = " ".join(f"{x*K:.1f},{y*K:.1f}" for x, y in [(22.5, 13.4), (28.6, 18), (22.5, 22.6)])
m("-background", "none", os.path.join(HERE, "mark.svg"), "-resize", "1024x1024", "-fill", "none", "-stroke", "#2E5FD8",
  "-strokewidth", str(2.7 * K), "-draw", f"stroke-linecap round stroke-linejoin round polyline {chevron}", "mark1024.png")
# Rounded tile (transparent corners), 1024.
m("mark1024.png", "(", "-size", "1024x1024", "xc:none", "-fill", "white", "-draw", "roundrectangle 0,0 1023,1023 270,270", ")",
  "-compose", "DstIn", "-composite", "tile1024.png")
# Full-bleed squares.
m("mark1024.png", "-alpha", "off", f"{A}/ios/assets/kids/icon.png")
for size, name in [(192, "kids-192.png"), (512, "kids-512.png"), (180, "kids-apple-touch-icon.png")]:
    m("mark1024.png", "-alpha", "off", "-resize", f"{size}x{size}", f"{A}/web/public/{name}")
m("tile1024.png", "-resize", "512x512", f"{A}/tv/assets/kids/icon.png")

def wordmark(height, out):
    """'owntube' white + 'kids' yellow, transparent background, `height` px tall text."""
    pt = height
    m("-background", "none", "-font", FONT, "-pointsize", str(pt), "-fill", "white", "label:owntube ", "ow.png")
    m("-background", "none", "-font", FONT, "-pointsize", str(pt), "-fill", "#FFC531", "label:kids", "kd.png")
    m("ow.png", "kd.png", "+append", out)

def lockup(w, h, tile_frac, out, bg=None):
    """Tile + wordmark centred on a w×h canvas (transparent unless bg)."""
    tile = int(h * tile_frac)
    m("tile1024.png", "-resize", f"{tile}x{tile}", "t.png")
    wordmark(int(tile * 0.62), "wm.png")
    gap = int(tile * 0.18)
    ww = int(subprocess.run(["magick", "identify", "-format", "%w", "wm.png"], capture_output=True, text=True, check=True).stdout)
    m("wm.png", "-background", "none", "-gravity", "center", "-extent", f"{ww}x{tile}", "wm2.png")
    m("t.png", "(", "-size", f"{gap}x{tile}", "xc:none", ")", "wm2.png",
      "-background", "none", "+append", "lk.png")
    m("lk.png", "-resize", f"{int(w*.78)}x{int(h*.7)}>", "lk.png")
    base = ["-size", f"{w}x{h}", f"xc:{bg}"] if bg else ["-size", f"{w}x{h}", "xc:none"]
    m(*base, "lk.png", "-gravity", "center", "-composite", out)

# Android TV banner 320x180, opaque.
lockup(1280, 720, 0.34, "banner-big.png", BLUE)
m("banner-big.png", "-resize", "320x180", f"{A}/tv/assets/kids/banner.png")
# Apple TV: back = plain colour with soft bubbles; front = the lockup.
def back(w, h, out):
    m("-size", f"{w}x{h}", f"xc:{BLUE}", "-fill", "rgba(255,255,255,0.10)",
      "-draw", f"circle {int(w*.12)},{int(h*.2)} {int(w*.12)},{int(h*.2+h*.22)}",
      "-draw", f"circle {int(w*.9)},{int(h*.85)} {int(w*.9)},{int(h*.85+h*.3)}", out)
for (w, h, suffix) in [(1280, 768, ""), (400, 240, "-small"), (800, 480, "-small@2x")]:
    back(w, h, f"{A}/tv/assets/kids/appletv/icon{suffix}-back.png")
    lockup(w, h, 0.36, f"{A}/tv/assets/kids/appletv/icon{suffix}-front.png")
for (w, h, name) in [(1920, 720, "top-shelf"), (3840, 1440, "top-shelf@2x"), (2320, 720, "top-shelf-wide"), (4640, 1440, "top-shelf-wide@2x")]:
    lockup(w, h, 0.22, f"{A}/tv/assets/kids/appletv/{name}.png", BLUE)
# The wordmark on the TV's server and sign-in screens (dark background).
lockup(1008, 216, 0.92, f"{A}/tv/assets/kids/logo-wordmark.png")
print("ok")
