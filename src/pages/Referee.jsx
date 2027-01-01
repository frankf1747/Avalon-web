import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import QRCode from 'qrcode'
import { useRoom } from '../hooks/useRoom'
import { useEvents } from '../hooks/useEvents'
import { ROLES, ROLE_ORDER } from '../constants/roles'
import { QUEST_PLAYER_COUNT, failsRequired } from '../constants/questConfig'
import { QuestBadge } from '../components/game/QuestBadge'
import ResultCardSpread from '../components/game/ResultCardSpread'
import RoundTable from '../components/game/RoundTable'
import PlayerChips from '../components/game/PlayerChips'
import { inviteUrl } from '../utils/invite'
import { useT } from '../i18n'
import Avatar from '../components/game/Avatar'
import { useAuth } from '../hooks/useAuth'
import { useWakeLock } from '../hooks/useWakeLock'
import { useNightNarration } from '../hooks/useNightNarration'
import NightStage from '../components/game/NightStage'
import ReaderPanel from '../components/game/ReaderPanel'
import ContinueResult from '../components/game/ContinueResult'
import RoomSetup, { StartGame } from '../components/game/RoomSetup'
import { controllerLabel, hasPersonNarrator } from '../utils/narrator'
import { primeSound } from '../utils/audio'
import { addDebugBot, removePlayer, resetToLobby, setEndRevealOpen, startNight } from '../utils/roomApi'

/* The narrator view: an iPad (or laptop) in the middle of the table.
   Before the game it is a join screen, with a code big enough to read
   across the room and a QR code. Once play starts the code shrinks into
   the header and the screen follows the phase: quests and the table on
   one side, what is happening right now on the other. It never shows a
   secret role until they are revealed at the end.

   It is one of three things (see utils/narrator.js): the screen of someone who
   runs the game without playing, an unattended iPad that reads the night by
   itself, or just a display while another device does the reading. */

function useQr(url) {
  const [src, setSrc] = useState(null)
  useEffect(() => {
    QRCode.toDataURL(url, { margin: 1, width: 360, color: { dark: '#14112a', light: '#f0e2b5' } })
      .then(setSrc).catch(() => setSrc(null))
  }, [url])
  return src
}

// Size the round table to the space it actually has (iPad portrait vs landscape).
function useWidth() {
  const [el, ref] = useState(null)
  const [w, setW] = useState(0)
  useEffect(() => {
    if (!el) return
    const ro = new ResizeObserver(([e]) => setW(e.contentRect.width))
    ro.observe(el)
    return () => ro.disconnect()
  }, [el])
  return [ref, w]
}

function Card({ title, children, className = '' }) {
  return (
    <section className={`rounded-xl border border-gold/30 bg-[linear-gradient(160deg,#1f1a2e_0%,#12101e_60%,#0b0917_100%)] p-5 shadow-card ${className}`}>
      {title && <h2 className="mb-3 text-[15px] font-semibold text-gold">{title}</h2>}
      {children}
    </section>
  )
}

