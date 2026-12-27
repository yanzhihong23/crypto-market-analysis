import { Box, Stack, Typography, useTheme } from '@mui/material'
import type { ReactNode } from 'react'

import { useLocale } from '../i18n'
import type { DiagramId } from '../i18n/indicators'

/**
 * Schematic charts for the indicators page. Paths are hand-drawn, not live
 * series — the point is to show the geometry each tool is known for, in both
 * colour schemes and languages, without fetching a candle.
 */

type Palette = {
  grid: string
  price: string
  accent: string
  accent2: string
  muted: string
  up: string
  down: string
  fill: string
  label: string
}

type LegendItem = {
  label: string
  color: string
  dashed?: boolean
}

function useDiagramPalette(): Palette {
  const theme = useTheme()
  return {
    grid: theme.vars.palette.surface.border,
    price: theme.vars.palette.text.primary,
    accent: theme.vars.palette.primary.main,
    accent2: theme.vars.palette.secondary.main,
    muted: theme.vars.palette.text.secondary,
    up: theme.vars.palette.market.up,
    down: theme.vars.palette.market.down,
    fill: theme.vars.palette.surface.subtle,
    label: theme.vars.palette.text.secondary,
  }
}

function useTr() {
  const locale = useLocale()
  const zh = locale === 'zh'
  return (zhText: string, enText: string) => (zh ? zhText : enText)
}

function Frame({
  children,
  title,
  legend,
}: {
  children: ReactNode
  title?: string
  legend?: LegendItem[]
}) {
  const p = useDiagramPalette()
  return (
    <Box
      sx={{
        border: '1px solid',
        borderColor: 'surface.border',
        borderRadius: '12px',
        bgcolor: 'surface.subtle',
        overflow: 'hidden',
        maxWidth: 520,
      }}
    >
      {(title || legend?.length) && (
        <Stack
          direction="row"
          sx={{
            px: 1.5,
            py: 0.75,
            gap: 1,
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            borderBottom: '1px solid',
            borderColor: 'surface.border',
          }}
        >
          {title && (
            <Typography
              variant="caption"
              sx={{ color: 'text.secondary', fontWeight: 600 }}
            >
              {title}
            </Typography>
          )}
          {legend && legend.length > 0 && (
            <Stack
              direction="row"
              sx={{ gap: 1.25, flexWrap: 'wrap', alignItems: 'center' }}
            >
              {legend.map((item) => (
                <Stack
                  key={item.label}
                  direction="row"
                  sx={{ gap: 0.5, alignItems: 'center' }}
                >
                  <Box
                    component="span"
                    sx={{
                      width: 10,
                      height: 0,
                      borderTop: item.dashed
                        ? `2px dashed ${item.color}`
                        : `2px solid ${item.color}`,
                      display: 'inline-block',
                      flexShrink: 0,
                    }}
                  />
                  <Typography
                    component="span"
                    sx={{
                      fontSize: 11,
                      lineHeight: 1.2,
                      color: 'text.secondary',
                    }}
                  >
                    {item.label}
                  </Typography>
                </Stack>
              ))}
            </Stack>
          )}
        </Stack>
      )}
      <Box sx={{ px: 1, py: 1 }}>
        <svg
          viewBox="0 0 400 200"
          style={{ display: 'block', width: '100%', height: 'auto' }}
          role="img"
          aria-hidden={title ? undefined : true}
          aria-label={title}
        >
          <rect x="0" y="0" width="400" height="200" fill="transparent" />
          {[36, 78, 120, 162].map((y) => (
            <line
              key={y}
              x1="20"
              x2="380"
              y1={y}
              y2={y}
              stroke={p.grid}
              strokeWidth="1"
            />
          ))}
          <g strokeLinecap="round" strokeLinejoin="round">
            {children}
          </g>
        </svg>
      </Box>
    </Box>
  )
}

function Label({
  x,
  y,
  text,
  fill,
  anchor = 'start',
  size = 12,
}: {
  x: number | string
  y: number | string
  text: string
  fill: string
  anchor?: 'start' | 'middle' | 'end'
  size?: number
}) {
  return (
    <text
      x={x}
      y={y}
      fill={fill}
      fontSize={size}
      fontFamily="inherit"
      textAnchor={anchor}
    >
      {text}
    </text>
  )
}

function MaDiagram() {
  const p = useDiagramPalette()
  const tr = useTr()
  return (
    <Frame
      title="MA / EMA"
      legend={[
        { label: tr('价格', 'Price'), color: p.price },
        { label: tr('快均 EMA', 'Fast EMA'), color: p.accent2 },
        { label: tr('慢均 MA', 'Slow MA'), color: p.accent, dashed: true },
      ]}
    >
      {/* Slow MA */}
      <path
        d="M24 164 Q120 150, 210 124 T376 80"
        fill="none"
        stroke={p.accent}
        strokeWidth="2"
        strokeDasharray="5 4"
      />
      {/* Fast MA — passes cleanly through (236, 94) */}
      <path
        d="M24 156 Q110 132, 180 108 T236 94 T376 54"
        fill="none"
        stroke={p.accent2}
        strokeWidth="2"
      />
      {/* Price — pulls back exactly onto (236, 94) then resumes */}
      <path
        d="M24 152 L68 134 L102 140 L152 96 L192 66 L236 94 L290 48 L334 56 L376 32"
        fill="none"
        stroke={p.price}
        strokeWidth="2.3"
      />
      <circle cx="236" cy="94" r="4.5" fill={p.up} />
      <Label
        x="244"
        y="142"
        text={tr('回踩持稳', 'pullback hold')}
        fill={p.up}
      />
    </Frame>
  )
}

