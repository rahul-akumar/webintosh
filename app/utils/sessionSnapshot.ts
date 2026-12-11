/**
 * Parsing for the saved session and settings in localStorage.
 *
 * The saved JSON is untrusted: older versions wrote other shapes, storage
 * can be truncated or edited, and anything accepted here is rendered on the
 * next boot - a window with a non-numeric rect used to break opening every
 * app until storage was cleared. So every field is checked, bad windows are
 * dropped one at a time instead of discarding the whole session, and
 * anything unusable falls back to a default.
 */
import type {
  OSWindowKind,
  OSWindowModel,
  OSWindowRect,
  SnapZone,
  WindowDisplayState,
} from '../types/os'
import { isThemeId, type ThemeId } from '../constants/themes'

export interface Wallpaper {
  type: string
  value: string
}

export interface ParsedSession {
  /** Valid windows, ids unique. zIndex is kept as saved; the store renormalizes it. */
  windows: OSWindowModel[]
  /** Saved counter, raised past every restored id so new ids never collide. */
  nextWindowId: number
  /** Null when absent or unknown: keep the default theme. */
  theme: ThemeId | null
  /** Null when absent or malformed: use the default wallpaper. */
  wallpaper: Wallpaper | null
}

export interface ParseSessionOptions {
  /** Whether an appId still names a registered app; others are dropped. */
  isKnownApp(appId: string): boolean
}

const WINDOW_KINDS: readonly OSWindowKind[] = ['blank', 'system', 'app']
const DISPLAY_STATES: readonly WindowDisplayState[] = ['normal', 'minimized', 'maximized']
const SNAP_ZONES: readonly SnapZone[] = ['left', 'right', 'top']
const WALLPAPER_TYPES = ['image', 'video', 'gif', 'gradient', 'color']

type UnknownRecord = Record<string, unknown>

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

function oneOf<T extends string>(value: unknown, allowed: readonly T[]): T | undefined {
  return (allowed as readonly unknown[]).includes(value) ? (value as T) : undefined
}

function parseRect(value: unknown): OSWindowRect | undefined {
  if (!isRecord(value)) return undefined
  const { x, y, width, height } = value
  if (!isFiniteNumber(x) || !isFiniteNumber(y) || !isFiniteNumber(width) || !isFiniteNumber(height)) {
    return undefined
  }
  if (width <= 0 || height <= 0) return undefined
  return { x, y, width, height }
}

function flag(value: unknown): boolean {
  return typeof value === 'boolean' ? value : true
}

function parseWindow(value: unknown, opts: ParseSessionOptions): OSWindowModel | null {
  if (!isRecord(value)) return null

  const id = value.id
  if (typeof id !== 'number' || !Number.isSafeInteger(id) || id < 1) return null

  const rect = parseRect(value.rect)
  if (!rect) return null

  const appId = typeof value.appId === 'string' && value.appId !== '' ? value.appId : undefined
  // A window for an app that no longer exists (e.g. one removed since the
  // session was saved) would be an empty ghost.
  if (appId && !opts.isKnownApp(appId)) return null

  // Sessions saved before displayState used minimized/maximized booleans.
  const displayState =
    oneOf(value.displayState, DISPLAY_STATES) ??
    (value.minimized === true ? 'minimized' : value.maximized === true ? 'maximized' : 'normal')

  const snapped = oneOf(value.snapped, SNAP_ZONES)

  return {
    id,
    title: typeof value.title === 'string' ? value.title : '',
    kind: oneOf(value.kind, WINDOW_KINDS) ?? (appId ? 'app' : 'blank'),
    rect,
    zIndex: isFiniteNumber(value.zIndex) ? value.zIndex : 0,
    appId,
    resizable: flag(value.resizable),
    minimizable: flag(value.minimizable),
    maximizable: flag(value.maximizable),
    closable: flag(value.closable),
    displayState,
    animationState: 'none',
    lastNormalRect: parseRect(value.lastNormalRect),
    snapped,
    // Only meaningful while snapped.
    preSnapRect: snapped ? parseRect(value.preSnapRect) : undefined,
    appState: isRecord(value.appState) ? value.appState : undefined,
  }
}

function parseWallpaper(value: unknown): Wallpaper | null {
  if (!isRecord(value)) return null
  const { type, value: source } = value
  if (typeof type !== 'string' || !WALLPAPER_TYPES.includes(type)) return null
  if (typeof source !== 'string' || source === '') return null
  return { type, value: source }
}

function parseRoot(raw: string | null): UnknownRecord | null {
  if (raw === null) return null
  try {
    const data: unknown = JSON.parse(raw)
    return isRecord(data) ? data : null
  } catch {
    return null
  }
}

/**
 * Parse the raw saved session (the localStorage string, or null when there
 * is none). Never throws. Sessions saved before settings got their own key
 * also carry the theme and wallpaper; those are returned for migration.
 */
export function parseSession(raw: string | null, opts: ParseSessionOptions): ParsedSession {
  const root = parseRoot(raw) ?? {}

  const windows: OSWindowModel[] = []
  const seen = new Set<number>()
  for (const entry of Array.isArray(root.windows) ? root.windows : []) {
    const w = parseWindow(entry, opts)
    if (!w || seen.has(w.id)) continue
    seen.add(w.id)
    windows.push(w)
  }

  const maxId = windows.reduce((max, w) => Math.max(max, w.id), 0)
  const savedNextId =
    typeof root.nextWindowId === 'number' && Number.isSafeInteger(root.nextWindowId)
      ? root.nextWindowId
      : 1
  const nextWindowId = Math.max(savedNextId, maxId + 1, 1)

  return {
    windows,
    nextWindowId,
    theme: isThemeId(root.theme) ? root.theme : null,
    wallpaper: parseWallpaper(root.wallpaper),
  }
}

export interface ParsedSettings {
  /** Null when absent or unknown: keep the current theme. */
  theme: ThemeId | null
  /** Null when absent or malformed: keep the current wallpaper. */
  wallpaper: Wallpaper | null
}

/**
 * Parse the raw saved settings, shared by every open tab. Null when there
 * are none or they aren't a JSON object. Never throws.
 */
export function parseSettings(raw: string | null): ParsedSettings | null {
  const root = parseRoot(raw)
  if (!root) return null
  return {
    theme: isThemeId(root.theme) ? root.theme : null,
    wallpaper: parseWallpaper(root.wallpaper),
  }
}
