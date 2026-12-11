<template>
  <div v-if="error" class="app-crash" role="alert" data-testid="app-crash">
    <OsAppIcon :icon="app?.icon" :emoji="app?.emoji" size="large" />
    <p class="app-crash-title">{{ name }} quit unexpectedly.</p>
    <p class="app-crash-detail">{{ detail }}</p>
    <div class="app-crash-actions">
      <button type="button" class="app-crash-button" @click="store.closeWindow(windowId, { force: true })">Close</button>
      <button v-if="needsReload" type="button" class="app-crash-button primary" @click="reload">Reload</button>
      <button v-else type="button" class="app-crash-button primary" @click="reopen">Reopen</button>
    </div>
  </div>
  <!-- `generation` changes on Reopen; the caller keys the app's root on it
       so the app remounts from scratch. -->
  <slot v-else :generation="generation" />
</template>

<script setup lang="ts">
import { computed, onErrorCaptured, ref, shallowRef } from 'vue'
import { useAppsStore } from '../../stores/apps'
import { useOSStore } from '../../stores/os'
import type { WindowId } from '../../types/os'
import { checkForUpdate, updateAvailable } from '../../platform/updateCheck'
import OsAppIcon from './AppIcon.vue'

defineOptions({ name: 'OsAppErrorBoundary' })

/**
 * Per-window crash screen. An error from an app - its code failing to load,
 * or a throw during setup, render or a handler - stops here and the window
 * shows "<App> quit unexpectedly" with Reopen (remount, which also retries a
 * failed load) and Close. Without it, a failed load left a blank window and
 * a throwing app sat on "Loading..." forever, with nothing to explain it.
 */
const props = defineProps<{
  windowId: WindowId
  appId?: string
  /** Shown when the app isn't in the registry (e.g. helper windows). */
  fallbackName: string
}>()

const store = useOSStore()
const apps = useAppsStore()

const error = shallowRef<unknown>(null)
const generation = ref(0)

const app = computed(() => (props.appId ? apps.registry[props.appId] : undefined))
const name = computed(() => app.value?.title ?? props.fallbackName)

// Wording differs by browser: Chrome "Failed to fetch dynamically imported
// module", Safari "Importing a module script failed", Firefox "error loading
// dynamically imported module".
const LOAD_FAILURE = /dynamically imported module|module script failed/i

const loadFailed = computed(() => {
  const err = error.value
  return LOAD_FAILURE.test(err instanceof Error ? err.message : String(err))
})

// After a deploy, this page's copy of an app's code is gone from the server:
// only a reload (which fetches the new build) can open it.
const needsReload = computed(() => loadFailed.value && updateAvailable.value)

const detail = computed(() => {
  if (needsReload.value) {
    return 'Webintosh was updated since this page loaded. Reload to open it.'
  }
  if (loadFailed.value) {
    return "Its code couldn't be loaded. Check your connection, then reopen it."
  }
  const err = error.value
  return err instanceof Error ? err.message : String(err)
})

onErrorCaptured((err) => {
  console.error(`[${name.value}] quit unexpectedly:`, err)
  error.value = err
  if (loadFailed.value) void checkForUpdate({ force: true })
  // Stop here: the rest of the OS is unaffected.
  return false
})

function reload() {
  window.location.reload()
}

function reopen() {
  error.value = null
  generation.value++
}
</script>

<style scoped>
.app-crash {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  height: 100%;
  min-height: 160px;
  padding: 24px;
  text-align: center;
  color: var(--text-primary);
}

.app-crash-title {
  margin: 4px 0 0;
  font-size: 14px;
  font-weight: 600;
}

.app-crash-detail {
  margin: 0;
  max-width: 360px;
  font-size: 12px;
  color: var(--text-secondary);
  overflow-wrap: anywhere;
}

.app-crash-actions {
  display: flex;
  gap: 8px;
  margin-top: 8px;
}

.app-crash-button {
  padding: 6px 16px;
  font-size: 13px;
  background: var(--bg-button);
  color: var(--text-primary);
  border: 1px solid var(--border-button);
  border-radius: var(--button-border-radius);
  box-shadow: var(--bevel-raised-thin);
  cursor: pointer;
  transition: background var(--transition-fast);
}

.app-crash-button:hover {
  background: var(--bg-button-hover);
}

.app-crash-button:active {
  background: var(--bg-button-active);
}

.app-crash-button.primary {
  background: var(--bg-accent-button);
  color: var(--text-accent-button);
  border-color: transparent;
  box-shadow: var(--bevel-raised);
}

/* Accent buttons dim on hover, as in Settings. */
.app-crash-button.primary:hover {
  opacity: 0.9;
}
</style>
