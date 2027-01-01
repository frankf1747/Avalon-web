import { useState } from 'react'
import { ROLES, ROLE_ORDER, STANDARD_SETUPS } from '../../constants/roles'
import { updateRoomConfig, startGame } from '../../utils/roomApi'
import { ActionHint } from '../ui/Layout'
import { useT } from '../../i18n'

/* Roles, rules and Start. Used by the host's phone, and by the narrator's
   screen when someone who isn't playing runs the game. */

const STACKABLE = new Set(['loyal', 'minion'])

function Toggle({ on, onClick, disabled, label }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} disabled={disabled} onClick={onClick}
      className={`relative h-8 w-14 shrink-0 rounded-full border border-gold/50 transition disabled:opacity-30 ${on ? 'bg-gold/40' : 'bg-black/30'}`}>
      <span className={`absolute top-1 h-[22px] w-[22px] rounded-full bg-goldBright transition-all ${on ? 'left-7' : 'left-1'}`} />
    </button>
  )
}

export function SectionTitle({ children, action }) {
  return (
    <div className="mb-2 mt-7 flex items-baseline justify-between">
      <h2 className="text-sm font-semibold text-gold">{children}</h2>
      {action}
    </div>
  )
}

function setupState(room) {
  const count = Object.keys(room.players).length
  const setup = STANDARD_SETUPS[count]
  const selected = room.config.roles
  const goodN = selected.filter(r => ROLES[r].side === 'good').length
  const evilN = selected.filter(r => ROLES[r].side === 'evil').length
  const canStart = !!setup && selected.length === count && goodN === setup.good && evilN === setup.evil
  return { count, setup, selected, goodN, evilN, canStart }
}

export function StartGame({ room }) {
  const t = useT()
  const [err, setErr] = useState('')
  const { count, setup, canStart } = setupState(room)
  // Why Start is disabled, in the host's terms.
  const hint = !setup
    ? (count < 5 ? t('lobby.needPlayers', { n: 5 - count }) : t('lobby.notEnough'))
    : !canStart
      ? t('lobby.fixRoles', { g: setup.good, e: setup.evil })
      : t('lobby.ready')
  async function handleStart() {
    setErr('')
    try { await startGame(room.id) } catch (e) { setErr(t.err(e)) }
  }
  return (
    <>
      <button className="btn-primary w-full py-3.5 text-base" onClick={handleStart} disabled={!canStart}>{t('lobby.start')}</button>
      <ActionHint tone={err ? 'error' : canStart ? 'good' : 'muted'}>{err || hint}</ActionHint>
    </>
  )
}

export default function RoomSetup({ room, canEdit }) {
  const t = useT()
  const { setup, selected, goodN, evilN, canStart } = setupState(room)
  const playMode = room.config.playMode || 'local'

  function setRoles(roles) { updateRoomConfig(room.id, { 'config.roles': roles }) }
  function setCount(rid, n) {
    if (!canEdit) return
    const others = selected.filter(r => r !== rid)
    setRoles([...others, ...Array(Math.max(0, n)).fill(rid)])
  }
  function toggle(rid) {
    if (!canEdit) return
    const has = selected.includes(rid)
    setRoles(has ? selected.filter(r => r !== rid) : [...selected, rid])
  }
  function applySuggested() { if (canEdit && setup) setRoles(setup.suggested.slice()) }
  function toggleLady(v) { if (canEdit) updateRoomConfig(room.id, { 'config.useLadyOfLake': v }) }
  function setPlayMode(mode) { if (canEdit) updateRoomConfig(room.id, { 'config.playMode': mode }) }

  // Everyone else sees what was picked, not a panel of switches they can't use.
  const roleCounts = ROLE_ORDER.map(rid => [rid, selected.filter(r => r === rid).length]).filter(([, n]) => n > 0)

  return (
    <>
      <SectionTitle
        action={canEdit && setup && (
          <button className="text-[13px] text-goldBright underline decoration-gold/40 underline-offset-4" onClick={applySuggested}>{t('lobby.useSuggested')}</button>
        )}
      >
        {t('lobby.roles')}
        {setup && <span className={`ml-2 text-[13px] font-normal ${canStart ? 'text-goodGreen' : 'text-evilRed'}`}>
          {t('lobby.sideCount', { g: goodN, e: evilN, sg: setup.good, se: setup.evil })}
        </span>}
      </SectionTitle>

      {canEdit ? (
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
          {canEdit
            ? <Toggle on={!!room.config.useLadyOfLake} onClick={() => toggleLady(!room.config.useLadyOfLake)} label={t('lobby.lady')} />
            : <span className="text-sm text-goldBright">{room.config.useLadyOfLake ? t('lobby.on') : t('lobby.off')}</span>}
        </div>
        <div className="px-4 py-3">
          <span className="block text-sm">{t('lobby.playMode')}</span>
          <span className="block text-[12px] text-inkMuted">{t('lobby.playModeHint')}</span>
          <div className="mt-3 grid grid-cols-2 gap-2" role="radiogroup" aria-label={t('lobby.playMode')}>
            {[['local', t('lobby.local')], ['online', t('lobby.online')]].map(([mode, label]) => (
              <button key={mode} role="radio" aria-checked={playMode === mode} disabled={!canEdit} onClick={() => setPlayMode(mode)}
                className={`rounded-md border px-3 py-2.5 text-sm transition disabled:cursor-default
                  ${playMode === mode ? 'border-goldBright bg-goldBright/15 text-goldBright' : 'border-gold/25 bg-black/20 text-inkMuted disabled:opacity-40'}`}>
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </>
  )
}
