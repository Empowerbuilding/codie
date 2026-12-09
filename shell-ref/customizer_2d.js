/* Barnhaus 2D Plan Customizer — Interactive Wall Stretch, Interior Components, Opening Editor, Partitions, Notes & Live Ledger */
(function () {
  "use strict";

  const Studio = () => window.BarnhausStudio;

  function distToSegment(px, py, x1, y1, x2, y2) {
    const dx = x2 - x1, dy = y2 - y1;
    const len2 = dx * dx + dy * dy;
    if (len2 < 1e-8) return { dist: Math.hypot(px - x1, py - y1), t: 0, proj: [x1, y1] };
    let t = ((px - x1) * dx + (py - y1) * dy) / len2;
    t = Math.max(0, Math.min(1, t));
    const qx = x1 + t * dx, qy = y1 + t * dy;
    return { dist: Math.hypot(px - qx, py - qy), t, proj: [qx, qy] };
  }

  function wallNormal(p1, p2) {
    const dx = p2[0] - p1[0], dy = p2[1] - p1[1];
    const len = Math.hypot(dx, dy) || 1;
    return [-dy / len, dx / len, len];
  }

  const SUBTYPE_LABELS = {
    island: "Kitchen Island",
    vanity: "Bath Vanity",
    tall_cabinet: "Tall / Pantry Cabinet",
    upper_cabinet: "Upper Wall Cabinet",
    base_cabinet: "Base Cabinet / Counter",
    toilet: "Toilet",
    tub: "Bathtub",
    shower: "Walk-In Shower",
    sink: "Sink / Lavatory",
    fixture: "Plumbing Fixture",
    fireplace: "Hearth / Fireplace",
    range: "Range / Cooktop",
    refrigerator: "Refrigerator",
    dishwasher: "Dishwasher",
    hood: "Range Hood",
    washer_dryer: "Washer / Dryer",
    microwave: "Microwave",
    appliance: "Appliance",
    stair: "Stair Run",
    column: "Structural Post / Column",
  };

  function friendlyComponentLabel(c) {
    return SUBTYPE_LABELS[c.subtype] || SUBTYPE_LABELS[c.kind] || "Interior Component";
  }

  function isVeneerOrFinishWall(w) {
    const tn = String((w && w.type_name) || "").toLowerCase();
    return (
      tn.includes("tile") ||
      tn.includes("backsplash") ||
      tn.includes("niche") ||
      tn.includes("stone ") ||
      tn === "stone" ||
      tn.includes("stone4") ||
      tn.includes("wainscot") ||
      tn.includes("mirror")
    );
  }

  function isInteriorMultiStoryStair(c) {
    if (!c || (c.kind !== "stair" && c.compKind !== "stair")) return false;
    const fn = (String(c.family_name || "") + " " + String(c.type_name || "")).toLowerCase();
    if (fn.includes("cast-in-place")) return false;
    const w = Number(c.width_ft) || 0;
    const d = Number(c.depth_ft) || 0;
    return Math.max(w, d) >= 6.0 && Math.min(w, d) >= 2.5;
  }

  function bestRoomLabelPoint(room, components) {
    const base = room.center || [0, 0];
    const poly = room.polygon;
    if (!Array.isArray(poly) || poly.length < 3) return base;
    const blockers = (components || []).filter((c) => c.compKind === "stair" || (c.width_ft * c.depth_ft >= 18));
    const clearDist = (px, py) => {
      let minEdge = Infinity;
      for (let i = 0; i < poly.length; i++) {
        const a = poly[i], b = poly[(i + 1) % poly.length];
        minEdge = Math.min(minEdge, distToSegment(px, py, a[0], a[1], b[0], b[1]).dist);
      }
      for (const c of blockers) {
        const dx = Math.max(0, Math.abs(px - c.loc[0]) - c.width_ft * 0.5);
        const dy = Math.max(0, Math.abs(py - c.loc[1]) - c.depth_ft * 0.5);
        minEdge = Math.min(minEdge, Math.hypot(dx, dy) - 1.2);
      }
      return minEdge;
    };
    const baseScore = clearDist(base[0], base[1]);
    if (baseScore >= 5.0) return base;

    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const [x, y] of poly) {
      minX = Math.min(minX, x); maxX = Math.max(maxX, x);
      minY = Math.min(minY, y); maxY = Math.max(maxY, y);
    }
    let bestPt = base, bestScore = baseScore;
    const steps = 8;
    for (let ix = 1; ix < steps; ix++) {
      for (let iy = 1; iy < steps; iy++) {
        const gx = minX + ((maxX - minX) * ix) / steps;
        const gy = minY + ((maxY - minY) * iy) / steps;
        if (!pointInPoly2D(gx, gy, poly)) continue;
        const sc = clearDist(gx, gy);
        if (sc > bestScore) {
          bestScore = sc;
          bestPt = [gx, gy];
        }
      }
    }
    return bestPt;
  }

  function pointInPoly2D(px, py, poly) {
    if (!Array.isArray(poly) || poly.length < 3) return false;
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const xi = poly[i][0], yi = poly[i][1];
      const xj = poly[j][0], yj = poly[j][1];
      const hit = ((yi > py) !== (yj > py)) && (px < ((xj - xi) * (py - yi)) / ((yj - yi) || 1e-9) + xi);
      if (hit) inside = !inside;
    }
    return inside;
  }

  function roundRectPath(ctx, x, y, w, h, r) {
    const rr = Math.max(0, Math.min(r, Math.abs(w) * 0.45, Math.abs(h) * 0.45));
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.lineTo(x + w - rr, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
    ctx.lineTo(x + w, y + h - rr);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
    ctx.lineTo(x + rr, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
    ctx.lineTo(x, y + rr);
    ctx.quadraticCurveTo(x, y, x + rr, y);
    ctx.closePath();
  }

  const Customizer2D = {
    plan: null,
    activeLevel: null,
    tool: "select", // select | add_door | add_window | add_garage | add_wall | add_note
    showComponents: true,
    showUpperComponents: false,
    showGhost: true,
    showRooms: true,
    snapFt: 0.5,
    cam: { scale: 8.5, panX: 0, panY: 0 }, // panX/panY in plan feet
    _inited: false,
    _hasUserCam: false,
    _ignoreMouseUntil: 0,
    selection: null, // { kind: "wall"|"added_wall"|"opening"|"added_opening"|"component"|"note", id }
    dragState: null,
    pinchState: null,
    wallDraftStart: null,
    hoverPlanPt: null,
    spaceDown: false,

    init() {
      if (this._inited) return;
      this._inited = true;
      this.cvs = document.getElementById("customizer-canvas");
      this.ctx = this.cvs.getContext("2d");
      this.bindEvents();
      window.addEventListener("resize", () => {
        this.resizeCanvas();
        this.syncMobileSelectionBar();
      });
    },

    ensureModRecord(slug) {
      const S = Studio();
      if (!S.planMods[slug]) {
        S.planMods[slug] = {
          wallOffsets: {},        // wallId -> perpOffsetFt
          wallEndMods: {},        // wallId -> { d1, d2 } axial ft along u = (p2 - p1)/origLen (p1' = p1 + u*d1, p2' = p2 + u*d2)
          addedWalls: [],         // { id, level, p1, p2, thickness_ft }
          openingMods: {},        // opId -> { t, s_ft, width_ft, flipped }
          addedOpenings: [],      // { id, level, category, kind_label, host_wall_id, t, s_ft, width_ft, flipped }
          removedOpenings: {},    // opId -> true
          componentMods: {},      // compId -> { dx, dy, rotDeltaDeg }
          removedComponents: {},  // compId -> true
          notes: [],              // { id, num, level, pos: [x,y], text }
          ledger: [],
          deltaSf: 0,
          customFootprint: null,
        };
      } else {
        S.planMods[slug].wallEndMods = S.planMods[slug].wallEndMods || {};
        S.planMods[slug].componentMods = S.planMods[slug].componentMods || {};
        S.planMods[slug].removedComponents = S.planMods[slug].removedComponents || {};
      }
      return S.planMods[slug];
    },

    // Return hosted opening stations (ft from pre_p1 along u) & widths for wall endpoint jamb clamping
    getHostedOpeningSpansForWall(wallId, baseP1, baseP2, preLen, mod, levelName) {
      const spans = [];
      if (!this.plan) return spans;
      const widStr = String(wallId);
      for (const o of this.plan.openings || []) {
        if (mod.removedOpenings[o.id]) continue;
        if (String(o.host_wall_id) !== widStr) continue;
        if (levelName && o.level && o.level !== levelName) continue;
        const omod = mod.openingMods[o.id] || {};
        let tBase = o.wall_offset_t !== undefined ? o.wall_offset_t : 0.5;
        if (o.wall_offset_t === undefined && o.loc) {
          tBase = distToSegment(o.loc[0], o.loc[1], baseP1[0], baseP1[1], baseP2[0], baseP2[1]).t;
        }
        const hasCustomStation = omod.s_ft !== undefined || omod.t !== undefined;
        const s = omod.s_ft !== undefined ? omod.s_ft : ((omod.t !== undefined ? omod.t : tBase) * preLen);
        const famBlob = ((o.family_name || "") + " " + (o.type_name || "")).toLowerCase();
        let subKind = o.category === "window" ? "window" : "door";
        if (famBlob.includes("overhead") || famBlob.includes("rollup") || famBlob.includes("garage")) subKind = "garage";
        let defaultW = o.width_ft || 3.0;
        if (subKind === "garage" && defaultW <= 3.5) {
          const mW = (o.type_name || "").match(/(\d{1,2})\s*'/);
          defaultW = mW ? parseFloat(mW[1]) : 12.0;
        }
        const wFt = omod.width_ft || defaultW;
        spans.push({ s, halfW: 0.5 * wFt, hasCustomStation });
      }
      for (const ao of mod.addedOpenings || []) {
        if (String(ao.host_wall_id) !== widStr) continue;
        if (levelName && ao.level && ao.level !== levelName) continue;
        const s = ao.s_ft !== undefined ? ao.s_ft : (ao.t * preLen);
        spans.push({ s, halfW: 0.5 * (ao.width_ft || 3.0), hasCustomStation: true });
      }
      return spans;
    },

    // Clamp (d1, d2) so neither endpoint compresses closer than 0.5 ft to any hosted opening jamb (min wall length 1.5 ft)
    clampWallEndModPair(wallId, baseP1, baseP2, preLen, d1Raw, d2Raw, mod, levelName, activeEnd) {
      let d1 = Number(d1Raw) || 0;
      let d2 = Number(d2Raw) || 0;
      const spans = this.getHostedOpeningSpansForWall(wallId, baseP1, baseP2, preLen, mod, levelName);
      let maxD1 = Infinity;
      let minD2 = -Infinity;
      for (const sp of spans) {
        const jamb1 = sp.s - sp.halfW;
        const jamb2 = sp.s + sp.halfW;
        const lim1 = (!sp.hasCustomStation && jamb1 - 0.5 < 0) ? 0 : (jamb1 - 0.5);
        const lim2 = (!sp.hasCustomStation && (jamb2 + 0.5 - preLen) > 0) ? 0 : (jamb2 + 0.5 - preLen);
        if (lim1 < maxD1) maxD1 = lim1;
        if (lim2 > minD2) minD2 = lim2;
      }
      if (d1 > maxD1) d1 = maxD1;
      if (d2 < minD2) d2 = minD2;
      if ((preLen + d2) - d1 < 1.5) {
        if (activeEnd === "p1") {
          d1 = Math.min(d1, preLen + d2 - 1.5);
        } else {
          d2 = Math.max(d2, d1 + 1.5 - preLen);
        }
      }
      return {
        d1: Math.round(d1 * 100) / 100,
        d2: Math.round(d2 * 100) / 100,
      };
    },

    bindEvents() {
      document.querySelectorAll(".c2d-tool").forEach((btn) => {
        btn.addEventListener("click", () => {
          this.setTool(btn.dataset.tool);
        });
      });

      const compBtn = document.getElementById("c2d-toggle-components");
      if (compBtn) {
        compBtn.onclick = (e) => {
          this.showComponents = !this.showComponents;
          e.currentTarget.classList.toggle("active", this.showComponents);
          if (!this.showComponents && this.selection && this.selection.kind === "component") {
            this.selection = null;
            this.renderInspector();
          }
          this.render();
        };
      }

      const upperCompBtn = document.getElementById("c2d-toggle-upper-comps");
      if (upperCompBtn) {
        upperCompBtn.onclick = (e) => {
          this.showUpperComponents = !this.showUpperComponents;
          e.currentTarget.classList.toggle("active", this.showUpperComponents);
          this.render();
        };
      }

      document.getElementById("c2d-toggle-ghost").onclick = (e) => {
        this.showGhost = !this.showGhost;
        e.currentTarget.classList.toggle("active", this.showGhost);
        this.render();
      };
      document.getElementById("c2d-toggle-rooms").onclick = (e) => {
        this.showRooms = !this.showRooms;
        e.currentTarget.classList.toggle("active", this.showRooms);
        this.render();
      };
      document.getElementById("c2d-snap-select").onchange = (e) => {
        this.snapFt = parseFloat(e.target.value) || 0.5;
      };
      document.getElementById("c2d-flip-btn").onclick = () => {
        const S = Studio();
        S.placement.mirrorX = !S.placement.mirrorX;
        this.syncMirrorButton();
        if (window.SiteMap) {
          window.SiteMap.syncOrientationControls();
          window.SiteMap.refreshFootprint();
        }
        this.render();
      };
      document.getElementById("c2d-zoom-fit").onclick = () => {
        this._hasUserCam = false;
        this.zoomToFit();
        this.render();
      };
      const fabIn = document.getElementById("c2d-zoom-in");
      if (fabIn) fabIn.onclick = () => this.zoomAroundCenter(1.25);
      const fabOut = document.getElementById("c2d-zoom-out");
      if (fabOut) fabOut.onclick = () => this.zoomAroundCenter(1 / 1.25);
      const fabFit = document.getElementById("c2d-zoom-fit-fab");
      if (fabFit) {
        fabFit.onclick = () => {
          this._hasUserCam = false;
          this.zoomToFit();
          this.render();
        };
      }

      document.getElementById("c2d-reset-all-btn").onclick = () => this.resetAllPlanMods();

      window.addEventListener("keydown", (e) => {
        const tag = (document.activeElement && document.activeElement.tagName) || "";
        if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
        if (e.code === "Space") {
          this.spaceDown = true;
        }
        if (e.key === "Escape") {
          this.wallDraftStart = null;
          this.setTool("select");
          this.render();
        }
        if (this.selection && this.selection.kind === "component" && this.plan && Studio().activeStage === "customizer") {
          if (e.key === "r" || e.key === "R") {
            e.preventDefault();
            this.rotateSelectedComponent(90);
          } else if (e.key === "Delete" || e.key === "Backspace") {
            e.preventDefault();
            this.deleteSelectedComponent();
          }
        }
      });
      window.addEventListener("keyup", (e) => {
        if (e.code === "Space") this.spaceDown = false;
      });

      const cvs = this.cvs;
      cvs.addEventListener("mousedown", (e) => this.onMouseDown(e));
      cvs.addEventListener("mousemove", (e) => this.onMouseMove(e));
      window.addEventListener("mouseup", () => this.onMouseUp());

      // Touch Gestures: 1-finger drag/pan + 2-finger pinch-zoom & pan
      cvs.addEventListener("touchstart", (e) => this.onTouchStart(e), { passive: false });
      cvs.addEventListener("touchmove", (e) => this.onTouchMove(e), { passive: false });
      cvs.addEventListener("touchend", (e) => this.onTouchEnd(e), { passive: false });
      cvs.addEventListener("touchcancel", (e) => this.onTouchEnd(e), { passive: false });

      cvs.addEventListener("wheel", (e) => {
        e.preventDefault();
        const rect = cvs.getBoundingClientRect();
        const sx = e.clientX - rect.left, sy = e.clientY - rect.top;
        const before = this.screenToPlan(sx, sy);
        const factor = e.deltaY < 0 ? 1.13 : 0.885;
        this._hasUserCam = true;
        this.cam.scale = Math.min(48, Math.max(1.8, this.cam.scale * factor));
        const after = this.screenToPlan(sx, sy);
        const mSign = Studio().placement.mirrorX ? -1 : 1;
        this.cam.panX += (before[0] - after[0]) * mSign;
        this.cam.panY += (before[1] - after[1]);
        this.render();
      }, { passive: false });
    },

    resetAllPlanMods() {
      if (!this.plan) return;
      delete Studio().planMods[this.plan.slug];
      this.ensureModRecord(this.plan.slug);
      this.selection = null;
      this.rebuildLedgerAndFootprint();
      this.renderInspector();
      this.render();
    },

    zoomAroundCenter(factor) {
      if (!this.cvs) return;
      this._hasUserCam = true;
      this.cam.scale = Math.min(48, Math.max(1.8, this.cam.scale * factor));
      this.render();
    },

    setTool(toolName) {
      this.tool = toolName;
      this.wallDraftStart = null;
      document.querySelectorAll(".c2d-tool").forEach((b) => b.classList.toggle("active", b.dataset.tool === toolName));
      this.cvs.style.cursor = toolName === "select" ? "default" : "crosshair";
    },

    syncMirrorButton() {
      const btn = document.getElementById("c2d-flip-btn");
      if (btn) btn.classList.toggle("active", Studio().placement.mirrorX);
    },

    async openPlan(slug) {
      const S = Studio();
      this.resizeCanvas();
      this.syncMirrorButton();
      if (!S.planDetailsCache[slug]) {
        const r = await fetch("/api/plans/" + encodeURIComponent(slug));
        S.planDetailsCache[slug] = await r.json();
      }
      this.plan = S.planDetailsCache[slug];
      this.ensureModRecord(slug);

      // Update Upper Floor toggle chip visibility based on upper-level components
      const allComps = this.plan.components || [];
      const upperCount = allComps.filter((c) => c.is_upper_level).length;
      const upperBtn = document.getElementById("c2d-toggle-upper-comps");
      if (upperBtn) {
        if (upperCount > 0) {
          upperBtn.textContent = "Upper Floor (" + upperCount + ")";
          upperBtn.classList.remove("hidden");
          upperBtn.classList.toggle("active", this.showUpperComponents);
        } else {
          this.showUpperComponents = false;
          upperBtn.classList.remove("active");
          upperBtn.classList.add("hidden");
        }
      }

      // Build Level tabs for primary level + genuine walkable upper stories (filtering out roof/gable/footing datums)
      const levelNames = [];
      const seen = new Set();
      for (const l of this.plan.levels || []) {
        if (l.name && !seen.has(l.name)) { seen.add(l.name); levelNames.push(l.name); }
      }
      for (const w of this.plan.walls || []) {
        if (w.level && !seen.has(w.level)) { seen.add(w.level); levelNames.push(w.level); }
      }
      const primaryCandidate =
        levelNames.find((n) => /level\s*1(\.0+)?$/i.test(n.trim())) ||
        levelNames.find((n) => /level\s*1/i.test(n)) ||
        levelNames[0] ||
        "Level 1";
      const hasInteriorStair = allComps.some((c) => isInteriorMultiStoryStair(c));
      const walkableLevels = levelNames.filter((ln) => {
        if (ln === primaryCandidate) return true;
        if (/level\s*0\b|footing|foundation|roof/i.test(ln)) return false;
        const nw = (this.plan.walls || []).filter((w) => w.level === ln && !isVeneerOrFinishWall(w)).length;
        const nr = (this.plan.rooms || []).filter((r) => r.level === ln).length;
        const nf = (this.plan.floors || []).filter((f) => f.level === ln).length;
        const nd = (this.plan.openings || []).filter((o) => o.level === ln && o.category === "door").length;
        const nc = allComps.filter((c) => c.level === ln).length;
        return (
          nr > 0 ||
          (nf > 0 && (hasInteriorStair || nw >= 8 || nc > 0 || nd > 0)) ||
          nw >= 14 ||
          (nc >= 4 && hasInteriorStair)
        );
      });
      const finalLevels = walkableLevels.length ? walkableLevels : [primaryCandidate];
      const pref = finalLevels.find((n) => /level\s*1/i.test(n)) || finalLevels[0];
      if (!this.activeLevel || !finalLevels.includes(this.activeLevel)) {
        this.activeLevel = pref;
      }

      const tabsEl = document.getElementById("level-tabs");
      tabsEl.innerHTML = "";
      for (const ln of finalLevels) {
        const b = document.createElement("button");
        b.className = "btn btn-chip" + (ln === this.activeLevel ? " active" : "");
        b.textContent = ln.replace(".0", "");
        b.onclick = () => {
          this.activeLevel = ln;
          this.selection = null;
          Array.from(tabsEl.children).forEach((c) => c.classList.toggle("active", c === b));
          this.renderInspector();
          this.render();
        };
        tabsEl.appendChild(b);
      }

      document.getElementById("c2d-plan-title").textContent = this.plan.plan_name;
      this.selection = null;
      this._hasUserCam = false;
      this.zoomToFit();
      this.rebuildLedgerAndFootprint();
      this.renderInspector();
      this.render();
    },

    resizeCanvas() {
      if (!this.cvs) return;
      const wrap = this.cvs.parentElement;
      const dpr = window.devicePixelRatio || 1;
      const w = wrap.clientWidth || 800;
      const h = wrap.clientHeight || 600;
      this.cvs.width = w * dpr;
      this.cvs.height = h * dpr;
      if (this.plan) this.render();
    },

    zoomToFit() {
      if (!this.plan || !this.cvs) return;
      const dpr = window.devicePixelRatio || 1;
      const wPx = (this.cvs.width / dpr) || 800;
      const hPx = (this.cvs.height / dpr) || 600;
      const bbox = this.plan.overall_bbox_ft || { width_ft: 90, depth_ft: 60, min: [-45, -30], max: [45, 30] };
      const bw = Math.max(20, (bbox.width_ft || 80) + 18);
      const bd = Math.max(20, (bbox.depth_ft || 60) + 18);
      this.cam.scale = Math.min(wPx / bw, hPx / bd);
      const cx = bbox.min && bbox.max ? 0.5 * (bbox.min[0] + bbox.max[0]) : 0;
      const cy = bbox.min && bbox.max ? 0.5 * (bbox.min[1] + bbox.max[1]) : 0;
      this.cam.panX = cx * (Studio().placement.mirrorX ? -1 : 1);
      this.cam.panY = cy;
    },

    planToScreen(xFt, yFt) {
      const dpr = window.devicePixelRatio || 1;
      const w = this.cvs.width / dpr, h = this.cvs.height / dpr;
      const mx = Studio().placement.mirrorX ? -xFt : xFt;
      return [
        w / 2 + (mx - this.cam.panX) * this.cam.scale,
        h / 2 - (yFt - this.cam.panY) * this.cam.scale,
      ];
    },

    screenToPlan(sx, sy) {
      const dpr = window.devicePixelRatio || 1;
      const w = this.cvs.width / dpr, h = this.cvs.height / dpr;
      const mx = (sx - w / 2) / this.cam.scale + this.cam.panX;
      const yFt = (h / 2 - sy) / this.cam.scale + this.cam.panY;
      return [Studio().placement.mirrorX ? -mx : mx, yFt];
    },

    isUpperFloorName(levelName) {
      const s = String(levelName || "");
      return /level\s*[234]|second|third|upper|loft|mezz/i.test(s) && !/\b1(\.0+)?\b/i.test(s);
    },

    getPrimaryLevelName() {
      if (!this.plan) return "Level 1";
      const names = (this.plan.levels || []).map((l) => l.name).filter(Boolean);
      return (
        names.find((n) => /level\s*1(\.0+)?$/i.test(n.trim())) ||
        names.find((n) => /level\s*1/i.test(n)) ||
        names[0] ||
        "Level 1"
      );
    },

    resolveBaseWallsForLevel(levelName) {
      const allWalls = this.plan.walls || [];
      if (!levelName) return allWalls;
      const activeIsUpper = this.isUpperFloorName(levelName);
      if (!activeIsUpper) {
        // Keep unassigned-level millwork/niches only on the primary main floor
        return allWalls.filter((w) => !w.level || w.level === levelName);
      }

      // Upper floor: collect native walls (deduplicating identical segments & skipping orphan stone veneer caps)
      const levelOps = (this.plan.openings || []).filter((o) => o.level === levelName);
      const hostWallIds = new Set(levelOps.map((o) => o.host_wall_id).filter(Boolean));
      const upperFloors = (this.plan.floors || []).filter((f) => f.level === levelName);
      const upperRooms = (this.plan.rooms || []).filter((r) => r.level === levelName);
      const stairs = (this.plan.components || []).filter((c) => isInteriorMultiStoryStair(c));

      const boundPolys = [];
      for (const f of upperFloors) {
        const p = (Array.isArray(f.polygon) && f.polygon.length >= 3) ? f.polygon : f.bbox_poly;
        if (Array.isArray(p) && p.length >= 3) boundPolys.push({ kind: "floor", poly: p });
      }
      for (const r of upperRooms) {
        if (Array.isArray(r.polygon) && r.polygon.length >= 3) boundPolys.push({ kind: "room", poly: r.polygon });
      }
      for (const st of stairs) {
        if (Array.isArray(st.bbox_2d) && st.bbox_2d.length >= 3) boundPolys.push({ kind: "stair", poly: st.bbox_2d });
      }

      const wallAlignsWithUpperZones = (w, roomTol) => {
        const x1 = w.p1[0], y1 = w.p1[1], x2 = w.p2[0], y2 = w.p2[1];
        const wLen = Math.hypot(x2 - x1, y2 - y1);
        if (wLen < 0.5) return false;
        const ux = (x2 - x1) / wLen, uy = (y2 - y1) / wLen;
        const samples = [0.15, 0.35, 0.5, 0.65, 0.85];
        for (const bp of boundPolys) {
          const tol = bp.kind === "room" ? roomTol : 1.25;
          let hits = 0;
          for (const s of samples) {
            const sx = x1 + s * (x2 - x1), sy = y1 + s * (y2 - y1);
            let matched = false;
            for (let i = 0; i < bp.poly.length; i++) {
              const a = bp.poly[i], b = bp.poly[(i + 1) % bp.poly.length];
              const ex = b[0] - a[0], ey = b[1] - a[1];
              const eLen = Math.hypot(ex, ey);
              if (eLen < 0.4) continue;
              const dot = Math.abs(ux * (ex / eLen) + uy * (ey / eLen));
              if (dot >= 0.92 && distToSegment(sx, sy, a[0], a[1], b[0], b[1]).dist <= tol) {
                matched = true;
                break;
              }
            }
            if (matched) hits++;
          }
          if (hits >= 3) return true;
        }
        return false;
      };

      const nativeWalls = [];
      const seenSegKeys = new Set();
      for (const w of allWalls) {
        if (w.level !== levelName) continue;
        if (isVeneerOrFinishWall(w) && !hostWallIds.has(w.id) && !wallAlignsWithUpperZones(w, 1.35)) {
          continue;
        }
        const k1 = w.p1[0].toFixed(2) + "," + w.p1[1].toFixed(2) + ":" + w.p2[0].toFixed(2) + "," + w.p2[1].toFixed(2);
        const k2 = w.p2[0].toFixed(2) + "," + w.p2[1].toFixed(2) + ":" + w.p1[0].toFixed(2) + "," + w.p1[1].toFixed(2);
        if (!hostWallIds.has(w.id) && (seenSegKeys.has(k1) || seenSegKeys.has(k2))) continue;
        seenSegKeys.add(k1);
        nativeWalls.push(w);
      }

      const isCoveredByNative = (w) => {
        const x1 = w.p1[0], y1 = w.p1[1], x2 = w.p2[0], y2 = w.p2[1];
        const wLen = Math.hypot(x2 - x1, y2 - y1) || 1;
        const ux = (x2 - x1) / wLen, uy = (y2 - y1) / wLen;
        let covered = 0;
        for (const s of [0.15, 0.35, 0.5, 0.65, 0.85]) {
          const sx = x1 + s * (x2 - x1), sy = y1 + s * (y2 - y1);
          const hit = nativeWalls.some((nw) => {
            const ndx = nw.p2[0] - nw.p1[0], ndy = nw.p2[1] - nw.p1[1];
            const nLen = Math.hypot(ndx, ndy) || 1;
            const dot = Math.abs(ux * (ndx / nLen) + uy * (ndy / nLen));
            return dot >= 0.94 && distToSegment(sx, sy, nw.p1[0], nw.p1[1], nw.p2[0], nw.p2[1]).dist <= 0.65;
          });
          if (hit) covered++;
        }
        return covered >= 3;
      };

      // Promote 2-story structural walls from lower levels that host Level 2 openings or bound Level 2 floors/rooms/stairs
      const roomTol = upperFloors.length > 0 ? 1.25 : 3.35;
      const promoted = [];
      for (const w of allWalls) {
        if (!w.level || w.level === levelName) continue;
        if (hostWallIds.has(w.id)) {
          promoted.push(w);
          continue;
        }
        if (isVeneerOrFinishWall(w)) continue;
        if (boundPolys.length > 0 && wallAlignsWithUpperZones(w, roomTol) && !isCoveredByNative(w)) {
          promoted.push(w);
        }
      }

      const combined = nativeWalls.concat(promoted);
      if (boundPolys.length === 0) return combined;

      // Demote dangling degree-1 attic roof-cheek spurs that neither host openings nor bound upper floors/rooms/stairs
      const hasNeighborAt = (pt, selfId) =>
        combined.some((other) => {
          if (other.id === selfId) return false;
          return (
            distToSegment(pt[0], pt[1], other.p1[0], other.p1[1], other.p2[0], other.p2[1]).dist <= 1.15
          );
        });

      return combined.filter((w) => {
        if (hostWallIds.has(w.id)) return true;
        if (wallAlignsWithUpperZones(w, roomTol)) return true;
        return hasNeighborAt(w.p1, w.id) && hasNeighborAt(w.p2, w.id);
      });
    },

    // Compute current deformed wall endpoints, openings, and interior components for active level
    getComputedLevelGeometry(levelName) {
      if (!this.plan) return { walls: [], openings: [], components: [], rooms: [], floors: [], underlayWalls: [], clerestoryVoids: [], notes: [] };
      const mod = this.ensureModRecord(this.plan.slug);
      const activeIsUpper = this.isUpperFloorName(levelName);
      const baseWalls = this.resolveBaseWallsForLevel(levelName);

      // Precompute perpendicular displacement vector for each shifted wall
      const shifts = new Map();
      for (const w of baseWalls) {
        const off = mod.wallOffsets[w.id] || 0;
        if (Math.abs(off) > 1e-4) {
          const [nx, ny] = wallNormal(w.p1, w.p2);
          shifts.set(w.id, { off, dx: nx * off, dy: ny * off, p1: w.p1, p2: w.p2, nx, ny });
        }
      }

      const wallsOut = [];
      const wallMap = new Map();
      for (const w of baseWalls) {
        let p1 = [w.p1[0], w.p1[1]];
        let p2 = [w.p2[0], w.p2[1]];
        const own = shifts.get(w.id);
        const [wnx, wny] = wallNormal(w.p1, w.p2);
        if (own) {
          p1 = [p1[0] + own.dx, p1[1] + own.dy];
          p2 = [p2[0] + own.dx, p2[1] + own.dy];
        }
        // Stretch connected orthogonal corner vertices when an adjacent wall shifts
        for (const [sid, sh] of shifts.entries()) {
          if (sid === w.id) continue;
          const dot = Math.abs(wnx * sh.nx + wny * sh.ny);
          if (dot < 0.45) {
            if (Math.hypot(w.p1[0] - sh.p1[0], w.p1[1] - sh.p1[1]) < 0.72 || Math.hypot(w.p1[0] - sh.p2[0], w.p1[1] - sh.p2[1]) < 0.72) {
              p1 = [p1[0] + sh.dx, p1[1] + sh.dy];
            }
            if (Math.hypot(w.p2[0] - sh.p1[0], w.p2[1] - sh.p1[1]) < 0.72 || Math.hypot(w.p2[0] - sh.p2[0], w.p2[1] - sh.p2[1]) < 0.72) {
              p2 = [p2[0] + sh.dx, p2[1] + sh.dy];
            }
          }
        }
        const pre_p1 = [p1[0], p1[1]];
        const pre_p2 = [p2[0], p2[1]];
        const predx = pre_p2[0] - pre_p1[0], predy = pre_p2[1] - pre_p1[1];
        const preLen = Math.hypot(predx, predy) || 0.001;
        const ux = predx / preLen, uy = predy / preLen;

        // Apply axial endpoint stretch/compression: p1' = pre_p1 + u*d1, p2' = pre_p2 + u*d2
        let d1 = 0, d2 = 0;
        const rawEnd = mod.wallEndMods[w.id];
        if (rawEnd && (Math.abs(rawEnd.d1 || 0) > 1e-4 || Math.abs(rawEnd.d2 || 0) > 1e-4)) {
          const clamped = this.clampWallEndModPair(w.id, w.p1, w.p2, preLen, rawEnd.d1 || 0, rawEnd.d2 || 0, mod, levelName, null);
          d1 = clamped.d1;
          d2 = clamped.d2;
          p1 = [pre_p1[0] + ux * d1, pre_p1[1] + uy * d1];
          p2 = [pre_p2[0] + ux * d2, pre_p2[1] + uy * d2];
        }
        const curLen = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) || 0.001;
        const hasEndMod = Math.abs(d1) >= 0.02 || Math.abs(d2) >= 0.02;

        const cw = {
          id: w.id,
          kind: "wall",
          is_exterior: Boolean(w.is_exterior),
          type_name: w.type_name || "Wall",
          thickness_ft: w.thickness_ft || (w.is_exterior ? 0.55 : 0.38),
          base_p1: w.p1,
          base_p2: w.p2,
          pre_p1,
          pre_p2,
          pre_len: preLen,
          p1,
          p2,
          len: curLen,
          ux,
          uy,
          offset_ft: own ? own.off : 0,
          end_d1: d1,
          end_d2: d2,
          end_delta_ft: Math.round((d2 - d1) * 100) / 100,
          modified: Boolean(own) || hasEndMod,
        };
        wallsOut.push(cw);
        wallMap.set(w.id, cw);
      }

      for (const aw of mod.addedWalls) {
        if (!levelName || aw.level === levelName) {
          const adx = aw.p2[0] - aw.p1[0], ady = aw.p2[1] - aw.p1[1];
          const aLen = Math.hypot(adx, ady) || 0.001;
          const cw = {
            id: aw.id,
            kind: "added_wall",
            is_exterior: false,
            type_name: "Added Interior Partition (2x4)",
            thickness_ft: aw.thickness_ft || 0.38,
            base_p1: aw.p1,
            base_p2: aw.p2,
            pre_p1: aw.p1,
            pre_p2: aw.p2,
            pre_len: aLen,
            p1: aw.p1,
            p2: aw.p2,
            len: aLen,
            ux: adx / aLen,
            uy: ady / aLen,
            offset_ft: 0,
            end_d1: 0,
            end_d2: 0,
            end_delta_ft: 0,
            modified: true,
          };
          wallsOut.push(cw);
          wallMap.set(aw.id, cw);
        }
      }

      // Compute openings attached to deformed host walls (preserving physical ft station from un-dragged anchor end)
      const openingsOut = [];
      const baseOps = (this.plan.openings || []).filter((o) => (!levelName || !o.level || o.level === levelName) && !mod.removedOpenings[o.id]);
      for (const o of baseOps) {
        const omod = mod.openingMods[o.id] || {};
        const host = wallMap.get(o.host_wall_id);
        const famBlob = ((o.family_name || "") + " " + (o.type_name || "")).toLowerCase();
        let subKind = o.category === "window" ? "window" : "door";
        if (famBlob.includes("overhead") || famBlob.includes("rollup") || famBlob.includes("garage")) subKind = "garage";
        else if (famBlob.includes("sliding") || famBlob.includes("slider")) subKind = "slider";

        let defaultW = o.width_ft || 3.0;
        if (subKind === "garage" && defaultW <= 3.5) {
          const mW = (o.type_name || "").match(/(\d{1,2})\s*'/);
          if (mW) defaultW = parseFloat(mW[1]); else defaultW = 12.0;
        }
        const widthFt = omod.width_ft || defaultW;

        let t = omod.t !== undefined ? omod.t : (o.wall_offset_t !== undefined ? o.wall_offset_t : 0.5);
        let sFt = undefined;
        let loc = o.loc ? [o.loc[0], o.loc[1]] : [0, 0];
        let angle = o.rotation || 0;
        if (host) {
          let tBase = o.wall_offset_t !== undefined ? o.wall_offset_t : 0.5;
          if (o.wall_offset_t === undefined && o.loc) {
            tBase = distToSegment(o.loc[0], o.loc[1], host.base_p1[0], host.base_p1[1], host.base_p2[0], host.base_p2[1]).t;
          }
          sFt = omod.s_ft !== undefined ? omod.s_ft : ((omod.t !== undefined ? omod.t : tBase) * host.pre_len);
          if (host.end_d1 !== 0 || host.end_d2 !== 0 || omod.s_ft !== undefined) {
            const distFromNewP1 = sFt - host.end_d1;
            t = Math.max(0.01, Math.min(0.99, distFromNewP1 / host.len));
          } else {
            t = omod.t !== undefined ? omod.t : tBase;
          }
          loc = [host.p1[0] + t * (host.p2[0] - host.p1[0]), host.p1[1] + t * (host.p2[1] - host.p1[1])];
          angle = Math.atan2(host.p2[1] - host.p1[1], host.p2[0] - host.p1[0]);
        }

        openingsOut.push({
          id: o.id,
          kind: "opening",
          subKind,
          type_name: o.type_name || subKind,
          host_wall_id: host ? host.id : o.host_wall_id,
          t,
          s_ft: sFt,
          loc,
          angle,
          width_ft: widthFt,
          flipped: Boolean(omod.flipped),
          modified: Object.keys(omod).length > 0,
        });
      }

      for (const ao of mod.addedOpenings) {
        if (levelName && ao.level !== levelName) continue;
        const host = wallMap.get(ao.host_wall_id);
        if (!host) continue;
        const sFt = ao.s_ft !== undefined ? ao.s_ft : (ao.t * host.pre_len);
        const tEff = (host.end_d1 !== 0 || host.end_d2 !== 0 || ao.s_ft !== undefined)
          ? Math.max(0.02, Math.min(0.98, (sFt - host.end_d1) / host.len))
          : ao.t;
        const loc = [host.p1[0] + tEff * (host.p2[0] - host.p1[0]), host.p1[1] + tEff * (host.p2[1] - host.p1[1])];
        const angle = Math.atan2(host.p2[1] - host.p1[1], host.p2[0] - host.p1[0]);
        openingsOut.push({
          id: ao.id,
          kind: "added_opening",
          subKind: ao.subKind,
          type_name: ao.kind_label,
          host_wall_id: host.id,
          t: tEff,
          s_ft: sFt,
          loc,
          angle,
          width_ft: ao.width_ft,
          flipped: Boolean(ao.flipped),
          modified: true,
        });
      }

      // Compute interior components (casework, islands, plumbing, appliances, fireplaces, stairs, columns)
      const componentsOut = [];
      const allComps = this.plan.components || [];
      const hasExactUpperMatch = activeIsUpper && allComps.some((c) => c.level === levelName && !mod.removedComponents[c.id]);

      for (const c of allComps) {
        if (mod.removedComponents[c.id]) continue;
        if (!c.loc || c.loc.length !== 2) continue;
        let include = false;
        let overlayUpper = false;
        const isMultiStair = isInteriorMultiStoryStair(c);
        let stairArrivalUpper = false;
        if (activeIsUpper) {
          if (isMultiStair) {
            include = true;
            stairArrivalUpper = true;
          } else {
            include = hasExactUpperMatch ? (c.level === levelName) : Boolean(c.is_upper_level);
          }
        } else {
          if (!c.is_upper_level) {
            include = true;
          } else if (this.showUpperComponents) {
            include = true;
            overlayUpper = true;
          }
        }
        if (!include) continue;

        const cmod = mod.componentMods[c.id] || {};
        const dx = cmod.dx || 0;
        const dy = cmod.dy || 0;
        const rotDeltaDeg = (((cmod.rotDeltaDeg || 0) % 360) + 360) % 360;
        const moved = Math.hypot(dx, dy) >= 0.05;
        const rotated = rotDeltaDeg !== 0;

        componentsOut.push({
          id: c.id,
          elemKind: "component",
          compKind: c.kind || "casework",
          subtype: c.subtype || "base_cabinet",
          is_upper_cab: Boolean(c.is_upper_cab),
          is_upper_level: Boolean(c.is_upper_level),
          stair_arrival_upper: stairArrivalUpper,
          overlay_upper: overlayUpper,
          category: c.category || "Casework",
          family_name: c.family_name || "",
          type_name: c.type_name || "",
          level: c.level || "Level 1",
          base_loc: [c.loc[0], c.loc[1]],
          loc: [Math.round((c.loc[0] + dx) * 1000) / 1000, Math.round((c.loc[1] + dy) * 1000) / 1000],
          dx,
          dy,
          width_ft: Math.max(0.75, Number(c.width_ft) || 1.0),
          depth_ft: Math.max(0.75, Number(c.depth_ft) || 1.0),
          base_rotation: Number(c.rotation) || 0,
          render_rot_deg: Number(c.render_rot_deg) || 0,
          front_dir: (Array.isArray(c.front_dir) && c.front_dir.length === 2)
            ? [Number(c.front_dir[0]) || 0, Number(c.front_dir[1]) || 0]
            : null,
          rotDeltaDeg,
          moved,
          rotated,
          modified: moved || rotated,
        });
      }

      const drawOrder = (c) => {
        if (c.compKind === "stair") return 0;
        if (c.compKind === "casework" && !c.is_upper_cab) return 1;
        if (c.compKind === "casework" && c.is_upper_cab) return 2;
        if (c.compKind === "plumbing") return 3;
        if (c.compKind === "appliance") return 4;
        if (c.compKind === "fireplace") return 5;
        if (c.compKind === "column") return 6;
        return 2;
      };
      componentsOut.sort((a, b) => {
        const oa = drawOrder(a), ob = drawOrder(b);
        if (oa !== ob) return oa - ob;
        return (b.width_ft * b.depth_ft) - (a.width_ft * a.depth_ft);
      });

      const rooms = (this.plan.rooms || []).filter((r) => !levelName || (activeIsUpper ? r.level === levelName : (!r.level || r.level === levelName)));
      const floors = (this.plan.floors || []).filter((f) => !levelName || (activeIsUpper ? f.level === levelName : (!f.level || f.level === levelName)));

      // On upper levels, build lower-floor exterior reference footprint underlay & detect double-height clerestory voids
      let underlayWalls = [];
      const clerestoryVoids = [];
      if (activeIsUpper) {
        const primaryLvl = this.getPrimaryLevelName();
        const l1Geom = primaryLvl && primaryLvl !== levelName ? this.getComputedLevelGeometry(primaryLvl) : null;
        if (l1Geom) {
          const activeWallIds = new Set(wallsOut.map((w) => String(w.id)));
          underlayWalls = l1Geom.walls.filter((w) => w.is_exterior && !activeWallIds.has(String(w.id)) && !isVeneerOrFinishWall(w));
        }

        // Detect enclosed 4-sided clerestory monitor bays (upper window walls with no upper floor slab or room inside)
        const hWalls = wallsOut.filter((w) => Math.abs(w.p1[1] - w.p2[1]) < 0.6 && Math.hypot(w.p2[0] - w.p1[0], w.p2[1] - w.p1[1]) >= 10);
        const vWalls = wallsOut.filter((w) => Math.abs(w.p1[0] - w.p2[0]) < 0.6 && Math.hypot(w.p2[0] - w.p1[0], w.p2[1] - w.p1[1]) >= 10);
        for (let i = 0; i < vWalls.length; i++) {
          for (let j = i + 1; j < vWalls.length; j++) {
            const vx1 = 0.5 * (vWalls[i].p1[0] + vWalls[i].p2[0]);
            const vx2 = 0.5 * (vWalls[j].p1[0] + vWalls[j].p2[0]);
            const minX = Math.min(vx1, vx2), maxX = Math.max(vx1, vx2);
            if (maxX - minX < 12) continue;
            const vyMin = Math.max(Math.min(vWalls[i].p1[1], vWalls[i].p2[1]), Math.min(vWalls[j].p1[1], vWalls[j].p2[1]));
            const vyMax = Math.min(Math.max(vWalls[i].p1[1], vWalls[i].p2[1]), Math.max(vWalls[j].p1[1], vWalls[j].p2[1]));
            if (vyMax - vyMin < 10) continue;
            const spanCoveredAtY = (targetY) => {
              const segs = hWalls.filter((hw) => Math.abs(0.5 * (hw.p1[1] + hw.p2[1]) - targetY) <= 1.2);
              if (!segs.length) return false;
              let cov = 0;
              for (const s of [0.1, 0.3, 0.5, 0.7, 0.9]) {
                const tx = minX + s * (maxX - minX);
                if (segs.some((hw) => tx >= Math.min(hw.p1[0], hw.p2[0]) - 1.2 && tx <= Math.max(hw.p1[0], hw.p2[0]) + 1.2)) {
                  cov++;
                }
              }
              return cov >= 4;
            };
            if (spanCoveredAtY(vyMax) && spanCoveredAtY(vyMin)) {
              const cx = 0.5 * (minX + maxX), cy = 0.5 * (vyMin + vyMax);
              const hasFloorHere = floors.some((f) => pointInPoly2D(cx, cy, f.polygon || f.bbox_poly));
              const hasRoomHere = rooms.some((r) => pointInPoly2D(cx, cy, r.polygon));
              const hasWinOnBay = openingsOut.some((o) =>
                o.subKind === "window" &&
                o.loc[0] >= minX - 1.5 && o.loc[0] <= maxX + 1.5 &&
                o.loc[1] >= vyMin - 1.5 && o.loc[1] <= vyMax + 1.5
              );
              if (!hasFloorHere && !hasRoomHere && hasWinOnBay) {
                clerestoryVoids.push({ minX, maxX, minY: vyMin, maxY: vyMax, cx, cy });
              }
            }
          }
        }
      }

      const notes = mod.notes.filter((n) => !levelName || n.level === levelName);
      return { walls: wallsOut, wallMap, openings: openingsOut, components: componentsOut, rooms, floors, underlayWalls, clerestoryVoids, notes };
    },

    getElementScreenCenter(kind, id) {
      if (!this.plan || !this.cvs) return null;
      const rect = this.cvs.getBoundingClientRect();
      const geom = this.getComputedLevelGeometry(this.activeLevel);
      let pt = null;
      if (kind === "component") {
        const c = geom.components.find((x) => String(x.id) === String(id));
        if (c) pt = c.loc;
      } else if (kind === "wall" || kind === "added_wall") {
        const w = geom.walls.find((x) => String(x.id) === String(id));
        if (w) pt = [0.5 * (w.p1[0] + w.p2[0]), 0.5 * (w.p1[1] + w.p2[1])];
      } else if (kind === "opening" || kind === "added_opening") {
        const o = geom.openings.find((x) => String(x.id) === String(id));
        if (o) pt = o.loc;
      } else if (kind === "note") {
        const n = geom.notes.find((x) => String(x.id) === String(id));
        if (n) pt = n.pos;
      }
      if (!pt) return null;
      const [sx, sy] = this.planToScreen(pt[0], pt[1]);
      return {
        localX: sx,
        localY: sy,
        clientX: rect.left + sx,
        clientY: rect.top + sy,
      };
    },

    pointInComponent(px, py, c, isTouch = false) {
      const mSign = Studio().placement.mirrorX ? -1 : 1;
      const rxS = (px - c.loc[0]) * mSign;
      const ryS = -(py - c.loc[1]);
      const screenRot = ((((c.rotDeltaDeg || 0) - (c.render_rot_deg || 0)) * Math.PI) / 180.0) * mSign;
      const cosR = Math.cos(screenRot), sinR = Math.sin(screenRot);
      const lx = rxS * cosR + ryS * sinR;
      const ly = -rxS * sinR + ryS * cosR;
      const minPad = isTouch ? Math.max(0.75, 15 / this.cam.scale) : Math.max(0.45, 5 / this.cam.scale);
      const edgePad = isTouch ? 5 / this.cam.scale : 0;
      const hx = Math.max(c.width_ft * 0.5 + edgePad, minPad);
      const hy = Math.max(c.depth_ft * 0.5 + edgePad, minPad);
      return Math.abs(lx) <= hx && Math.abs(ly) <= hy;
    },

    hitTest(px, py, isTouch = false) {
      const geom = this.getComputedLevelGeometry(this.activeLevel);
      const noteRad = (isTouch ? 24 : 14) / this.cam.scale;
      for (const n of geom.notes) {
        if (Math.hypot(px - n.pos[0], py - n.pos[1]) < noteRad) {
          return { kind: "note", id: n.id, obj: n };
        }
      }
      const minOpRad = isTouch ? Math.max(1.75, 18 / this.cam.scale) : 1.5;
      for (const o of geom.openings) {
        if (Math.hypot(px - o.loc[0], py - o.loc[1]) < Math.max(o.width_ft * 0.5, minOpRad)) {
          return { kind: o.kind, id: o.id, obj: o };
        }
      }
      if (this.showComponents && geom.components.length) {
        const hitCandidates = [];
        for (let i = geom.components.length - 1; i >= 0; i--) {
          const c = geom.components[i];
          const exact = this.pointInComponent(px, py, c, false);
          if (exact || (isTouch && this.pointInComponent(px, py, c, true))) {
            hitCandidates.push({ comp: c, exact });
          }
        }
        if (hitCandidates.length) {
          hitCandidates.sort((A, B) => {
            if (A.exact !== B.exact) return A.exact ? -1 : 1;
            const a = A.comp, b = B.comp;
            if (a.is_upper_cab !== b.is_upper_cab) return a.is_upper_cab ? 1 : -1;
            // Kitchen islands are moved/rotated as whole units on primary tap; repeat tap cycles nested sink/DW
            if ((a.subtype === "island") !== (b.subtype === "island")) {
              return a.subtype === "island" ? -1 : 1;
            }
            const prio = (x) => (x.compKind === "column" || x.compKind === "plumbing" || x.compKind === "appliance" || x.compKind === "fireplace") ? 0 : 1;
            if (prio(a) !== prio(b)) return prio(a) - prio(b);
            return (a.width_ft * a.depth_ft) - (b.width_ft * b.depth_ft);
          });
          let chosen = hitCandidates[0].comp;
          if (
            hitCandidates.length > 1 &&
            this.selection &&
            this.selection.kind === "component" &&
            String(this.selection.id) === String(chosen.id)
          ) {
            chosen = hitCandidates[1].comp;
          }
          return { kind: "component", id: chosen.id, obj: chosen };
        }
      }
      let bestWall = null;
      let bestDist = isTouch ? Math.max(1.75, 20 / this.cam.scale) : Math.max(1.2, 10 / this.cam.scale);
      for (const w of geom.walls) {
        const d = distToSegment(px, py, w.p1[0], w.p1[1], w.p2[0], w.p2[1]);
        if (d.dist < bestDist) {
          bestDist = d.dist;
          bestWall = { kind: w.kind, id: w.id, obj: w, t: d.t, proj: d.proj };
        }
      }
      return bestWall;
    },

    onMouseDown(e) {
      if (Date.now() < this._ignoreMouseUntil) return;
      if (!this.plan) return;
      const rect = this.cvs.getBoundingClientRect();
      const sx = e.clientX - rect.left, sy = e.clientY - rect.top;
      if (e.button === 1 || this.spaceDown) {
        this.dragState = { mode: "pan", lastSx: sx, lastSy: sy };
        return;
      }
      this.handlePointerDown(sx, sy, false);
    },

    handlePointerDown(sx, sy, isTouch) {
      if (!this.plan) return;
      const [px, py] = this.screenToPlan(sx, sy);

      const mod = this.ensureModRecord(this.plan.slug);

      if (this.tool === "add_note") {
        const num = mod.notes.length + 1;
        const note = {
          id: "note-" + Date.now().toString(36),
          num,
          level: this.activeLevel,
          pos: [Math.round(px * 4) / 4, Math.round(py * 4) / 4],
          text: "Design Note #" + num + ": Custom Layout / Finish Adjustment",
        };
        mod.notes.push(note);
        this.selection = { kind: "note", id: note.id };
        this.setTool("select");
        this.rebuildLedgerAndFootprint();
        this.renderInspector();
        this.render();
        return;
      }

      if (this.tool === "add_door" || this.tool === "add_window" || this.tool === "add_garage") {
        // Hit-test walls specifically when placing an opening
        const geom = this.getComputedLevelGeometry(this.activeLevel);
        let hitWall = null, bestDist = Math.max(isTouch ? 2.0 : 1.5, (isTouch ? 22 : 12) / this.cam.scale);
        for (const w of geom.walls) {
          const d = distToSegment(px, py, w.p1[0], w.p1[1], w.p2[0], w.p2[1]);
          if (d.dist < bestDist) { bestDist = d.dist; hitWall = { kind: w.kind, id: w.id, t: d.t, obj: w }; }
        }
        if (hitWall) {
          const subKind = this.tool === "add_window" ? "window" : (this.tool === "add_garage" ? "garage" : "door");
          const widthFt = subKind === "garage" ? 12.0 : (subKind === "window" ? 5.0 : 3.0);
          const label = subKind === "garage" ? "Added 12' Overhead Garage Door" : (subKind === "window" ? "Added 5'-0\" Casement Window" : "Added 3'-0\" Architectural Door");
          const clampedT = Math.max(0.08, Math.min(0.92, hitWall.t));
          const sFt = Math.round(((hitWall.obj.end_d1 || 0) + clampedT * hitWall.obj.len) * 1000) / 1000;
          const newOp = {
            id: "op-" + Date.now().toString(36),
            level: this.activeLevel,
            subKind,
            kind_label: label,
            host_wall_id: hitWall.id,
            t: clampedT,
            s_ft: sFt,
            width_ft: widthFt,
            flipped: false,
          };
          mod.addedOpenings.push(newOp);
          this.selection = { kind: "added_opening", id: newOp.id };
          this.setTool("select");
          this.rebuildLedgerAndFootprint();
          this.renderInspector();
          this.render();
        } else {
          Studio().showToast("Click directly on any wall to place the opening.");
        }
        return;
      }

      if (this.tool === "add_wall") {
        const snapped = this.snapPlanPoint(px, py, this.wallDraftStart);
        if (!this.wallDraftStart) {
          this.wallDraftStart = snapped;
        } else {
          if (Math.hypot(snapped[0] - this.wallDraftStart[0], snapped[1] - this.wallDraftStart[1]) >= 1.5) {
            const nw = {
              id: "part-" + Date.now().toString(36),
              level: this.activeLevel,
              p1: this.wallDraftStart,
              p2: snapped,
              thickness_ft: 0.38,
            };
            mod.addedWalls.push(nw);
            this.selection = { kind: "added_wall", id: nw.id };
            this.wallDraftStart = null;
            this.setTool("select");
            this.rebuildLedgerAndFootprint();
            this.renderInspector();
          }
        }
        this.render();
        return;
      }

      // Select / Drag mode: hit-test active selected wall's p1 & p2 endpoint grips FIRST (15px desktop / 22px touch)
      if (this.selection && (this.selection.kind === "wall" || this.selection.kind === "added_wall")) {
        const geomNow = this.getComputedLevelGeometry(this.activeLevel);
        const selW = geomNow.walls.find((x) => String(x.id) === String(this.selection.id));
        if (selW) {
          const s1 = this.planToScreen(selW.p1[0], selW.p1[1]);
          const s2 = this.planToScreen(selW.p2[0], selW.p2[1]);
          const gripRadPx = isTouch ? 22 : 15;
          const d1Px = Math.hypot(sx - s1[0], sy - s1[1]);
          const d2Px = Math.hypot(sx - s2[0], sy - s2[1]);
          if (d1Px <= gripRadPx || d2Px <= gripRadPx) {
            const endKey = d1Px <= d2Px ? "p1" : "p2";
            if (selW.kind === "wall") {
              const origEndMod = mod.wallEndMods[selW.id] ? Object.assign({}, mod.wallEndMods[selW.id]) : null;
              this.dragState = {
                mode: "wall_end",
                kind: "wall",
                wallId: selW.id,
                end: endKey,
                baseP1: [...selW.base_p1],
                baseP2: [...selW.base_p2],
                preP1: [...selW.pre_p1],
                preP2: [...selW.pre_p2],
                preLen: selW.pre_len,
                ux: selW.ux,
                uy: selW.uy,
                origEndMod,
                snapPt: null,
              };
            } else {
              const hostedOps = mod.addedOpenings
                .filter((ao) => String(ao.host_wall_id) === String(selW.id))
                .map((ao) => ({
                  id: ao.id,
                  origT: ao.t,
                  origS: ao.s_ft !== undefined ? ao.s_ft : ao.t * selW.len,
                  halfW: 0.5 * (ao.width_ft || 3.0),
                }));
              this.dragState = {
                mode: "wall_end",
                kind: "added_wall",
                wallId: selW.id,
                end: endKey,
                origP1: [...selW.p1],
                origP2: [...selW.p2],
                preP1: [...selW.p1],
                preP2: [...selW.p2],
                preLen: selW.len,
                ux: selW.ux,
                uy: selW.uy,
                hostedOps,
                snapPt: null,
              };
            }
            this.render();
            return;
          }
        }
      }

      const hit = this.hitTest(px, py, isTouch);
      if (!hit) {
        this.selection = null;
        this.renderInspector();
        this.dragState = { mode: "pan", lastSx: sx, lastSy: sy };
        this.render();
        return;
      }

      this.selection = { kind: hit.kind, id: hit.id };
      this.renderInspector();

      if (hit.kind === "wall") {
        const [nx, ny] = wallNormal(hit.obj.base_p1, hit.obj.base_p2);
        const hasOrig = Object.prototype.hasOwnProperty.call(mod.wallOffsets, hit.id);
        const startOff = mod.wallOffsets[hit.id] || 0;
        this.dragState = { mode: "wall", wallId: hit.id, startPt: [px, py], nx, ny, startOff, hasOrig };
      } else if (hit.kind === "added_wall") {
        const [nx, ny] = wallNormal(hit.obj.p1, hit.obj.p2);
        this.dragState = { mode: "added_wall", wallId: hit.id, startPt: [px, py], nx, ny, origP1: [...hit.obj.p1], origP2: [...hit.obj.p2] };
      } else if (hit.kind === "opening" || hit.kind === "added_opening") {
        const origOpMod = hit.kind === "opening" && mod.openingMods[hit.id] ? Object.assign({}, mod.openingMods[hit.id]) : null;
        const origT = hit.obj.t;
        this.dragState = { mode: "opening", kind: hit.kind, opId: hit.id, hostId: hit.obj.host_wall_id, origOpMod, origT };
      } else if (hit.kind === "component") {
        const cur = mod.componentMods[hit.id] || {};
        this.dragState = {
          mode: "component",
          compId: hit.id,
          startPt: [px, py],
          startDx: cur.dx || 0,
          startDy: cur.dy || 0,
          hadOrig: Boolean(mod.componentMods[hit.id]),
        };
      } else if (hit.kind === "note") {
        this.dragState = { mode: "note", noteId: hit.id, origPos: [...hit.obj.pos] };
      }
      this.render();
    },

    abortActiveDragOnMultiTouch() {
      if (!this.dragState || !this.plan) {
        this.dragState = null;
        return;
      }
      const mod = this.ensureModRecord(this.plan.slug);
      const ds = this.dragState;
      if (ds.mode === "wall_end") {
        if (ds.kind === "wall") {
          if (ds.origEndMod) mod.wallEndMods[ds.wallId] = Object.assign({}, ds.origEndMod);
          else delete mod.wallEndMods[ds.wallId];
        } else {
          const aw = mod.addedWalls.find((w) => w.id === ds.wallId);
          if (aw && ds.origP1 && ds.origP2) {
            aw.p1 = [...ds.origP1];
            aw.p2 = [...ds.origP2];
          }
          for (const hop of ds.hostedOps || []) {
            const ao = mod.addedOpenings.find((o) => o.id === hop.id);
            if (ao) { ao.t = hop.origT; ao.s_ft = hop.origS; }
          }
        }
      } else if (ds.mode === "wall") {
        if (ds.hasOrig) mod.wallOffsets[ds.wallId] = ds.startOff;
        else delete mod.wallOffsets[ds.wallId];
      } else if (ds.mode === "added_wall") {
        const aw = mod.addedWalls.find((w) => w.id === ds.wallId);
        if (aw) { aw.p1 = ds.origP1; aw.p2 = ds.origP2; }
      } else if (ds.mode === "opening") {
        if (ds.kind === "opening") {
          if (ds.origOpMod) mod.openingMods[ds.opId] = ds.origOpMod;
          else delete mod.openingMods[ds.opId];
        } else {
          const ao = mod.addedOpenings.find((o) => o.id === ds.opId);
          if (ao && ds.origT !== undefined) ao.t = ds.origT;
        }
      } else if (ds.mode === "component") {
        if (ds.hadOrig) {
          const cur = Object.assign({ dx: 0, dy: 0, rotDeltaDeg: 0 }, mod.componentMods[ds.compId]);
          cur.dx = ds.startDx;
          cur.dy = ds.startDy;
          mod.componentMods[ds.compId] = cur;
          this.cleanComponentModIfZero(mod, ds.compId);
        } else {
          delete mod.componentMods[ds.compId];
        }
      } else if (ds.mode === "note") {
        const n = mod.notes.find((x) => x.id === ds.noteId);
        if (n && ds.origPos) n.pos = ds.origPos;
      }
      this.dragState = null;
      this.rebuildLedgerAndFootprint();
      this.renderInspector();
    },

    onTouchStart(e) {
      if (!this.plan || !this.cvs) return;
      this._ignoreMouseUntil = Date.now() + 800;
      if (e.cancelable) e.preventDefault();
      const rect = this.cvs.getBoundingClientRect();

      if (e.touches.length >= 2) {
        this.abortActiveDragOnMultiTouch();
        const t0 = e.touches[0], t1 = e.touches[1];
        const midSx = 0.5 * (t0.clientX + t1.clientX) - rect.left;
        const midSy = 0.5 * (t0.clientY + t1.clientY) - rect.top;
        const distPx = Math.max(8, Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY));
        this.pinchState = {
          startDist: distPx,
          startScale: this.cam.scale,
          anchorPlanPt: this.screenToPlan(midSx, midSy),
        };
        return;
      }

      if (e.touches.length === 1) {
        this.pinchState = null;
        const t = e.touches[0];
        this.handlePointerDown(t.clientX - rect.left, t.clientY - rect.top, true);
      }
    },

    onTouchMove(e) {
      if (!this.plan || !this.cvs) return;
      this._ignoreMouseUntil = Date.now() + 800;
      if (e.cancelable) e.preventDefault();
      const rect = this.cvs.getBoundingClientRect();

      if (e.touches.length >= 2) {
        if (this.dragState) this.abortActiveDragOnMultiTouch();
        const t0 = e.touches[0], t1 = e.touches[1];
        const midSx = 0.5 * (t0.clientX + t1.clientX) - rect.left;
        const midSy = 0.5 * (t0.clientY + t1.clientY) - rect.top;
        const distPx = Math.max(8, Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY));
        if (!this.pinchState) {
          this.pinchState = {
            startDist: distPx,
            startScale: this.cam.scale,
            anchorPlanPt: this.screenToPlan(midSx, midSy),
          };
          return;
        }
        this._hasUserCam = true;
        const nextScale = Math.min(48, Math.max(1.8, this.pinchState.startScale * (distPx / this.pinchState.startDist)));
        this.cam.scale = nextScale;
        const dpr = window.devicePixelRatio || 1;
        const w = this.cvs.width / dpr;
        const h = this.cvs.height / dpr;
        const mSign = Studio().placement.mirrorX ? -1 : 1;
        const anchorMx = this.pinchState.anchorPlanPt[0] * mSign;
        const anchorY = this.pinchState.anchorPlanPt[1];
        this.cam.panX = anchorMx - (midSx - w / 2) / nextScale;
        this.cam.panY = anchorY + (midSy - h / 2) / nextScale;
        this.render();
        return;
      }

      if (e.touches.length === 1 && !this.pinchState) {
        const t = e.touches[0];
        this.handlePointerMove(t.clientX - rect.left, t.clientY - rect.top);
      }
    },

    onTouchEnd(e) {
      this._ignoreMouseUntil = Date.now() + 800;
      if (!e.touches || e.touches.length < 2) {
        this.pinchState = null;
      }
      if (!e.touches || e.touches.length === 0) {
        this.dragState = null;
      }
    },

    snapPlanPoint(px, py, anchor) {
      let x = Math.round(px / this.snapFt) * this.snapFt;
      let y = Math.round(py / this.snapFt) * this.snapFt;
      if (anchor) {
        if (Math.abs(x - anchor[0]) < 1.2) x = anchor[0];
        else if (Math.abs(y - anchor[1]) < 1.2) y = anchor[1];
      }
      return [Math.round(x * 100) / 100, Math.round(y * 100) / 100];
    },

    cleanComponentModIfZero(mod, cid) {
      const c = mod.componentMods[cid];
      if (!c) return;
      const moved = Math.hypot(c.dx || 0, c.dy || 0) >= 0.05;
      const rot = (((c.rotDeltaDeg || 0) % 360) + 360) % 360;
      if (!moved && rot === 0) {
        delete mod.componentMods[cid];
      }
    },

    onMouseMove(e) {
      if (Date.now() < this._ignoreMouseUntil) return;
      if (!this.plan) return;
      const rect = this.cvs.getBoundingClientRect();
      this.handlePointerMove(e.clientX - rect.left, e.clientY - rect.top);
    },

    handlePointerMove(sx, sy) {
      if (!this.plan) return;
      const [px, py] = this.screenToPlan(sx, sy);
      this.hoverPlanPt = [px, py];

      if (!this.dragState) {
        if (this.tool === "select" && this.selection && (this.selection.kind === "wall" || this.selection.kind === "added_wall")) {
          const geomH = this.getComputedLevelGeometry(this.activeLevel);
          const selW = geomH.walls.find((x) => String(x.id) === String(this.selection.id));
          if (selW) {
            const s1 = this.planToScreen(selW.p1[0], selW.p1[1]);
            const s2 = this.planToScreen(selW.p2[0], selW.p2[1]);
            const overGrip = Math.hypot(sx - s1[0], sy - s1[1]) <= 15 || Math.hypot(sx - s2[0], sy - s2[1]) <= 15;
            this.cvs.style.cursor = overGrip ? "grab" : "default";
          } else {
            this.cvs.style.cursor = "default";
          }
        } else if (this.tool !== "select") {
          this.render();
        }
        return;
      }

      const mod = this.ensureModRecord(this.plan.slug);
      const ds = this.dragState;

      if (ds.mode === "pan") {
        this._hasUserCam = true;
        this.cam.panX -= (sx - ds.lastSx) / this.cam.scale;
        this.cam.panY += (sy - ds.lastSy) / this.cam.scale;
        ds.lastSx = sx;
        ds.lastSy = sy;
        this.render();
        return;
      }

      if (ds.mode === "wall_end") {
        const geom = this.getComputedLevelGeometry(this.activeLevel);
        const rawS = (px - ds.preP1[0]) * ds.ux + (py - ds.preP1[1]) * ds.uy;
        const snap = this.snapFt || 0.5;

        // Magnetic T-snap within 1.0 ft to any intersecting / perpendicular wall centerline on the active level
        let bestSnapS = null;
        let bestSnapDist = 1.0;
        let bestSnapPt = null;
        for (const other of geom.walls) {
          if (String(other.id) === String(ds.wallId)) continue;
          const vx = other.p2[0] - other.p1[0], vy = other.p2[1] - other.p1[1];
          const vLen = Math.hypot(vx, vy);
          if (vLen < 0.5) continue;
          const vux = vx / vLen, vuy = vy / vLen;
          const cross = ds.ux * vuy - ds.uy * vux;
          if (Math.abs(cross) < 0.35) continue;
          const dx = other.p1[0] - ds.preP1[0], dy = other.p1[1] - ds.preP1[1];
          const sHit = (dx * vuy - dy * vux) / cross;
          const qHit = (dx * ds.uy - dy * ds.ux) / cross;
          if (qHit < -6.0 || qHit > vLen + 6.0) continue;
          const axialDiff = Math.abs(sHit - rawS);
          const effectiveScore = (qHit >= -1.0 && qHit <= vLen + 1.0) ? axialDiff : axialDiff + 0.18;
          if (axialDiff <= 1.0 && effectiveScore <= bestSnapDist) {
            bestSnapDist = effectiveScore;
            bestSnapS = sHit;
            bestSnapPt = [ds.preP1[0] + sHit * ds.ux, ds.preP1[1] + sHit * ds.uy];
          }
        }

        ds.snapPt = bestSnapPt;
        if (ds.kind === "wall") {
          const curEnd = Object.assign({ d1: 0, d2: 0 }, mod.wallEndMods[ds.wallId]);
          if (ds.end === "p1") {
            curEnd.d1 = bestSnapS !== null ? bestSnapS : (Math.round(rawS / snap) * snap);
          } else {
            curEnd.d2 = bestSnapS !== null ? (bestSnapS - ds.preLen) : (Math.round((rawS - ds.preLen) / snap) * snap);
          }
          const clamped = this.clampWallEndModPair(ds.wallId, ds.baseP1, ds.baseP2, ds.preLen, curEnd.d1, curEnd.d2, mod, this.activeLevel, ds.end);
          if (Math.abs(clamped.d1) < 0.02 && Math.abs(clamped.d2) < 0.02) {
            delete mod.wallEndMods[ds.wallId];
          } else {
            mod.wallEndMods[ds.wallId] = clamped;
          }
        } else {
          const aw = mod.addedWalls.find((w) => w.id === ds.wallId);
          if (aw) {
            let maxD1 = ds.preLen - 1.5;
            let minD2 = 1.5 - ds.preLen;
            for (const hop of ds.hostedOps || []) {
              maxD1 = Math.min(maxD1, (hop.origS - hop.halfW) - 0.5);
              minD2 = Math.max(minD2, (hop.origS + hop.halfW) + 0.5 - ds.preLen);
            }
            if (ds.end === "p1") {
              let d1 = bestSnapS !== null ? bestSnapS : (Math.round(rawS / snap) * snap);
              d1 = Math.min(maxD1, d1);
              aw.p1 = [Math.round((ds.origP1[0] + ds.ux * d1) * 100) / 100, Math.round((ds.origP1[1] + ds.uy * d1) * 100) / 100];
              aw.p2 = [...ds.origP2];
              const newLen = Math.max(1.5, ds.preLen - d1);
              for (const hop of ds.hostedOps || []) {
                const ao = mod.addedOpenings.find((o) => o.id === hop.id);
                if (ao) {
                  ao.s_ft = Math.round((hop.origS - d1) * 1000) / 1000;
                  ao.t = Math.round(Math.max(0.04, Math.min(0.96, (hop.origS - d1) / newLen)) * 1000) / 1000;
                }
              }
            } else {
              let d2 = bestSnapS !== null ? (bestSnapS - ds.preLen) : (Math.round((rawS - ds.preLen) / snap) * snap);
              d2 = Math.max(minD2, d2);
              aw.p1 = [...ds.origP1];
              aw.p2 = [Math.round((ds.origP2[0] + ds.ux * d2) * 100) / 100, Math.round((ds.origP2[1] + ds.uy * d2) * 100) / 100];
              const newLen = Math.max(1.5, ds.preLen + d2);
              for (const hop of ds.hostedOps || []) {
                const ao = mod.addedOpenings.find((o) => o.id === hop.id);
                if (ao) {
                  ao.s_ft = Math.round(hop.origS * 1000) / 1000;
                  ao.t = Math.round(Math.max(0.04, Math.min(0.96, hop.origS / newLen)) * 1000) / 1000;
                }
              }
            }
          }
        }
        this.rebuildLedgerAndFootprint();
        this.renderInspector();
        this.render();
        return;
      }

      if (ds.mode === "wall") {
        const rawDelta = (px - ds.startPt[0]) * ds.nx + (py - ds.startPt[1]) * ds.ny;
        const snappedOff = Math.round((ds.startOff + rawDelta) / this.snapFt) * this.snapFt;
        if (Math.abs(snappedOff) < 0.05) delete mod.wallOffsets[ds.wallId];
        else mod.wallOffsets[ds.wallId] = Math.round(snappedOff * 100) / 100;
        this.rebuildLedgerAndFootprint();
        this.renderInspector();
        this.render();
        return;
      }

      if (ds.mode === "added_wall") {
        const rawDelta = (px - ds.startPt[0]) * ds.nx + (py - ds.startPt[1]) * ds.ny;
        const snapD = Math.round(rawDelta / this.snapFt) * this.snapFt;
        const aw = mod.addedWalls.find((w) => w.id === ds.wallId);
        if (aw) {
          aw.p1 = [Math.round((ds.origP1[0] + ds.nx * snapD) * 100) / 100, Math.round((ds.origP1[1] + ds.ny * snapD) * 100) / 100];
          aw.p2 = [Math.round((ds.origP2[0] + ds.nx * snapD) * 100) / 100, Math.round((ds.origP2[1] + ds.ny * snapD) * 100) / 100];
          this.renderInspector();
          this.render();
        }
        return;
      }

      if (ds.mode === "opening") {
        const geom = this.getComputedLevelGeometry(this.activeLevel);
        const host = geom.wallMap.get(ds.hostId);
        if (host) {
          const hit = distToSegment(px, py, host.p1[0], host.p1[1], host.p2[0], host.p2[1]);
          const wLen = host.len || Math.hypot(host.p2[0] - host.p1[0], host.p2[1] - host.p1[1]) || 1;
          const opObj = geom.openings.find((x) => String(x.id) === String(ds.opId));
          const halfW = 0.5 * ((opObj && opObj.width_ft) || 3.0);
          const minDist = Math.min(wLen * 0.5, halfW + 0.5);
          const maxDist = Math.max(minDist, wLen - halfW - 0.5);
          const distSnap = Math.max(minDist, Math.min(maxDist, Math.round((hit.t * wLen) / this.snapFt) * this.snapFt));
          const tClamped = Math.max(0.02, Math.min(0.98, distSnap / wLen));
          const sFt = Math.round(((host.end_d1 || 0) + distSnap) * 1000) / 1000;
          if (ds.kind === "opening") {
            const tPre = Math.round((sFt / (host.pre_len || wLen)) * 1000) / 1000;
            mod.openingMods[ds.opId] = Object.assign({}, mod.openingMods[ds.opId], { t: tPre, s_ft: sFt });
          } else {
            const ao = mod.addedOpenings.find((o) => o.id === ds.opId);
            if (ao) {
              ao.t = Math.round(tClamped * 1000) / 1000;
              ao.s_ft = sFt;
            }
          }
          this.rebuildLedgerAndFootprint();
          this.renderInspector();
          this.render();
        }
        return;
      }

      if (ds.mode === "component") {
        const snap = this.snapFt || 0.5;
        const nextDx = Math.round(((ds.startDx + (px - ds.startPt[0])) / snap)) * snap;
        const nextDy = Math.round(((ds.startDy + (py - ds.startPt[1])) / snap)) * snap;
        const cur = Object.assign({ dx: 0, dy: 0, rotDeltaDeg: 0 }, mod.componentMods[ds.compId]);
        cur.dx = Math.abs(nextDx) < 0.05 ? 0 : Math.round(nextDx * 100) / 100;
        cur.dy = Math.abs(nextDy) < 0.05 ? 0 : Math.round(nextDy * 100) / 100;
        mod.componentMods[ds.compId] = cur;
        this.cleanComponentModIfZero(mod, ds.compId);
        this.rebuildLedgerAndFootprint();
        this.renderInspector();
        this.render();
        return;
      }

      if (ds.mode === "note") {
        const n = mod.notes.find((x) => x.id === ds.noteId);
        if (n) {
          n.pos = [Math.round(px * 4) / 4, Math.round(py * 4) / 4];
          this.render();
        }
      }
    },

    onMouseUp() {
      if (this.dragState) {
        const hadSnap = Boolean(this.dragState.snapPt);
        this.dragState = null;
        if (hadSnap) this.render();
      }
    },

    // Stretch/compress selected wall endpoint ("p1" or "p2") by outwardDeltaFt (+ extends outward, - compresses inward)
    stretchSelectedWallEndpoint(endKey, outwardDeltaFt) {
      if (!this.selection || (this.selection.kind !== "wall" && this.selection.kind !== "added_wall") || !this.plan) return;
      const mod = this.ensureModRecord(this.plan.slug);
      const geom = this.getComputedLevelGeometry(this.activeLevel);
      const w = geom.walls.find((x) => String(x.id) === String(this.selection.id));
      if (!w) return;

      if (w.kind === "wall") {
        const cur = Object.assign({ d1: 0, d2: 0 }, mod.wallEndMods[w.id]);
        if (endKey === "p1") cur.d1 = Math.round((cur.d1 - outwardDeltaFt) * 100) / 100;
        else cur.d2 = Math.round((cur.d2 + outwardDeltaFt) * 100) / 100;
        const clamped = this.clampWallEndModPair(w.id, w.base_p1, w.base_p2, w.pre_len, cur.d1, cur.d2, mod, this.activeLevel, endKey);
        if (Math.abs(clamped.d1) < 0.02 && Math.abs(clamped.d2) < 0.02) delete mod.wallEndMods[w.id];
        else mod.wallEndMods[w.id] = clamped;
      } else {
        const aw = mod.addedWalls.find((x) => x.id === w.id);
        if (!aw) return;
        const hostedOps = mod.addedOpenings
          .filter((ao) => String(ao.host_wall_id) === String(w.id))
          .map((ao) => ({
            ao,
            s: ao.s_ft !== undefined ? ao.s_ft : ao.t * w.len,
            halfW: 0.5 * (ao.width_ft || 3.0),
          }));
        if (endKey === "p1") {
          let maxD1 = w.len - 1.5;
          for (const h of hostedOps) maxD1 = Math.min(maxD1, (h.s - h.halfW) - 0.5);
          const d1 = Math.min(maxD1, -outwardDeltaFt);
          aw.p1 = [Math.round((w.p1[0] + w.ux * d1) * 100) / 100, Math.round((w.p1[1] + w.uy * d1) * 100) / 100];
          const newLen = Math.max(1.5, w.len - d1);
          for (const h of hostedOps) {
            h.ao.s_ft = Math.round((h.s - d1) * 1000) / 1000;
            h.ao.t = Math.round(Math.max(0.04, Math.min(0.96, (h.s - d1) / newLen)) * 1000) / 1000;
          }
        } else {
          let minD2 = 1.5 - w.len;
          for (const h of hostedOps) minD2 = Math.max(minD2, (h.s + h.halfW) + 0.5 - w.len);
          const d2 = Math.max(minD2, outwardDeltaFt);
          aw.p2 = [Math.round((w.p2[0] + w.ux * d2) * 100) / 100, Math.round((w.p2[1] + w.uy * d2) * 100) / 100];
          const newLen = Math.max(1.5, w.len + d2);
          for (const h of hostedOps) {
            h.ao.s_ft = Math.round(h.s * 1000) / 1000;
            h.ao.t = Math.round(Math.max(0.04, Math.min(0.96, h.s / newLen)) * 1000) / 1000;
          }
        }
      }
      this.rebuildLedgerAndFootprint();
      this.renderInspector();
      this.render();
    },

    resetSelectedWallEndpoints() {
      if (!this.selection || this.selection.kind !== "wall" || !this.plan) return;
      const mod = this.ensureModRecord(this.plan.slug);
      delete mod.wallEndMods[this.selection.id];
      this.rebuildLedgerAndFootprint();
      this.renderInspector();
      this.render();
    },

    nudgeSelectedWall(deltaFt) {
      if (!this.selection || this.selection.kind !== "wall" || !this.plan) return;
      const mod = this.ensureModRecord(this.plan.slug);
      const next = Math.round(((mod.wallOffsets[this.selection.id] || 0) + deltaFt) * 100) / 100;
      if (Math.abs(next) < 0.05) delete mod.wallOffsets[this.selection.id];
      else mod.wallOffsets[this.selection.id] = next;
      this.rebuildLedgerAndFootprint();
      this.renderInspector();
      this.render();
    },

    nudgeSelectedComponent(ddx, ddy) {
      if (!this.selection || this.selection.kind !== "component" || !this.plan) return;
      const mod = this.ensureModRecord(this.plan.slug);
      const cid = this.selection.id;
      const cur = Object.assign({ dx: 0, dy: 0, rotDeltaDeg: 0 }, mod.componentMods[cid]);
      cur.dx = Math.round((cur.dx + ddx) * 100) / 100;
      cur.dy = Math.round((cur.dy + ddy) * 100) / 100;
      if (Math.abs(cur.dx) < 0.05) cur.dx = 0;
      if (Math.abs(cur.dy) < 0.05) cur.dy = 0;
      mod.componentMods[cid] = cur;
      this.cleanComponentModIfZero(mod, cid);
      this.rebuildLedgerAndFootprint();
      this.renderInspector();
      this.render();
    },

    rotateSelectedComponent(stepDeg = 90) {
      if (!this.selection || this.selection.kind !== "component" || !this.plan) return;
      const mod = this.ensureModRecord(this.plan.slug);
      const cid = this.selection.id;
      const cur = Object.assign({ dx: 0, dy: 0, rotDeltaDeg: 0 }, mod.componentMods[cid]);
      cur.rotDeltaDeg = (((cur.rotDeltaDeg + stepDeg) % 360) + 360) % 360;
      mod.componentMods[cid] = cur;
      this.cleanComponentModIfZero(mod, cid);
      this.rebuildLedgerAndFootprint();
      this.renderInspector();
      this.render();
    },

    deleteSelectedComponent() {
      if (!this.selection || this.selection.kind !== "component" || !this.plan) return;
      const mod = this.ensureModRecord(this.plan.slug);
      const cid = this.selection.id;
      mod.removedComponents[cid] = true;
      this.selection = null;
      this.rebuildLedgerAndFootprint();
      this.renderInspector();
      this.render();
    },

    flipSelectedOpening() {
      if (!this.selection || !this.plan) return;
      const geom = this.getComputedLevelGeometry(this.activeLevel);
      const o = geom.openings.find((x) => String(x.id) === String(this.selection.id));
      if (!o) return;
      const mod = this.ensureModRecord(this.plan.slug);
      if (o.kind === "opening") {
        const cur = Object.assign({ width_ft: o.width_ft, flipped: o.flipped, t: o.t }, mod.openingMods[o.id]);
        cur.flipped = !cur.flipped;
        mod.openingMods[o.id] = cur;
      } else {
        const ao = mod.addedOpenings.find((x) => x.id === o.id);
        if (ao) ao.flipped = !ao.flipped;
      }
      this.rebuildLedgerAndFootprint();
      this.renderInspector();
      this.render();
    },

    deleteOrResetSelected() {
      if (!this.selection || !this.plan) return;
      const mod = this.ensureModRecord(this.plan.slug);
      const k = this.selection.kind;
      const id = this.selection.id;
      if (k === "component") {
        return this.deleteSelectedComponent();
      }
      if (k === "opening") {
        mod.removedOpenings[id] = true;
        this.selection = null;
      } else if (k === "added_opening") {
        mod.addedOpenings = mod.addedOpenings.filter((x) => x.id !== id);
        this.selection = null;
      } else if (k === "added_wall") {
        mod.addedWalls = mod.addedWalls.filter((x) => x.id !== id);
        this.selection = null;
      } else if (k === "note") {
        mod.notes = mod.notes.filter((x) => x.id !== id);
        this.selection = null;
      } else if (k === "wall") {
        delete mod.wallOffsets[id];
        delete mod.wallEndMods[id];
      }
      this.rebuildLedgerAndFootprint();
      this.renderInspector();
      this.render();
    },

    nudgeSelectedScreenDir(dirX, dirY) {
      if (!this.selection || !this.plan) return;
      const S = Studio();
      const mSign = S.placement.mirrorX ? -1 : 1;
      const stepFt = 0.5;
      const wx = dirX * stepFt * mSign;
      const wy = dirY * stepFt;
      const mod = this.ensureModRecord(this.plan.slug);
      const geom = this.getComputedLevelGeometry(this.activeLevel);
      const k = this.selection.kind;

      if (k === "component") {
        return this.nudgeSelectedComponent(wx, wy);
      }
      if (k === "wall") {
        const w = geom.walls.find((x) => String(x.id) === String(this.selection.id));
        if (!w) return;
        const [nx, ny] = wallNormal(w.base_p1, w.base_p2);
        const dot = (dirX * mSign) * nx + dirY * ny;
        const signedStep = Math.abs(dot) >= 0.25 ? (dot > 0 ? stepFt : -stepFt) : ((dirX + dirY > 0) ? stepFt : -stepFt);
        return this.nudgeSelectedWall(signedStep);
      }
      if (k === "added_wall") {
        const aw = mod.addedWalls.find((x) => x.id === this.selection.id);
        if (!aw) return;
        aw.p1 = [Math.round((aw.p1[0] + wx) * 100) / 100, Math.round((aw.p1[1] + wy) * 100) / 100];
        aw.p2 = [Math.round((aw.p2[0] + wx) * 100) / 100, Math.round((aw.p2[1] + wy) * 100) / 100];
        this.rebuildLedgerAndFootprint();
        this.renderInspector();
        this.render();
        return;
      }
      if (k === "opening" || k === "added_opening") {
        const o = geom.openings.find((x) => String(x.id) === String(this.selection.id));
        if (!o) return;
        const host = geom.wallMap.get(o.host_wall_id);
        if (!host) return;
        const dx = host.p2[0] - host.p1[0], dy = host.p2[1] - host.p1[1];
        const wLen = Math.hypot(dx, dy) || 1;
        const ux = dx / wLen, uy = dy / wLen;
        const proj = (dirX * mSign) * ux + dirY * uy;
        const dt = (Math.abs(proj) >= 0.2 ? Math.sign(proj) : Math.sign(dirX + dirY)) * (stepFt / wLen);
        const halfW = 0.5 * (o.width_ft || 3.0);
        const minDist = Math.min(wLen * 0.5, halfW + 0.5);
        const maxDist = Math.max(minDist, wLen - halfW - 0.5);
        const curDist = o.t * wLen;
        const stepSign = Math.abs(proj) >= 0.2 ? Math.sign(proj) : Math.sign(dirX + dirY);
        const nextDist = Math.max(minDist, Math.min(maxDist, curDist + stepSign * stepFt));
        const nextT = Math.round(Math.max(0.02, Math.min(0.98, nextDist / wLen)) * 1000) / 1000;
        const sFt = Math.round(((host.end_d1 || 0) + nextDist) * 1000) / 1000;
        if (k === "opening") {
          const tPre = Math.round((sFt / (host.pre_len || wLen)) * 1000) / 1000;
          mod.openingMods[o.id] = Object.assign({ width_ft: o.width_ft, flipped: o.flipped, t: tPre }, mod.openingMods[o.id], { t: tPre, s_ft: sFt });
        } else {
          const ao = mod.addedOpenings.find((x) => x.id === o.id);
          if (ao) { ao.t = nextT; ao.s_ft = sFt; }
        }
        this.rebuildLedgerAndFootprint();
        this.renderInspector();
        this.render();
        return;
      }
      if (k === "note") {
        const n = mod.notes.find((x) => x.id === this.selection.id);
        if (!n) return;
        n.pos = [Math.round((n.pos[0] + wx) * 4) / 4, Math.round((n.pos[1] + wy) * 4) / 4];
        this.rebuildLedgerAndFootprint();
        this.renderInspector();
        this.render();
      }
    },

    syncMobileSelectionBar() {
      const bar = document.getElementById("c2d-quick-bar");
      const fabWrap = document.getElementById("c2d-zoom-controls");
      const hud = document.getElementById("c2d-hud");
      if (!bar) return;
      const S = Studio();
      const hideBar = () => {
        bar.classList.add("hidden");
        if (fabWrap) fabWrap.style.bottom = "";
        if (hud) hud.classList.remove("hidden");
      };
      if (!this.plan || !this.selection || !S || !S.isMobileViewport()) {
        hideBar();
        return;
      }

      const geom = this.getComputedLevelGeometry(this.activeLevel);
      const k = this.selection.kind;
      let title = "Selected Element";
      let sub = "";
      let actionsHtml = "";

      if (k === "component") {
        const c = geom.components.find((x) => String(x.id) === String(this.selection.id));
        if (!c) { hideBar(); return; }
        title = friendlyComponentLabel(c) + " · " + S.math.formatFtIn(c.width_ft) + " × " + S.math.formatFtIn(c.depth_ft);
        sub = "ΔX " + (c.dx >= 0 ? "+" : "") + S.math.formatFtIn(c.dx) + " · ΔY " + (c.dy >= 0 ? "+" : "") + S.math.formatFtIn(c.dy) + (c.rotDeltaDeg ? " · +" + c.rotDeltaDeg + "°" : "");
        actionsHtml = [
          '<button id="c2d-mob-nudge-left" class="btn btn-dark qbar-btn" type="button" title="Nudge Left 6\"" >←</button>',
          '<button id="c2d-mob-nudge-up" class="btn btn-dark qbar-btn" type="button" title="Nudge Up 6\"">↑</button>',
          '<button id="c2d-mob-nudge-down" class="btn btn-dark qbar-btn" type="button" title="Nudge Down 6\"">↓</button>',
          '<button id="c2d-mob-nudge-right" class="btn btn-dark qbar-btn" type="button" title="Nudge Right 6\"">→</button>',
          '<button id="c2d-mob-rotate" class="btn btn-amber qbar-btn" type="button">Rot +90°</button>',
          '<button id="c2d-mob-delete" class="btn btn-dark qbar-btn danger" type="button">Delete</button>',
        ].join("");
      } else if (k === "wall" || k === "added_wall") {
        const w = geom.walls.find((x) => String(x.id) === String(this.selection.id));
        if (!w) { hideBar(); return; }
        const len = Math.hypot(w.p2[0] - w.p1[0], w.p2[1] - w.p1[1]);
        if (k === "wall") {
          const lenDeltaStr = Math.abs(w.end_delta_ft || 0) >= 0.05
            ? " (" + (w.end_delta_ft >= 0 ? "+" : "-") + S.math.formatFtIn(Math.abs(w.end_delta_ft)) + ")"
            : "";
          title = (w.is_exterior ? "Exterior Wall" : "Interior Wall") + " · " + S.math.formatFtIn(len) + lenDeltaStr;
          sub = "Offset " + (w.offset_ft >= 0 ? "+" : "") + S.math.formatFtIn(w.offset_ft) + " · Drag gold end grips to stretch";
          actionsHtml = [
            '<button id="c2d-mob-wall-m1" class="btn btn-dark qbar-btn" type="button">-1\'-0"</button>',
            '<button id="c2d-mob-wall-m6" class="btn btn-dark qbar-btn" type="button">-6"</button>',
            '<button id="c2d-mob-wall-p6" class="btn btn-amber qbar-btn" type="button">+6"</button>',
            '<button id="c2d-mob-wall-p1" class="btn btn-amber qbar-btn" type="button">+1\'-0"</button>',
            w.modified ? '<button id="c2d-mob-delete" class="btn btn-dark qbar-btn" type="button">Reset</button>' : "",
          ].join("");
        } else {
          title = "Added Partition · " + S.math.formatFtIn(len);
          sub = "Interior 2x4 Wall";
          actionsHtml = [
            '<button id="c2d-mob-nudge-left" class="btn btn-dark qbar-btn" type="button">←</button>',
            '<button id="c2d-mob-nudge-up" class="btn btn-dark qbar-btn" type="button">↑</button>',
            '<button id="c2d-mob-nudge-down" class="btn btn-dark qbar-btn" type="button">↓</button>',
            '<button id="c2d-mob-nudge-right" class="btn btn-dark qbar-btn" type="button">→</button>',
            '<button id="c2d-mob-delete" class="btn btn-dark qbar-btn danger" type="button">Delete</button>',
          ].join("");
        }
      } else if (k === "opening" || k === "added_opening") {
        const o = geom.openings.find((x) => String(x.id) === String(this.selection.id));
        if (!o) { hideBar(); return; }
        title = o.subKind.toUpperCase() + " · " + S.math.formatFtIn(o.width_ft);
        sub = "Host Wall #" + o.host_wall_id + (o.flipped ? " · Flipped" : "");
        actionsHtml = [
          '<button id="c2d-mob-nudge-left" class="btn btn-dark qbar-btn" type="button">← Slide</button>',
          '<button id="c2d-mob-nudge-right" class="btn btn-dark qbar-btn" type="button">Slide →</button>',
          '<button id="c2d-mob-rotate" class="btn btn-tool qbar-btn" type="button">Flip Swing</button>',
          '<button id="c2d-mob-delete" class="btn btn-dark qbar-btn danger" type="button">Delete</button>',
        ].join("");
      } else if (k === "note") {
        const mod = this.ensureModRecord(this.plan.slug);
        const n = mod.notes.find((x) => x.id === this.selection.id);
        if (!n) { hideBar(); return; }
        title = "Design Note Pin #" + n.num;
        sub = n.text;
        actionsHtml = [
          '<button id="c2d-mob-nudge-left" class="btn btn-dark qbar-btn" type="button">←</button>',
          '<button id="c2d-mob-nudge-up" class="btn btn-dark qbar-btn" type="button">↑</button>',
          '<button id="c2d-mob-nudge-down" class="btn btn-dark qbar-btn" type="button">↓</button>',
          '<button id="c2d-mob-nudge-right" class="btn btn-dark qbar-btn" type="button">→</button>',
          '<button id="c2d-mob-delete" class="btn btn-dark qbar-btn danger" type="button">Delete</button>',
        ].join("");
      }

      bar.innerHTML = [
        '<div class="qbar-header">',
        '  <div class="qbar-title-wrap">',
        '    <div id="c2d-mob-sel-label" class="qbar-title">' + title + "</div>",
        '    <div id="c2d-mob-sel-sub" class="qbar-sub">' + sub + "</div>",
        "  </div>",
        '  <div class="qbar-head-btns">',
        '    <button id="c2d-mob-props" class="btn btn-dark qbar-btn" type="button" style="min-height:32px;padding:0 10px;">Inspector</button>',
        '    <button id="c2d-mob-deselect" class="btn btn-ghost qbar-btn" type="button" style="min-height:32px;min-width:34px;padding:0 8px;font-size:18px;">×</button>',
        "  </div>",
        "</div>",
        '<div class="qbar-actions">' + actionsHtml + "</div>",
      ].join("");

      const bind = (id, fn) => { const el = document.getElementById(id); if (el) el.onclick = fn; };
      bind("c2d-mob-props", () => Studio().openSheet("c2d-inspector"));
      bind("c2d-mob-deselect", () => { this.selection = null; this.renderInspector(); this.render(); });
      bind("c2d-mob-nudge-left", () => this.nudgeSelectedScreenDir(-1, 0));
      bind("c2d-mob-nudge-right", () => this.nudgeSelectedScreenDir(1, 0));
      bind("c2d-mob-nudge-up", () => this.nudgeSelectedScreenDir(0, 1));
      bind("c2d-mob-nudge-down", () => this.nudgeSelectedScreenDir(0, -1));
      bind("c2d-mob-rotate", () => {
        if (k === "component") this.rotateSelectedComponent(90);
        else if (k === "opening" || k === "added_opening") this.flipSelectedOpening();
      });
      bind("c2d-mob-delete", () => this.deleteOrResetSelected());
      bind("c2d-mob-wall-m1", () => this.nudgeSelectedWall(-1.0));
      bind("c2d-mob-wall-m6", () => this.nudgeSelectedWall(-0.5));
      bind("c2d-mob-wall-p6", () => this.nudgeSelectedWall(0.5));
      bind("c2d-mob-wall-p1", () => this.nudgeSelectedWall(1.0));

      bar.classList.remove("hidden");
      if (hud) hud.classList.add("hidden");
      if (fabWrap) fabWrap.style.bottom = "112px";
    },

    rebuildLedgerAndFootprint() {
      if (!this.plan) return;
      const S = Studio();
      const slug = this.plan.slug;
      const mod = this.ensureModRecord(slug);
      const ledger = [];
      let deltaSf = 0;

      // Build lookup of all baseline walls & components across levels
      const baseWallsById = new Map();
      for (const w of this.plan.walls || []) baseWallsById.set(String(w.id), w);
      const baseCompsById = new Map();
      for (const c of this.plan.components || []) baseCompsById.set(String(c.id), c);

      for (const [wid, offVal] of Object.entries(mod.wallOffsets)) {
        const w = baseWallsById.get(String(wid));
        if (!w || Math.abs(offVal) < 0.05) continue;
        const [nx, ny, len] = wallNormal(w.p1, w.p2);
        const mx = 0.5 * (w.p1[0] + w.p2[0]), my = 0.5 * (w.p1[1] + w.p2[1]);
        const outwardSign = (mx * nx + my * ny) >= 0 ? 1 : -1;
        const signedOutwardFt = offVal * outwardSign;
        if (w.is_exterior) {
          deltaSf += signedOutwardFt * len;
        }
        const dirWord = w.is_exterior ? (signedOutwardFt >= 0 ? "Bump-out +" : "Recess ") : "Shift ";
        ledger.push({
          type: "move_wall",
          key: "wall:" + wid,
          wall_id: w.id,
          offset_ft: offVal,
          title: (w.is_exterior ? "Exterior Wall #" : "Interior Wall #") + wid,
          sub: dirWord + S.math.formatFtIn(Math.abs(offVal)) + " (Len " + S.math.formatFtIn(len) + ")",
          undo: () => { delete mod.wallOffsets[wid]; },
        });
      }

      for (const [wid, em] of Object.entries(mod.wallEndMods || {})) {
        const w = baseWallsById.get(String(wid));
        if (!w || !em) continue;
        const d1 = Number(em.d1) || 0;
        const d2 = Number(em.d2) || 0;
        if (Math.abs(d1) < 0.05 && Math.abs(d2) < 0.05) continue;
        const baseLen = Math.hypot(w.p2[0] - w.p1[0], w.p2[1] - w.p1[1]);
        const clamped = this.clampWallEndModPair(w.id, w.p1, w.p2, baseLen, d1, d2, mod, w.level || null, null);
        const lenDelta = Math.round((clamped.d2 - clamped.d1) * 100) / 100;
        const newLen = Math.max(1.5, baseLen + lenDelta);
        const endParts = [];
        if (Math.abs(clamped.d1) >= 0.05) {
          const ext1 = -clamped.d1;
          endParts.push("End 1 " + (ext1 >= 0 ? "+" : "-") + S.math.formatFtIn(Math.abs(ext1)));
        }
        if (Math.abs(clamped.d2) >= 0.05) {
          const ext2 = clamped.d2;
          endParts.push("End 2 " + (ext2 >= 0 ? "+" : "-") + S.math.formatFtIn(Math.abs(ext2)));
        }
        const deltaStr = (lenDelta >= 0 ? "+" : "-") + S.math.formatFtIn(Math.abs(lenDelta));
        const verb = lenDelta >= 0 ? "Stretched " : "Compressed ";
        ledger.push({
          type: "stretch_wall",
          key: "wall_end:" + wid,
          wall_id: w.id,
          d1_ft: clamped.d1,
          d2_ft: clamped.d2,
          delta_len_ft: lenDelta,
          title: (w.is_exterior ? "Exterior Wall #" : "Interior Wall #") + wid + " Endpoints",
          sub: verb + deltaStr + " → " + S.math.formatFtIn(newLen) + (endParts.length ? " (" + endParts.join(", ") + ")" : ""),
          undo: () => { delete mod.wallEndMods[wid]; },
        });
      }

      for (const aw of mod.addedWalls) {
        const len = Math.hypot(aw.p2[0] - aw.p1[0], aw.p2[1] - aw.p1[1]);
        ledger.push({
          type: "add_wall",
          key: "aw:" + aw.id,
          title: "Added Partition (" + (aw.level || "L1").replace(".0", "") + ")",
          sub: "Length " + S.math.formatFtIn(len),
          undo: () => { mod.addedWalls = mod.addedWalls.filter((x) => x.id !== aw.id); },
        });
      }

      for (const [oid, omod] of Object.entries(mod.openingMods)) {
        ledger.push({
          type: "modify_opening",
          key: "om:" + oid,
          opening_id: oid,
          title: "Modified Opening #" + oid,
          sub: (omod.width_ft ? "W " + S.math.formatFtIn(omod.width_ft) + " " : "") + (omod.t !== undefined ? "@ " + Math.round(omod.t * 100) + "% " : "") + (omod.flipped ? "(Flipped)" : ""),
          undo: () => { delete mod.openingMods[oid]; },
        });
      }

      for (const ao of mod.addedOpenings) {
        ledger.push({
          type: "add_opening",
          key: "ao:" + ao.id,
          title: ao.kind_label,
          sub: "Host Wall #" + ao.host_wall_id + " · W " + S.math.formatFtIn(ao.width_ft),
          undo: () => { mod.addedOpenings = mod.addedOpenings.filter((x) => x.id !== ao.id); },
        });
      }

      for (const oid of Object.keys(mod.removedOpenings)) {
        ledger.push({
          type: "delete_opening",
          key: "rm:" + oid,
          opening_id: oid,
          title: "Removed Opening #" + oid,
          sub: "Infilled host wall opening",
          undo: () => { delete mod.removedOpenings[oid]; },
        });
      }

      // Structured Component Ledger Entries: move_component, rotate_component, delete_component
      for (const [cid, cmod] of Object.entries(mod.componentMods)) {
        if (mod.removedComponents[cid]) continue;
        const baseC = baseCompsById.get(String(cid));
        if (!baseC) continue;
        const lbl = friendlyComponentLabel(baseC);
        const dx = cmod.dx || 0;
        const dy = cmod.dy || 0;
        const rot = (((cmod.rotDeltaDeg || 0) % 360) + 360) % 360;

        if (Math.hypot(dx, dy) >= 0.05) {
          const dxStr = (dx >= 0 ? "+" : "") + S.math.formatFtIn(dx);
          const dyStr = (dy >= 0 ? "+" : "") + S.math.formatFtIn(dy);
          ledger.push({
            type: "move_component",
            key: "cm_move:" + cid,
            component_id: baseC.id,
            kind: baseC.kind,
            subtype: baseC.subtype,
            dx_ft: dx,
            dy_ft: dy,
            loc: [Math.round((baseC.loc[0] + dx) * 100) / 100, Math.round((baseC.loc[1] + dy) * 100) / 100],
            title: "Moved " + lbl + " #" + cid,
            sub: "ΔX " + dxStr + " · ΔY " + dyStr,
            undo: () => {
              if (mod.componentMods[cid]) {
                mod.componentMods[cid].dx = 0;
                mod.componentMods[cid].dy = 0;
                this.cleanComponentModIfZero(mod, cid);
              }
            },
          });
        }

        if (rot !== 0) {
          ledger.push({
            type: "rotate_component",
            key: "cm_rot:" + cid,
            component_id: baseC.id,
            kind: baseC.kind,
            subtype: baseC.subtype,
            rotation_deg: rot,
            title: "Rotated " + lbl + " #" + cid,
            sub: "Orientation +" + rot + "°",
            undo: () => {
              if (mod.componentMods[cid]) {
                mod.componentMods[cid].rotDeltaDeg = 0;
                this.cleanComponentModIfZero(mod, cid);
              }
            },
          });
        }
      }

      for (const cid of Object.keys(mod.removedComponents)) {
        const baseC = baseCompsById.get(String(cid));
        const lbl = baseC ? friendlyComponentLabel(baseC) : "Component";
        const famSub = baseC ? ([baseC.family_name, baseC.type_name].filter(Boolean).join(" · ") || baseC.category) : "Removed from plan";
        ledger.push({
          type: "delete_component",
          key: "cm_del:" + cid,
          component_id: baseC ? baseC.id : cid,
          kind: baseC ? baseC.kind : "component",
          subtype: baseC ? baseC.subtype : "",
          title: "Deleted " + lbl + " #" + cid,
          sub: famSub,
          undo: () => { delete mod.removedComponents[cid]; },
        });
      }

      for (const n of mod.notes) {
        ledger.push({
          type: "add_note",
          key: "nt:" + n.id,
          title: "Note Pin #" + n.num,
          sub: n.text,
          undo: () => { mod.notes = mod.notes.filter((x) => x.id !== n.id); },
        });
      }

      mod.ledger = ledger;
      mod.deltaSf = deltaSf;

      // Sync deformed Level 1 outer walls back to Site Map footprint live
      const l1Name = ((this.plan.levels || []).find((l) => /level\s*1/i.test(l.name || "")) || {}).name || this.activeLevel;
      const l1Geom = this.getComputedLevelGeometry(l1Name);
      const extWalls = l1Geom.walls.filter((w) => w.is_exterior);
      const anyExtMod = extWalls.some((w) => w.modified);

      const baseMf = S.plansBySlug[slug] ? S.plansBySlug[slug].map_footprint : this.plan.map_footprint;
      if (anyExtMod && extWalls.length > 0 && baseMf) {
        let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
        const newExtSegs = extWalls.map((w) => {
          minX = Math.min(minX, w.p1[0], w.p2[0]);
          maxX = Math.max(maxX, w.p1[0], w.p2[0]);
          minY = Math.min(minY, w.p1[1], w.p2[1]);
          maxY = Math.max(maxY, w.p1[1], w.p2[1]);
          return { p1: w.p1, p2: w.p2, thickness_ft: w.thickness_ft, modified: w.modified };
        });
        const newW = Math.round((maxX - minX) * 100) / 100;
        const newD = Math.round((maxY - minY) * 100) / 100;
        const clonedZones = JSON.parse(JSON.stringify(baseMf.zones || { living: [], porch: [], garage: [] }));
        clonedZones.living = clonedZones.living || [];
        clonedZones.living.push({
          name: "Modified Envelope",
          area_sf: Math.max(0, deltaSf),
          polygon: [[minX, minY], [maxX, minY], [maxX, maxY], [minX, maxY]],
        });
        mod.customFootprint = {
          width_ft: newW,
          depth_ft: newD,
          zones: clonedZones,
          exterior_walls_2d: newExtSegs,
        };
      } else {
        mod.customFootprint = null;
      }

      // Update summary UI
      const baseSf = (this.plan.parsed_stats && this.plan.parsed_stats.living_sf) || 0;
      document.getElementById("c2d-base-sf").textContent = baseSf.toLocaleString() + " SF";
      const dRound = Math.round(deltaSf);
      document.getElementById("c2d-delta-sf").textContent = (dRound >= 0 ? "+" : "") + dRound.toLocaleString() + " SF";
      const effMf = S.getEffectiveFootprint(slug) || { width_ft: 0, depth_ft: 0 };
      document.getElementById("c2d-envelope-dims").textContent =
        S.math.formatFtIn(effMf.width_ft || 0) + " W × " + S.math.formatFtIn(effMf.depth_ft || 0) + " D";

      const listEl = document.getElementById("c2d-ledger-list");
      listEl.innerHTML = "";
      if (!ledger.length) {
        listEl.innerHTML = '<div class="empty-hint">No 2D modifications yet. Drag walls, move/rotate/delete cabinets &amp; bath fixtures, add doors/windows, or drop note pins.</div>';
      } else {
        for (const item of ledger) {
          const row = document.createElement("div");
          row.className = "ledger-item";
          row.dataset.modType = item.type || "";
          row.innerHTML = [
            "<div>",
            '  <div class="ledger-item-title">' + item.title + "</div>",
            '  <div class="ledger-item-sub">' + item.sub + "</div>",
            "</div>",
            '<button class="btn-undo-mini" title="Undo modification">×</button>'
          ].join("");
          row.querySelector(".btn-undo-mini").onclick = () => {
            item.undo();
            this.selection = null;
            this.rebuildLedgerAndFootprint();
            this.renderInspector();
            this.render();
          };
          listEl.appendChild(row);
        }
      }

      S.updateHeaderModBadge();
      if (window.SiteMap) {
        window.SiteMap.updateDockMeta();
        window.SiteMap.refreshFootprint();
      }
    },

    renderInspector() {
      this.syncMobileSelectionBar();
      const panel = document.getElementById("c2d-selection-panel");
      if (!this.plan || !this.selection) {
        const compCount = (this.plan && this.plan.components) ? this.plan.components.length : 0;
        const hintExtra = compCount > 0 ? " (" + compCount + " BIM fixtures & cabinets loaded)" : "";
        panel.innerHTML = '<div class="empty-hint">Tap or click any cabinet/island, bath fixture, appliance, stair, column, wall, opening, or note pin on the plan to inspect and modify it' + hintExtra + ".</div>";
        return;
      }
      const S = Studio();
      const mod = this.ensureModRecord(this.plan.slug);
      const geom = this.getComputedLevelGeometry(this.activeLevel);

      if (this.selection.kind === "component") {
        const c = geom.components.find((x) => String(x.id) === String(this.selection.id));
        if (!c) { this.selection = null; return this.renderInspector(); }
        const famLine = [c.family_name, c.type_name].filter((s) => s && s !== c.family_name).join(" · ") || c.family_name || c.category;
        const sizeStr = S.math.formatFtIn(c.width_ft) + " × " + S.math.formatFtIn(c.depth_ft) +
          " (" + c.width_ft.toFixed(1) + " × " + c.depth_ft.toFixed(1) + " ft)";
        const offsetStr = "ΔX " + (c.dx >= 0 ? "+" : "") + S.math.formatFtIn(c.dx) + ", ΔY " + (c.dy >= 0 ? "+" : "") + S.math.formatFtIn(c.dy);

        panel.innerHTML = [
          '<div class="comp-badge-row">',
          '  <span class="comp-kind-pill">' + c.compKind + " · " + c.subtype.replace(/_/g, " ") + "</span>",
          '  <span class="mono-val" style="color:var(--text-muted);font-size:11px;">#' + c.id + "</span>",
          "</div>",
          "<div><strong>" + friendlyComponentLabel(c) + "</strong></div>",
          '<div class="dock-subtext" style="margin-bottom:4px;word-break:break-word;">' + famLine + "</div>",
          '<div class="comp-meta-grid">',
          '  <div><div class="m-lbl">Size (W × D)</div><div class="mono-val" style="font-weight:700;font-size:11.5px;">' + sizeStr + "</div></div>",
          '  <div><div class="m-lbl">Rotation</div><div class="mono-val" style="font-weight:700;font-size:11.5px;">+' + c.rotDeltaDeg + "°</div></div>",
          '  <div style="grid-column:span 2;"><div class="m-lbl">Move Offset (Snapped ' + S.math.formatFtIn(this.snapFt) + ')</div><div class="mono-val" style="font-weight:600;font-size:11.5px;color:var(--amber-bright);">' + offsetStr + "</div></div>",
          "</div>",
          '<div class="btn-row-2">',
          '  <button class="btn btn-amber" id="ins-c-rot" title="Rotate 90° clockwise (Shortcut: R)">Rotate +90°</button>',
          '  <button class="btn btn-dark" id="ins-c-del" style="color:#ff7b6b;" title="Remove fixture from plan (Shortcut: Del)">Delete</button>',
          "</div>",
          '<div class="btn-row-4">',
          '  <button class="btn btn-dark" id="ins-c-left" title="Nudge West 6\"" >← 6"</button>',
          '  <button class="btn btn-dark" id="ins-c-right" title="Nudge East 6\"">→ 6"</button>',
          '  <button class="btn btn-dark" id="ins-c-up" title="Nudge North 6\"">↑ 6"</button>',
          '  <button class="btn btn-dark" id="ins-c-down" title="Nudge South 6\"">↓ 6"</button>',
          "</div>",
          c.modified ? '<button class="btn btn-ghost" id="ins-c-rst">Reset Fixture to Stock Position</button>' : ""
        ].join("");

        document.getElementById("ins-c-rot").onclick = () => this.rotateSelectedComponent(90);
        document.getElementById("ins-c-del").onclick = () => this.deleteSelectedComponent();
        const mSign = S.placement.mirrorX ? -1 : 1;
        document.getElementById("ins-c-left").onclick = () => this.nudgeSelectedComponent(-0.5 * mSign, 0);
        document.getElementById("ins-c-right").onclick = () => this.nudgeSelectedComponent(0.5 * mSign, 0);
        document.getElementById("ins-c-up").onclick = () => this.nudgeSelectedComponent(0, 0.5);
        document.getElementById("ins-c-down").onclick = () => this.nudgeSelectedComponent(0, -0.5);
        const rstBtn = document.getElementById("ins-c-rst");
        if (rstBtn) {
          rstBtn.onclick = () => {
            delete mod.componentMods[c.id];
            this.rebuildLedgerAndFootprint();
            this.renderInspector();
            this.render();
          };
        }
        return;
      }

      if (this.selection.kind === "wall" || this.selection.kind === "added_wall") {
        const w = geom.walls.find((x) => String(x.id) === String(this.selection.id));
        if (!w) { this.selection = null; return this.renderInspector(); }
        const len = Math.hypot(w.p2[0] - w.p1[0], w.p2[1] - w.p1[1]);
        if (w.kind === "wall") {
          const ext1 = -(w.end_d1 || 0);
          const ext2 = w.end_d2 || 0;
          const hasEndMod = Math.abs(ext1) >= 0.05 || Math.abs(ext2) >= 0.05;
          const lenDelta = w.end_delta_ft || 0;
          const lenDeltaHtml = Math.abs(lenDelta) >= 0.05
            ? ' <span style="color:var(--amber-bright);">(' + (lenDelta >= 0 ? "+" : "-") + S.math.formatFtIn(Math.abs(lenDelta)) + ")</span>"
            : "";
          const fmtSigned = (v) => (v >= 0 ? "+" : "-") + S.math.formatFtIn(Math.abs(v));
          panel.innerHTML = [
            "<div><strong>" + (w.is_exterior ? "Exterior Structural Wall" : "Interior Partition") + " #" + w.id + "</strong></div>",
            '<div class="dock-subtext">' + w.type_name + "</div>",
            '<div class="control-row"><span>Wall Length</span><strong class="mono-val">' + S.math.formatFtIn(len) + lenDeltaHtml + "</strong></div>",
            '<div class="control-row" style="margin-top:2px;"><span>End 1 (p1) Stretch</span><strong class="mono-val">' + fmtSigned(ext1) + "</strong></div>",
            '<div class="btn-row-2">',
            '  <button class="btn btn-dark" id="ins-w-e1-m6" title="Compress End 1 inward 6\"">-6" End 1</button>',
            '  <button class="btn btn-amber" id="ins-w-e1-p6" title="Stretch End 1 outward 6\"">+6" End 1</button>',
            "</div>",
            '<div class="control-row" style="margin-top:2px;"><span>End 2 (p2) Stretch</span><strong class="mono-val">' + fmtSigned(ext2) + "</strong></div>",
            '<div class="btn-row-2">',
            '  <button class="btn btn-dark" id="ins-w-e2-m6" title="Compress End 2 inward 6\"">-6" End 2</button>',
            '  <button class="btn btn-amber" id="ins-w-e2-p6" title="Stretch End 2 outward 6\"">+6" End 2</button>',
            "</div>",
            '<button class="btn btn-ghost" id="ins-w-end-rst"' + (hasEndMod ? "" : ' style="opacity:0.65;"') + ">Reset Endpoints</button>",
            '<div class="control-row" style="margin-top:4px;"><span>Perpendicular Offset</span><strong class="mono-val">' + fmtSigned(w.offset_ft || 0) + "</strong></div>",
            '<div class="btn-row-4">',
            '  <button class="btn btn-dark" id="ins-w-m1">-1\'-0"</button>',
            '  <button class="btn btn-dark" id="ins-w-m6">-6"</button>',
            '  <button class="btn btn-dark" id="ins-w-p6">+6"</button>',
            '  <button class="btn btn-dark" id="ins-w-p1">+1\'-0"</button>',
            "</div>",
            '<button class="btn btn-ghost" id="ins-w-rst">Reset Wall to Stock Baseline</button>'
          ].join("");
          document.getElementById("ins-w-e1-m6").onclick = () => this.stretchSelectedWallEndpoint("p1", -0.5);
          document.getElementById("ins-w-e1-p6").onclick = () => this.stretchSelectedWallEndpoint("p1", 0.5);
          document.getElementById("ins-w-e2-m6").onclick = () => this.stretchSelectedWallEndpoint("p2", -0.5);
          document.getElementById("ins-w-e2-p6").onclick = () => this.stretchSelectedWallEndpoint("p2", 0.5);
          document.getElementById("ins-w-end-rst").onclick = () => this.resetSelectedWallEndpoints();
          document.getElementById("ins-w-m1").onclick = () => this.nudgeSelectedWall(-1.0);
          document.getElementById("ins-w-m6").onclick = () => this.nudgeSelectedWall(-0.5);
          document.getElementById("ins-w-p6").onclick = () => this.nudgeSelectedWall(0.5);
          document.getElementById("ins-w-p1").onclick = () => this.nudgeSelectedWall(1.0);
          document.getElementById("ins-w-rst").onclick = () => {
            delete mod.wallOffsets[w.id];
            delete mod.wallEndMods[w.id];
            this.rebuildLedgerAndFootprint();
            this.renderInspector();
            this.render();
          };
        } else {
          panel.innerHTML = [
            "<div><strong>Added Interior Partition</strong></div>",
            '<div class="control-row"><span>Wall Length</span><strong class="mono-val">' + S.math.formatFtIn(len) + "</strong></div>",
            '<div class="btn-row-2">',
            '  <button class="btn btn-dark" id="ins-aw-e1-m6">-6" End 1</button>',
            '  <button class="btn btn-amber" id="ins-aw-e1-p6">+6" End 1</button>',
            "</div>",
            '<div class="btn-row-2">',
            '  <button class="btn btn-dark" id="ins-aw-e2-m6">-6" End 2</button>',
            '  <button class="btn btn-amber" id="ins-aw-e2-p6">+6" End 2</button>',
            "</div>",
            '<button class="btn btn-dark" id="ins-aw-del" style="color:#ff7b6b;">Delete Added Partition</button>'
          ].join("");
          document.getElementById("ins-aw-e1-m6").onclick = () => this.stretchSelectedWallEndpoint("p1", -0.5);
          document.getElementById("ins-aw-e1-p6").onclick = () => this.stretchSelectedWallEndpoint("p1", 0.5);
          document.getElementById("ins-aw-e2-m6").onclick = () => this.stretchSelectedWallEndpoint("p2", -0.5);
          document.getElementById("ins-aw-e2-p6").onclick = () => this.stretchSelectedWallEndpoint("p2", 0.5);
          document.getElementById("ins-aw-del").onclick = () => {
            mod.addedWalls = mod.addedWalls.filter((x) => x.id !== w.id);
            this.selection = null;
            this.rebuildLedgerAndFootprint();
            this.renderInspector();
            this.render();
          };
        }
        return;
      }

      if (this.selection.kind === "opening" || this.selection.kind === "added_opening") {
        const o = geom.openings.find((x) => String(x.id) === String(this.selection.id));
        if (!o) { this.selection = null; return this.renderInspector(); }
        panel.innerHTML = [
          "<div><strong>" + o.subKind.toUpperCase() + " · " + o.type_name + "</strong></div>",
          '<div class="dock-subtext">Host Wall #' + o.host_wall_id + " · Width " + S.math.formatFtIn(o.width_ft) + "</div>",
          '<div class="btn-row-4">',
          '  <button class="btn btn-dark" id="ins-o-narrow">-6" W</button>',
          '  <button class="btn btn-dark" id="ins-o-wide">+6" W</button>',
          '  <button class="btn btn-tool" id="ins-o-flip">Flip Swing</button>',
          '  <button class="btn btn-dark" id="ins-o-del" style="color:#ff7b6b;">Delete</button>',
          "</div>"
        ].join("");
        const applyOpChange = (fn) => {
          if (o.kind === "opening") {
            const cur = Object.assign({ width_ft: o.width_ft, flipped: o.flipped, t: o.t }, mod.openingMods[o.id]);
            fn(cur);
            mod.openingMods[o.id] = cur;
          } else {
            const ao = mod.addedOpenings.find((x) => x.id === o.id);
            if (ao) fn(ao);
          }
          this.rebuildLedgerAndFootprint();
          this.renderInspector();
          this.render();
        };
        document.getElementById("ins-o-narrow").onclick = () => applyOpChange((c) => { c.width_ft = Math.max(1.5, c.width_ft - 0.5); });
        document.getElementById("ins-o-wide").onclick = () => applyOpChange((c) => { c.width_ft = Math.min(20.0, c.width_ft + 0.5); });
        document.getElementById("ins-o-flip").onclick = () => applyOpChange((c) => { c.flipped = !c.flipped; });
        document.getElementById("ins-o-del").onclick = () => {
          if (o.kind === "opening") mod.removedOpenings[o.id] = true;
          else mod.addedOpenings = mod.addedOpenings.filter((x) => x.id !== o.id);
          this.selection = null;
          this.rebuildLedgerAndFootprint();
          this.renderInspector();
          this.render();
        };
        return;
      }

      if (this.selection.kind === "note") {
        const n = mod.notes.find((x) => x.id === this.selection.id);
        if (!n) return;
        panel.innerHTML = [
          "<div><strong>Design Note Pin #" + n.num + "</strong></div>",
          '<input id="ins-note-txt" class="input-dark" value="' + n.text.replace(/"/g, "&quot;") + '" />',
          '<div class="btn-row-2">',
          '  <button class="btn btn-chip" id="ins-chip-porch">+ Extend Porch</button>',
          '  <button class="btn btn-chip" id="ins-chip-vault">+ Vault Ceiling</button>',
          "</div>",
          '<button class="btn btn-dark" id="ins-note-del" style="color:#ff7b6b;">Remove Note Pin</button>'
        ].join("");
        const inp = document.getElementById("ins-note-txt");
        inp.oninput = () => { n.text = inp.value; this.rebuildLedgerAndFootprint(); this.render(); };
        document.getElementById("ins-chip-porch").onclick = () => { n.text = "Extend covered porch +6'-0\" w/ cedar beam header"; inp.value = n.text; this.rebuildLedgerAndFootprint(); this.render(); };
        document.getElementById("ins-chip-vault").onclick = () => { n.text = "Vault great room ceiling w/ exposed Barnhaus steel trusses"; inp.value = n.text; this.rebuildLedgerAndFootprint(); this.render(); };
        document.getElementById("ins-note-del").onclick = () => {
          mod.notes = mod.notes.filter((x) => x.id !== n.id);
          this.selection = null;
          this.rebuildLedgerAndFootprint();
          this.renderInspector();
          this.render();
        };
      }
    },

    drawSingleComponent(ctx, c, isSel, mSign) {
      const [cx, cy] = this.planToScreen(c.loc[0], c.loc[1]);
      const cw = Math.max(4, c.width_ft * this.cam.scale);
      const cd = Math.max(4, c.depth_ft * this.cam.scale);
      const hw = cw * 0.5, hd = cd * 0.5;
      const baseRotScreen = ((-(c.render_rot_deg || 0) * Math.PI) / 180.0) * mSign;
      const screenRot = ((((c.rotDeltaDeg || 0) - (c.render_rot_deg || 0)) * Math.PI) / 180.0) * mSign;

      // Resolve local front-facing unit vector (lfx, lfy) inside the rotated component frame
      let lfx = 0, lfy = 1, hasFront = false;
      if (Array.isArray(c.front_dir) && c.front_dir.length === 2) {
        const fLen = Math.hypot(c.front_dir[0], c.front_dir[1]);
        if (fLen > 0.1) {
          const bsx = (c.front_dir[0] / fLen) * mSign;
          const bsy = -(c.front_dir[1] / fLen);
          const cb = Math.cos(-baseRotScreen), sb = Math.sin(-baseRotScreen);
          lfx = bsx * cb - bsy * sb;
          lfy = bsx * sb + bsy * cb;
          hasFront = true;
        }
      }
      // Snap local front face to nearest cardinal side of [-hw, hw] x [-hd, hd]:
      // inside faceRot sub-frame, BACK wall/counter edge is y = -ahd, FRONT room face is y = +ahd
      const swapAxes = hasFront ? (Math.abs(lfx) > Math.abs(lfy)) : (cw > cd);
      const faceRot = hasFront
        ? Math.round(Math.atan2(-lfx, lfy) / (Math.PI * 0.5)) * (Math.PI * 0.5)
        : (cw > cd ? Math.PI * 0.5 : 0);
      const aw = swapAxes ? cd : cw;
      const ad = swapAxes ? cw : cd;
      const ahw = aw * 0.5, ahd = ad * 0.5;
      const faceWidthFt = swapAxes ? c.depth_ft : c.width_ft;
      const drawUprightTag = (label, tx, ty, fontStr, fillCol) => {
        ctx.save();
        ctx.translate(tx, ty);
        const totAng = screenRot + faceRot;
        if (ad > aw * 1.38) {
          const vAng = totAng - Math.PI * 0.5;
          ctx.rotate(Math.cos(vAng) < -0.05 ? Math.PI * 0.5 : -Math.PI * 0.5);
        } else if (Math.cos(totAng) < -0.05) {
          ctx.rotate(Math.PI);
        }
        ctx.fillStyle = fillCol;
        ctx.font = fontStr;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(label, 0, 0);
        ctx.restore();
      };

      ctx.save();
      ctx.translate(cx, cy);
      if (screenRot !== 0) ctx.rotate(screenRot);
      if (c.overlay_upper) ctx.globalAlpha = 0.58;

      // Selection halo (Barnhaus warm gold)
      if (isSel) {
        ctx.save();
        ctx.strokeStyle = "#e8c468";
        ctx.fillStyle = "rgba(212, 175, 55, 0.18)";
        ctx.lineWidth = 3.2;
        ctx.fillRect(-hw - 3, -hd - 3, cw + 6, cd + 6);
        ctx.strokeRect(-hw - 3, -hd - 3, cw + 6, cd + 6);
        ctx.restore();
      }

      const kind = c.compKind;
      const sub = c.subtype;

      if (kind === "casework") {
        ctx.fillStyle = "#fef3c7";
        ctx.strokeStyle = c.modified ? "#ea580c" : "#b45309";
        if (c.is_upper_cab) {
          ctx.save();
          ctx.globalAlpha = (c.overlay_upper ? 0.58 : 1.0) * 0.46;
          ctx.fillRect(-hw, -hd, cw, cd);
          ctx.restore();
          ctx.setLineDash([5, 3]);
          ctx.lineWidth = 1.25;
          ctx.strokeRect(-hw, -hd, cw, cd);
          ctx.setLineDash([]);
        } else if (sub === "island") {
          ctx.save();
          ctx.globalAlpha = (c.overlay_upper ? 0.58 : 1.0) * 0.94;
          roundRectPath(ctx, -hw, -hd, cw, cd, 2.5);
          ctx.fill();
          ctx.restore();
          ctx.lineWidth = 2.2;
          roundRectPath(ctx, -hw, -hd, cw, cd, 2.5);
          ctx.stroke();
          if (cw > 16 && cd > 16) {
            ctx.strokeStyle = "rgba(180, 83, 9, 0.35)";
            ctx.lineWidth = 0.9;
            ctx.strokeRect(-hw + 3.5, -hd + 3.5, cw - 7, cd - 7);
          }
          if (this.cam.scale >= 5.2 && Math.max(cw, cd) >= 34 && Math.min(cw, cd) >= 15) {
            ctx.save();
            const vert = cd > cw * 1.25;
            if (vert) ctx.rotate(-Math.PI * 0.5);
            const spanD = vert ? cw : cd;
            ctx.fillStyle = "#78350f";
            ctx.font = "800 9.5px sans-serif";
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillText("ISLAND", 0, spanD >= 26 ? spanD * 0.27 : 0);
            ctx.restore();
          }
        } else {
          ctx.save();
          ctx.globalAlpha = (c.overlay_upper ? 0.58 : 1.0) * 0.88;
          ctx.fillRect(-hw, -hd, cw, cd);
          ctx.restore();
          ctx.lineWidth = 1.3;
          ctx.strokeRect(-hw, -hd, cw, cd);
          if (sub === "tall_cabinet" && cw > 10 && cd > 10) {
            ctx.beginPath();
            ctx.strokeStyle = "rgba(180, 83, 9, 0.45)";
            ctx.lineWidth = 0.85;
            ctx.moveTo(-hw, -hd);
            ctx.lineTo(hw, hd);
            ctx.stroke();
          }
        }
      } else if (kind === "plumbing") {
        const strokeCol = c.modified ? "#ea580c" : "#0e7490";
        ctx.fillStyle = "#ecfeff";
        ctx.strokeStyle = strokeCol;

        if (sub === "toilet") {
          // Orient tank against BACK wall edge (-thd) and oval porcelain bowl toward front_dir (+thd)
          ctx.save();
          if (faceRot !== 0) ctx.rotate(faceRot);
          const tw = aw, td = ad;
          const thw = ahw, thd = ahd;
          const tankH = Math.max(3, td * 0.28);
          // Tank flush against back wall
          roundRectPath(ctx, -thw * 0.86, -thd, tw * 0.86, tankH, 1.8);
          ctx.fill();
          ctx.lineWidth = 1.25;
          ctx.stroke();
          // Oval Bowl pointing toward front_dir
          const bowlCy = -thd + tankH + (td - tankH) * 0.5;
          const bowlRx = Math.max(2.2, tw * 0.37);
          const bowlRy = Math.max(2.5, (td - tankH) * 0.46);
          ctx.beginPath();
          ctx.ellipse(0, bowlCy, bowlRx, bowlRy, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          if (bowlRx > 4.5) {
            ctx.beginPath();
            ctx.strokeStyle = "rgba(14, 116, 144, 0.45)";
            ctx.lineWidth = 0.8;
            ctx.ellipse(0, bowlCy + 0.5, bowlRx * 0.65, bowlRy * 0.68, 0, 0, Math.PI * 2);
            ctx.stroke();
          }
          ctx.restore();
        } else if (sub === "shower") {
          ctx.save();
          ctx.globalAlpha = (c.overlay_upper ? 0.58 : 1.0) * 0.9;
          ctx.fillRect(-hw, -hd, cw, cd);
          ctx.restore();
          ctx.lineWidth = 1.35;
          ctx.strokeRect(-hw, -hd, cw, cd);
          // Diagonal X drain slope lines + drain circle
          ctx.beginPath();
          ctx.strokeStyle = "rgba(14, 116, 144, 0.55)";
          ctx.lineWidth = 0.9;
          ctx.moveTo(-hw + 2, -hd + 2); ctx.lineTo(hw - 2, hd - 2);
          ctx.moveTo(hw - 2, -hd + 2); ctx.lineTo(-hw + 2, hd - 2);
          ctx.stroke();
          ctx.beginPath();
          ctx.fillStyle = "#ecfeff";
          ctx.strokeStyle = strokeCol;
          ctx.lineWidth = 1.1;
          ctx.arc(0, 0, Math.max(1.8, Math.min(cw, cd) * 0.08), 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        } else if (sub === "tub") {
          roundRectPath(ctx, -hw, -hd, cw, cd, 2.5);
          ctx.fill();
          ctx.lineWidth = 1.4;
          ctx.stroke();
          const pad = Math.min(4.5, Math.min(cw, cd) * 0.16);
          if (cw - pad * 2 > 4 && cd - pad * 2 > 4) {
            roundRectPath(ctx, -hw + pad, -hd + pad, cw - pad * 2, cd - pad * 2, Math.min(cw, cd) * 0.28);
            ctx.strokeStyle = "rgba(14, 116, 144, 0.72)";
            ctx.lineWidth = 1.05;
            ctx.stroke();
            ctx.beginPath();
            ctx.arc(0, 0, 1.8, 0, Math.PI * 2);
            ctx.stroke();
          }
        } else {
          // Sink / lavatory / general fixture: outer rim + faucet deck on back edge + inner basin + drain
          ctx.save();
          if (hasFront && faceRot !== 0) ctx.rotate(faceRot);
          const sw = hasFront ? aw : cw, sd = hasFront ? ad : cd;
          const shw = sw * 0.5, shd = sd * 0.5;
          roundRectPath(ctx, -shw, -shd, sw, sd, Math.min(3.5, Math.min(sw, sd) * 0.25));
          ctx.fill();
          ctx.lineWidth = 1.3;
          ctx.stroke();
          const pad = Math.min(2.8, Math.min(sw, sd) * 0.19);
          const deckOff = (hasFront && sd >= 9) ? Math.min(2.0, sd * 0.08) : 0;
          if (sw - pad * 2 > 3 && sd - pad * 2 - deckOff > 3) {
            const bcy = deckOff * 0.5;
            ctx.beginPath();
            ctx.ellipse(0, bcy, (sw - pad * 2) * 0.46, (sd - pad * 2 - deckOff) * 0.44, 0, 0, Math.PI * 2);
            ctx.strokeStyle = "rgba(14, 116, 144, 0.72)";
            ctx.lineWidth = 0.95;
            ctx.stroke();
            ctx.beginPath();
            ctx.fillStyle = strokeCol;
            ctx.arc(0, bcy, 1.2, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
        }
      } else if (kind === "fireplace") {
        const strokeCol = c.modified ? "#ea580c" : "#be123c";
        ctx.fillStyle = "#fff1f2";
        ctx.strokeStyle = strokeCol;
        ctx.lineWidth = 1.8;
        roundRectPath(ctx, -hw, -hd, cw, cd, 2);
        ctx.fill();
        ctx.stroke();
        if (cw > 12 && cd > 12) {
          ctx.strokeStyle = "rgba(190, 18, 60, 0.48)";
          ctx.lineWidth = 1.0;
          ctx.strokeRect(-hw + 3, -hd + 3, cw - 6, cd - 6);
        }
        if (Math.min(cw, cd) >= 11) {
          ctx.fillStyle = "#9f1239";
          ctx.font = "800 9px sans-serif";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText("FP", 0, 0);
        }
      } else if (kind === "appliance") {
        const strokeCol = c.modified ? "#ea580c" : "#334155";
        ctx.save();
        if (faceRot !== 0) ctx.rotate(faceRot);
        ctx.fillStyle = "#f1f5f9";
        ctx.strokeStyle = strokeCol;
        ctx.lineWidth = 1.45;

        if (sub === "hood") {
          // Overhead range hood: subtle dashed canopy outline so range burners underneath stay razor-sharp
          ctx.save();
          ctx.globalAlpha = (c.overlay_upper ? 0.58 : 1.0) * 0.12;
          ctx.fillRect(-ahw, -ahd, aw, ad);
          ctx.restore();
          ctx.save();
          ctx.strokeStyle = c.modified ? "#ea580c" : "rgba(51, 65, 85, 0.55)";
          ctx.lineWidth = 1.05;
          ctx.setLineDash([4, 2.5]);
          ctx.strokeRect(-ahw, -ahd, aw, ad);
          ctx.restore();
        } else if (sub === "dishwasher") {
          // Under-counter appliance bay: subtle fill, dashed enclosure + crisp front door & pull handle on front_dir (+ahd)
          ctx.save();
          ctx.globalAlpha = (c.overlay_upper ? 0.58 : 1.0) * 0.76;
          roundRectPath(ctx, -ahw, -ahd, aw, ad, 1.5);
          ctx.fill();
          ctx.restore();
          ctx.save();
          ctx.setLineDash([3.5, 2.2]);
          ctx.lineWidth = 1.25;
          ctx.strokeRect(-ahw, -ahd, aw, ad);
          ctx.restore();
          // Solid front door panel + pull bar along +ahd
          ctx.beginPath();
          ctx.lineWidth = 1.8;
          ctx.moveTo(-ahw + 0.8, ahd);
          ctx.lineTo(ahw - 0.8, ahd);
          ctx.stroke();
          if (aw >= 10 && ad >= 9) {
            const hSpan = Math.min(aw * 0.48, 10);
            ctx.beginPath();
            ctx.lineWidth = 1.15;
            ctx.moveTo(-hSpan * 0.5, ahd + 1.6);
            ctx.lineTo(hSpan * 0.5, ahd + 1.6);
            ctx.stroke();
          }
          if (Math.max(aw, ad) >= 12 && Math.min(aw, ad) >= 9) {
            drawUprightTag("DW", 0, -0.5, "800 8px sans-serif", "#1e293b");
          }
        } else if (sub === "refrigerator") {
          // Architectural refrigerator cabinet + double-line front door panel & handle tick on front_dir (+ahd)
          roundRectPath(ctx, -ahw, -ahd, aw, ad, 1.8);
          ctx.fill();
          ctx.stroke();
          const doorT = Math.max(2.2, Math.min(4.2, ad * 0.16));
          if (ad >= 9) {
            ctx.beginPath();
            ctx.lineWidth = 1.1;
            ctx.moveTo(-ahw + 1.0, ahd - doorT);
            ctx.lineTo(ahw - 1.0, ahd - doorT);
            if (faceWidthFt >= 2.7 && aw >= 16) {
              // French-door center split + dual handle ticks
              ctx.moveTo(0, ahd - doorT);
              ctx.lineTo(0, ahd);
              ctx.moveTo(-2.2, ahd + 1.3);
              ctx.lineTo(-2.2, ahd - 0.4);
              ctx.moveTo(2.2, ahd + 1.3);
              ctx.lineTo(2.2, ahd - 0.4);
            } else if (aw >= 9) {
              // Single door handle tick
              ctx.moveTo(ahw * 0.55, ahd + 1.3);
              ctx.lineTo(ahw * 0.55, ahd - 0.4);
            }
            ctx.stroke();
          }
          if (Math.max(aw, ad) >= 13 && Math.min(aw, ad) >= 9) {
            drawUprightTag("REF", 0, -doorT * 0.35, "800 8.5px sans-serif", "#1e293b");
          }
        } else if (sub === "range") {
          // Range body + front control-knob strip on front_dir (+ahd) + 4 or 6 burner grates
          roundRectPath(ctx, -ahw, -ahd, aw, ad, 1.8);
          ctx.fill();
          ctx.stroke();
          const panelH = ad >= 10 ? Math.max(2.2, Math.min(3.8, ad * 0.15)) : 0;
          if (panelH > 0) {
            ctx.beginPath();
            ctx.lineWidth = 1.0;
            ctx.moveTo(-ahw + 1.0, ahd - panelH);
            ctx.lineTo(ahw - 1.0, ahd - panelH);
            ctx.stroke();
          }
          const cols = faceWidthFt >= 3.8 ? 3 : 2;
          const cookTopH = ad - panelH;
          const cookCy = -ahd + cookTopH * 0.5;
          const rB = Math.max(1.5, Math.min(aw / (cols * 2.55), cookTopH * 0.21));
          const oy = cookTopH * 0.24;
          ctx.strokeStyle = strokeCol;
          ctx.lineWidth = 1.05;
          for (let ci = 0; ci < cols; ci++) {
            const bx = -ahw + (aw * (ci + 0.5)) / cols;
            for (const by of [cookCy - oy, cookCy + oy]) {
              ctx.beginPath();
              ctx.arc(bx, by, rB, 0, Math.PI * 2);
              ctx.stroke();
            }
          }
        } else if (sub === "washer_dryer") {
          // Laundry cabinet + front control/door strip on front_dir (+ahd) + subtle drum circle + W/D tag
          roundRectPath(ctx, -ahw, -ahd, aw, ad, 1.8);
          ctx.fill();
          ctx.stroke();
          const doorT = ad >= 10 ? Math.max(2.0, Math.min(3.4, ad * 0.14)) : 0;
          if (doorT > 0) {
            ctx.beginPath();
            ctx.lineWidth = 1.0;
            ctx.moveTo(-ahw + 1.0, ahd - doorT);
            ctx.lineTo(ahw - 1.0, ahd - doorT);
            ctx.stroke();
          }
          if (Math.min(aw, ad) >= 13) {
            ctx.beginPath();
            ctx.strokeStyle = "rgba(51, 65, 85, 0.28)";
            ctx.lineWidth = 0.9;
            ctx.arc(0, -doorT * 0.35, Math.min(aw, ad - doorT) * 0.32, 0, Math.PI * 2);
            ctx.stroke();
          }
          if (Math.max(aw, ad) >= 13 && Math.min(aw, ad) >= 9) {
            drawUprightTag("W/D", 0, -doorT * 0.35, "800 8px sans-serif", "#1e293b");
          }
        } else {
          roundRectPath(ctx, -ahw, -ahd, aw, ad, 1.8);
          ctx.fill();
          ctx.stroke();
          const tag = sub === "microwave" ? "MW" : "APP";
          if (Math.max(aw, ad) >= 13 && Math.min(aw, ad) >= 9) {
            drawUprightTag(tag, 0, 0, "800 8px sans-serif", "#1e293b");
          }
        }
        ctx.restore();
      } else if (kind === "stair") {
        const strokeCol = c.modified ? "#ea580c" : "#5b21b6";
        ctx.fillStyle = "#ede9fe";
        ctx.strokeStyle = strokeCol;
        ctx.lineWidth = 1.5;
        ctx.fillRect(-hw, -hd, cw, cd);
        ctx.strokeRect(-hw, -hd, cw, cd);

        // Parallel stair treads + travel arrow along the run
        ctx.strokeStyle = "rgba(91, 33, 182, 0.65)";
        ctx.lineWidth = 0.95;
        if (cw >= cd) {
          const steps = Math.max(4, Math.min(18, Math.floor(cw / Math.max(4.5, 0.85 * this.cam.scale))));
          for (let i = 1; i < steps; i++) {
            const tx = -hw + (cw * i) / steps;
            ctx.beginPath(); ctx.moveTo(tx, -hd); ctx.lineTo(tx, hd); ctx.stroke();
          }
          if (cw > 18) {
            const dir = c.stair_arrival_upper ? -1 : 1;
            ctx.beginPath();
            ctx.strokeStyle = strokeCol;
            ctx.lineWidth = 1.3;
            ctx.moveTo(-dir * hw * 0.65, 0); ctx.lineTo(dir * hw * 0.65, 0);
            ctx.moveTo(dir * hw * 0.65 - dir * 4, -3.5); ctx.lineTo(dir * hw * 0.65, 0); ctx.lineTo(dir * hw * 0.65 - dir * 4, 3.5);
            ctx.stroke();
          }
        } else {
          const steps = Math.max(4, Math.min(18, Math.floor(cd / Math.max(4.5, 0.85 * this.cam.scale))));
          for (let i = 1; i < steps; i++) {
            const ty = -hd + (cd * i) / steps;
            ctx.beginPath(); ctx.moveTo(-hw, ty); ctx.lineTo(hw, ty); ctx.stroke();
          }
          if (cd > 18) {
            const dir = c.stair_arrival_upper ? 1 : -1;
            ctx.beginPath();
            ctx.strokeStyle = strokeCol;
            ctx.lineWidth = 1.3;
            ctx.moveTo(0, -dir * hd * 0.65); ctx.lineTo(0, dir * hd * 0.65);
            ctx.moveTo(-3.5, dir * hd * 0.65 - dir * 4); ctx.lineTo(0, dir * hd * 0.65); ctx.lineTo(3.5, dir * hd * 0.65 - dir * 4);
            ctx.stroke();
          }
        }
        if (this.cam.scale >= 4.5 && Math.max(cw, cd) >= 24 && Math.min(cw, cd) >= 12) {
          ctx.save();
          ctx.fillStyle = "rgba(237, 233, 254, 0.92)";
          roundRectPath(ctx, -9, -6, 18, 12, 3);
          ctx.fill();
          ctx.restore();
          drawUprightTag(c.stair_arrival_upper ? "DN" : "UP", 0, 0, "800 8.5px sans-serif", "#4c1d95");
        }
      } else if (kind === "column") {
        const s = Math.max(5, Math.min(cw, cd));
        const hs = s * 0.5;
        ctx.fillStyle = "#334155";
        ctx.strokeStyle = c.modified ? "#ffbe5c" : "#cbd5e1";
        ctx.lineWidth = 1.15;
        ctx.fillRect(-hs, -hs, s, s);
        ctx.strokeRect(-hs, -hs, s, s);
        if (s >= 7) {
          ctx.beginPath();
          ctx.strokeStyle = "rgba(15, 23, 42, 0.7)";
          ctx.lineWidth = 0.8;
          ctx.moveTo(-hs, -hs); ctx.lineTo(hs, hs);
          ctx.moveTo(hs, -hs); ctx.lineTo(-hs, hs);
          ctx.stroke();
        }
      }

      ctx.restore();
    },

    render() {
      if (!this.cvs || !this.plan) return;
      const dpr = window.devicePixelRatio || 1;
      const w = this.cvs.width / dpr, h = this.cvs.height / dpr;
      const ctx = this.ctx;
      const S = Studio();
      const mSign = S.placement.mirrorX ? -1 : 1;
      ctx.save();
      ctx.scale(dpr, dpr);

      // Barnhaus Obsidian Charcoal Architectural Sheet Background (#0c0c0c)
      ctx.fillStyle = "#0c0c0c";
      ctx.fillRect(0, 0, w, h);

      // 1-ft (#141414) & 5-ft Warm Gold-Tinted Engineering Grid
      const px5 = 5 * this.cam.scale;
      const [ox, oy] = this.planToScreen(0, 0);
      if (this.cam.scale >= 7) {
        ctx.strokeStyle = "#141414";
        ctx.lineWidth = 1;
        const px1 = this.cam.scale;
        for (let x = ((ox % px1) + px1) % px1; x < w; x += px1) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
        for (let y = ((oy % px1) + px1) % px1; y < h; y += px1) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
      }
      if (px5 >= 12) {
        ctx.strokeStyle = "rgba(212, 175, 55, 0.085)";
        ctx.lineWidth = 1;
        for (let x = ((ox % px5) + px5) % px5; x < w; x += px5) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
        for (let y = ((oy % px5) + px5) % px5; y < h; y += px5) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
      }

      const geom = this.getComputedLevelGeometry(this.activeLevel);
      const activeIsUpper = this.isUpperFloorName(this.activeLevel);

      // 0. Upper-Level Architectural Reference: Lower-Floor Exterior Envelope / Roof Below + Clerestory Voids
      if (activeIsUpper && geom.underlayWalls && geom.underlayWalls.length) {
        ctx.save();
        ctx.strokeStyle = "rgba(148, 163, 184, 0.24)";
        ctx.lineWidth = Math.max(1.3, 0.24 * this.cam.scale);
        ctx.setLineDash([6, 4]);
        for (const uw of geom.underlayWalls) {
          const a = this.planToScreen(uw.p1[0], uw.p1[1]);
          const b = this.planToScreen(uw.p2[0], uw.p2[1]);
          ctx.beginPath();
          ctx.moveTo(a[0], a[1]);
          ctx.lineTo(b[0], b[1]);
          ctx.stroke();
        }
        ctx.restore();
      }

      if (activeIsUpper && geom.clerestoryVoids && geom.clerestoryVoids.length) {
        ctx.save();
        for (const cv of geom.clerestoryVoids) {
          const pNW = this.planToScreen(cv.minX, cv.maxY);
          const pNE = this.planToScreen(cv.maxX, cv.maxY);
          const pSE = this.planToScreen(cv.maxX, cv.minY);
          const pSW = this.planToScreen(cv.minX, cv.minY);
          ctx.strokeStyle = "rgba(148, 163, 184, 0.14)";
          ctx.lineWidth = 1.1;
          ctx.setLineDash([6, 5]);
          ctx.beginPath();
          ctx.moveTo(pNW[0], pNW[1]); ctx.lineTo(pSE[0], pSE[1]);
          ctx.moveTo(pNE[0], pNE[1]); ctx.lineTo(pSW[0], pSW[1]);
          ctx.stroke();
          ctx.setLineDash([]);
          if (this.cam.scale >= 3.8) {
            const [vx, vy] = this.planToScreen(cv.cx, cv.cy);
            ctx.fillStyle = "rgba(12, 12, 12, 0.88)";
            roundRectPath(ctx, vx - 62, vy - 14, 124, 28, 5);
            ctx.fill();
            ctx.font = "700 9.5px sans-serif";
            ctx.textAlign = "center";
            ctx.fillStyle = "rgba(236, 229, 213, 0.76)";
            ctx.fillText("OPEN TO BELOW", vx, vy - 2);
            ctx.font = "600 8.5px sans-serif";
            ctx.fillStyle = "rgba(212, 175, 55, 0.72)";
            ctx.fillText("Vaulted Clerestory", vx, vy + 9);
          }
        }
        ctx.restore();
      }

      // 1. Upper Subfloor Slabs & Room / Zone Polygons (fills first so fixtures sit on room floors)
      if (this.showRooms) {
        if (activeIsUpper && geom.floors && geom.floors.length) {
          for (const f of geom.floors) {
            const fPoly = (Array.isArray(f.polygon) && f.polygon.length >= 3) ? f.polygon : (f.bbox_poly || []);
            if (fPoly.length < 3) continue;
            ctx.beginPath();
            fPoly.forEach(([x, y], idx) => {
              const [sx, sy] = this.planToScreen(x, y);
              if (idx === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
            });
            ctx.closePath();
            const isDeck = /deck|patio|balcony|porch/i.test(String(f.type_name || ""));
            ctx.fillStyle = isDeck ? "rgba(217, 155, 67, 0.13)" : "rgba(243, 213, 155, 0.08)";
            ctx.fill();
          }
        }

        for (const r of geom.rooms) {
          const poly = r.polygon || [];
          if (poly.length < 3) continue;
          ctx.beginPath();
          poly.forEach(([x, y], idx) => {
            const [sx, sy] = this.planToScreen(x, y);
            if (idx === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
          });
          ctx.closePath();
          const zn = (r.zone || "living").toLowerCase();
          ctx.fillStyle = zn === "garage" ? "rgba(91,124,153,0.19)" : (zn === "porch" ? "rgba(217,155,67,0.13)" : (activeIsUpper && geom.floors && geom.floors.length ? "rgba(243,213,155,0.06)" : "rgba(243,213,155,0.09)"));
          ctx.fill();
          // Show dashed attic knee-wall headroom boundary when an upper room insets inside a wider upper floor deck
          if (activeIsUpper && geom.floors && geom.floors.length) {
            ctx.save();
            ctx.strokeStyle = "rgba(245, 180, 88, 0.28)";
            ctx.lineWidth = 1.05;
            ctx.setLineDash([4, 4]);
            ctx.stroke();
            ctx.restore();
          }
        }
      }

      // 2. Interior Fixtures, Casework, Islands, Appliances, Stairs & Columns
      if (this.showComponents && geom.components.length) {
        // Draw dashed stock ghost for moved/rotated fixtures when Ghost Stock is active
        if (this.showGhost) {
          ctx.save();
          ctx.strokeStyle = "rgba(212, 175, 55, 0.36)";
          ctx.lineWidth = 1.2;
          ctx.setLineDash([4, 3]);
          for (const c of geom.components) {
            if (!c.modified) continue;
            const [bcx, bcy] = this.planToScreen(c.base_loc[0], c.base_loc[1]);
            const bcw = Math.max(4, c.width_ft * this.cam.scale);
            const bcd = Math.max(4, c.depth_ft * this.cam.scale);
            const gRot = ((-(c.render_rot_deg || 0) * Math.PI) / 180.0) * mSign;
            ctx.save();
            ctx.translate(bcx, bcy);
            if (gRot !== 0) ctx.rotate(gRot);
            ctx.strokeRect(-bcw * 0.5, -bcd * 0.5, bcw, bcd);
            ctx.restore();
          }
          ctx.restore();
        }

        for (const c of geom.components) {
          const isSel = Boolean(this.selection && this.selection.kind === "component" && String(this.selection.id) === String(c.id));
          this.drawSingleComponent(ctx, c, isSel, mSign);
        }
      }

      // 3. Ghosted Original Stock Wall Baseline Underlay
      if (this.showGhost) {
        ctx.save();
        ctx.strokeStyle = "rgba(212, 175, 55, 0.34)";
        ctx.lineWidth = Math.max(1.4, 0.35 * this.cam.scale);
        ctx.setLineDash([6, 4]);
        for (const wObj of geom.walls) {
          if (wObj.kind !== "wall") continue;
          const a = this.planToScreen(wObj.base_p1[0], wObj.base_p1[1]);
          const b = this.planToScreen(wObj.base_p2[0], wObj.base_p2[1]);
          ctx.beginPath();
          ctx.moveTo(a[0], a[1]);
          ctx.lineTo(b[0], b[1]);
          ctx.stroke();
        }
        ctx.restore();
      }

      // 4. Editable Architectural Walls
      for (const wObj of geom.walls) {
        const isSel = this.selection && (this.selection.kind === "wall" || this.selection.kind === "added_wall") && String(this.selection.id) === String(wObj.id);
        const a = this.planToScreen(wObj.p1[0], wObj.p1[1]);
        const b = this.planToScreen(wObj.p2[0], wObj.p2[1]);
        const pxThick = Math.max(wObj.is_exterior ? 4.5 : 3.0, wObj.thickness_ft * this.cam.scale);

        ctx.lineCap = "square";
        if (isSel) {
          ctx.strokeStyle = "rgba(212, 175, 55, 0.34)";
          ctx.lineWidth = pxThick + 7;
          ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
        }
        ctx.strokeStyle = wObj.modified ? "#d4af37" : (wObj.is_exterior ? "#eee6d4" : "#8f9299");
        if (isSel) ctx.strokeStyle = "#e8c468";
        ctx.lineWidth = pxThick;
        ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();

        // Modified unselected wall delta callout tag (selected wall gets gold live length pill overlay)
        if (wObj.modified && !isSel && this.cam.scale >= 4) {
          const mx = 0.5 * (a[0] + b[0]), my = 0.5 * (a[1] + b[1]);
          const len = Math.hypot(wObj.p2[0] - wObj.p1[0], wObj.p2[1] - wObj.p1[1]);
          let lbl = S.math.formatFtIn(len);
          if (Math.abs(wObj.end_delta_ft || 0) >= 0.05) {
            lbl += " (" + (wObj.end_delta_ft >= 0 ? "+" : "-") + S.math.formatFtIn(Math.abs(wObj.end_delta_ft)) + ")";
          } else if (wObj.offset_ft) {
            lbl = "Δ " + (wObj.offset_ft > 0 ? "+" : "") + S.math.formatFtIn(wObj.offset_ft);
          }
          ctx.font = "700 10px sans-serif";
          const tw = Math.ceil(ctx.measureText(lbl).width) + 12;
          ctx.fillStyle = "rgba(12, 12, 12, 0.9)";
          roundRectPath(ctx, mx - tw * 0.5, my - 19, tw, 16, 4);
          ctx.fill();
          ctx.fillStyle = "#e8c468";
          ctx.textAlign = "center";
          ctx.fillText(lbl, mx, my - 8);
        }
      }

      // 5. Doors, Sliders, Windows & Overhead Garage Bays
      for (const o of geom.openings) {
        const isSel = this.selection && (this.selection.kind === "opening" || this.selection.kind === "added_opening") && String(this.selection.id) === String(o.id);
        const [cx, cy] = this.planToScreen(o.loc[0], o.loc[1]);
        const halfPx = Math.max(5, 0.5 * o.width_ft * this.cam.scale);
        const screenAng = Math.atan2(-(Math.sin(o.angle)), Math.cos(o.angle) * mSign);

        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(screenAng);

        // Clear wall cut matching Barnhaus obsidian canvas (#0c0c0c)
        ctx.strokeStyle = "#0c0c0c";
        ctx.lineWidth = Math.max(7, 0.72 * this.cam.scale);
        ctx.beginPath(); ctx.moveTo(-halfPx, 0); ctx.lineTo(halfPx, 0); ctx.stroke();

        const col = isSel ? "#e8c468" : (o.modified ? "#d4af37" : (o.subKind === "window" ? "#7cc8f8" : "#e8c468"));
        ctx.strokeStyle = col;
        ctx.lineWidth = isSel ? 2.2 : 1.5;

        if (o.subKind === "window") {
          ctx.strokeRect(-halfPx, -2.5, halfPx * 2, 5);
          ctx.beginPath(); ctx.moveTo(-halfPx, 0); ctx.lineTo(halfPx, 0); ctx.stroke();
        } else if (o.subKind === "garage") {
          ctx.setLineDash([4, 2]);
          ctx.strokeRect(-halfPx, -3.5, halfPx * 2, 7);
          ctx.setLineDash([]);
        } else if (o.subKind === "slider") {
          ctx.beginPath();
          ctx.moveTo(-halfPx, -2); ctx.lineTo(2, -2);
          ctx.moveTo(-2, 2); ctx.lineTo(halfPx, 2);
          ctx.stroke();
        } else {
          // Hinged door leaf + 90-deg swing arc
          const swingDir = o.flipped ? -1 : 1;
          const r = halfPx * 2;
          ctx.beginPath();
          ctx.moveTo(-halfPx, 0);
          ctx.lineTo(-halfPx, swingDir * r * 0.82);
          ctx.stroke();
          ctx.beginPath();
          ctx.lineWidth = 1.0;
          ctx.arc(-halfPx, 0, r * 0.82, 0, swingDir * Math.PI * 0.5, swingDir < 0);
          ctx.stroke();
        }
        ctx.restore();
      }

      // 6. Room Name & SF Labels (drawn with crisp halo above fixtures so room titles stay legible)
      if (this.showRooms) {
        ctx.save();
        ctx.lineJoin = "round";
        for (const r of geom.rooms) {
          if (r.center && this.cam.scale > 4.2 && (r.area_sf || 0) > 35) {
            const lblPt = activeIsUpper ? bestRoomLabelPoint(r, geom.components) : r.center;
            const [cx, cy] = this.planToScreen(lblPt[0], lblPt[1]);
            const rawName = String(r.name || "Room").trim();
            const dispName = (activeIsUpper && /^room$/i.test(rawName)) ? "Upper Bonus / Loft" : rawName;
            ctx.font = "700 10.5px sans-serif";
            ctx.textAlign = "center";
            ctx.strokeStyle = "rgba(12, 12, 12, 0.9)";
            ctx.lineWidth = 3.2;
            ctx.strokeText(dispName, cx, cy - 2);
            ctx.fillStyle = "rgba(245, 242, 235, 0.95)";
            ctx.fillText(dispName, cx, cy - 2);

            const sfTxt = Math.round(r.area_sf) + " SF";
            ctx.font = "600 9.5px sans-serif";
            ctx.strokeText(sfTxt, cx, cy + 10);
            ctx.fillStyle = "#e8c468";
            ctx.fillText(sfTxt, cx, cy + 10);
          }
        }
        ctx.restore();
      }

      // 6b. Selected Wall Endpoint Stretch/Compress Grips & Live Length Pill (in Select mode)
      if (this.tool === "select" && this.selection && (this.selection.kind === "wall" || this.selection.kind === "added_wall")) {
        const selWall = geom.walls.find((x) => String(x.id) === String(this.selection.id));
        if (selWall) {
          const a = this.planToScreen(selWall.p1[0], selWall.p1[1]);
          const b = this.planToScreen(selWall.p2[0], selWall.p2[1]);
          const isTouchUi = Boolean(S.isMobileViewport && S.isMobileViewport());
          const baseGripR = isTouchUi ? 10 : 7.5;

          // Magnetic T-snap indicator ring while dragging
          if (this.dragState && this.dragState.mode === "wall_end" && this.dragState.snapPt) {
            const [tx, ty] = this.planToScreen(this.dragState.snapPt[0], this.dragState.snapPt[1]);
            ctx.save();
            ctx.beginPath();
            ctx.arc(tx, ty, baseGripR + 6, 0, Math.PI * 2);
            ctx.strokeStyle = "#e8c468";
            ctx.lineWidth = 1.6;
            ctx.setLineDash([3, 2.5]);
            ctx.stroke();
            ctx.restore();
          }

          // Two crisp circular gold endpoint handles at p1 and p2 (7.5px desktop / 10px touch, dark stroke + inner dot)
          for (const [endKey, sc] of [["p1", a], ["p2", b]]) {
            const isActiveEnd = Boolean(this.dragState && this.dragState.mode === "wall_end" && this.dragState.end === endKey);
            const r = isActiveEnd ? baseGripR + 1.4 : baseGripR;
            ctx.save();
            ctx.beginPath();
            ctx.arc(sc[0], sc[1], r + 3.5, 0, Math.PI * 2);
            ctx.fillStyle = isActiveEnd ? "rgba(232, 196, 104, 0.36)" : "rgba(212, 175, 55, 0.24)";
            ctx.fill();

            ctx.beginPath();
            ctx.arc(sc[0], sc[1], r, 0, Math.PI * 2);
            ctx.fillStyle = isActiveEnd ? "#e8c468" : "#d4af37";
            ctx.fill();
            ctx.lineWidth = 2.2;
            ctx.strokeStyle = "#0c0c0c";
            ctx.stroke();

            ctx.beginPath();
            ctx.arc(sc[0], sc[1], isTouchUi ? 3.1 : 2.5, 0, Math.PI * 2);
            ctx.fillStyle = "#0c0c0c";
            ctx.fill();
            ctx.restore();
          }

          // Live length pill (ft'-in") alongside selected wall midpoint
          const mx = 0.5 * (a[0] + b[0]), my = 0.5 * (a[1] + b[1]);
          const sdx = b[0] - a[0], sdy = b[1] - a[1];
          const sLen = Math.hypot(sdx, sdy) || 1;
          let snx = -sdy / sLen, sny = sdx / sLen;
          if (sny > 0.15) { snx = -snx; sny = -sny; }
          const px = mx + snx * 20;
          const py = my + sny * 20;
          const lenFt = Math.hypot(selWall.p2[0] - selWall.p1[0], selWall.p2[1] - selWall.p1[1]);
          let pillTxt = S.math.formatFtIn(lenFt);
          if (Math.abs(selWall.end_delta_ft || 0) >= 0.05) {
            pillTxt += " (" + (selWall.end_delta_ft >= 0 ? "+" : "-") + S.math.formatFtIn(Math.abs(selWall.end_delta_ft)) + ")";
          } else if (Math.abs(selWall.offset_ft || 0) >= 0.05) {
            pillTxt += " · Δ " + (selWall.offset_ft > 0 ? "+" : "") + S.math.formatFtIn(selWall.offset_ft);
          }
          ctx.save();
          ctx.font = "700 11px sans-serif";
          const pillW = Math.max(54, Math.ceil(ctx.measureText(pillTxt).width) + 16);
          const pillH = 20;
          let drawPx = px;
          let drawPy = py;
          if (drawPx - pillW * 0.5 < 10 || drawPx + pillW * 0.5 > w - 10) {
            drawPx = mx - snx * 24;
          }
          drawPx = Math.max(pillW * 0.5 + 10, Math.min(w - pillW * 0.5 - 10, drawPx));
          drawPy = Math.max(pillH * 0.5 + 10, Math.min(h - pillH * 0.5 - 10, drawPy));
          ctx.fillStyle = "rgba(12, 12, 12, 0.94)";
          roundRectPath(ctx, drawPx - pillW * 0.5, drawPy - pillH * 0.5, pillW, pillH, 5);
          ctx.fill();
          ctx.lineWidth = 1.25;
          ctx.strokeStyle = "#d4af37";
          ctx.stroke();
          ctx.fillStyle = "#e8c468";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(pillTxt, drawPx, drawPy + 0.5);
          ctx.restore();
        }
      }

      // 7. Draft Interior Partition Preview
      if (this.tool === "add_wall" && this.wallDraftStart && this.hoverPlanPt) {
        const endPt = this.snapPlanPoint(this.hoverPlanPt[0], this.hoverPlanPt[1], this.wallDraftStart);
        const a = this.planToScreen(this.wallDraftStart[0], this.wallDraftStart[1]);
        const b = this.planToScreen(endPt[0], endPt[1]);
        ctx.strokeStyle = "#d4af37";
        ctx.lineWidth = Math.max(3, 0.38 * this.cam.scale);
        ctx.setLineDash([5, 3]);
        ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
        ctx.setLineDash([]);
        const len = Math.hypot(endPt[0] - this.wallDraftStart[0], endPt[1] - this.wallDraftStart[1]);
        ctx.fillStyle = "#e8c468";
        ctx.font = "700 11px sans-serif";
        ctx.fillText(S.math.formatFtIn(len), 0.5 * (a[0] + b[0]) + 8, 0.5 * (a[1] + b[1]) - 8);
      }

      // 8. Design Note Callout Pins
      for (const n of geom.notes) {
        const isSel = this.selection && this.selection.id === n.id;
        const [sx, sy] = this.planToScreen(n.pos[0], n.pos[1]);
        ctx.beginPath();
        ctx.arc(sx, sy, isSel ? 11 : 9.5, 0, Math.PI * 2);
        ctx.fillStyle = isSel ? "#e8c468" : "#d4af37";
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = "#0c0c0c";
        ctx.stroke();
        ctx.fillStyle = "#0c0c0c";
        ctx.font = "800 10.5px sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(String(n.num), sx, sy);
        ctx.textBaseline = "alphabetic";
      }

      ctx.restore();
    },
  };

  window.Customizer2D = Customizer2D;
  window.BarnhausCustomizer2D = Customizer2D;
})();
