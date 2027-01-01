// The exchange is a strict subset of the raw archive. Keep its validators local:
// reading a snapshot must not require a sibling checkout or an online registry.
import { archiveContract } from './contract.ts'

export function requireArchive(
  condition: unknown,
  message: string,
): asserts condition {
  if (!condition) throw new Error('Archive: ' + message)
}

type Parse<T> = (value: unknown) => T
function shape<T>(fields: { [K in keyof T]: Parse<T[K]> }): Parse<T> {
  const keys = Object.keys(fields) as (keyof T)[]
  return (value) => {
    requireArchive(
      value && typeof value === 'object' && !Array.isArray(value),
      'expected object',
    )
    requireArchive(
      Object.keys(value).length === keys.length,
      'missing or extra fields',
    )
    const input = value as Record<keyof T, unknown>
    for (const key of keys) {
      requireArchive(Object.hasOwn(input, key), 'missing ' + String(key))
      fields[key](input[key])
    }
    return value as T
  }
}

function list<T>(parse: Parse<T>, min = 1) {
  return (value: unknown) => {
    requireArchive(Array.isArray(value) && value.length >= min, 'invalid array')
    for (const item of value) parse(item)
    return value as T[]
  }
}

function text(value: unknown) {
  requireArchive(
    typeof value === 'string' && value.length > 0 && !value.includes('\0'),
    'invalid text',
  )
  return value
}
function matches(pattern: RegExp) {
  return (value: unknown) => {
    const s = text(value)
    requireArchive(pattern.test(s), 'unexpected format: ' + pattern.source)
    return s
  }
}
function choice<const T extends string[]>(...options: T) {
  return (value: unknown) => {
    const s = text(value)
    requireArchive(options.includes(s), 'expected ' + options.join(' or '))
    return s as T[number]
  }
}
function uint(value: unknown) {
  requireArchive(
    typeof value === 'number' && Number.isSafeInteger(value) && value >= 0,
    'expected non-negative safe integer',
  )
  return value
}
function flag(value: unknown) {
  requireArchive(typeof value === 'boolean', 'expected boolean')
  return value
}
const seq = matches(/^(0|[1-9][0-9]{0,127})$/)
const hash = matches(/^[0-9a-f]{64}$/)
const range = { from_ms: uint, to_ms: uint }
const mode = choice('observed', 'historical')

export type ArchiveMode = ReturnType<typeof mode>
const file = shape({
  path: matches(
    /^(series\.json|quality\.json|barriers\.jsonl\.gz|facts\/[a-z0-9_-]+\.jsonl\.gz)$/,
  ),
  bytes: uint,
  rows: uint,
  sha256: hash,
})

const manifestShape = shape({
  schema: choice(archiveContract.schema),
  archive_id: text,
  snapshot_id: text,
  source: choice('synthetic', 'p2-public'),
  producer_commit: matches(/^[0-9a-f]{7,40}$/),
  cutoff_seq: seq,
  ...range,
  warmup_from_ms: uint,
  labels_until_ms: uint,
  subscription_version: text,
  mapping_version: choice(archiveContract.mappingVersion),
  merge_version: choice(archiveContract.mergeVersion),
  shard_limits: list(shape({ shard: text, through_seq: seq })),
  modes: list(mode),
  files: list(file),
})

export type ArchiveManifest = ReturnType<typeof manifestShape>

export type ArchiveFile = ReturnType<typeof file>
function unique(values: string[]) {
  requireArchive(new Set(values).size === values.length, 'duplicate identifier')
}

export function parseManifest(value: unknown) {
  const m = manifestShape(value)
  requireArchive(
    m.source === 'synthetic' || !/^0+$/.test(m.producer_commit),
    'missing producer commit',
  )
  requireArchive(
    m.warmup_from_ms <= m.from_ms &&
      m.from_ms < m.to_ms &&
      m.to_ms <= m.labels_until_ms,
    'invalid snapshot range',
  )
  unique(m.modes)
  unique(m.shard_limits.map((s) => s.shard))
  unique(m.files.map((f) => f.path))
  requireArchive(
    m.files.some((f) => f.path.startsWith('facts/')),
    'missing fact file',
  )
  return m
}

