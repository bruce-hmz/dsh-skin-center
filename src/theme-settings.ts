/**
 * Skin settings stored in the Host user-settings document (bundle edition).
 *
 * Adapted from deepseek-harness-skin's ui-theme fork: the light/dark/system
 * preference stays with the stock ui-theme plugin, so this section carries only
 * the skin selection and the user's own derived skin. The namespace is our own
 * so both plugins can be installed side by side.
 */

import z from '@deepseek-ai/schemastery'
import {
  SKIN_MANIFEST,
  type GeneratedSkinId,
  type SkinAppearance,
  type SkinChrome,
  type SkinEntry,
} from './styles/skins/generated/manifest.ts'

/**
 * The manifest widened to an open key space. The lookups below sit behind the
 * settings boundary, where a persisted id can name a theme file this build no
 * longer generates; a view keyed by the id union would tell the compiler that
 * case is impossible and quietly turn the guard into dead code.
 */
const SKINS_BY_ID: Readonly<Record<string, SkinEntry | undefined>> = SKIN_MANIFEST

export type { SkinAppearance, SkinChrome }

/** Settings namespace owned by the skin-center plugin (dot-free by contract). */
export const SKIN_SETTINGS_NAMESPACE = 'heigeai-skin-center'

/** Field carrying the selected skin id. */
export const SKIN_FIELD = 'skin'

/** Field carrying the user's own derived skin. */
export const CUSTOM_SKIN_FIELD = 'customSkin'

/** The one skin id whose palette is derived at runtime rather than at build time. */
export const CUSTOM_SKIN = 'custom'

/** Skin ids selectable from the Skin row. */
export type SkinId = typeof CUSTOM_SKIN | 'none' | GeneratedSkinId

/**
 * Visual skins accepted at the settings boundary, in picker order. `custom`
 * leads because it is the one entry the user authors; `none` renders the stock
 * platform look; every other id comes from `styles/skins/themes/*.json` by way
 * of the generated manifest, already in the curated picker order.
 */
export const SKINS: readonly SkinId[] = [
  CUSTOM_SKIN,
  'none',
  ...Object.keys(SKIN_MANIFEST) as GeneratedSkinId[],
]

/**
 * The user's own skin: four seeds read out of a photograph, the wash tuned
 * against it, and the filename of the image itself under `~/.dsh/skins/`.
 *
 * The derived palette is deliberately *not* stored. It is a pure function of
 * these fields, so persisting it would create a second copy that goes stale the
 * day the ramp algorithm changes; the Host boot transform and the browser
 * re-derive from here instead.
 */
export interface CustomSkin {
  /** Filename under `~/.dsh/skins/`; empty when the user has not made one. */
  image: string
  /** The scheme the image's own brightness put it in. */
  appearance: SkinAppearance
  /** The chrome preset picked to suit that scheme. */
  chrome: SkinChrome
  /** Wash opacity over the image, tuned until body text cleared its threshold. */
  veil: number
  /** `background-position` for the image. */
  focus: string
  /** The four seeds extracted from the image. */
  seeds: { accent: string; secondary: string; surface: string; text: string }
}

/** An unmade custom skin: selectable ids stay stable, so absence is a value. */
export const EMPTY_CUSTOM_SKIN: CustomSkin = {
  image: '',
  appearance: 'light',
  chrome: 'glass',
  veil: 0.82,
  focus: '50% 50%',
  seeds: { accent: '#4d6bfe', secondary: '#8b95b5', surface: '#ffffff', text: '#141414' },
}

/** Durable shape of the user's own skin. */
export const CustomSkinSchema: z<CustomSkin> = z.object({
  image: z.string().default(EMPTY_CUSTOM_SKIN.image),
  appearance: z.union([z.const('light'), z.const('dark')]).default(EMPTY_CUSTOM_SKIN.appearance),
  chrome: z.union([z.const('flat'), z.const('glass'), z.const('neon')]).default(EMPTY_CUSTOM_SKIN.chrome),
  veil: z.number().min(0).max(1).default(EMPTY_CUSTOM_SKIN.veil),
  focus: z.string().default(EMPTY_CUSTOM_SKIN.focus),
  seeds: z.object({
    accent: z.string().default(EMPTY_CUSTOM_SKIN.seeds.accent),
    secondary: z.string().default(EMPTY_CUSTOM_SKIN.seeds.secondary),
    surface: z.string().default(EMPTY_CUSTOM_SKIN.seeds.surface),
    text: z.string().default(EMPTY_CUSTOM_SKIN.seeds.text),
  }),
})

/**
 * Whether a custom skin has an image behind it. Everything downstream keys off
 * this rather than off the id, because `custom` stays a selectable id even
 * before the user has made one and after they delete the image.
 */
export function hasCustomSkin(custom: CustomSkin | undefined): custom is CustomSkin {
  return custom !== undefined && custom.image !== ''
}

/**
 * Whether two custom skins would paint identically (value compare; see the
 * fork's rationale — the settings scope decodes a fresh section per write).
 */
export function sameCustomSkin(a: CustomSkin, b: CustomSkin): boolean {
  return a.image === b.image && a.appearance === b.appearance && a.chrome === b.chrome
    && a.veil === b.veil && a.focus === b.focus
    && a.seeds.accent === b.seeds.accent && a.seeds.secondary === b.seeds.secondary
    && a.seeds.surface === b.seeds.surface && a.seeds.text === b.seeds.text
}

/**
 * The colour scheme a skin pins the UI to, or `null` for the stock look, which
 * defers to the user's light/dark preference owned by stock ui-theme.
 */
export function skinAppearance(skin: SkinId, custom?: CustomSkin): SkinAppearance | null {
  if (skin === CUSTOM_SKIN) return hasCustomSkin(custom) ? custom.appearance : null
  return SKINS_BY_ID[skin]?.appearance ?? null
}

/**
 * Which shared chrome treatment a skin wears, or `null` for the stock look.
 */
export function skinChrome(skin: SkinId, custom?: CustomSkin): SkinChrome | null {
  if (skin === CUSTOM_SKIN) return hasCustomSkin(custom) ? custom.chrome : null
  return SKINS_BY_ID[skin]?.chrome ?? null
}

/**
 * Default skin when the user-settings document has no override. The bundle
 * edition installs beside the stock look, so it must not change anything until
 * the user picks — `none`, unlike the fork's `qq-2008` default.
 */
export const DEFAULT_SKIN: SkinId = 'none'

/** Durable skin section shared by the Host schema and the browser scope. */
export interface SkinSettings {
  /** Selected visual skin. */
  skin: SkinId
  /** The user's own skin, empty until they make one. */
  customSkin: CustomSkin
}

/** Durable skin schema; also the wire envelope the browser scope validates against. */
export const SkinSettingsSchema: z<SkinSettings> = z.object({
  [SKIN_FIELD]: z.union([...SKINS]).default(DEFAULT_SKIN),
  [CUSTOM_SKIN_FIELD]: CustomSkinSchema.default(EMPTY_CUSTOM_SKIN),
})

/**
 * Narrow one wire or registry value to a persistable skin id.
 */
export function isSkinId(value: unknown): value is SkinId {
  return SKINS.some(skin => skin === value)
}
