/**
 * Host registration for the skin-center bundle edition, carrier-agnostic:
 *
 * - the pre-paint index bootstrap rides the shared `webserver/index-inject`
 *   table, which the web webserver and the desktop host both emit before
 *   rendering index.html;
 * - every data route registers on the connection service's exact-route Fetch
 *   registry (`/api/...`), which the web carrier bridges onto HTTP and the
 *   desktop carrier dispatches from the shell's `dsh-app://` protocol.
 *
 * One code path serves both carriers — no host source patches, and no
 * dependency on a listening socket.
 */

import type { Context } from '@deepseek-ai/cordis'
import type { IndexInjection } from '@deepseek-ai/dsh-host-webserver'
import { readFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { bootSkinRows, SKIN_CSS_ROUTE } from './boot-skin.ts'
import { handleSkinImage, handleSkinUpload } from './skin-store.ts'
import { SKIN_UPLOAD_ROUTE } from './skins/custom.ts'
import { handleSelectionGet, handleSelectionPost, getCachedSelection, readSelection } from './selection-store.ts'
import { readdir, readFile as readFileCb } from 'node:fs/promises'
import { handleUpdateCheck } from './update-check.ts'
import { UPDATE_CHECK_ROUTE } from './update-contract.ts'

/** Route the durable skin selection rides on. */
export const SELECTION_ROUTE = '/api/skin-center/selection'

const here = dirname(fileURLToPath(import.meta.url))

/** The skin stylesheet the build concatenates next to this file. */
const SKIN_CSS_PATH = join(here, 'skins.css')

/** Background images live in the shipped package tree. */
const ASSETS_DIR = join(here, '..', 'src', 'styles', 'skins', 'assets')
/** Exact route serving one shipped background image, selected by `?name=`. */
const ASSETS_ROUTE = '/api/skin-center/asset'
/** The exportable pack: every shipped theme JSON. */
const THEMES_ROUTE = '/api/skin-center/themes.json'

/** Filenames the asset route will serve: ours, flat, no separators. */
const ASSET_NAME = /^[A-Za-z0-9][A-Za-z0-9._-]*$/
const IMAGE_TYPES: Record<string, string> = {
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
}

/**
 * The slice of the connection service this plugin registers against. Declared
 * locally (not imported) so the bundle pins no host package version here.
 */
interface SkinConnection {
  readonly fetch: {
    register(route: {
      readonly path: string
      readonly methods: readonly ('GET' | 'HEAD' | 'POST')[]
      readonly requestBody: 'buffered'
      readonly fetch: (request: Request) => Promise<Response>
    }): () => Promise<void>
  }
}

/** Wrap one fetch handler so a throw becomes a 500 instead of a stuck request. */
function guard(handler: (request: Request) => Promise<Response>): (request: Request) => Promise<Response> {
  return async (request) => {
    try {
      return await handler(request)
    } catch {
      return new Response(null, { status: 500 })
    }
  }
}

/** Serve one package-relative file with a hard content-type map. */
async function serveFile(path: string, type: string): Promise<Response> {
  try {
    const body = await readFile(path)
    return new Response(new Uint8Array(body), {
      headers: { 'content-type': type, 'cache-control': 'no-cache' },
    })
  } catch {
    return new Response(null, { status: 404 })
  }
}

/**
 * Serve one shipped background image, selected by `?name=`. The allowlist
 * pattern cannot express a path separator, so the name resolves inside the
 * assets directory by construction.
 */
async function handleAsset(request: Request): Promise<Response> {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return new Response(null, { status: 405, headers: { allow: 'GET, HEAD' } })
  }
  const name = new URL(request.url).searchParams.get('name') ?? ''
  const dot = name.lastIndexOf('.')
  if (!ASSET_NAME.test(name) || dot <= 0) return new Response(null, { status: 404 })
  const type = IMAGE_TYPES[name.slice(dot)]
  if (type === undefined) return new Response(null, { status: 404 })
  const res = await serveFile(join(ASSETS_DIR, name), type)
  return request.method === 'HEAD' ? new Response(null, { status: res.status, headers: res.headers }) : res
}