function MacdDiagram() {
  const p = useDiagramPalette()
  const tr = useTr()
  // Sampled (x, dif, dea) in MACD value units (positive = above zero line),
  // so Histogram = DIF - DEA is 100% mathematically consistent at every point.
  const samples = [
    { x: 32, dif: -26, dea: -16 },
    { x: 52, dif: -22, dea: -18 },
    { x: 72, dif: -14, dea: -16 },
    { x: 92, dif: -2, dea: -10 },
    { x: 112, dif: 12, dea: -2 },
    { x: 132, dif: 24, dea: 8 },
    { x: 152, dif: 26, dea: 16 },
    { x: 172, dif: 18, dea: 18 },
    { x: 192, dif: 4, dea: 13 },
    { x: 212, dif: -10, dea: 4 },
    { x: 232, dif: -18, dea: -6 },
    { x: 252, dif: -12, dea: -9 },
    { x: 272, dif: 4, dea: -4 },
    { x: 292, dif: 22, dea: 6 },
    { x: 312, dif: 40, dea: 18 },
    { x: 332, dif: 54, dea: 28 },
    { x: 352, dif: 60, dea: 36 },
  ]
  const zero = 122
  const toY = (v: number) => zero - v * 1.15
  const lineOf = (key: 'dif' | 'dea') =>
    samples
      .map((s, i) => `${i === 0 ? 'M' : 'L'}${s.x} ${toY(s[key]).toFixed(1)}`)
      .join(' ')

  return (
    <Frame
      title="MACD"
      legend={[
        { label: 'DIF', color: p.accent },
        { label: 'DEA', color: p.accent2, dashed: true },
        { label: tr('动能柱 (DIF−DEA)', 'Hist (DIF−DEA)'), color: p.up },
      ]}
    >
      <line
        x1="24"
        x2="376"
        y1={zero}
        y2={zero}
        stroke={p.muted}
        strokeWidth="1"
        strokeDasharray="3 3"
      />
      {samples.map((s) => {
        const diff = s.dif - s.dea
        const h = Math.abs(diff) * 1.45
        return (
          <rect
            key={s.x}
            x={s.x - 6}
            y={diff >= 0 ? zero - h : zero}
            width="12"
            height={Math.max(h, 1.5)}
            rx="1.5"
            fill={diff >= 0 ? p.up : p.down}
            opacity="0.72"
          />
        )
      })}
      <path d={lineOf('dif')} fill="none" stroke={p.accent} strokeWidth="2.2" />
      <path
        d={lineOf('dea')}
        fill="none"
        stroke={p.accent2}
        strokeWidth="2"
        strokeDasharray="4 3"
      />
      <Label x="378" y={zero - 5} text="0" fill={p.muted} anchor="end" />
      <Label
        x="326"
        y="36"
        text={tr('柱扩张', 'expanding')}
        fill={p.up}
        anchor="middle"
      />
    </Frame>
  )
}

function AdxDiagram() {
  const p = useDiagramPalette()
  const tr = useTr()
  return (
    <Frame
      title="ADX · +DI / −DI"
      legend={[
        { label: 'ADX', color: p.price },
        { label: '+DI', color: p.up },
        { label: '−DI', color: p.down },
      ]}
    >
      <line
        x1="24"
        x2="376"
        y1="104"
        y2="104"
        stroke={p.muted}
        strokeWidth="1"
        strokeDasharray="4 3"
      />
      {/* ADX rising above 25 */}
      <path
        d="M24 156 C78 154, 118 144, 158 112 S238 56, 302 42 S348 44, 376 50"
        fill="none"
        stroke={p.price}
        strokeWidth="2.4"
      />
      {/* +DI */}
      <path
        d="M24 128 C84 108, 134 86, 198 72 S298 74, 376 86"
        fill="none"
        stroke={p.up}
        strokeWidth="2"
      />
      {/* −DI */}
      <path
        d="M24 92 C78 104, 130 128, 194 140 S284 136, 376 122"
        fill="none"
        stroke={p.down}
        strokeWidth="2"
      />
      <circle cx="168" cy="104" r="4" fill={p.accent} />
      <Label x="378" y="99" text="25" fill={p.muted} anchor="end" />
      <Label
        x="248"
        y="34"
        text={tr('趋势增强', 'trend strengthening')}
        fill={p.price}
      />
    </Frame>
  )
}

