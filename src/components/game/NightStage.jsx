import { useT } from '../../i18n'
import { Shell } from '../ui/Layout'

const META_KEYS = ['evil_open', 'evil_close', 'merlin_open', 'merlin_close', 'percival_open', 'percival_close', 'all_open']

export function stepMeta(stepKey, t) {
  const k = META_KEYS.includes(stepKey) ? stepKey : 'default'
  return { phase: t(`nightMeta.${k}.phase`), hint: t(`nightMeta.${k}.hint`) }
}

/* The night, on the one device that reads it aloud. `n` is useNightNarration().
   `controls` = 'full' for a narrator, whose eyes are open: pause, repeat, next,
   or read it themselves. 'minimal' for an iPad or the host's phone, which runs
   by itself while everyone's eyes are closed. Never shows a secret role;
   `children` is for the host's own prompt. */
export default function NightStage({ n, controls = 'minimal', children }) {
  const t = useT()
  const meta = stepMeta(n.step.key, t)
  const full = controls === 'full'
  const btn = 'btn-ghost w-full !px-2 !py-3'

  const footer = n.blocked ? (
    <>
      <button className="btn-primary w-full py-5 text-base" onClick={n.repeat}>🔊 {t('sound.turnOn')}</button>
      <p className="text-center text-[13px] leading-snug text-evilRed">{t('sound.blocked')}</p>
      {full && <button className={btn} onClick={n.toggleSelfRead}>{t('night.selfRead')}</button>}
    </>
  ) : full ? (
    n.selfRead ? (
      <>
        <button className="btn-primary w-full py-3.5 text-base" onClick={n.next}>
          {n.idx >= n.steps.length - 1 ? t('night.dawnBtn') : t('night.nextBtn')}
        </button>
        <button className={btn} onClick={n.toggleSelfRead}>{t('night.autoRead')}</button>
      </>
    ) : (
      <>
        <div className="grid grid-cols-3 gap-2">
          <button className={btn} onClick={n.togglePause}>{n.paused ? t('night.resume') : t('night.pause')}</button>
          <button className={btn} onClick={n.repeat}>{t('night.repeat')}</button>
          <button className={btn} onClick={n.next}>{t('night.skip')}</button>
        </div>
        <button className={btn} onClick={n.toggleSelfRead}>{t('night.selfRead')}</button>
      </>
    )
  ) : (
    <button className={btn} onClick={n.togglePause}>{n.paused ? t('night.resume') : t('night.pause')}</button>
  )

  return (
    <Shell footer={footer}>
      <div className="flex items-center justify-between text-[13px] text-inkMuted">
        <span>{t('night.narrator')}</span>
        <span>{t('night.step', { i: n.idx + 1, n: n.steps.length })}</span>
      </div>
      <div className="mt-2 flex gap-1" aria-hidden="true">
        {n.steps.map((_, i) => <span key={i} className={`h-1 flex-1 rounded-full ${i <= n.idx ? 'bg-goldBright' : 'bg-gold/20'}`} />)}
      </div>
      <div className="flex flex-1 flex-col items-center justify-center gap-6 pb-16 text-center">
        <div className="text-6xl animate-flicker" aria-hidden="true">🕯</div>
        <div className="rounded-full border border-gold/20 bg-black/20 px-4 py-1.5 text-[13px] text-gold/80">{meta.phase}</div>
        <div className="w-full card-themed !p-6">
          <div key={n.idx} className="font-display text-[1.6rem] leading-snug text-goldBright animate-fadeUp drop-shadow-[0_0_20px_rgba(245,217,122,0.4)] md:text-4xl md:leading-snug">
            {n.step.text}
          </div>
          <div className="mt-4 text-[15px] leading-7 text-inkMuted">{meta.hint}</div>
          <div className="mt-4 flex h-14 items-center justify-center font-mono text-4xl text-gold" aria-hidden="true">
            {n.left > 0 ? n.left : ''}
          </div>
        </div>
        {children}
      </div>
    </Shell>
  )
}
