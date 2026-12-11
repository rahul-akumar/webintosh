/**
 * Main OS store - orchestrates window management and delegates to sub-stores.
 * Uses debounced session persistence (500ms).
 */
import { defineStore } from 'pinia'
import type { OSWindowModel, OSWindowRect, WindowId, ResizeEdge, SnapZone } from '../types/os'
import type { MenuTemplate } from '../types/menu'
import { useDragStore } from './drag'
import { useMenuStore } from './menu'
import { useSessionStore } from './session'
import { STORAGE_KEYS } from '../constants/storage-keys'
import { debounce } from '../utils/debounce'
import { clamp, getViewport } from '../utils/math'
import { getSnapZone, getSnapRect, SNAP_THRESHOLD } from '../utils/snap'
import { hasAppComponent } from '../config/apps'
import { parseSession, parseSettings } from '../utils/sessionSnapshot'
import { useNotifications } from '../composables/useNotifications'
import { prefersReducedMotion } from '../utils/motion'

// Constants
const MIN_W = 240
const MIN_H = 160
const SAVE_DEBOUNCE_MS = 500
const MINIMIZE_ANIMATION_MS = 300
const RESTORE_ANIMATION_MS = 300
const MAXIMIZE_ANIMATION_MS = 250
const SNAP_ANIMATION_MS = 200
// Minimize and restore under "reduce motion": a fade in place (Window.vue).
const FADE_ANIMATION_MS = 150

// Per-store-instance debounced save, kept outside Pinia state (a function
// in state would pollute devtools serialization) and outside a module-level
// singleton (which would leak across store re-creation, breaking test
// isolation). Keyed by the store's $state, not `this`: in dev, Pinia's
// devtools call each action through a new tracking Proxy, so `this` differs
// per call and every save got a fresh timer that cancel()/flush() could
// never reach.
const debouncedSaveFns = new WeakMap<object, ReturnType<typeof debounce>>()

interface OSState {
  // Window state (kept here as core OS concern)
  windows: OSWindowModel[]
  nextWindowId: number
  nextZ: number
  focusedId: WindowId | null
  // OS config
  clock: string
  menuBarHeight: number
  desktopPadding: number
  /**
   * Why the last save fell short, if it did: 'wallpaper' when everything
   * but an uploaded wallpaper was saved, 'document' when everything but a
   * window's document was, 'storage' when nothing could be.
   * Each change is reported to the user once; a full save clears it.
   */
  saveProblem: SaveProblem | null
  /** Names this tab (this store instance) in STORAGE_KEYS.SESSION_OWNER. */
  tabId: string
}

export type SaveProblem = 'wallpaper' | 'document' | 'storage'

const SAVE_PROBLEM_NOTICES: Record<SaveProblem, { title: string; message: string }> = {
  wallpaper: {
    title: 'Wallpaper not saved',
    message: 'This image is too large to keep after a reload. Your other changes are saved.',
  },
  document: {
    title: 'Document not saved',
    message: 'This document is too large to keep after a reload. Your other changes are saved.',
  },
  storage: {
    title: 'Changes not saved',
    message: 'Browser storage is full or blocked, so your desktop will reset after a reload.',
  },
}

function writeJson(key: string, value: object): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(value))
    return true
  } catch {
    // Quota exceeded, or storage blocked by the browser.
    return false
  }
}

function readItem(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    // Storage can be unavailable (blocked by the browser).
    return null
  }
}