function RsiDiagram() {
  const p = useDiagramPalette()
  const tr = useTr()
  return (
    <Frame
      title="RSI"
      legend={[
        { label: 'RSI', color: p.accent },
        { label: tr('超买 70', 'OB 70'), color: p.down, dashed: true },
        { label: tr('超卖 30', 'OS 30'), color: p.up, dashed: true },
      ]}
    >
      <rect
        x="24"
        y="24"
        width="332"
        height="40"
        fill={p.down}
        opacity="0.09"
      />
      <rect x="24" y="136" width="332" height="40" fill={p.up} opacity="0.09" />
      <line
        x1="24"
        x2="356"
        y1="64"
        y2="64"
        stroke={p.down}
        strokeWidth="1"
        strokeDasharray="4 3"
        opacity="0.7"
      />
      <line
        x1="24"
        x2="356"
        y1="100"
        y2="100"
        stroke={p.muted}
        strokeWidth="1"
        strokeDasharray="2 3"
      />
      <line
        x1="24"
        x2="356"
        y1="136"
        y2="136"
        stroke={p.up}
        strokeWidth="1"
        strokeDasharray="4 3"
        opacity="0.7"
      />
      <path
        d="M24 112 C56 106, 86 62, 118 48 S166 50, 198 92 S246 146, 282 154 S326 118, 356 84"
        fill="none"
        stroke={p.accent}
        strokeWidth="2.3"
      />
      <circle cx="308" cy="136" r="4" fill={p.up} />
      <Label x="380" y="68" text="70" fill={p.down} anchor="end" size={11} />
      <Label x="380" y="104" text="50" fill={p.muted} anchor="end" size={11} />
      <Label x="380" y="140" text="30" fill={p.up} anchor="end" size={11} />
      <Label
        x="294"
        y="174"
        text={tr('离开超卖区', 'exit oversold')}
        fill={p.up}
        anchor="middle"
        size={11}
      />
    </Frame>
  )
}

function StochasticDiagram() {
  const p = useDiagramPalette()
  const tr = useTr()
  return (
    <Frame
      title="Stochastic %K / %D"
      legend={[
        { label: '%K', color: p.accent },
        { label: '%D', color: p.accent2, dashed: true },
      ]}
    >
      <rect
        x="24"
        y="24"
        width="332"
        height="36"
        fill={p.down}
        opacity="0.09"
      />
      <rect x="24" y="140" width="332" height="36" fill={p.up} opacity="0.09" />
      <line
        x1="24"
        x2="356"
        y1="60"
        y2="60"
        stroke={p.down}
        strokeWidth="1"
        strokeDasharray="4 3"
        opacity="0.65"
      />
      <line
        x1="24"
        x2="356"
        y1="140"
        y2="140"
        stroke={p.up}
        strokeWidth="1"
        strokeDasharray="4 3"
        opacity="0.65"
      />
      <path
        d="M24 122 L62 146 L102 162 L144 148 L188 86 L236 42 L280 56 L320 96 L356 72"
        fill="none"
        stroke={p.accent}
        strokeWidth="2.3"
      />
      <path
        d="M24 116 L68 136 L114 154 L144 148 L198 102 L248 56 L292 64 L330 88 L356 80"
        fill="none"
        stroke={p.accent2}
        strokeWidth="2"
        strokeDasharray="4 3"
      />
      <circle cx="144" cy="148" r="4.5" fill={p.up} />
      <Label x="380" y="64" text="80" fill={p.down} anchor="end" size={11} />
      <Label x="380" y="144" text="20" fill={p.up} anchor="end" size={11} />
      <Label
        x="154"
        y="170"
        text={tr('超卖金叉', 'oversold cross')}
        fill={p.up}
        size={11}
      />
    </Frame>
  )
}

function BollingerDiagram() {
  const p = useDiagramPalette()
  const tr = useTr()
  return (
    <Frame
      title={tr('布林带', 'Bollinger Bands')}
      legend={[
        { label: tr('上下轨', 'Bands'), color: p.accent },
        { label: tr('中轨', 'Mid'), color: p.muted, dashed: true },
        { label: tr('价格', 'Price'), color: p.accent2 },
      ]}
    >
      <path
        d="M24 68 C84 74, 126 88, 166 102 S238 84, 280 48 S338 30, 376 36
           L376 132 C338 144, 298 158, 258 152 S180 128, 140 116 S68 104, 24 112 Z"
        fill={p.accent}
        opacity="0.12"
      />
      <path
        d="M24 68 C84 74, 126 88, 166 102 S238 84, 280 48 S338 30, 376 36"
        fill="none"
        stroke={p.accent}
        strokeWidth="1.6"
      />
      <path
        d="M24 90 C84 96, 134 106, 184 110 S276 94, 330 82 S360 80, 376 84"
        fill="none"
        stroke={p.muted}
        strokeWidth="1.4"
        strokeDasharray="4 3"
      />
      <path
        d="M24 112 C68 104, 118 108, 158 120 S228 148, 278 152 S338 144, 376 132"
        fill="none"
        stroke={p.accent}
        strokeWidth="1.6"
      />
      <path
        d="M24 94 C68 86, 110 100, 150 108 S210 84, 252 56 S320 36, 376 42"
        fill="none"
        stroke={p.accent2}
        strokeWidth="2.3"
      />
      <Label
        x="166"
        y="174"
        text={tr('收口挤压 → 扩张突破', 'squeeze → expansion')}
        fill={p.muted}
        anchor="middle"
      />
    </Frame>
  )
}

