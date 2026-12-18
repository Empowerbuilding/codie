// Prints the Python reference settings that match the JS defaults for a sheet
// width, so both run with the same size settings.
// Usage: node matched_params.mjs <width>
const { defaultParams } = await import('/home/node/.openclaw/workspace/repos/render-tool/src/lib/floorplanCutout.js')
const d = defaultParams(Number(process.argv[2]))
console.log(JSON.stringify({
  thin_radius: d.thinRadius, bridge_gap: d.bridgeGap, outer_margin: d.outerMargin,
  merge_radius: d.mergeRadius, wall_reach: d.wallReach, line_threshold: d.lineThreshold,
}))
