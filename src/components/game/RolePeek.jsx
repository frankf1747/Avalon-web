import { useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { ROLES } from '../../constants/roles'
import { useT } from '../../i18n'

/* "My role" button for the whole game: players forget what they saw at
   night, and the cardboard version lets you peek at your card. The sheet
   opens only while the player chooses to, so a neighbour can't read it.
   `children` adds role-only actions to the sheet (the Assassin's early strike),
   which keeps them off the open screen too. */
export default function RolePeek({ room, secret, children }) {
  const t = useT()
  const [open, setOpen] = useState(false)
  if (!secret?.role) return null
  const role = ROLES[secret.role]
  const evil = role?.side === 'evil'
  const seen = (secret.visibleUids || []).map(uid => room.players[uid]?.name).filter(Boolean)
  const seeKey = secret.role === 'merlin' || secret.role === 'percival' ? `see.${secret.role}` : 'see.evil'

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="fixed left-3 z-40 flex items-center gap-1.5 rounded-full border border-gold/50 bg-night/80 px-3 py-1 text-[12px] text-goldBright backdrop-blur"
        style={{ top: 'calc(env(safe-area-inset-top, 0px) + 8px)' }}
      >
        <span aria-hidden="true">⚜</span>{t('peek.button')}
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            className="fixed inset-0 z-50 flex items-end justify-center bg-black/70"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            onClick={() => setOpen(false)}
          >
            <motion.div
              role="dialog"
              aria-label={t('peek.button')}
              className="w-full max-w-md rounded-t-2xl border-t border-gold/40 bg-[#14112a] px-5 pt-5"
              style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 1.25rem)' }}
              initial={{ y: 60 }} animate={{ y: 0 }} exit={{ y: 60 }}
              transition={{ duration: 0.22, ease: 'easeOut' }}
              onClick={e => e.stopPropagation()}
            >
              <div className="flex items-center gap-4">
                <img src={role.image} alt="" className="h-28 w-20 rounded-md object-cover shadow-card" />
                <div className="min-w-0">
                  <div className="font-display text-2xl text-goldBright">{t(`role.${secret.role}`)}</div>
                  <div className={`mt-1 text-sm ${evil ? 'text-evilRed' : 'text-goodGreen'}`}>
                    {evil ? t('side.evilTeam') : t('side.goodTeam')}
                  </div>
                  <p className="mt-2 text-[13px] leading-snug text-ink/80">{t(`role.${secret.role}.desc`)}</p>
                </div>
              </div>
              {secret.youCanSee && (
                <div className="mt-4 rounded-lg border border-gold/20 bg-black/25 px-4 py-3">
                  <div className="text-[13px] text-gold">{t('reveal.youCanSee')}{t(seeKey)}</div>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {seen.length
                      ? seen.map(n => <span key={n} className={`rounded-full border px-3 py-1 text-sm ${evil || secret.role === 'merlin' ? 'border-evilRed/50 text-evilRed' : 'border-gold/50 text-goldBright'}`}>{n}</span>)
                      : <span className="text-sm text-inkMuted">{t('night.noVisible')}</span>}
                  </div>
                </div>
              )}
              {children}
              <button type="button" className="btn-ghost mt-4 w-full" onClick={() => setOpen(false)}>{t('peek.hide')}</button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  )
}
