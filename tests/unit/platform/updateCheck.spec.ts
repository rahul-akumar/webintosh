import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { checkForUpdate, resetUpdateCheck, updateAvailable } from '../../../app/platform/updateCheck'
import { useNotifications } from '../../../app/composables/useNotifications'

function serve(response: () => Promise<Response>) {
  const fetchMock = vi.fn(response)
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}
const json = (body: unknown, status = 200) => () =>
  Promise.resolve(new Response(JSON.stringify(body), { status }))

describe('platform/updateCheck', () => {
  const { notifications, clearAllNotifications } = useNotifications()

  // What index.html carries in a build (see vite.config.ts).
  function setPageBuild(build: string | null) {
    document.querySelector('meta[name="webintosh-build"]')?.remove()
    if (build === null) return
    const meta = document.createElement('meta')
    meta.name = 'webintosh-build'
    meta.content = build
    document.head.appendChild(meta)
  }

  beforeEach(() => {
    resetUpdateCheck()
    clearAllNotifications()
    setPageBuild('test-build')
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.useRealTimers()
  })

  it('stays quiet while the live build is the one running', async () => {
    const fetchMock = serve(json({ build: 'test-build' }))
    expect(await checkForUpdate()).toBe(false)
    expect(fetchMock).toHaveBeenCalledWith('/version.json', { cache: 'no-store' })
    expect(updateAvailable.value).toBe(false)
    expect(notifications.value).toHaveLength(0)
  })

  it('shows one sticky, silent notice with Reload once a newer build is live', async () => {
    const fetchMock = serve(json({ build: 'newer-build' }))
    expect(await checkForUpdate()).toBe(true)
    expect(updateAvailable.value).toBe(true)
    expect(notifications.value).toHaveLength(1)
    const notice = notifications.value[0]!
    expect(notice.title).toBe('Webintosh was updated')
    expect(notice.duration).toBe(0)
    expect(notice.sound).toBe(false)
    expect(notice.actions?.map((a) => a.label)).toEqual(['Reload'])

    // Known now: later checks neither ask again nor repeat the notice.
    expect(await checkForUpdate({ force: true })).toBe(true)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(notifications.value).toHaveLength(1)
  })

  it('asks at most once a minute unless forced', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    const fetchMock = serve(json({ build: 'test-build' }))
    await checkForUpdate()
    await checkForUpdate()
    expect(fetchMock).toHaveBeenCalledTimes(1)

    await checkForUpdate({ force: true })
    expect(fetchMock).toHaveBeenCalledTimes(2)

    vi.setSystemTime(Date.now() + 60_000)
    await checkForUpdate()
    expect(fetchMock).toHaveBeenCalledTimes(3)
  })

  it('shares one request between checks made at the same time', async () => {
    const fetchMock = serve(json({ build: 'newer-build' }))
    const results = await Promise.all([checkForUpdate({ force: true }), checkForUpdate({ force: true })])
    expect(results).toEqual([true, true])
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(notifications.value).toHaveLength(1)
  })

  it('never asks when the page does not say which build it is', async () => {
    setPageBuild(null)
    const fetchMock = serve(json({ build: 'newer-build' }))
    expect(await checkForUpdate({ force: true })).toBe(false)
    expect(fetchMock).not.toHaveBeenCalled()
    expect(notifications.value).toHaveLength(0)
  })

  it.each([
    ['offline', () => Promise.reject(new TypeError('Failed to fetch'))],
    ['a missing file', json({ error: 'not found' }, 404)],
    ['an unexpected body', json(['newer-build'])],
    ['a body that is not JSON', () => Promise.resolve(new Response('<!doctype html>'))],
  ])('treats %s as no update', async (_case, response) => {
    serve(response)
    expect(await checkForUpdate({ force: true })).toBe(false)
    expect(updateAvailable.value).toBe(false)
    expect(notifications.value).toHaveLength(0)
  })
})
