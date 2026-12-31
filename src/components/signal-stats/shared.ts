export const horizonLabel = {
  m5: '5m',
  m15: '15m',
  h1: '1h',
  h4: '4h',
} as const

export const signalStatsCardSx = {
  p: 2,
  borderRadius: '14px',
  border: '1px solid',
  borderColor: 'surface.border',
  backgroundColor: 'background.paper',
  backgroundImage: 'none',
  boxShadow: 'none',
} as const

export const fmtPct = (value: number | null | undefined, signed = false) => {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return '-'
  }
  if (value !== 0 && Math.abs(value) < 0.005)
    return value < 0 ? '−<0.005%' : '+<0.005%'
  return `${signed && value > 0 ? '+' : ''}${value.toFixed(2)}%`
}

export const fmtRatio = (value: number | null | undefined) =>
  value === null || value === undefined || !Number.isFinite(value)
    ? '-'
    : `${value.toFixed(2)}×`

export const LOW_CONFIDENCE_SAMPLES = 5
