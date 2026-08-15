/**
 * Skin row registered into the General section item slot (bundle edition):
 * the deepseek-harness-skin picker plus the version bar. The light/dark/system
 * cubes stay with the stock Appearance row — this row is skins only.
 * Global class names (dsh-scr-*) come from row.css served with skins.css; the
 * fork's CSS Modules were flattened because third-party bundles ship styles as
 * served assets, not as build-time module imports.
 */
import { useEffect, useRef, useState } from 'react'
import clsx from 'clsx'
import { writeClipboard } from '@deepseek-ai/dsh-client-ui-primitives'
import type { PropsLocale, PropsStore } from '@deepseek-ai/dsh-client-ui-slots'
import { CUSTOM_SKIN, SKINS, type ImportedSkin, type SkinId } from '../theme-settings.ts'
import type { SkinKey } from './locales.ts'
import type { createSkinRowStore } from './settings-store.ts'
import { fetchUpdateReport, updateInstruction } from './update-check.ts'
import type { UpdateReport } from '../update-contract.ts'

/** Injected business face: the skin writes (t rides the standard locale seat). */
export interface SkinRowInjected {
  /** Active UI language, for clipboard copy that is not locale-seat rendered. */
  lang: () => 'zh' | 'en'
  /** Import skins from a pack file (one theme, an array, or {skins:[…]}). */
  importSkins: (file: File) => Promise<number>
  /** Download the full pack (shipped themes + imported) as JSON. */
  exportPack: () => Promise<void>
  /** Switch the visual skin. */
  setSkin: (id: SkinId) => void
  /**
   * Derive a skin from one picked image, store it, and select it. Rejects when
   * the image cannot be decoded or stored; the row surfaces that in place.
   */
  setCustomImage: (file: File) => Promise<void>
}

/** Full component props: store share + locale seat + injected face. */
export type SkinRowComponentProps =
  PropsStore<ReturnType<typeof createSkinRowStore>>
  & PropsLocale<'settings.skin-center'> & SkinRowInjected

/** Builtin picker entries, in registry order. */
const SKIN_ENTRIES: readonly { id: SkinId; labelKey: SkinKey }[] = SKINS.map(skin => ({
  id: skin,
  labelKey: `appearance.skin.${skin}` as SkinKey,
}))

/** One imported skin's picker entry (label follows the active UI language). */
function importedEntry(skin: ImportedSkin, lang: 'zh' | 'en'): { id: SkinId, label: string } {
  return { id: skin.id, label: skin.name[lang] }
}

/** What the custom entry is doing right now. */
type CustomState = 'idle' | 'working' | 'failed'

/** What the version bar is doing right now. */
type VersionState = 'idle' | 'checking' | 'current' | 'outdated' | 'failed' | 'copied' | 'copyFail'

/**
 * The version bar: the skin system's version, and a check the user has to ask
 * for. Nothing here runs on mount except the free local version read.
 */
function VersionBar({ t, lang }: Pick<SkinRowComponentProps, 't'> & { lang: () => 'zh' | 'en' }) {
  const [report, setReport] = useState<UpdateReport | null>(null)
  const [state, setState] = useState<VersionState>('idle')

  useEffect(() => {
    let live = true
    void fetchUpdateReport(false).then((first) => {
      if (live) setReport(first)
    })
    return () => { live = false }
  }, [])

  const onCheck = (): void => {
    setState('checking')
    void fetchUpdateReport(true).then((next) => {
      setReport(next)
      setState(next.state === 'unavailable' ? 'failed' : next.state)
    })
  }

  const onCopy = (text: string): void => {
    void writeClipboard(text).then((ok) => {
      setState(ok ? 'copied' : 'copyFail')
    })
  }

  const instruction = report !== null
    && (state === 'outdated' || state === 'copied' || state === 'copyFail')
    ? updateInstruction(report, lang())
    : null

  const version = report === null || report.current === 'unknown' ? '' : `v${report.current}`
  const harness = report === null || report.harness === 'unknown' ? '' : `DSH ${report.harness}`
  const upgrade = report?.latest ?? ''
  const message = state === 'checking'
    ? t('appearance.version.checking')
    : state === 'current'
      ? t('appearance.version.current')
      : state === 'outdated'
        ? `${t('appearance.version.outdated')} v${upgrade}`
        : state === 'failed'
          ? t('appearance.version.failed')
          : state === 'copied'
            ? t('appearance.version.copied')
            : state === 'copyFail'
              ? t('appearance.version.copyFail')
              : harness

  const head = version === '' ? t('appearance.version') : `${t('appearance.version')} ${version}`
  return (
    <div className="dsh-scr-version-bar">
      <span className="dsh-scr-version-text">{message === '' ? head : `${head} · ${message}`}</span>
      <button
        type="button"
        className="dsh-scr-version-button"
        disabled={state === 'checking' || state === 'current'}
        onClick={instruction === null ? onCheck : () => { onCopy(instruction) }}
      >
        {instruction === null ? t('appearance.version.check') : t('appearance.version.copy')}
      </button>
    </div>
  )
}

