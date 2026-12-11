/**
 * Saved documents: the files that TextEdit saves and Finder shows in
 * Documents and the Trash. The details of every document are kept here;
 * contents are read from storage only when a document is opened.
 *
 * Every open tab sees the same documents: a change in one tells the others
 * to reload the list.
 */
import { defineStore } from 'pinia'
import { useOSStore } from './os'
import { useAppsStore } from './apps'
import { useNotifications } from '../composables/useNotifications'
import {
  createIndexedDbBackend,
  createMemoryBackend,
  type DocumentBackend,
  type DocumentInfo,
} from '../platform/documentStorage'

export type { DocumentInfo }

let backend: DocumentBackend | null = null
const getBackend = () =>
  (backend ??= typeof indexedDB === 'undefined' ? createMemoryBackend() : createIndexedDbBackend())

/** Swap the storage, for tests. */
export function setDocumentBackend(next: DocumentBackend): void {
  backend = next
  firstLoad = null
}

const CHANNEL = 'webintosh:documents'
let channel: BroadcastChannel | null = null
let firstLoad: Promise<void> | null = null

const byName = (a: DocumentInfo, b: DocumentInfo) =>
  a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' })

/** Names match whatever their case, as on a Mac. */
const sameName = (a: string, b: string) => a.localeCompare(b, undefined, { sensitivity: 'accent' }) === 0

export const MAX_NAME_LENGTH = 255

/** The name a document is saved under: trimmed, never empty. */
export function cleanName(name: string): string {
  return name.trim().slice(0, MAX_NAME_LENGTH) || 'Untitled'
}

export const useDocumentsStore = defineStore('documents', {
  state: () => ({
    docs: [] as DocumentInfo[],
    loaded: false,
  }),

  getters: {
    /** The Documents folder, by name. */
    inDocuments: (s): DocumentInfo[] => s.docs.filter((d) => !d.trashed).sort(byName),
    /** The Trash, by name. */
    inTrash: (s): DocumentInfo[] => s.docs.filter((d) => d.trashed).sort(byName),
    /** The Documents folder, most recently changed first (TextEdit's Open). */
    recent: (s): DocumentInfo[] => s.docs.filter((d) => !d.trashed).sort((a, b) => b.modifiedAt - a.modifiedAt),
  },

  actions: {
    /**
     * Read the list from storage once, and follow changes other tabs make.
     * Later calls wait for that first read.
     */
    load(): Promise<void> {
      if (!channel && typeof BroadcastChannel !== 'undefined') {
        channel = new BroadcastChannel(CHANNEL)
        channel.onmessage = () => void this.refresh()
      }
      return (firstLoad ??= this.refresh())
    },

    async refresh(): Promise<void> {
      try {
        this.docs = await getBackend().list()
      } catch {
        this.docs = []
      }
      this.loaded = true
    },

    get(id: string): DocumentInfo | undefined {
      return this.docs.find((d) => d.id === id)
    },

    /** The document in Documents with this name, if there is one. */
    named(name: string): DocumentInfo | undefined {
      return this.docs.find((d) => !d.trashed && sameName(d.name, name))
    },

    /** name, or name 2, name 3... whichever is free in Documents. */
    freeName(name: string): string {
      if (!this.named(name)) return name
      for (let n = 2; ; n++) {
        const candidate = `${name} ${n}`
        if (!this.named(candidate)) return candidate
      }
    },

    /** The document's contents, or null when it no longer exists. */
    async read(id: string): Promise<string | null> {
      try {
        return await getBackend().read(id)
      } catch {
        return null
      }
    },

    /** Save a new document in Documents. Returns its id, or null when it couldn't be saved. */
    async create(name: string, html: string): Promise<string | null> {
      const info: DocumentInfo = { id: crypto.randomUUID(), name: cleanName(name), trashed: false, modifiedAt: Date.now() }
      if (!(await this._put(info, html))) return null
      this.docs.push(info)
      this._announce()
      return info.id
    },

    /**
     * Replace a document's contents. False when it couldn't be saved,
     * including when the document has been deleted.
     */
    async write(id: string, html: string): Promise<boolean> {
      const doc = this.get(id)
      if (!doc) return false
      const info = { ...doc, modifiedAt: Date.now() }
      if (!(await this._put(info, html))) return false
      Object.assign(doc, info)
      this._announce()
      return true
    },

    async moveToTrash(id: string): Promise<void> {
      await this._update(id, { trashed: true })
    },

    /** Back to Documents, renamed if its name has been taken since. */
    async putBack(id: string): Promise<void> {
      const doc = this.get(id)
      if (!doc) return
      await this._update(id, { trashed: false, name: this.freeName(doc.name) })
    },

    /** Delete for good. Windows showing it keep their text, unsaved. */
    async remove(id: string): Promise<void> {
      try {
        await getBackend().remove(id)
      } catch {
        return
      }
      this.docs = this.docs.filter((d) => d.id !== id)
      this._announce()
    },

    async emptyTrash(): Promise<void> {
      for (const doc of this.inTrash) await this.remove(doc.id)
    },

    /** Show a document in TextEdit: its open window, or a new one. */
    openInTextEdit(id: string): void {
      const doc = this.get(id)
      if (!doc) return
      const os = useOSStore()
      const open = os.windows.find((w) => w.appId === 'textedit' && w.appState?.fileId === id)
      if (open) {
        if (open.displayState === 'minimized') os.restoreWindow(open.id)
        else os.bringToFront(open.id)
        return
      }
      const rect = useAppsStore().registry.textedit?.defaultRect ?? { x: 96, y: os.menuBarHeight + 28, width: 640, height: 420 }
      os.openWindow({ appId: 'textedit', kind: 'app', title: doc.name, rect, appState: { fileId: id } })
    },

    async _update(id: string, change: Partial<DocumentInfo>): Promise<void> {
      const doc = this.get(id)
      if (!doc) return
      const info = { ...doc, ...change }
      if (!(await this._put(info))) return
      Object.assign(doc, info)
      this._announce()
    },

    async _put(info: DocumentInfo, html?: string): Promise<boolean> {
      try {
        await getBackend().put(info, html)
        return true
      } catch {
        useNotifications().showNotification({
          title: 'Document not saved',
          message: `“${info.name}” couldn't be saved: browser storage is full or blocked.`,
          type: 'warning',
          duration: 8000,
          sound: false,
        })
        return false
      }
    },

    /** Tell other tabs to reload the list. */
    _announce(): void {
      channel?.postMessage('changed')
    },
  },
})
