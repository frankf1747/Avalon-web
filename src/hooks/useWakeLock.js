import { useEffect } from 'react'

// Keep the screen on while `active`: a phone or iPad that locks itself stops
// reading, and nobody is touching it during the night.
export function useWakeLock(active) {
  useEffect(() => {
    if (!active || !navigator.wakeLock) return
    let lock = null
    let live = true
    async function acquire() {
      if (document.visibilityState !== 'visible') return
      try {
        const next = await navigator.wakeLock.request('screen')
        if (live) lock = next
        else next.release()
      } catch { /* low battery or unsupported: the screen may dim */ }
    }
    acquire()
    // The browser drops the lock whenever the page is hidden.
    document.addEventListener('visibilitychange', acquire)
    return () => {
      live = false
      document.removeEventListener('visibilitychange', acquire)
      lock?.release?.().catch(() => {})
    }
  }, [active])
}
