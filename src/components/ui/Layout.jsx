import { useT } from '../../i18n'

/* Page frame for every phone screen.
   `footer` is the screen's main action. It sits in a bar fixed to the bottom
   of the phone, so the next step is always under the thumb, however long the
   page above it is. */
export function Shell({ children, title, back, footer }) {
  const t = useT()
  return (
    <div className={`min-h-screen w-full max-w-md mx-auto px-5 pt-12 flex flex-col relative ${footer ? 'pb-40' : 'pb-10'}`}>
      {(title || back) && (
        <header className="relative flex items-center justify-between mb-4 min-h-[28px]">
          <div className="relative z-10 text-gold text-sm">
            {back && <button onClick={back} className="py-2 pr-3">{t('common.back')}</button>}
          </div>
          <div className="absolute inset-x-0 flex justify-center pointer-events-none">
            <h1 className="text-goldBright font-display text-lg tracking-[0.2em] text-center">{title}</h1>
          </div>
          <div className="w-10" />
        </header>
      )}
      {children}
      {footer && <ActionBar>{footer}</ActionBar>}
    </div>
  )
}

export function ActionBar({ children }) {
  return (
    <div
      className="fixed inset-x-0 bottom-0 z-30 border-t border-gold/25 bg-night/85 backdrop-blur-md"
      style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 0.9rem)' }}
    >
      <div className="mx-auto flex max-w-md flex-col gap-2 px-5 pt-3">{children}</div>
    </div>
  )
}

/* One line under the main button: why it is disabled, or what happens next. */
export function ActionHint({ children, tone = 'muted' }) {
  if (!children) return null
  const color = tone === 'error' ? 'text-evilRed' : tone === 'good' ? 'text-goodGreen' : 'text-inkMuted'
  return <p className={`text-center text-[13px] leading-snug ${color}`}>{children}</p>
}

/* What this player should do right now. `active` = it is their move. */
export function TurnBanner({ title, detail, active = false, tone = 'gold' }) {
  const tones = {
    gold: ['border-goldBright/70 bg-goldBright/10', 'text-goldBright'],
    sky: ['border-sky-300/70 bg-sky-300/10', 'text-sky-200'],
    good: ['border-goodGreen/70 bg-goodGreen/10', 'text-goodGreen'],
    evil: ['border-evilRed/70 bg-evilRed/10', 'text-evilRed'],
  }
  const [ring, head] = active ? (tones[tone] || tones.gold) : ['border-gold/20 bg-black/25', 'text-ink/85']
  return (
    <div className={`rounded-lg border px-4 py-3 text-center ${ring}`} role="status">
      <div className={`text-base font-semibold ${head}`}>{title}</div>
      {detail && <div className="mt-1 text-[13px] leading-snug text-inkMuted">{detail}</div>}
    </div>
  )
}

export function Flourish({ className = '' }) {
  return (
    <div className={`flex items-center gap-3 text-gold/60 ${className}`}>
      <div className="flex-1 h-px bg-gold/40" />
      <span className="text-xs tracking-[0.4em]">⚜</span>
      <div className="flex-1 h-px bg-gold/40" />
    </div>
  )
}
