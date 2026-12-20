"""Sky above a house picture without AI, second method: mirror the picture's own sky band
(flip it vertically) so the clouds continue at their real size, soften it, and feather it
into the picture. Returns the taller picture."""
from PIL import Image, ImageFilter
import numpy as np

def extend_sky_mirror(img, band_px, add_px, blur=14, feather_px=220):
    base = img.convert('RGB'); w, h = base.size
    band = min(band_px, add_px)
    mirror = base.crop((0, 0, w, band)).transpose(Image.FLIP_TOP_BOTTOM)
    if add_px > band:                                   # a little stretch only when the band is not tall enough
        mirror = mirror.resize((w, add_px), Image.BICUBIC)
    mirror = mirror.filter(ImageFilter.GaussianBlur(blur))
    out = Image.new('RGB', (w, h + add_px))
    out.paste(base, (0, add_px))
    # the extension overlaps the picture's top `feather_px` rows and fades out over them
    ext_h = add_px + feather_px
    ext = Image.new('RGB', (w, ext_h)); ext.paste(mirror, (0, 0))
    # below the mirrored band continue with the mirror's last row stretched (only when feather > band remainder)
    if ext_h > mirror.size[1]:
        rest = ext_h - mirror.size[1]
        tail = mirror.crop((0, mirror.size[1] - 2, w, mirror.size[1] - 1)).resize((w, rest), Image.BICUBIC).filter(ImageFilter.GaussianBlur(blur))
        ext.paste(tail, (0, mirror.size[1]))
    rows = np.linspace(0.0, 1.0, ext_h)
    start = add_px / max(1, ext_h - 1)                  # where the overlap begins
    a = np.clip((1.0 - rows) / max(1e-6, 1.0 - start), 0, 1)
    a = a * a * (3 - 2 * a)
    alpha = Image.fromarray((a * 255).astype('uint8')).resize((w, ext_h))
    out.paste(ext, (0, 0), alpha)
    return out