// unit, scope, interval, period in ms. Non-grid settlements have duration zero.
const feeds = {
  candle1m: ['price,contracts,coin,quote', 'instId', '1m', 60_000],
  candle5m: ['price,contracts,coin,quote', 'instId', '5m', 300_000],
  daily: ['price,contracts,coin,quote', 'instId', '1Dutc', 86_400_000],
  index5m: ['price', 'index', '5m', 300_000],
  oi5m: ['contracts,coin,USD', 'instId', '5m', 300_000],
  dailyOi: ['contracts,coin,USD', 'instId', '1D', 86_400_000],
  taker5m: ['contracts', 'instId', '5m', 300_000],
  ratio5m: ['ratio', 'ccy', '5m', 300_000],
  contractRatio5m: ['ratio', 'instId', '5m', 300_000],
  eliteRatio5m: ['ratio', 'instId', '5m', 300_000],
  settlement: ['rate', 'instId', 'event', 0],
} as const
const seriesShape = shape({
  series_id: text,
  venue: choice('synthetic', 'okx'),
  dataset: choice(...(Object.keys(feeds) as (keyof typeof feeds)[])),
  scope: choice('instId', 'ccy', 'index'),
  subject: text,
  interval: text,
  time_semantics: choice('start', 'end', 'event'),
  unit: text,
  adjustment: choice('raw'),
  mapping_version: choice(archiveContract.mappingVersion),
  inst_ids: list(matches(/^[A-Z0-9]+-USDT-SWAP$/)),
  benchmark: flag,
  ...range,
})

export type ArchiveSeries = ReturnType<typeof seriesShape>

export function parseSeries(value: unknown, m: ArchiveManifest) {
  const all = list(seriesShape)(value)
  unique(all.map((s) => s.series_id))
  const last = new Map<string, number>()
  for (const s of [...all].sort((a, b) => a.from_ms - b.from_ms)) {
    const [unit, scope, interval, period] = feeds[s.dataset]
    requireArchive(
      s.venue === (m.source === 'synthetic' ? 'synthetic' : 'okx'),
      'source/venue mismatch',
    )
    requireArchive(
      s.from_ms < s.to_ms &&
        s.unit === unit &&
        s.scope === scope &&
        (s.interval === interval ||
          (s.dataset === 'settlement' && /^[1248]h$/.test(s.interval))),
      'incompatible series metadata: ' + s.series_id,
    )
    requireArchive(
      (s.time_semantics === 'event') === (period === 0),
      'time semantics mismatch',
    )
    if (scope === 'instId')
      requireArchive(
        s.inst_ids.length === 1 && s.inst_ids[0] === s.subject,
        'instrument mismatch',
      )
    for (const symbol of s.inst_ids) {
      const key = s.dataset + ':' + symbol
      requireArchive(
        (last.get(key) ?? 0) <= s.from_ms,
        'overlapping series: ' + key,
      )
      last.set(key, s.to_ms)
    }
  }
  return all
}
const qualityShape = shape({
  schema: choice('pq-quality/v1'),
  archive_id: text,
  as_of_ms: uint,
  clock_error_ms: uint,
  series: list(
    shape({
      series_id: text,
      expected: uint,
      complete: uint,
      on_time: uint,
      invalid: uint,
      revisions: uint,
      deadline_ms: uint,
      gaps: list(
        shape({
          ...range,
          reason: choice(
            'missing',
            'late',
            'withdrawn',
            'unavailable',
            'unverified',
            'disconnect',
            'expired',
          ),
        }),
        0,
      ),
    }),
  ),
})

export type ArchiveQuality = ReturnType<typeof qualityShape>

export function expectedPoints(s: ArchiveSeries, observed: number) {
  if (s.interval === 'event') return observed
  const period =
    s.dataset === 'settlement'
      ? Number(s.interval.slice(0, -1)) * 3600000
      : feeds[s.dataset][3]
  return (s.to_ms - s.from_ms) / period
}

