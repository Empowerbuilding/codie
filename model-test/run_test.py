#!/usr/bin/env python3
"""A/B/C test: current vs pro vs new nano-banana-3 on a real production render.
Same image, same prompt, same 2K settings as the live rt-exterior-enhance workflow."""
import base64, json, os, time, urllib.request, urllib.error
from concurrent.futures import ThreadPoolExecutor

KEY = os.environ["GEMINI_API_KEY"]
IMG_URL = "https://weqooskgyaeryoekbhzi.supabase.co/storage/v1/object/public/renders/uploads/vmm843x9mis.png"
PROMPT = ("Farm-to-Table resort barnhaus pavillion in Jamal County, CA on a hilltop. "
"View is of the back. Vertical charcoal metal panels and stone on walls. "
"Wood look tongue and groove soffits and exposed ceiling underside. "
"steel truss beams with composite wood wrap. on left, outdoor kitchen with pizza oven "
"and argentinean grill. On right, indoor outdoor lounge with guillitine 3 panel window "
"openings only horrizontal mulluins. black windows. . inviting decomponsed granite "
"outdoor walkout area. make it sexy make it very realistic. bring the sun up just a lil "
"bit so about 7 AM")

MODELS = [
    ("current-nano-banana-2.1", "gemini-nano-banana-2.1"),
    ("pro-gemini-3-pro-image", "gemini-3-pro-image"),
    ("new-nano-banana-3", "gemini-nano-banana-3"),
]
OUT = "/home/node/.openclaw/workspace/model-test"
os.makedirs(OUT, exist_ok=True)

# fetch test image (same one production used)
img_bytes = urllib.request.urlopen(IMG_URL, timeout=60).read()
b64 = base64.b64encode(img_bytes).decode()
print(f"fetched image: {len(img_bytes)/1024:.0f} KB", flush=True)

def extract_image(d):
    # mirrors the workflow's dual-path parser: output_image or steps[].content[]
    oi = d.get("output_image")
    if isinstance(oi, dict) and oi.get("data"):
        return oi["data"]
    for step in d.get("steps", []) or []:
        for c in step.get("content", []) or []:
            if c.get("type") == "image" and c.get("data"):
                return c["data"]
    return None

def run_model(label, model_id):
    payload = {
        "model": model_id,
        "input": [
            {"type": "text", "text": PROMPT},
            # production builder hardcodes jpeg mime even for png inputs
            {"type": "image", "data": b64, "mime_type": "image/jpeg"},
        ],
        "response_format": {"type": "image", "mime_type": "image/jpeg", "image_size": "2K"},
    }
    req = urllib.request.Request(
        "https://generativelanguage.googleapis.com/v1beta/interactions",
        data=json.dumps(payload).encode(),
        headers={"x-goog-api-key": KEY, "Content-Type": "application/json"},
    )
    t0 = time.time()
    try:
        with urllib.request.urlopen(req, timeout=600) as resp:
            body = json.loads(resp.read().decode())
        dt = time.time() - t0
        data = extract_image(body)
        if not data:
            return {"label": label, "model": model_id, "ok": False, "secs": round(dt, 1),
                    "error": f"no image in response; keys={list(body.keys())}"}
        path = f"{OUT}/{label}.jpg"
        with open(path, "wb") as f:
            f.write(base64.b64decode(data))
        return {"label": label, "model": model_id, "ok": True, "secs": round(dt, 1),
                "path": path, "bytes": os.path.getsize(path)}
    except urllib.error.HTTPError as e:
        return {"label": label, "model": model_id, "ok": False, "secs": round(time.time()-t0, 1),
                "error": f"HTTP {e.code}: {e.read().decode()[:300]}"}
    except Exception as e:
        return {"label": label, "model": model_id, "ok": False, "secs": round(time.time()-t0, 1),
                "error": str(e)[:300]}

with ThreadPoolExecutor(max_workers=3) as ex:
    results = list(ex.map(lambda m: run_model(*m), MODELS))

for r in sorted(results, key=lambda x: x["label"]):
    print(json.dumps(r), flush=True)
with open(f"{OUT}/summary.json", "w") as f:
    json.dump(results, f, indent=2)
print("DONE", flush=True)
