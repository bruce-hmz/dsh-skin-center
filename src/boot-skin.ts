/**
 * Host-rendered skin bootstrap for the browser's pre-plugin interval (bundle
 * edition). Each index response embeds the current durable skin selection; the
 * stylesheet link is injected into <head> so a built-in skin's palette is part
 * of the first paint — no flash of the stock look.
 *
 * Unlike the fork, the light/dark scheme is only written while a skin pins an
 * appearance; the stock ui-theme owns `data-ds-dark-theme` otherwise, and this
 * bootstrap runs after the stock one (later rows win).
 */

import { CUSTOM_SKIN_STYLE_ID, customSkinCss } from './skins/custom.ts'
import { renderSkinCss } from './skins/render.ts'
import { deriveSkin } from './skins/derive.ts'
import { STOCK } from './styles/skins/generated/stock.ts'
import type { IndexInjection } from '@deepseek-ai/dsh-host-webserver'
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
export const SKIN_CSS_ROUTE = '/api/skin-center/skins.css'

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

/** Inline every imported skin's rules so any of them paints on first frame. */
function bootImportedStyle(selection: SkinSettings): string {
  const skins = importedSkins()
  const ids = Object.keys(skins)
  if (ids.length === 0) return ''
  const css = ids.map(id => renderSkinCss(skins[id], deriveSkin(skins[id], STOCK), () => 'none')).join('\n')
  return `<style data-dsh-skin-imported="1">${css.replace(/<\//g, '<\\/')}</style>`
}

/**
 * The skin bootstrap as structured index-injection rows: the stylesheet link
 * and the custom skin's inline style in <head>, and the attribute script
 * immediately after the opening body tag (after the stock theme bootstrap, so
 * a pinning skin wins). The stylesheet link is always injected: the picker's
 * swatches read the same variables whether or not a skin is active.
 *
 * The same table serves both carriers — the web webserver and the desktop
 * host both gather it through one `webserver/index-inject` emit — so the
 * first paint is already correct everywhere.
 * @param skin - Current Host-backed skin id.
 * @param custom - Current Host-backed custom skin.
 * @returns the rows to push onto the injection table.
 */
export function bootSkinRows(
  skin: SkinId = DEFAULT_SKIN,
  custom: CustomSkin = EMPTY_CUSTOM_SKIN,
): IndexInjection[] {
  const rows: IndexInjection[] = [
    { kind: 'html', placement: 'head', html: `<link rel="stylesheet" href="${SKIN_CSS_ROUTE}">` },
  ]
  if (hasCustomSkin(custom)) {
    const css = customSkinCss(custom).replace(/<\//g, '<\\/')
    rows.push({ kind: 'html', placement: 'head', html: `<style id="${CUSTOM_SKIN_STYLE_ID}">${css}</style>` })
  }
  const imported = bootImportedStyle({ skin, customSkin: custom, imported: {} })
  if (imported !== '') rows.push({ kind: 'html', placement: 'head', html: imported })
  rows.push({ kind: 'script', placement: 'body', text: bootSkinScript(skin, custom) })
  return rows
}
