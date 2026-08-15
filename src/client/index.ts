/**
 * Client plugin body for the skin-center bundle edition (additive).
 *
 * Unlike the fork it does not own the theme service — the stock ui-theme keeps
 * `theme`/`data-ds-dark-theme`. This plugin owns exactly the skin selection:
 * the durable selection rides this bundle's own route (the browser settings
 * RPC allowlists product namespaces only), the body attributes every skin CSS
 * scope hangs off, the scheme pin a skin implies (written directly, restored
 * to the stock value under `none`), the DOM hook attributes the shared chrome
 * CSS targets (stamped at runtime — no host source patches), and the Skin
 * settings row.
 */
import type { ClientContext } from '@deepseek-ai/dsh-client-runtime/client'
// Type-only: pulls the locale plugin's Context merge (ctx.locale).
import type {} from '@deepseek-ai/dsh-client-locale/client'
import type { BoundActions } from '@deepseek-ai/dsh-client-ui-slots'
import { SkinRow, type SkinRowInjected } from './SkinRow.tsx'
import { createSkinRowStore } from './settings-store.ts'
import { en, zh, type SkinKey } from './locales.ts'
import { applyCustomSkinStyle, buildCustomSkin } from './custom-skin.ts'
import { startStamping } from './stamping.ts'
import { createTitlebar } from './titlebar.ts'
import { SKIN_CSS_ROUTE } from '../boot-skin.ts'
import {
  CUSTOM_SKIN, DEFAULT_SKIN, EMPTY_CUSTOM_SKIN, sameCustomSkin, skinAppearance, skinChrome,
  type CustomSkin, type SkinId, type SkinSettings,
} from '../theme-settings.ts'

/** Namespace owning this feature's settings-row copy. */
export const SETTINGS_NS = 'settings.skin-center'

declare module '@deepseek-ai/dsh-client-ui-slots' {
  interface LocaleNamespaceMap {
    /** The Skin settings row's copy. */
    'settings.skin-center': SkinKey
  }
}

/** The durable selection's own route (see the host half). */
const SELECTION_ROUTE = '/api/skin-center/selection'

/** The active UI language, read through the locale service ('zh' fallback). */
type UiLang = 'zh' | 'en'

function uiLang(ctx: ClientContext): UiLang {
  try {
    const snapshot = (ctx as unknown as { locale?: { getSnapshot: () => { active: string } } }).locale?.getSnapshot()
    return snapshot?.active === 'en' ? 'en' : 'zh'
  } catch {
    return 'zh'
  }
}

/** Required services: slots/locale for the Skin row, layout for the titlebar. */
export const inject = ['slots', 'locale', 'layout']

/** Read the durable selection from this bundle's host route. */
async function loadSelection(): Promise<SkinSettings> {
  try {
    const res = await fetch(SELECTION_ROUTE, { headers: { accept: 'application/json' } })
    if (!res.ok) throw new Error(String(res.status))
    return await res.json() as SkinSettings
  } catch {
    return { skin: DEFAULT_SKIN, customSkin: EMPTY_CUSTOM_SKIN }
  }
}

/** Persist a partial selection; resolves with the stored result. */
async function saveSelection(patch: Partial<SkinSettings>): Promise<SkinSettings> {
  const res = await fetch(SELECTION_ROUTE, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(patch),
  })
  if (!res.ok) throw new Error(`selection write failed: ${String(res.status)}`)
  return await res.json() as SkinSettings
}

/**
 * Client plugin body: apply the durable skin to the DOM and register the Skin
 * row into the General section's item slot.
 * @param ctx - client cordis context.
 */
