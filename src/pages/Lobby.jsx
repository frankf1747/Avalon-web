import { useMemo, useRef, useState } from 'react'
import { ROLES, ROLE_ORDER, STANDARD_SETUPS } from '../constants/roles'
import { updateRoomConfig, leaveRoom, startGame, addDebugBot, removePlayer, setAvatar } from '../utils/roomApi'
import Avatar from '../components/game/Avatar'
import { fileToAvatar, rememberAvatar } from '../utils/avatar'
import { Shell, ActionHint } from '../components/ui/Layout'
import { useT } from '../i18n'
import { inviteUrl } from '../utils/invite'

const STACKABLE = new Set(['loyal', 'minion'])

function Toggle({ on, onClick, disabled, label }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} disabled={disabled} onClick={onClick}
      className={`relative h-8 w-14 shrink-0 rounded-full border border-gold/50 transition disabled:opacity-30 ${on ? 'bg-gold/40' : 'bg-black/30'}`}>
      <span className={`absolute top-1 h-[22px] w-[22px] rounded-full bg-goldBright transition-all ${on ? 'left-7' : 'left-1'}`} />
    </button>
  )
}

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

function SectionTitle({ children, action }) {
  return (
    <div className="mb-2 mt-7 flex items-baseline justify-between">
      <h2 className="text-sm font-semibold text-gold">{children}</h2>
      {action}
    </div>
  )
}

