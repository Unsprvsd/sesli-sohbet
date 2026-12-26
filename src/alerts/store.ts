// The server's alert sounds, kept in every member's browser (IndexedDB: localStorage is too small
// for sounds). So a sound is still there when the person who made it is offline.

import type { Clip } from './clip'

export type Alert = {
  id: string
  name: string
  /** username of who made it */
  by: string
  /** last change: the newer one wins */
  ts: number
  /** deleted: only this note stays, so that nobody's old copy brings it back */
  gone?: boolean
  /** not here yet = still on the way from somebody */
  clip?: Clip
}
type Row = Alert & { srv: string }

function open(): Promise<IDBDatabase> {
  return new Promise((ok, no) => {
    const r = indexedDB.open('sesli-sohbet-alerts', 2)
    r.onupgradeneeded = () => {
      const have = r.result.objectStoreNames
      // 'alerts' = the first version: everybody's own list, for no special server
      if (!have.contains('alerts')) r.result.createObjectStore('alerts', { keyPath: 'id' })
      if (!have.contains('shared')) r.result.createObjectStore('shared', { keyPath: ['srv', 'id'] })
    }
    r.onsuccess = () => {
      // another tab with a newer version must not wait for us
      r.result.onversionchange = () => r.result.close()
      ok(r.result)
    }
    r.onerror = () => no(r.error)
  })
}

async function run(work: (tx: IDBTransaction) => void): Promise<void> {
  const db = await open()
  try {
    await new Promise<void>((ok, no) => {
      const tx = db.transaction(['alerts', 'shared'], 'readwrite')
      tx.oncomplete = () => ok()
      tx.onerror = tx.onabort = () => no(tx.error)
      work(tx)
    })
  } finally {
    db.close()
  }
}

/** this server's sounds; what I saved with the first version comes into it too */
export async function loadAlerts(srv: string, me: string): Promise<Alert[]> {
  let rows: Row[] = []
  await run((tx) => {
    const shared = tx.objectStore('shared'), old = tx.objectStore('alerts')
    const q = old.getAll()
    q.onsuccess = () => {
      for (const a of q.result) shared.put({ ...a, by: me, srv })
      old.clear()
      const all = shared.getAll(IDBKeyRange.bound([srv], [srv, []]))
      all.onsuccess = () => (rows = all.result)
    }
  })
  return rows
}
export const saveAlert = (srv: string, a: Alert) => run((tx) => void tx.objectStore('shared').put({ ...a, srv }))
