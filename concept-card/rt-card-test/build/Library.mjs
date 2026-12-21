import { Fragment, jsx, jsxs } from "react/jsx-runtime";
import { useState, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { supabase } from "./supabase-stub.mjs";

function Library({ profileId }) {
  const [renders, setRenders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedRender, setSelectedRender] = useState(null);
  const navigate = useNavigate();
  const openModal = (render) => setSelectedRender(render);
  const closeModal = () => setSelectedRender(null);
  const isVideoRender = (render) => {
    const url = render?.enhanced_image_url || render?.original_image_url || "";
    return render?.render_type === "video" || /\.(mp4|webm|mov)(\?|$)/i.test(url);
  };
  const isConceptCard = (render) => render?.render_type === "concept-card" && render?.options?.kind === "concept-card";
  const handleLoadRender = (render) => {
    navigate(profileId === "maca" ? "/" : `/${profileId}`, { state: { loadRender: render } });
  };
  const handleOpenConceptCard = (render) => {
    const page = profileId === "maca" ? "/concept-card" : `/${profileId}/concept-card`;
    navigate(`${page}?render=${encodeURIComponent(render.id)}`);
  };
  const handleLoad = (render) => {
    if (isConceptCard(render)) handleOpenConceptCard(render);
    else handleLoadRender(render);
  };
  const handleLoadConceptCard = (render) => {
    const page = profileId === "maca" ? "/concept-card" : `/${profileId}/concept-card`;
    const picture = render?.enhanced_image_url || render?.original_image_url || "";
    navigate(`${page}?hero=${encodeURIComponent(picture)}`);
  };
  const canBeConceptCard = (render) => !isConceptCard(render) && !isVideoRender(render) && Boolean(render?.enhanced_image_url || render?.original_image_url);
  const handleEditRender = (render) => {
    navigate(profileId === "maca" ? "/" : `/${profileId}`, { state: { loadRender: render, intent: "edit" } });
  };
  const handleVideoRender = (render) => {
    navigate(profileId === "maca" ? "/" : `/${profileId}`, { state: { loadRender: render, intent: "video" } });
  };
  const handleStudioRender = (render) => {
    navigate(profileId === "maca" ? "/" : `/${profileId}`, { state: { loadRender: render, intent: "studio" } });
  };
  useEffect(() => {
    fetchRenders();
  }, [profileId]);
  const fetchRenders = async () => {
    try {
      setLoading(true);
      let query = supabase.from("renders").select("*").eq("is_favorited", true).order("created_at", { ascending: false });
      if (profileId) {
        query = query.eq("profile_id", profileId);
      }
      const { data, error } = await query;
      if (error) throw error;
      setRenders(data || []);
    } catch (err) {
      console.error("Error fetching renders:", err);
    } finally {
      setLoading(false);
    }
  };
  const toggleFavorite = async (id, currentStatus) => {
    try {
      const { error } = await supabase.from("renders").update({ is_favorited: !currentStatus }).eq("id", id);
      if (error) throw error;
      setRenders(renders.filter((r) => r.id !== id));
      window.dispatchEvent(new Event("libraryUpdated"));
      if (selectedRender && selectedRender.id === id) {
        closeModal();
      }
    } catch (err) {
      console.error("Error toggling favorite:", err);
    }
  };
  return /* @__PURE__ */ jsxs("div", { className: "library-container", children: [
    /* @__PURE__ */ jsxs("header", { className: "library-header", children: [
      /* @__PURE__ */ jsx("h1", { children: profileId === "maca" ? "My Idea Library" : `${profileId}'s Idea Library` }),
      /* @__PURE__ */ jsx(Link, { to: profileId === "maca" ? "/" : `/${profileId}`, className: "back-link", children: "\u2190 Back to Generator" })
    ] }),
    loading ? /* @__PURE__ */ jsx("p", { children: "Loading library..." }) : renders.length === 0 ? /* @__PURE__ */ jsx("p", { children: "No renders found yet. Go make some!" }) : /* @__PURE__ */ jsx("div", { className: "gallery-grid", children: renders.map((render) => /* @__PURE__ */ jsxs("div", { className: "gallery-card", children: [
      /* @__PURE__ */ jsx("div", { className: "image-wrapper", onClick: () => openModal(render), style: { cursor: "pointer", position: "relative" }, children: isVideoRender(render) ? /* @__PURE__ */ jsxs(Fragment, { children: [
        /* @__PURE__ */ jsx(
          "video",
          {
            src: render.enhanced_image_url || render.original_image_url,
            muted: true,
            loop: true,
            playsInline: true,
            preload: "metadata",
            onMouseEnter: (e) => e.target.play().catch(() => {
            }),
            onMouseLeave: (e) => {
              e.target.pause();
              e.target.currentTime = 0;
            },
            style: { width: "100%", display: "block" }
          }
        ),
        /* @__PURE__ */ jsx("span", { style: { position: "absolute", top: "8px", left: "8px", background: "rgba(0,0,0,0.7)", color: "white", borderRadius: "12px", padding: "2px 10px", fontSize: "12px", pointerEvents: "none" }, children: "\u25B6 Video" })
      ] }) : /* @__PURE__ */ jsx("img", { src: render.enhanced_image_url || render.original_image_url, alt: "Render" }) }),
      /* @__PURE__ */ jsxs("div", { className: "gallery-card-details", children: [
        /* @__PURE__ */ jsx("span", { className: "badge", children: render.render_type }),
        /* @__PURE__ */ jsx("p", { className: "date", children: new Date(render.created_at).toLocaleDateString() }),
        /* @__PURE__ */ jsx("button", { className: "badge", style: { background: "#B8860B", color: "white", cursor: "pointer", border: "none", marginLeft: "10px" }, onClick: (e) => {
          e.stopPropagation();
          handleLoad(render);
        }, children: "Load \u21BB" }),
        /* @__PURE__ */ jsxs("div", { className: "prompt-tooltip", children: [
          /* @__PURE__ */ jsx("span", { className: "prompt-icon", children: "\u{1F4DD}" }),
          /* @__PURE__ */ jsx("div", { className: "prompt-content", children: render.prompt })
        ] })
      ] })
    ] }, render.id)) }),
    selectedRender && /* @__PURE__ */ jsx("div", { className: "modal-overlay", onClick: closeModal, children: /* @__PURE__ */ jsxs("div", { className: "modal-content modal-content-with-info", onClick: (e) => e.stopPropagation(), children: [
      /* @__PURE__ */ jsx("button", { className: "modal-close", onClick: closeModal, children: "\u2715" }),
      /* @__PURE__ */ jsx("div", { className: "modal-image-container", children: isVideoRender(selectedRender) ? /* @__PURE__ */ jsx(
        "video",
        {
          src: selectedRender.enhanced_image_url || selectedRender.original_image_url,
          controls: true,
          autoPlay: true,
          loop: true,
          playsInline: true,
          className: "modal-image"
        }
      ) : /* @__PURE__ */ jsx("img", { src: selectedRender.enhanced_image_url || selectedRender.original_image_url, alt: "Enlarged render", className: "modal-image" }) }),
      /* @__PURE__ */ jsxs("div", { className: "modal-info-container", children: [
        /* @__PURE__ */ jsx("h2", { style: { marginTop: 0, marginBottom: "10px" }, children: "Render Info" }),
        /* @__PURE__ */ jsxs("div", { className: "info-row", children: [
          /* @__PURE__ */ jsx("strong", { children: "Type:" }),
          " ",
          /* @__PURE__ */ jsx("span", { className: "badge", children: selectedRender.render_type })
        ] }),
        /* @__PURE__ */ jsxs("div", { className: "info-row", children: [
          /* @__PURE__ */ jsx("strong", { children: "Date:" }),
          " ",
          new Date(selectedRender.created_at).toLocaleDateString()
        ] }),
        /* @__PURE__ */ jsxs("div", { className: "info-section", children: [
          /* @__PURE__ */ jsx("strong", { children: "Prompt Used:" }),
          /* @__PURE__ */ jsx("div", { className: "info-box prompt-box", style: { maxHeight: "100px", overflowY: "auto" }, children: selectedRender.prompt || "No custom prompt text" })
        ] }),
        /* @__PURE__ */ jsxs("div", { className: "modal-actions", children: [
          /* @__PURE__ */ jsx(
            "button",
            {
              className: "modal-download-btn",
              onClick: async (e) => {
                e.stopPropagation();
                const url = selectedRender.enhanced_image_url || selectedRender.original_image_url;
                try {
                  const response = await fetch(url);
                  const blob = await response.blob();
                  const blobUrl = URL.createObjectURL(blob);
                  const link = document.createElement("a");
                  link.href = blobUrl;
                  link.download = `barnhaus-render-${Date.now()}.${isVideoRender(selectedRender) ? "mp4" : "png"}`;
                  document.body.appendChild(link);
                  link.click();
                  document.body.removeChild(link);
                  URL.revokeObjectURL(blobUrl);
                } catch (err) {
                  console.error("Download failed", err);
                  window.open(url, "_blank");
                }
              },
              children: isVideoRender(selectedRender) ? "Download Video \u{1F4BE}" : "Download Image \u{1F4BE}"
            }
          ),
          /* @__PURE__ */ jsx(
            "button",
            {
              className: "modal-load-btn",
              onClick: (e) => {
                e.stopPropagation();
                closeModal();
                handleLoad(selectedRender);
              },
              children: isConceptCard(selectedRender) ? "\u{1F3B4} Open Concept Card \u21BB" : "Load to Generator \u21BB"
            }
          ),
          canBeConceptCard(selectedRender) && /* @__PURE__ */ jsx(
            "button",
            {
              className: "modal-load-btn",
              onClick: (e) => {
                e.stopPropagation();
                closeModal();
                handleLoadConceptCard(selectedRender);
              },
              children: "\u{1F3B4} Concept Card \u21BB"
            }
          ),
          !isVideoRender(selectedRender) && !isConceptCard(selectedRender) && /* @__PURE__ */ jsx(
            "button",
            {
              className: "modal-load-btn",
              style: { background: "#1E90FF", color: "white" },
              onClick: (e) => {
                e.stopPropagation();
                closeModal();
                handleEditRender(selectedRender);
              },
              children: "\u2728 Edit / Square Up"
            }
          ),
          !isVideoRender(selectedRender) && !isConceptCard(selectedRender) && /* @__PURE__ */ jsx(
            "button",
            {
              className: "modal-load-btn",
              style: { background: "#8A2BE2", color: "white" },
              onClick: (e) => {
                e.stopPropagation();
                closeModal();
                handleVideoRender(selectedRender);
              },
              children: "\u{1F3AC} Load to Video"
            }
          ),
          !isVideoRender(selectedRender) && !isConceptCard(selectedRender) && /* @__PURE__ */ jsx(
            "button",
            {
              className: "modal-load-btn",
              style: { background: "#d4af37", color: "#111" },
              onClick: (e) => {
                e.stopPropagation();
                closeModal();
                handleStudioRender(selectedRender);
              },
              children: "\u2726 Load to Studio"
            }
          ),
          /* @__PURE__ */ jsx(
            "button",
            {
              className: "modal-load-btn",
              style: { background: "#dc3545", color: "white" },
              onClick: (e) => {
                e.stopPropagation();
                toggleFavorite(selectedRender.id, selectedRender.is_favorited);
              },
              children: "\u{1F5D1}\uFE0F Remove from Library"
            }
          )
        ] }),
        selectedRender.options && Object.keys(selectedRender.options).length > 0 && /* @__PURE__ */ jsxs("details", { className: "info-section options-details", style: { background: "#2a2a2a", padding: "12px", borderRadius: "6px", border: "1px solid #333", marginTop: "5px" }, children: [
          /* @__PURE__ */ jsx("summary", { style: { cursor: "pointer", fontWeight: "bold", outline: "none", color: "#ddd" }, children: "Styles & Options Checked \u25BE" }),
          /* @__PURE__ */ jsxs("div", { className: "options-tags", style: { marginTop: "12px" }, children: [
            Object.keys(selectedRender.options).filter((k) => selectedRender.options[k] && !["kind", "hero", "cut1", "cut2", "aiSteps"].includes(k)).map((key) => /* @__PURE__ */ jsx("span", { className: "badge option-badge", children: key }, key)),
            Object.keys(selectedRender.options).filter((k) => selectedRender.options[k] && !["kind", "hero", "cut1", "cut2", "aiSteps"].includes(k)).length === 0 && /* @__PURE__ */ jsx("span", { style: { opacity: 0.5, fontSize: "0.9rem" }, children: "None" })
          ] })
        ] })
      ] })
    ] }) })
  ] });
}
export {
  Library as default
};
