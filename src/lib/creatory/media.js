// Fixture-only video storage in IndexedDB, so uploaded clips play back after a reload.
const DB_NAME = 'creatory_media'
const STORE = 'videos'
const urls = new Map()

function open() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1)
    req.onupgradeneeded = () => req.result.createObjectStore(STORE)
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

export async function saveVideo(ref, blob) {
  const db = await open()
  await new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite')
    tx.objectStore(STORE).put(blob, ref)
    tx.oncomplete = resolve
    tx.onerror = () => reject(tx.error)
  })
}

export async function getVideoUrl(ref) {
  if (!ref) return null
  if (urls.has(ref)) return urls.get(ref)
  try {
    const db = await open()
    const blob = await new Promise((resolve, reject) => {
      const req = db.transaction(STORE).objectStore(STORE).get(ref)
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => reject(req.error)
    })
    if (!blob) return null
    const url = URL.createObjectURL(blob)
    urls.set(ref, url)
    return url
  } catch {
    return null
  }
}