function Lobby({ room, players, uid, controls, t }) {
  const url = inviteUrl(room.id)
  const qr = useQr(url)
  const host = players.find(p => p.uid === room.hostUid)
  const need = Math.max(0, 5 - players.length)
  const roles = ROLE_ORDER.map(rid => [rid, room.config.roles.filter(r => r === rid).length]).filter(([, n]) => n > 0)

  return (
    <main className={`mx-auto grid min-h-screen max-w-6xl gap-10 px-5 py-16 sm:px-8 lg:grid-cols-[1.1fr_1fr] ${controls ? 'content-start items-start' : 'items-center'}`}>
      <div className="min-w-0 text-center lg:text-left">
        <div className="font-display text-3xl text-goldBright">⚜ {t('app.name')}</div>
        <h1 className="mt-8 text-2xl text-ink/90">{t('ref.joinTitle')}</h1>
        <div className="mt-5 text-[15px] text-inkMuted">{t('ref.roomCode')}</div>
        <div className="font-mono text-6xl font-semibold tracking-[0.15em] text-goldBright sm:text-7xl xl:text-8xl">{room.id}</div>
        <div className="mt-8 flex flex-col items-center justify-center gap-6 sm:flex-row lg:justify-start">
          {qr && <img src={qr} alt={t('ref.qrAlt')} className="h-44 w-44 shrink-0 rounded-xl border-4 border-gold/40" />}
          <p className="max-w-xs text-[16px] leading-relaxed text-ink/75">{t('ref.joinHow', { host: window.location.host })}</p>
        </div>
        {controls && <Card className="mt-8 text-left"><ReaderPanel room={room} uid={uid} /></Card>}
      </div>

      <Card title={t('ref.joined', { n: players.length })}>
        <ul className="grid grid-cols-2 gap-3">
          {players.map(p => (
            <li key={p.uid} className="flex items-center gap-3 rounded-lg border border-gold/25 bg-black/25 px-3 py-2.5 animate-fadeUp">
              <Avatar player={p} className="h-12 w-12 text-lg" />
              <span className="min-w-0 flex-1 truncate text-lg">{p.name}</span>
              {controls && !p.isHost && (
                <button onClick={() => removePlayer(room.id, p.uid)} aria-label={t('lobby.remove', { name: p.name })}
                  className="-mr-2 flex h-11 w-11 shrink-0 items-center justify-center text-xl text-evilRed/70">×</button>
              )}
            </li>
          ))}
          {Array.from({ length: Math.max(0, 5 - players.length) }, (_, i) => (
            <li key={`empty-${i}`} className="h-[60px] rounded-lg border border-dashed border-gold/20" aria-hidden="true" />
          ))}
        </ul>
        {!controls && roles.length > 0 && (
          <ul className="mt-5 flex flex-wrap gap-2">
            {roles.map(([rid, n]) => (
              <li key={rid} className={`rounded-full border px-3 py-1 text-sm ${ROLES[rid].side === 'evil' ? 'border-evilRed/60 text-evilRed' : 'border-goodGreen/60 text-goodGreen'}`}>
                {t(`role.${rid}`)}{n > 1 ? ` ×${n}` : ''}
              </li>
            ))}
          </ul>
        )}
        {controls ? (
          <>
            <button className="mt-4 min-h-[44px] text-[14px] text-goldBright underline decoration-gold/40 underline-offset-4 disabled:opacity-30"
              disabled={players.length >= 10} onClick={() => addDebugBot(room.id)}>{t('lobby.addBot')}</button>
            <RoomSetup room={room} canEdit />
            <div className="mt-6 flex flex-col gap-2"><StartGame room={room} /></div>
          </>
        ) : (
          <p className="mt-5 text-[15px] text-inkMuted">
            {need > 0 ? t('ref.needMore', { n: need }) : t('lobby.waitHostName', { name: hasPersonNarrator(room) ? t('who.narrator') : host?.name || '' })}
          </p>
        )}
        {!controls && <div className="mt-6 border-t border-gold/20 pt-5"><ReaderPanel room={room} uid={uid} /></div>}
      </Card>
    </main>
  )
}

function QuestTrack({ room, players, t }) {
  const sizes = QUEST_PLAYER_COUNT[players.length] || QUEST_PLAYER_COUNT[5]
  const qi = room.game.currentQuest
  const rej = room.game.rejectedCount || 0
  return (
    <div>
      <div className="flex justify-between gap-2">
        {sizes.map((n, i) => {
          const state = room.quests[i]?.result || (i === qi ? 'current' : 'pending')
          return (
            <div key={i} className="flex flex-col items-center gap-1.5">
              <QuestBadge state={state} label={n} size="lg" />
              <span className="text-[13px] text-inkMuted">{failsRequired(players.length, i) === 2 ? t('quest.doubleFail') : t('ref.questShort', { n: i + 1 })}</span>
            </div>
          )
        })}
      </div>
      <div className="mt-4 flex items-center gap-3 text-[14px] text-inkMuted">
        <span>{t('quest.rejected')}</span>
        <span className="flex flex-1 gap-1.5">
          {[0, 1, 2, 3, 4].map(i => (
            <span key={i} className={`h-2.5 flex-1 rounded-full ${i < rej ? (rej >= 4 ? 'bg-evilRed animate-flicker' : 'bg-gold') : 'border border-gold/30'}`} />
          ))}
        </span>
        <span className={rej >= 4 ? 'text-evilRed' : ''}>{rej}/5</span>
      </div>
    </div>
  )
}

