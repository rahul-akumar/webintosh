/**
 * Centralized localStorage keys for Webintosh
 * All storage keys should be defined here to avoid magic strings
 */
export const STORAGE_KEYS = {
  // Dock state
  DOCK_PINS: 'webintosh:dock:v1:pins',
  DOCK_MIN_ORDER: 'webintosh:dock:v1:minOrder',

  // Desktop icon state
  ICON_POSITIONS: 'webintosh:desktop:v1:iconPositions',
  ICON_LAYOUT: 'webintosh:desktop:v1:iconLayout',

  // OS session state: this tab's windows. Every open tab keeps its own
  // windows; only the tab named by SESSION_OWNER (the one used last) saves.
  SESSION: 'webintosh:session:v1',
  SESSION_OWNER: 'webintosh:session:v1:owner',

  // Theme and wallpaper, shared live by every open tab
  SETTINGS: 'webintosh:settings:v1',
} as const;
