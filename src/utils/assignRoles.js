import { ROLES } from '../constants/roles'

function shuffle(arr) {
  const a = arr.slice()
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

// Returns: { assignment: { [uid]: roleId }, secrets: { [uid]: { role, visibleUids, description, youCanSee } } }
export function buildSecrets(playersArray, roleList) {
  const shuffled = shuffle(roleList)
  const assignment = {} // uid -> roleId
  playersArray.forEach((p, i) => { assignment[p.uid] = shuffled[i] })
  return { assignment, secrets: secretsFromAssignment(playersArray, assignment) }
}

// What each player knows, given who holds which role. Deterministic, so a seat
// that changes uid mid-game can have its secrets rebuilt from room.assignment.
export function secretsFromAssignment(playersArray, assignment) {
  const secrets = {}
  for (const p of playersArray) {
    const role = assignment[p.uid]
    const others = playersArray.filter(x => x.uid !== p.uid)
    let visible = []
    let youCanSee = ''
    if (role === 'merlin') {
      visible = others.filter(x => ROLES[assignment[x.uid]].side === 'evil' && assignment[x.uid] !== 'mordred')
      youCanSee = '坏人（莫德雷德除外）'
    } else if (role === 'percival') {
      visible = others.filter(x => assignment[x.uid] === 'merlin' || assignment[x.uid] === 'morgana')
      youCanSee = '梅林与莫甘娜（无法分辨）'
    } else if (ROLES[role].side === 'evil' && role !== 'oberon') {
      visible = others.filter(x => ROLES[assignment[x.uid]].side === 'evil' && assignment[x.uid] !== 'oberon' && x.uid !== p.uid)
      youCanSee = '其他坏人（奥伯伦除外）'
    }
    secrets[p.uid] = {
      role,
      visibleUids: visible.map(x => x.uid),
      description: ROLES[role].description,
      youCanSee,
    }
  }
  return secrets
}
