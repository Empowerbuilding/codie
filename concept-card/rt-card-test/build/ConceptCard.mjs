import { Fragment, jsx, jsxs } from "react/jsx-runtime";
import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import { runFloorplanCutout, defaultParams } from "file:///home/node/.openclaw/workspace/repos/render-tool/src/lib/floorplanCutout.js";
import { computeLayout, computeSpacing, defaultPlanWidth, findRoofRow, DEFAULT_ROOF_AT, DEFAULT_PLAN_BOTTOM, SPACING_MINIMUMS, DEFAULT_GLOW_BLUR, DEFAULT_GLOW_STRENGTH, DEFAULT_FADE_START, DEFAULT_DARKNESS } from "file:///home/node/.openclaw/workspace/repos/render-tool/src/lib/conceptCardLayout.js";
import { paintCard, wrapLines } from "file:///home/node/.openclaw/workspace/repos/render-tool/src/lib/conceptCardPaint.js";
import { renderJob, renderState, RENDER_CARD_SIZE, RENDER_WAIT } from "file:///home/node/.openclaw/workspace/repos/render-tool/src/lib/conceptCardRender.js";
import { findCleanCut, autoCutNote } from "file:///home/node/.openclaw/workspace/repos/render-tool/src/lib/conceptCardCut.js";


