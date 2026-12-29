import type { Kind } from '../utils/observation'

export const names: Record<Kind, [string, string]> = {
  relative: ['相对强弱', 'Relative move'],
  build: ['静默增仓', 'OI buildup'],
  exit: ['缩量撤仓', 'Unwind'],
  divergence: ['价仓背离', 'OI divergence'],
  absorb: ['成交吸收', 'Absorption'],
  burst: ['强平爆发', 'Liquidation burst'],
  relapse: ['收复后再破位', 'Reclaim failed'],
  accelerating: ['强平加速', 'Cascade'],
  fading: ['强平减速', 'Deceleration'],
  reclaim: ['强平后收复', 'Reclaim'],
  coil: ['盘整', 'Coil'],
  release: ['盘整突破', 'Coil break'],
  return: ['回到区间', 'Re-entry'],
  session: ['时段异常', 'Session outlier'],
}

export function flowLabel(side: string | undefined, zh: boolean) {
  if (!side) return ''
  return zh
    ? ((
        {
          buy: '主动买入',
          sell: '主动卖出',
          long: '多头',
          short: '空头',
        } as Record<string, string>
      )[side] ?? side)
    : side + ' '
}
