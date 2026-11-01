// Selfie avatars. The photo never leaves the phone at full size: it is
// centre-cropped to a square and shrunk to a small JPEG here, then stored with
// the player in the room (deleted along with the room). The last one is kept
// on this device so the next game can reuse it.

const SIZE = 96          // px; seats show at most ~72 CSS px
const QUALITY = 0.7      // ≈ 3–5 KB per avatar
const STORAGE_KEY = 'avalon.avatar'

async function loadBitmap(file) {
  // createImageBitmap applies the photo's EXIF rotation, so portrait selfies stay upright.
  if ('createImageBitmap' in window) {
    try { return await createImageBitmap(file, { imageOrientation: 'from-image' }) } catch { /* fall back */ }
  }
  const url = URL.createObjectURL(file)
  try {
    return await new Promise((resolve, reject) => {
      const img = new Image()
      img.onload = () => resolve(img)
      img.onerror = reject
      img.src = url
    })
  } finally {
    URL.revokeObjectURL(url)
  }
}

export async function fileToAvatar(file) {
  const img = await loadBitmap(file)
  const w = img.width, h = img.height
  const side = Math.min(w, h)
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = SIZE
  const ctx = canvas.getContext('2d')
  ctx.drawImage(img, (w - side) / 2, (h - side) / 2, side, side, 0, 0, SIZE, SIZE)
  return canvas.toDataURL('image/jpeg', QUALITY)
}

export function savedAvatar() {
  try { return localStorage.getItem(STORAGE_KEY) || null } catch { return null }
}

export function rememberAvatar(dataUrl) {
  try {
    if (dataUrl) localStorage.setItem(STORAGE_KEY, dataUrl)
    else localStorage.removeItem(STORAGE_KEY)
  } catch { /* storage full or blocked: the avatar still works for this game */ }
}
