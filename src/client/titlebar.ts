/**
 * The QQ/XP-style titlebar, ported from the fork's AppFrame source patch as a
 * plugin-owned DOM island: the fork injected the markup into AppFrame itself
 * (and re-gridded the frame to make room); the bundle renders the same
 * `data-frame-titlebar*` elements from a fixed-position container and makes
 * room with body padding, so no host source is touched and the existing
 * _chrome.css rules style it unchanged.
 *
 * Vanilla DOM on purpose: static markup plus two buttons needs no second
 * React root and no framework hooks.
 */

/** Layout compensation for the 46px bar (mirror of _chrome.css's height). */
const TITLEBAR_PX = 46

/** Attribute presence collapses the bar and gives the space back. */
const COLLAPSED_ATTR = 'data-sc-titlebar-off'

/** Tooltip copy for the two titlebar buttons, provided per active locale. */
export interface TitlebarStrings {
  collapse: string
  sidebar: string
}

/** Build the titlebar element tree once. */
function buildTitlebar(onCollapse: () => void, onToggleSidebar: () => void, strings: TitlebarStrings): HTMLElement {
  const bar = document.createElement('div')
  bar.setAttribute('data-frame-titlebar', '')
  bar.style.position = 'fixed'
  bar.style.top = '0'
  bar.style.left = '0'
  bar.style.right = '0'
  bar.style.zIndex = '40'

  const brand = document.createElement('span')
  brand.setAttribute('data-frame-titlebar-brand', '')
  brand.textContent = '🐧'
  bar.appendChild(brand)

  const title = document.createElement('span')
  title.setAttribute('data-frame-titlebar-title', '')
  title.textContent = 'DeepSeek Harness'
  bar.appendChild(title)

  // The nostalgic QQ number from the fork; skins show it via --skin-badge.
  const id = document.createElement('span')
  id.setAttribute('data-frame-titlebar-id', '')
  id.textContent = '488137'
  bar.appendChild(id)

  const controls = document.createElement('div')
  controls.setAttribute('data-frame-titlebar-controls', '')

  const collapse = document.createElement('button')
  collapse.type = 'button'
  collapse.setAttribute('data-frame-titlebar-button', '')
  collapse.setAttribute('data-frame-titlebar-collapse', '')
  collapse.title = strings.collapse
  collapse.textContent = '－'
  collapse.addEventListener('click', onCollapse)
  controls.appendChild(collapse)

  const sidebar = document.createElement('button')
  sidebar.type = 'button'
  sidebar.setAttribute('data-frame-titlebar-button', '')
  sidebar.setAttribute('data-frame-titlebar-sidebar', '')
  sidebar.title = strings.sidebar
  sidebar.textContent = '□'
  sidebar.addEventListener('click', onToggleSidebar)
  controls.appendChild(sidebar)

  bar.appendChild(controls)
  return bar
}

export interface TitlebarHandle {
  /** Show the bar and reserve its space (call when a chrome skin activates). */
  mount: () => void
  /** Remove the bar and release its space (call under `none`). */
  unmount: () => void
}

/**
 * Create the titlebar controller. The bar mounts hidden by _chrome.css until a
 * skin's chrome scope styles it; body padding reserves the 46px strip only
 * while mounted and not collapsed.
 * @param toggleSidebar - sidebar toggle callback (wired to the layout service
 * when available; a no-op otherwise).
 * @returns the controller.
 */
export function createTitlebar(toggleSidebar: () => void, strings: TitlebarStrings): TitlebarHandle {
  let bar: HTMLElement | undefined
  return {
    mount: () => {
      if (bar !== undefined) return
      bar = buildTitlebar(
        () => {
          document.body.setAttribute(COLLAPSED_ATTR, '')
          document.body.style.paddingTop = '0'
        },
        () => { try { toggleSidebar() } catch { /* service absent */ } },
        strings,
      )
      document.body.appendChild(bar)
      document.body.style.paddingTop = `${String(TITLEBAR_PX)}px`
    },
    unmount: () => {
      if (bar === undefined) return
      bar.remove()
      bar = undefined
      document.body.style.paddingTop = ''
      document.body.removeAttribute(COLLAPSED_ATTR)
    },
  }
}
