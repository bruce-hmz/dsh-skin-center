/**
 * Skin row slot store: a mirror of the durable skin selection. The plugin's
 * apply-world settings listener is the only writer; the row component reads via
 * props.useStore.
 */
import { defineStore, type EngineStoreHandle } from '@deepseek-ai/dsh-client-runtime/client'
import type { SkinId } from '../theme-settings.ts'

/** Store state mirrored from the skin settings section. */
export interface SkinRowState {
  /** Persisted skin id (selection state; `custom` stays selectable pre-image). */
  skin: SkinId
  /** Whether the user has made a custom skin. */
  hasCustom: boolean
}

/** Declared action shape giving the exported factory a stable return type. */
type SkinRowActions = {
  syncSkin: (draft: SkinRowState, skin: SkinId, hasCustom: boolean) => void
}

/**
 * Declares the Skin row state and write surface.
 * @returns the store handle.
 */
export function createSkinRowStore(): EngineStoreHandle<SkinRowState, SkinRowActions> {
  return defineStore({
    init: (): SkinRowState => ({ skin: 'none', hasCustom: false }),
    actions: {
      syncSkin: (d, skin: SkinId, hasCustom: boolean) => {
        d.skin = skin
        d.hasCustom = hasCustom
      },
    },
  })
}
