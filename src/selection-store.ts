/**
 * Durable skin selection, backed by `~/.dsh/skins/selection.json`.
 *
 * The harness's browser settings RPC serves a fixed allowlist of namespaces
 * (`WEB_SETTINGS_NAMESPACES` in dsh-host-apiproxy; plugin-declared sections
 * are deferred upstream work), so a third-party bundle persists its own state
 * through its own routes instead. Same directory the custom-skin images live
 * in; one small JSON document, validated structurally on every boundary.
 */

import { mkdir, readFile, writeFile } from 'node:fs/promises'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { join } from 'node:path'
import { dshHomePath } from '@deepseek-ai/dsh-home-paths'
import {
  DEFAULT_SKIN, EMPTY_CUSTOM_SKIN, isSkinId, narrowImportedSkin, setImportedSkins,
  type CustomSkin, type ImportedSkin, type SkinId, type SkinSettings,
} from './theme-settings.ts'

const SKIN_STORE_DIR = 'skins'

/** The one file this feature owns. */
const SELECTION_FILE = join(dshHomePath(SKIN_STORE_DIR), 'selection.json')

/** Largest body accepted (the section is a few hundred bytes). */
const MAX_BYTES = 64 * 1024

/** A missing file is just the default selection, not an error. */
const FALLBACK: SkinSettings = { skin: DEFAULT_SKIN, customSkin: EMPTY_CUSTOM_SKIN, imported: {} }

/** Narrow the imported map of one parsed document. */
function narrowImported(value: unknown): Record<string, ImportedSkin> {
  if (typeof value !== 'object' || value === null) return {}
  const out: Record<string, ImportedSkin> = {}
  for (const entry of Object.values(value as Record<string, unknown>)) {
    const skin = narrowImportedSkin(entry)
    if (skin !== null) out[skin.id] = skin
  }
  return out
}

/** In-memory mirror: the boot index tap is synchronous, so it reads this. */
let cached: SkinSettings = { ...FALLBACK, customSkin: { ...EMPTY_CUSTOM_SKIN } }

/** The cached selection for synchronous consumers (the index tap). */
export function getCachedSelection(): SkinSettings {
  return cached
}

/** Narrow unknown parsed JSON to a CustomSkin, or the empty one. */
function narrowCustom(value: unknown): CustomSkin {
  if (typeof value !== 'object' || value === null) return EMPTY_CUSTOM_SKIN
  const v = value as Record<string, unknown>
  const seeds = typeof v.seeds === 'object' && v.seeds !== null ? v.seeds as Record<string, unknown> : {}
  const str = (x: unknown): string => typeof x === 'string' ? x : ''
  const num = (x: unknown, or: number): number => typeof x === 'number' && Number.isFinite(x) ? x : or
  return {
    image: str(v.image),
    appearance: v.appearance === 'dark' ? 'dark' : 'light',
    chrome: v.chrome === 'flat' || v.chrome === 'neon' ? v.chrome : 'glass',
    veil: Math.min(1, Math.max(0, num(v.veil, EMPTY_CUSTOM_SKIN.veil))),
    focus: str(v.focus) === '' ? EMPTY_CUSTOM_SKIN.focus : str(v.focus),
    seeds: {
      accent: str(seeds.accent) || EMPTY_CUSTOM_SKIN.seeds.accent,
      secondary: str(seeds.secondary) || EMPTY_CUSTOM_SKIN.seeds.secondary,
      surface: str(seeds.surface) || EMPTY_CUSTOM_SKIN.seeds.surface,
      text: str(seeds.text) || EMPTY_CUSTOM_SKIN.seeds.text,
    },
  }
}

/** Narrow unknown parsed JSON to a full selection. */
function narrowSelection(value: unknown): SkinSettings {
  if (typeof value !== 'object' || value === null) {
    const fresh = { ...FALLBACK, customSkin: { ...EMPTY_CUSTOM_SKIN }, imported: {} }
    setImportedSkins(fresh.imported)
    return fresh
  }
  const v = value as Record<string, unknown>
  const imported = narrowImported(v.imported)
  // Register before isSkinId so an imported selection id validates.
  setImportedSkins(imported)
  const skin: SkinId = isSkinId(v.skin) ? v.skin : DEFAULT_SKIN
  return { skin, customSkin: narrowCustom(v.customSkin), imported }
}

/** Read the durable selection into the cache; any failure degrades to defaults. */
export async function readSelection(): Promise<SkinSettings> {
  try {
    cached = narrowSelection(JSON.parse(await readFile(SELECTION_FILE, 'utf8')))
  } catch {
    cached = { ...FALLBACK, customSkin: { ...EMPTY_CUSTOM_SKIN } }
  }
  return cached
}

/** Persist the selection atomically enough for one small document. */
async function writeSelection(selection: SkinSettings): Promise<void> {
  await mkdir(dshHomePath(SKIN_STORE_DIR), { recursive: true })
  await writeFile(SELECTION_FILE, `${JSON.stringify(selection, null, 2)}\n`, 'utf8')
}

/** Read one JSON request body with a hard size cap. */
async function readBody(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = []
  let size = 0
  for await (const chunk of req) {
    size += (chunk as Buffer).length
    if (size > MAX_BYTES) throw new Error('body too large')
    chunks.push(chunk as Buffer)
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'))
}

const json = (res: ServerResponse, status: number, body: unknown): void => {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' })
  res.end(JSON.stringify(body))
}

/** GET: the durable selection. */
export async function handleSelectionGet(req: IncomingMessage, res: ServerResponse): Promise<void> {
  json(res, 200, await readSelection())
}

/** POST: a partial selection ({skin?} or {skin?, customSkin?}); echoes the stored result. */
export async function handleSelectionPost(req: IncomingMessage, res: ServerResponse): Promise<void> {
  let body: unknown
  try {
    body = await readBody(req)
  } catch {
    json(res, 400, { error: 'bad request' })
    return
  }
  if (typeof body !== 'object' || body === null) {
    json(res, 400, { error: 'expected object' })
    return
  }
  const patch = body as Record<string, unknown>
  // A custom-skin write always carries its own image name; keep the previous
  // custom skin when the patch only switches the selected skin.
  const current = await readSelection()
  const mergedImported = patch.imported === undefined
    ? current.imported
    : { ...current.imported, ...narrowImported(patch.imported) }
  // Register before isSkinId so a patch may select an id it also imports.
  setImportedSkins(mergedImported)
  const next: SkinSettings = {
    skin: isSkinId(patch.skin) ? patch.skin : current.skin,
    customSkin: patch.customSkin === undefined ? current.customSkin : narrowCustom(patch.customSkin),
    imported: mergedImported,
  }
  await writeSelection(next)
  cached = next
  json(res, 200, next)
}
