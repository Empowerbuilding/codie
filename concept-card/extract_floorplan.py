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
6. Rooms drawn with lines only (shop, porch, patio, balcony, loft) have no
   colour fill of their own: their inside is plain paper or light grey. They
   come out as thin white outlines with the inside transparent, as on the
   approved concept cards (hollow_rooms="outline"). With hollow_rooms="paper"
   their paper is kept, as before this change.
7. Keep the original drawing inside the footprint, add a clean white rim
   (outer_margin) outside the exterior walls, make everything else transparent.
8. Crop to the footprint and save a transparent PNG.

QA: apart from the rooms of step 6, nothing transparent may be enclosed by the
floorplan. The count of such spots is printed after every run.

The sizes for step 6 follow the width of the sheet, so the rule holds on every
plan sheet: 2700 px pages from a PDF at 75 dpi, 5400 px pages at 150 dpi, and
the 3000 px plan graphics of the catalog.
"""

import argparse
import os
import subprocess
import sys

import numpy as np
from PIL import Image
from scipy import ndimage

REFERENCE_WIDTH = 5400  # page width the pixel sizes below are written for (a 36 in sheet at 150 dpi)

# Step 6, rooms drawn with lines only. A pixel is "paper" when it is neutral
# (white, or light grey without a colour tint) and lighter than PAPER_LUMINANCE.
# Cream, tan and blue room fills have a colour tint, so they are not paper.
PAPER_CHROMA = 10        # largest difference between the red, green and blue of a paper pixel
PAPER_LUMINANCE = 205   # lightest grey that still counts as a drawn line
FIXTURE_COLOURED_SHARE = 0.5  # a paper piece is a fixture inside a coloured room when this much of its surroundings is coloured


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


def hollow_room_masks(arr, luminance, footprint, line_threshold, hollow_rooms="outline",
                      min_area=None, inner_radius=None, ring_radius=None, wall_thickness=None,
                      outline_width=None, paper_chroma=PAPER_CHROMA, paper_luminance=PAPER_LUMINANCE):
    """Find the rooms of the plan that are drawn with lines only, and say how to draw them.

    A room drawn with lines only (shop, porch, patio, balcony, loft) has no
    colour fill: inside its walls there is plain paper or light grey, with
    lines, dashes and labels over it. Rooms with a colour fill (cream, tan,
    blue) keep their fill. White furniture and fixtures (a bed, a toilet)
    stand inside a coloured room, so they are told apart from rooms by their
    surroundings: a paper piece is a room when less than half of the ring of
    pixels around it is coloured. Paper pieces that are only a hairline wide
    (the soft edge of a wall, a hairline between a wall and a room fill) are
    not rooms either.

    Returns a dict of boolean masks the size of the sheet (all empty when
    hollow_rooms is "paper"):
      inside    the rooms' interior, lines and labels included, walls excluded
      walls     the dark lines along the outside of the interior (the room's own walls)
      outline   a thin band just outside the interior where there is no wall, to draw white
      paper     pixels of the interior that are plain paper (they become transparent)
      lines     neutral lines and black labels inside the interior (they become white)
      count     number of separate areas found (a room can be split into several by its lines)
    """
    height, width = luminance.shape
    empty = np.zeros((height, width), dtype=bool)
    result = {"inside": empty, "walls": empty, "outline": empty, "paper": empty, "lines": empty,
              "count": 0}
    if hollow_rooms == "paper":
        return result
    if hollow_rooms != "outline":
        raise ValueError(f"Unknown hollow_rooms {hollow_rooms!r}: use outline or paper")

    # Sizes follow the sheet width (written for a 5400 px page).
    scale = min(2.0, max(0.25, width / REFERENCE_WIDTH))
    min_area = (round(8 * scale)) ** 2 if min_area is None else min_area
    inner_radius = max(2, round(8 * scale)) if inner_radius is None else inner_radius
    ring_radius = max(4, round(12 * scale)) if ring_radius is None else ring_radius
    wall_thickness = max(3, round(8 * scale)) if wall_thickness is None else wall_thickness
    outline_width = max(2, round(3 * scale)) if outline_width is None else outline_width
    strip_width = max(2, round(3 * scale))

    # 1. Paper: neutral and light. Everything with a colour tint is a room fill or a label.
    chroma = arr.max(axis=2).astype(np.int32) - arr.min(axis=2).astype(np.int32)
    neutral = chroma <= paper_chroma
    paper = neutral & (luminance >= paper_luminance)
    coloured = ~neutral
    seed = paper & footprint
    labels, count = ndimage.label(seed, structure=np.ones((3, 3), dtype=bool))
    if count == 0:
        return result
    area = np.bincount(labels.ravel(), minlength=count + 1)
    # A room is several pixels wide. Thin strips of paper (a hairline between a
    # wall and a room fill, the soft edge of a wall) are not rooms on their own.
    widest = ndimage.maximum(ndimage.distance_transform_edt(seed), labels, index=np.arange(1, count + 1))
    wide = np.zeros(count + 1, dtype=bool)
    wide[1:] = widest >= max(1.5, 3 * scale)

    # 2. Tell rooms from fixtures: every pixel near a paper piece is matched to
    #    the nearest piece, and the coloured share of that ring is measured.
    distance, (near_y, near_x) = ndimage.distance_transform_edt(~seed, return_indices=True)
    nearest = labels[near_y, near_x]
    ring = (distance <= ring_radius) & ~seed
    ring_total = np.bincount(nearest[ring], minlength=count + 1).astype(float)
    ring_coloured = np.bincount(nearest[ring & coloured], minlength=count + 1).astype(float)
    is_room = np.zeros(count + 1, dtype=bool)
    big = area >= min_area
    enough = big & wide & (ring_total > 0)
    is_room[enough] = ring_coloured[enough] / ring_total[enough] < FIXTURE_COLOURED_SHARE
    # small specks (gaps between dashes) belong to the room around them; larger
    # pieces that are not a room (white furniture, thin strips) keep their paper
    fixtures = (~is_room) & big
    rooms = is_room[labels]

    # 3. The room's interior: the paper pieces together with the lines, dashes
    #    and labels between them (a closing bridges them), without the fixtures.
    #    An opening comes first, so thin strips of paper touching a room (the
    #    soft edge of its wall, a hairline between a wall and a room fill) stay out.
    core = grow(shrink(rooms, strip_width), strip_width)
    inside = shrink(grow(core, inner_radius), inner_radius)
    inside = ndimage.binary_fill_holes(inside) & footprint & ~fixtures[labels]
    if not inside.any():
        return result

    # 4. The room's own walls: the dark neutral lines the interior touches, and
    #    the dark neutral lines right next to them, out to the wall thickness.
    dark = neutral & (luminance < line_threshold)
    touching = dark & grow(inside, 2)
    walls = dark & grow(touching, wall_thickness) & ~inside

    # 5. A thin white outline where the room has no dark wall (a faint or dashed edge).
    #    It also thickens the white walls a little towards the outside, so the
    #    outlines stay visible when the plan is small on the card.
    outline = grow(inside, outline_width) & ~inside & footprint & paper
    lines = inside & neutral & ~paper
    result = {"inside": inside, "walls": walls, "outline": outline, "paper": inside & paper,
              "lines": lines, "count": int(ndimage.label(inside)[1])}
    return result


def hollow_rooms_preview(arr, hollow):
    """Coloured picture of what step 6 found: the sheet dimmed, room interiors
    in green, the lines inside them in white, their walls in red."""
    rgba = np.zeros(arr.shape[:2] + (4,), dtype=np.uint8)
    rgba[:, :, :3] = (arr.astype(np.float32) * 0.35).astype(np.uint8)
    rgba[:, :, 3] = 255
    rgba[hollow["inside"]] = [60, 200, 90, 255]
    rgba[hollow["lines"]] = [255, 255, 255, 255]
    rgba[hollow["walls"]] = [255, 70, 60, 255]
    return Image.fromarray(rgba, "RGBA")


def extract_floorplan_from_image(img_path, output_path, bridge_gap=25, outer_margin=15,
                                 thin_radius=4, merge_radius=12, wall_reach=24,
                                 line_threshold=200, debug_dir=None, hollow_rooms="outline"):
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

    # 3c. Rooms drawn with lines only (shop, porch, patio, balcony, loft): their
    # paper becomes transparent and their lines white, see hollow_room_masks.
    # With hollow_rooms="paper" nothing is found and the plan is kept as it was.
    hollow = hollow_room_masks(arr, luminance, footprint, line_threshold, hollow_rooms)
    if debug_dir and hollow["count"]:
        save_preview(hollow_rooms_preview(arr, hollow), os.path.join(debug_dir, "3c_hollow_rooms.jpg"))

    # 4. Original pixels inside, clean white rim, transparent outside.
    # Filling the rim first turns narrow recesses (which the rim closes over)
    # into solid white instead of small transparent pockets.
    with_rim = ndimage.binary_fill_holes(grow(footprint, outer_margin))
    out = np.zeros(arr.shape[:2] + (4,), dtype=np.uint8)
    out[:, :, :3][footprint] = arr[footprint]
    out[:, :, 3][footprint] = 255
    if hollow["count"]:
        # Inside a room drawn with lines only the paper goes transparent and the
        # neutral lines (dashes, black labels) turn white; coloured labels stay.
        # The room's own walls and its thin outline are white as well.
        out[hollow["paper"]] = 0
        white = hollow["lines"] | hollow["walls"] | hollow["outline"]
        out[white, :3] = 255
        out[white, 3] = 255
    rim = with_rim & ~footprint
    dist_to_fp = ndimage.distance_transform_edt(~footprint)
    alpha_ratio = np.clip(1.0 - (dist_to_fp[rim] - 1.0) / max(1.0, float(outer_margin)), 0.0, 1.0)
    rim_alpha = (255.0 * (alpha_ratio ** 0.75)).astype(np.uint8)
    out[rim, :3] = 255
    out[rim, 3] = rim_alpha

    # 5. QA: apart from the rooms drawn with lines only, nothing transparent may
    # be enclosed by the floorplan.
    opaque = out[:, :, 3] == 255
    opened = hollow["paper"]
    holes = np.count_nonzero(ndimage.binary_fill_holes(opaque | opened) & ~opaque & ~opened)
    print(f"QA: enclosed transparent spots inside the floorplan = {holes}")
    if hollow_rooms == "outline":
        share = 100.0 * np.count_nonzero(opened) / max(1, np.count_nonzero(footprint))
        print(f"Rooms drawn with lines only: {share:.1f}% of the plan made transparent "
              f"({np.count_nonzero(opened)} px in {hollow['count']} areas)")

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
    ap.add_argument("--hollow-rooms", choices=["outline", "paper"], default="outline",
                    help="rooms drawn with lines only (shop, porch, patio): outline = thin white "
                         "outlines with a transparent inside (default); paper = keep their paper")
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
            debug_dir=args.debug_dir, hollow_rooms=args.hollow_rooms
        )
    finally:
        if args.pdf and os.path.exists(img_file):
            os.remove(img_file)


if __name__ == "__main__":
    main()
