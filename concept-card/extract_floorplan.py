#!/usr/bin/env python3
"""Extract a floorplan graphic from a plan set PDF sheet.

Algorithm:
1. Render the PDF page (Ghostscript) or load a page image.
2. Mark every non-paper-white pixel as ink.
3. Drop thin ink (dimension lines, grid dashes, leaders, text strokes) so only
   solid shapes remain: walls, room fills, patios, slabs, fixtures.
4. Close small gaps between the solid shapes and fill interior holes, then keep
   the largest result. Title blocks, logos and notes are separate shapes far
   from the house, so they are dropped.
5. Rooms drawn only with thin lines (hollow walls, unfilled rooms) would be
   missed by step 4. They are found as blank areas the page background cannot
   flow into, and grown out to the outer wall lines.
6. Keep the original drawing inside the footprint, add a clean white rim
   (outer_margin) outside the exterior walls, make everything else transparent.
7. Crop to the footprint and save a transparent PNG.

QA: the footprint is hole-filled by construction, so no spot inside the house
(slab, room, patio) can be cut out. The hole count is printed after every run.
"""

import argparse
import os
import subprocess
import sys

import numpy as np
from PIL import Image
from scipy import ndimage


def render_pdf_page(pdf_path, page_num, dpi=150):
    tmp_out = f"/tmp/pdf_page_{os.getpid()}_{page_num}.png"
    cmd = [
        "gs",
        "-dNOPAUSE",
        "-dBATCH",
        "-dQUIET",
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


def disk(radius):
    """Round structuring element (True inside the circle)."""
    y, x = np.ogrid[-radius:radius + 1, -radius:radius + 1]
    return (x * x + y * y) <= radius * radius


def grow(mask, radius):
    """Dilate a boolean mask by `radius` px."""
    if radius <= 0:
        return mask.copy()
    return ndimage.distance_transform_edt(~mask) <= radius


def shrink(mask, radius):
    """Erode a boolean mask by `radius` px."""
    if radius <= 0:
        return mask.copy()
    return ndimage.distance_transform_edt(mask) > radius


def largest_component(mask):
    """Keep only the largest connected shape in a boolean mask."""
    labels, count = ndimage.label(mask)
    if count == 0:
        return mask
    sizes = ndimage.sum(mask, labels, range(1, count + 1))
    return labels == (int(np.argmax(sizes)) + 1)


def clear_sheet_frame(lines):
    """Plan sheets have a thin frame line close to the page edge. Return a copy
    of the lines with that frame wiped, so the page background can flow past it.
    Without this the whole sheet would count as one enclosed room."""
    cleared = lines.copy()
    height, width = lines.shape
    search = 0.08  # the frame is always within the outer 8% of the page

    def wipe_rows(rows):
        for r in rows:
            if lines[r].mean() > 0.6:
                end = r
                while end < height and lines[end].mean() > 0.3 and abs(end - r) < 200:
                    end += 1
                if r < height / 2:
                    lo, hi = 0, end + 3
                else:
                    lo, hi = r - 3, height
                cleared[lo:hi, :] = False
                return

    def wipe_cols(cols):
        for c in cols:
            if lines[:, c].mean() > 0.6:
                end = c
                while end < width and lines[:, end].mean() > 0.3 and abs(end - c) < 200:
                    end += 1
                if c < width / 2:
                    lo, hi = 0, end + 3
                else:
                    lo, hi = c - 3, width
                cleared[:, lo:hi] = False
                return

    wipe_rows(range(0, int(height * search)))
    wipe_rows(range(height - 1, height - int(height * search), -1))
    wipe_cols(range(0, int(width * search)))
    wipe_cols(range(width - 1, width - int(width * search), -1))
    return cleared


def enclosed_region_labels(lines):
    """Label every blank area the page background cannot flow into, i.e. rooms
    outlined by thin lines (hollow walls). Returns a label image where 0 means
    page background or line, and any other number is one enclosed area.
    The flow goes around lines in 4 directions, so a 1 px line is a complete wall."""
    blank = ~clear_sheet_frame(lines)
    labels, _ = ndimage.label(blank, structure=[[0, 1, 0], [1, 1, 1], [0, 1, 0]])
    edge_labels = np.unique(np.concatenate([
        labels[0, :], labels[-1, :], labels[:, 0], labels[:, -1]
    ]))
    edge_labels = edge_labels[edge_labels != 0]
    labels[np.isin(labels, edge_labels)] = 0
    return labels


def save_preview(pil_image, path, max_side=1200, background=(26, 26, 30)):
    """Write a small JPG preview. Transparent areas show as `background`."""
    im = pil_image.convert("RGBA")
    bg = Image.new("RGBA", im.size, background + (255,))
    flat = Image.alpha_composite(bg, im).convert("RGB")
    flat.thumbnail((max_side, max_side))
    flat.save(path, quality=85)
    print(f"Preview saved to {path} ({flat.size[0]}x{flat.size[1]}px)")


def mask_preview(mask):
    """White mask on black, for reviewing what was detected."""
    out = np.zeros(mask.shape + (4,), dtype=np.uint8)
    out[mask] = [255, 255, 255, 255]
    return Image.fromarray(out, "RGBA")


def extract_floorplan_from_image(img_path, output_path, bridge_gap=25, outer_margin=15,
                                 thin_radius=4, merge_radius=12, wall_reach=24,
                                 line_threshold=200, debug_dir=None):
    im = Image.open(img_path).convert("RGB")
    arr = np.asarray(im)
    print(f"Page image: {im.size[0]}x{im.size[1]}px")
    if debug_dir:
        save_preview(im, os.path.join(debug_dir, "1_page.jpg"))

    # 1. Ink = anything that is not paper white
    luminance = 0.299 * arr[:, :, 0] + 0.587 * arr[:, :, 1] + 0.114 * arr[:, :, 2]
    ink = luminance < 246

    # 2. Keep only solid shapes (drops thin lines and text)
    solid = ndimage.binary_opening(ink, structure=disk(thin_radius))
    if debug_dir:
        save_preview(mask_preview(solid), os.path.join(debug_dir, "2_solid_shapes.jpg"))

    # 3. One solid footprint: close gaps, fill holes, keep the largest
    footprint = shrink(grow(solid, bridge_gap), bridge_gap)
    footprint = ndimage.binary_fill_holes(footprint)
    if not footprint.any():
        raise RuntimeError("No floorplan found on this page")
    footprint = largest_component(footprint)

    # 3b. Rooms drawn only with thin lines (hollow walls, unfilled rooms) are not
    # solid shapes, so step 3 can miss them. Starting from the shape step 3
    # found, add every enclosed room that touches it (and any that touch those),
    # then grow the result out to the outer wall lines.
    # Only clearly drawn lines count as room walls (default: darker than 200 on
    # the 0-255 grey scale), so faint site shading does not seal off areas.
    lines = luminance < line_threshold
    region_labels = enclosed_region_labels(lines)
    rooms = footprint
    for _ in range(3):
        near = grow(rooms, merge_radius)
        touching = np.unique(region_labels[near])
        touching = touching[touching != 0]
        rooms = rooms | np.isin(region_labels, touching) | (solid & near)
    rooms = grow(rooms, 2) | (ink & grow(rooms, wall_reach))
    rooms = shrink(grow(rooms, merge_radius), merge_radius)
    rooms = largest_component(ndimage.binary_fill_holes(rooms))
    footprint = largest_component(footprint | rooms)
    if debug_dir:
        save_preview(mask_preview(rooms), os.path.join(debug_dir, "3b_rooms_mask.jpg"))
    if debug_dir:
        save_preview(mask_preview(footprint), os.path.join(debug_dir, "3_footprint_mask.jpg"))

    # 4. Original pixels inside, clean white rim, transparent outside.
    # Filling the rim first turns narrow recesses (which the rim closes over)
    # into solid white instead of small transparent pockets.
    with_rim = ndimage.binary_fill_holes(grow(footprint, outer_margin))
    out = np.zeros(arr.shape[:2] + (4,), dtype=np.uint8)
    out[:, :, :3][footprint] = arr[footprint]
    out[:, :, 3][footprint] = 255
    rim = with_rim & ~footprint
    dist_to_fp = ndimage.distance_transform_edt(~footprint)
    alpha_ratio = np.clip(1.0 - (dist_to_fp[rim] - 1.0) / max(1.0, float(outer_margin)), 0.0, 1.0)
    rim_alpha = (255.0 * (alpha_ratio ** 0.75)).astype(np.uint8)
    out[rim, :3] = 255
    out[rim, 3] = rim_alpha

    # 5. QA: nothing transparent may be enclosed by the floorplan
    opaque = out[:, :, 3] == 255
    holes = np.count_nonzero(ndimage.binary_fill_holes(opaque) & ~opaque)
    print(f"QA: enclosed transparent spots inside the floorplan = {holes}")

    # 6. Crop to the footprint plus rim
    rim_labels, _ = ndimage.label(with_rim)
    y_slice, x_slice = ndimage.find_objects(rim_labels)[0]
    out_im = Image.fromarray(out, "RGBA").crop(
        (x_slice.start, y_slice.start, x_slice.stop, y_slice.stop)
    )
    out_im.save(output_path)
    print(f"Extracted floorplan saved to {output_path} ({out_im.size[0]}x{out_im.size[1]}px)")
    if debug_dir:
        save_preview(out_im, os.path.join(debug_dir, "4_cutout_on_dark.jpg"))
    return output_path


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--pdf", help="Path to PDF plan set")
    ap.add_argument("--page", type=int, default=1, help="Page number (1-indexed)")
    ap.add_argument("--image", help="Direct path to rendered page image (if PDF not used)")
    ap.add_argument("--out", required=True, help="Output PNG path")
    ap.add_argument("--dpi", type=int, default=150, help="PDF render resolution")
    ap.add_argument("--bridge-gap", type=int, default=25,
                    help="px gap to close between solid shapes (doors, open rooms)")
    ap.add_argument("--outer-margin", type=int, default=15,
                    help="px white rim around the exterior walls")
    ap.add_argument("--thin-radius", type=int, default=4,
                    help="px radius; strokes thinner than this are dropped as lines/text")
    ap.add_argument("--merge-radius", type=int, default=12,
                    help="px; rooms closer than this are treated as one house")
    ap.add_argument("--wall-reach", type=int, default=24,
                    help="px; how far outside the rooms the outer wall lines are looked for")
    ap.add_argument("--line-threshold", type=int, default=200,
                    help="grey level (0-255) below which a pixel counts as a room wall line")
    ap.add_argument("--debug-dir", help="Also write numbered step previews here")
    args = ap.parse_args()

    if args.debug_dir:
        os.makedirs(args.debug_dir, exist_ok=True)

    if args.pdf:
        img_file = render_pdf_page(args.pdf, args.page, dpi=args.dpi)
    elif args.image:
        img_file = args.image
    else:
        sys.exit("Error: --pdf or --image required")

    try:
        extract_floorplan_from_image(
            img_file, args.out,
            bridge_gap=args.bridge_gap, outer_margin=args.outer_margin,
            thin_radius=args.thin_radius, merge_radius=args.merge_radius,
            wall_reach=args.wall_reach, line_threshold=args.line_threshold,
            debug_dir=args.debug_dir
        )
    finally:
        if args.pdf and os.path.exists(img_file):
            os.remove(img_file)


if __name__ == "__main__":
    main()
