import { useState } from 'react'
import { motion } from 'framer-motion'
import { ROLES } from '../constants/roles'
import { setPlayerReady, startNight } from '../utils/roomApi'
import { Shell, Flourish, ActionHint } from '../components/ui/Layout'
import AlphaFitImage from '../components/game/AlphaFitImage'
import TakeOver from '../components/game/TakeOver'
import { controllerLabel, controllerUid, readerUid } from '../utils/narrator'
import { primeSound } from '../utils/audio'
import { useT } from '../i18n'

export default function RoleReveal({ room, me, secret }) {
  const t = useT()
  const [flipped, setFlipped] = useState(false)
  const [confirmed, setConfirmed] = useState(false)
  const canControl = me?.uid === controllerUid(room)
  const allReady = Object.values(room.players).every(p => p.isReady)

  if (!secret) return <Shell><div className="flex-1 flex items-center justify-center text-inkMuted tracking-widest">{t('reveal.dealing')}</div></Shell>

  const role = ROLES[secret.role]
  const roleName = t(`role.${secret.role}`)
  const seeKey = secret.role === 'merlin' || secret.role === 'percival' ? `see.${secret.role}` : 'see.evil'
  const visiblePlayers = secret.visibleUids.map(uid => room.players[uid]).filter(Boolean)

  async function handleConfirm() {
    setConfirmed(true); setFlipped(false)
    await setPlayerReady(room.id, true)
  }

  // The host's own phone reads unless an iPad does: this tap is what lets it make sound.
  function handleNight() {
    if (readerUid(room) === me.uid) primeSound()
    startNight(room.id).catch(e => console.warn('start night failed', e))
  }

  return (
    <Shell title={t('reveal.title')} footer={
      !confirmed ? (
        !flipped
          ? <><button className="btn-primary w-full py-3.5 text-base" onClick={() => setFlipped(true)}>{t('reveal.view')}</button>
              <ActionHint>{t('reveal.privacy')}</ActionHint></>
          : <button className="btn-primary w-full py-3.5 text-base" onClick={handleConfirm}>{t('reveal.confirm')}</button>
      ) : canControl && allReady ? (
        <>
          <button className="btn-primary w-full py-3.5 text-base" onClick={handleNight}>{t('reveal.toNight')}</button>
          <ActionHint>{t(room.narrator ? 'reveal.nightScreen' : 'reveal.nightPhone')}</ActionHint>
          <TakeOver room={room} me={me} />
        </>
      ) : (
        <>
          <ActionHint>{allReady
            ? t('reveal.waitNight', { who: controllerLabel(room, t) })
            : t('reveal.waiting', { r: Object.values(room.players).filter(p => p.isReady).length, n: Object.keys(room.players).length })}</ActionHint>
          <TakeOver room={room} me={me} />
        </>
      )
    }>
      <div className="flex-1 flex flex-col items-center justify-center gap-5">
        <div className="[perspective:1200px]">
          <motion.div
            className="relative w-[min(90vw,360px)] h-[min(calc(90vw*1.5),560px)] [transform-style:preserve-3d]"
            animate={{ rotateY: flipped ? 180 : 0 }}
            transition={{ duration: 0.8 }}
          >
            {/* Card back */}
            <div className="absolute inset-0 [backface-visibility:hidden] rounded-lg border border-gold/60 shadow-card flex items-center justify-center
                            bg-[radial-gradient(ellipse_at_50%_30%,rgba(201,168,76,0.25),transparent_70%),linear-gradient(160deg,#1f1a2e,#07060f)]">
              <div className="flex h-full w-full flex-col items-center justify-center px-8 text-center">
                <div className="text-6xl text-goldBright drop-shadow-[0_0_20px_rgba(245,217,122,0.5)]">⚜</div>
                <div className="mt-6 flex w-full justify-center">
                  <div className="pl-[0.5em] text-goldBright font-display text-2xl tracking-[0.5em]">{t('app.name')}</div>
                </div>
                <div className="text-gold/70 text-[10px] tracking-[0.6em] mt-2">{t('app.altName')}</div>
                <Flourish className="mt-6 w-40 mx-auto" />
              </div>
            </div>

            {/* Card front */}
            <div className="absolute inset-0 [backface-visibility:hidden] [transform:rotateY(180deg)] rounded-lg border border-gold/60 shadow-card overflow-hidden
                            bg-[linear-gradient(180deg,#1a1530,#07060f)] flex flex-col">
              <div className="flex-1 relative overflow-hidden">
                <div className="absolute inset-x-[6%] top-[4%] bottom-[2%] overflow-hidden">
                  <AlphaFitImage
                    src={role.image}
                    alt={roleName}
                    className="h-full w-full object-contain drop-shadow-[0_12px_24px_rgba(0,0,0,0.35)]"
                  />
                </div>
                <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent" />
              </div>
              <div className="p-4 border-t border-gold/30 bg-black/25 backdrop-blur-[1px]">
                <div className="flex items-center gap-2">
                  <div className="text-goldBright font-display text-2xl tracking-[0.3em]">{roleName}</div>
                  <span className={`chip ${role.side === 'evil' ? 'border-evilRed text-evilRed' : 'border-goodGreen text-goodGreen'}`}>
                    {role.side === 'evil' ? t('side.evil') : t('side.good')}
                  </span>
                </div>
                <div className="text-[12px] text-ink/90 leading-relaxed mt-2">{t(`role.${secret.role}.desc`)}</div>
                {secret.youCanSee && (
                  <div className="mt-2 text-[11px] text-goldBright/90">
                    {t('reveal.youCanSee')}<span className="text-ink">{t(seeKey)}</span>
                  </div>
                )}
                {visiblePlayers.length > 0 && (
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    {visiblePlayers.map(p => (
                      <span key={p.name} className="chip border-gold/50 text-goldBright">{p.name}</span>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </motion.div>
        </div>

      </div>
    </Shell>
  )
}
