/**
 * Menu Command Registry
 * Provides type-safe command execution and registration.
 */
import { type CommandId, type CommandPayloads, type AnyCommandHandler, getArg } from '../types/commands'
import { useOSStore } from '../stores/os'
import { useAppsStore } from '../stores/apps'
import type { WindowId } from '../types/os'
import type { MenuItem } from '../types/menu'

// Re-export types for convenience
export type { CommandId, CommandPayloads }

const registry: Partial<Record<CommandId, AnyCommandHandler>> = {}

/**
 * Execute a command by id with optional args.
 * Provides type-safe execution when called with proper types.
 * No-ops on unknown commands; logs a warning in dev.
 * 
 * @example
 * execute('app.launch', { appId: 'textedit' })  // Type-safe
 * execute('os.closeFocused')                     // No args needed
 */
export function execute<K extends CommandId>(
  command: K,
  ...args: CommandPayloads[K] extends undefined ? [] : [CommandPayloads[K]]
): void {
  const handler = registry[command]
  if (typeof handler === 'function') {
    try {
      handler(args[0])
    } catch (err) {
      if (import.meta.env.DEV) {
         
        console.warn(`[menuCommands] Error executing "${command}":`, err)
      }
    }
  } else {
    if (import.meta.env.DEV) {
       
      console.warn(`[menuCommands] Unknown command "${command}"`)
    }
  }
}

/**
 * Register a single command handler (allows override/extension).
 * The handler receives typed args based on CommandPayloads.
 */
export function register<K extends CommandId>(
  command: K,
  handler: CommandPayloads[K] extends undefined ? () => void : (args: CommandPayloads[K]) => void
): void {
  registry[command] = handler as AnyCommandHandler
}

type WindowHandler = (args?: unknown) => void

/** Command id -> the handler of each window that registered one. */
const windowHandlers = new Map<CommandId, Map<WindowId, WindowHandler>>()

/**
 * Register one window's handlers, for an app that can have several windows
 * open. The command runs the focused window's handler, so File > Save acts
 * on the document in use, not the one opened last. Call the returned
 * function when the window's app unmounts.
 */
export function registerForWindow(
  windowId: WindowId,
  handlers: Partial<Record<CommandId, WindowHandler>>,
): () => void {
  const commands = Object.keys(handlers) as CommandId[]
  for (const command of commands) {
    let byWindow = windowHandlers.get(command)
    if (!byWindow) {
      const handlersByWindow = new Map<WindowId, WindowHandler>()
      byWindow = handlersByWindow
      windowHandlers.set(command, handlersByWindow)
      registry[command] = (args?: unknown) => {
        const focused = useOSStore().focusedId
        if (focused !== null) handlersByWindow.get(focused)?.(args)
      }
    }
    byWindow.set(windowId, handlers[command]!)
  }
  return () => {
    for (const command of commands) windowHandlers.get(command)?.delete(windowId)
  }
}

/**
 * True when running the command would do something: it has a handler, and
 * for a per-window command (registerForWindow), the focused window has one.
 * Menus grey out the items that would do nothing.
 */
export function canExecute(command: CommandId): boolean {
  const byWindow = windowHandlers.get(command)
  if (byWindow) {
    const focused = useOSStore().focusedId
    return focused !== null && byWindow.has(focused)
  }
  return typeof registry[command] === 'function'
}

/** Whether a menu item can be chosen now. */
export function isItemEnabled(item: MenuItem): boolean {
  return item.enabled !== false && item.command !== undefined && canExecute(item.command)
}

/** Run a menu item's command, as choosing it does. */
export function executeItem(item: MenuItem): void {
  if (!item.command) return
  ;(execute as (command: CommandId, args?: unknown) => void)(item.command, item.args)
}

/**
 * Register the default set of OS/App commands exactly once.
 * Safe to call multiple times; subsequent calls are ignored.
 */
