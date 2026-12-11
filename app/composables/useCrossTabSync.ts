import { onMounted, onUnmounted } from 'vue'
import { useOSStore } from '../stores/os'
import { useAppsStore } from '../stores/apps'
import { STORAGE_KEYS } from '../constants/storage-keys'

/**
 * Keep several open tabs from overwriting each other's saved state.
 *
 * Settings (theme, wallpaper, desktop icons, dock) are shared: when another
 * tab saves them, the browser fires a `storage` event here and this tab
 * loads them, so it never holds stale ones to write back. Windows are per
 * tab: whichever tab gets input or focus claims the saved layout (see
 * claimLayout in stores/os.ts).
 *
 * Call once, from the component that loads the session; it must claim the
 * layout itself after loading, since a claim saves this tab's windows.
 */
export function useCrossTabSync() {
  const store = useOSStore()
  const apps = useAppsStore()

  function onStorage(e: StorageEvent) {
    // key is null when another tab cleared all of storage: keep what's shown.
    if (e.storageArea !== localStorage || e.key === null) return
    switch (e.key) {
      case STORAGE_KEYS.SETTINGS:
        store.applySettingsFromStorage(e.newValue)
        break
      case STORAGE_KEYS.ICON_POSITIONS:
        apps.loadIconPositions()
        break
      case STORAGE_KEYS.ICON_LAYOUT:
        apps.loadIconLayout()
        break
      case STORAGE_KEYS.DOCK_PINS:
        apps.loadPins()
        break
      case STORAGE_KEYS.DOCK_MIN_ORDER:
        apps.loadMinOrder()
        break
    }
  }

  function onUse() {
    store.claimLayout()
  }

  onMounted(() => {
    window.addEventListener('storage', onStorage)
    window.addEventListener('pointerdown', onUse, true)
    window.addEventListener('keydown', onUse, true)
    window.addEventListener('focus', onUse)
  })

  onUnmounted(() => {
    window.removeEventListener('storage', onStorage)
    window.removeEventListener('pointerdown', onUse, true)
    window.removeEventListener('keydown', onUse, true)
    window.removeEventListener('focus', onUse)
  })
}
