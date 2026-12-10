#!/usr/bin/env python3
"""Capability probe: does nano-banana-3 really give us (A) alpha-transparent PNG layers
and (B) layer decomposition (isolate subject from photo background)?
Both 1K to keep it fast/cheap. Same Interactions API as production."""
import base64, json, os, struct, time, urllib.request, zlib

KEY = os.environ["GEMINI_API_KEY"]
OUT = "/home/node/.openclaw/workspace/model-test"
IMG_URL = "https://weqooskgyaeryoekbhzi.supabase.co/storage/v1/object/public/renders/uploads/vmm843x9mis.png"

def call(model, prompt, png=True, image_b64=None):
    payload = {
        "model": model,
        "input": ([{"type": "text", "text": prompt}] +
                  ([{"type": "image", "data": image_b64, "mime_type": "image/jpeg"}] if image_b64 else [])),
        "response_format": {"type": "image", "mime_type": "image/png" if png else "image/jpeg",
                            "image_size": "1K"},
    }
    req = urllib.request.Request("https://generativelanguage.googleapis.com/v1beta/interactions",
        data=json.dumps(payload).encode(),
        headers={"x-goog-api-key": KEY, "Content-Type": "application/json"})
    t0 = time.time()
    with urllib.request.urlopen(req, timeout=300) as r:
        body = json.loads(r.read().decode())
    dt = time.time() - t0
    oi = body.get("output_image")
    data = None
    if isinstance(oi, dict) and oi.get("data"):
        data = oi["data"]
    else:
        for step in body.get("steps", []) or []:
            for c in step.get("content", []) or []:
                if c.get("type") == "image" and c.get("data"):
                    data = c["data"]
    return data, dt, body

def png_alpha_stats(path):
    """Parse PNG chunks: color type from IHDR + alpha histogram from IDAT."""
    raw = open(path, "rb").read()
    assert raw[:8] == b"\x89PNG\r\n\x1a\n", "not a PNG"
    w, h = struct.unpack(">II", raw[16:24])
    bit_depth, color_type = raw[24], raw[25]
    ct_name = {0:"gray",2:"RGB",3:"palette",4:"gray+alpha",6:"RGBA"}.get(color_type, f"ct{color_type}")
    # find tRNS or alpha in IDAT
    alpha_vals = set()
    pos, idat = 8, b""
    palette, trns = None, None
    while pos < len(raw):
        ln, typ = struct.unpack(">I4s", raw[pos:pos+8])
        chunk = raw[pos+8:pos+8+ln]
        if typ == b"PLTE": palette = chunk
        if typ == b"tRNS": trns = chunk
        if typ == b"IDAT": idat += chunk
        pos += 12 + ln
    if color_type in (4, 6):
        ch = 2 if color_type == 6 else 2  # RGBA=4ch, gray+alpha=2ch
        stride = w * ch + 1
        try:
            pix = zlib.decompress(idat)
            for y in range(0, h, max(1, h//40)):
                row = pix[y*stride:(y+1)*stride]
                for x in range(0, w, max(1, w//40)):
                    alpha_vals.add(row[1 + x*ch + ch-1])
        except Exception as e:
            return f"{ct_name} {w}x{h} (IDAT parse failed: {e})"
        transparent = sum(1 for a in alpha_vals if a < 250)
        return f"{ct_name} {w}x{h}, alpha sampled: {sorted(alpha_vals)[:6]}{'…' if len(alpha_vals)>6 else ''} — {'HAS TRANSPARENT PIXELS' if transparent else 'fully opaque'}"
    elif color_type == 3 and trns:
        return f"palette {w}x{h} with tRNS ({len(trns)} entries) — palette transparency"
    return f"{ct_name} {w}x{h} — NO alpha channel"

img = urllib.request.urlopen(IMG_URL, timeout=60).read()
b64 = base64.b64encode(img).decode()

tests = [
    ("A-alpha-layer", "A photorealistic rustic wooden double door with black steel hardware, product photography style, isolated and centered on a FULLY TRANSPARENT background (alpha channel PNG, no background color, no scenery, just the object)."),
    ("B-decompose", "Remove the sky and all background scenery from this photo. Return ONLY the building structure as a PNG layer with a fully transparent background where the sky and surroundings were. Keep the building pixels photoreal and unchanged."),
]
for name, prompt in tests:
    try:
        data, dt, body = call("gemini-nano-banana-3", prompt, png=True, image_b64=(b64 if name == "B-decompose" else None))
        if not data:
            print(f"❌ {name}: no image ({dt:.0f}s) keys={list(body.keys())}")
            continue
        path = f"{OUT}/{name}.png"
        open(path, "wb").write(base64.b64decode(data))
        print(f"✅ {name}: {dt:.0f}s, {os.path.getsize(path)/1024:.0f}KB → {png_alpha_stats(path)}")
    except Exception as e:
        print(f"❌ {name}: {str(e)[:300]}")
print("PROBE DONE")
