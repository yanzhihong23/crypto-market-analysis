import type {
  SignalFilterCriteria,
  OutcomeHorizon,
  SignalDrilldown,
} from '../../utils/signalAnalytics'

export const preferencesKey = 'signal-stats-filters-v1'

function choice<T extends string>(
  value: unknown,
  values: readonly T[],
  fallback: T,
): T {
  return values.find((option) => option === value) ?? fallback
}

export function readFilters() {
  let saved: Partial<
    SignalFilterCriteria & { version: string; horizon: OutcomeHorizon }
  > = {}
  try {
    saved = JSON.parse(localStorage.getItem(preferencesKey) ?? '{}') ?? {}
  } catch {
    /* Private browsing or damaged preferences. */
  }
  const dimension = choice(
    saved.drilldown?.dimension,
    ['regime', 'kind', 'backdrop', 'symbol', 'session', 'date', 'bucket'],
    '',
  )
  const key = saved.drilldown?.key
  const drilldown: SignalDrilldown | null =
    dimension && typeof key === 'string' && key ? { dimension, key } : null
  return {
    window: choice(saved.window, ['24h', '7d', '30d', 'all'], '30d'),
    horizon: choice(saved.horizon, ['m5', 'm15', 'h1', 'h4'], 'm15'),
    version: choice(saved.version, ['all', 'v2', 'old'], 'all'),
    source: choice(saved.source, ['all', 'live', 'backtest'], 'all'),
    tier: choice(saved.tier, ['all', 'high', 'standard'], 'all'),
    macro: choice(saved.macro, ['all', 'only', 'exclude'], 'all'),
    direction: choice(saved.direction, ['all', 'up', 'down'], 'all'),
    symbolQuery: typeof saved.symbolQuery === 'string' ? saved.symbolQuery : '',
    drilldown,
  }
}