export function apply(ctx: ClientContext): void {
  // The chrome CSS hangs off host components' hook attributes. The fork added
  // them by patching source; the bundle stamps them onto the live DOM instead.
  startStamping()

  // The QQ/XP titlebar, as a plugin-owned fixed island (the fork patched
  // AppFrame's grid instead). Mounts only while a chrome skin is active.
  const titlebarStrings = (): { collapse: string, sidebar: string } => {
    const lang = uiLang(ctx)
    const dict = lang === 'en' ? en : zh
    return { collapse: dict['titlebar.collapse'], sidebar: dict['titlebar.sidebar'] }
  }
  const titlebar = createTitlebar(() => {
    const layout = (ctx as unknown as { layout?: { toggleSidebar?: () => void } }).layout
    layout?.toggleSidebar?.()
  }, titlebarStrings())

  // Cross-tab sync: one tab's pick broadcasts the stored selection; receivers
  // adopt locally without re-broadcasting (no loop).
  const channel = typeof BroadcastChannel === 'undefined' ? undefined : new BroadcastChannel('dsh-skin-center')
  channel?.addEventListener('message', (event) => {
    const data = (event as MessageEvent).data as SkinSettings | undefined
    if (typeof data === 'object' && data !== null && typeof data.skin === 'string') adopt(data)
  })

  // The scheme the stock theme pinned before any skin was applied — the value
  // `none` restores, because the stock presenter only rewrites on its own
  // changes and would otherwise keep the last skin's pin.
  const stockDark = typeof document === 'undefined' ? false : document.body.hasAttribute('data-ds-dark-theme')

  const applySkin = (skin: SkinId, custom: CustomSkin): void => {
    if (typeof document === 'undefined') return
    // The flattened stylesheet is normally in the document (the host boot tap
    // injects it); ensure it after live switches regardless, idempotently.
    if (document.querySelector(`link[href="${SKIN_CSS_ROUTE}"]`) === null) {
      const link = document.createElement('link')
      link.rel = 'stylesheet'
      link.href = SKIN_CSS_ROUTE
      document.head.appendChild(link)
    }
    applyCustomSkinStyle(custom)
    const chrome = skinChrome(skin, custom)
    const pinned = skinAppearance(skin, custom)
    if (pinned !== null) {
      document.documentElement.style.colorScheme = pinned
      document.body.toggleAttribute('data-ds-dark-theme', pinned === 'dark')
    } else {
      document.documentElement.style.colorScheme = stockDark ? 'dark' : 'light'
      document.body.toggleAttribute('data-ds-dark-theme', stockDark)
    }
    if (chrome === null) {
      document.body.removeAttribute('data-dsh-skin')
      document.body.removeAttribute('data-skin-chrome')
      titlebar.unmount()
      return
    }
    document.body.setAttribute('data-dsh-skin', skin)
    document.body.setAttribute('data-skin-chrome', chrome)
    titlebar.mount()
  }

  let lastSkin: SkinId = DEFAULT_SKIN
  let lastCustom: CustomSkin = EMPTY_CUSTOM_SKIN
  void loadSelection().then((selection) => {
    if (selection.skin === lastSkin && sameCustomSkin(selection.customSkin, lastCustom)) return
    lastSkin = selection.skin
    lastCustom = selection.customSkin
    applySkin(lastSkin, lastCustom)
    bound?.syncSkin(lastSkin, lastCustom.image !== '')
  })

  const adopt = (selection: SkinSettings): void => {
    lastSkin = selection.skin
    lastCustom = selection.customSkin
    applySkin(lastSkin, lastCustom)
    bound?.syncSkin(lastSkin, lastCustom.image !== '')
  }

  const store = createSkinRowStore()
  let bound: BoundActions<typeof store> | undefined
  const injected = (actions: BoundActions<typeof store>): SkinRowInjected => {
    bound = actions
    actions.syncSkin(lastSkin, lastCustom.image !== '')
    return {
      // Optimistic local apply, then persist; a failed write surfaces as a
      // console error and the row re-syncs from the stored truth on reload.
      lang: () => uiLang(ctx),
      setSkin: (skin) => {
        applySkin(skin, lastCustom)
        bound?.syncSkin(skin, lastCustom.image !== '')
        void saveSelection({ skin }).then(
          (stored) => { adopt(stored); channel?.postMessage(stored) },
          (error: unknown) => { console.error('[dsh-sc] selection write failed', error) },
        )
      },
      setCustomImage: async (file) => {
        const built = await buildCustomSkin(file)
        const stored = await saveSelection({ skin: CUSTOM_SKIN, customSkin: built.custom })
        adopt(stored)
        channel?.postMessage(stored)
      },
    }
  }
  ctx.effect(() => ctx.locale.register(SETTINGS_NS, { zh, en }), 'skin-center: settings row dictionaries')
  ctx.slots.inject('settings.general.item', () => ctx.slots.register({
    name: 'settings.general.item',
    id: 'skin-center',
    order: 11,
    store,
    locale: SETTINGS_NS,
    inject: injected,
  }, SkinRow))
}
