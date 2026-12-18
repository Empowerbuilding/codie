import { Fragment, jsx, jsxs } from "react/jsx-runtime";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { runFloorplanCutout, defaultParams } from "/home/node/.openclaw/workspace/repos/render-tool/src/lib/floorplanCutout.js";
const MAX_SIDE = 3600;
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
function ConceptCard() {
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
  const fileInputRef = useRef(null);
  const footprintCanvasRef = useRef(null);
  const cutoutCanvasRef = useRef(null);
  function applyParams(next) {
    paramsRef.current = next;
    setParams(next);
  }
  function openPicker() {
    fileInputRef.current.click();
  }
  function handleInput(event) {
    handleFile(event.target.files[0]);
    event.target.value = "";
  }
  function handleDrop(event) {
    event.preventDefault();
    setDragging(false);
    handleFile(event.dataTransfer.files[0]);
  }
  async function handleFile(file) {
    if (!file) return;
    const looksLikeImage = ACCEPTED_TYPES.includes(file.type) || /\.(png|jpe?g|webp)$/i.test(file.name);
    if (!looksLikeImage) {
      setError("Please choose a PNG, JPG or WebP image.");
      return;
    }
    const loadId = ++loadIdRef.current;
    runIdRef.current++;
    clearTimeout(debounceRef.current);
    setError(null);
    setResult(null);
    setBusy(true);
    try {
      const decoded = await decodeSheet(file, MAX_SIDE);
      if (loadId !== loadIdRef.current) return;
      if (sheetRef.current) URL.revokeObjectURL(sheetRef.current.url);
      sheetRef.current = { ...decoded, url: URL.createObjectURL(file) };
      setSheet({ name: file.name, url: sheetRef.current.url });
      const nextDefaults = defaultParams(decoded.width);
      setDefaults(nextDefaults);
      const nextParams = pickParams(nextDefaults);
      applyParams(nextParams);
      await runCutout(nextParams);
    } catch (err) {
      if (loadId === loadIdRef.current) {
        setError("That image could not be opened. Please try a PNG, JPG or WebP file.");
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
      setResult(outcome);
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
        workerRef.current = new Worker(new URL("../lib/floorplanCutout.worker.js", import.meta.url), { type: "module" });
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
    if (!result) return;
    const canvas = document.createElement("canvas");
    canvas.width = result.width;
    canvas.height = result.height;
    canvas.getContext("2d").putImageData(new ImageData(result.rgba, result.width, result.height), 0, 0);
    canvas.toBlob((blob) => {
      if (!blob) {
        setError("The PNG could not be created. Please try again.");
        return;
      }
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `${sheet.name.replace(/\.[^.]+$/, "") || "floor-plan"}-cutout.png`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1e4);
    }, "image/png");
  }
  useEffect(() => {
    const current = sheetRef.current;
    if (!result || !current) return;
    drawMaskPreview(footprintCanvasRef.current, result.footprint, current.width, current.height);
    drawRgbaPreview(cutoutCanvasRef.current, result.rgba, result.width, result.height);
  }, [result]);
  useEffect(() => () => {
    clearTimeout(debounceRef.current);
    if (workerRef.current) workerRef.current.terminate();
    workerRef.current = void 0;
    if (sheetRef.current) URL.revokeObjectURL(sheetRef.current.url);
  }, []);
  const holes = result ? result.stats.holes : 0;
  return /* @__PURE__ */ jsxs("div", { className: "cc-page", children: [
    /* @__PURE__ */ jsxs("header", { className: "cc-header", children: [
      /* @__PURE__ */ jsxs("div", { children: [
        /* @__PURE__ */ jsx("h1", { className: "title-gradient", children: "Concept Card" }),
        /* @__PURE__ */ jsx("p", { className: "subtitle-gradient cc-subtitle", children: "Floor Plan Cutout" })
      ] }),
      /* @__PURE__ */ jsx(Link, { to: "/", className: "action-btn secondary", children: "Back to Generator" })
    ] }),
    /* @__PURE__ */ jsx("p", { className: "cc-intro", children: "Upload a picture of a plan sheet. The floor plan is found, the rest of the page is removed, and you can download the plan as a transparent PNG. Nothing is uploaded: everything happens in this browser." }),
    /* @__PURE__ */ jsxs("section", { className: "cc-step", children: [
      /* @__PURE__ */ jsxs("h2", { className: "cc-step-title", children: [
        /* @__PURE__ */ jsx("span", { className: "cc-step-number", children: "1" }),
        "Plan sheet"
      ] }),
      !sheet && /* @__PURE__ */ jsxs(
        "div",
        {
          className: `cc-dropzone${dragging ? " cc-dragging" : ""}`,
          role: "button",
          tabIndex: 0,
          "aria-label": "Choose a plan sheet image",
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
          children: [
            /* @__PURE__ */ jsx("p", { className: "cc-dropzone-title", children: "Drop a plan sheet here" }),
            /* @__PURE__ */ jsx("p", { className: "cc-dropzone-hint", children: "or click to choose a PNG, JPG or WebP image" }),
            /* @__PURE__ */ jsx("span", { className: "action-btn secondary", children: "Choose image" })
          ]
        }
      ),
      sheet && /* @__PURE__ */ jsxs("div", { children: [
        /* @__PURE__ */ jsx("img", { className: "cc-sheet-image", src: sheet.url, alt: "Uploaded plan sheet" }),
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
      )
    ] }),
    error && /* @__PURE__ */ jsx("div", { className: "cc-notice", role: "alert", children: error }),
    sheet && /* @__PURE__ */ jsxs(Fragment, { children: [
      /* @__PURE__ */ jsxs("section", { className: "cc-step", children: [
        /* @__PURE__ */ jsxs("h2", { className: "cc-step-title", children: [
          /* @__PURE__ */ jsx("span", { className: "cc-step-number", children: "2" }),
          "Floor plan found"
        ] }),
        result ? /* @__PURE__ */ jsx("canvas", { ref: footprintCanvasRef, className: "cc-preview cc-preview-mask" }) : /* @__PURE__ */ jsx("p", { className: "cc-placeholder", children: busy ? "Working..." : "The floor plan could not be found on this sheet." })
      ] }),
      /* @__PURE__ */ jsxs("section", { className: "cc-step", children: [
        /* @__PURE__ */ jsxs("h2", { className: "cc-step-title", children: [
          /* @__PURE__ */ jsx("span", { className: "cc-step-number", children: "3" }),
          "Background removed"
        ] }),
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
          /* @__PURE__ */ jsx("label", { htmlFor: `cc-${key}`, children: label }),
          /* @__PURE__ */ jsxs("span", { className: "cc-slider-value", children: [
            params[key],
            " px"
          ] }),
          /* @__PURE__ */ jsx(
            "input",
            {
              id: `cc-${key}`,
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
async function decodeSheet(file, maxSide) {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const ratio = Math.min(1, maxSide / Math.max(image.naturalWidth, image.naturalHeight));
    const width = Math.max(1, Math.round(image.naturalWidth * ratio));
    const height = Math.max(1, Math.round(image.naturalHeight * ratio));
    let source = image;
    if (ratio < 1 && typeof createImageBitmap === "function") {
      try {
        source = await createImageBitmap(image, { resizeWidth: width, resizeHeight: height, resizeQuality: "high" });
      } catch (err) {
        source = image;
      }
    }
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    context.imageSmoothingQuality = "high";
    context.drawImage(source, 0, 0, width, height);
    if (source !== image) source.close();
    return { pixels: context.getImageData(0, 0, width, height).data, width, height };
  } finally {
    URL.revokeObjectURL(url);
  }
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
function drawRgbaPreview(canvas, rgba, width, height) {
  if (!canvas) return;
  const full = document.createElement("canvas");
  full.width = width;
  full.height = height;
  full.getContext("2d").putImageData(new ImageData(rgba, width, height), 0, 0);
  drawScaled(canvas, full, width, height);
}
function drawScaled(canvas, source, width, height) {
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
