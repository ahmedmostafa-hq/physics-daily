#!/usr/bin/env python3
"""يولّد أيقونات التطبيق (mipmap) — الأيقونات مش محفوظة كملفات binary في الريبو."""
import os, sys
from PIL import Image, ImageDraw

RES = sys.argv[1] if len(sys.argv) > 1 else 'src/res'
SIZES = {'mdpi': 48, 'hdpi': 72, 'xhdpi': 96, 'xxhdpi': 144, 'xxxhdpi': 192}

for dpi, s in SIZES.items():
    d = os.path.join(RES, 'mipmap-' + dpi)
    os.makedirs(d, exist_ok=True)
    img = Image.new('RGBA', (s, s), (0, 0, 0, 0))
    dr = ImageDraw.Draw(img)
    dr.rounded_rectangle([0, 0, s - 1, s - 1], radius=int(s * 0.22), fill=(17, 32, 58, 255))
    pts = [(0.56, 0.10), (0.30, 0.55), (0.47, 0.55), (0.42, 0.90), (0.70, 0.44), (0.52, 0.44)]
    dr.polygon([(x * s, y * s) for x, y in pts], fill=(64, 224, 208, 255))
    dr.ellipse([s * 0.72, s * 0.72, s * 0.90, s * 0.90], fill=(255, 196, 0, 255))
    img.save(os.path.join(d, 'ic_launcher.png'))
print('icons written to', RES)
