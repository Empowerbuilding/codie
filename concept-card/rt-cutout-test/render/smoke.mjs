// Extra check: render the page once on the server (no browser) to make sure the
// first render has no runtime errors and shows the expected texts.
import { createElement } from 'react'
import { renderToString } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { createRequire } from 'node:module'
const require = createRequire('/home/node/.openclaw/workspace/repos/render-tool/package.json')
const ConceptCard = (await import('./ConceptCard.mjs')).default

const html = renderToString(createElement(MemoryRouter, null, createElement(ConceptCard)))
const checks = ['Concept Card', 'Floor Plan Cutout', 'Plan sheet', 'Drop a plan sheet here', 'Choose image', 'Back to Generator',
  'type="file"', 'accept="image/png,image/jpeg,image/webp"', 'href="/"']
for (const c of checks) console.log(html.includes(c) ? 'found   ' : 'MISSING ', JSON.stringify(c))
console.log('not shown before upload (Step 2/3, download, sliders):',
  !html.includes('Floor plan found') && !html.includes('Background removed') && !html.includes('Download transparent PNG') && !html.includes('Adjust'))
console.log('html length', html.length)
