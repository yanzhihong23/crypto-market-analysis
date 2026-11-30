export interface OkxCorporateActionEvent {
  caEventId?: string
  actionType?: string
  caClass?: string
  status?: string
  ratioFrom?: string
  ratioTo?: string
  plannedCutoverAt?: string
}

export interface SplitAdjustment {
  cutoverMs: number
  /**
   * Multiplier applied to pre-split share/coin quantities to bring them onto
   * the post-split basis (e.g. `8` for a 1-for-8 forward split, `0.1` for a
   * 10-for-1 reverse split).
   */
  quantityFactor: number
}

const PERIOD_MS: Record<string, number> = {
  '5m': 5 * 60 * 1000,
  '1H': 60 * 60 * 1000,
  '1D': 24 * 60 * 60 * 1000,
}

/**
 * Extracts completed stock split / reverse-split events in chronological order
 * from OKX's `/public/corporate-actions` response.
 */
export function extractCompletedSplits(
  events?: OkxCorporateActionEvent[],
): SplitAdjustment[] {
  if (!events?.length) return []

  const splits: SplitAdjustment[] = []
  for (const event of events) {
    if (event.status !== 'COMPLETED') continue
    const isSplit =
      event.caClass === 'SPLIT' ||
      (typeof event.actionType === 'string' && /SPLIT/i.test(event.actionType))
    if (!isSplit) continue

    const from = Number(event.ratioFrom)
    const to = Number(event.ratioTo)
    const cutoverMs = event.plannedCutoverAt
      ? Date.parse(event.plannedCutoverAt)
      : NaN
    if (
      !Number.isFinite(from) ||
      !Number.isFinite(to) ||
      from <= 0 ||
      to <= 0 ||
      from === to ||
      !Number.isFinite(cutoverMs)
    ) {
      continue
    }

    splits.push({ cutoverMs, quantityFactor: to / from })
  }

  splits.sort((a, b) => a.cutoverMs - b.cutoverMs)
  return splits
}

function scaleNumericString(raw: string, factor: number): string {
  const value = Number(raw)
  if (!Number.isFinite(value)) return raw
  return String(value * factor)
}

/**
 * Forward-adjusts OKX open-interest history rows (`[ts, oi, oiCcy, oiUsd]`)
 * across completed stock splits.
 *
 * OKX stamps each bar with its open time while recording end-of-bar open
 * interest. A daily bar whose open precedes the split cutover but whose close
 * lands after it already reflects post-split contract quantities, so only bars
 * closing on or before `cutoverMs` are scaled. Dollar notional (`oiUsd`) is
 * invariant across a value-neutral split and is left untouched.
 */
export function adjustOpenInterestForSplits<
  T extends [ts: string, oi: string, oiCcy: string, oiUsd: string],
>(rows: T[], period: string, splits: SplitAdjustment[]): T[] {
  if (!rows.length || !splits.length) return rows

  const periodMs = PERIOD_MS[period] ?? 0

  return rows.map((row) => {
    const ts = Number(row[0])
    if (!Number.isFinite(ts)) return row

    const barCloseMs = ts + periodMs
    let factor = 1
    for (const split of splits) {
      if (barCloseMs <= split.cutoverMs) {
        factor *= split.quantityFactor
      }
    }
    if (factor === 1) return row

    return [
      row[0],
      scaleNumericString(row[1], factor),
      scaleNumericString(row[2], factor),
      row[3],
    ] as T
  })
}
