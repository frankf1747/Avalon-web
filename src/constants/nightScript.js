// Each step: { key, text, countdown }. The device's built-in voice reads `text`, then
// waits `countdown` seconds before moving on: longer when players have to look around.
// `t` is the translator from useT(), so the script is read in the reader's language.
export function buildNightSteps(activeRoleIds, playMode = 'local', t) {
  const has = (id) => activeRoleIds.includes(id)
  const isOnline = playMode === 'online'
  const steps = [
    { key: 'all_close', text: t('night.allClose'), countdown: 3 },
  ]
  const evilLabel = has('oberon') ? t('night.evilNoOberon') : t('night.evilAll')
  steps.push({
    key: 'evil_open',
    text: isOnline ? t('night.evilOpenOnline') : t('night.evilOpen', { who: evilLabel }),
    countdown: 8,
  })
  steps.push({
    key: 'evil_close',
    text: isOnline ? t('night.evilCloseOnline') : t('night.evilClose', { who: evilLabel }),
    countdown: 3,
  })

  const merlinSee = has('mordred') ? t('night.merlinSeeNoMordred') : t('night.merlinSeeAll')
  steps.push({
    key: 'merlin_open',
    text: isOnline ? t('night.merlinOpenOnline', { who: merlinSee }) : t('night.merlinOpen', { who: merlinSee }),
    countdown: 8,
  })
  steps.push({
    key: 'merlin_close',
    text: isOnline ? t('night.merlinCloseOnline') : t('night.merlinClose'),
    countdown: 3,
  })

  if (has('percival')) {
    const pSee = has('morgana') ? t('night.pSeeBoth') : t('night.pSeeMerlin')
    steps.push({
      key: 'percival_open',
      text: isOnline ? t('night.percivalOpenOnline', { who: pSee }) : t('night.percivalOpen', { who: pSee }),
      countdown: 8,
    })
    steps.push({
      key: 'percival_close',
      text: isOnline ? t('night.percivalCloseOnline') : t('night.percivalClose'),
      countdown: 3,
    })
  }

  steps.push({ key: 'all_open', text: t('night.allOpen'), countdown: 2 })
  return steps
}
