/*
 * Локальное хранилище для больших двоичных данных (аудиофайлы и обложки треков).
 * localStorage для них слишком мал, поэтому используем IndexedDB.
 */

const DB_NAME = 'squadhub-audio'
const STORE = 'blobs'
let dbPromise = null

function openDB() {
  if (dbPromise) return dbPromise
  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('NO_INDEXEDDB'))
      return
    }
    const request = indexedDB.open(DB_NAME, 1)
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE)) request.result.createObjectStore(STORE)
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error ?? new Error('NO_INDEXEDDB'))
    request.onblocked = () => reject(new Error('BLOCKED'))
  })
  // При неудаче разрешаем повторную попытку
  dbPromise.catch(() => {
    dbPromise = null
  })
  return dbPromise
}

async function withStore(mode, operation) {
  const db = await openDB()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, mode)
    const request = operation(tx.objectStore(STORE))
    tx.oncomplete = () => resolve(request?.result)
    tx.onerror = () => reject(tx.error)
    tx.onabort = () => reject(tx.error)
  })
}

export const putBlob = (key, blob) => withStore('readwrite', (store) => store.put(blob, key))

export const getBlob = (key) => withStore('readonly', (store) => store.get(key))

export const deleteBlob = (key) => withStore('readwrite', (store) => store.delete(key))

export const clearBlobs = () => withStore('readwrite', (store) => store.clear())