function Names({ uids, room }) {
  return (
    <div className="flex flex-wrap gap-2">
      {uids.map(uid => <span key={uid} className="rounded-full border border-goodGreen/60 bg-goodGreen/10 px-3 py-1 text-base">{room.players[uid]?.name}</span>)}
    </div>
  )
}

function PhasePanel({ room, players, uid, controls, t }) {
  const qi = room.game.currentQuest
  const quest = room.quests[qi] || {}
  const team = quest.team || []
  const leader = players[room.game.currentLeaderIndex]
  const need = (QUEST_PLAYER_COUNT[players.length] || QUEST_PLAYER_COUNT[5])[qi]
  const big = 'font-display text-3xl text-goldBright'

  switch (room.phase) {
    case 'roleReveal':
      return <>
        <p className={big}>{t('ref.checkingRoles')}</p>
        <PlayerChips className="mt-5 !justify-start" players={players} doneUids={players.filter(p => p.isReady).map(p => p.uid)} />
        {controls
          ? <StartNight room={room} ready={players.every(p => p.isReady)} t={t} />
          : players.every(p => p.isReady) && <p className="mt-5 text-lg text-ink/80">{t('reveal.waitNight', { who: controllerLabel(room, t) })}</p>}
        <div className="mt-6 border-t border-gold/20 pt-5"><ReaderPanel room={room} uid={uid} /></div>
      </>
    case 'night':
      return <><p className={big}>🌙 {t('ref.nightTitle')}</p><p className="mt-3 text-lg text-ink/75">{t(`reader.${room.narrator?.mode || 'host'}`)}</p></>
    case 'discuss': {
      const speaker = players[room.game.currentSpeakerIndex ?? room.game.currentLeaderIndex]
      const draft = room.game.nominatedTeam || []
      return <>
        <p className="text-[15px] text-inkMuted">{t('ref.speaker')}</p>
        <p className="font-display text-5xl text-sky-300">{speaker?.name}</p>
        <p className="mt-2 text-[15px] text-inkMuted">{t('ref.spoken', { i: Math.min((room.game.discussionCount || 0) + 1, players.length), n: players.length })}</p>
        <p className="mt-5 text-lg text-ink/80">{t('discuss.leaderWillPick', { name: leader?.name, need })}</p>
        {draft.length > 0 && <div className="mt-3"><Names uids={draft} room={room} /></div>}
      </>
    }
    case 'nominate':
      return <><p className={big}>{t('ref.nominating', { name: leader?.name })}</p><p className="mt-3 text-lg text-ink/75">{t('nominate.waitDetail', { need })}</p></>
    case 'vote': {
      const voted = Object.keys(quest.approveVotes || {})
      return <>
        <p className="text-[15px] text-inkMuted">{t('vote.teamBy', { leader: leader?.name || '' })}</p>
        <div className="mt-2"><Names uids={team} room={room} /></div>
        <p className="mt-6 text-lg text-ink/85">{t('vote.progress', { n: voted.length, total: players.length })}</p>
        <PlayerChips className="mt-3 !justify-start" players={players} doneUids={voted} />
      </>
    }
    case 'voteResult': {
      const v = Object.values(quest.approveVotes || {})
      const a = v.filter(x => x === 'approve').length, r = v.length - a
      return <>
        <p className={`font-display text-3xl ${a > r ? 'text-goodGreen' : 'text-evilRed'}`}>{a > r ? t('vote.passed') : t('vote.failed')}</p>
        <div className="mt-4 space-y-4">
          <ResultCardSpread image="/nominate_success.png" label={t('vote.approveCards')} count={a} compact />
          <ResultCardSpread image="/nominate_fail.png" label={t('vote.rejectCards')} count={r} compact />
        </div>
        {controls && <div className="mt-6 flex flex-col gap-2"><ContinueResult key={`vote-${qi}-${room.game.rejectedCount}`} room={room} me={{ uid }} /></div>}
      </>
    }
    case 'mission': {
      const played = Object.keys(quest.missionVotes || {})
      const teamPlayers = team.map(uid => ({ uid, ...room.players[uid] }))
      return <>
        <p className={big}>{t('mission.underway')}</p>
        <p className="mt-2 text-lg text-ink/75">{t('mission.progress', { n: played.length, total: team.length })}</p>
        <PlayerChips className="mt-4 !justify-start" players={teamPlayers} doneUids={played} />
      </>
    }
    case 'missionResult': {
      const v = Object.values(quest.missionVotes || {})
      const f = v.filter(x => x === 'fail').length
      const ok = f < failsRequired(players.length, qi)
      return <>
        <p className={`font-display text-3xl ${ok ? 'text-goodGreen' : 'text-evilRed'}`}>{ok ? t('mission.success') : t('mission.fail')}</p>
        <div className="mt-4 space-y-4">
          <ResultCardSpread image="/mission_success.png" label={t('mission.successCards')} count={v.length - f} compact />
          <ResultCardSpread image="/mission_fail.png" label={t('mission.failCards')} count={f} compact />
        </div>
        {controls && <div className="mt-6 flex flex-col gap-2"><ContinueResult key={`quest-${qi}`} room={room} me={{ uid }} /></div>}
      </>
    }
    case 'lady':
      return <p className={big}>🜄 {t('ref.ladyBody', { name: room.players[room.game.ladyHolderUid]?.name || '' })}</p>
    case 'assassin':
      return <p className={big}>🗡 {t('assassin.waiting')}</p>
    case 'end': {
      const good = room.game.winner === 'good'
      return <>
        <p className={`font-display text-4xl ${good ? 'text-goodGreen' : 'text-evilRed'}`}>{good ? t('end.goodWins') : t('end.evilWins')}</p>
        {room.game.endRevealOpen ? (
          <ul className="mt-5 grid grid-cols-2 gap-2">
            {players.map(p => {
              const rid = room.assignment?.[p.uid]
              return <li key={p.uid} className="rounded-lg border border-gold/20 bg-black/25 px-3 py-2">
                <div className="text-lg">{p.name}</div>
                {rid && <div className={`text-sm ${ROLES[rid].side === 'evil' ? 'text-evilRed' : 'text-goodGreen'}`}>{t(`role.${rid}`)}</div>}
              </li>
            })}
          </ul>
        ) : !controls && <p className="mt-3 text-lg text-ink/75">{t('end.waitReveal', { who: controllerLabel(room, t) })}</p>}
        {controls && (
          <div className="mt-6 flex flex-col gap-2">
            {!room.game.endRevealOpen && <button className="btn-primary w-full py-3.5" onClick={() => setEndRevealOpen(room.id, true)}>{t('end.revealBtn')}</button>}
            <button className={room.game.endRevealOpen ? 'btn-primary w-full py-3.5' : 'btn-ghost w-full'} onClick={() => resetToLobby(room.id)}>{t('end.again')}</button>
          </div>
        )}
      </>
    }
    default:
      return null
  }
}