/**
 * Render the Skin row.
 * @param props - composed slot props.
 * @returns the row element tree.
 */
export function SkinRow({ t, lang, setSkin, setCustomImage, importSkins, exportPack, useStore }: SkinRowComponentProps) {
  const skin = useStore(s => s.skin)
  const hasCustom = useStore(s => s.hasCustom)
  const imported = useStore(s => s.imported)
  const picker = useRef<HTMLInputElement>(null)
  const packPicker = useRef<HTMLInputElement>(null)
  const [state, setState] = useState<CustomState>('idle')
  const [packState, setPackState] = useState<'idle' | 'working' | 'done' | 'failed'>('idle')

  // One entry, two jobs: no image yet means "pick one"; an existing image means
  // "use it", and re-clicking the active entry means "use a different one".
  const onCustomClick = (): void => {
    if (hasCustom && skin !== CUSTOM_SKIN) {
      setSkin(CUSTOM_SKIN)
      return
    }
    setState('idle')
    picker.current?.click()
  }

  const onPicked = (file: File | undefined): void => {
    if (file === undefined) return
    setState('working')
    setCustomImage(file).then(
      () => { setState('idle') },
      () => { setState('failed') },
    )
  }

  const customLabel = state === 'working'
    ? t('appearance.skin.custom.working')
    : state === 'failed'
      ? t('appearance.skin.custom.failed')
      : hasCustom ? t('appearance.skin.custom') : t('appearance.skin.custom.empty')

  return (
    <div className="dsh-scr-group">
      <div className="dsh-scr-skin-title">{t('appearance.skin')}</div>
      <div className="dsh-scr-cube-row">
        <input
          ref={picker}
          type="file"
          accept="image/*"
          className="dsh-scr-file-picker"
          onChange={(event) => {
            onPicked(event.target.files?.[0])
            event.target.value = ''
          }}
        />
        {SKIN_ENTRIES.map(({ id, labelKey }) => id === CUSTOM_SKIN
          ? (
            <button
              key={id}
              type="button"
              className={clsx('dsh-scr-skin-cube', skin === id && hasCustom && 'dsh-scr-selected')}
              aria-pressed={skin === id && hasCustom}
              aria-busy={state === 'working'}
              disabled={state === 'working'}
              data-skin-preview={hasCustom ? id : undefined}
              title={t('appearance.skin.custom.hint')}
              onClick={onCustomClick}
            >
              <span className="dsh-scr-skin-swatch" aria-hidden="true" />
              {customLabel}
            </button>
          )
          : (
            <button
              key={id}
              type="button"
              className={clsx('dsh-scr-skin-cube', skin === id && 'dsh-scr-selected')}
              aria-pressed={skin === id}
              data-skin-preview={id === 'none' ? undefined : id}
              onClick={() => { setSkin(id) }}
            >
              <span className="dsh-scr-skin-swatch" aria-hidden="true" />
              {t(labelKey)}
            </button>
          ))}
        {imported.map(entry => {
          const { id, label } = importedEntry(entry, lang())
          return (
            <button
              key={id}
              type="button"
              className={clsx('dsh-scr-skin-cube', skin === id && 'dsh-scr-selected')}
              aria-pressed={skin === id}
              data-skin-preview={id}
              onClick={() => { setSkin(id) }}
            >
              <span className="dsh-scr-skin-swatch" aria-hidden="true" />
              {label}
            </button>
          )
        })}
      </div>
      <VersionBar t={t} lang={lang} />
      <div className="dsh-scr-pack-bar">
        <input
          ref={packPicker}
          type="file"
          accept="application/json,.json"
          className="dsh-scr-file-picker"
          onChange={(event) => {
            const file = event.target.files?.[0]
            event.target.value = ''
            if (file === undefined) return
            setPackState('working')
            importSkins(file).then(
              () => { setPackState('done') },
              () => { setPackState('failed') },
            )
          }}
        />
        <button
          type="button"
          className="dsh-scr-version-button"
          disabled={packState === 'working'}
          onClick={() => { packPicker.current?.click() }}
        >
          {packState === 'done' ? t('pack.imported') : packState === 'failed' ? t('pack.importFail') : t('pack.import')}
        </button>
        <button
          type="button"
          className="dsh-scr-version-button"
          onClick={() => { void exportPack() }}
        >
          {t('pack.export')}
        </button>
      </div>
    </div>
  )
}
