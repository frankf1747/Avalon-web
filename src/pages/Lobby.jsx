import { useMemo, useRef, useState } from 'react'
import { leaveRoom, addDebugBot, removePlayer, setAvatar } from '../utils/roomApi'
import { controllerUid, hasPersonNarrator } from '../utils/narrator'
import RoomSetup, { SectionTitle, StartGame } from '../components/game/RoomSetup'
import TakeOver from '../components/game/TakeOver'
import Avatar from '../components/game/Avatar'
import { fileToAvatar, rememberAvatar } from '../utils/avatar'
import { Shell, ActionHint } from '../components/ui/Layout'
import { useT } from '../i18n'
import { inviteUrl } from '../utils/invite'

// Your own tile: tap the photo to take (or retake) a selfie.
function MyAvatarButton({ player, roomId, t }) {
  const input = useRef(null)
  const [busy, setBusy] = useState(false)
  async function onFile(e) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setBusy(true)
    try {
      const avatar = await fileToAvatar(file)
      rememberAvatar(avatar)
      await setAvatar(roomId, avatar)
    } catch { /* unreadable photo: keep the current avatar */ } finally { setBusy(false) }
  }
  return (
    <button type="button" onClick={() => input.current?.click()} aria-label={player.avatar ? t('selfie.retake') : t('selfie.take')} className="relative shrink-0">
      <Avatar player={player} className={`h-10 w-10 text-base ${busy ? 'opacity-50' : ''}`} />
      <span className="absolute -bottom-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full border border-night bg-goldBright text-night" aria-hidden="true">
        <svg viewBox="0 0 24 24" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth="2.2"><path d="M4 8.5A2.5 2.5 0 0 1 6.5 6h1.2l1.3-2h6l1.3 2h1.2A2.5 2.5 0 0 1 20 8.5v8a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 16.5z" /><circle cx="12" cy="12.5" r="3.5" /></svg>
      </span>
      <input ref={input} type="file" accept="image/*" capture="user" className="hidden" onChange={onFile} />
    </button>
  )
}

export default function Lobby({ room, me, onLeave }) {
  const t = useT()
  const [copied, setCopied] = useState(false)
  const players = useMemo(
    () => Object.entries(room.players).map(([uid, p]) => ({ uid, ...p })).sort((a, b) => a.order - b.order),
    [room.players]
  )
  const host = players.find(p => p.uid === room.hostUid)
  const count = players.length
  const canControl = me?.uid === controllerUid(room)

  async function share() {
    const url = inviteUrl(room.id)
    try {
      if (navigator.share) await navigator.share({ title: t('app.name'), text: t('lobby.shareText', { code: room.id }), url })
      else { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 2000) }
    } catch { /* share sheet dismissed */ }
  }

  async function handleLeave() { await leaveRoom(room.id); onLeave() }

  const footer = canControl ? <StartGame room={room} /> : (
    <ActionHint>{t('lobby.waitHostName', { name: hasPersonNarrator(room) ? t('who.narrator') : host?.name || '' })}</ActionHint>
  )

  return (
    <Shell title={t('lobby.title')} back={handleLeave} footer={footer}>
      {/* Room code: the one thing everyone at the table needs */}
      <section className="card-themed !p-4 text-center">
        <div className="text-[13px] text-inkMuted">{t('lobby.roomCode')}</div>
        <div className="mt-1 font-mono text-5xl font-semibold tracking-[0.25em] text-goldBright">{room.id}</div>
        <button type="button" onClick={share} className="btn-ghost mt-3 w-full">
          {copied ? t('lobby.copied') : t('lobby.share')}
        </button>
        <p className="mt-2 text-[12px] text-inkMuted">{t('lobby.shareHint')}</p>
      </section>

      <SectionTitle
        action={canControl && (
          <button className="text-[13px] text-goldBright underline decoration-gold/40 underline-offset-4 disabled:opacity-30"
            disabled={count >= 10} onClick={() => addDebugBot(room.id)}>{t('lobby.addBot')}</button>
        )}
      >
        {t('lobby.players', { n: count })}
      </SectionTitle>
      {!room.players[me.uid]?.avatar && <p className="-mt-1 mb-2 text-[13px] text-inkMuted">{t('selfie.lobbyHint')}</p>}
      <ul className="grid grid-cols-2 gap-2">
        {players.map(p => (
          <li key={p.uid} className={`flex items-center gap-2 rounded-lg border px-2.5 py-2 ${p.uid === me.uid ? 'border-goldBright/60 bg-goldBright/5' : 'border-gold/25 bg-black/25'}`}>
            {p.uid === me.uid
              ? <MyAvatarButton player={p} roomId={room.id} t={t} />
              : <Avatar player={p} className="h-10 w-10 text-base" />}
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm">{p.name}{p.uid === me.uid && <span className="text-inkMuted"> {t('lobby.you')}</span>}</span>
              {(p.isHost || p.isBot) && <span className="block text-[11px] text-goldBright/80">{p.isHost ? t('lobby.host') : 'Bot'}</span>}
            </span>
            {canControl && p.uid !== me.uid && !p.isHost && (
              <button onClick={() => removePlayer(room.id, p.uid)} aria-label={t('lobby.remove', { name: p.name })}
                className="-mr-1 flex h-8 w-8 items-center justify-center text-lg text-evilRed/70">×</button>
            )}
          </li>
        ))}
      </ul>

      {/* Which device will read the night script */}
      <SectionTitle>{t('reader.title')}</SectionTitle>
      <div className="card-themed !px-4 !py-3">
        <p className="text-sm">{t(`reader.${room.narrator?.mode || 'host'}`)}</p>
        <p className="mt-1 text-[12px] leading-snug text-inkMuted">{t(`reader.${room.narrator?.mode || 'host'}Hint`)}</p>
        <TakeOver room={room} me={me} />
      </div>

      <RoomSetup room={room} canEdit={canControl} />
    </Shell>
  )
}
