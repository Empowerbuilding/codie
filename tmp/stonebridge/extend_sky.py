"""Add sky above a house picture without AI (Michael's idea, 2026-12-20):
take a clip of the top of the picture, stretch it downwards, blur it a little, and
feather it into the top of the picture. Returns the taller picture."""
from PIL import Image, ImageFilter
import numpy as np

def extend_sky(img, clip_share=0.05, add_px=400, blur=25):
    w, h = img.size
    clip_h = max(2, round(h * clip_share))
    base = img.convert('RGB')
    clip = base.crop((0, 0, w, clip_h))
    # the extension: the clip stretched to cover the new sky plus an overlap on the picture's own top
    ext_h = add_px + clip_h
    ext = clip.resize((w, ext_h), Image.BICUBIC).filter(ImageFilter.GaussianBlur(blur))
    out = Image.new('RGB', (w, h + add_px))
    out.paste(base, (0, add_px))
    # alpha: solid above the picture, fading out over the overlap so the real sky shows through
    rows = np.linspace(0.0, 1.0, ext_h)                      # 0 at the top of the extension
    overlap_start = add_px / max(1, ext_h - 1)
    a = np.clip((1.0 - rows) / max(1e-6, 1.0 - overlap_start), 0, 1)   # 1 above the overlap, -> 0 at its bottom
    a = a * a * (3 - 2 * a)                                  # smooth step
    alpha = Image.fromarray((a * 255).astype('uint8')).resize((w, ext_h))
    out.paste(ext, (0, 0), alpha)
    return out
