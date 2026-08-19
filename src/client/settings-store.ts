/**
 * Skin row slot store: a mirror of the durable skin selection. The plugin's
 * apply-world settings listener is the only writer; the row component reads via
 * props.useStore.
 */
import { defineStore, type EngineStoreHandle } from '@deepseek-ai/dsh-client-runtime/client'
import type { ImportedSkin, SkinId } from '../theme-settings.ts'

/** Store state mirrored from the skin settings section. */
export interface SkinRowState {
  /** Persisted skin id (selection state; `custom` stays selectable pre-image). */
  skin: SkinId
  /** Whether the user has made a custom skin. */
  hasCustom: boolean
  /** Imported skins in file order, for picker entries and labels. */
  imported: ImportedSkin[]
}

/** Declared action shape giving the exported factory a stable return type. */
type SkinRowActions = {
  syncSkin: (draft: SkinRowState, skin: SkinId, hasCustom: boolean, imported: ImportedSkin[]) => void
}

/**
 * Declares the Skin row state and write surface.
 * @returns the store handle.
 */
export function createSkinRowStore(): EngineStoreHandle<SkinRowState, SkinRowActions> {
  return defineStore({
    init: (): SkinRowState => ({ skin: 'none', hasCustom: false, imported: [] }),
    actions: {
      // Runtime is deliberately lenient with dirty data (a Record from a stale
      // cross-tab broadcast, or undefined); the declared array type is the
      // contract — callers should pass Object.values(...) at the boundary.
      syncSkin: (d, skin: SkinId, hasCustom: boolean, imported: ImportedSkin[]) => {
        d.skin = skin
        d.hasCustom = hasCustom
        // Defensive: accept a record too, so a malformed write can never put a
        // non-array into the row state again (SkinRow maps over this).
        d.imported = Array.isArray(imported) ? imported : Object.values(imported ?? {})
      },
    },
  })
}
