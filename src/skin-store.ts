/**
 * Host-side storage for custom skin images.
 *
 * A custom skin's photograph cannot live in the settings document — it is a
 * few hundred kilobytes of binary, and the document is read on every boot — so
 * the bytes go to `~/.dsh/skins/` and the document keeps only the filename.
 *
 * The filename is the content hash, never anything the browser chose. That is
 * what makes the read route safe by construction: a name that does not match
 * the hash pattern cannot name a file, so there is no traversal to defend
 * against, and a name that does match resolves inside the skins directory by
 * definition. Content addressing also means re-uploading the same picture
 * costs nothing and the cache header can be `immutable` honestly.
 */

import { createHash } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { dshHomePath } from '@deepseek-ai/dsh-home-paths'

/** Directory under the harness home holding uploaded skin images. */
export const SKIN_STORE_DIR = 'skins'

/**
 * Largest image accepted. A skin background is compressed to webp in the
 * browser before it is sent, so anything past this is a client that skipped
 * that step rather than a legitimately large photograph.
 */
const MAX_BYTES = 4 * 1024 * 1024

/** The only filename shape this store issues, and therefore the only one it serves. */
const NAME = /^skin-[0-9a-f]{32}\.webp$/

/** webp's container signature: `RIFF....WEBP`. */
const RIFF = 'RIFF'
const WEBP = 'WEBP'

/**
 * Absolute path of one stored image.
 * @param name - filename previously issued by {@link storeSkinImage}.
 * @returns the path inside the harness home's skins directory.
 */
function imagePath(name: string): string {
  return join(dshHomePath(SKIN_STORE_DIR), name)
}

/**
 * Read one request body with a hard ceiling.
 * @param request - the incoming fetch-shaped request.
 * @returns the body, or null when it exceeded the ceiling.
 */
async function readBody(request: Request): Promise<Buffer | null> {
  const declared = Number(request.headers.get('content-length') ?? '0')
  if (declared > MAX_BYTES) return null
  const bytes = Buffer.from(await request.arrayBuffer())
  return bytes.length > MAX_BYTES ? null : bytes
}

/**
 * Write one uploaded image and return the name it is served under.
 * @param bytes - the webp body.
 * @returns the content-addressed filename.
 */
async function storeSkinImage(bytes: Buffer): Promise<string> {
  const name = `skin-${createHash('sha256').update(bytes).digest('hex').slice(0, 32)}.webp`
  await mkdir(dshHomePath(SKIN_STORE_DIR), { recursive: true })
  // Re-uploading the same picture rewrites identical bytes, which is cheaper
  // than stat-ing first and removes the window where a concurrent read sees a
  // half-written file only to have it replaced by the same content.
  await writeFile(imagePath(name), bytes)
  return name
}

/**
 * Accept one uploaded background image.
 *
 * The body is raw webp rather than multipart: the browser produces it from a
 * canvas, so there is one part and no filename worth carrying, and a raw body
 * needs no parser on this side.
 * @param request - the incoming fetch-shaped request.
 * @returns the response naming the stored image.
 */
export async function handleSkinUpload(request: Request): Promise<Response> {
  if (request.method !== 'POST') {
    return new Response(null, { status: 405, headers: { allow: 'POST' } })
  }
  const bytes = await readBody(request)
  if (bytes === null) return new Response(null, { status: 413 })
  // Sniff the container rather than trust the content type. This route writes
  // to the user's home directory, so what lands there should be what the route
  // claims to store even when the caller is confused or hostile.
  const isWebp = bytes.length > 12
    && bytes.subarray(0, 4).toString('latin1') === RIFF
    && bytes.subarray(8, 12).toString('latin1') === WEBP
  if (!isWebp) {
    return Response.json({ error: 'expected a webp image' }, { status: 415 })
  }
  const image = await storeSkinImage(bytes)
  return Response.json({ image })
}

/**
 * Serve one stored background image.
 * @param request - the incoming fetch-shaped request.
 * @returns the image bytes, or 404 when the name is malformed or the file is
 *   gone.
 */
export async function handleSkinImage(request: Request): Promise<Response> {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return new Response(null, { status: 405, headers: { allow: 'GET, HEAD' } })
  }
  const name = new URL(request.url).searchParams.get('name') ?? ''
  if (!NAME.test(name)) {
    return new Response(null, { status: 404 })
  }
  let bytes: Buffer
  try {
    bytes = await readFile(imagePath(name))
  } catch {
    // A settings document can outlive its image (a restored home, a manual
    // delete). Answering 404 leaves the veil painting over nothing, which is
    // the same as a skin without a hero — degraded, not broken.
    return new Response(null, { status: 404 })
  }
  const headers = {
    'content-type': 'image/webp',
    'content-length': String(bytes.length),
    // The name is the content hash, so this can never go stale.
    'cache-control': 'public, max-age=31536000, immutable',
  }
  if (request.method === 'HEAD') return new Response(null, { headers })
  return new Response(new Uint8Array(bytes), { headers })
}
