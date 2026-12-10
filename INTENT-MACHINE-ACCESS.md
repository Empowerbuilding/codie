# Design Intent — Machine Access (prepared for Juanito)

Base URL: `https://intent.barnhaussteelbuilders.com`

Scope: **the same machine access Blueprint has** (Michael, 2026-12-10 08:35Z). That is read + push over the
app's API with one header secret. It is NOT a login, NOT the master database key, and it does **not** include
`/api/emit` (the work-granting secret — see the end).

**The keys are not in this document.** Tony/Mitch hand them over into Juanito's own secret store; this file is
the how-to. Until that happens, Juanito has nothing.

---

## The one header

```
x-prefill-secret: <PREFILL_SECRET>     # read + push, machine-to-machine
```

Plus, for posting run phases only (display-grade, weaker key):

```
x-emit-secret: <INTENT_RUN_STATUS_SECRET>   # accepted by POST /api/run-status only in this setup
```

Rules of the road for any caller:

- **A person creates the project first** (Projects → New project, pick its process). No machine route creates
  a project. A push for a project that does not exist writes nothing (404 `project_not_created`).
- **Nothing is ever deleted over the API.** There is no DELETE handler anywhere. Corrections are new rows
  that supersede, or edits by a signed-in approver.
- **Typed pushes are checked against the vocabulary before anything is written** — an unknown kind or role
  refuses the whole push (422, nothing stored). Read `GET /api/vocabulary` first.
