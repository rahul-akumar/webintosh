/**
 * Where saved documents live: IndexedDB, which holds far more than the
 * localStorage that keeps the session. A document's details (name, place,
 * date) and its contents are kept in separate stores, so listing documents
 * for Finder never loads their text.
 *
 * What is read back is checked, as with the saved session: it may have been
 * written by another version or edited by hand.
 */

export interface DocumentInfo {
  id: string
  name: string
  /** In the Trash rather than in Documents. */
  trashed: boolean
  /** Last change, in ms since the epoch. */
  modifiedAt: number
}

export interface DocumentBackend {
  list(): Promise<DocumentInfo[]>
  /** The document's contents, or null when there is no such document. */
  read(id: string): Promise<string | null>
  /** Create or replace a document's details, and its contents when given. */
  put(info: DocumentInfo, html?: string): Promise<void>
  remove(id: string): Promise<void>
}

function isDocumentInfo(value: unknown): value is DocumentInfo {
  if (typeof value !== 'object' || value === null) return false
  const v = value as Record<string, unknown>
  return typeof v.id === 'string' && v.id !== ''
    && typeof v.name === 'string'
    && typeof v.trashed === 'boolean'
    && typeof v.modifiedAt === 'number' && Number.isFinite(v.modifiedAt)
}

const infoOf = (v: DocumentInfo): DocumentInfo => ({ id: v.id, name: v.name, trashed: v.trashed, modifiedAt: v.modifiedAt })

const DB_NAME = 'webintosh'
const DB_VERSION = 1
const INFO = 'documents'
const CONTENTS = 'contents'

function request<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

function done(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
    tx.onabort = () => reject(tx.error ?? new DOMException('Transaction aborted', 'AbortError'))
  })
}

export function createIndexedDbBackend(): DocumentBackend {
  let db: Promise<IDBDatabase> | null = null
  const open = () => {
    db ??= new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION)
      req.onupgradeneeded = () => {
        req.result.createObjectStore(INFO, { keyPath: 'id' })
        req.result.createObjectStore(CONTENTS)
      }
      req.onsuccess = () => {
        // Another tab upgrading the database needs this one to let go.
        req.result.onversionchange = () => {
          req.result.close()
          db = null
        }
        resolve(req.result)
      }
      req.onerror = () => reject(req.error)
      req.onblocked = () => reject(new DOMException('Database blocked', 'InvalidStateError'))
    }).catch((err: unknown) => {
      db = null
      throw err
    })
    return db
  }

  return {
    async list() {
      const tx = (await open()).transaction(INFO)
      const all = await request(tx.objectStore(INFO).getAll())
      return all.filter(isDocumentInfo).map(infoOf)
    },
    async read(id) {
      const tx = (await open()).transaction(CONTENTS)
      const html: unknown = await request(tx.objectStore(CONTENTS).get(id))
      return typeof html === 'string' ? html : null
    },
    async put(info, html) {
      const tx = (await open()).transaction([INFO, CONTENTS], 'readwrite')
      tx.objectStore(INFO).put(infoOf(info))
      if (html !== undefined) tx.objectStore(CONTENTS).put(html, info.id)
      await done(tx)
    },
    async remove(id) {
      const tx = (await open()).transaction([INFO, CONTENTS], 'readwrite')
      tx.objectStore(INFO).delete(id)
      tx.objectStore(CONTENTS).delete(id)
      await done(tx)
    },
  }
}

/** Keeps documents in memory: for tests, and where IndexedDB is missing. */
export function createMemoryBackend(): DocumentBackend {
  const infos = new Map<string, DocumentInfo>()
  const contents = new Map<string, string>()
  return {
    list: async () => [...infos.values()].map(infoOf),
    read: async (id) => contents.get(id) ?? null,
    put: async (info, html) => {
      infos.set(info.id, infoOf(info))
      if (html !== undefined) contents.set(info.id, html)
    },
    remove: async (id) => {
      infos.delete(id)
      contents.delete(id)
    },
  }
}
