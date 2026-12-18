# Shared helper for the comparison scripts: run the Python reference
# (concept-card/extract_floorplan.py) on a sheet image and hand back its
# masks at full resolution.
#
# The reference only writes downscaled debug previews, so save_preview is
# replaced for the duration of a run: every mask preview it sends is kept
# as a full-resolution boolean array instead of being written as a JPG.
import contextlib
import io
import os
import sys
import tempfile

import numpy as np
from PIL import Image

sys.path.insert(0, "/home/node/.openclaw/workspace/concept-card")
import extract_floorplan as ref

TEST = "/home/node/.openclaw/workspace/concept-card/rt-cutout-test"


def run_python(png, **kwargs):
    """Run the reference on `png`. Returns a dict with the masks (solid, rooms,
    footprint), the cut-out crop as an RGBA array, its size, the hole count and
    the printed log line."""
    masks = {}

    def capture(pil_image, path, max_side=1200, background=(26, 26, 30)):
        # Mask previews are white pixels on a fully transparent image.
        step = os.path.basename(path)
        if step.startswith(("2_", "3_", "3b_")):
            masks[step] = np.asarray(pil_image.convert("RGBA"))[:, :, 3] > 0

    original = ref.save_preview
    ref.save_preview = capture
    try:
        # The reference drops alpha without compositing. Sheets with transparent
        # pixels are flattened onto white first, exactly like the JS port does.
        source = Image.open(png)
        if source.mode in ("RGBA", "LA", "PA") or (source.mode == "P" and "transparency" in source.info):
            flat = Image.alpha_composite(Image.new("RGBA", source.size, (255, 255, 255, 255)), source.convert("RGBA")).convert("RGB")
            png = os.path.join(TEST, "out", "py_input_flattened.png")
            flat.save(png)
        out_png = os.path.join(TEST, "out", "py_cutout_tmp.png")
        log = io.StringIO()
        # The reference only builds its mask previews when a debug folder is
        # given; the folder itself is never written to because save_preview is replaced.
        with contextlib.redirect_stdout(log):
            ref.extract_floorplan_from_image(png, out_png, debug_dir="capture", **kwargs)
    except RuntimeError as err:
        return {"error": str(err), "log": ""}
    finally:
        ref.save_preview = original
    cut = Image.open(out_png).convert("RGBA")
    result = {
        "solid": masks["2_solid_shapes.jpg"],
        "rooms": masks["3b_rooms_mask.jpg"],
        "footprint": masks["3_footprint_mask.jpg"],
        "cutout": np.asarray(cut).copy(),
        "width": cut.size[0],
        "height": cut.size[1],
        "log": log.getvalue(),
    }
    for line in log.getvalue().splitlines():
        if line.startswith("QA:"):
            result["holes"] = int(line.split("=")[-1].strip())
    return result


def load_js(name, width, height):
    """Read the files written by run_js.mjs for sheet `name`."""
    import json
    d = os.path.join(TEST, "out")
    run = json.load(open(f"{d}/{name}_js_run.json"))
    if "error" in run:
        return {"run": run, "error": run["error"]}
    jw, jh = run["width"], run["height"]
    mask = lambda suffix: np.frombuffer(open(f"{d}/{name}_js_{suffix}.mask", "rb").read(), dtype=np.uint8).reshape(height, width) > 0
    cutout = np.frombuffer(open(f"{d}/{name}_js_cutout.rgba", "rb").read(), dtype=np.uint8).reshape(jh, jw, 4)
    return {
        "run": run,
        "solid": mask("solid"),
        "rooms": mask("rooms"),
        "footprint": mask("footprint"),
        "cutout": cutout,
        "width": jw,
        "height": jh,
        "holes": run["stats"]["holes"],
    }


def iou(a, b):
    union = np.count_nonzero(a | b)
    return 1.0 if union == 0 else np.count_nonzero(a & b) / union


def on_dark(rgba, path, max_side=1200, jpg=True):
    """Save an RGBA cut-out composited on a dark background (downscaled)."""
    cut = Image.fromarray(rgba, "RGBA")
    flat = Image.alpha_composite(Image.new("RGBA", cut.size, (28, 28, 30, 255)), cut).convert("RGB")
    flat.thumbnail((max_side, max_side))
    flat.save(path, quality=88) if jpg else flat.save(path)
    return flat.size