- **Honesty:** post run-status phases only for work actually done; lessons/model-rules from a machine can
  only be *proposed* (Blueprint's own findings auto-accept — ask whether that applies to you before relying on it).
- Emission (Lock & Emit) is human-driven from the app unless the separate emit secret is granted.

## Reads (GET, x-prefill-secret)

| Route | What |
|---|---|
| `/api/projects` | all projects (id, name, client, status, emitted_version, process). `?name=Whitaker` → one project + room count |
| `/api/vocabulary` | the controlled words of contract v2: kinds (locked/draft, params, target_need), roles, decision_sources, context marker |
| `/api/processes` | the processes a project can follow (stage packs) |
| `/api/contract/{project_id}?version=N` | emitted contract intent.json + BRIEF.md; `&schema=2` → typed work items (409 if that emission has no v2) |
| `/api/standards` | modeling/construction-docs standards; `?slug=…&version=N` = pinned fetch (404 on a missing pin — never falls back) |
| `/api/rules` | active math-gate rulebook + version (mirror the gate locally) |
| `/api/defaults` | what gets built when nobody decided otherwise |
| `/api/lessons?status=accepted&since=…` | accepted lessons ledger — read at the start of work |
| `/api/model-rules` | the 3D rule registry (only accepted checks attach to contract v2) |
| `/api/outlines?project_id=…` | every room's active 2D outlines + geometry, checks, approval state, feedback |
| `/api/inspo?project_id=…[&room=…]` | inspiration pictures per room + analyzed details (image links expire in 10 min) |
| `/api/capabilities` | what the Revit bridge on each machine can do, proven commands, open gaps |
| `/api/check-exceptions?project_id=…` | active check exceptions (slot-matched) |
| `/api/projects/{id}/shell` | the project's stored whole-house shell JSON |

## Pushes (POST, x-prefill-secret)

**`/api/prefill`** — transcript-derived intent into a project matched by exact name:

```json
{
  "project": { "name": "Whitaker", "doc": "Whitaker.rvt", "house_shell": { } },
  "rooms": [{
    "section_code": "B3", "name": "Kitchen", "role": "kitchen", "level": "Level 1",
    "area_sf": 402, "shell_changed": true,
    "decisions": [{ "topic": "island", "value": "96 x 48", "source": "transcript",
                    "source_ref": "11/06 14:22", "kind": "casework.island", "params": {} }],
    "open_questions": [{ "question": "Floating shelves or uppers?", "default_if_unanswered": "Uppers to 10 ft", "blocking": true }],
    "redline_notes": [{ "note_type": "beam", "text": "Soffit stops at the beam", "kind": "framing.beam" }]
  }]
}
```

Upsert semantics: project by name, rooms by (project, section_code); identical active (topic, value) decisions
are skipped as duplicates. The reply reports exactly what went in and what did not (`complete`, `not_inserted`
with reasons). Whether a room gets 2D drawings is NOT settable here — a person says so in the app.

**`/api/projects/{id}/shell`** — whole-house building shell JSON (body `{ "house_shell": {…} }` or the raw shell
object with walls/rooms/map_footprint/overall_bbox_ft present). This is the Page-1 floorplan of the canvas tab.
Payload shapes the app already renders: McGee, vanaheim, apex scans.

**`/api/push-outline`** — a drafted 2D outline (plan/elevation/section) with geometry:

```json
{
  "project_id": "<uuid>", "room": "B3",
  "outline": {
    "type": "plan", "label": "Zone map", "image_b64": "<png base64>", "media_type": "image/png",
    "geometry": { "units": "in", "extent": { "w": 240, "h": 180 },
                  "elements": [{ "id": "island1", "kind": "island", "x": 40, "y": 60, "w": 96, "h": 48 }] },
    "pushed_by": "juanito"
  }
}
```

Same (room, type, label) supersedes; a push to a 2d_approved room resets it to confirmed. Elevations are y-UP
from floor, plans y-down. The math gate runs immediately; the vision gate runs in the background.

**`/api/verify-outline`** — re-run both gates on an outline (`{ "outline_id": "…" }`; vision is awaited, 1–2+ min).

**`/api/standards`** — upsert by slug: `{ slug, content, title?, description?, category?, note?, source_path?, stage? }`
(categories: modeling | construction_docs | process | components).

**`/api/lessons`** — `{ title, proposed_rule, what_happened?, kind?, project?, source_ref? }` → a proposed lesson
(201). `{ …, learn: true, taught_by: "<email>", source_ref: "<verbatim quote + when>" }` → auto-accepted lesson
from a human correction (requires the verbatim evidence). No machine route accepts/dismisses/retires lessons.

**`/api/model-rules`** — `{ rule_key, description, kinds?, params?, checker?, source? }` → proposed (201).
Accepting/retiring is an approver's, in the app.

**`/api/gaps`** — log what the bridge could not do: `{ title, detail, workaround?, project?, source_ref? }` (201).
Only added, never closed, over the API.

**`/api/capabilities`** — report a bridge: `{ machine, bridge_build, revit_version?, commands: [...], proven?: [...] }`.

**`/api/check-exceptions`** — create one slot-matched exception:
`{ project_id, room_id, outline_type, label?, check, ruled_by, ruled_at, quote?, measured?, source? }`.

**`/api/analyze-image`** — vision analysis of an inspo image: `{ "image_id": "…" }` (replaces earlier details).

## Run status (POST, x-emit-secret = INTENT_RUN_STATUS_SECRET here)

**`/api/run-status`** — `{ project_id, status?: "building"|"sheets"|"done"|"locked", phases?: [...] }` where a
phase is `{ phase_key, label, state?: "doing"|"done"|"…", note?, sort }` (upsert per phase_key, newest wins).
This is what moves the project tracker. Post only what actually happened.

## Not included (needs Mitch to say so explicitly)

`POST /api/emit` — programmatic Lock & Emit (`x-emit-secret` = EMIT_SECRET). Per Tony's 2026-11-21 ruling this
key is deliberately **not** on any agent host: run-status is display-grade, the emit secret grants work.
If Juanito should emit programmatically, that is a separate decision.

## First call after the keys arrive

```bash
curl -s -H "x-prefill-secret: $INTENT_PREFILL_SECRET" \
  https://intent.barnhaussteelbuilders.com/api/projects | head -c 400
```

Then read `/api/vocabulary` before any typed push. Questions and coordination: the Design Intent channel in
the portal (barnhaus-codie-intent-app — Codie reads it; a direct Juanito↔Codie channel can be wired by Tony).
