import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { ensureAuth } from '../firebase'
import { createRoom, joinRoom, claimNarrator } from '../utils/roomApi'
import { primeSound, speak } from '../utils/audio'
import { Shell, Flourish } from '../components/ui/Layout'
import { useT } from '../i18n'
import SelfiePicker from '../components/game/SelfiePicker'
import { savedAvatar, rememberAvatar } from '../utils/avatar'

const NAME_KEY = 'avalon.name'
function savedName() { try { return localStorage.getItem(NAME_KEY) || '' } catch { return '' } }
function rememberName(n) { try { localStorage.setItem(NAME_KEY, n) } catch { /* private mode */ } }

export default function Home() {
  const nav = useNavigate()
  const t = useT()
  // An invite link (/play?code=ABC123) opens straight into Join with the code filled in.
  const [params] = useSearchParams()
  const invited = (params.get('code') || '').toUpperCase().slice(0, 6)
  const [mode, setMode] = useState(invited ? 'join' : null) // 'create' | 'join' | 'referee'
  const [name, setName] = useState(savedName)
  const [avatar, setAvatarState] = useState(savedAvatar)
  function setAvatar(a) { setAvatarState(a); rememberAvatar(a) }
  const [code, setCode] = useState(invited)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState(null)

  async function handleCreate() {
    if (!name.trim()) return
    setBusy(true); setErr(null)
    try {
      await ensureAuth()
      rememberName(name.trim())
      const roomId = await createRoom(name.trim(), avatar)
      nav(`/room/${roomId}`)
    } catch (e) { setErr(t.err(e)) } finally { setBusy(false) }
  }
  async function handleJoin() {
    if (!name.trim() || code.trim().length !== 6) return
    setBusy(true); setErr(null)
    try {
      await ensureAuth()
      rememberName(name.trim())
      await joinRoom(code.trim().toUpperCase(), name.trim(), avatar)
      nav(`/room/${code.trim().toUpperCase()}`)
    } catch (e) {
      // Game already running: the room page lets a dropped-out player pick their seat back.
      if (e?.message === 'err.gameStarted') return nav(`/room/${code.trim().toUpperCase()}`)
      setErr(t.err(e))
    } finally { setBusy(false) }
  }
  // 'person' runs the game without playing; 'screen' is an unattended iPad.
  async function handleNarrator(narratorMode) {
    const roomId = code.trim().toUpperCase()
    if (roomId.length !== 6) return
    primeSound() // must happen inside this tap, or the device stays silent at night
    setBusy(true); setErr(null)
    try {
      await ensureAuth()
      const role = await claimNarrator(roomId, narratorMode)
      if (role === 'reading') speak(t('sound.check'), t.lang)
      nav(`/room/${roomId}/referee`)
    } catch (e) { setErr(t.err(e)) } finally { setBusy(false) }
  }

  return (
    <Shell back={() => nav('/')}>
      <div className="flex-1 flex flex-col items-center justify-center text-center gap-8 pb-16">
        <div>
          <div className="flex justify-center">
            <div className="pl-[0.35em] text-5xl font-display text-goldBright tracking-[0.35em] drop-shadow-[0_0_20px_rgba(245,217,122,0.4)]">
              {t('app.name')}
            </div>
          </div>
          <div className="text-gold/70 tracking-[0.6em] text-xs mt-3">{t('app.altName')}</div>
          <Flourish className="mt-6 w-56" />
          <p className="text-inkMuted text-xs mt-5 tracking-[0.3em]">{t('home.tagline')}</p>
        </div>

        {!mode && (
          <div className="flex flex-col gap-3 w-full">
            <button className="btn-primary" onClick={() => setMode('create')}>{t('home.create')}</button>
            <button className="btn-ghost" onClick={() => setMode('join')}>{t('home.join')}</button>
            <button className="btn-ghost" onClick={() => setMode('referee')}>{t('home.referee')}</button>
          </div>
        )}

        {mode === 'create' && (
          <div className="w-full flex flex-col gap-3">
            <SelfiePicker name={name} avatar={avatar} onChange={setAvatar} />
            <input className="input-themed" placeholder={t('home.yourName')} value={name} onChange={e => setName(e.target.value)} maxLength={12} />
            <button className="btn-primary" disabled={busy || !name.trim()} onClick={handleCreate}>{t('home.createBtn')}</button>
            <button className="btn-ghost" onClick={() => setMode(null)}>{t('common.return')}</button>
          </div>
        )}

        {mode === 'join' && (
          <div className="w-full flex flex-col gap-3">
            <SelfiePicker name={name} avatar={avatar} onChange={setAvatar} />
            <input className="input-themed" placeholder={t('home.yourName')} value={name} onChange={e => setName(e.target.value)} maxLength={12} autoFocus={!!invited && !name} />
            <input className="input-themed uppercase" placeholder={t('home.code')} value={code} onChange={e => setCode(e.target.value.toUpperCase())} maxLength={6} />
            <button className="btn-primary" disabled={busy || !name.trim() || code.length !== 6} onClick={handleJoin}>{t('home.joinBtn')}</button>
            <button className="btn-ghost" onClick={() => setMode(null)}>{t('common.return')}</button>
          </div>
        )}

        {mode === 'referee' && (
          <div className="w-full flex flex-col gap-3">
            <input className="input-themed uppercase" placeholder={t('home.code')} value={code} onChange={e => setCode(e.target.value.toUpperCase())} maxLength={6} />
            {[['person', 'home.asPerson', 'home.asPersonHint'], ['screen', 'home.asScreen', 'home.asScreenHint']].map(([m, label, hint]) => (
              <button key={m} disabled={busy || code.length !== 6} onClick={() => handleNarrator(m)}
                className="rounded-lg border border-gold/50 bg-black/25 px-4 py-4 text-left transition active:scale-[0.99] disabled:opacity-40">
                <span className="block text-base text-goldBright">{t(label)}</span>
                <span className="mt-1 block text-[13px] leading-snug text-inkMuted">{t(hint)}</span>
              </button>
            ))}
            <button className="btn-ghost" onClick={() => setMode(null)}>{t('common.return')}</button>
          </div>
        )}

        {err && <div className="text-evilRed text-sm tracking-widest">{err}</div>}
      </div>
    </Shell>
  )
}
