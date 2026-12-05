# Génère les icônes PNG de SOS Maison (maison blanche + clé orange sur fond bleu).
from PIL import Image, ImageDraw
import math, sys, os
def icon(size, pad=0.0):
    S = 1024
    im = Image.new("RGB", (S, S))
    d = ImageDraw.Draw(im)
    for y in range(S):  # dégradé diagonal approximé vertical
        t = y / S
        c = tuple(int(a + (b - a) * t) for a, b in zip((0x2A, 0x6C, 0xB0), (0x16, 0x32, 0x4F)))
        d.line([(0, y), (S, y)], fill=c)
    k = (1 - 2 * pad) * S / 108.0
    o = pad * S
    P = lambda x, y: (o + x * k, o + y * k)
    d.polygon([P(54, 30), P(80, 52), P(76, 56), P(74, 54), P(74, 78), P(34, 78), P(34, 54), P(32, 56), P(28, 52)], fill="white")
    # clé plate tournée de -45° autour de (54, 62)
    a = math.radians(-45)
    R = lambda x, y: P(54 + (x - 54) * math.cos(a) - (y - 62) * math.sin(a), 62 + (x - 54) * math.sin(a) + (y - 62) * math.cos(a))
    org = (232, 89, 12)
    d.polygon([R(51.5, 58), R(56.5, 58), R(56.5, 74), R(51.5, 74)], fill=org)
    cx, cy = R(54, 76.5 - 2.5 + 0)  # bout arrondi
    r = 2.5 * k; d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=org)
    cx, cy = R(54, 52); r = 7 * k; d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=org)
    d.polygon([R(51.5, 43), R(56.5, 43), R(56.5, 52), R(51.5, 52)], fill="white")
    return im.resize((size, size), Image.LANCZOS)
out = sys.argv[1] if len(sys.argv) > 1 else "icons"
os.makedirs(out, exist_ok=True)
icon(180, -0.12).save(f"{out}/apple-touch-icon.png")
icon(192, -0.12).save(f"{out}/icon-192.png")
icon(512, -0.12).save(f"{out}/icon-512.png")
icon(512, 0.0).save(f"{out}/icon-maskable-512.png")