function StartNight({ room, ready, t }) {
  const [err, setErr] = useState('')
  async function start() {
    primeSound(); setErr('')
    try { await startNight(room.id) } catch (e) { setErr(t.err(e)) }
  }
  return (
    <div className="mt-6">
      <button className="btn-primary w-full py-4 text-base" disabled={!ready} onClick={start}>{t('reveal.startNight')}</button>
      <p className={`mt-2 text-center text-[14px] ${err ? 'text-evilRed' : 'text-inkMuted'}`}>{err || t(ready ? 'reveal.startNightReady' : 'reveal.startNightWait')}</p>
    </div>
  )
}

// Mounted only on the device that reads, and only for the night.
function ReadNight({ room, controls, t }) {
  const n = useNightNarration(room, true, t)
  return <NightStage n={n} controls={controls ? 'full' : 'minimal'} />
}

export default function Referee() {
  const { roomId } = useParams()
  const { room } = useRoom(roomId)
  const events = useEvents(roomId, 40)
  const t = useT()
  const [tableRef, tableWidth] = useWidth()
  const uid = useAuth()?.uid
  const mine = !!uid && room?.narrator?.uid === uid // this device reads the night
  const controls = mine && hasPersonNarrator(room) // ...and its owner runs the game
  useWakeLock(true)

  if (!room) return <div className="flex min-h-screen items-center justify-center text-lg text-gold">{t('ref.connecting', { id: roomId })}</div>

  const players = Object.entries(room.players).map(([uid, p]) => ({ uid, ...p })).sort((a, b) => a.order - b.order)

  if (room.phase === 'lobby') return <Lobby room={room} players={players} uid={uid} controls={controls} t={t} />
  if (room.phase === 'night' && mine) return <ReadNight room={room} controls={controls} t={t} />

  const qi = room.game.currentQuest
  const tableSize = Math.min(560, Math.max(260, tableWidth))

  return (
    <div className="mx-auto min-h-screen max-w-7xl px-4 pb-8 pt-14 sm:px-6 text-ink">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-gold/30 pb-4">
        <div>
          <div className="font-display text-xl text-gold">⚜ {t('app.name')} · {t('ref.questN', { n: qi + 1 })}</div>
          <h1 className="mt-1 font-display text-4xl text-goldBright">{t(`phase.${room.phase}`)}</h1>
        </div>
        <div className="rounded-full border border-gold/40 px-4 py-1.5 text-[15px] text-inkMuted">
          {t('ref.room')} <span className="font-mono text-lg text-goldBright">{room.id}</span>
        </div>
      </header>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1.15fr_1fr]">
        <Card className="min-w-0">
          <QuestTrack room={room} players={players} t={t} />
          <div ref={tableRef} className="mt-6 flex justify-center">
            {tableWidth > 0 && (
              <RoundTable
                players={players}
                leaderIdx={room.game.currentLeaderIndex}
                currentSpeakerIdx={room.game.currentSpeakerIndex}
                nominatedUids={room.phase === 'discuss' || room.phase === 'nominate' ? (room.game.nominatedTeam || []) : (room.quests[qi]?.team || [])}
                phase={room.phase}
                size={tableSize}
                centerTitle={t('table.title')}
              />
            )}
          </div>
        </Card>

        {/* On a phone, whoever runs the game needs their buttons before the table. */}
        <div className={`flex min-w-0 flex-col gap-6 ${controls ? 'max-lg:order-first' : ''}`}>
          <Card><PhasePanel room={room} players={players} uid={uid} controls={controls} t={t} /></Card>
          <Card title={t('ref.log')} className="flex-1">
            <ul className="max-h-72 space-y-1.5 overflow-y-auto text-[15px]">
              {events.map(e => (
                <li key={e.id} className="flex gap-3 text-ink/85">
                  <span className="shrink-0 tabular-nums text-inkMuted">{e.timestamp?.toDate?.().toLocaleTimeString?.(t.lang === 'zh' ? 'zh-CN' : 'en-US', { hour: 'numeric', minute: '2-digit' }) || '…'}</span>
                  <span>{t.event(e)}</span>
                </li>
              ))}
              {events.length === 0 && <li className="text-inkMuted">{t('ref.waitEvents')}</li>}
            </ul>
          </Card>
        </div>
      </div>

      <p className="mt-6 text-center text-[13px] text-inkMuted">{t(controls ? 'ref.footerPerson' : 'ref.footer')}</p>
    </div>
  )
}
