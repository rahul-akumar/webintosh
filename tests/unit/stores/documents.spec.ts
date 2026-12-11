import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useDocumentsStore, setDocumentBackend, cleanName } from '../../../app/stores/documents'
import { useOSStore } from '../../../app/stores/os'
import { useNotifications } from '../../../app/composables/useNotifications'
import { createMemoryBackend, type DocumentBackend } from '../../../app/platform/documentStorage'

let backend: DocumentBackend

beforeEach(() => {
  setActivePinia(createPinia())
  localStorage.clear()
  backend = createMemoryBackend()
  setDocumentBackend(backend)
})

afterEach(() => useNotifications().clearAllNotifications())

const names = (docs: { name: string }[]) => docs.map((d) => d.name)

describe('stores/documents', () => {
  it('creates documents in Documents, readable and listed by name', async () => {
    const docs = useDocumentsStore()
    await docs.load()
    const b = await docs.create('beta', '<p>b</p>')
    await docs.create('Alpha', '<p>a</p>')

    expect(names(docs.inDocuments)).toEqual(['Alpha', 'beta'])
    expect(await docs.read(b!)).toBe('<p>b</p>')
    // Stored, not just in memory: a fresh store (another tab, a reload) sees them.
    setActivePinia(createPinia())
    const fresh = useDocumentsStore()
    await fresh.refresh()
    expect(names(fresh.inDocuments)).toEqual(['Alpha', 'beta'])
  })

  it('cleans names: trimmed, never empty, at most 255 characters', () => {
    expect(cleanName('  Notes  ')).toBe('Notes')
    expect(cleanName('   ')).toBe('Untitled')
    expect(cleanName('x'.repeat(300))).toHaveLength(255)
  })

  it('finds a name whatever its case, and offers the next free one', async () => {
    const docs = useDocumentsStore()
    await docs.create('Plan', '')
    await docs.create('Plan 2', '')
    expect(docs.named('plan')?.name).toBe('Plan')
    expect(docs.freeName('PLAN')).toBe('PLAN 3')
    expect(docs.freeName('Other')).toBe('Other')
  })

  it('lists the most recently changed first for Open', async () => {
    const docs = useDocumentsStore()
    const a = await docs.create('A', '')
    await docs.create('B', '')
    await new Promise((r) => setTimeout(r, 2))
    await docs.write(a!, 'changed')
    expect(names(docs.recent)).toEqual(['A', 'B'])
  })

  it('moves to the Trash and back, renaming when the name was taken meanwhile', async () => {
    const docs = useDocumentsStore()
    const old = await docs.create('Plan', 'old')
    await docs.moveToTrash(old!)
    expect(names(docs.inDocuments)).toEqual([])
    expect(names(docs.inTrash)).toEqual(['Plan'])
    // The Trash doesn't hold the name.
    expect(docs.named('Plan')).toBeUndefined()

    await docs.create('Plan', 'new')
    await docs.putBack(old!)
    expect(names(docs.inDocuments)).toEqual(['Plan', 'Plan 2'])
    expect(await docs.read(old!)).toBe('old')
  })

  it('deletes for good, and empties the Trash', async () => {
    const docs = useDocumentsStore()
    const keep = await docs.create('Keep', 'k')
    const a = await docs.create('A', 'a')
    const b = await docs.create('B', 'b')
    await docs.moveToTrash(a!)
    await docs.moveToTrash(b!)

    await docs.remove(a!)
    expect(names(docs.inTrash)).toEqual(['B'])
    expect(await docs.read(a!)).toBeNull()

    await docs.emptyTrash()
    expect(docs.inTrash).toEqual([])
    expect(names(docs.inDocuments)).toEqual(['Keep'])
    expect(await docs.read(keep!)).toBe('k')
  })

  it('does not write to a deleted document', async () => {
    const docs = useDocumentsStore()
    const id = await docs.create('Gone', 'x')
    await docs.remove(id!)
    expect(await docs.write(id!, 'y')).toBe(false)
    expect(await docs.read(id!)).toBeNull()
  })

  it('says so when storage refuses a save, and changes nothing', async () => {
    const docs = useDocumentsStore()
    const id = await docs.create('Doc', 'saved')
    backend.put = async () => {
      throw new DOMException('quota', 'QuotaExceededError')
    }

    expect(await docs.write(id!, 'lost')).toBe(false)
    expect(await docs.create('Other', '')).toBeNull()
    expect(names(docs.inDocuments)).toEqual(['Doc'])
    expect(useNotifications().notifications.value.map((n) => n.title)).toEqual(['Document not saved', 'Document not saved'])
  })

  it('opens a document in TextEdit, or brings its window forward when it is open', async () => {
    const docs = useDocumentsStore()
    const os = useOSStore()
    const id = await docs.create('Letter', '')

    docs.openInTextEdit(id!)
    expect(os.windows).toHaveLength(1)
    const win = os.windows[0]!
    expect(win).toMatchObject({ appId: 'textedit', title: 'Letter', appState: { fileId: id } })

    os.openWindow({ title: 'Other' })
    docs.openInTextEdit(id!)
    expect(os.windows).toHaveLength(2)
    expect(os.focusedId).toBe(win.id)
  })
})