/** Serve the concatenated skin stylesheet. */
function handleSkinCss(): Promise<Response> {
  return serveFile(SKIN_CSS_PATH, 'text/css; charset=utf-8')
}

/**
 * Serve the exportable pack: every shipped theme JSON, `$schema` stripped.
 */
async function handleThemes(): Promise<Response> {
  const dir = join(here, '..', 'src', 'styles', 'skins', 'themes')
  const files = (await readdir(dir)).filter(f => f.endsWith('.json') && !f.startsWith('_'))
  const themes = []
  for (const file of files) {
    try {
      const parsed = JSON.parse(await readFileCb(join(dir, file), 'utf8')) as Record<string, unknown>
      delete parsed.$schema
      themes.push(parsed)
    } catch { /* skip unreadable */ }
  }
  return Response.json({ version: 1, skins: themes }, { headers: { 'cache-control': 'no-cache' } })
}

/** The selection route owns GET (read) and POST (patch) in one exact path. */
async function handleSelection(request: Request): Promise<Response> {
  return request.method === 'POST' ? handleSelectionPost(request) : handleSelectionGet()
}

/**
 * Register the pre-paint index rows and the data routes.
 *
 * The index rows go through the `webserver/index-inject` event both carriers
 * emit; the routes go through the connection service's exact-route Fetch
 * registry, which the web carrier bridges onto HTTP and the desktop carrier
 * dispatches from `dsh-app://`.
 * @param ctx - Host context.
 */
export function apply(ctx: Context): void {
  // The bootstrap rows are gathered per index render; seed the cache before
  // the first response so the rows read the durable selection, not defaults.
  void readSelection()
  ctx.on('webserver/index-inject', (rows: IndexInjection[]) => {
    try {
      const selection = getCachedSelection()
      rows.push(...bootSkinRows(selection.skin, selection.customSkin))
    } catch (error) {
      // A broken bootstrap must never take the whole index response down with
      // it: log and render without the skin rows instead.
      console.error('[dsh-skin-center] boot rows failed:', error)
    }
  })

  ctx.inject(['connection'], (connectionCtx) => {
    const connection = Reflect.get(connectionCtx, 'connection') as SkinConnection | undefined
    if (connection === undefined) {
      throw new Error('dsh-skin-center: connection service unavailable')
    }
    connection.fetch.register({
      path: SELECTION_ROUTE,
      methods: ['GET', 'POST'],
      requestBody: 'buffered',
      fetch: guard(handleSelection),
    })
    connection.fetch.register({
      path: SKIN_UPLOAD_ROUTE,
      methods: ['POST'],
      requestBody: 'buffered',
      fetch: guard(handleSkinUpload),
    })
    connection.fetch.register({
      path: '/api/skin-center/skin-image',
      methods: ['GET', 'HEAD'],
      requestBody: 'buffered',
      fetch: guard(handleSkinImage),
    })
    connection.fetch.register({
      path: ASSETS_ROUTE,
      methods: ['GET', 'HEAD'],
      requestBody: 'buffered',
      fetch: guard(handleAsset),
    })
    connection.fetch.register({
      path: UPDATE_CHECK_ROUTE,
      methods: ['GET'],
      requestBody: 'buffered',
      fetch: guard(handleUpdateCheck),
    })
    connection.fetch.register({
      path: SKIN_CSS_ROUTE,
      methods: ['GET'],
      requestBody: 'buffered',
      fetch: guard(handleSkinCss),
    })
    connection.fetch.register({
      path: THEMES_ROUTE,
      methods: ['GET'],
      requestBody: 'buffered',
      fetch: guard(handleThemes),
    })
  })
}
