/**
 * Browser half of the update check: read the version, ask for a check, and
 * hand back an instruction the user can paste at an agent.
 *
 * No automatic install, on purpose. This is a skin system living inside someone
 * else's working tree, which they may well have edited; anything that installed
 * over it would quietly delete that. The most this offers is text describing
 * what to do.
 */

import { SKIN_REPO } from '../skin-version.ts'
import { UPDATE_CHECK_FLAG, UPDATE_CHECK_ROUTE, type UpdateReport } from '../update-contract.ts'

/** A report the row can render when the Host cannot be reached at all. */
const UNREACHABLE: UpdateReport = { current: 'unknown', harness: 'unknown', latest: null, state: 'unavailable' }

/**
 * Read the running version, or run a real check against the release feed.
 * @param online - whether to let the Host go online.
 * @returns the Host's report, degraded rather than thrown on any failure.
 */
export async function fetchUpdateReport(online: boolean): Promise<UpdateReport> {
  const url = online ? `${UPDATE_CHECK_ROUTE}?${UPDATE_CHECK_FLAG}=1` : UPDATE_CHECK_ROUTE
  try {
    const res = await fetch(url, { headers: { accept: 'application/json' } })
    if (!res.ok) return UNREACHABLE
    return await res.json() as UpdateReport
  } catch {
    return UNREACHABLE
  }
}

/**
 * Whether this UI runs inside the official Electron desktop shell: its
 * `dsh-app://` protocol is the one carrier the `dsh plugin` CLI never
 * touches (the desktop profile is reserved), so update guidance differs.
 */
function isDesktopCarrier(): boolean {
  try {
    return typeof location !== 'undefined' && location.protocol === 'dsh-app:'
  } catch {
    return false
  }
}

/**
 * The text offered when a newer version exists.
 *
 * It asks for the user's own skins and settings to survive, because this runs
 * inside a working tree rather than over a pristine install.
 * @param report - a report whose state is `outdated`.
 * @returns the instruction to paste.
 */
export function updateInstruction(report: UpdateReport, lang: 'zh' | 'en' = 'zh'): string {
  const desktop = isDesktopCarrier()
  if (lang === 'en') {
    if (desktop) {
      return [
        'Please update DeepSeek Harness Skin (bundle edition) to the latest version:',
        `https://github.com/${SKIN_REPO}`,
        '',
        `Current skin system version: v${report.current}`,
        `Latest published version: v${report.latest ?? 'unknown'}`,
        `Current DSH version: ${report.harness}`,
        '',
        'In the desktop app, open the plugin manager and update "dsh-skin-center", then restart the app.',
        '',
        'After updating, confirm the skin selection, custom-skin colours and background are intact.',
      ].join('\n')
    }
    return [
      'Please update DeepSeek Harness Skin (bundle edition) to the latest version:',
      `https://github.com/${SKIN_REPO}`,
      '',
      `Current skin system version: v${report.current}`,
      `Latest published version: v${report.latest ?? 'unknown'}`,
      `Current DSH version: ${report.harness}`,
      '',
      'Run in your terminal:',
      'dsh plugin --profile web update dsh-skin-center',
      '',
      'After updating, confirm the skin selection, custom-skin colours and background are intact.',
    ].join('\n')
  }
  if (desktop) {
    return [
      '请把 DeepSeek Harness Skin（bundle 版）更新到最新版：',
      `https://github.com/${SKIN_REPO}`,
      '',
      `当前皮肤系统版本：v${report.current}`,
      `最新发布版本：v${report.latest ?? 'unknown'}`,
      `当前 DSH 版本：${report.harness}`,
      '',
      '在桌面端的「插件管理」里更新 dsh-skin-center，然后重启应用。',
      '',
      '更新后确认皮肤选择、自定义皮肤取色和背景图都正常。',
    ].join('\n')
  }
  return [
    '请把 DeepSeek Harness Skin（bundle 版）更新到最新版：',
    `https://github.com/${SKIN_REPO}`,
    '',
    `当前皮肤系统版本：v${report.current}`,
    `最新发布版本：v${report.latest ?? 'unknown'}`,
    `当前 DSH 版本：${report.harness}`,
    '',
    '在终端执行：',
    'dsh plugin --profile web update dsh-skin-center',
    '',
    '更新后确认皮肤选择、自定义皮肤取色和背景图都正常。',
  ].join('\n')
}
