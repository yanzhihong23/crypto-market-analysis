import type { Kind, Reading } from '../utils/observation'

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

const sessions: Record<string, [string, string]> = {
  open: ['开盘半小时', 'Opening 30 min'],
  regular: ['常规时段', 'Regular hours'],
  off: ['休市时段', 'Off hours'],
  holiday: ['假日', 'Holiday'],
  weekend: ['周末', 'Weekend'],
}
const amounts = new Intl.NumberFormat('en-US', {
  notation: 'compact',
  maximumSignificantDigits: 3,
})
const pct = (n: number) => (n > 0 ? '+' : '') + n.toFixed(2) + '%'
function multiple(n: number, unit = '×') {
  const near = Math.abs(n) < 3 && Math.abs(n) >= 2.95
  if (near && Math.abs(n) >= 2.995) return (n < 0 ? '>−' : '<') + '3' + unit
  return n.toFixed(near ? 2 : 1) + unit
}

export function describeReading(r: Reading, zh: boolean, session: string) {
  const t = (cn: string, en: string) => (zh ? cn : en)
  const label = flowLabel(r.flowSide, zh) + names[r.kind][zh ? 0 : 1]
  const metrics: { label: string; value: string; hit: boolean }[] = []
  const add = (cn: string, en: string, value: string, hit = false) =>
    metrics.push({ label: t(cn, en), value, hit })
  let reason = ''
  const e = r.evidence
  if (!e) return { label, metrics, reason: r.detail }
  switch (e.type) {
    case 'session': {
      const period = sessions[session]?.[zh ? 0 : 1] ?? session
      add('成交额', 'Volume', multiple(e.volume), e.volume >= 3)
      add('振幅', 'Range', multiple(e.width), e.width >= 3)
      add(
        '基差',
        'Basis',
        e.z == null ? '—' : multiple(e.z, 'σ'),
        e.z != null && Math.abs(e.z) >= 3,
      )
      const hits = metrics
        .filter((m) => m.hit)
        .map((m) => m.label)
        .join(zh ? '、' : ', ')
      reason = t(
        `${period} · ${hits}触发。最近已收盘的 15 分钟成交额或振幅达到此前 ${e.samples} 根同时段 K 线中位数的 3 倍，或当前基差偏离同时段均值至少 3σ。`,
        `${period} · Triggered by ${hits}. Closed 15m volume or range ≥ 3× the median of ${e.samples} prior bars in this session, or current basis ≥ 3σ from its session mean.`,
      )
      break
    }
    case 'position': {
      const divergence = r.kind === 'divergence'
      add('持仓量', 'OI', pct(e.oi), true)
      if (e.volumeRatio != null)
        add('成交额比', 'Volume', e.volumeRatio.toFixed(2) + '×', true)
      if (!divergence) add('振幅', 'Range', e.range.toFixed(2) + '%', true)
      add('价格', 'Price', pct(e.move), divergence)
      const condition = divergence
        ? t('价格变动幅度 ≥ ', 'absolute price move ≥ ')
        : t('振幅 ≤ ', 'range ≤ ')
      reason =
        r.window +
        'm · ' +
        t('持仓量持续同向变化，幅度 ≥ ', 'Sustained OI change ≥ ') +
        e.oiLimit.toFixed(2) +
        '% · ' +
        condition +
        e.priceLimit.toFixed(2) +
        '%' +
        (e.volumeRatio == null
          ? ''
          : t(
              '，后半段成交额低于前半段的 80%。',
              '. Second-half volume below 80% of first-half volume.',
            ))
      break
    }
    case 'absorb':
      add('成交额', 'Volume', e.multiple.toFixed(1) + '×', true)
      add('主动净额占比', 'Net share', e.share.toFixed(1) + '%', true)
      add('价格', 'Price', pct(e.move))
      add(
        '主动净额',
        'Net',
        (e.net < 0 ? '-' : '+') + '$' + amounts.format(Math.abs(e.net)),
      )
      reason =
        t(
          '最近已结束的 1 分钟成交额 ≥ 历史中位数的 2 倍，主动净额占比 ≥ 40%，价格变动不超过常态及 0.5%。单位净额的价格冲击仅为常态的 ',
          'Closed 1m volume ≥ 2× median, absolute net share ≥ 40%, price move capped by the median and 0.5%. Impact vs median ',
        ) +
        (100 * e.impact).toFixed(1) +
        '% (≤ 35%)'
      break
    case 'pace':
      add(
        '强平占持仓',
        'Liquidations / OI',
        (e.before + e.recent).toFixed(3) + '%',
        true,
      )
      add('前30秒', 'Prior 30s', e.before.toFixed(3) + '%')
      add('近30秒', 'Last 30s', e.recent.toFixed(3) + '%', true)
      reason =
        t('同侧 1 分钟强平量占持仓 ≥ ', 'Same-side 1m liquidations / OI ≥ ') +
        e.minimum.toFixed(3) +
        '% · ' +
        (r.kind === 'fading'
          ? t(
              '近 30 秒强平量低于前 30 秒的一半。',
              'Last 30s below half the preceding 30s.',
            )
          : t(
              '近 30 秒强平量超过前 30 秒的 1.5 倍，价格沿强平方向移动。',
              'Last 30s above 1.5× the preceding 30s with price moving in the liquidation direction.',
            ))
      break
    case 'level':
      add('起点价', 'Anchor', String(e.level), true)
      add('现价', 'Price', String(e.price))
      reason =
        t('强平爆发后 5 分钟内，', 'Within 5 min of a liquidation burst, ') +
        (r.kind === 'reclaim'
          ? t(
              '强平减速后价格已收复起点。',
              'price reclaimed the anchor as liquidations slowed.',
            )
          : t(
              '价格收复后再次触及或越过起点。',
              'price retested or crossed the anchor after reclaiming it.',
            ))
      break
    case 'coil':
      add('区间', 'Range', e.low + '–' + e.high, true)
      if (r.coilOiPct != null) add('持仓量', 'OI', pct(r.coilOiPct))
      add('跟踪成交额', 'Tracked', '$' + amounts.format(e.amount))
      reason =
        t(
          '以盘整时已收盘的 24 根 5 分钟 K 线高低点为界。',
          'Bounds from 24 closed 5m bars at coil detection. ',
        ) +
        (r.kind === 'return'
          ? t('突破后价格回到区间。', 'Price returned inside.')
          : r.kind === 'coil'
            ? t('价格仍在区间。', 'Price remains inside.')
            : r.side > 0
              ? t('现价突破上沿。', 'Price broke above.')
              : t('现价跌破下沿。', 'Price broke below.')) +
        t(' 现价 ', ' Price ') +
        e.price +
        (r.coilVolume == null ? '' : ' · 2h $' + amounts.format(r.coilVolume))
      break
    case 'relative':
      add('偏离', 'Deviation', e.z.toFixed(1) + 'σ', true)
      reason =
        (e.ratio
          ? t('5m 比值变化 ', '5m ratio ')
          : t('5m 超额 ', '5m excess ')) +
        pct(e.excess) +
        ' · ' +
        t(
          '相对基准的 5 分钟变动幅度 ≥ 0.3%，且偏离历史均值至少 3σ。',
          'Absolute 5m relative move ≥ 0.3% and at least 3σ from its historical mean.',
        )
      break
  }
  return { label, metrics, reason }
}
