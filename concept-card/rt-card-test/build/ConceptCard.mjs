import { Fragment, jsx, jsxs } from "react/jsx-runtime";
import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { runFloorplanCutout, defaultParams } from "file:///home/node/.openclaw/workspace/repos/render-tool/src/lib/floorplanCutout.js";
import { computeLayout, defaultPlanWidth, findRoofRow } from "file:///home/node/.openclaw/workspace/repos/render-tool/src/lib/conceptCardLayout.js";
import { paintCard } from "file:///home/node/.openclaw/workspace/repos/render-tool/src/lib/conceptCardPaint.js";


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
const LOGO_URL = new URL("file:///home/node/.openclaw/workspace/repos/render-tool/src/assets/concept-card-logo.png").href;
const TITLE_FONT = "italic bold 122px Bitter";
const NOT_AN_IMAGE = "Please choose a PNG, JPG or WebP image.";
const SHEET_NOT_OPENED = "That image could not be opened. Please try a PNG, JPG or WebP file.";
const PICTURE_NOT_LOADED = "That picture could not be loaded. Its address may be wrong. You can also save it to your computer and upload it here.";
const SERVER_BLOCKS_EXPORT = "That picture's server does not allow export. Save the picture to your computer and upload it here instead.";
const AI_FAILED = "The AI step did not finish. Your picture is unchanged. Please try again.";
const PNG_FAILED = "The PNG could not be created. Please try again.";
function ConceptCard() {
  const [searchParams] = useSearchParams();
  const [query] = useState(() => ({
    hero: searchParams.get("hero"),
    plan1: searchParams.get("plan1"),
    plan2: searchParams.get("plan2")
  }));
  const [title, setTitle] = useState(() => searchParams.get("title") || "");
  const [house, setHouse] = useState(null);
  const [zoom, setZoom] = useState(1.18);
  const [roofAt, setRoofAt] = useState(0.18);
  const [houseLoading, setHouseLoading] = useState(false);
  const [extending, setExtending] = useState(false);
  const [houseError, setHouseError] = useState(null);
  const [draggingHouse, setDraggingHouse] = useState(false);
  const houseImageRef = useRef(null);
  const houseOwnUrlRef = useRef(null);
  const houseInputRef = useRef(null);
  const houseLoadRef = useRef(0);
  const houseBusy = houseLoading || extending;
  async function loadHouse(source) {
    const loadId = ++houseLoadRef.current;
    setHouseLoading(true);
    setHouseError(null);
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
      const response = await fetch(IMAGE_EDIT_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          imageUrl,
          targetRatio: "1:1",
          expandDirection: "bottom",
          prompt: "",
          maskBase64: null,
          options: { targetRatio: "1:1", expandDirection: "bottom", hasMask: false },
          profileId: "maca"
        })
      });
      if (!response.ok) throw new Error(`The AI step answered with ${response.status}.`);
      const data = await response.json().catch(() => null);
      const resultUrl = resultUrlOf(data);
      if (!resultUrl) throw new Error("The AI step sent no picture.");
      if (loadId !== houseLoadRef.current) return;
      await loadHouse({ url: resultUrl, name: "House picture extended by AI" });
    } catch (err) {
      if (loadId !== houseLoadRef.current) return;
      console.error("Concept Card: the AI step failed.", err);
      setHouseError(AI_FAILED);
    } finally {
      setExtending(false);
    }
  }
  const [showLevel2, setShowLevel2] = useState(() => Boolean(query.plan2));
  const [cutouts, setCutouts] = useState([null, null]);
  const [planSizeSetting, setPlanSizeSetting] = useState(null);
  const cutoutPictureRef = useRef([null, null]);
  function handleCutout(level, canvas, size) {
    cutoutPictureRef.current[level - 1] = canvas;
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
  const [planBottom, setPlanBottom] = useState(0.91);
  const [exporting, setExporting] = useState(null);
  const [cardError, setCardError] = useState(null);
  const [logoReady, setLogoReady] = useState(false);
  const [titleFontReady, setTitleFontReady] = useState(false);
  const cardCanvasRef = useRef(null);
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
      plans,
      planWidth: planSize,
      planBottom,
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
  useEffect(() => {
    const canvas = cardCanvasRef.current;
    if (!canvas) return;
    const { layout, layers } = cardOf(CARD_PREVIEW_SIZE);
    paintCard(canvas.getContext("2d"), layout, layers);
  });
  async function handleDownload(size) {
    if (exporting) return;
    setExporting(size);
    setCardError(null);
    try {
      if (document.fonts && typeof document.fonts.load === "function") {
        await document.fonts.load(TITLE_FONT).catch(() => {
        });
      }
      const canvas = document.createElement("canvas");
      canvas.width = size;
      canvas.height = size;
      const { layout, layers } = cardOf(size);
      paintCard(canvas.getContext("2d"), layout, layers);
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
      if (!blob) throw new Error("No PNG was made.");
      downloadBlob(blob, `concept-card-${size}.png`);
    } catch (err) {
      console.error("Concept Card: the PNG could not be made.", err);
      setCardError(PNG_FAILED);
    } finally {
      setExporting(null);
    }
  }
  useEffect(() => {
    if (query.hero) loadHouse({ url: query.hero, name: fileNameFromUrl(query.hero) || "House picture" });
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
          /* @__PURE__ */ jsx("p", { className: "cc-slider-hint", children: "Optional. Asks the AI to add more picture below the house, so the house can sit higher on the card. The AI result is used as it comes and replaces this picture." })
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
      ] }),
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
            hint: "Where the roof line sits, counted from the top of the card. A higher number moves the house down."
          }
        )
      ] })
    ] }),
    /* @__PURE__ */ jsxs("section", { className: "cc-step", children: [
      /* @__PURE__ */ jsxs("h2", { className: "cc-step-title", children: [
        /* @__PURE__ */ jsx("span", { className: "cc-step-number", children: "2" }),
        "Floor plans"
      ] }),
      /* @__PURE__ */ jsx("p", { className: "cc-placeholder", children: "Upload the plan sheet of each level. Level 1 is the first plan, Level 2 the second. A one-story house needs only Level 1." }),
      /* @__PURE__ */ jsx(PlanSlot, { level: 1, initialUrl: query.plan1, onChange: (canvas, size) => handleCutout(1, canvas, size) }),
      showLevel2 ? /* @__PURE__ */ jsx(
        PlanSlot,
        {
          level: 2,
          initialUrl: query.plan2,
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
          /* @__PURE__ */ jsx("canvas", { ref: cardCanvasRef, className: "cc-card-preview", width: CARD_PREVIEW_SIZE, height: CARD_PREVIEW_SIZE }),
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
          /* @__PURE__ */ jsx(
            CardSlider,
            {
              label: "Floor plan size",
              display: `${Math.round(planSize * 100)}%`,
              min: 30,
              max: 70,
              step: 1,
              value: Math.round(planSize * 100),
              onChange: (value) => setPlanSizeSetting(value / 100),
              hint: "Width of one floor plan, as a share of the card. It starts at 46% with one plan and 44% with two."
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
          /* @__PURE__ */ jsxs("div", { className: "cc-buttons", children: [
            /* @__PURE__ */ jsx("button", { type: "button", className: "action-btn primary", onClick: () => handleDownload(1280), disabled: exporting !== null, children: exporting === 1280 ? "Working..." : "Download PNG 1280" }),
            /* @__PURE__ */ jsx("button", { type: "button", className: "action-btn primary", onClick: () => handleDownload(2048), disabled: exporting !== null, children: exporting === 2048 ? "Working..." : "Download PNG 2048" })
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
function PlanSlot({ level, initialUrl, onChange, onRemove }) {
  const [sheet, setSheet] = useState(null);
  const [params, setParams] = useState(null);
  const [defaults, setDefaults] = useState(null);
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [dragging, setDragging] = useState(false);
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
  }, []);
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
      await runCutout(nextParams);
    } catch (err) {
      if (loadId === loadIdRef.current) {
        setError(fromWeb ? pictureErrorMessage(err) : SHEET_NOT_OPENED);
      }
    } finally {
      if (loadId === loadIdRef.current) setBusy(false);
    }
  }
  async function runCutout(nextParams) {
    const current = sheetRef.current;
    if (!current) return;
    const id = ++runIdRef.current;
    setBusy(true);
    setError(null);
    try {
      const outcome = await computeCutout(current.pixels, current.width, current.height, nextParams);
      if (id !== runIdRef.current) return;
      outcomeRef.current = outcome;
      setResult({ width: outcome.width, height: outcome.height, holes: outcome.stats.holes });
    } catch (err) {
      if (id !== runIdRef.current) return;
      setError(err && err.message ? err.message : "Something went wrong while cutting out the plan.");
    } finally {
      if (id === runIdRef.current) setBusy(false);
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
    const next = { ...paramsRef.current, [key]: Number(value) };
    applyParams(next);
    clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => runCutout(next), SLIDER_DELAY_MS);
  }
  function handleReset() {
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
        result ? /* @__PURE__ */ jsx("canvas", { ref: footprintCanvasRef, className: "cc-preview cc-preview-mask" }) : /* @__PURE__ */ jsx("p", { className: "cc-placeholder", children: busy ? "Working..." : "The floor plan could not be found on this sheet." })
      ] }),
      /* @__PURE__ */ jsxs("div", { children: [
        /* @__PURE__ */ jsx("h4", { className: "cc-sub-title", children: "Background removed" }),
        result ? /* @__PURE__ */ jsx("div", { className: "cc-dark-card", children: /* @__PURE__ */ jsx("canvas", { ref: cutoutCanvasRef, className: "cc-preview" }) }) : /* @__PURE__ */ jsx("p", { className: "cc-placeholder", children: busy ? "Working..." : "There is nothing to show yet." })
      ] })
    ] }),
    sheet && busy && /* @__PURE__ */ jsxs("p", { className: "cc-working", children: [
      /* @__PURE__ */ jsx("span", { className: "spinner" }),
      " Working..."
    ] }),
    result && /* @__PURE__ */ jsxs("div", { className: "cc-result", children: [
      /* @__PURE__ */ jsxs("p", { className: `cc-check ${holes === 0 ? "cc-check-ok" : "cc-check-warn"}`, children: [
        "Inside check: ",
        holes,
        " cut-out spot",
        holes === 1 ? "" : "s",
        holes !== 0 && /* @__PURE__ */ jsx("span", { className: "cc-check-hint", children: 'Try a higher "Gap to close" or a smaller "White edge" in Adjust.' })
      ] }),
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
  const { supabase } = await import("../supabase");
  const safeName = (file.name || "pasted_image.png").replace(/[^a-zA-Z0-9_.-]/g, "_");
  const fileName = `${Date.now()}_${safeName}`;
  const { data, error } = await supabase.storage.from("renders").upload(fileName, file);
  if (error) {
    throw new Error(`Storage upload error: ${error.message}`);
  }
  const { data: publicUrlData } = supabase.storage.from("renders").getPublicUrl(data.path);
  return publicUrlData.publicUrl;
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
