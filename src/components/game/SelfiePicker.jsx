import { useRef, useState } from 'react'
import Avatar from './Avatar'
import { fileToAvatar } from '../../utils/avatar'
import { useT } from '../../i18n'

/* Tap the circle to take a selfie. On phones `capture="user"` opens the
   front camera straight away; elsewhere it falls back to choosing a photo.
   Optional: players who skip it get their initial instead. */
export default function SelfiePicker({ name, avatar, onChange, size = 'h-24 w-24 text-3xl' }) {
  const t = useT()
  const input = useRef(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function onFile(e) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setBusy(true)
    setError('')
    try {
      onChange(await fileToAvatar(file))
    } catch {
      setError(t('selfie.failed'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col items-center gap-2">
      <button
        type="button"
        onClick={() => input.current?.click()}
        aria-label={avatar ? t('selfie.retake') : t('selfie.take')}
        className="relative rounded-full ring-2 ring-gold/60 ring-offset-2 ring-offset-night transition active:scale-95"
      >
        {avatar
          ? <Avatar player={{ name, avatar }} className={size} />
          : (
            <span className={`flex items-center justify-center rounded-full border-2 border-dashed border-gold/60 bg-black/30 text-gold ${size}`}>
              <svg viewBox="0 0 24 24" className="h-1/3 w-1/3" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
                <path d="M4 8.5A2.5 2.5 0 0 1 6.5 6h1.2l1.3-2h6l1.3 2h1.2A2.5 2.5 0 0 1 20 8.5v8a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 16.5z" />
                <circle cx="12" cy="12.5" r="3.5" />
              </svg>
            </span>
          )}
        {busy && <span className="absolute inset-0 flex items-center justify-center rounded-full bg-black/60 text-xs text-ink">…</span>}
      </button>
      <input ref={input} type="file" accept="image/*" capture="user" className="hidden" onChange={onFile} />
      <span className="text-[13px] text-inkMuted">
        {error || (avatar ? t('selfie.retake') : t('selfie.take'))}
        {avatar && !error && (
          <button type="button" className="ml-2 text-gold underline underline-offset-2" onClick={() => onChange(null)}>{t('selfie.remove')}</button>
        )}
      </span>
    </div>
  )
}