export function parseQuality(
  value: unknown,
  m: ArchiveManifest,
  series: Map<string, ArchiveSeries>,
) {
  const q = qualityShape(value)
  requireArchive(
    q.archive_id === m.archive_id && q.series.length === series.size,
    'quality snapshot mismatch',
  )
  unique(q.series.map((s) => s.series_id))
  for (const row of q.series) {
    requireArchive(
      series.has(row.series_id) &&
        row.complete <= row.expected &&
        row.on_time <= row.expected,
      'invalid quality counters',
    )
    for (const gap of row.gaps)
      requireArchive(gap.from_ms < gap.to_ms, 'invalid gap')
  }
  return q
}

export const parseBarrier = shape({ published_ms: uint, visible_seq: seq })

const numeric = matches(/^-?(0|[1-9][0-9]*)(\.[0-9]+)?$/)
function decimal(value: unknown) {
  const n = numeric(value)
  requireArchive(Number.isFinite(Number(n)), 'non-finite decimal')
  return n
}
function quantity(value: unknown) {
  const n = decimal(value)
  requireArchive(Number(n) >= 0, 'negative quantity')
  return n
}
const price = {
  open: decimal,
  high: decimal,
  low: decimal,
  close: decimal,
  confirm: choice('1'),
}
const candle = shape({
  ...price,
  volume: quantity,
  volumeCcy: quantity,
  volumeQuote: quantity,
})
const oi = shape({ oi: quantity, oiCcy: quantity, oiUsd: quantity })
const ratio = shape({ ratio: quantity })
const payloads = {
  candle1m: candle,
  candle5m: candle,
  daily: candle,
  index5m: shape(price),
  oi5m: oi,
  dailyOi: oi,
  taker5m: shape({ sellVol: quantity, buyVol: quantity }),
  ratio5m: ratio,
  contractRatio5m: ratio,
  eliteRatio5m: ratio,
  settlement: shape({
    fundingRate: decimal,
    realizedRate: (v: unknown) => (v === null ? null : decimal(v)),
  }),
}
const factShape = shape({
  series_id: text,
  event_ms: uint,
  end_ms: uint,
  source_ms: uint,
  received_ms: uint,
  recorded_ms: uint,
  usable_ms: uint,
  subkey: (v: unknown) => (v === '' ? '' : text(v)),
  seq,
  origin: choice('live', 'bootstrap', 'repair', 'derived'),
  state: choice('final', 'withdrawn'),
  payload: (v: unknown) => v as Record<string, string | null> | null,
})

export type ArchiveFact = ReturnType<typeof factShape>

export function parseFact(
  value: unknown,
  series: Map<string, ArchiveSeries>,
  cutoff: bigint,
) {
  const f = factShape(value)
  const s = series.get(f.series_id)
  requireArchive(s, 'unknown series: ' + f.series_id)
  requireArchive(BigInt(f.seq) <= cutoff, 'revision exceeds cutoff')
  const period = feeds[s.dataset][3]
  requireArchive(
    f.event_ms >= s.from_ms &&
      f.event_ms < s.to_ms &&
      f.end_ms === f.event_ms + period,
    'invalid event range',
  )
  requireArchive(
    f.source_ms === (s.time_semantics === 'end' ? f.end_ms : f.event_ms),
    'wrong source timestamp',
  )
  requireArchive(
    f.received_ms >= f.end_ms &&
      f.recorded_ms >= f.received_ms &&
      f.usable_ms >= Math.max(f.end_ms, f.recorded_ms),
    'invalid availability',
  )
  if (period) {
    requireArchive(f.end_ms <= s.to_ms, 'truncated grid interval')
    const offset = s.dataset === 'dailyOi' ? 28_800_000 : 0
    requireArchive(
      (f.event_ms + offset) % period === 0 && !f.subkey,
      'invalid grid key',
    )
  }
  if (f.state === 'withdrawn')
    requireArchive(f.payload === null, 'withdrawal requires null payload')
  else {
    const p = payloads[s.dataset](f.payload)
    if ('open' in p) {
      const { open, high, low, close } = p
      requireArchive(
        +low > 0 &&
          +low <= Math.min(+open, +close) &&
          +high >= Math.max(+open, +close),
        'invalid OHLC',
      )
    }
  }
  return f
}
