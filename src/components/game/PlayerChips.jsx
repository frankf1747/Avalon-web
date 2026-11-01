import Avatar from './Avatar'
/* Who has acted and who we are still waiting for, without showing what
   anyone chose: a done player gets a check, a pending one is dimmed. */
export default function PlayerChips({ players, doneUids = [], meUid, className = '' }) {
  const done = new Set(doneUids)
  return (
    <ul className={`flex flex-wrap justify-center gap-2 ${className}`}>
      {players.map(p => {
        const isDone = done.has(p.uid)
        return (
          <li
            key={p.uid}
            className={`flex items-center gap-1.5 rounded-full border py-1 pl-1 pr-3 text-sm transition
              ${isDone ? 'border-goodGreen/60 bg-goodGreen/10 text-ink' : 'border-gold/20 bg-black/25 text-inkMuted'}
              ${p.uid === meUid ? 'ring-1 ring-goldBright/60' : ''}`}
          >
            <span className="relative">
              <Avatar player={p} className={`h-7 w-7 text-xs ${isDone ? '' : 'opacity-60 grayscale'}`} />
              {isDone && (
                <span className="absolute -bottom-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-goodGreen text-[10px] font-bold text-night">✓</span>
              )}
            </span>
            {p.name}
          </li>
        )
      })}
    </ul>
  )
}
