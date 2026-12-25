export interface CommandSearchable {
  id: string
  label: string
  keywords?: string
}

/**
 * Scores and filters command palette items against a user query.
 * Exact match > prefix match > substring match on label > keyword match.
 */
export function filterAndRankCommands<T extends CommandSearchable>(
  items: readonly T[],
  query: string,
): T[] {
  const q = query.trim().toLowerCase()
  if (!q) return [...items]

  const scored: Array<{ item: T; score: number }> = []
  for (const item of items) {
    const label = item.label.toLowerCase()
    const keywords = (item.keywords ?? '').toLowerCase()
    let score = 0
    if (label === q) score = 100
    else if (label.startsWith(q)) score = 80
    else if (label.includes(q)) score = 60
    else if (keywords.startsWith(q)) score = 45
    else if (keywords.includes(q)) score = 30
    else continue

    scored.push({ item, score })
  }

  scored.sort((a, b) => b.score - a.score)
  return scored.map((entry) => entry.item)
}
