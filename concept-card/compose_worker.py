#!/usr/bin/env python3
"""Concept Card worker: draws queued cards with Inkscape and hands them back.

    python3 compose_worker.py            keep working on queued cards (checks every 3 seconds)
    python3 compose_worker.py --once     work on what is queued right now, then stop

The Render Tool page cannot reach this machine, and n8n cannot either. So the
work travels through the Render Tool's own database, the way the page already
saves renders:

1. The page saves a row in `renders` with render_type "concept-card" and
   metadata.status "queued". The row's `options` hold the pieces:
   { hero, plans: [url, url], title, layout, planWidth, zoom, roofAt }.
2. This worker picks the oldest queued row, draws the card with Inkscape and
   the installed fonts (see compose_server.py), uploads the PNG next to the
   other renders, and sets metadata.status to "done" plus the picture address.
   If drawing fails the status becomes "failed" and the reason is stored.
3. The page watches the row and shows the card as soon as it is done.

Only the Render Tool app's own publishable key is used, the same one the page
uses in the browser.
"""

import argparse
import json
import os
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import compose_server  # noqa: E402  (draws one card from the pieces)
import share_upload    # noqa: E402  (knows the app's publishable key and the storage address)

PROJECT = share_upload.PROJECT
TABLE = f"{PROJECT}/rest/v1/renders"
CHECK_EVERY_SECONDS = 1
STATUS = {"queued": "queued", "working": "working", "done": "done", "failed": "failed"}


def headers(key, extra=None):
    return {"apikey": key, "Authorization": f"Bearer {key}", "Content-Type": "application/json",
            "Prefer": "return=minimal", **(extra or {})}


def call(key, method, url, body=None):
    data = json.dumps(body).encode() if body is not None else None
    request = urllib.request.Request(url, data=data, method=method, headers=headers(key))
    with urllib.request.urlopen(request, timeout=120) as response:
        raw = response.read()
    return json.loads(raw) if raw else None


def next_queued(key):
    query = urllib.parse.urlencode({
        "select": "id,options,metadata,created_at",
        "render_type": "eq.concept-card",
        "metadata->>status": f"eq.{STATUS['queued']}",
        "order": "created_at.asc",
        "limit": "1",
    })
    rows = call(key, "GET", f"{TABLE}?{query}") or []
    return rows[0] if rows else None


def set_status(key, job, status, extra=None):
    metadata = dict(job.get("metadata") or {})
    metadata["status"] = status
    metadata.update(extra or {})
    call(key, "PATCH", f"{TABLE}?id=eq.{job['id']}", {"metadata": metadata})


def work(key, job):
    """Draw one queued card and store the result. Returns True on success."""
    set_status(key, job, STATUS["working"])
    options = job.get("options") or {}
    try:
        import tempfile
        with tempfile.TemporaryDirectory() as folder:
            png = compose_server.compose(options, folder)
    except Exception as error:  # the page shows this reason to the user
        set_status(key, job, STATUS["failed"], {"error": str(error)[:300]})
        print(f"{job['id']}: failed, {error}", flush=True)
        return False
    path = f"concept-cards/{job['id']}.png"
    request = urllib.request.Request(
        f"{PROJECT}/storage/v1/object/renders/{path}", data=png, method="POST",
        headers={"apikey": key, "Authorization": f"Bearer {key}", "Content-Type": "image/png", "x-upsert": "true"},
    )
    try:
        urllib.request.urlopen(request, timeout=120)
    except urllib.error.HTTPError as error:
        if error.code != 409:
            set_status(key, job, STATUS["failed"], {"error": f"upload failed ({error.code})"})
            return False
    url = f"{PROJECT}/storage/v1/object/public/renders/{path}"
    set_status(key, job, STATUS["done"], {"cardUrl": url})
    print(f"{job['id']}: done, {url}", flush=True)
    return True


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--once", action="store_true", help="work on what is queued now, then stop")
    args = ap.parse_args()
    key = share_upload.publishable_key()
    print("Concept Card worker started", flush=True)
    while True:
        try:
            job = next_queued(key)
            if job:
                work(key, job)
            elif args.once:
                print("Nothing is queued", flush=True)
        except Exception as error:
            print(f"Checking the queue failed: {error}", flush=True)
        if args.once:
            break
        time.sleep(CHECK_EVERY_SECONDS)


if __name__ == "__main__":
    main()
