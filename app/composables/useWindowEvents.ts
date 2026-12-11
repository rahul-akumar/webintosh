import { onMounted, onUnmounted } from 'vue'
import { useOSStore } from '../stores/os'
import { useOverlayStore } from '../stores/overlay'
import { useAppsStore } from '../stores/apps'
import { execute, executeItem, isItemEnabled, registerDefaultCommands } from '../utils/menuCommands'
import { findAcceleratorItem } from '../utils/accelerators'
import { resolveMenuTemplate } from '../components/os/menus'
import { useKeyboardShortcuts } from './useKeyboardShortcuts'

/**
 * Extract clientX/clientY from touch event.
 */
function getTouchPosition(e: TouchEvent): { clientX: number; clientY: number } | null {
  const touch = e.touches[0] || e.changedTouches[0]
  if (!touch) return null
  return { clientX: touch.clientX, clientY: touch.clientY }
}

/**
 * Composable that sets up global event listeners for window management.
 * Handles mouse/touch drag/resize, keyboard shortcuts, and viewport resize.
 */
export function useWindowEvents() {
  const store = useOSStore()
  const overlay = useOverlayStore()
  const apps = useAppsStore()
  const { isMac, isModifierPressed } = useKeyboardShortcuts()

  let resizeTimer: number | undefined

  // --- Mouse handlers ---

  function onMouseMove(e: MouseEvent) {
    if (!store.drag.active) return
    // The button is already up: it was released where this page couldn't
    // see it (another app took focus, a native menu swallowed the release).
    // Without this the window stays glued to the pointer until a click.
    if ((e.buttons & 1) === 0) {
      store.endDrag()
      return
    }
    store.resizeTo(e.clientX, e.clientY)
    store.dragTo(e.clientX, e.clientY)
  }

  function onMouseUp() {
    store.endDrag()
  }

  // --- Touch handlers ---

  function onTouchMove(e: TouchEvent) {
    const pos = getTouchPosition(e)
    if (!pos) return
    
    // Prevent scrolling while dragging/resizing
    if (store.drag.active) {
      e.preventDefault()
    }
    
    store.resizeTo(pos.clientX, pos.clientY)
    store.dragTo(pos.clientX, pos.clientY)
  }

  function onTouchEnd() {
    store.endDrag()
  }

  // --- Save before the page goes away ---
  // Saves are debounced, so a change made just before closing or reloading
  // the tab would be lost. visibilitychange covers mobile browsers, which
  // may discard a backgrounded tab without firing pagehide.

  function onPageHide() {
    store.flushSession()
  }

  function onVisibilityChange() {
    if (document.visibilityState === 'hidden') store.flushSession()
  }

  // --- Viewport resize handler (debounced) ---

  function onViewportResize() {
    if (resizeTimer) window.clearTimeout(resizeTimer)
    resizeTimer = window.setTimeout(() => {
      store.realignAllToBounds()
    }, 100)
  }

  // --- Menu shortcuts ---

  /**
   * Runs the menu bar item whose shortcut was pressed; true when the key was
   * a menu shortcut. A greyed item does nothing, as on a Mac, and its key is
   * left to the browser (on macOS, Ctrl+F in a text field moves the caret).
   * Keys a field has already handled (TextEdit's own Ctrl+B) and keys typed
   * in a sheet (Ctrl+B in a name field must not bold the document behind
   * it) are not menu shortcuts.
   */
  function runMenuShortcut(e: KeyboardEvent): boolean {
    if (e.defaultPrevented) return false
    if (e.target instanceof Element && e.target.closest('[role="dialog"]')) return false
    const appId = store.activeAppId
    const template = resolveMenuTemplate(appId, appId ? apps.registry[appId]?.title : undefined)
    const item = findAcceleratorItem(template, e, isMac.value)
    if (!item) return false
    if (isItemEnabled(item)) {
      executeItem(item)
      e.preventDefault()
    }
    return true
  }

  // --- Keyboard handler ---

  function onKeyDown(e: KeyboardEvent) {
    // ESC: overlays first, then cancel drag/resize and close menus
    if (e.key === 'Escape') {
      if (overlay.activeOverlay !== null) {
        overlay.closeAll()
        e.preventDefault()
        return
      }
      store.cancelDrag()
      store.closeMenu()
      e.preventDefault()
      return
    }

    // Overlay hotkeys accept ANY of meta/ctrl/alt, deliberately looser than
    // isModifierPressed below: browsers/OSes reserve different combos per
    // platform (macOS swallows Cmd+Space/Cmd+Tab, Chrome reserves Ctrl+Tab,
    // Windows reserves Alt+Tab), so we take whichever modifier gets through
    // - e.g. Option+Tab is the only Tab combo a macOS browser delivers, and
    // isModifierPressed would reject it.
    const anyOverlayModifier = e.metaKey || e.ctrlKey || e.altKey
    if (anyOverlayModifier) {
      // Space matched via e.code: Option+Space produces U+00A0 in e.key.
      if (e.code === 'Space') {
        overlay.toggleLauncher()
        e.preventDefault()
        return
      }
      if (e.key === 'Tab') {
        if (overlay.isSwitcherOpen) {
          overlay.switcherNext(e.shiftKey ? -1 : 1)
        } else {
          overlay.switcherStart(e.shiftKey)
        }
        e.preventDefault()
        return
      }
    }

    // While an overlay is open it owns the keyboard; don't let plain typing
    // fall through to window shortcuts.
    if (overlay.activeOverlay !== null) return

    // OS window shortcuts take only the platform modifier (Ctrl on macOS,
    // Alt elsewhere). Cmd/Ctrl combos belong to the browser and the focused
    // field - accepting them here turned Cmd+Z / Ctrl+Z into Zoom and broke
    // undo in every text field.
    if (!isModifierPressed(e)) return

    if (runMenuShortcut(e)) return

    // The OS's own shortcuts, for the windows whose menus don't list them.
    const k = e.key.toLowerCase()
    switch (k) {
      case 'n': {
        const appId = store.focused?.appId ?? null
        if (appId === 'textedit') {
          execute('app.newDocument', { appId })
        } else if (appId) {
          execute('app.newWindow', { appId })
        } else {
          execute('os.openWindow')
        }
        e.preventDefault()
        break
      }
      case 'w': {
        execute('os.closeFocused')
        e.preventDefault()
        break
      }
      case 'm': {
        execute('os.minimizeFocused')
        e.preventDefault()
        break
      }
      case 'z': {
        execute('view.toggleZoom')
        e.preventDefault()
        break
      }
      case '/': {
        execute('system.showShortcuts')
        e.preventDefault()
        break
      }
      case '`': {
        execute('os.cycleWindows')
        e.preventDefault()
        break
      }
      default:
        break
    }
  }

  // --- Switcher hold-modifier semantics ---

  // Releasing the initiating modifier commits the cmd+tab-style selection;
  // losing window focus (e.g. a real OS app switch) cancels it, and any
  // window drag or resize with it.
  function onKeyUp(e: KeyboardEvent) {
    if (!overlay.isSwitcherOpen) return
    if (e.key === 'Meta' || e.key === 'Control' || e.key === 'Alt') {
      overlay.switcherCommit()
    }
  }

  function onWindowBlur() {
    if (overlay.isSwitcherOpen) overlay.switcherCancel()
    // Switching apps mid-drag: the release will happen elsewhere, so stop
    // here, without applying a snap the user never let go on.
    if (store.drag.active) store.cancelDrag()
  }

  // --- Lifecycle ---

  onMounted(() => {
    registerDefaultCommands()
    // Mouse events
    window.addEventListener('mousemove', onMouseMove)
    window.addEventListener('mouseup', onMouseUp)
    // Touch events (passive: false to allow preventDefault)
    window.addEventListener('touchmove', onTouchMove, { passive: false })
    window.addEventListener('touchend', onTouchEnd)
    window.addEventListener('touchcancel', onTouchEnd)
    // Keyboard
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    window.addEventListener('blur', onWindowBlur)
    // Viewport resize
    window.addEventListener('resize', onViewportResize)
    // Persistence
    window.addEventListener('pagehide', onPageHide)
    document.addEventListener('visibilitychange', onVisibilityChange)
  })

  onUnmounted(() => {
    // Mouse events
    window.removeEventListener('mousemove', onMouseMove)
    window.removeEventListener('mouseup', onMouseUp)
    // Touch events
    window.removeEventListener('touchmove', onTouchMove)
    window.removeEventListener('touchend', onTouchEnd)
    window.removeEventListener('touchcancel', onTouchEnd)
    // Keyboard
    window.removeEventListener('keydown', onKeyDown)
    window.removeEventListener('keyup', onKeyUp)
    window.removeEventListener('blur', onWindowBlur)
    // Viewport resize
    window.removeEventListener('resize', onViewportResize)
    window.removeEventListener('pagehide', onPageHide)
    document.removeEventListener('visibilitychange', onVisibilityChange)
    if (resizeTimer) window.clearTimeout(resizeTimer)
  })

}