const MAX_SIDE_DESKTOP = 5400;
const MAX_SIDE_SMALL = 2700;
const PREVIEW_MAX_SIDE = 1200;
const SLIDER_DELAY_MS = 300;
const ACCEPTED_TYPES = ["image/png", "image/jpeg", "image/webp"];
const SLIDERS = [
  {
    key: "thinRadius",
    label: "Ignore lines thinner than",
    min: 1,
    max: 12,
    hint: "Lines and text thinner than this are ignored. A higher number ignores more; a lower number keeps more detail."
  },
  {
    key: "bridgeGap",
    label: "Gap to close",
    min: 4,
    max: 60,
    hint: "Parts of the plan closer than this are joined into one shape. A higher number joins parts that are further apart."
  },
  {
    key: "outerMargin",
    label: "White edge",
    min: 0,
    max: 40,
    hint: "Width of the clean white border drawn around the plan. Use 0 for no white border."
  }
];
const CARD_PREVIEW_SIZE = 720;
const ROOF_SCAN_WIDTH = 1024;
const IMAGE_EDIT_URL = "https://n8n.empowerbuilding.ai/webhook/rt-image-edit";
const EXTEND_PROMPT = "Extend this image DOWNWARD to fill a square 1:1 frame: seamlessly continue the front lawn, grass, driveway and landscaping from the existing bottom edge down to the new bottom. CRITICAL: (a) the house, sky, lighting and ALL existing content must remain EXACTLY unchanged - same design, materials, colors and camera; (b) the new lawn must be SHARP and photorealistic - no blur, no bokeh, no soft focus - matching the existing grass texture, color and lighting exactly; (c) no visible seam or tone shift where old meets new. No text, no watermarks.";
const ZOOMOUT_PROMPT = "Pull the camera back: zoom OUT so the house spans about 88-90% of the frame width with a visible strip of lawn margin on BOTH the left and right sides - fully visible, not touching or clipped at either edge. Keep the exact same house design, materials, colors, lighting and sky. Keep the house high in the frame (roofline in the upper fifth to quarter). Extend the lawn and driveway naturally below. Photorealistic, seamless, no text, no watermarks.";
const HOUSE_BASE_MIN = 15;
const HOUSE_BASE_MAX = 90;
const LOGO_URL = new URL("file:///home/node/.openclaw/workspace/repos/render-tool/src/assets/concept-card-logo.png").href;
const TITLE_FONT = "italic bold 122px Bitter";
const NOT_AN_IMAGE = "Please choose a PNG, JPG or WebP image.";
const SHEET_NOT_OPENED = "That image could not be opened. Please try a PNG, JPG or WebP file.";
const PICTURE_NOT_LOADED = "That picture could not be loaded. Its address may be wrong. You can also save it to your computer and upload it here.";
const SERVER_BLOCKS_EXPORT = "That picture's server does not allow export. Save the picture to your computer and upload it here instead.";
const AI_FAILED = "The AI step did not finish. Your picture is unchanged. Please try again.";
const PNG_FAILED = "The PNG could not be created. Please try again.";
const RENDERER_MISSED = 'Inkscape did not draw this card, so it was drawn in the browser instead. A file drawn in the browser has "-browser" at the end of its name. Try again in a minute to get the Inkscape version.';
const SAVE_FAILED = "The card could not be saved to the library. Please try again.";
const SAVED_CARD_NOT_FOUND = "That saved card could not be opened. It may have been removed from the library.";
const NOT_A_SAVED_CARD = "That saved card could not be opened. It was not made on this page.";
const OTHER_PROFILE_CARD = "That card belongs to another profile.";
const CONCEPT_CARD = "concept-card";
const PICTURE_NAMES = ["hero", "plan1", "plan2", "cut1", "cut2"];
function ConceptCard(props) {
  const [searchParams] = useSearchParams();
  const renderId = searchParams.get("render");
  return renderId ? /* @__PURE__ */ jsx(SavedCard, { renderId, profileId: props.profileId }, renderId) : /* @__PURE__ */ jsx(CardPage, { ...props });
}
function SavedCard({ renderId, profileId }) {
  const [, setSearchParams] = useSearchParams();
  const location = useLocation();
  const [error, setError] = useState(null);
  useEffect(() => {
    let current = true;
    openSavedCard(renderId, profileId).then((address) => {
      if (!current) return;
      setSearchParams(address, { replace: true, state: location.state });
    }, (err) => {
      if (current) setError(err.message);
    });
    return () => {
      current = false;
    };
  }, [renderId]);
  if (error) return /* @__PURE__ */ jsx("div", { className: "cc-notice", role: "alert", children: error });
  return /* @__PURE__ */ jsxs("p", { className: "cc-working", children: [
    /* @__PURE__ */ jsx("span", { className: "spinner" }),
    " Opening the saved card..."
  ] });
}
function CardPage({ profileId }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const [query] = useState(() => ({
    hero: searchParams.get("hero"),
    plan1: searchParams.get("plan1"),
    plan2: searchParams.get("plan2"),
    cut1: searchParams.get("cut1"),
    cut2: searchParams.get("cut2")
  }));
  const [title, setTitle] = useState(() => searchParams.get("title") || "");
  const [house, setHouse] = useState(null);
  const [zoom, setZoom] = useState(() => numberParam(searchParams, "zoom", 1, 1.6) ?? 1);
  const [roofAt, setRoofAt] = useState(() => percentParam(searchParams, "roofAt", 12, 32) ?? DEFAULT_ROOF_AT);
  const [houseBase, setHouseBase] = useState(() => numberParam(searchParams, "houseBase", HOUSE_BASE_MIN, HOUSE_BASE_MAX));
  const [houseLoading, setHouseLoading] = useState(false);
  const [extending, setExtending] = useState(false);
  const [houseError, setHouseError] = useState(null);
  const [draggingHouse, setDraggingHouse] = useState(false);
  const houseImageRef = useRef(null);
  const houseOwnUrlRef = useRef(null);
  const houseInputRef = useRef(null);
  const houseLoadRef = useRef(0);
  const houseBusy = houseLoading || extending;
  async function loadHouse(source, { keepHouseBase = false } = {}) {
    const loadId = ++houseLoadRef.current;
    setHouseLoading(true);
    setHouseError(null);
    setSaved(false);
    const ownUrl = source.file ? URL.createObjectURL(source.file) : null;
    try {
      const image = ownUrl ? await loadImage(ownUrl) : await loadPictureFromWeb(source.url);
      if (loadId !== houseLoadRef.current) {
        if (ownUrl) URL.revokeObjectURL(ownUrl);
        return;
      }
      if (houseOwnUrlRef.current) URL.revokeObjectURL(houseOwnUrlRef.current);
      houseOwnUrlRef.current = ownUrl;
      houseImageRef.current = image;
      setHouse({
        name: source.file ? source.file.name : source.name,
        file: source.file || null,
        // kept because the AI step uploads it
        url: ownUrl || source.url,
        width: image.naturalWidth,
        height: image.naturalHeight,
        roofRow: findRoofRowOfPicture(image)
      });
      if (!keepHouseBase) setHouseBase(null);
    } catch (err) {
      if (ownUrl) URL.revokeObjectURL(ownUrl);
      if (loadId !== houseLoadRef.current) return;
      setHouseError(source.file ? SHEET_NOT_OPENED : err.message);
    } finally {
      if (loadId === houseLoadRef.current) setHouseLoading(false);
    }
  }
  function openHousePicker() {
    houseInputRef.current.click();
  }
  function handleHouseInput(event) {
    handleHouseFile(event.target.files[0]);
    event.target.value = "";
  }
  function handleHouseDrop(event) {
    event.preventDefault();
    setDraggingHouse(false);
    if (event.dataTransfer.files && event.dataTransfer.files.length > 0) {
      handleHouseFile(event.dataTransfer.files[0]);
      return;
    }
    const textData = event.dataTransfer.getData("text/plain") || event.dataTransfer.getData("text/uri-list");
    if (textData) {
      const url = textData.trim();
      if (url.startsWith("http://") || url.startsWith("https://") || url.startsWith("data:image/")) {
        loadHouse({ url, name: fileNameFromUrl(url) || "Asset" });
      } else {
        setHouseError(NOT_AN_IMAGE);
      }
    }
  }
  function handleHousePaste(event) {
    const items = event.clipboardData?.items;
    if (items) {
      for (let i = 0; i < items.length; i++) {
        if (items[i].type && items[i].type.indexOf("image") !== -1) {
          const file = items[i].getAsFile();
          if (file) {
            event.preventDefault();
            handleHouseFile(file);
            return;
          }
        }
      }
    }
    const pastedText = event.clipboardData?.getData("text")?.trim();
    if (pastedText && (pastedText.startsWith("http://") || pastedText.startsWith("https://") || pastedText.startsWith("data:image/"))) {
      event.preventDefault();
      loadHouse({ url: pastedText, name: fileNameFromUrl(pastedText) || "Pasted URL" });
    }
  }
  function handleHouseFile(file) {
    if (!file) return;
    const looksLikeImage = ACCEPTED_TYPES.includes(file.type) || /\.(png|jpe?g|webp)$/i.test(file.name);
    if (!looksLikeImage) {
      setHouseError(NOT_AN_IMAGE);
      return;
    }
    loadHouse({ file });
  }
  async function handleExtend() {
    if (!house || houseBusy) return;
    const loadId = houseLoadRef.current;
    setExtending(true);
    setHouseError(null);
    try {
      const imageUrl = house.file ? await uploadFile(house.file) : house.url;
      const resultUrl = await requestAiEdit(imageUrl, EXTEND_PROMPT, "1:1", "bottom");
      if (loadId !== houseLoadRef.current) return;
      const origImg = houseImageRef.current;
      if (origImg && origImg.naturalWidth && origImg.naturalHeight) {
        try {
          const aiImg = await loadImage(resultUrl);
          const origW = origImg.naturalWidth;
          const origH = origImg.naturalHeight;
          const targetW = origW;
          const targetH = origW;
          const canvas = document.createElement("canvas");
          canvas.width = targetW;
          canvas.height = targetH;
          const ctx = canvas.getContext("2d");
          ctx.imageSmoothingQuality = "high";
          ctx.drawImage(origImg, 0, 0, origW, origH);
          const aiCropStart = aiImg.naturalHeight * (origH / origW);
          const aiBottomHeight = aiImg.naturalHeight - aiCropStart;
          if (aiBottomHeight > 0 && targetH > origH) {
            ctx.drawImage(
              aiImg,
              0,
              aiCropStart,
              aiImg.naturalWidth,
              aiBottomHeight,
              0,
              origH,
              targetW,
              targetH - origH
            );
          }
          const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.95));
          if (blob) {
            const compositeUrl = URL.createObjectURL(blob);
            await loadHouse({ url: compositeUrl, name: `${house.name} (Extended High-Res)` });
            return;
          }
        } catch (compErr) {
          console.warn("High-res composite failed, using direct AI output instead.", compErr);
        }
      }
      await loadHouse({ url: resultUrl, name: "House picture extended by AI" });
    } catch (err) {
      if (loadId !== houseLoadRef.current) return;
      console.error("Concept Card: the AI step failed.", err);
      setHouseError(AI_FAILED);
    } finally {
      setExtending(false);
    }
  }
  async function handleZoomOut() {
    if (!house || houseBusy) return;
    const loadId = houseLoadRef.current;
    setExtending(true);
    setHouseError(null);
    try {
      const imageUrl = await pictureAddress(house, houseImageRef.current);
      const resultUrl = await requestAiEdit(imageUrl, ZOOMOUT_PROMPT, "original", "none");
      if (loadId !== houseLoadRef.current) return;
      await loadHouse({ url: resultUrl, name: `${house.name} (room added by AI)` });
    } catch (err) {
      if (loadId !== houseLoadRef.current) return;
      console.error("Concept Card: the AI step failed.", err);
      setHouseError(AI_FAILED);
    } finally {
      setExtending(false);
    }
  }
  const [showLevel2, setShowLevel2] = useState(() => Boolean(query.plan2 || query.cut2));
  const [cutouts, setCutouts] = useState([null, null]);
  const [planSizeSetting, setPlanSizeSetting] = useState(() => percentParam(searchParams, "planWidth", 30, 85));
  const cutoutPictureRef = useRef([null, null]);
  function handleCutout(level, canvas, size) {
    cutoutPictureRef.current[level - 1] = canvas;
    setSaved(false);
    setCutouts((previous) => {
      const next = previous.slice();
      next[level - 1] = canvas ? size : null;
      return next;
    });
  }
  function handleRemoveLevel2() {
    setShowLevel2(false);
    handleCutout(2, null);
  }
  const [planBottom, setPlanBottom] = useState(() => percentParam(searchParams, "planBottom", 84, 97) ?? DEFAULT_PLAN_BOTTOM);
  const [houseShift, setHouseShift] = useState(() => numberParam(searchParams, "houseShift", -20, 20) ?? 0);
  const [planShift, setPlanShift] = useState(() => numberParam(searchParams, "planShift", -10, 10) ?? 0);
  const [titleShiftX, setTitleShiftX] = useState(() => numberParam(searchParams, "titleShiftX", -10, 20) ?? 0);
  const [titleShiftY, setTitleShiftY] = useState(() => numberParam(searchParams, "titleShiftY", -2, 15) ?? 0);
  const [glowSize, setGlowSize] = useState(() => numberParam(searchParams, "glowSize", 0, 60) ?? DEFAULT_GLOW_BLUR);
  const [glowStrength, setGlowStrength] = useState(() => numberParam(searchParams, "glowStrength", 0, 200) ?? DEFAULT_GLOW_STRENGTH * 100);
  const [fadeStart, setFadeStart] = useState(() => numberParam(searchParams, "fadeStart", 20, 60) ?? DEFAULT_FADE_START * 100);
  const [darkness, setDarkness] = useState(() => numberParam(searchParams, "darkness", 50, 100) ?? DEFAULT_DARKNESS * 100);
  const [exporting, setExporting] = useState(null);
  const [cardError, setCardError] = useState(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [logoReady, setLogoReady] = useState(false);
  const [titleFontReady, setTitleFontReady] = useState(false);
  const cardCanvasRef = useRef(null);
  const baseCanvasRef = useRef(null);
  const logoImageRef = useRef(null);
  const planCount = cutouts.filter(Boolean).length;
  const planSize = planSizeSetting ?? defaultPlanWidth(planCount);
  function cardOf(size) {
    const plans = [];
    cutouts.forEach((cutout, index) => {
      if (cutout) plans.push({ width: cutout.width, height: cutout.height, picture: cutoutPictureRef.current[index] });
    });
    const logo = logoImageRef.current;
    const layout = computeLayout({
      cardSize: size,
      house: house ? { width: house.width, height: house.height, roofRow: house.roofRow } : null,
      zoom,
      roofAt,
      houseShiftX: houseShift / 100,
      // the layout works with a share of the card width
      plans,
      planWidth: planSize,
      planBottom,
      planShiftX: planShift / 100,
      // The layout works with a share of the card width and a share of the card height
      titleShiftX: titleShiftX / 100,
      titleShiftY: titleShiftY / 100,
      // The glow size is in pixels on a 1280 px card: the layout scales it to the card it is asked about.
      // The other three are shares (the sliders show percent, the layout works with 0 to 1).
      glowBlur: glowSize,
      glowStrength: glowStrength / 100,
      fadeStart: fadeStart / 100,
      darkness: darkness / 100,
      logo: logo ? { width: logo.naturalWidth, height: logo.naturalHeight } : null
    });
    return {
      layout,
      layers: {
        house: houseImageRef.current,
        plans: plans.map((plan) => plan.picture),
        title: title.trim(),
        logo
      }
    };
  }
  const previewLayout = cardOf(CARD_PREVIEW_SIZE).layout;
  const plansTop = previewLayout.plans.length ? Math.min(...previewLayout.plans.map((box) => box.y)) / CARD_PREVIEW_SIZE : null;
  const houseBaseValue = houseBase ?? (house && plansTop !== null ? Math.round((previewLayout.house.roofY / CARD_PREVIEW_SIZE + plansTop) / 2 * 100) : 50);
  const spacing = computeSpacing(previewLayout, {
    hasTitle: Boolean(title.trim()),
    titleLines: countTitleLines(cardCanvasRef.current ? cardCanvasRef.current.getContext("2d") : null, previewLayout, title.trim()),
    houseBase: house && plansTop !== null ? houseBaseValue / 100 : null
  });
  useEffect(() => {
    const canvas = cardCanvasRef.current;
    if (!canvas) return;
    const { layout, layers } = cardOf(CARD_PREVIEW_SIZE);
    const context = canvas.getContext("2d");
    paintCard(context, layout, layers);
    const baseCanvas = baseCanvasRef.current;
    if (baseCanvas) {
      baseCanvas.width = CARD_PREVIEW_SIZE;
      if (house) drawHouseBase(baseCanvas.getContext("2d"), houseBaseValue / 100, CARD_PREVIEW_SIZE);
    }
  });
  useEffect(() => {
    setSaved(false);
    setSearchParams(
      (previous) => {
        const next = new URLSearchParams(previous);
        putParam(next, "zoom", zoom, 1, String(zoom));
        putParam(next, "roofAt", roofAt, DEFAULT_ROOF_AT, String(Math.round(roofAt * 100)));
        putParam(next, "houseShift", houseShift, 0, String(houseShift));
        putParam(next, "houseBase", houseBase, null, String(houseBase));
        putParam(next, "planWidth", planSizeSetting, null, planSizeSetting === null ? "" : String(Math.round(planSizeSetting * 100)));
        putParam(next, "planBottom", planBottom, DEFAULT_PLAN_BOTTOM, String(Math.round(planBottom * 100)));
        putParam(next, "planShift", planShift, 0, String(planShift));
        putParam(next, "titleShiftX", titleShiftX, 0, String(titleShiftX));
        putParam(next, "titleShiftY", titleShiftY, 0, String(titleShiftY));
        putParam(next, "glowSize", glowSize, DEFAULT_GLOW_BLUR, String(glowSize));
        putParam(next, "glowStrength", glowStrength, DEFAULT_GLOW_STRENGTH * 100, String(glowStrength));
        putParam(next, "fadeStart", fadeStart, DEFAULT_FADE_START * 100, String(fadeStart));
        putParam(next, "darkness", darkness, DEFAULT_DARKNESS * 100, String(darkness));
        putParam(next, "title", title.trim() || null, null, title.trim());
        return next.toString() === previous.toString() ? previous : next;
      },
      { replace: true, state: location.state }
      // what the page was sent here with is left as it is
    );
  }, [zoom, roofAt, houseShift, houseBase, planSizeSetting, planBottom, planShift, titleShiftX, titleShiftY, glowSize, glowStrength, fadeStart, darkness, title, setSearchParams, location.state]);
  async function makeCardPng(size) {
    await loadTitleFont();
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const { layout, layers } = cardOf(size);
    paintCard(canvas.getContext("2d"), layout, layers);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
    if (!blob) throw new Error("No PNG was made.");
    return blob;
  }
  const storedAddresses = useRef(/* @__PURE__ */ new WeakMap());
  async function storedAddress(picture, upload) {
    let pending = storedAddresses.current.get(picture);
    if (!pending) {
      pending = upload();
      storedAddresses.current.set(picture, pending);
      pending.catch(() => storedAddresses.current.delete(picture));
    }
    return pending;
  }
  const inkscapeCanDraw = () => Boolean(house) && cutoutPictureRef.current.some(Boolean);
  async function renderedCardPng(size) {
    if (!inkscapeCanDraw()) throw new Error("The card has no house picture or no finished floor plan yet.");
    const heroAddress = await storedAddress(house, () => savedHouseAddress(house, houseImageRef.current));
    const planAddresses = [];
    for (let index = 0; index < 2; index++) {
      const cutout = cutoutPictureRef.current[index];
      if (cutout) planAddresses.push(await storedAddress(cutout, () => uploadCutout(index + 1, cutout)));
    }
    await loadTitleFont();
    const layout = cardOf(RENDER_CARD_SIZE).layout;
    const measure = document.createElement("canvas").getContext("2d");
    measure.font = layout.title.font;
    const lines = wrapLines(measure, title.trim(), layout.cardSize - layout.title.x - layout.title.x);
    const options = renderJob(layout, lines, size, { hero: heroAddress, plans: planAddresses, title: title.trim() });
    const { saveRender, supabase } = await import("./supabase-real.mjs");
    const row = await saveRender({
      renderType: CONCEPT_CARD,
      originalImageUrl: heroAddress,
      prompt: title.trim() || null,
      options,
      metadata: { status: "queued", size, profile_id: profileId || "maca" }
    });
    if (!row || !row.id) throw new Error("The job could not be handed to Inkscape.");
    const started = Date.now();
    for (; ; ) {
      await new Promise((resolve) => setTimeout(resolve, RENDER_WAIT.everyMs));
      const { data, error } = await supabase.from("renders").select("metadata").eq("id", row.id).maybeSingle();
      if (!error) {
        const now = renderState(data?.metadata);
        if (now.state === "done") {
          const response = await fetch(now.cardUrl);
          if (!response.ok) throw new Error("The drawn card could not be loaded.");
          return await response.blob();
        }
        if (now.state === "failed") throw new Error(now.reason);
      }
      if (Date.now() - started > RENDER_WAIT.maxMs) throw new Error("Inkscape did not answer in time.");
    }
  }
  async function finishedCardPng(size) {
    if (inkscapeCanDraw()) {
      try {
        return { blob: await renderedCardPng(size), drawnBy: "Inkscape" };
      } catch (renderError) {
        console.warn("Concept Card: Inkscape did not draw the card, so the browser draws it instead.", renderError);
        return { blob: await makeCardPng(size), drawnBy: "browser" };
      }
    }
    return { blob: await makeCardPng(size), drawnBy: "browser" };
  }
  async function handleDownload(size) {
    if (exporting) return;
    setExporting(size);
    setCardError(null);
    try {
      const { blob, drawnBy } = await finishedCardPng(size);
      downloadBlob(blob, drawnBy === "Inkscape" ? `concept-card-${size}.png` : `concept-card-${size}-browser.png`);
      if (drawnBy === "browser") setCardError(RENDERER_MISSED);
    } catch (err) {
      console.error("Concept Card: the PNG could not be made.", err);
      setCardError(PNG_FAILED);
    } finally {
      setExporting(null);
    }
  }
  async function handleSave() {
    if (saving) return;
    setSaving(true);
    setCardError(null);
    try {
      const heroAddress = house ? await storedAddress(house, () => savedHouseAddress(house, houseImageRef.current)) : null;
      const cutAddresses = [null, null];
      for (let index = 0; index < 2; index++) {
        const cutout = cutoutPictureRef.current[index];
        if (cutout) cutAddresses[index] = await storedAddress(cutout, () => uploadCutout(index + 1, cutout));
      }
      const { blob: cardBlob, drawnBy } = await finishedCardPng(2048);
      const cardAddress = await uploadFile(new File([cardBlob], "concept-card.png", { type: "image/png" }));
      const settings = new URLSearchParams(location.search);
      PICTURE_NAMES.forEach((name) => settings.delete(name));
      const options = { kind: CONCEPT_CARD, ...Object.fromEntries(settings) };
      if (heroAddress) options.hero = heroAddress;
      cutAddresses.forEach((address, index) => {
        if (address) options[`cut${index + 1}`] = address;
      });
      const { saveRender } = await import("./supabase-real.mjs");
      const row = await saveRender({
        renderType: CONCEPT_CARD,
        originalImageUrl: heroAddress,
        enhancedImageUrl: cardAddress,
        prompt: title.trim() || null,
        // the library shows this text next to the card
        options,
        // The page always sits in a profile. "maca" is the one the app uses when a page has none (App.jsx).
        metadata: { profile_id: profileId || "maca" },
        isFavorited: true
      });
      if (!row) throw new Error("The row was not saved.");
      setSaved(true);
      if (drawnBy === "browser") setCardError(RENDERER_MISSED);
      window.dispatchEvent(new Event("libraryUpdated"));
    } catch (err) {
      console.error("Concept Card: the card could not be saved.", err);
      setCardError(SAVE_FAILED);
    } finally {
      setSaving(false);
    }
  }
  useEffect(() => {
    if (query.hero) loadHouse({ url: query.hero, name: fileNameFromUrl(query.hero) || "House picture" }, { keepHouseBase: true });
  }, []);
  useEffect(() => {
    const image = new Image();
    image.onload = () => {
      logoImageRef.current = image;
      setLogoReady(true);
    };
    image.src = LOGO_URL;
  }, []);
  useEffect(() => {
    if (!document.fonts || typeof document.fonts.load !== "function") return;
    document.fonts.load(TITLE_FONT).catch(() => {
    }).then(() => setTitleFontReady(true));
  }, []);
  useEffect(() => () => {
    if (houseOwnUrlRef.current) URL.revokeObjectURL(houseOwnUrlRef.current);
  }, []);
  return /* @__PURE__ */ jsxs("div", { className: "cc-page", children: [
    /* @__PURE__ */ jsx("p", { className: "cc-intro", children: "Make a square concept card from a house picture and one or two floor plans. Drag images from the Library sidebar, paste (Ctrl+V), or upload files." }),
    /* @__PURE__ */ jsxs("section", { className: "cc-step", children: [
      /* @__PURE__ */ jsxs("h2", { className: "cc-step-title", children: [
        /* @__PURE__ */ jsx("span", { className: "cc-step-number", children: "1" }),
        "House picture"
      ] }),
      !house && /* @__PURE__ */ jsxs(
        "div",
        {
          className: `cc-dropzone${draggingHouse ? " cc-dragging" : ""}`,
          role: "button",
          tabIndex: 0,
          "aria-label": "Choose a house picture",
          onClick: openHousePicker,
          onKeyDown: (event) => {
            if (event.key === "Enter" || event.key === " ") {
              event.preventDefault();
              openHousePicker();
            }
          },
          onDragOver: (event) => {
            event.preventDefault();
            setDraggingHouse(true);
          },
          onDragLeave: () => setDraggingHouse(false),
          onDrop: handleHouseDrop,
          onPaste: handleHousePaste,
          children: [
            /* @__PURE__ */ jsx("p", { className: "cc-dropzone-title", children: "Drop a house picture here" }),
            /* @__PURE__ */ jsx("p", { className: "cc-dropzone-hint", children: "click to choose, drag from Library sidebar, or paste (Ctrl+V)" }),
            /* @__PURE__ */ jsx("span", { className: "action-btn secondary", children: "Choose image" })
          ]
        }
      ),
      house && /* @__PURE__ */ jsxs("div", { className: "cc-house", children: [
        /* @__PURE__ */ jsx("div", { className: "cc-house-picture", children: /* @__PURE__ */ jsx("img", { className: "cc-house-image", src: house.url, alt: "House picture" }) }),
        /* @__PURE__ */ jsxs("div", { className: "cc-house-side", children: [
          /* @__PURE__ */ jsx("span", { className: "cc-file-name", children: house.name }),
          /* @__PURE__ */ jsx("button", { type: "button", className: "action-btn secondary", onClick: openHousePicker, children: "Choose another picture" }),
          /* @__PURE__ */ jsx("button", { type: "button", className: "action-btn secondary", onClick: handleExtend, disabled: houseBusy, children: "Extend the bottom with AI" }),
          /* @__PURE__ */ jsx("p", { className: "cc-slider-hint", children: "Optional. Asks the AI to add more picture below the house, so the house can sit higher on the card. The AI result is used as it comes and replaces this picture." }),
          /* @__PURE__ */ jsx("button", { type: "button", className: "action-btn secondary", onClick: handleZoomOut, disabled: houseBusy, children: "Add room around the house with AI" }),
          /* @__PURE__ */ jsx("p", { className: "cc-slider-hint", children: "Optional. Asks the AI to pull back a little, so that there is ground on both sides of a house that touches the edge of its picture. The AI result is used as it comes and replaces this picture." })
        ] })
      ] }),
      /* @__PURE__ */ jsx(
        "input",
        {
          ref: houseInputRef,
          className: "cc-file-input",
          type: "file",
          accept: "image/png,image/jpeg,image/webp",
          onChange: handleHouseInput
        }
      ),
      houseError && /* @__PURE__ */ jsx("div", { className: "cc-notice", role: "alert", children: houseError }),
      houseBusy && /* @__PURE__ */ jsxs("p", { className: "cc-working", children: [
        /* @__PURE__ */ jsx("span", { className: "spinner" }),
        " Working..."
      ] })
    ] }),
    /* @__PURE__ */ jsxs("section", { className: "cc-step", children: [
      /* @__PURE__ */ jsxs("h2", { className: "cc-step-title", children: [
        /* @__PURE__ */ jsx("span", { className: "cc-step-number", children: "2" }),
        "Floor plans"
      ] }),
      /* @__PURE__ */ jsx("p", { className: "cc-placeholder", children: "Upload the plan sheet of each level. Level 1 is the first plan, Level 2 the second. A one-story house needs only Level 1." }),
      /* @__PURE__ */ jsx(PlanSlot, { level: 1, initialUrl: query.plan1, initialCutout: query.cut1, onChange: (canvas, size) => handleCutout(1, canvas, size) }),
      showLevel2 ? /* @__PURE__ */ jsx(
        PlanSlot,
        {
          level: 2,
          initialUrl: query.plan2,
          initialCutout: query.cut2,
          onChange: (canvas, size) => handleCutout(2, canvas, size),
          onRemove: handleRemoveLevel2
        }
      ) : /* @__PURE__ */ jsx("button", { type: "button", className: "action-btn secondary", onClick: () => setShowLevel2(true), children: "Add a Level 2 plan" })
    ] }),
    /* @__PURE__ */ jsxs("section", { className: "cc-step", children: [
      /* @__PURE__ */ jsxs("h2", { className: "cc-step-title", children: [
        /* @__PURE__ */ jsx("span", { className: "cc-step-number", children: "3" }),
        "Card"
      ] }),
      /* @__PURE__ */ jsxs("div", { className: "cc-card", children: [
        /* @__PURE__ */ jsxs("div", { children: [
          /* @__PURE__ */ jsxs("div", { className: "cc-card-stage", children: [
            /* @__PURE__ */ jsx("canvas", { ref: cardCanvasRef, className: "cc-card-preview", width: CARD_PREVIEW_SIZE, height: CARD_PREVIEW_SIZE }),
            /* @__PURE__ */ jsx("canvas", { ref: baseCanvasRef, className: "cc-card-base-line", width: CARD_PREVIEW_SIZE, height: CARD_PREVIEW_SIZE, "aria-hidden": "true" })
          ] }),
          /* @__PURE__ */ jsx("p", { className: "cc-placeholder", children: "The card fills in as the house picture and the floor plans are added." })
        ] }),
        /* @__PURE__ */ jsxs("div", { className: "cc-card-controls", children: [
          /* @__PURE__ */ jsxs("div", { className: "cc-field", children: [
            /* @__PURE__ */ jsx("label", { htmlFor: "cc-title", children: "Title" }),
            /* @__PURE__ */ jsx(
              "input",
              {
                id: "cc-title",
                className: "cc-text-input",
                type: "text",
                value: title,
                placeholder: "For example: The Spur",
                onChange: (event) => setTitle(event.target.value)
              }
            )
          ] }),
          /* @__PURE__ */ jsxs("div", { className: "cc-positioning", children: [
            /* @__PURE__ */ jsx("h4", { className: "cc-sub-title", children: "Positioning" }),
            house && /* @__PURE__ */ jsxs(Fragment, { children: [
              /* @__PURE__ */ jsx(
                CardSlider,
                {
                  label: "House zoom",
                  display: zoom.toFixed(2),
                  min: 1,
                  max: 1.6,
                  step: 0.01,
                  value: zoom,
                  onChange: setZoom,
                  hint: "How wide the house picture is, compared with the card. A higher number makes the house bigger."
                }
              ),
              /* @__PURE__ */ jsx(
                CardSlider,
                {
                  label: "House height",
                  display: `${Math.round(roofAt * 100)}%`,
                  min: 12,
                  max: 32,
                  step: 1,
                  value: Math.round(roofAt * 100),
                  onChange: (value) => setRoofAt(value / 100),
                  hint: "Where the roof line sits, counted from the top of the card. A higher number moves the house down. The picture is not zoomed in for this: the tool adds sky above the house instead."
                }
              ),
              /* @__PURE__ */ jsx(
                CardSlider,
                {
                  label: "House left/right",
                  display: sideLabel(houseShift),
                  min: -20,
                  max: 20,
                  step: 1,
                  value: houseShift,
                  onChange: setHouseShift,
                  hint: "Moves the house picture sideways on the card."
                }
              )
            ] }),
            /* @__PURE__ */ jsx(
              CardSlider,
              {
                label: "Floor plan size",
                display: `${Math.round(planSize * 100)}%`,
                min: 30,
                max: 85,
                step: 1,
                value: Math.round(planSize * 100),
                onChange: (value) => setPlanSizeSetting(value / 100),
                hint: "Width of one floor plan, as a share of the card. It starts at 70% with one plan and 44% with two."
              }
            ),
            /* @__PURE__ */ jsx(
              CardSlider,
              {
                label: "Floor plan height",
                display: `${Math.round(planBottom * 100)}%`,
                min: 84,
                max: 97,
                step: 1,
                value: Math.round(planBottom * 100),
                onChange: (value) => setPlanBottom(value / 100),
                hint: "How far down the card the floor plans end."
              }
            ),
            /* @__PURE__ */ jsx(
              CardSlider,
              {
                label: "Floor plans left/right",
                display: sideLabel(planShift),
                min: -10,
                max: 10,
                step: 1,
                value: planShift,
                onChange: setPlanShift,
                hint: "Moves both floor plans sideways on the card."
              }
            ),
            /* @__PURE__ */ jsx(
              CardSlider,
              {
                label: "Title left/right",
                display: sideLabel(titleShiftX),
                min: -10,
                max: 20,
                step: 1,
                value: titleShiftX,
                onChange: setTitleShiftX,
                hint: "Moves the title sideways on the card."
              }
            ),
            /* @__PURE__ */ jsx(
              CardSlider,
              {
                label: "Title up/down",
                display: upDownLabel(titleShiftY),
                min: -2,
                max: 15,
                step: 1,
                value: titleShiftY,
                onChange: setTitleShiftY,
                hint: "Moves the title up or down on the card. The title starts close to the top edge, so it can only go 2% up."
              }
            )
          ] }),
          /* @__PURE__ */ jsxs("div", { className: "cc-positioning", children: [
            /* @__PURE__ */ jsx("h4", { className: "cc-sub-title", children: "Dark and glow" }),
            /* @__PURE__ */ jsx(
              CardSlider,
              {
                label: "Glow size",
                display: `${glowSize} px`,
                min: 0,
                max: 60,
                step: 1,
                value: glowSize,
                onChange: setGlowSize,
                hint: "How wide and soft the glow around each floor plan is, in pixels on a 1280 px card. 0 switches the glow off."
              }
            ),
            /* @__PURE__ */ jsx(
              CardSlider,
              {
                label: "Glow strength",
                display: `${glowStrength}%`,
                min: 0,
                max: 200,
                step: 10,
                value: glowStrength,
                onChange: setGlowStrength,
                hint: "How bright the glow is. 100% is the usual glow. 0 switches it off."
              }
            ),
            /* @__PURE__ */ jsx(
              CardSlider,
              {
                label: "Dark starts at",
                display: `${fadeStart}%`,
                min: 20,
                max: 60,
                step: 1,
                value: fadeStart,
                onChange: setFadeStart,
                hint: "How far down the card the dark fade begins. A higher number keeps more of the house picture bright."
              }
            ),
            /* @__PURE__ */ jsx(
              CardSlider,
              {
                label: "Darkness",
                display: `${darkness}%`,
                min: 50,
                max: 100,
                step: 1,
                value: darkness,
                onChange: setDarkness,
                hint: "How dark the bottom of the card is."
              }
            )
          ] }),
          /* @__PURE__ */ jsxs("div", { className: "cc-spacing", children: [
            /* @__PURE__ */ jsx("h4", { className: "cc-sub-title", children: "Spacing" }),
            /* @__PURE__ */ jsxs("dl", { className: "cc-spacing-list", children: [
              /* @__PURE__ */ jsx(SpacingRow, { label: "Title to roof", gap: spacing.titleToRoof, minimum: SPACING_MINIMUMS.titleToRoof }),
              /* @__PURE__ */ jsx(
                SpacingRow,
                {
                  label: "House to floor plans",
                  gap: spacing.houseToPlans,
                  minimum: SPACING_MINIMUMS.houseToPlans,
                  estimated: house && plansTop !== null && houseBase === null
                }
              ),
              /* @__PURE__ */ jsx(SpacingRow, { label: "Floor plans to bottom edge", gap: spacing.plansToBottom, minimum: SPACING_MINIMUMS.plansToBottom })
            ] }),
            house && /* @__PURE__ */ jsxs("div", { className: "cc-spacing-base", children: [
              /* @__PURE__ */ jsx("label", { htmlFor: "cc-house-base", children: "House base" }),
              /* @__PURE__ */ jsx("span", { className: "cc-slider-value", children: houseBase === null ? "first guess" : `${houseBase}%` }),
              /* @__PURE__ */ jsx(
                "input",
                {
                  id: "cc-house-base",
                  type: "range",
                  min: HOUSE_BASE_MIN,
                  max: HOUSE_BASE_MAX,
                  step: 1,
                  value: houseBaseValue,
                  onChange: (event) => setHouseBase(Number(event.target.value))
                }
              ),
              /* @__PURE__ */ jsx("p", { className: "cc-slider-hint", children: "Where the walls of the house meet the ground. The dashed line on the preview shows it. Move the line to the bottom of the walls: the space from the house to the floor plans is measured from there." })
            ] }),
            /* @__PURE__ */ jsx(SpacingNote, { spacing, hasHouse: Boolean(house), hasPlans: plansTop !== null, houseBasePlaced: houseBase !== null })
          ] }),
          /* @__PURE__ */ jsxs("div", { className: "cc-buttons", children: [
            /* @__PURE__ */ jsx("button", { type: "button", className: "action-btn primary", onClick: () => handleDownload(1280), disabled: exporting !== null, children: exporting === 1280 ? "Rendering in Inkscape..." : "Download PNG 1280" }),
            /* @__PURE__ */ jsx("button", { type: "button", className: "action-btn primary", onClick: () => handleDownload(2048), disabled: exporting !== null, children: exporting === 2048 ? "Rendering in Inkscape..." : "Download PNG 2048" }),
            /* @__PURE__ */ jsx("button", { type: "button", className: "action-btn primary", onClick: handleSave, disabled: saving, children: saving ? "Saving..." : saved ? "\u2705 Saved" : "\u{1F4BE} Save to Library" })
          ] }),
          cardError && /* @__PURE__ */ jsx("div", { className: "cc-notice", role: "alert", children: cardError })
        ] })
      ] })
    ] })
  ] });
}
function CardSlider({ label, display, min, max, step, value, hint, onChange }) {
  const id = `cc-slider-${label.toLowerCase().replace(/\s+/g, "-")}`;
  return /* @__PURE__ */ jsxs("div", { className: "cc-slider", children: [
    /* @__PURE__ */ jsx("label", { htmlFor: id, children: label }),
    /* @__PURE__ */ jsx("span", { className: "cc-slider-value", children: display }),
    /* @__PURE__ */ jsx("input", { id, type: "range", min, max, step, value, onChange: (event) => onChange(Number(event.target.value)) }),
    /* @__PURE__ */ jsx("p", { className: "cc-slider-hint", children: hint })
  ] });
}
function sideLabel(percent) {
  if (percent === 0) return "centered";
  return `${Math.abs(percent)}% ${percent < 0 ? "left" : "right"}`;
}
function upDownLabel(percent) {
  if (percent === 0) return "normal";
  return `${Math.abs(percent)}% ${percent < 0 ? "up" : "down"}`;
}
function SpacingRow({ label, gap, minimum, estimated = false }) {
  const tooTight = gap !== null && gap < minimum;
  return /* @__PURE__ */ jsxs("div", { className: `cc-spacing-row${tooTight ? " cc-spacing-tight" : ""}`, children: [
    /* @__PURE__ */ jsx("dt", { children: label }),
    /* @__PURE__ */ jsx("dd", { children: gap === null ? "\u2014" : `${estimated ? "~" : ""}${Math.round(gap * 100)}%` })
  ] });
}
function SpacingNote({ spacing, hasHouse, hasPlans, houseBasePlaced }) {
  const names = {
    titleToRoof: "the title and the roof",
    houseToPlans: "the house and the floor plans",
    plansToBottom: "the floor plans and the bottom edge"
  };
  if (spacing.tooTight.length > 0) {
    const list = spacing.tooTight.map((name) => names[name]).join(", ");
    return /* @__PURE__ */ jsxs("p", { className: "cc-check cc-check-warn", role: "alert", children: [
      "Too tight: ",
      list,
      ". Move them apart before you use the card."
    ] });
  }
  if (!hasHouse || !hasPlans) {
    return /* @__PURE__ */ jsx("p", { className: "cc-slider-hint", children: "The gaps fill in as the house picture and the floor plans are added." });
  }
  if (!houseBasePlaced) {
    return /* @__PURE__ */ jsx("p", { className: "cc-slider-hint", children: "The line on the preview is a first guess of the base of the house. The space to the floor plans is marked ~ until the line is moved to the bottom of the walls." });
  }
  return /* @__PURE__ */ jsx("p", { className: "cc-check cc-check-ok", children: "No gap is too tight." });
}
function PlanSlot({ level, initialUrl, initialCutout, onChange, onRemove }) {
  const [sheet, setSheet] = useState(null);
  const [params, setParams] = useState(null);
  const [defaults, setDefaults] = useState(null);
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [dragging, setDragging] = useState(false);
  const [autoTrying, setAutoTrying] = useState(false);
  const [autoNote, setAutoNote] = useState(null);
  const sheetRef = useRef(null);
  const workerRef = useRef(void 0);
  const messageIdRef = useRef(0);
  const runIdRef = useRef(0);
  const loadIdRef = useRef(0);
  const paramsRef = useRef(null);
  const debounceRef = useRef(null);
  const outcomeRef = useRef(null);
  const cutoutFullRef = useRef(null);
  const fileInputRef = useRef(null);
  const footprintCanvasRef = useRef(null);
  const cutoutCanvasRef = useRef(null);
  function applyParams(next) {
    paramsRef.current = next;
    setParams(next);
  }
  useEffect(() => {
    if (initialUrl) handleSource(initialUrl);
    else if (initialCutout) useReadyMadeCutout(initialCutout);
  }, []);
  async function useReadyMadeCutout(url) {
    const loadId = ++loadIdRef.current;
    runIdRef.current++;
    clearTimeout(debounceRef.current);
    setError(null);
    setResult(null);
    onChange(null);
    setBusy(true);
    try {
      const image = await loadPictureFromWeb(url);
      if (loadId !== loadIdRef.current) return;
      const canvas = document.createElement("canvas");
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
      canvas.getContext("2d").drawImage(image, 0, 0);
      cutoutFullRef.current = canvas;
      setSheet({ name: fileNameFromUrl(url) || "Floor plan", url });
      setResult({ width: canvas.width, height: canvas.height, holes: 0, savedWithCard: true });
    } catch (err) {
      if (loadId === loadIdRef.current) setError(pictureErrorMessage(err));
    } finally {
      if (loadId === loadIdRef.current) setBusy(false);
    }
  }
  function openPicker() {
    fileInputRef.current.click();
  }
  function handleInput(event) {
    handleSource(event.target.files[0]);
    event.target.value = "";
  }
  function handleDrop(event) {
    event.preventDefault();
    setDragging(false);
    if (event.dataTransfer.files && event.dataTransfer.files.length > 0) {
      handleSource(event.dataTransfer.files[0]);
      return;
    }
    const textData = event.dataTransfer.getData("text/plain") || event.dataTransfer.getData("text/uri-list");
    if (textData) {
      const url = textData.trim();
      if (url.startsWith("http://") || url.startsWith("https://") || url.startsWith("data:image/")) {
        handleSource(url);
      } else {
        setError(NOT_AN_IMAGE);
      }
    }
  }
  function handlePaste(event) {
    const items = event.clipboardData?.items;
    if (items) {
      for (let i = 0; i < items.length; i++) {
        if (items[i].type && items[i].type.indexOf("image") !== -1) {
          const file = items[i].getAsFile();
          if (file) {
            event.preventDefault();
            handleSource(file);
            return;
          }
        }
      }
    }
    const pastedText = event.clipboardData?.getData("text")?.trim();
    if (pastedText && (pastedText.startsWith("http://") || pastedText.startsWith("https://") || pastedText.startsWith("data:image/"))) {
      event.preventDefault();
      handleSource(pastedText);
    }
  }
  async function handleSource(source) {
    if (!source) return;
    const fromWeb = typeof source === "string";
    if (!fromWeb) {
      const looksLikeImage = ACCEPTED_TYPES.includes(source.type) || /\.(png|jpe?g|webp)$/i.test(source.name);
      if (!looksLikeImage) {
        setError(NOT_AN_IMAGE);
        return;
      }
    }
    const loadId = ++loadIdRef.current;
    runIdRef.current++;
    clearTimeout(debounceRef.current);
    setError(null);
    setResult(null);
    setAutoNote(null);
    onChange(null);
    setBusy(true);
    try {
      const decoded = await decodeSheet(source, maxSideForDevice());
      if (loadId !== loadIdRef.current) return;
      if (sheetRef.current && sheetRef.current.ownUrl) URL.revokeObjectURL(sheetRef.current.ownUrl);
      const ownUrl = fromWeb ? null : URL.createObjectURL(source);
      sheetRef.current = { ...decoded, url: ownUrl || source, ownUrl };
      setSheet({ name: fromWeb ? fileNameFromUrl(source) : source.name, url: sheetRef.current.url });
      const nextDefaults = defaultParams(decoded.width);
      setDefaults(nextDefaults);
      const nextParams = pickParams(nextDefaults);
      applyParams(nextParams);
      const first = await runCutout(nextParams);
      if (first && first.stats.holes > 0) await cutAgain(nextParams, first);
    } catch (err) {
      if (loadId === loadIdRef.current) {
        setError(fromWeb ? pictureErrorMessage(err) : SHEET_NOT_OPENED);
      }
    } finally {
      if (loadId === loadIdRef.current) setBusy(false);
    }
  }
  async function runCutout(nextParams, show = true) {
    const current = sheetRef.current;
    if (!current) return null;
    const id = ++runIdRef.current;
    setBusy(true);
    setError(null);
    try {
      const outcome = await computeCutout(current.pixels, current.width, current.height, nextParams);
      if (id !== runIdRef.current) return null;
      if (show) showCutout(outcome);
      return outcome;
    } catch (err) {
      if (id !== runIdRef.current) return null;
      setError(err && err.message ? err.message : "Something went wrong while cutting out the plan.");
      return null;
    } finally {
      if (id === runIdRef.current) setBusy(false);
    }
  }
  function showCutout(outcome) {
    outcomeRef.current = outcome;
    setResult({ width: outcome.width, height: outcome.height, holes: outcome.stats.holes });
  }
  async function cutAgain(usual, first) {
    const sheet2 = sheetRef.current;
    const before = runIdRef.current;
    let runs = 0;
    const superseded = () => sheetRef.current !== sheet2 || runIdRef.current !== before + runs;
    setAutoTrying(true);
    let found = null;
    try {
      found = await findCleanCut((params2) => {
        runs++;
        return runCutout(params2, false);
      }, usual, first);
    } catch (err) {
      console.warn("Concept Card: cutting the plan again with other settings failed.", err);
    } finally {
      if (!superseded()) setAutoTrying(false);
    }
    if (superseded()) return;
    setError(null);
    if (found) {
      applyParams(found.params);
      showCutout(found.outcome);
      setAutoNote(autoCutNote(found, first));
    } else {
      applyParams(usual);
      showCutout(first);
    }
  }
  async function computeCutout(pixels, width, height, nextParams) {
    const worker = getWorker();
    if (worker) {
      try {
        return await runInWorker(worker, pixels, width, height, nextParams);
      } catch (err) {
        if (err.reported) throw err;
        console.warn("Concept Card: the worker is not available, using the main thread instead.", err);
        worker.terminate();
        workerRef.current = null;
      }
    }
    return runOnMainThread(pixels, width, height, nextParams);
  }
  function getWorker() {
    if (workerRef.current === void 0) {
      try {
        workerRef.current = new Worker(new URL("file:///home/node/.openclaw/workspace/repos/render-tool/src/lib/floorplanCutout.worker.js"), { type: "module" });
      } catch (err) {
        console.warn("Concept Card: could not create a worker, using the main thread instead.", err);
        workerRef.current = null;
      }
    }
    return workerRef.current;
  }
  function runInWorker(worker, pixels, width, height, nextParams) {
    return new Promise((resolve, reject) => {
      const id = ++messageIdRef.current;
      const copy = pixels.slice();
      const cleanup = () => {
        worker.removeEventListener("message", onMessage);
        worker.removeEventListener("error", onFailure);
        worker.removeEventListener("messageerror", onFailure);
      };
      const onMessage = (event) => {
        if (!event.data || event.data.id !== id) return;
        cleanup();
        if (event.data.ok) resolve(event.data.result);
        else {
          const failure = new Error(event.data.error || "The plan could not be cut out.");
          failure.reported = true;
          reject(failure);
        }
      };
      const onFailure = () => {
        cleanup();
        reject(new Error("The worker could not be started."));
      };
      worker.addEventListener("message", onMessage);
      worker.addEventListener("error", onFailure);
      worker.addEventListener("messageerror", onFailure);
      worker.postMessage({ id, rgba: copy, width, height, params: nextParams }, [copy.buffer]);
    });
  }
  async function runOnMainThread(pixels, width, height, nextParams) {
    await new Promise((resolve) => setTimeout(resolve, 50));
    return runFloorplanCutout(pixels, width, height, nextParams);
  }
  function handleSlider(key, value) {
    setAutoNote(null);
    const next = { ...paramsRef.current, [key]: Number(value) };
    applyParams(next);
    clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => runCutout(next), SLIDER_DELAY_MS);
  }
  function handleReset() {
    setAutoNote(null);
    const next = pickParams(defaults);
    clearTimeout(debounceRef.current);
    applyParams(next);
    runCutout(next);
  }
  function handleDownload() {
    const full = cutoutFullRef.current;
    if (!full) return;
    full.toBlob((blob) => {
      if (!blob) {
        setError("The PNG could not be created. Please try again.");
        return;
      }
      downloadBlob(blob, `${sheet.name.replace(/\.[^.]+$/, "") || "floor-plan"}-cutout.png`);
    }, "image/png");
  }
  useEffect(() => {
    if (result && result.savedWithCard) {
      const full = cutoutFullRef.current;
      drawScaled(cutoutCanvasRef.current, full, result.width, result.height);
      onChange(full, { width: result.width, height: result.height });
      return;
    }
    const outcome = outcomeRef.current;
    const current = sheetRef.current;
    if (!result || !outcome || !current) return;
    drawMaskPreview(footprintCanvasRef.current, outcome.footprint, current.width, current.height);
    cutoutFullRef.current = rgbaToCanvas(outcome.rgba, outcome.width, outcome.height);
    drawScaled(cutoutCanvasRef.current, cutoutFullRef.current, outcome.width, outcome.height);
    onChange(cutoutFullRef.current, { width: outcome.width, height: outcome.height });
    outcomeRef.current = null;
  }, [result]);
  useEffect(() => () => {
    clearTimeout(debounceRef.current);
    if (workerRef.current) workerRef.current.terminate();
    workerRef.current = void 0;
    if (sheetRef.current && sheetRef.current.ownUrl) URL.revokeObjectURL(sheetRef.current.ownUrl);
  }, []);
  const holes = result ? result.holes : 0;
  const savedWithCard = Boolean(result && result.savedWithCard);
  return /* @__PURE__ */ jsxs("div", { className: "cc-plan", children: [
    /* @__PURE__ */ jsxs("div", { className: "cc-plan-heading", children: [
      /* @__PURE__ */ jsxs("h3", { className: "cc-plan-title", children: [
        "Level ",
        level
      ] }),
      onRemove && /* @__PURE__ */ jsxs("button", { type: "button", className: "action-btn secondary", onClick: onRemove, children: [
        "Remove Level ",
        level
      ] })
    ] }),
    !sheet && /* @__PURE__ */ jsxs(
      "div",
      {
        className: `cc-dropzone${dragging ? " cc-dragging" : ""}`,
        role: "button",
        tabIndex: 0,
        "aria-label": `Choose the Level ${level} plan sheet image`,
        onClick: openPicker,
        onKeyDown: (event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            openPicker();
          }
        },
        onDragOver: (event) => {
          event.preventDefault();
          setDragging(true);
        },
        onDragLeave: () => setDragging(false),
        onDrop: handleDrop,
        onPaste: handlePaste,
        children: [
          /* @__PURE__ */ jsx("p", { className: "cc-dropzone-title", children: "Drop a plan sheet here" }),
          /* @__PURE__ */ jsx("p", { className: "cc-dropzone-hint", children: "click to choose, drag from Library sidebar, or paste (Ctrl+V)" }),
          /* @__PURE__ */ jsx("span", { className: "action-btn secondary", children: "Choose image" })
        ]
      }
    ),
    /* @__PURE__ */ jsx("p", { className: "cc-placeholder", children: "Best results come from a plan sheet saved from the PDF as a picture. Small screenshots can lose rooms." }),
    sheet && /* @__PURE__ */ jsxs("div", { children: [
      /* @__PURE__ */ jsx("img", { className: "cc-sheet-image", src: sheet.url, alt: `Level ${level} plan sheet` }),
      /* @__PURE__ */ jsxs("div", { className: "cc-sheet-actions", children: [
        /* @__PURE__ */ jsx("span", { className: "cc-file-name", children: sheet.name }),
        /* @__PURE__ */ jsx("button", { type: "button", className: "action-btn secondary", onClick: openPicker, children: "Choose another image" })
      ] })
    ] }),
    /* @__PURE__ */ jsx(
      "input",
      {
        ref: fileInputRef,
        className: "cc-file-input",
        type: "file",
        accept: "image/png,image/jpeg,image/webp",
        onChange: handleInput
      }
    ),
    error && /* @__PURE__ */ jsx("div", { className: "cc-notice", role: "alert", children: error }),
    sheet && /* @__PURE__ */ jsxs("div", { className: "cc-plan-previews", children: [
      /* @__PURE__ */ jsxs("div", { children: [
        /* @__PURE__ */ jsx("h4", { className: "cc-sub-title", children: "Floor plan found" }),
        savedWithCard ? /* @__PURE__ */ jsx("p", { className: "cc-placeholder", children: "This floor plan was saved with the card as a finished cut-out. Nothing was cut out again." }) : result ? /* @__PURE__ */ jsx("canvas", { ref: footprintCanvasRef, className: "cc-preview cc-preview-mask" }) : /* @__PURE__ */ jsx("p", { className: "cc-placeholder", children: busy ? "Working..." : "The floor plan could not be found on this sheet." })
      ] }),
      /* @__PURE__ */ jsxs("div", { children: [
        /* @__PURE__ */ jsx("h4", { className: "cc-sub-title", children: "Background removed" }),
        result ? /* @__PURE__ */ jsx("div", { className: "cc-dark-card", children: /* @__PURE__ */ jsx("canvas", { ref: cutoutCanvasRef, className: "cc-preview" }) }) : /* @__PURE__ */ jsx("p", { className: "cc-placeholder", children: busy ? "Working..." : "There is nothing to show yet." })
      ] })
    ] }),
    sheet && (busy || autoTrying) && /* @__PURE__ */ jsxs("p", { className: "cc-working", children: [
      /* @__PURE__ */ jsx("span", { className: "spinner" }),
      " ",
      autoTrying ? "Cutting the plan again with other settings..." : "Working..."
    ] }),
    result && /* @__PURE__ */ jsxs("div", { className: "cc-result", children: [
      savedWithCard ? /* @__PURE__ */ jsx("p", { className: "cc-check cc-check-ok", children: "Saved with the card as a finished cut-out." }) : /* @__PURE__ */ jsxs("p", { className: `cc-check ${holes === 0 ? "cc-check-ok" : "cc-check-warn"}`, children: [
        "Inside check: ",
        holes,
        " cut-out spot",
        holes === 1 ? "" : "s",
        holes !== 0 && /* @__PURE__ */ jsx("span", { className: "cc-check-hint", children: 'Try a higher "Gap to close" or a smaller "White edge" in Adjust.' })
      ] }),
      autoNote && /* @__PURE__ */ jsx("p", { className: "cc-check cc-check-ok", children: autoNote }),
      /* @__PURE__ */ jsx("button", { type: "button", className: "action-btn primary", onClick: handleDownload, disabled: busy, children: "Download transparent PNG" })
    ] }),
    sheet && params && defaults && /* @__PURE__ */ jsxs("details", { className: "cc-adjust", children: [
      /* @__PURE__ */ jsx("summary", { children: "Adjust" }),
      /* @__PURE__ */ jsxs("div", { className: "cc-adjust-body", children: [
        SLIDERS.map(({ key, label, min, max, hint }) => /* @__PURE__ */ jsxs("div", { className: "cc-slider", children: [
          /* @__PURE__ */ jsx("label", { htmlFor: `cc-${level}-${key}`, children: label }),
          /* @__PURE__ */ jsxs("span", { className: "cc-slider-value", children: [
            params[key],
            " px"
          ] }),
          /* @__PURE__ */ jsx(
            "input",
            {
              id: `cc-${level}-${key}`,
              type: "range",
              min,
              max,
              step: 1,
              value: params[key],
              onChange: (event) => handleSlider(key, event.target.value)
            }
          ),
          /* @__PURE__ */ jsx("p", { className: "cc-slider-hint", children: hint })
        ] }, key)),
        /* @__PURE__ */ jsx("button", { type: "button", className: "action-btn secondary", onClick: handleReset, children: "Reset" })
      ] })
    ] })
  ] });
}
function pickParams(source) {
  return {
    thinRadius: source.thinRadius,
    bridgeGap: source.bridgeGap,
    outerMargin: source.outerMargin
  };
}
async function uploadFile(file) {
  const { supabase } = await import("./supabase-real.mjs");
  const safeName = (file.name || "pasted_image.png").replace(/[^a-zA-Z0-9_.-]/g, "_");
  const fileName = `${Date.now()}_${safeName}`;
  const { data, error } = await supabase.storage.from("renders").upload(fileName, file);
  if (error) {
    throw new Error(`Storage upload error: ${error.message}`);
  }
  const { data: publicUrlData } = supabase.storage.from("renders").getPublicUrl(data.path);
  return publicUrlData.publicUrl;
}
async function requestAiEdit(imageUrl, prompt, targetRatio, expandDirection) {
  const response = await fetch(IMAGE_EDIT_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      imageUrl,
      targetRatio,
      expandDirection,
      prompt,
      maskBase64: null,
      options: { targetRatio, expandDirection, hasMask: false },
      profileId: "maca"
    })
  });
  if (!response.ok) throw new Error(`The AI step answered with ${response.status}.`);
  const data = await response.json().catch(() => null);
  const resultUrl = resultUrlOf(data);
  if (!resultUrl) throw new Error("The AI step sent no picture.");
  return resultUrl;
}
async function pictureAddress(house, image) {
  if (house.file) return uploadFile(house.file);
  if (!house.url || !house.url.startsWith("blob:")) return house.url;
  const blob = await new Promise((resolve) => {
    const canvas = document.createElement("canvas");
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    canvas.getContext("2d").drawImage(image, 0, 0);
    canvas.toBlob(resolve, "image/png");
  });
  if (!blob) throw new Error("The picture could not be put in storage.");
  return uploadFile(new File([blob], "house-picture.png", { type: "image/png" }));
}
async function savedHouseAddress(house, image) {
  if (house.file || house.url.startsWith("blob:")) return pictureAddress(house, image);
  if (!house.url.startsWith("data:")) return house.url;
  const blob = await (await fetch(house.url)).blob();
  return uploadFile(new File([blob], "house-picture.png", { type: blob.type || "image/png" }));
}
async function uploadCutout(level, cutout) {
  const blob = await new Promise((resolve) => cutout.toBlob(resolve, "image/png"));
  if (!blob) throw new Error("The PNG could not be made.");
  return uploadFile(new File([blob], `level-${level}-plan.png`, { type: "image/png" }));
}
async function openSavedCard(id, profileId) {
  const { supabase } = await import("./supabase-real.mjs");
  const { data, error } = await supabase.from("renders").select("*").eq("id", id).maybeSingle();
  if (error || !data) throw new Error(SAVED_CARD_NOT_FOUND);
  const options = data.options;
  if (data.render_type !== CONCEPT_CARD || !options || options.kind !== CONCEPT_CARD) throw new Error(NOT_A_SAVED_CARD);
  if (data.profile_id && profileId && data.profile_id !== profileId) throw new Error(OTHER_PROFILE_CARD);
  const address = new URLSearchParams();
  Object.entries(options).forEach(([name, value]) => {
    if (name !== "kind" && value !== null && value !== void 0 && value !== "") address.set(name, String(value));
  });
  return address;
}
function numberParam(searchParams, name, min, max) {
  const raw = searchParams.get(name);
  if (raw === null || raw.trim() === "") return null;
  const value = Number(raw);
  return Number.isFinite(value) && value >= min && value <= max ? value : null;
}
function percentParam(searchParams, name, min, max) {
  const value = numberParam(searchParams, name, min, max);
  return value === null ? null : value / 100;
}
function putParam(params, name, value, usualValue, text) {
  if (value === usualValue) params.delete(name);
  else params.set(name, text);
}
function countTitleLines(context, layout, text) {
  if (!text || !context) return 1;
  try {
    context.font = layout.title.font;
    return wrapLines(context, text, layout.cardSize - layout.title.x - layout.title.x).length;
  } catch (err) {
    return 1;
  }
}
function drawHouseBase(context, share, cardSize) {
  const y = Math.round(share * cardSize);
  context.fillStyle = "rgba(0, 0, 0, 0.55)";
  context.fillRect(0, y - 2, cardSize, 4);
  context.fillStyle = "#DAA520";
  for (let x = 0; x < cardSize; x += 18) context.fillRect(x, y - 1, 10, 2);
}
function resultUrlOf(data) {
  if (!data) return null;
  if (typeof data === "string") return data.startsWith("http") ? data : null;
  if (Array.isArray(data)) return resultUrlOf(data[0]);
  return data.url || data.enhanced_image_url || null;
}
function pictureErrorMessage(err) {
  const message = err && err.message;
  return message === SERVER_BLOCKS_EXPORT ? message : PICTURE_NOT_LOADED;
}
function fileNameFromUrl(url) {
  try {
    return decodeURIComponent(new URL(url).pathname.split("/").pop() || "") || "";
  } catch (err) {
    return "";
  }
}
function loadImage(url, forExport = false) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    if (forExport) image.crossOrigin = "anonymous";
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error(PICTURE_NOT_LOADED));
    image.src = url;
  });
}
async function loadPictureFromWeb(url) {
  try {
    return await loadImage(url, true);
  } catch (err) {
    try {
      await loadImage(url);
    } catch (again) {
      throw new Error(PICTURE_NOT_LOADED);
    }
    throw new Error(SERVER_BLOCKS_EXPORT);
  }
}
function findRoofRowOfPicture(image) {
  const ratio = Math.min(1, ROOF_SCAN_WIDTH / image.naturalWidth);
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(image.naturalWidth * ratio));
  canvas.height = Math.max(1, Math.round(image.naturalHeight * ratio));
  try {
    const context = canvas.getContext("2d", { willReadFrequently: true });
    context.imageSmoothingQuality = "high";
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const row = findRoofRow(context.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height);
    return row === null ? null : row / ratio;
  } catch (err) {
    return null;
  }
}
async function loadTitleFont() {
  if (document.fonts && typeof document.fonts.load === "function") {
    await document.fonts.load(TITLE_FONT).catch(() => {
    });
  }
}
function downloadBlob(blob, fileName) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1e4);
}
function rgbaToCanvas(rgba, width, height) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  canvas.getContext("2d").putImageData(new ImageData(rgba, width, height), 0, 0);
  return canvas;
}
async function decodeSheet(source, maxSide) {
  const ownUrl = typeof source === "string" ? null : URL.createObjectURL(source);
  try {
    const image = ownUrl ? await loadImage(ownUrl) : await loadPictureFromWeb(source);
    const ratio = Math.min(1, maxSide / Math.max(image.naturalWidth, image.naturalHeight));
    const width = Math.max(1, Math.round(image.naturalWidth * ratio));
    const height = Math.max(1, Math.round(image.naturalHeight * ratio));
    let sheet = image;
    if (ratio < 1 && typeof createImageBitmap === "function") {
      try {
        sheet = await createImageBitmap(image, { resizeWidth: width, resizeHeight: height, resizeQuality: "high" });
      } catch (err) {
        sheet = image;
      }
    }
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    context.imageSmoothingQuality = "high";
    context.drawImage(sheet, 0, 0, width, height);
    if (sheet !== image) sheet.close();
    return { pixels: context.getImageData(0, 0, width, height).data, width, height };
  } finally {
    if (ownUrl) URL.revokeObjectURL(ownUrl);
  }
}
function maxSideForDevice() {
  const narrowScreen = Math.min(window.screen.width, window.screen.height) < 900;
  const phoneBrowser = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
  const littleMemory = typeof navigator.deviceMemory === "number" && navigator.deviceMemory < 8;
  return narrowScreen || phoneBrowser || littleMemory ? MAX_SIDE_SMALL : MAX_SIDE_DESKTOP;
}
function drawMaskPreview(canvas, mask, width, height) {
  if (!canvas) return;
  const full = document.createElement("canvas");
  full.width = width;
  full.height = height;
  const context = full.getContext("2d");
  const image = context.createImageData(width, height);
  for (let i = 0; i < mask.length; i++) {
    const o = i * 4;
    if (mask[i]) {
      image.data[o] = 255;
      image.data[o + 1] = 255;
      image.data[o + 2] = 255;
    }
    image.data[o + 3] = 255;
  }
  context.putImageData(image, 0, 0);
  drawScaled(canvas, full, width, height);
}
function drawScaled(canvas, source, width, height) {
  if (!canvas) return;
  const ratio = Math.min(1, PREVIEW_MAX_SIDE / Math.max(width, height));
  canvas.width = Math.max(1, Math.round(width * ratio));
  canvas.height = Math.max(1, Math.round(height * ratio));
  const context = canvas.getContext("2d");
  context.imageSmoothingQuality = "high";
  context.drawImage(source, 0, 0, canvas.width, canvas.height);
}
export {
  ConceptCard as default
};
