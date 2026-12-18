// Phone-side video upload (Phase 5). The length is read on the phone before anything
// uploads. Mux mode: resumable 8 MB chunks with UpChunk to Mux's one-time URL (a lost
// connection pauses and resumes). Dev video mode: Base44 storage has no chunked API,
// so the file goes up in one request with a progress bar and up to 3 tries.
import { getAccessToken } from '@base44/sdk'
import { getAppParams } from '@/lib/app-params'

export function readVideoMeta(file) {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file)
    const v = document.createElement('video')
    v.preload = 'metadata'
    v.muted = true
    let settled = false
    const done = (meta) => {
      if (settled) return
      settled = true
      URL.revokeObjectURL(url)
      resolve(meta)
    }
    v.onloadedmetadata = () => done({ duration: v.duration, width: v.videoWidth, height: v.videoHeight })
    v.onerror = () => done(null)
    setTimeout(() => done(null), 10_000)
    v.src = url
  })
}

async function toMux(url, file, onProgress) {
  const { createUpload } = await import('@mux/upchunk')
  return new Promise((resolve, reject) => {
    const up = createUpload({ endpoint: url, file, chunkSize: 8192, attempts: 5, delayBeforeAttempt: 2 })
    up.on('progress', (e) => onProgress(e.detail / 100))
    up.on('success', () => resolve(null))
    up.on('error', () => reject(new Error("The upload stopped. Check your connection and try again.")))
  })
}

function postOnce(file, onProgress) {
  return new Promise((resolve, reject) => {
    const { appId } = getAppParams()
    const body = new FormData()
    body.append('file', file, file.name || 'video.mp4')
    const xhr = new XMLHttpRequest()
    xhr.open('POST', `/api/apps/${appId}/integration-endpoints/Core/UploadFile`)
    const token = getAccessToken({ saveToStorage: false, removeFromUrl: false })
    if (token) xhr.setRequestHeader('Authorization', `Bearer ${token}`)
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total)
    xhr.onload = () => {
      try {
        const out = JSON.parse(xhr.responseText)
        if (xhr.status >= 200 && xhr.status < 300 && out?.file_url) return resolve(out.file_url)
      } catch {
        // fall through
      }
      reject(Object.assign(new Error('upload failed'), { status: xhr.status }))
    }
    xhr.onerror = () => reject(new Error('network'))
    xhr.send(body)
  })
}

async function toStorage(file, onProgress) {
  let last
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      return await postOnce(file, onProgress)
    } catch (err) {
      last = err
      if (err.status && err.status < 500) break
      await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)))
    }
  }
  throw Object.assign(new Error("The upload stopped. Check your connection and try again."), { cause: last })
}

// `up` is create_video_upload's answer. Resolves the stored file URL in dev mode,
// null with Mux (mux_webhook finishes it).
export function uploadVideo(up, file, onProgress) {
  if (up.mode === 'mux' && up.upload_url) return toMux(up.upload_url, file, onProgress)
  if (up.max_bytes && file.size > up.max_bytes) return Promise.reject(new Error('Videos can be up to 100 MB here. Try a shorter one.'))
  return toStorage(file, onProgress)
}
