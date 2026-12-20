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
 * With `supabaseStub` on, nothing is sent anywhere: the Supabase client is replaced by a stand-in
 * of the same name in the build folder (supabase-stub.mjs, written by the flow test). The helper
 * that saves a row (saveRender in src/supabase.js) is the real one, running on that stand-in.
 */
export async function buildPage({ supabaseStub = false } = {}) {
  mkdirSync(BUILD, { recursive: true })
  let code = compile(path.join(REPO, 'src/pages/ConceptCard.jsx'))
    .replace(/from "\.\.\/lib\/([\w.]+)"/g, (_, name) => `from "${libUrl(name)}"`)
    .replace(/new URL\("\.\.\/lib\/([^"]+)", import\.meta\.url\)/g, (_, name) => `new URL("${libUrl(name)}")`)
    .replace(/new URL\("\.\.\/assets\/([^"]+)", import\.meta\.url\)/g, (_, name) => `new URL("${pathToFileURL(path.join(REPO, 'src/assets', name)).href}")`)
  if (supabaseStub) {
    // The page loads Supabase when it needs it (uploading, saving, opening a saved card)
    code = code.replaceAll('import("../supabase")', 'import("./supabase-real.mjs")')
    writeFileSync(path.join(BUILD, 'supabase-real.mjs'), realHelperOnStub())
  }
  writeFileSync(path.join(BUILD, 'ConceptCard.mjs'), code)

  const page = await import(pathToFileURL(path.join(BUILD, 'ConceptCard.mjs')).href)
  return page.default
}

/**
 * Compile the Library page and load it. Returns the loaded page component.
 * With `supabaseStub` on, its Supabase client is the stand-in in the build folder.
 */
export async function buildLibrary({ supabaseStub = false } = {}) {
  mkdirSync(BUILD, { recursive: true })
  let code = compile(path.join(REPO, 'src/pages/Library.jsx'))
  if (supabaseStub) code = code.replace('from "../supabase"', 'from "./supabase-stub.mjs"')
  writeFileSync(path.join(BUILD, 'Library.mjs'), code)

  const page = await import(pathToFileURL(path.join(BUILD, 'Library.mjs')).href)
  return page.default
}

/** One file of the repo as ES modules, without style sheets. */
function compile(file) {
  const code = execFileSync(path.join(REPO, 'node_modules/.bin/esbuild'), [file, '--loader:.jsx=jsx', '--jsx=automatic', '--format=esm'], { encoding: 'utf8' })
  return code.replace(/^import ".*\.css";$/gm, '')
}

/**
 * The real helper that saves a row (src/supabase.js), compiled for Node with its Supabase client
 * replaced by the stand-in. The stand-in is loaded when this helper is first loaded, which is when the
 * page first needs Supabase. By then the test has written the stand-in.
 */
function realHelperOnStub() {
  const code = execFileSync(path.join(REPO, 'node_modules/.bin/esbuild'), [path.join(REPO, 'src/supabase.js'), '--format=esm'], { encoding: 'utf8' })
  const withoutClient = code
    .replace('import { createClient } from "@supabase/supabase-js";', '')
    .replace(/^const supabaseUrl = .*$/m, '')
    .replace(/^const supabaseAnonKey = .*$/m, '')
  const patched = withoutClient.replace('createClient(supabaseUrl, supabaseAnonKey)', '(await import("./supabase-stub.mjs")).supabase')
  if (patched === withoutClient || /import\.meta\.env|createClient/.test(patched)) {
    throw new Error('build_page.mjs: src/supabase.js no longer looks as expected, so its client could not be replaced by the stand-in.')
  }
  return patched
}

function libUrl(name) {
  return pathToFileURL(path.join(REPO, 'src/lib', name.endsWith('.js') ? name : `${name}.js`)).href
}
