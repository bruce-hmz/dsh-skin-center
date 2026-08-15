/**
 * Host registration for the skin-center bundle edition: the pre-paint index
 * bootstrap, the skin selection routes (own persistence — the browser settings
 * RPC allowlists product namespaces only), the custom skin's image store
 * routes, the update check route, and the static routes serving the generated
 * skin stylesheet and its background assets — all out-of-tree, no host source
 * patches.
 */

import type { IncomingMessage, ServerResponse } from 'node:http'
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-host-webserver'
import { readFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { injectBootSkin, SKIN_CSS_ROUTE } from './boot-skin.ts'
import { handleSkinImage, handleSkinUpload } from './skin-store.ts'
import { SKIN_IMAGE_ROUTE, SKIN_UPLOAD_ROUTE } from './skins/custom.ts'
import { handleSelectionGet, handleSelectionPost, getCachedSelection, readSelection } from './selection-store.ts'
import { readdir, readFile as readFileCb } from 'node:fs/promises'
import { handleUpdateCheck } from './update-check.ts'
import { UPDATE_CHECK_ROUTE } from './update-contract.ts'

/** Route the durable skin selection rides on. */
export const SELECTION_ROUTE = '/api/skin-center/selection'

const here = dirname(fileURLToPath(import.meta.url))

/** Serve one package-relative file with a hard content-type map. */
async function serveFile(res: ServerResponse, path: string, type: string): Promise<void> {
  try {
    const body = await readFile(path)
    res.writeHead(200, { 'content-type': type, 'cache-control': 'no-cache' })
    res.end(body)
  } catch {
    res.writeHead(404)
    res.end()
  }
}

/** The skin stylesheet the build concatenates next to this file. */
const SKIN_CSS_PATH = join(here, 'skins.css')

/** Background images live in the shipped package tree. */
const ASSETS_DIR = join(here, '..', 'src', 'styles', 'skins', 'assets')
// No trailing slash: the webserver's prefix match is pathname.startsWith(prefix + '/').
const ASSETS_PREFIX = '/dsh-skins/assets'
const IMAGE_TYPES: Record<string, string> = {
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
}

/** Wrap one handler so a sync throw becomes a 500 instead of a dropped socket. */
function guard(handler: (req: IncomingMessage, res: ServerResponse) => unknown) {
  return (req: IncomingMessage, res: ServerResponse): void => {
    void Promise.resolve(handler(req, res)).catch(() => {
      if (!res.headersSent) res.writeHead(500)
      res.end()
    })
  }
}

/**
 * Register the pre-paint index transform, the selection/image/update routes,
 * and the static skin asset routes when the webserver service is composed.
 * @param ctx - Host context that may acquire the HTTP service.
 */
export function apply(ctx: Context): void {
  ctx.inject(['webServer'], (httpCtx) => {
    // The index tap is synchronous; seed the cache before the first response.
    void readSelection()
    httpCtx.effect(
      () => httpCtx.webServer.tapIndex((html: string) => {
        try {
          const selection = getCachedSelection()
          return injectBootSkin(html, selection.skin, selection.customSkin)
        } catch (error) {
          // A broken boot transform must never take the whole index response
          // down with it: log and serve the untapped page instead.
          console.error('[dsh-skin-center] boot tap failed:', error)
          return html
        }
      }),
      'skin-center: initial skin bootstrap',
    )
    httpCtx.effect(
      () => httpCtx.webServer.register({
        kind: 'exact', path: SELECTION_ROUTE,
        handler: guard((req, res) => req.method === 'POST' ? handleSelectionPost(req, res) : handleSelectionGet(req, res)),
      }),
      'skin-center: selection route',
    )
    httpCtx.effect(
      () => httpCtx.webServer.register({ kind: 'exact', path: SKIN_UPLOAD_ROUTE, handler: handleSkinUpload }),
      'skin-center: skin image upload',
    )
    httpCtx.effect(
      () => httpCtx.webServer.register({ kind: 'prefix', path: SKIN_IMAGE_ROUTE, handler: handleSkinImage }),
      'skin-center: skin image route',
    )
    httpCtx.effect(
      () => httpCtx.webServer.register({ kind: 'exact', path: UPDATE_CHECK_ROUTE, handler: handleUpdateCheck }),
      'skin-center: update check route',
    )
    httpCtx.effect(
      () => httpCtx.webServer.register({
        kind: 'exact',
        path: SKIN_CSS_ROUTE,
        handler: (req, res) => { void serveFile(res, SKIN_CSS_PATH, 'text/css; charset=utf-8') },
      }),
      'skin-center: skin stylesheet route',
    )
    // The exportable pack: every shipped theme JSON, $schema stripped.
    httpCtx.effect(
      () => httpCtx.webServer.register({
        kind: 'exact',
        path: '/dsh-skins/themes.json',
        handler: guard(async (req, res) => {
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
          res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-cache' })
          res.end(JSON.stringify({ version: 1, skins: themes }, null, 2))
        }),
      }),
      'skin-center: theme pack export route',
    )
    httpCtx.effect(
      () => httpCtx.webServer.register({
        kind: 'prefix',
        path: ASSETS_PREFIX,
        handler: (req, res) => {
          const pathname = decodeURIComponent((req.url ?? '').split('?')[0] ?? '')
          const name = pathname.slice(ASSETS_PREFIX.length + 1)
          const ext = name.slice(name.lastIndexOf('.'))
          void serveFile(res, join(ASSETS_DIR, name), IMAGE_TYPES[ext] ?? 'application/octet-stream')
        },
      }),
      'skin-center: skin asset route',
    )
  })
}
