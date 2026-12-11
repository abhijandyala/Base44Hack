// Fixture-only video storage. Keeps uploaded clips in IndexedDB so playback survives a reload.
const DB_NAME = 'product_proof_fixture_media'
const STORE = 'videos'

function openDb() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1)
    request.onupgradeneeded = () => request.result.createObjectStore(STORE)
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

export async function saveVideo(videoRef, blob) {
  const db = await openDb()
  await new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite')
    tx.objectStore(STORE).put(blob, videoRef)
    tx.oncomplete = resolve
    tx.onerror = () => reject(tx.error)
  })
}

const urlCache = new Map()

export async function getVideoUrl(videoRef) {
  if (!videoRef) return null
  if (urlCache.has(videoRef)) return urlCache.get(videoRef)
  try {
    const db = await openDb()
    const blob = await new Promise((resolve, reject) => {
      const request = db.transaction(STORE).objectStore(STORE).get(videoRef)
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
    if (!blob) return null
    const url = URL.createObjectURL(blob)
    urlCache.set(videoRef, url)
    return url
  } catch {
    return null
  }
}

export async function clearVideos() {
  const db = await openDb()
  await new Promise((resolve) => {
    const tx = db.transaction(STORE, 'readwrite')
    tx.objectStore(STORE).clear()
    tx.oncomplete = resolve
    tx.onerror = resolve
  })
  urlCache.clear()
}
