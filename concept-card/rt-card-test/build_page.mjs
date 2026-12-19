// Compiles the Concept Card page for the Node tests of this folder.
//
// esbuild is used the same way as for the syntax check (one file, no bundling).
// Afterwards a few import paths are pointed at files Node can open: style sheets
// are left out and the maths files get their full names.
import { execFileSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { fileURLToPath, pathToFileURL } from 'node:url'
import path from 'node:path'

export const REPO = fileURLToPath(new URL('../../repos/render-tool/', import.meta.url))
export const BUILD = fileURLToPath(new URL('./build/', import.meta.url))

/**
 * Compile the page and load it. Returns the loaded page component.
 * With `supabaseStub` on, the storage used by the AI step is replaced by a stand-in
 * of the same name in the build folder, so nothing is sent anywhere.
 */
export async function buildPage({ supabaseStub = false } = {}) {
  mkdirSync(BUILD, { recursive: true })
  let code = execFileSync(path.join(REPO, 'node_modules/.bin/esbuild'), [
    path.join(REPO, 'src/pages/ConceptCard.jsx'), '--loader:.jsx=jsx', '--jsx=automatic', '--format=esm',
  ], { encoding: 'utf8' })

  code = code
    .replace(/^import ".*\.css";$/gm, '')
    .replace(/from "\.\.\/lib\/([\w.]+)"/g, (_, name) => `from "${libUrl(name)}"`)
    .replace(/new URL\("\.\.\/lib\/([^"]+)", import\.meta\.url\)/g, (_, name) => `new URL("${libUrl(name)}")`)
    .replace(/new URL\("\.\.\/assets\/([^"]+)", import\.meta\.url\)/g, (_, name) => `new URL("${pathToFileURL(path.join(REPO, 'src/assets', name)).href}")`)
  if (supabaseStub) code = code.replace('import("../supabase")', 'import("./supabase-stub.mjs")')
  writeFileSync(path.join(BUILD, 'ConceptCard.mjs'), code)

  const page = await import(pathToFileURL(path.join(BUILD, 'ConceptCard.mjs')).href)
  return page.default
}

function libUrl(name) {
  return pathToFileURL(path.join(REPO, 'src/lib', name.endsWith('.js') ? name : `${name}.js`)).href
}
