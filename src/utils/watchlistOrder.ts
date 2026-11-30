import { SortBy } from '../types/okx'

export const DEFAULT_GROUP_ID = 'default'

export interface TickerGroup {
  id: string
  name: string
  collapsed?: boolean
}

export interface WatchlistSection {
  id: string
  /** Undefined for the flat (ungrouped) board and the implicit default section. */
  name?: string
  instIds: string[]
}

/**
 * Resolves which section a symbol belongs to, falling back to the default
 * group if unassigned or if its group was removed.
 */
export const groupIdOf = (
  instId: string,
  groups: TickerGroup[],
  symbolGroup: Record<string, string>,
): string => {
  const assigned = symbolGroup[instId]
  if (assigned && groups.some((group) => group.id === assigned)) {
    return assigned
  }
  return DEFAULT_GROUP_ID
}

/**
 * Resolves the display order of all sections (default + custom), reconciling
 * any persisted order with newly added or deleted groups.
 */
export const orderedGroupIds = (
  groups: TickerGroup[],
  groupOrder: string[] = [],
): string[] => {
  const valid = new Set<string>([
    DEFAULT_GROUP_ID,
    ...groups.map((group) => group.id),
  ])
  const result: string[] = []
  const seen = new Set<string>()

  for (const id of groupOrder) {
    if (valid.has(id) && !seen.has(id)) {
      result.push(id)
      seen.add(id)
    }
  }
  if (!seen.has(DEFAULT_GROUP_ID)) {
    result.unshift(DEFAULT_GROUP_ID)
    seen.add(DEFAULT_GROUP_ID)
  }
  for (const group of groups) {
    if (!seen.has(group.id)) {
      result.push(group.id)
      seen.add(group.id)
    }
  }
  return result
}

/**
 * Orders a list of instruments the same way the board does: sorted by the
 * active metric (leaving DEFAULT in watchlist order), with pinned symbols held
 * at the front in their relative sorted order.
 */
export function sortWatchlistInstIds(
  instIds: string[],
  pinnedInstIds: string[],
  sortBy: SortBy,
  scoreOf: (instId: string) => number,
): string[] {
  const ordered = [...instIds]
  if (sortBy === SortBy.LOSERS) {
    ordered.sort((a, b) => scoreOf(a) - scoreOf(b))
  } else if (sortBy !== SortBy.DEFAULT) {
    // Default is the order the tickers were added in, so it sorts by nothing.
    ordered.sort((a, b) => scoreOf(b) - scoreOf(a))
  }

  if (!pinnedInstIds.length) return ordered

  const pinned = new Set(pinnedInstIds)
  return [
    ...ordered.filter((instId) => pinned.has(instId)),
    ...ordered.filter((instId) => !pinned.has(instId)),
  ]
}

/**
 * Groups and orders watched instruments in the exact section-by-section
 * sequence the board renders them, omitting empty sections.
 */
export function buildWatchlistSections({
  instIds,
  pinnedInstIds,
  sortBy,
  groups,
  groupOrder,
  symbolGroup,
  scoreOf,
}: {
  instIds: string[]
  pinnedInstIds: string[]
  sortBy: SortBy
  groups: TickerGroup[]
  groupOrder: string[]
  symbolGroup: Record<string, string>
  scoreOf: (instId: string) => number
}): WatchlistSection[] {
  if (!instIds.length) return []

  const sorted = sortWatchlistInstIds(instIds, pinnedInstIds, sortBy, scoreOf)

  if (!groups.length) {
    return [{ id: DEFAULT_GROUP_ID, instIds: sorted }]
  }

  const buckets = new Map<string, string[]>()
  for (const id of sorted) {
    const gid = groupIdOf(id, groups, symbolGroup)
    const list = buckets.get(gid)
    if (list) list.push(id)
    else buckets.set(gid, [id])
  }

  const groupById = new Map(groups.map((group) => [group.id, group]))
  const sections: WatchlistSection[] = []

  for (const gid of orderedGroupIds(groups, groupOrder)) {
    const ids = buckets.get(gid)
    if (!ids?.length) continue
    sections.push({
      id: gid,
      name: gid === DEFAULT_GROUP_ID ? undefined : groupById.get(gid)?.name,
      instIds: ids,
    })
  }

  return sections
}

/**
 * Resolves cyclic previous/next symbols around `currentInstId`. Returns nulls
 * when there is nothing to step to or the open symbol is outside the list.
 */
export function adjacentInstIds(
  orderedInstIds: string[],
  currentInstId: string,
): { prev: string | null; next: string | null } {
  if (orderedInstIds.length < 2) {
    return { prev: null, next: null }
  }
  const index = orderedInstIds.indexOf(currentInstId)
  if (index === -1) {
    return { prev: null, next: null }
  }
  const len = orderedInstIds.length
  return {
    prev: orderedInstIds[(index - 1 + len) % len],
    next: orderedInstIds[(index + 1) % len],
  }
}
