/* Reads the night script with the device's built-in voice (Web Speech API).

   Phones stay silent until the page has made a sound from a tap, so every
   screen that will read calls primeSound() inside the tap that leads there.
   speak() then reports whether the line was really heard, so a blocked voice
   shows up as a button to press instead of a night that passes in silence. */

const synth = typeof window !== 'undefined' ? window.speechSynthesis : undefined

let primed = false
let audioCtx = null
let cancelActive = null
let utterance = null // held so the browser can't garbage-collect it mid-line

export const soundPrimed = () => primed

export function primeSound() {
  primed = true
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)()
    audioCtx.resume?.()
  } catch {}
  try {
    const u = new SpeechSynthesisUtterance(' ')
    u.volume = 0
    synth.speak(u)
  } catch {}
}

const START_TIMEOUT_MS = 4000

// Resolves to 'done' (heard to the end), 'blocked' (no sound) or 'cancelled'.
export function speak(text, lang = 'zh') {
  stopSpeaking()
  if (!synth || typeof SpeechSynthesisUtterance === 'undefined') return Promise.resolve('blocked')
  return new Promise((resolve) => {
    const timers = []
    let finished = false
    const finish = (result) => {
      if (finished) return
      finished = true
      timers.forEach(clearTimeout)
      if (cancelActive === cancel) cancelActive = null
      resolve(result)
    }
    const cancel = () => finish('cancelled')
    cancelActive = cancel

    // Set the language only and let the device use its own voice. Apple lists
    // novelty voices ("Eddy") first, and asking for the standard Chinese one
    // (Tingting) by name makes Chrome cut each line off almost at once.
    const u = new SpeechSynthesisUtterance(text)
    u.lang = lang === 'zh' ? 'zh-CN' : 'en-US'; u.rate = 0.85; u.pitch = 0.9; u.volume = 1
    let started = 0
    u.onstart = () => { started = Date.now() }
    // A browser that can't speak still reports an end: with no start, or far
    // sooner than anyone could have said the line (real speech is ~5x this).
    const shortest = text.length * (lang === 'zh' ? 40 : 15)
    u.onend = () => finish(started && Date.now() - started >= shortest ? 'done' : 'blocked')
    u.onerror = () => finish('blocked')
    utterance = u

    // A speak() straight after cancel() is dropped by some browsers.
    timers.push(setTimeout(() => {
      synth.resume()
      synth.speak(u)
      timers.push(setTimeout(() => {
        if (started) return
        finish('blocked')
        synth.cancel()
      }, START_TIMEOUT_MS))
    }, 100))
    // Some phones never report the end of a line; don't wait forever.
    timers.push(setTimeout(() => finish(started ? 'done' : 'blocked'), 8000 + text.length * (lang === 'zh' ? 450 : 130)))
  })
}

export function stopSpeaking() {
  cancelActive?.()
  try { synth?.cancel() } catch {}
}

export function chime(freq = 440) {
  if (!audioCtx || audioCtx.state !== 'running') return
  const o = audioCtx.createOscillator(); const g = audioCtx.createGain()
  const now = audioCtx.currentTime
  o.connect(g); g.connect(audioCtx.destination)
  o.type = 'sine'; o.frequency.value = freq
  g.gain.setValueAtTime(0, now)
  g.gain.linearRampToValueAtTime(0.12, now + 0.04)
  g.gain.exponentialRampToValueAtTime(0.001, now + 0.9)
  o.start(); o.stop(now + 0.9)
}