/** Unique enough to tell open tabs apart; randomUUID needs a secure context. */
function newTabId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`
}

/**
 * Main OS store - orchestrates sub-stores for drag, menu, and session.
 */
/**
 * Windows whose app asks before closing (TextEdit, with unsaved text). The
 * guard returns true when it has taken over: the window stays open and the
 * app asks the user, closing it later with closeWindow(id, { force: true }).
 */
const closeGuards = new Map<WindowId, () => boolean>()

/** Ask before closing this window; returns the function that stops asking. */
export function setCloseGuard(id: WindowId, guard: () => boolean): () => void {
  closeGuards.set(id, guard)
  return () => {
    if (closeGuards.get(id) === guard) closeGuards.delete(id)
  }
}

export const useOSStore = defineStore('os', {
  state: (): OSState => ({
    windows: [],
    nextWindowId: 1,
    nextZ: 100,
    focusedId: null,
    clock: '',
    menuBarHeight: 40,
    desktopPadding: 8,
    saveProblem: null,
    tabId: newTabId(),
  }),

  getters: {
    orderedWindows: (s): OSWindowModel[] =>
      [...s.windows]
        .filter((w) => w.displayState !== 'minimized' || w.animationState === 'minimizing' || w.animationState === 'restoring')
        .sort((a, b) => a.zIndex - b.zIndex),

    focused: (s): OSWindowModel | null =>
      s.windows.find((w) => w.id === s.focusedId) ?? null,

    activeAppId(): string | null {
      return this.focused?.appId ?? null
    },

    activeMenuTemplate(): MenuTemplate {
      return {
        id: 'system-stub',
        title: this.activeAppId ? 'App' : 'Webintosh',
        sections: [],
      }
    },

    // --- Delegated getters from sub-stores ---
    /** Current drag state (delegated to drag store) */
    drag(): { active: boolean; windowId: WindowId | null; resizing: boolean; edge: ResizeEdge | null } {
      const dragStore = useDragStore()
      return {
        active: dragStore.isActive,
        windowId: dragStore.activeWindowId,
        resizing: dragStore.isResizing,
        edge: dragStore.resizeEdge,
      }
    },

    /** Current menu state (delegated to menu store) */
    menu(): { openType: 'none' | 'menubar' | 'context'; menubarIndex: number | null; activePath: number[]; contextPos: { x: number; y: number } | null; contextTemplate: MenuTemplate | null } {
      const menuStore = useMenuStore()
      return {
        openType: menuStore.openType,
        menubarIndex: menuStore.menubarIndex,
        activePath: menuStore.activePath,
        contextPos: menuStore.contextPos,
        contextTemplate: menuStore.contextTemplate,
      }
    },

    /** Wallpaper (delegated to session store) */
    wallpaper(): { type: string; value: string } | null {
      return useSessionStore().wallpaper
    },

    /** Theme (delegated to session store) */
    theme(): string {
      return useSessionStore().theme
    },

    /**
     * Resolve the target rect for a snap zone, using the same viewport/pad/
     * min-size constants endDrag applies on release - so the preview overlay
     * (WindowManager.vue) always matches exactly what dropping will produce.
     */
    previewRectForZone() {
      return (zone: SnapZone): OSWindowRect => {
        const { vw, vh } = getViewport()
        return getSnapRect(zone, {
          vw,
          vh,
          pad: this.desktopPadding,
          menuBarHeight: this.menuBarHeight,
          minW: MIN_W,
          minH: MIN_H,
        })
      }
    },
  },

  actions: {
    // --- Session persistence (debounced) ---
    _getDebouncedSave() {
      let fn = debouncedSaveFns.get(this.$state)
      if (!fn) {
        fn = debounce(() => {
          this._writeToStorage()
        }, SAVE_DEBOUNCE_MS)
        debouncedSaveFns.set(this.$state, fn)
      }
      return fn
    },

    saveSession(): void {
      this._getDebouncedSave()()
    },

    /** Write a pending debounced save now (the page is being hidden or closed). */
    flushSession(): void {
      this._getDebouncedSave().flush()
    },

    saveSessionImmediate(): void {
      this._getDebouncedSave().cancel()
      this._writeToStorage()
    },

    // Several tabs can be open on one localStorage. Settings are shared:
    // written only when they change (_writeSettings), so a tab still holding
    // old ones never writes them back, and applied live in the other tabs
    // (applySettingsFromStorage). Windows are per tab: only the tab used
    // last saves its layout (claimLayout), so a background tab re-fitting
    // its windows can't replace the layout of the one in use.

    _windowsSnapshot() {
      return {
        windows: this.windows.map((w) => ({
          id: w.id,
          title: w.title,
          kind: w.kind,
          rect: w.rect,
          zIndex: w.zIndex,
          appId: w.appId ?? null,
          resizable: w.resizable ?? true,
          minimizable: w.minimizable ?? true,
          maximizable: w.maximizable ?? true,
          closable: w.closable ?? true,
          displayState: w.displayState ?? 'normal',
          lastNormalRect: w.lastNormalRect ?? null,
          snapped: w.snapped ?? null,
          preSnapRect: w.preSnapRect ?? null,
          appState: w.appState ?? null,
        })),
        nextWindowId: this.nextWindowId,
        nextZ: this.nextZ,
      }
    },

    _writeToStorage(): void {
      if (!this._ownsLayout()) return
      const snapshot = this._windowsSnapshot()
      if (writeJson(STORAGE_KEYS.SESSION, snapshot)) {
        // Settings are saved separately and may still be short a wallpaper.
        if (this.saveProblem === 'storage' || this.saveProblem === 'document') this._setSaveProblem(null)
        return
      }
      // A document (an app's state, such as text with pasted images) is the
      // only part of the layout that can grow past the quota. Leave out the
      // largest until the rest fits; those windows reopen empty.
      const sized = snapshot.windows
        .filter((w) => w.appState)
        .map((w) => ({ w, size: JSON.stringify(w.appState).length }))
        .sort((a, b) => b.size - a.size)
      for (const { w } of sized) {
        w.appState = null
        if (writeJson(STORAGE_KEYS.SESSION, snapshot)) {
          this._setSaveProblem('document')
          return
        }
      }
      this._setSaveProblem('storage')
    },

    _writeSettings(): void {
      const settings = useSessionStore().getSnapshot()
      if (writeJson(STORAGE_KEYS.SETTINGS, settings)) {
        // A document left out of the layout is still left out.
        if (this.saveProblem !== 'document') this._setSaveProblem(null)
        return
      }
      // An uploaded wallpaper (a data: URL) is the only field that can grow
      // past the storage quota. Save the rest so later changes still
      // persist; the next boot then uses the default wallpaper.
      if (settings.wallpaper?.value.startsWith('data:') && writeJson(STORAGE_KEYS.SETTINGS, { ...settings, wallpaper: null })) {
        this._setSaveProblem('wallpaper')
        return
      }
      this._setSaveProblem('storage')
    },

    _ownsLayout(): boolean {
      let owner: string | null
      try {
        owner = localStorage.getItem(STORAGE_KEYS.SESSION_OWNER)
      } catch {
        return true
      }
      // No owner yet (first run, or storage cleared): any tab may save.
      return owner === null || owner === this.tabId
    },

    /**
     * Make this tab the one whose windows are saved, and save them now: it
     * is the tab being used. Called on load and on any input or focus.
     */
    claimLayout(): void {
      try {
        if (localStorage.getItem(STORAGE_KEYS.SESSION_OWNER) === this.tabId) return
        localStorage.setItem(STORAGE_KEYS.SESSION_OWNER, this.tabId)
      } catch {
        return
      }
      this.saveSessionImmediate()
    },

    /** Another tab saved settings: show them here too. */
    applySettingsFromStorage(raw: string | null): void {
      const settings = parseSettings(raw)
      if (!settings) return
      const sessionStore = useSessionStore()
      if (settings.theme && settings.theme !== sessionStore.theme) sessionStore.setTheme(settings.theme)
      // Null when the other tab's wallpaper was too large to save; this tab
      // keeps showing its own rather than dropping to the default.
      if (settings.wallpaper) sessionStore.setWallpaper(settings.wallpaper)
    },

    _setSaveProblem(problem: SaveProblem | null): void {
      if (problem === this.saveProblem) return
      this.saveProblem = problem
      if (problem) {
        useNotifications().showNotification({
          ...SAVE_PROBLEM_NOTICES[problem],
          type: 'warning',
          duration: 8000,
          sound: false,
        })
      }
    },

    loadSession(): void {
      const sessionStore = useSessionStore()
      // Validated field by field (see utils/sessionSnapshot.ts). Apps are
      // checked against the static registry, not the apps store:
      // loadSession() runs before registerApps(), so the store would still
      // be empty here.
      const session = parseSession(readItem(STORAGE_KEYS.SESSION), { isKnownApp: hasAppComponent })
      const settings = parseSettings(readItem(STORAGE_KEYS.SETTINGS))
      this.windows = session.windows
      this.nextWindowId = session.nextWindowId
      // Sessions saved before settings had their own key carry them.
      const { theme, wallpaper } = settings ?? session
      sessionStore.loadFromSnapshot({ wallpaper, theme: theme ?? undefined })
      if (!settings && (session.theme || session.wallpaper)) {
        // Move them over. The windows are rewritten first, without them, so
        // a large uploaded wallpaper is never stored twice.
        if (writeJson(STORAGE_KEYS.SESSION, this._windowsSnapshot())) this._writeSettings()
      }
      // Saved z-indexes may be stale or out of range; keep their order but
      // renumber them, and pull windows saved on a larger screen back into
      // this viewport.
      this.normalizeZOrder()
      this.realignAllToBounds()
      this.focusTopMost()
    },

    // --- Focus ---
    setFocused(id: WindowId | null): void {
      this.focusedId = id
    },

    focusTopMost(): void {
      // Exclude windows mid-minimize too: minimizeWindow() calls this
      // synchronously, before displayState flips to 'minimized' (that only
      // happens once the animation timeout fires), so without this the
      // window being minimized would just re-select itself as "topmost".
      const candidates = this.windows
        .filter((w) => w.displayState !== 'minimized' && w.animationState !== 'minimizing')
        .sort((a, b) => a.zIndex - b.zIndex)
      const top = candidates[candidates.length - 1] ?? null
      this.focusedId = top ? top.id : null
    },

    // --- Clock ---
    tickClock(): void {
      const d = new Date()
      const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
      const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
      const day = days[d.getDay()]
      const date = d.getDate()
      const month = months[d.getMonth()]
      const time = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', hour12: true })
      this.clock = `${day} ${date} ${month} ${time}`
    },

    // --- Bounds ---
    ensureBounds(w: OSWindowModel): void {
      const { vw, vh } = getViewport()
      const pad = this.desktopPadding
      const minX = pad
      const minY = this.menuBarHeight
      const maxWidth = Math.max(MIN_W, vw - pad * 2)
      const maxHeight = Math.max(MIN_H, vh - this.menuBarHeight - pad)
      w.rect.width = Math.floor(clamp(w.rect.width, MIN_W, maxWidth))
      w.rect.height = Math.floor(clamp(w.rect.height, MIN_H, maxHeight))
      const maxX = vw - w.rect.width - pad
      const maxY = vh - w.rect.height - pad
      w.rect.x = Math.round(clamp(w.rect.x, minX, Math.max(minX, maxX)))
      w.rect.y = Math.round(clamp(w.rect.y, minY, Math.max(minY, maxY)))
    },

    realignAllToBounds(): void {
      const { vw, vh } = getViewport()
      for (const w of this.windows) {
        if (w.snapped) {
          // Re-apply the snap rect instead of clamping, so halves keep
          // tiling the new viewport exactly - clamping after the fact would
          // fight the snap rect and leave stale half-sizes.
          w.rect = getSnapRect(w.snapped, {
            vw,
            vh,
            pad: this.desktopPadding,
            menuBarHeight: this.menuBarHeight,
            minW: MIN_W,
            minH: MIN_H,
          })
        } else {
          this.ensureBounds(w)
        }
      }
      this.saveSession()
    },

    getViewportConstraints() {
      const { vw, vh } = getViewport()
      const pad = this.desktopPadding
      return {
        minW: MIN_W,
        minH: MIN_H,
        minX: pad,
        minY: this.menuBarHeight,
        maxX: vw - pad,
        maxY: vh - pad,
        vw,
        vh,
        pad,
      }
    },

    // --- Window CRUD ---
    openWindow(partial?: Partial<OSWindowModel> & { title?: string }): WindowId {
      const id = this.nextWindowId++
      const baseWidth = partial?.rect?.width ?? 360
      const baseHeight = partial?.rect?.height ?? 220
      const offset = (this.windows.length % 6) * 24
      const w: OSWindowModel = {
        id,
        title: partial?.title ?? `Window ${id}`,
        kind: partial?.kind ?? 'blank',
        rect: {
          x: (partial?.rect?.x ?? 60) + offset,
          y: (partial?.rect?.y ?? this.menuBarHeight + 20) + offset,
          width: baseWidth,
          height: baseHeight,
        },
        zIndex: this.nextZ++,
        appId: partial?.appId,
        resizable: partial?.resizable ?? true,
        minimizable: partial?.minimizable ?? true,
        maximizable: partial?.maximizable ?? true,
        closable: partial?.closable ?? true,
        displayState: 'normal',
        animationState: 'none',
        metadata: partial?.metadata,
        appState: partial?.appState,
      }
      this.windows.push(w)
      this.bringToFront(w.id)
      this.saveSession()
      return w.id
    },

    closeWindow(id: WindowId, options: { force?: boolean } = {}): void {
      if (!options.force && closeGuards.get(id)?.()) return
      const dragStore = useDragStore()
      if (dragStore.isInteractingWith(id)) {
        dragStore.endInteraction()
      }
      this.windows = this.windows.filter((w) => w.id !== id)
      if (this.focusedId === id) {
        this.focusTopMost()
      }
      this.saveSessionImmediate()
    },

    bringToFront(id: WindowId): void {
      const w = this.windows.find((w) => w.id === id)
      if (!w) return
      w.zIndex = this.nextZ++
      this.setFocused(id)
      if (this.nextZ > 10000) {
        this.normalizeZOrder()
      }
      this.saveSession()
    },

    normalizeZOrder(): void {
      const base = 100
      const sorted = [...this.windows].sort((a, b) => a.zIndex - b.zIndex)
      let z = base
      for (const w of sorted) {
        w.zIndex = z++
      }
      this.nextZ = z
    },

    // --- Dragging (delegates to drag store) ---
    startDrag(id: WindowId, clientX: number, clientY: number): void {
      const w = this.windows.find((w) => w.id === id)
      if (!w) return
      const dragStore = useDragStore()
      dragStore.startDrag(id, clientX, clientY, w.rect.x, w.rect.y)
      this.bringToFront(id)
    },

    dragTo(clientX: number, clientY: number): void {
      const dragStore = useDragStore()
      if (!dragStore.isDragging) return
      const w = this.windows.find((w) => w.id === dragStore.activeWindowId)
      if (!w) return

      // Unsnap under the cursor: any pointer movement during a drag of a
      // snapped window restores its pre-snap size, keeping the pointer's
      // proportional x-position in the title bar and its y-offset, then
      // rebases the drag origin so the normal move below doesn't jump the
      // window using stale start coordinates.
      if (w.snapped && w.preSnapRect) {
        const xFraction = w.rect.width > 0 ? (clientX - w.rect.x) / w.rect.width : 0.5
        const yOffset = clientY - w.rect.y
        const newWidth = w.preSnapRect.width
        const newHeight = w.preSnapRect.height
        const newX = clientX - xFraction * newWidth
        const newY = clientY - yOffset
        w.rect = { x: newX, y: newY, width: newWidth, height: newHeight }
        w.snapped = undefined
        w.preSnapRect = undefined
        dragStore.rebaseDragOrigin(clientX, clientY, newX, newY)
      }

      const pos = dragStore.calculateDragPosition(clientX, clientY)
      if (!pos) return
      w.rect.x = pos.x
      w.rect.y = pos.y
      this.ensureBounds(w)

      // Track the snap candidate under the pointer (resizable windows only -
      // snapping is a resize).
      const zone = w.resizable === false ? null : getSnapZone(clientX, clientY, getViewport().vw, SNAP_THRESHOLD)
      dragStore.setSnapCandidate(zone)
    },

    endDrag(): void {
      const dragStore = useDragStore()
      const windowId = dragStore.activeWindowId
      const candidate = dragStore.snapCandidate
      const w = windowId != null ? this.windows.find((w) => w.id === windowId) : undefined

      dragStore.endInteraction()

      if (w && candidate) {
        w.preSnapRect = { ...w.rect }
        w.snapped = candidate
        // A snap always lands the window in a normal, partial-screen state -
        // even if it was still 'maximized' (its header stays draggable while
        // maximized). Left uncleared, this would strand the window reporting
        // 'maximized' while snapped, and a later unmaximize would restore
        // lastNormalRect but skip clearing snapped/preSnapRect, leaving a
        // stale unsnap ready to balloon the window on the next drag.
        w.displayState = 'normal'

        const targetRect = getSnapRect(candidate, {
          vw: getViewport().vw,
          vh: getViewport().vh,
          pad: this.desktopPadding,
          menuBarHeight: this.menuBarHeight,
          minW: MIN_W,
          minH: MIN_H,
        })

        this.animateGeometry(w, 'snapping', SNAP_ANIMATION_MS, () => {
          w.rect = targetRect
        })
      }

      this.saveSession()
    },

    /**
     * Cancel the active drag/resize without applying a pending snap (used by
     * the ESC key path). Unlike endDrag(), a live snap candidate is dropped,
     * not applied - the window stays wherever dragTo() last left it.
     */
    cancelDrag(): void {
      const dragStore = useDragStore()
      dragStore.endInteraction()
      this.saveSession()
    },

    // --- Resizing (delegates to drag store) ---
    startResize(id: WindowId, edge: ResizeEdge | null, clientX: number, clientY: number): void {
      const w = this.windows.find((w) => w.id === id)
      if (!w || w.resizable === false || !edge) return
      // Manual geometry change ends snap; the rect itself is left as-is.
      w.snapped = undefined
      w.preSnapRect = undefined
      const dragStore = useDragStore()
      dragStore.startResize(id, edge, clientX, clientY, { ...w.rect })
      this.bringToFront(id)
    },

    resizeTo(clientX: number, clientY: number): void {
      const dragStore = useDragStore()
      if (!dragStore.isResizing) return
      const constraints = this.getViewportConstraints()
      const newRect = dragStore.calculateResizeGeometry(clientX, clientY, constraints)
      if (!newRect) return
      const w = this.windows.find((w) => w.id === dragStore.activeWindowId)
      if (!w) return
      w.rect = newRect
    },

    endResize(): void {
      this.endDrag()
    },

    // --- Maximize / Minimize ---
    toggleMaximize(id: WindowId): void {
      const w = this.windows.find((w) => w.id === id)
      if (!w) return

      // Respect the maximizable flag here, at the single chokepoint - not
      // just in the UI (button/dblclick guards in Window.vue) - so the
      // Window menu's Zoom command and its accelerator can't bypass it too.
      if (w.maximizable === false) return

      // Skip if already animating
      if (w.animationState === 'maximizing' || w.animationState === 'unmaximizing') return
      
      const { vw, vh } = getViewport()
      const pad = this.desktopPadding
      
      if (w.displayState !== 'maximized') {
        // Maximizing. If the window is snapped, seed lastNormalRect from its
        // true pre-snap geometry (not the snapped rect) so unmaximize
        // returns there, then clear the snap flags.
        w.lastNormalRect = w.snapped && w.preSnapRect ? { ...w.preSnapRect } : { ...w.rect }
        w.snapped = undefined
        w.preSnapRect = undefined

        this.animateGeometry(w, 'maximizing', MAXIMIZE_ANIMATION_MS, () => {
          w.rect.x = pad
          w.rect.y = this.menuBarHeight
          w.rect.width = Math.floor(Math.max(MIN_W, vw - pad * 2))
          w.rect.height = Math.floor(Math.max(MIN_H, vh - this.menuBarHeight - pad))
          w.displayState = 'maximized'
        })
      } else {
        // Unmaximizing. Defensively clear snap fields too - normally already
        // undefined (the maximizing branch above clears them), but a window
        // dragged into a snap zone while still maximized could otherwise
        // leave them set, priming a stale unsnap on the next drag.
        w.snapped = undefined
        w.preSnapRect = undefined

        this.animateGeometry(w, 'unmaximizing', MAXIMIZE_ANIMATION_MS, () => {
          if (w.lastNormalRect) {
            w.rect = { ...w.lastNormalRect }
          }
          w.displayState = 'normal'
        })
      }
      
      this.bringToFront(id)
    },

    minimizeWindow(id: WindowId): void {
      const w = this.windows.find((w) => w.id === id)
      if (!w || w.animationState === 'minimizing') return

      // Respect the minimizable flag here, at the single chokepoint used by
      // the window control button, toggleMinimize(), the Window menu's
      // Minimize command, and its accelerator - so none of those paths can
      // orphan a window whose appId has no Dock entry (e.g. KeyStation's
      // Keyboard Layout Guide) by minimizing it with no way back.
      if (w.minimizable === false) return

      // Start minimize animation
      w.animationState = 'minimizing'
      if (this.focusedId === id) this.focusTopMost()
      
      // After animation completes, set final state
      setTimeout(() => {
        const win = this.windows.find((win) => win.id === id)
        if (win && win.animationState === 'minimizing') {
          win.displayState = 'minimized'
          win.animationState = 'none'
          this.saveSessionImmediate()
        }
      }, prefersReducedMotion() ? FADE_ANIMATION_MS : MINIMIZE_ANIMATION_MS)
    },

    restoreWindow(id: WindowId): void {
      const w = this.windows.find((w) => w.id === id)
      if (!w || w.animationState === 'restoring') return
      
      // Set display state immediately so window is visible, then animate
      w.displayState = 'normal'
      w.animationState = 'restoring'
      this.bringToFront(id)
      
      // After animation completes, clear animation state
      setTimeout(() => {
        const win = this.windows.find((win) => win.id === id)
        if (win && win.animationState === 'restoring') {
          win.animationState = 'none'
          this.saveSessionImmediate()
        }
      }, prefersReducedMotion() ? FADE_ANIMATION_MS : RESTORE_ANIMATION_MS)
    },

    /**
     * Move or resize a window to where apply() puts it, tweened by the CSS
     * transition that the animation state's class turns on (Window.vue). A
     * timer, not transitionend, ends the state: the event never fires when
     * the transition is skipped (an unchanged rect, a hidden tab).
     *
     * Under "reduce motion" the window jumps straight there instead.
     */
    animateGeometry(
      w: OSWindowModel,
      state: 'maximizing' | 'unmaximizing' | 'snapping',
      ms: number,
      apply: () => void,
    ): void {
      if (prefersReducedMotion()) {
        apply()
        this.saveSessionImmediate()
        return
      }
      w.animationState = state
      // The next frame, so the transition class is on before the rect changes.
      requestAnimationFrame(apply)
      setTimeout(() => {
        const win = this.windows.find((win) => win.id === w.id)
        if (win && win.animationState === state) {
          win.animationState = 'none'
          this.saveSessionImmediate()
        }
      }, ms)
    },

    toggleMinimize(id: WindowId): void {
      const w = this.windows.find((w) => w.id === id)
      if (!w) return
      if (w.displayState === 'minimized') this.restoreWindow(id)
      else this.minimizeWindow(id)
    },

    /** Keep what the app in a window needs after a reload (see OSWindowModel.appState). */
    setAppState(id: WindowId, state: Record<string, unknown>): void {
      const w = this.windows.find((w) => w.id === id)
      if (!w) return
      w.appState = state
      this.saveSession()
    },

    setWindowRect(id: WindowId, rect: Partial<OSWindowRect>): void {
      const w = this.windows.find((w) => w.id === id)
      if (!w) return
      w.rect = { ...w.rect, ...rect }
      this.ensureBounds(w)
      this.saveSession()
    },

    // --- Menu (delegates to menu store) ---
    openMenubar(index?: number): void {
      const menuStore = useMenuStore()
      menuStore.openMenubar(index)
    },

    openContext(x: number, y: number, template: MenuTemplate): void {
      const menuStore = useMenuStore()
      menuStore.openContext(x, y, template)
    },

    setActivePath(path: number[]): void {
      const menuStore = useMenuStore()
      menuStore.setActivePath(path)
    },

    closeMenu(): void {
      const menuStore = useMenuStore()
      menuStore.closeMenu()
    },

    // --- Wallpaper & Theme (delegates to session store) ---
    setWallpaper(wallpaper: { type: string; value: string } | null): void {
      const sessionStore = useSessionStore()
      sessionStore.setWallpaper(wallpaper)
      this._writeSettings()
    },

    setTheme(theme: string): void {
      const sessionStore = useSessionStore()
      sessionStore.setTheme(theme)
      this._writeSettings()
    },

    applyTheme(theme: string): void {
      const sessionStore = useSessionStore()
      sessionStore.applyTheme(theme)
    },

    initTheme(): void {
      const sessionStore = useSessionStore()
      if (sessionStore.theme) {
        sessionStore.applyTheme(sessionStore.theme)
      }
    },
  },
})