function AtrDiagram() {
  const p = useDiagramPalette()
  const tr = useTr()
  return (
    <Frame
      title="ATR"
      legend={[
        { label: tr('价格', 'Price'), color: p.price },
        { label: 'ATR', color: p.accent },
        { label: '≈ k·ATR', color: p.accent2 },
      ]}
    >
      {/* Upper price pane (y: 22..96) */}
      <path
        d="M24 66 L58 60 L92 74 L126 56 L162 46 L196 74 L236 32 L274 78 L314 34 L348 64 L376 40"
        fill="none"
        stroke={p.price}
        strokeWidth="2.1"
      />
      {/* Stop width brace cleanly inside upper pane */}
      <line
        x1="314"
        x2="314"
        y1="36"
        y2="76"
        stroke={p.accent2}
        strokeWidth="1.8"
      />
      <line
        x1="308"
        x2="320"
        y1="36"
        y2="36"
        stroke={p.accent2}
        strokeWidth="1.5"
      />
      <line
        x1="308"
        x2="320"
        y1="76"
        y2="76"
        stroke={p.accent2}
        strokeWidth="1.5"
      />
      <Label x="326" y="60" text="k·ATR" fill={p.accent2} size={11} />

      {/* Clean pane separator */}
      <line
        x1="20"
        x2="380"
        y1="106"
        y2="106"
        stroke={p.grid}
        strokeWidth="1.4"
      />

      {/* Lower ATR pane strictly confined to y: 120..180 */}
      <path
        d="M24 172 C76 170, 118 166, 158 160 S226 142, 272 130 S334 126, 376 122"
        fill="none"
        stroke={p.accent}
        strokeWidth="2.3"
      />
      <Label
        x="24"
        y="124"
        text={tr(
          '波动放大 → ATR 上升（止损加宽、仓位缩小）',
          'ATR rises with volatility',
        )}
        fill={p.accent}
        size={11}
      />
    </Frame>
  )
}

function VolumeDiagram() {
  const p = useDiagramPalette()
  const tr = useTr()
  // Every bar's direction, height, and cumulative OBV are derived from the same
  // price series: high-volume green breakouts, low-volume red pullbacks.
  const steps: { x: number; y: number; vol: number }[] = [
    { x: 34, y: 80, vol: 18 },
    { x: 58, y: 74, vol: 24 },
    { x: 82, y: 78, vol: 14 },
    { x: 106, y: 84, vol: 12 },
    { x: 130, y: 68, vol: 38 },
    { x: 154, y: 54, vol: 46 },
    { x: 178, y: 60, vol: 16 },
    { x: 202, y: 66, vol: 13 },
    { x: 226, y: 56, vol: 34 },
    { x: 250, y: 42, vol: 52 },
    { x: 274, y: 48, vol: 16 },
    { x: 298, y: 52, vol: 14 },
    { x: 322, y: 38, vol: 48 },
    { x: 346, y: 30, vol: 40 },
    { x: 370, y: 34, vol: 15 },
  ]
  const pricePath = steps
    .map((s, i) => `${i === 0 ? 'M' : 'L'}${s.x} ${s.y}`)
    .join(' ')

  let acc = 0
  const obvRaw = steps.map((s, i) => {
    const up = i === 0 ? true : s.y < steps[i - 1].y
    acc += up ? s.vol : -s.vol
    return { x: s.x, v: acc, up }
  })
  const minObv = Math.min(...obvRaw.map((o) => o.v))
  const maxObv = Math.max(...obvRaw.map((o) => o.v))
  const obvPath = obvRaw
    .map((o, i) => {
      const t = (o.v - minObv) / Math.max(maxObv - minObv, 1)
      const y = 172 - t * 56
      return `${i === 0 ? 'M' : 'L'}${o.x} ${y.toFixed(1)}`
    })
    .join(' ')

  return (
    <Frame
      title={tr('成交量 · OBV', 'Volume · OBV')}
      legend={[
        { label: tr('价格', 'Price'), color: p.price },
        { label: 'OBV', color: p.accent, dashed: true },
        { label: tr('放量涨 / 缩量调', 'Up vol / quiet dip'), color: p.up },
      ]}
    >
      <path d={pricePath} fill="none" stroke={p.price} strokeWidth="2.2" />
      <line
        x1="20"
        x2="380"
        y1="102"
        y2="102"
        stroke={p.grid}
        strokeWidth="1.2"
      />
      {steps.map((s, i) => {
        const up = obvRaw[i].up
        return (
          <rect
            key={s.x}
            x={s.x - 7}
            y={184 - s.vol}
            width="14"
            height={s.vol}
            rx="1.5"
            fill={up ? p.up : p.down}
            opacity={up ? 0.78 : 0.62}
          />
        )
      })}
      <path
        d={obvPath}
        fill="none"
        stroke={p.accent}
        strokeWidth="2"
        strokeDasharray="4 3"
      />
    </Frame>
  )
}

