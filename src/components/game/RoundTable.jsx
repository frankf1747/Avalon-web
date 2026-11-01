import { useT } from '../../i18n'

/* Seats around the table. Status is drawn ON the seat instead of as text
   lines beside it, so nothing collides however many players there are:
     leader   → crown above the seat
     team     → green ring and a check badge
     speaking → blue seat with a glow, name in blue
   Names always sit under the seat. When `onSeatClick` is set (the leader is
   picking a team) open seats get a dashed outline so they read as tappable. */
export default function RoundTable({
  players,
  leaderIdx,
  currentSpeakerIdx = null,
  nominatedUids = [],
  phase,
  centerTitle,
  centerSubtitle = '',
  size = 300,
  showLeaderLabel = true,
  meUid,
  onSeatClick,
}) {
  const t = useT()
  const big = size >= 420
  const seat = big ? 72 : 56
  const radius = size / 2 - seat / 2 - (big ? 26 : 22)
  const center = size / 2
  const nominated = new Set(nominatedUids)
  const activePhases = ['discuss', 'nominate', 'vote', 'voteResult']

  return (
    <div className="relative mx-auto" style={{ width: size, height: size }}>
      <div
        className="absolute rounded-full border border-gold/20 bg-[radial-gradient(circle,rgba(201,168,76,0.12),transparent_70%)] flex items-center justify-center"
        style={{ inset: size * 0.27 }}
      >
        <div className="px-3 text-center">
          <div className="font-display text-goldBright leading-tight" style={{ fontSize: Math.max(16, size * 0.06) }}>
            {centerTitle ?? t('table.title')}
          </div>
          {!!centerSubtitle && <div className="mt-1 text-[12px] leading-snug text-inkMuted">{centerSubtitle}</div>}
        </div>
      </div>

      {players.map((p, i) => {
        const angle = (-Math.PI / 2) + (i / players.length) * Math.PI * 2
        const x = center + Math.cos(angle) * radius
        const y = center + Math.sin(angle) * radius
        const isLeader = i === leaderIdx && activePhases.includes(phase)
        const isSpeaker = phase === 'discuss' && i === currentSpeakerIdx
        const isNominated = nominated.has(p.uid)
        const isMe = p.uid === meUid
        const tappable = !!onSeatClick

        const Seat = tappable ? 'button' : 'div'
        return (
          <div key={p.uid} className="absolute flex -translate-x-1/2 -translate-y-1/2 flex-col items-center" style={{ left: x, top: y, width: seat + 36 }}>
            <Seat
              type={tappable ? 'button' : undefined}
              onClick={tappable ? () => onSeatClick(p.uid) : undefined}
              aria-pressed={tappable ? isNominated : undefined}
              aria-label={tappable ? p.name : undefined}
              className={`relative flex items-center justify-center rounded-full border-2 font-sans font-semibold shadow-card transition
                ${tappable ? 'cursor-pointer active:scale-95' : ''}
                ${isSpeaker ? 'border-sky-300 bg-sky-300/20 text-sky-50 shadow-[0_0_18px_rgba(125,211,252,0.45)]'
                  : isNominated ? 'border-goodGreen bg-goodGreen/20 text-ink'
                  : tappable ? 'border-dashed border-gold/50 bg-black/35 text-ink'
                  : 'border-gold/25 bg-black/35 text-ink'}
                ${isNominated && isSpeaker ? 'ring-2 ring-goodGreen ring-offset-2 ring-offset-night' : ''}`}
              style={{ width: seat, height: seat, fontSize: seat * 0.36 }}
            >
              {p.avatar
                ? <img src={p.avatar} alt="" draggable="false" className="h-full w-full rounded-full object-cover p-[2px]" />
                : [...p.name][0]?.toUpperCase()}
              {isLeader && showLeaderLabel && (
                <span className="absolute -top-3.5 left-1/2 -translate-x-1/2 text-base leading-none" title={t('common.leader')} aria-label={t('common.leader')}>👑</span>
              )}
              {isNominated && (
                <span className="absolute -bottom-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full bg-goodGreen text-[11px] font-bold text-night" aria-label={t('common.onQuest')}>✓</span>
              )}
            </Seat>
            <div className={`mt-1.5 w-full truncate text-center leading-tight ${big ? 'text-[15px]' : 'text-[12px]'}
              ${isSpeaker ? 'font-semibold text-sky-300' : isMe ? 'font-semibold text-goldBright' : 'text-ink/80'}`}>
              {p.name}
            </div>
          </div>
        )
      })}
    </div>
  )
}