export default function Lobby({ room, me, onLeave }) {
  const t = useT()
  const [copied, setCopied] = useState(false)
  const isHost = me?.uid === room.hostUid
  const players = useMemo(
    () => Object.entries(room.players).map(([uid, p]) => ({ uid, ...p })).sort((a, b) => a.order - b.order),
    [room.players]
  )
  const host = players.find(p => p.uid === room.hostUid)
  const count = players.length
  const setup = STANDARD_SETUPS[count]
  const selected = room.config.roles
  const goodN = selected.filter(r => ROLES[r].side === 'good').length
  const evilN = selected.filter(r => ROLES[r].side === 'evil').length
  const totalMatch = setup && selected.length === count
  const sideMatch = setup && goodN === setup.good && evilN === setup.evil
  const canStart = setup && totalMatch && sideMatch
  const playMode = room.config.playMode || 'local'

  // Why Start is disabled, in the host's terms.
  const startHint = !setup
    ? (count < 5 ? t('lobby.needPlayers', { n: 5 - count }) : t('lobby.notEnough'))
    : !canStart
      ? t('lobby.fixRoles', { g: setup.good, e: setup.evil })
      : t('lobby.ready')

  function setRoles(roles) { updateRoomConfig(room.id, { 'config.roles': roles }) }
  function setCount(rid, n) {
    if (!isHost) return
    const others = selected.filter(r => r !== rid)
    setRoles([...others, ...Array(Math.max(0, n)).fill(rid)])
  }
  function toggle(rid) {
    if (!isHost) return
    const has = selected.includes(rid)
    setRoles(has ? selected.filter(r => r !== rid) : [...selected, rid])
  }
  function useSuggested() { if (isHost && setup) setRoles(setup.suggested.slice()) }
  function toggleLady(v) { if (isHost) updateRoomConfig(room.id, { 'config.useLadyOfLake': v }) }
  function setPlayMode(mode) { if (isHost) updateRoomConfig(room.id, { 'config.playMode': mode }) }

  async function share() {
    const url = inviteUrl(room.id)
    try {
      if (navigator.share) await navigator.share({ title: t('app.name'), text: t('lobby.shareText', { code: room.id }), url })
      else { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 2000) }
    } catch { /* share sheet dismissed */ }
  }

  async function handleLeave() { await leaveRoom(room.id); onLeave() }
  async function handleStart() { try { await startGame(room.id) } catch (e) { alert(t.err(e)) } }

  // Non-hosts see what was picked, not a panel of switches they can't use.
  const roleCounts = ROLE_ORDER.map(rid => [rid, selected.filter(r => r === rid).length]).filter(([, n]) => n > 0)

  const footer = isHost ? (
    <>
      <button className="btn-primary w-full py-3.5 text-base" onClick={handleStart} disabled={!canStart}>{t('lobby.start')}</button>
      <ActionHint tone={canStart ? 'good' : 'muted'}>{startHint}</ActionHint>
    </>
  ) : (
    <ActionHint>{t('lobby.waitHostName', { name: host?.name || '' })}</ActionHint>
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
        action={isHost && (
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
            {isHost && p.uid !== me.uid && (
              <button onClick={() => removePlayer(room.id, p.uid)} aria-label={t('lobby.remove', { name: p.name })}
                className="-mr-1 flex h-8 w-8 items-center justify-center text-lg text-evilRed/70">×</button>
            )}
          </li>
        ))}
      </ul>

      <SectionTitle
        action={isHost && setup && (
          <button className="text-[13px] text-goldBright underline decoration-gold/40 underline-offset-4" onClick={useSuggested}>{t('lobby.useSuggested')}</button>
        )}
      >
        {t('lobby.roles')}
        {setup && <span className={`ml-2 text-[13px] font-normal ${canStart ? 'text-goodGreen' : 'text-evilRed'}`}>
          {t('lobby.sideCount', { g: goodN, e: evilN, sg: setup.good, se: setup.evil })}
        </span>}
      </SectionTitle>

      {isHost ? (
        <ul className="flex flex-col gap-1.5">
          {ROLE_ORDER.map(rid => {
            const n = selected.filter(r => r === rid).length
            const evil = ROLES[rid].side === 'evil'
            return (
              <li key={rid} className={`flex items-center gap-3 rounded-lg border px-3 py-2.5
                ${n > 0 ? (evil ? 'border-evilRed/60 bg-evilRed/10' : 'border-goodGreen/60 bg-goodGreen/10') : 'border-gold/20 bg-black/20'}`}>
                <span className={`h-9 w-1.5 shrink-0 rounded ${evil ? 'bg-evilRed' : 'bg-goodGreen'}`} />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm">{t(`role.${rid}`)}</span>
                  <span className="line-clamp-2 block text-[12px] leading-snug text-inkMuted">{t(`role.${rid}.desc`)}</span>
                </span>
                {STACKABLE.has(rid) ? (
                  <span className="flex items-center gap-1.5">
                    <button disabled={n <= 0} onClick={() => setCount(rid, n - 1)} aria-label="−"
                      className="h-9 w-9 rounded-md border border-gold/40 text-lg text-goldBright disabled:opacity-30 active:bg-gold/20">−</button>
                    <span className="w-6 text-center font-display text-lg text-goldBright">{n}</span>
                    <button onClick={() => setCount(rid, n + 1)} aria-label="+"
                      className="h-9 w-9 rounded-md border border-gold/40 text-lg text-goldBright active:bg-gold/20">+</button>
                  </span>
                ) : (
                  <Toggle on={n > 0} onClick={() => toggle(rid)} label={t(`role.${rid}`)} />
                )}
              </li>
            )
          })}
        </ul>
      ) : (
        <ul className="flex flex-wrap gap-2">
          {roleCounts.map(([rid, n]) => (
            <li key={rid} className={`rounded-full border px-3 py-1 text-sm ${ROLES[rid].side === 'evil' ? 'border-evilRed/60 text-evilRed' : 'border-goodGreen/60 text-goodGreen'}`}>
              {t(`role.${rid}`)}{n > 1 ? ` ×${n}` : ''}
            </li>
          ))}
        </ul>
      )}

      <SectionTitle>{t('lobby.rules')}</SectionTitle>
      <div className="card-themed !p-0 divide-y divide-gold/15">
        <div className="flex items-center justify-between gap-4 px-4 py-3">
          <span>
            <span className="block text-sm">{t('lobby.lady')}</span>
            <span className="block text-[12px] text-inkMuted">{t('lobby.ladyHint')}</span>
          </span>
          {isHost
            ? <Toggle on={!!room.config.useLadyOfLake} onClick={() => toggleLady(!room.config.useLadyOfLake)} label={t('lobby.lady')} />
            : <span className="text-sm text-goldBright">{room.config.useLadyOfLake ? t('lobby.on') : t('lobby.off')}</span>}
        </div>
        <div className="px-4 py-3">
          <span className="block text-sm">{t('lobby.playMode')}</span>
          <span className="block text-[12px] text-inkMuted">{t('lobby.playModeHint')}</span>
          <div className="mt-3 grid grid-cols-2 gap-2" role="radiogroup" aria-label={t('lobby.playMode')}>
            {[['local', t('lobby.local')], ['online', t('lobby.online')]].map(([mode, label]) => (
              <button key={mode} role="radio" aria-checked={playMode === mode} disabled={!isHost} onClick={() => setPlayMode(mode)}
                className={`rounded-md border px-3 py-2.5 text-sm transition disabled:cursor-default
                  ${playMode === mode ? 'border-goldBright bg-goldBright/15 text-goldBright' : 'border-gold/25 bg-black/20 text-inkMuted disabled:opacity-40'}`}>
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </Shell>
  )
}