function VwapDiagram() {
  const p = useDiagramPalette()
  const tr = useTr()
  return (
    <Frame
      title="VWAP"
      legend={[
        { label: tr('价格', 'Price'), color: p.price },
        { label: 'VWAP', color: p.accent },
        { label: tr('±σ 带', '±σ band'), color: p.accent, dashed: true },
      ]}
    >
      <path
        d="M24 118 C100 112, 180 100, 260 94 S334 90, 376 86"
        fill="none"
        stroke={p.accent}
        strokeWidth="2"
      />
      <path
        d="M24 98 C100 92, 180 80, 260 74 S334 70, 376 66"
        fill="none"
        stroke={p.accent}
        strokeWidth="1.1"
        strokeDasharray="3 3"
        opacity="0.55"
      />
      <path
        d="M24 138 C100 132, 180 120, 260 114 S334 110, 376 106"
        fill="none"
        stroke={p.accent}
        strokeWidth="1.1"
        strokeDasharray="3 3"
        opacity="0.55"
      />
      <path
        d="M24 128 L68 96 L112 66 L158 50 L204 62 L248 95 L298 62 L342 54 L376 38"
        fill="none"
        stroke={p.price}
        strokeWidth="2.3"
      />
      <circle cx="248" cy="95" r="4.5" fill={p.up} />
      <Label
        x="248"
        y="138"
        text={tr('回踩 VWAP 持稳', 'retest hold')}
        fill={p.up}
        anchor="middle"
      />
    </Frame>
  )
}

function VolumeProfileDiagram() {
  const p = useDiagramPalette()
  const tr = useTr()
  const rows: { y: number; w: number; poc?: boolean; lvn?: boolean }[] = [
    { y: 26, w: 34 },
    { y: 40, w: 58 },
    { y: 54, w: 22, lvn: true },
    { y: 68, w: 20, lvn: true },
    { y: 82, w: 74 },
    { y: 96, w: 102 },
    { y: 110, w: 128, poc: true },
    { y: 124, w: 106 },
    { y: 138, w: 80 },
    { y: 152, w: 46 },
    { y: 166, w: 30 },
  ]
  return (
    <Frame
      title={tr('成交量分布（VPVR）', 'Volume Profile (VPVR)')}
      legend={[
        { label: 'POC', color: p.accent },
        { label: 'VAH / VAL', color: p.muted, dashed: true },
        { label: tr('LVN 真空', 'LVN gap'), color: p.accent2 },
      ]}
    >
      <rect
        x="24"
        y="80"
        width="356"
        height="70"
        fill={p.accent}
        opacity="0.08"
      />
      <line
        x1="24"
        x2="380"
        y1="80"
        y2="80"
        stroke={p.muted}
        strokeWidth="1"
        strokeDasharray="4 3"
      />
      <line
        x1="24"
        x2="380"
        y1="150"
        y2="150"
        stroke={p.muted}
        strokeWidth="1"
        strokeDasharray="4 3"
      />
      <line
        x1="24"
        x2="380"
        y1="115"
        y2="115"
        stroke={p.accent}
        strokeWidth="1.5"
        strokeDasharray="5 3"
      />
      {rows.map((r) => (
        <rect
          key={r.y}
          x={380 - r.w}
          y={r.y}
          width={r.w}
          height="10"
          rx="1.5"
          fill={r.poc ? p.accent : r.lvn ? p.accent2 : p.muted}
          opacity={r.poc ? 0.9 : r.lvn ? 0.5 : 0.32}
        />
      ))}
      <path
        d="M28 148 L68 130 L106 146 L146 115 L182 128 L210 84 L236 52 L272 40"
        fill="none"
        stroke={p.price}
        strokeWidth="2.3"
      />
      <circle cx="146" cy="115" r="4.5" fill={p.up} />
      <Label x="28" y="110" text="POC" fill={p.accent} size={11} />
      <Label x="28" y="75" text="VAH" fill={p.muted} size={11} />
      <Label x="28" y="164" text="VAL" fill={p.muted} size={11} />
      <Label
        x="246"
        y="66"
        text={tr('LVN 加速', 'LVN fast')}
        fill={p.accent2}
        size={11}
      />
    </Frame>
  )
}

function CvdDiagram() {
  const p = useDiagramPalette()
  const tr = useTr()
  return (
    <Frame
      title={tr('CVD（累计主动买卖差）', 'CVD (Cumulative Volume Delta)')}
      legend={[
        { label: tr('价格新高', 'Price HH'), color: p.price },
        { label: tr('CVD 走低（吸收）', 'CVD LH (absorption)'), color: p.down },
      ]}
    >
      {/* Upper pane: price higher high */}
      <path
        d="M28 92 L82 68 L126 82 L188 44 L242 64 L300 32 L366 78"
        fill="none"
        stroke={p.price}
        strokeWidth="2.3"
      />
      <line
        x1="188"
        x2="300"
        y1="44"
        y2="32"
        stroke={p.up}
        strokeWidth="1.3"
        strokeDasharray="4 3"
      />
      <circle cx="188" cy="44" r="3.5" fill={p.price} />
      <circle cx="300" cy="32" r="4" fill={p.down} />
      <Label
        x="28"
        y="28"
        text={tr('价格 HH', 'Price HH')}
        fill={p.price}
        size={11}
      />

      {/* Pane separator */}
      <line
        x1="20"
        x2="380"
        y1="106"
        y2="106"
        stroke={p.grid}
        strokeWidth="1.4"
      />

      {/* Lower pane: CVD lower high */}
      <path
        d="M28 172 L82 148 L126 162 L188 122 L242 152 L300 138 L366 180"
        fill="none"
        stroke={p.accent}
        strokeWidth="2.2"
      />
      <line
        x1="188"
        x2="300"
        y1="122"
        y2="138"
        stroke={p.down}
        strokeWidth="1.3"
        strokeDasharray="4 3"
      />
      <circle cx="188" cy="122" r="3.5" fill={p.accent} />
      <circle cx="300" cy="138" r="4" fill={p.down} />
      <Label
        x="28"
        y="124"
        text={tr('CVD LH · 买盘被吸收', 'CVD LH · absorbed')}
        fill={p.down}
        size={11}
      />
    </Frame>
  )
}

