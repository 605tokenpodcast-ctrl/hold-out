"""Smooths the stair-stepped edges of what's painted on the plane, the helicopter and the boat (letters, stripes, badges) in ../src/art/rides.webp, which were baked hard, a pixel to a centimetre.

    python marks.py <rides.webp as of commit 8824593> <out.webp>        Its input is that picture, never its own output."""
import sys
import numpy as np
from PIL import Image, ImageFilter
src = Image.open(sys.argv[1]).convert('RGB'); K = 4; W, H = src.size; a = np.asarray(src).astype(np.float32); out = a.copy(); T = 256; P = 16
for y in range(0, H, T):
    for x in range(0, W, T):
        box = (max(0, x - P), max(0, y - P), min(W, x + T + P), min(H, y + T + P)); t = src.crop(box); w, h = t.size
        # The outline a rounder brush would have left: the commonest side of each edge within a brush's width of it, at four times the size.
        b = t.resize((w * K, h * K), Image.NEAREST)
        for _ in range(2): b = b.filter(ImageFilter.MedianFilter(9))
        b = np.asarray(b.filter(ImageFilter.GaussianBlur(1.6)).resize((w, h), Image.BOX)).astype(np.float32)
        # Only at the strong edges: panel lines, rivets and dirt stay as they are.
        g = np.asarray(t).astype(np.float32); m = np.maximum(np.asarray(t.filter(ImageFilter.MaxFilter(3))).astype(np.float32) - np.asarray(t.filter(ImageFilter.MinFilter(3))).astype(np.float32), 0).max(2)
        k = np.clip((m - 70) / 50, 0, 1); k = np.asarray(Image.fromarray((k * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(3))).astype(np.float32)[..., None] / 255
        r = g * (1 - k) + b * k; ox, oy = x - box[0], y - box[1]; e = r[oy:oy + T, ox:ox + T]; out[y:y + e.shape[0], x:x + e.shape[1]] = e
Image.fromarray(np.clip(out + 0.5, 0, 255).astype(np.uint8)).save(sys.argv[2], 'WEBP', quality=86, method=6)
