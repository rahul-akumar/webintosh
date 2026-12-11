import { computed, ref } from 'vue'
import { useNotifications } from '../composables/useNotifications'

/**
 * Tells a long-open tab that a newer build has been deployed.
 *
 * A deploy replaces the app's hashed code files, so a tab still running the
 * old build can't load an app it hasn't opened yet: the old file is gone. Each
 * build writes version.json with its id (vite.config.ts); the page compares it
 * with its own and, once they differ, offers a reload. Nothing reloads on its
 * own: the user may be in the middle of something.
 */

const CHECK_EVERY_MS = 30 * 60_000
/** Visibility and focus changes come in bursts: one request per minute at most. */
const MIN_GAP_MS = 60_000

const newerBuild = ref<string | null>(null)

/** True once the server is known to have a newer build than this page. */
export const updateAvailable = computed(() => newerBuild.value !== null)

/** The build this page was loaded from, as index.html recorded it. */
function currentBuild(): string | null {
  return document.querySelector<HTMLMetaElement>('meta[name="webintosh-build"]')?.content ?? null
}

let lastCheck = Number.NEGATIVE_INFINITY
let inFlight: Promise<boolean> | null = null

function showNotice() {
  useNotifications().showNotification({
    title: 'Webintosh was updated',
    message: 'Reload to use the new version.',
    type: 'info',
    duration: 0,
    sound: false,
    actions: [{ label: 'Reload', action: () => window.location.reload() }],
  })
}

async function fetchLatestBuild(): Promise<string | null> {
  try {
    const res = await fetch(`${import.meta.env.BASE_URL}version.json`, { cache: 'no-store' })
    if (!res.ok) return null
    const data: unknown = await res.json()
    const build = (data as { build?: unknown } | null)?.build
    return typeof build === 'string' ? build : null
  } catch {
    return null // offline, or a host without version.json
  }
}

/**
 * Asks the server which build is live. Resolves true when it is newer than
 * this page, and shows the notice the first time that is found. `force` skips
 * the once-a-minute limit (for an app that just failed to load).
 */
export function checkForUpdate({ force = false } = {}): Promise<boolean> {
  if (newerBuild.value) return Promise.resolve(true)
  const current = currentBuild()
  if (!current) return Promise.resolve(false) // nothing to compare against
  if (inFlight) return inFlight
  if (!force && Date.now() - lastCheck < MIN_GAP_MS) return Promise.resolve(false)
  lastCheck = Date.now()

  inFlight = fetchLatestBuild().then((build) => {
    inFlight = null
    if (!build || build === current || newerBuild.value) return !!newerBuild.value
    newerBuild.value = build
    showNotice()
    return true
  })
  return inFlight
}

/**
 * Checks when the tab comes back into view or back online, and every half
 * hour while it is visible. Same gate as the service worker: the dev server
 * reloads itself.
 */
export function startUpdateChecks(): void {
  if (!(import.meta.env.PROD || navigator.webdriver)) return

  const checkIfVisible = () => {
    if (document.visibilityState === 'visible') void checkForUpdate()
  }
  document.addEventListener('visibilitychange', checkIfVisible)
  window.addEventListener('pageshow', (e) => e.persisted && checkIfVisible())
  window.addEventListener('online', () => void checkForUpdate({ force: true }))
  window.setInterval(checkIfVisible, CHECK_EVERY_MS)
}

/** Test hook: forget what earlier checks found. */
export function resetUpdateCheck(): void {
  newerBuild.value = null
  lastCheck = Number.NEGATIVE_INFINITY
  inFlight = null
}
