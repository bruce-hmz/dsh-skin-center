/**
 * Runtime DOM stamping: the hook attributes the shared chrome CSS targets
 * (`[data-app-frame]`, `[data-conversation-panel]`, …) normally come from a
 * host source patch in the fork edition. Published harness frontends are
 * prebuilt, so the bundle stamps them onto the live DOM instead.
 *
 * Selector durability, in order: native attributes the host already renders
 * (`data-phase`, `role="tab"`, `[data-composer-card]`), then CSS-module class
 * *suffixes* — the module pattern is `[hash]_[local]`, so `[class$="_bubble"]`
 * matches the local name across builds and only breaks when upstream renames
 * the class. A rule that stops matching degrades that effect to recolour-only
 * instead of failing; every rule is idempotent and re-run on mutation.
 */

interface StampRule {
  /** Selector for the elements to stamp. */
  selector: string
  /** Attribute to set (empty value). */
  attribute: string
}

/**
 * Stamp rules, most load-bearing first.
 */
const RULES: readonly StampRule[] = [
  // The whole-application frame: hero background and veil paint here. `#root`
  // holds a classless wrapper, so the frame itself is nested — match it by its
  // `_frame` class suffix plus the sidebar column only AppFrame owns (a bare
  // suffix would also stamp unrelated "frame" locals inside message content).
  { selector: '[class$="_frame"]:has([class$="_sidebarCol"])', attribute: 'data-app-frame' },
  // ConversationRoot's root div: transparency + veil so the hero shows through.
  // `data-phase` is ConversationRoot's own; the `_root` suffix disambiguates
  // the other data-phase bearer.
  { selector: '[class$="_root"][data-phase]', attribute: 'data-conversation-panel' },
  // View tab buttons (render with role="tab" when a session has views).
  // Scoped to the session header's tablist: since v0.1.5 the plugins settings
  // section renders `role="tab"` buttons with the same `tabs` local, and other
  // surfaces (trajectory, dockkit) grew tabs of their own — those must not
  // receive the QQ chrome.
  { selector: 'header [role="tablist"][class$="_tabs"] [role="tab"]', attribute: 'data-skin-tab' },
  // Send/stop primary buttons, scoped to the host-native composer card.
  { selector: '[data-composer-card] [class$="_primary"]', attribute: 'data-skin-primary-button' },
  // Right details column (the QQ "show" panel). Renamed from `detailsCol` to
  // `rightbarCol` upstream in the 0.1.x line.
  { selector: '[class$="_rightbarCol"]', attribute: 'data-qq-show' },
  // User message bubbles (appear with message history).
  { selector: '[class$="_bubble"]', attribute: 'data-message-bubble' },
]

/** Stamp every rule once per element (idempotent across mutations). */
function stampAll(root: ParentNode): void {
  for (const rule of RULES) {
    let targets: NodeList
    try {
      targets = root.querySelectorAll(rule.selector)
    } catch {
      continue
    }
    targets.forEach(node => {
      if (node instanceof Element && !node.hasAttribute(rule.attribute)) {
        node.setAttribute(rule.attribute, '')
      }
    })
  }
}

/**
 * Start stamping: one immediate pass plus a mutation observer (spa renders,
 * view switches, streaming messages). No-op outside a browser.
 * @returns the stop function (unused in practice; the plugin lives forever).
 */
export function startStamping(): () => void {
  if (typeof document === 'undefined' || typeof MutationObserver === 'undefined') return () => {}
  stampAll(document)
  const observer = new MutationObserver(() => { stampAll(document) })
  observer.observe(document.body, { childList: true, subtree: true })
  return () => { observer.disconnect() }
}