function FibonacciDiagram() {
  const p = useDiagramPalette()
  const tr = useTr()
  const levels: { y: number; r: string }[] = [
    { y: 30, r: '0%' },
    { y: 56, r: '23.6%' },
    { y: 84, r: '38.2%' },
    { y: 106, r: '50%' },
    { y: 128, r: '61.8%' },
    { y: 170, r: '100%' },
  ]
  return (
    <Frame
      title={tr('斐波那契回撤', 'Fibonacci retracement')}
      legend={[
        { label: tr('价格', 'Price'), color: p.price },
        { label: '50% / 61.8%', color: p.accent, dashed: true },
      ]}
    >
      {levels.map((lv) => (
        <g key={lv.r}>
          <line
            x1="24"
            x2="340"
            y1={lv.y}
            y2={lv.y}
            stroke={lv.r === '61.8%' || lv.r === '50%' ? p.accent : p.grid}
            strokeWidth={lv.r === '61.8%' || lv.r === '50%' ? 1.5 : 1}
            strokeDasharray={
              lv.r === '0%' || lv.r === '100%' ? undefined : '3 3'
            }
          />
          <Label
            x="380"
            y={lv.y + 4}
            text={lv.r}
            fill={lv.r === '61.8%' || lv.r === '50%' ? p.accent : p.muted}
            anchor="end"
            size={11}
          />
        </g>
      ))}
      <path
        d="M36 170 L108 98 L168 32 L212 46 L258 98 L296 128 L336 92"
        fill="none"
        stroke={p.price}
        strokeWidth="2.3"
      />
      <circle cx="296" cy="128" r="4.5" fill={p.up} />
      <Label
        x="236"
        y="148"
        text={tr('黄金回撤带', 'retrace zone')}
        fill={p.up}
        size={11}
      />
    </Frame>
  )
}

function DivergenceDiagram() {
  const p = useDiagramPalette()
  const tr = useTr()
  return (
    <Frame
      title={tr('顶背离示意', 'Bearish divergence')}
      legend={[
        { label: tr('价格 HH', 'Price HH'), color: p.price },
        { label: tr('指标 LH', 'Oscillator LH'), color: p.accent },
      ]}
    >
      {/* Clear two-peak price swing */}
      <path
        d="M28 92 L78 66 L124 78 L178 44 L232 68 L296 30 L368 78"
        fill="none"
        stroke={p.price}
        strokeWidth="2.3"
      />
      <line
        x1="178"
        x2="296"
        y1="44"
        y2="30"
        stroke={p.up}
        strokeWidth="1.3"
        strokeDasharray="4 3"
      />
      <circle cx="178" cy="44" r="3.8" fill={p.price} />
      <circle cx="296" cy="30" r="4" fill={p.down} />
      <Label
        x="28"
        y="28"
        text={tr('价格创新高 (HH)', 'Price HH')}
        fill={p.price}
        size={11}
      />

      {/* Pane separator */}
      <line
        x1="20"
        x2="380"
        y1="106"
        y2="106"
        stroke={p.grid}
        strokeWidth="1.4"
      />

      {/* Clear two-peak oscillator swing (LH) */}
      <path
        d="M28 172 L78 152 L124 162 L178 122 L232 156 L296 140 L368 178"
        fill="none"
        stroke={p.accent}
        strokeWidth="2.2"
      />
      <line
        x1="178"
        x2="296"
        y1="122"
        y2="140"
        stroke={p.down}
        strokeWidth="1.3"
        strokeDasharray="4 3"
      />
      <circle cx="178" cy="122" r="3.8" fill={p.accent} />
      <circle cx="296" cy="140" r="4" fill={p.down} />
      <Label
        x="28"
        y="124"
        text={tr('振荡指标更低高点 (LH)', 'Oscillator LH')}
        fill={p.accent}
        size={11}
      />
      <Label
        x="376"
        y="98"
        text={tr('警示：等结构破位', 'warn · wait structure')}
        fill={p.muted}
        anchor="end"
        size={11}
      />
    </Frame>
  )
}

