/**
 * Host-rendered skin bootstrap for the browser's pre-plugin interval (bundle
 * edition). Each index response embeds the current durable skin selection; the
 * stylesheet link is injected into <head> so a built-in skin's palette is part
 * of the first paint — no flash of the stock look.
 *
 * Unlike the fork, the light/dark scheme is only written while a skin pins an
 * appearance; the stock ui-theme owns `data-ds-dark-theme` otherwise, and this
 * script runs after the stock one (later tap registration wins).
 */

import { CUSTOM_SKIN_STYLE_ID, customSkinCss } from './skins/custom.ts'
import { renderSkinCss } from './skins/render.ts'
import { deriveSkin } from './skins/derive.ts'
import { STOCK } from './styles/skins/generated/stock.ts'
import {
  DEFAULT_SKIN,
  EMPTY_CUSTOM_SKIN,
  hasCustomSkin,
  importedSkins,
  skinAppearance,
  skinChrome,
  type CustomSkin,
  type SkinId,
  type SkinSettings,
} from './theme-settings.ts'

/** Route the concatenated skin stylesheet is served at (host half registers it). */
export const SKIN_CSS_ROUTE = '/dsh-skins/skins.css'

/**
 * Build the inline script for one schema-validated skin selection.
 *
 * The scheme is written only when the skin pins one; under `none` the stock
 * bootstrap's values stand untouched.
 */
function bootSkinScript(skin: SkinId, custom: CustomSkin): string {
  const pinned = skinAppearance(skin, custom)
  const chrome = skinChrome(skin, custom)
  const attributes = chrome !== null
    ? `  document.body.setAttribute('data-dsh-skin', ${JSON.stringify(skin)})
  document.body.setAttribute('data-skin-chrome', ${JSON.stringify(chrome)})`
    : `  document.body.removeAttribute('data-dsh-skin')
  document.body.removeAttribute('data-skin-chrome')`
  const scheme = pinned !== null
    ? `  document.documentElement.style.colorScheme = ${JSON.stringify(pinned)}
  document.body.toggleAttribute('data-ds-dark-theme', ${pinned === 'dark'})`
    : ''
  return `<script>(() => {
${scheme}
${attributes}
})()</script>`
}

/**
 * Build the custom skin's stylesheet element, or nothing when the user has not
 * made one (inlined per index response — same rationale as the fork: a skin
 * that arrives after first paint is a flash of the wrong skin).
 */
function bootSkinStyle(custom: CustomSkin): string {
  if (!hasCustomSkin(custom)) return ''
  const css = customSkinCss(custom).replace(/<\//g, '<\\/')
  return `<style id="${CUSTOM_SKIN_STYLE_ID}">${css}</style>`
}

/** Inline every imported skin's rules so any of them paints on first frame. */
function bootImportedStyle(selection: SkinSettings): string {
  const skins = importedSkins()
  const ids = Object.keys(skins)
  if (ids.length === 0) return ''
  const css = ids.map(id => renderSkinCss(skins[id], deriveSkin(skins[id], STOCK), () => 'none')).join('\n')
  return `<style data-dsh-skin-imported="1">${css.replace(/<\//g, '<\\/')}</style>`
}

/**
 * Insert the skin bootstrap: the stylesheet link and the custom skin's inline
 * style into <head>, and the attribute script immediately after the opening
 * body tag (after the stock theme bootstrap, so a pinning skin wins). The
 * stylesheet link is always injected: the picker's swatches read the same
 * variables whether or not a skin is active.
 * @param html - Raw application index HTML.
 * @param skin - Current Host-backed skin id.
 * @param custom - Current Host-backed custom skin.
 * @returns HTML containing the skin bootstrap.
 */
export function injectBootSkin(
  html: string,
  skin: SkinId = DEFAULT_SKIN,
  custom: CustomSkin = EMPTY_CUSTOM_SKIN,
): string {
  const head = `<link rel="stylesheet" href="${SKIN_CSS_ROUTE}">${bootSkinStyle(custom)}${bootImportedStyle({ skin, customSkin: custom, imported: {} })}`
  const script = bootSkinScript(skin, custom)
  let out = html
  const headAt = out.indexOf('<head>')
  if (headAt !== -1) out = `${out.slice(0, headAt + 6)}${head}${out.slice(headAt + 6)}`
  const body = /<body(?:\s[^>]*)?>/i.exec(out)
  if (body === null) return `${out}${script}`
  const at = body.index + body[0].length
  return `${out.slice(0, at)}${script}${out.slice(at)}`
}
