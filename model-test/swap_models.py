#!/usr/bin/env python3
"""Swap gemini-nano-banana-2.1 -> gemini-nano-banana-3 in all RT image workflows.
Per n8n ops rules: record versionId before PUT, PUT only {name,nodes,connections,settings},
verify versionId changed + string present after, never touch connections shape."""
import json, urllib.request, urllib.error

KEY = open('/home/node/.openclaw/workspace/n8n_api_key.txt').read().split('\n')[1].strip()
BASE = "https://n8n.empowerbuilding.ai/api/v1"

WFS = {
    "up3EeeAJMwUNNrbM": "RT - Exterior Image Enhancer",
    "OPECXhpzvymkFzAw": "RT - Remodel",
    "7vHyMGBXFDS804oo": "RT - Remodel (duplicate)",
    "F1FjqvnaitpUDPRe": "RT - Texture Creator",
    "8XLUwv88etraqHtR": "RT - Image Edit / Outpaint",
}
OLD, NEW = "gemini-nano-banana-2.1", "gemini-nano-banana-3"

def api(method, path, body=None):
    req = urllib.request.Request(f"{BASE}{path}", method=method,
        data=json.dumps(body).encode() if body else None,
        headers={"X-N8N-API-KEY": KEY, "Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            return r.status, json.loads(r.read().decode() or "{}")
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read().decode() or "{}")

for wid, label in WFS.items():
    st, wf = api("GET", f"/workflows/{wid}")
    if st != 200:
        print(f"❌ {label}: GET {st}: {str(wf)[:200]}")
        continue
    before_v = wf.get("versionId")

    # count + replace in node parameters (jsCode etc.)
    hits = 0
    def swap(obj):
        global hits
        if isinstance(obj, str):
            if OLD in obj:
                hits += obj.count(OLD)
                return obj.replace(OLD, NEW)
            return obj
        if isinstance(obj, list):
            return [swap(x) for x in obj]
        if isinstance(obj, dict):
            return {k: swap(v) for k, v in obj.items()}
        return obj
    nodes = swap(wf.get("nodes", []))
    if hits == 0:
        print(f"ℹ️  {label}: no '{OLD}' found — skipping (already migrated?)")
        continue

    put_body = {"name": wf["name"], "nodes": nodes,
                "connections": wf.get("connections", {}), "settings": wf.get("settings", {})}
    st, resp = api("PUT", f"/workflows/{wid}", put_body)
    if st != 200:
        print(f"❌ {label}: PUT {st}: {str(resp)[:300]}")
        continue

    # verify: versionId changed + new string live
    st2, wf2 = api("GET", f"/workflows/{wid}")
    body2 = json.dumps(wf2.get("nodes", []))
    after_v = wf2.get("versionId")
    ok_v = after_v != before_v
    ok_str = NEW in body2 and OLD not in body2
    print(f"{'✅' if (ok_v and ok_str) else '⚠️'} {label}: {hits} swap(s), versionId {before_v}→{after_v} "
          f"({'changed' if ok_v else 'UNCHANGED!'}), model string {'verified' if ok_str else 'MISSING!'}")

print("SWAP DONE")