function PairFrame({
  title,
  okLabel,
  badLabel,
  ok,
  bad,
}: {
  title: string
  okLabel: string
  badLabel: string
  ok: ReactNode
  bad: ReactNode
}) {
  const p = useDiagramPalette()
  return (
    <Box
      sx={{
        border: '1px solid',
        borderColor: 'surface.border',
        borderRadius: '12px',
        bgcolor: 'surface.subtle',
        overflow: 'hidden',
        maxWidth: 520,
      }}
    >
      <Box
        sx={{
          px: 1.5,
          py: 0.75,
          borderBottom: '1px solid',
          borderColor: 'surface.border',
          typography: 'caption',
          color: 'text.secondary',
          fontWeight: 600,
        }}
      >
        {title}
      </Box>
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: '1fr 1fr',
          gap: 0,
        }}
      >
        <Box sx={{ borderRight: '1px solid', borderColor: 'surface.border' }}>
          <Box
            sx={{
              px: 1.25,
              pt: 1,
              typography: 'caption',
              fontWeight: 600,
              color: 'market.up',
            }}
          >
            {okLabel}
          </Box>
          <Box sx={{ px: 0.5, pb: 1 }}>
            <svg
              viewBox="0 0 200 140"
              style={{ display: 'block', width: '100%', height: 'auto' }}
              aria-hidden
            >
              <rect width="200" height="140" fill="transparent" />
              {[36, 68, 100].map((y) => (
                <line
                  key={y}
                  x1="12"
                  x2="188"
                  y1={y}
                  y2={y}
                  stroke={p.grid}
                  strokeWidth="1"
                />
              ))}
              <g strokeLinecap="round" strokeLinejoin="round">
                {ok}
              </g>
            </svg>
          </Box>
        </Box>
        <Box>
          <Box
            sx={{
              px: 1.25,
              pt: 1,
              typography: 'caption',
              fontWeight: 600,
              color: 'market.down',
            }}
          >
            {badLabel}
          </Box>
          <Box sx={{ px: 0.5, pb: 1 }}>
            <svg
              viewBox="0 0 200 140"
              style={{ display: 'block', width: '100%', height: 'auto' }}
              aria-hidden
            >
              <rect width="200" height="140" fill="transparent" />
              {[36, 68, 100].map((y) => (
                <line
                  key={y}
                  x1="12"
                  x2="188"
                  y1={y}
                  y2={y}
                  stroke={p.grid}
                  strokeWidth="1"
                />
              ))}
              <g strokeLinecap="round" strokeLinejoin="round">
                {bad}
              </g>
            </svg>
          </Box>
        </Box>
      </Box>
    </Box>
  )
}

function MaPairDiagram({
  okLabel,
  badLabel,
}: {
  okLabel: string
  badLabel: string
}) {
  const p = useDiagramPalette()
  const tr = useTr()
  return (
    <PairFrame
      title={tr('均线读法对比', 'MA read')}
      okLabel={okLabel}
      badLabel={badLabel}
      ok={
        <>
          <path
            d="M16 106 Q70 90, 118 70 T188 46"
            fill="none"
            stroke={p.accent}
            strokeWidth="1.6"
            strokeDasharray="4 3"
          />
          <path
            d="M16 100 L56 76 L86 52 L118 70 L156 38 L188 26"
            fill="none"
            stroke={p.price}
            strokeWidth="2.2"
          />
          <circle cx="118" cy="70" r="4" fill={p.up} />
          <Label
            x="100"
            y="124"
            text={tr('回踩均线持稳', 'pullback holds MA')}
            fill={p.muted}
            anchor="middle"
            size={11}
          />
        </>
      }
      bad={
        <>
          <path
            d="M16 70 Q64 62, 102 72 T188 68"
            fill="none"
            stroke={p.accent}
            strokeWidth="1.6"
            strokeDasharray="4 3"
          />
          <path
            d="M16 74 L44 46 L68 92 L96 48 L124 94 L154 46 L188 86"
            fill="none"
            stroke={p.price}
            strokeWidth="2.2"
          />
          <circle cx="44" cy="46" r="3.5" fill={p.down} />
          <circle cx="96" cy="48" r="3.5" fill={p.down} />
          <circle cx="154" cy="46" r="3.5" fill={p.down} />
          <Label
            x="100"
            y="124"
            text={tr('震荡反复打脸', 'whipsaw crosses')}
            fill={p.muted}
            anchor="middle"
            size={11}
          />
        </>
      }
    />
  )
}

