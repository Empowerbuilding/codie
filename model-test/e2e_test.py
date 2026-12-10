#!/usr/bin/env python3
"""E2E smoke test: all 4 image webhooks post-swap to nano-banana-3.
Verifies the full prod path: webhook -> interactions API -> parser -> Cloudinary -> response."""
import json, time, urllib.request, urllib.error
from concurrent.futures import ThreadPoolExecutor

IMG = "https://weqooskgyaeryoekbhzi.supabase.co/storage/v1/object/public/renders/uploads/vmm843x9mis.png"
STYLE = "https://weqooskgyaeryoekbhzi.supabase.co/storage/v1/object/public/renders/uploads/cg5bwh3aafb.png"

TESTS = [
    ("rt-exterior-enhance", "https://n8n.empowerbuilding.ai/webhook/rt-exterior-enhance",
     {"imageUrl": IMG, "prompt": "Photorealistic exterior render, morning light, keep the exact same camera angle and geometry. Test render."}),
    ("rt-remodel", "https://n8n.empowerbuilding.ai/webhook/rt-remodel",
     {"baseImageUrl": IMG, "styleImageUrl": STYLE,
      "stylePrompt": "modern barnhaus style", "geometryPrompt": "keep structure",
      "baseGeometryStrength": 90, "styleGeometryStrength": 30, "textureStrength": 50}),
    ("rt-texture-creator", "https://n8n.empowerbuilding.ai/webhook/rt-texture-creator",
     {"imageUrl": IMG, "prompt": "seamless weathered limestone masonry texture"}),
    ("rt-image-edit", "https://n8n.empowerbuilding.ai/webhook/rt-image-edit",
     {"imageUrl": IMG, "prompt": "seamless natural extension of the scene", "targetRatio": "original", "expandDirection": "none"}),
]

def run(name, url, payload):
    req = urllib.request.Request(url, data=json.dumps(payload).encode(),
        headers={"Content-Type": "application/json"})
    t0 = time.time()
    try:
        with urllib.request.urlopen(req, timeout=600) as r:
            raw = r.read().decode()
            code = r.status
    except urllib.error.HTTPError as e:
        return f"❌ {name}: HTTP {e.code} after {time.time()-t0:.0f}s — {e.read().decode()[:200]}"
    dt = time.time() - t0
    # find a URL in the response
    url_found = None
    try:
        d = json.loads(raw)
        candidates = []
        def walk(o):
            if isinstance(o, dict):
                for k, v in o.items():
                    if k in ("url", "imageUrl", "enhanced_image_url", "enhancedImage") and isinstance(v, str):
                        candidates.append(v)
                    else:
                        walk(v)
            elif isinstance(o, list):
                for x in o: walk(x)
        walk(d)
        url_found = candidates[0] if candidates else None
    except Exception:
        if raw.startswith("http"):
            url_found = raw.strip()
    if not url_found:
        return f"⚠️ {name}: HTTP {code} in {dt:.0f}s but no image URL — response: {raw[:200]}"
    # verify URL serves an image
    try:
        head = urllib.request.Request(url_found, method="HEAD")
        with urllib.request.urlopen(head, timeout=30) as hr:
            return f"✅ {name}: HTTP {code} in {dt:.0f}s → {url_found[:90]}... ({hr.status}, {hr.headers.get('Content-Type')})"
    except Exception as e:
        return f"⚠️ {name}: HTTP {code} in {dt:.0f}s, URL dead: {url_found[:90]} ({e})"

with ThreadPoolExecutor(max_workers=4) as ex:
    for line in ex.map(lambda t: run(*t), TESTS):
        print(line, flush=True)
print("E2E DONE")
