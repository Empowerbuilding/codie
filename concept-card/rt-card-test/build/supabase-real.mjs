


const supabase = (await import("./supabase-stub.mjs")).supabase;
async function saveRender({ renderType, originalImageUrl, enhancedImageUrl, prompt, options = {}, metadata = {}, isFavorited = false }) {
  const profileId = metadata.profile_id || null;
  try {
    const { data, error } = await supabase.from("renders").insert({
      render_type: renderType,
      original_image_url: originalImageUrl || null,
      enhanced_image_url: enhancedImageUrl || null,
      prompt: prompt || null,
      options,
      profile_id: profileId,
      metadata,
      is_favorited: isFavorited
    }).select();
    if (error) throw error;
    return data && data.length > 0 ? data[0] : null;
  } catch (err) {
    console.warn("[renders] Failed to save render:", err.message);
    return null;
  }
}
export {
  saveRender,
  supabase
};