function RsiPairDiagram({
  okLabel,
  badLabel,
}: {
  okLabel: string
  badLabel: string
}) {
  const p = useDiagramPalette()
  const tr = useTr()
  return (
    <PairFrame
      title={tr('RSI 读法对比', 'RSI read')}
      okLabel={okLabel}
      badLabel={badLabel}
      ok={
        <>
          {/* 50 midline at y=74; RSI dips into 40-50 band (y=78) and turns up */}
          <line
            x1="12"
            x2="188"
            y1="74"
            y2="74"
            stroke={p.muted}
            strokeWidth="1"
            strokeDasharray="3 3"
          />
          <rect
            x="12"
            y="66"
            width="176"
            height="18"
            fill={p.up}
            opacity="0.09"
          />
          <path
            d="M16 48 L56 38 L100 76 L142 46 L188 34"
            fill="none"
            stroke={p.accent}
            strokeWidth="2.2"
          />
          <circle cx="100" cy="76" r="4" fill={p.up} />
          <Label
            x="184"
            y="70"
            text="50"
            fill={p.muted}
            anchor="end"
            size={10}
          />
          <Label
            x="100"
            y="124"
            text={tr('40–50 中轴抬头', 'turn near 40–50')}
            fill={p.muted}
            anchor="middle"
            size={11}
          />
        </>
      }
      bad={
        <>
          <rect
            x="12"
            y="22"
            width="176"
            height="28"
            fill={p.down}
            opacity="0.12"
          />
          <line
            x1="12"
            x2="188"
            y1="50"
            y2="50"
            stroke={p.down}
            strokeWidth="1"
            strokeDasharray="3 3"
            opacity="0.6"
          />
          <path
            d="M16 94 C44 74, 62 42, 86 34 S130 30, 160 28 S178 30, 188 32"
            fill="none"
            stroke={p.accent}
            strokeWidth="2.2"
          />
          <circle cx="86" cy="34" r="4" fill={p.down} />
          <circle cx="136" cy="30" r="3.5" fill={p.down} />
          <Label
            x="184"
            y="46"
            text="70"
            fill={p.down}
            anchor="end"
            size={10}
          />
          <Label
            x="100"
            y="124"
            text={tr('趋势钝化硬摸顶', 'fade OB in trend')}
            fill={p.muted}
            anchor="middle"
            size={11}
          />
        </>
      }
    />
  )
}

function BollingerPairDiagram({
  okLabel,
  badLabel,
}: {
  okLabel: string
  badLabel: string
}) {
  const p = useDiagramPalette()
  const tr = useTr()
  return (
    <PairFrame
      title={tr('布林带读法对比', 'Bollinger read')}
      okLabel={okLabel}
      badLabel={badLabel}
      ok={
        <>
          <path
            d="M16 74 L74 58 L134 40 L188 26"
            fill="none"
            stroke={p.accent}
            strokeWidth="1.2"
          />
          <path
            d="M16 98 L74 84 L134 68 L188 56"
            fill="none"
            stroke={p.muted}
            strokeWidth="1"
            strokeDasharray="3 3"
          />
          {/* Walks upper band, pulls back to mid, resumes */}
          <path
            d="M16 84 L58 64 L92 54 L118 72 L156 38 L188 24"
            fill="none"
            stroke={p.price}
            strokeWidth="2.2"
          />
          <circle cx="118" cy="72" r="4" fill={p.up} />
          <Label
            x="100"
            y="124"
            text={tr('沿轨回踩中轨', 'ride band / mid hold')}
            fill={p.muted}
            anchor="middle"
            size={11}
          />
        </>
      }
      bad={
        <>
          <path
            d="M16 76 L74 60 L134 42 L188 26"
            fill="none"
            stroke={p.accent}
            strokeWidth="1.2"
          />
          <path
            d="M16 100 L74 86 L134 70 L188 58"
            fill="none"
            stroke={p.muted}
            strokeWidth="1"
            strokeDasharray="3 3"
          />
          {/* Price touches upper band, trader shorts (red dots), price keeps ripping higher */}
          <path
            d="M16 86 L62 66 L94 52 L134 40 L188 20"
            fill="none"
            stroke={p.price}
            strokeWidth="2.2"
          />
          <circle cx="94" cy="52" r="4" fill={p.down} />
          <circle cx="134" cy="40" r="4" fill={p.down} />
          <Label
            x="100"
            y="124"
            text={tr('碰上轨做空被碾', 'shorting upper band')}
            fill={p.muted}
            anchor="middle"
            size={11}
          />
        </>
      }
    />
  )
}

const SINGLE_DIAGRAMS: Record<
  Exclude<DiagramId, 'divergence' | 'ma-pair' | 'rsi-pair' | 'bollinger-pair'>,
  () => ReactNode
> = {
  ma: MaDiagram,
  macd: MacdDiagram,
  adx: AdxDiagram,
  rsi: RsiDiagram,
  stochastic: StochasticDiagram,
  bollinger: BollingerDiagram,
  atr: AtrDiagram,
  volume: VolumeDiagram,
  vwap: VwapDiagram,
  'volume-profile': VolumeProfileDiagram,
  cvd: CvdDiagram,
  fibonacci: FibonacciDiagram,
}

export default function IndicatorDiagram({
  id,
  okLabel = 'OK',
  badLabel = 'Bad',
}: {
  id: DiagramId
  okLabel?: string
  badLabel?: string
}) {
  if (id === 'divergence') return <DivergenceDiagram />
  if (id === 'ma-pair')
    return <MaPairDiagram okLabel={okLabel} badLabel={badLabel} />
  if (id === 'rsi-pair')
    return <RsiPairDiagram okLabel={okLabel} badLabel={badLabel} />
  if (id === 'bollinger-pair')
    return <BollingerPairDiagram okLabel={okLabel} badLabel={badLabel} />
  const Diagram = SINGLE_DIAGRAMS[id]
  return <Diagram />
}
