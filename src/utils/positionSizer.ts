export type PositionSide = 'long' | 'short'

export interface PositionSizeInput {
  equity: number
  riskPercent: number
  entry: number
  stop: number
  feePercent?: number
  slippagePercent?: number
  target?: number | null
}

export interface RTargetLevel {
  multiple: number
  price: number
  profit: number
}

export interface PositionSizeResult {
  side: PositionSide
  stopCosts: number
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
  const fee = input.feePercent ?? 0
  const slippage = input.slippagePercent ?? 0
  const rate = (fee + slippage) / 100
  const stopDistance = Math.abs(entry - stop)

  if (!(
    Number.isFinite(equity) &&
    Number.isFinite(riskPercent) &&
    Number.isFinite(entry) &&
    Number.isFinite(stop) &&
    equity > 0 &&
    riskPercent > 0 &&
    riskPercent <= 100 &&
    fee >= 0 &&
    slippage >= 0 &&
    rate < 1 &&
    entry > 0 &&
    stop > 0 &&
    stopDistance > 0
  )) {
    return null
  }

  const side: PositionSide = entry > stop ? 'long' : 'short'
  const riskAmount = (equity * riskPercent) / 100
  // Linear contract. Each leg incurs estimated costs on its own notional.
  const costAt = (exit: number) => (entry + exit) * rate
  const unitRisk = stopDistance + costAt(stop)
  const size = riskAmount / unitRisk
  const stopCosts = size * costAt(stop)
  const notional = size * entry
  const leverage = notional / equity

  if (!(
    size > 0 &&
    leverage > 0 &&
    Number.isFinite(size + leverage + notional)
  ))
    return null
  const direction = side === 'long' ? 1 : -1
  const rTargets: RTargetLevel[] = []
  for (const multiple of DEFAULT_R_MULTIPLES) {
    // Solve direction × (exit − entry) − costs(exit) = multiple × unitRisk.
    const price =
      entry +
      (direction * (multiple * unitRisk + 2 * entry * rate)) /
        (1 - direction * rate)
    if (price > 0 && Number.isFinite(price)) {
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
    plannedR = (signedReward - costAt(target)) / unitRisk
    plannedProfit = (signedReward - costAt(target)) * size
  }

  return {
    side,
    stopCosts,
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
