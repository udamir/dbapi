// Each entry is "pathIndex RDG[rule]". The three letters are the grades for
// representation, discovery and generation, respectively. '-' excludes a cell.
export const grades = { N: 'Fit native', E: 'Fit via expression', X: 'Fit via extension', F: 'Not fit', '-': 'NA' }
export const stages = ['Representation', 'Discovery', 'Generation']
export const scopes = ['Schema', 'Contract', 'Deployment']

export function assess(profiles, paths, scope) {
  return profiles.map(profile => {
    const rows = profile.ratings[scope].map(entry => {
      const [index, code] = entry.split(' ')
      return { path: paths[index], marks: [...code.slice(0, 3)], rule: code.slice(3) }
    })
    const scores = stages.map((_, i) => {
      const applicable = rows.filter(row => row.marks[i] !== '-')
      const total = applicable.length
      const passed = applicable.filter(row => row.marks[i] !== 'F').length
      return { total, passed, fit: total ? passed / total : null }
    })
    return { ...profile, scores, rows, adapter: ['postgresql', 'clickhouse', 'redis'].includes(profile.id) }
  })
}

export function aggregate(all) {
  return stages.map((_, i) => {
    let total = 0, passed = 0, weight = 0, weighted = 0
    for (const profile of all) {
      const score = profile.scores[i]
      if (!score.total) continue
      total += score.total
      passed += score.passed
      weight += profile.weight
      weighted += score.fit * profile.weight
    }
    return { total, passed, fit: weight ? weighted / weight : null }
  })
}
