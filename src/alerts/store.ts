// My own alert sounds, kept in this browser (IndexedDB: localStorage is too small for sounds).

import type { Clip } from './clip'

export type Alert = { id: string; name: string; clip: Clip; ts: number }

function open(): Promise<IDBDatabase> {
  return new Promise((ok, no) => {
    const r = indexedDB.open('sesli-sohbet-alerts', 1)
    r.onupgradeneeded = () => r.result.createObjectStore('alerts', { keyPath: 'id' })
    r.onsuccess = () => ok(r.result)
    r.onerror = () => no(r.error)
  })
}

async function run<T>(mode: IDBTransactionMode, work: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open()
  try {
    return await new Promise<T>((ok, no) => {
      const tx = db.transaction('alerts', mode)
      const r = work(tx.objectStore('alerts'))
      tx.oncomplete = () => ok(r.result)
      tx.onerror = tx.onabort = () => no(tx.error)
    })
  } finally {
    db.close()
  }
}

export const loadAlerts = async () => ((await run('readonly', (s) => s.getAll())) as Alert[]).sort((a, b) => a.ts - b.ts)
export const saveAlert = (a: Alert) => run('readwrite', (s) => s.put(a))
export const deleteAlert = (id: string) => run('readwrite', (s) => s.delete(id))