export function registerDefaultCommands(): void {
  // Idempotent by design: re-registering overwrites the same keys in the registry (useful during HMR)

  // OS-level commands
  register('os.openWindow', () => {
    const os = useOSStore()
    os.openWindow()
  })

  register('os.openTestWindow', () => {
    const os = useOSStore()
    os.openWindow({ title: 'Test Window' })
  })

  register('os.closeFocused', () => {
    const os = useOSStore()
    const f = os.focused
    if (f) os.closeWindow(f.id)
  })

  register('os.minimizeFocused', () => {
    const os = useOSStore()
    const f = os.focused
    if (f) os.toggleMinimize(f.id)
  })

  // The next window in stacking order comes to the front.
  register('os.cycleWindows', () => {
    const os = useOSStore()
    const list = os.orderedWindows
    if (list.length === 0) return
    const idx = os.focusedId !== null ? list.findIndex((w) => w.id === os.focusedId) : -1
    const next = list[(idx + 1) % list.length]
    if (next) os.bringToFront(next.id)
  })

  register('os.maximizeFocused', () => {
    const os = useOSStore()
    const f = os.focused
    if (f) os.toggleMaximize(f.id)
  })

  // Restore a specific window by id (used by Dock context listing minimized instances)
  register('os.restoreWindowById', (args?: unknown) => {
    const os = useOSStore()
    const id = getArg<number>(args, 'id')
    if (typeof id === 'number') {
      os.restoreWindow(id as number)
    }
  })

  // View commands (placeholder)
  register('view.toggleZoom', () => {
    // For now, treat "zoom" as maximize toggle on the focused window
    const os = useOSStore()
    const f = os.focused
    if (f) os.toggleMaximize(f.id)
  })

  // App-level commands
  // Launch or focus an app by its ID
  register('app.launch', (args?: unknown) => {
    const apps = useAppsStore()
    const appId = getArg<string>(args, 'appId')
    
    if (appId && apps.registry[appId]) {
      apps.launchOrFocus(appId)
    }
  })

  // New Window: ALWAYS open a new window for the target app (do not reuse/focus existing)
  register('app.newWindow', (args?: unknown) => {
    const apps = useAppsStore()
    const os = useOSStore()

    const providedAppId = getArg<string>(args, 'appId')
    const focusedAppId = os.focused?.appId ?? null
    const appId = providedAppId ?? focusedAppId

    if (appId) {
      const d = apps.registry[appId]
      // Use "Untitled" for TextEdit, otherwise use the app's title
      const title = appId === 'textedit' ? 'Untitled' : (d?.title ?? 'App')
      const rect = d?.defaultRect ?? {
        x: 80,
        y: os.menuBarHeight + 24,
        width: 520,
        height: 360
      }
      os.openWindow({
        appId,
        title,
        kind: d?.kind ?? 'app',
        rect
      })
    } else {
      // No app context available; open a generic window
      os.openWindow({ title: 'New Window' })
    }
  })

  // New Document: for TextEdit (or target apps) ALWAYS create a new window/document instance
  register('app.newDocument', (args?: unknown) => {
    const apps = useAppsStore()
    const os = useOSStore()

    const providedAppId = getArg<string>(args, 'appId')
    // Prefer provided app id; if none, default to textedit when available
    const appId = providedAppId ?? (apps.registry['textedit'] ? 'textedit' : undefined)

    if (appId) {
      const d = apps.registry[appId]
      // Use "Untitled" for TextEdit, otherwise use "Document" or app's title
      const title = appId === 'textedit' ? 'Untitled' : (d?.title ?? 'Document')
      const rect = d?.defaultRect ?? {
        x: 96,
        y: os.menuBarHeight + 28,
        width: 640,
        height: 420
      }
      os.openWindow({
        appId,
        title,
        kind: d?.kind ?? 'app',
        rect
      })
    } else {
      os.openWindow({ title: 'New Document' })
    }
  })

  // System utilities
  register('system.showShortcuts', () => {
    const apps = useAppsStore()
    const os = useOSStore()

    if (apps.registry['shortcuts']) {
      apps.launchOrFocus('shortcuts')
      return
    }
    // Fallback: show a simple window until the Shortcuts app is implemented (Phase 5)
    os.openWindow({ title: 'Shortcuts' })
  })

  register('system.showAbout', () => {
    const apps = useAppsStore()
    const os = useOSStore()
    
    // Check if About window already exists
    const existing = os.windows.filter((w) => w.appId === 'about')
    if (existing.length > 0) {
      // Focus existing window
      const topmost = existing.sort((a, b) => b.zIndex - a.zIndex)[0]!
      if (topmost.displayState === 'minimized') {
        os.restoreWindow(topmost.id)
      } else {
        os.bringToFront(topmost.id)
      }
      return
    }
    
    // Open new About window with maximizable disabled
    const d = apps.registry['about']
    os.openWindow({
      appId: 'about',
      title: d?.title ?? 'About',
      kind: 'system',
      rect: d?.defaultRect ?? { x: 100, y: 100, width: 400, height: 420 },
      maximizable: false
    })
  })

  // Desktop commands
  register('desktop.changeWallpaper', () => {
    const apps = useAppsStore()
    const os = useOSStore()
    
    // Check if Settings window already exists
    const existing = os.windows.filter((w) => w.appId === 'settings')
    if (existing.length > 0) {
      // Focus existing window
      const topmost = existing.sort((a, b) => b.zIndex - a.zIndex)[0]!
      if (topmost.displayState === 'minimized') {
        os.restoreWindow(topmost.id)
      } else {
        os.bringToFront(topmost.id)
      }
    } else {
      // Open new Settings window with wallpaper panel selected
      const d = apps.registry['settings']
      os.openWindow({
        appId: 'settings',
        title: d?.title ?? 'System Settings',
        kind: 'system',
        rect: d?.defaultRect ?? { x: 100, y: 80, width: 900, height: 600 },
        metadata: { initialPanel: 'wallpaper' }
      })
    }
  })

  register('desktop.cleanUpIcons', () => {
    const apps = useAppsStore()
    apps.cleanUpIcons()
  })

  register('desktop.sortIcons', (args?: unknown) => {
    const apps = useAppsStore()
    const sortBy = getArg<'name' | 'type'>(args, 'sortBy')
    if (sortBy === 'name' || sortBy === 'type') {
      apps.setIconSortBy(sortBy)
    }
  })

  register('desktop.setIconDirection', (args?: unknown) => {
    const apps = useAppsStore()
    const direction = getArg<'left' | 'right'>(args, 'direction')
    if (direction === 'left' || direction === 'right') {
      apps.setIconLayoutDirection(direction)
    }
  })

  register('desktop.setIconSize', (args?: unknown) => {
    const apps = useAppsStore()
    const size = getArg<'small' | 'medium' | 'large'>(args, 'size')
    if (size === 'small' || size === 'medium' || size === 'large') {
      apps.setIconSize(size)
    }
  })
}

/**
 * Composable for menu command registration
 */
export function useMenuCommand() {
  return {
    register,
    execute
  }
}
