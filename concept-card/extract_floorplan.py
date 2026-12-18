#!/usr/bin/env python3
"""Extract a floorplan graphic from a plan set PDF sheet.

Algorithm:
1. Render specified PDF page at high resolution (300 DPI) using Ghostscript.
2. Detect drawing components (walls/features) and filter out title block borders.
3. Perform exterior-only flood fill & hole filling to build a solid house footprint mask (slabs, interior walls, room fills stay 100% solid).
4. Dilate mask by outer_margin (e.g., 10-15px) to retain a subtle white outer edge around exterior walls.
5. Make exterior pixels 100% transparent.
6. Output transparent PNG ready for concept card drop & glow compositing.
"""

import argparse
import os
import subprocess
import sys
from pathlib import Path
import numpy as np
from PIL import Image
from scipy import ndimage


def render_pdf_page(pdf_path, page_num, dpi=300):
    tmp_out = f"/tmp/pdf_page_{os.getpid()}_{page_num}.png"
    cmd = [
        "gs",
        "-dNOPAUSE",
        "-dBATCH",
        "-sDEVICE=png16m",
        f"-r{dpi}",
        f"-dFirstPage={page_num}",
        f"-dLastPage={page_num}",
        f"-sOutputFile={tmp_out}",
        str(pdf_path)
    ]
    res = subprocess.run(cmd, capture_output=True, text=True)
    if res.returncode != 0 or not os.path.exists(tmp_out):
        raise RuntimeError(f"Ghostscript failed: {res.stderr or res.stdout}")
    return tmp_out


def extract_floorplan_from_image(img_path, output_path, bridge_gap=25, outer_margin=15, crop_bbox=None):
    im = Image.open(img_path).convert('RGBA')
    
    if crop_bbox:
        im = im.crop(crop_bbox)
        
    arr = np.array(im)
    r, g, b, a = arr[:, :, 0], arr[:, :, 1], arr[:, :, 2], arr[:, :, 3]
    
    # 1. Identify non-white pixels (drawing lines, text, walls)
    drawn = (r < 220) | (g < 220) | (b < 220)
    
    # If no explicit crop_bbox was given, isolate the largest central drawing component
    if not crop_bbox:
        labeled, num_features = ndimage.label(drawn)
        if num_features > 0:
            sizes = ndimage.sum(drawn, labeled, range(1, num_features + 1))
            objects = ndimage.find_objects(labeled)
            # Find feature with largest area excluding page frame
            h_max, w_max = arr.shape[0], arr.shape[1]
            valid_feats = []
            for i, obj in enumerate(objects):
                h = obj[0].stop - obj[0].start
                w = obj[1].stop - obj[1].start
                # Skip full page frame
                if h > 0.9 * h_max or w > 0.9 * w_max:
                    continue
                valid_feats.append((sizes[i], obj))
            if valid_feats:
                valid_feats.sort(key=lambda x: x[0], reverse=True)
                top_obj = valid_feats[0][1]
                # Crop drawing with margin
                y1 = max(0, top_obj[0].start - 100)
                y2 = min(h_max, top_obj[0].stop + 100)
                x1 = max(0, top_obj[1].start - 100)
                x2 = min(w_max, top_obj[1].stop + 100)
                im = im.crop((x1, y1, x2, y2))
                arr = np.array(im)
                r, g, b, a = arr[:, :, 0], arr[:, :, 1], arr[:, :, 2], arr[:, :, 3]
                drawn = (r < 220) | (g < 220) | (b < 220)

    # 2. Dilate lines to bridge window/door openings
    closed = ndimage.binary_dilation(drawn, iterations=bridge_gap)
    
    # 3. Fill interior holes (slabs, rooms, interior walls)
    house_mask = ndimage.binary_fill_holes(closed)
    
    # 4. Dilate house mask to leave a white edge margin around exterior walls
    margin_mask = ndimage.binary_dilation(house_mask, iterations=outer_margin)
    
    # 5. Mask output: original pixels inside margin_mask, transparent outside
    out_arr = arr.copy()
    out_arr[~margin_mask] = [0, 0, 0, 0]
    
    out_im = Image.fromarray(out_arr)
    bbox = out_im.getbbox()
    if bbox:
        out_im = out_im.crop(bbox)
        
    out_im.save(output_path)
    print(f"Extracted floorplan saved to {output_path} ({out_im.size[0]}x{out_im.size[1]}px)")
    return output_path


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--pdf", help="Path to PDF plan set")
    ap.add_argument("--page", type=int, default=1, help="Page number (1-indexed)")
    ap.add_argument("--image", help="Direct path to rendered page image (if PDF not used)")
    ap.add_argument("--out", required=True, help="Output PNG path")
    ap.add_argument("--bridge-gap", type=int, default=25, help="px dilation to bridge doors/windows")
    ap.add_argument("--outer-margin", type=int, default=15, help="px white margin buffer around exterior walls")
    args = ap.parse_args()

    if args.pdf:
        img_file = render_pdf_page(args.pdf, args.page)
    elif args.image:
        img_file = args.image
    else:
        sys.exit("Error: --pdf or --image required")

    extract_floorplan_from_image(img_file, args.out, bridge_gap=args.bridge_gap, outer_margin=args.outer_margin)
    
    if args.pdf and os.path.exists(img_file):
        os.remove(img_file)

if __name__ == "__main__":
    main()
