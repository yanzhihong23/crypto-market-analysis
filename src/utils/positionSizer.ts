export type PositionSide = 'long' | 'short'

export interface PositionSizeInput {
  equity: number
  riskPercent: number
  entry: number
  stop: number
  target?: number | null
}

export interface RTargetLevel {
  multiple: number
  price: number
  profit: number
}

export interface PositionSizeResult {
  side: PositionSide
  riskAmount: number
  stopDistance: number
  stopDistancePercent: number
  size: number
  notional: number
  leverage: number
  rTargets: RTargetLevel[]
  plannedR: number | null
  plannedProfit: number | null
}

const DEFAULT_R_MULTIPLES = [1.5, 2, 3] as const

export function calculatePositionSize(
  input: PositionSizeInput,
): PositionSizeResult | null {
  const { equity, riskPercent, entry, stop, target } = input
  const stopDistance = Math.abs(entry - stop)

  if (!(
    Number.isFinite(equity) &&
    Number.isFinite(riskPercent) &&
    Number.isFinite(entry) &&
    Number.isFinite(stop) &&
    equity > 0 &&
    riskPercent > 0 &&
    entry > 0 &&
    stop > 0 &&
    stopDistance > 0
  )) {
    return null
  }

  const side: PositionSide = entry > stop ? 'long' : 'short'
  const riskAmount = (equity * riskPercent) / 100
  const size = riskAmount / stopDistance
  const notional = size * entry
  const leverage = notional / equity

  const rTargets: RTargetLevel[] = []
  for (const multiple of DEFAULT_R_MULTIPLES) {
    const price =
      side === 'long'
        ? entry + stopDistance * multiple
        : entry - stopDistance * multiple
    if (price > 0) {
      rTargets.push({
        multiple,
        price,
        profit: riskAmount * multiple,
      })
    }
  }

  let plannedR: number | null = null
  let plannedProfit: number | null = null
  if (
    target !== null &&
    target !== undefined &&
    Number.isFinite(target) &&
    target > 0
  ) {
    const signedReward = side === 'long' ? target - entry : entry - target
    plannedR = signedReward / stopDistance
    plannedProfit = signedReward * size
  }

  return {
    side,
    riskAmount,
    stopDistance,
    stopDistancePercent: (stopDistance / entry) * 100,
    size,
    notional,
    leverage,
    rTargets,
    plannedR,
    plannedProfit,
  }
}
