#!/usr/bin/env python3
"""Upload preview pictures so they can be shared as plain links in the portal.

Usage: python3 concept-card/share_upload.py <file.jpg> [<file.jpg> ...]

Pictures do not reach teammates as chat attachments from this session, so they
are stored in the Render Tool's public `renders` bucket and shared by URL.
The key is the Render Tool app's own publishable key, read from its live bundle.
"""

import json
import os
import re
import sys
import time
import urllib.error
import urllib.request

SITE = "https://render.barnhaussteelbuilders.com"
PROJECT = "https://weqooskgyaeryoekbhzi.supabase.co"
BUCKET = "renders"
FOLDER = "codie-previews/concept-card"
KEY_FILE = "/tmp/.rt_anon_candidates.json"


def publishable_key():
    """The app's publishable key, from the cached copy or the live site bundle."""
    if os.path.exists(KEY_FILE):
        return json.load(open(KEY_FILE))[0]
    index = urllib.request.urlopen(f"{SITE}/", timeout=30).read().decode("utf-8", "ignore")
    asset = re.search(r'/assets/[A-Za-z0-9._-]+\.js', index).group(0)
    bundle = urllib.request.urlopen(f"{SITE}{asset}", timeout=60).read().decode("utf-8", "ignore")
    keys = re.findall(r'sb_publishable_[A-Za-z0-9_-]{20,}', bundle)
    if not keys:
        raise RuntimeError("No publishable key found in the site bundle")
    os.makedirs(os.path.dirname(KEY_FILE), exist_ok=True)
    with open(KEY_FILE, "w") as handle:
        json.dump([keys[0]], handle)
    os.chmod(KEY_FILE, 0o600)
    return keys[0]


def main():
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    key = publishable_key()
    headers = {"apikey": key, "Authorization": f"Bearer {key}"}
    stamp = time.strftime("%Y-%m-%d")
    for path in sys.argv[1:]:
        name = f"{stamp}-{os.path.basename(path)}"
        object_path = f"{FOLDER}/{name}"
        data = open(path, "rb").read()
        request = urllib.request.Request(
            f"{PROJECT}/storage/v1/object/{BUCKET}/{object_path}",
            data=data,
            method="POST",
            headers={**headers, "Content-Type": "image/jpeg", "x-upsert": "true"},
        )
        try:
            urllib.request.urlopen(request, timeout=60)
        except urllib.error.HTTPError as error:
            if error.code != 409:  # 409 = already there, which is fine
                raise RuntimeError(f"Upload failed for {name}: {error.code} {error.read()[:200]!r}")
        url = f"{PROJECT}/storage/v1/object/public/{BUCKET}/{object_path}"
        public = urllib.request.urlopen(url, timeout=30).read()
        if public != data:
            raise RuntimeError(f"Public copy of {name} does not match the local file")
        print(f"{path} -> {url}")


if __name__ == "__main__":
    main()
