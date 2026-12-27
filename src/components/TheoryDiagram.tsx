import { Box, Stack, Typography, useTheme } from '@mui/material'
import type { ReactNode } from 'react'

import { useLocale } from '../i18n'
import type { TheoryDiagramId } from '../i18n/theories'

/**
 * Schematic charts for the theories page. Paths are hand-drawn, not live
 * series — each id is one teaching figure, paired with a section in the copy
 * and localized to match the active language.
 */

type Palette = {
  grid: string
  price: string
  accent: string
  accent2: string
  muted: string
  up: string
  down: string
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
  tall,
  height,
}: {
  children: ReactNode
  title?: string
  legend?: LegendItem[]
  tall?: boolean
  /** Override viewBox height when a figure needs more vertical room. */
  height?: number
}) {
  const p = useDiagramPalette()
  const h = height ?? (tall ? 240 : 200)
  return (
    <Box
      sx={{
        border: '1px solid',
        borderColor: 'surface.border',
        borderRadius: '12px',
        bgcolor: 'surface.subtle',
        overflow: 'hidden',
        maxWidth: height && height >= 260 ? 640 : 560,
        width: '100%',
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
          viewBox={`0 0 400 ${h}`}
          style={{ display: 'block', width: '100%', height: 'auto' }}
          role="img"
          aria-hidden={title ? undefined : true}
          aria-label={title}
        >
          <rect x="0" y="0" width="400" height={h} fill="transparent" />
          {[
            36,
            78,
            120,
            162,
            ...(h >= 240 ? [204] : []),
            ...(h >= 280 ? [246] : []),
          ].map((y) => (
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
  size = 11.5,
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

function Dot({ cx, cy, fill }: { cx: number; cy: number; fill: string }) {
  return <circle cx={cx} cy={cy} r="4" fill={fill} />
}

/* ─── Dow ─── */

function DowDegrees() {
  const p = useDiagramPalette()
  const tr = useTr()
  return (
    <Frame
      title={tr('道氏 · 三级趋势', 'Dow · three degrees')}
      legend={[
        { label: tr('主趋势', 'Primary'), color: p.up },
        { label: tr('次级回撤', 'Secondary'), color: p.price },
        { label: tr('日常噪声', 'Daily'), color: p.muted },
      ]}
      tall
    >
      <path
        d="M28 196 C80 184, 122 156, 164 134 S244 82, 304 60 S356 40, 376 34"
        fill="none"
        stroke={p.up}
        strokeWidth="2.6"
      />
      <path
        d="M36 190 L68 154 L98 170 L138 122 L168 144 L210 92 L246 114 L290 66 L326 86 L372 38"
        fill="none"
        stroke={p.price}
        strokeWidth="2"
      />
      <path
        d="M168 144 L176 134 L184 142 L192 128 L200 136 L210 92"
        fill="none"
        stroke={p.muted}
        strokeWidth="1.3"
      />
      <Label
        x="174"
        y="164"
        text={tr('日常抖动', 'daily noise')}
        fill={p.muted}
        size={11}
      />
      <Label
        x="24"
        y="226"
        text={tr(
          '只交易认领的级别，不被小毛刺打乱偏见',
          'Trade the degree you claim — ignore inner wiggles',
        )}
        fill={p.muted}
        size={11}
      />
    </Frame>
  )
}

function DowPhases() {
  const p = useDiagramPalette()
  const tr = useTr()
  return (
    <Frame
      title={tr('道氏 · 主升三阶段', 'Dow · bull phases')}
      legend={[
        { label: tr('1 吸筹', '1 Accum.'), color: p.accent },
        { label: tr('2 公众', '2 Public'), color: p.up },
        { label: tr('3 派发', '3 Distrib.'), color: p.down },
      ]}
    >
      <rect
        x="24"
        y="124"
        width="104"
        height="48"
        fill={p.accent}
        opacity="0.1"
      />
      <rect x="128" y="64" width="120" height="86" fill={p.up} opacity="0.08" />
      <rect
        x="248"
        y="28"
        width="128"
        height="62"
        fill={p.down}
        opacity="0.09"
      />
      <path
        d="M24 156 C58 152, 90 148, 122 142 S162 126, 192 94 S240 48, 280 38 S332 34, 376 68"
        fill="none"
        stroke={p.price}
        strokeWidth="2.3"
      />
      <Label x="34" y="138" text={tr('1 吸筹', '1 Accum.')} fill={p.accent} />
      <Label
        x="188"
        y="140"
        text={tr('2 公众参与', '2 Public')}
        fill={p.up}
        anchor="middle"
      />
      <Label
        x="268"
        y="54"
        text={tr('3 高潮派发', '3 Distrib.')}
        fill={p.down}
      />
      <Label
        x="24"
        y="188"
        text={tr('事后情景分区，不可当精确日历', 'Ex-post frame — not a clock')}
        fill={p.muted}
        size={11}
      />
    </Frame>
  )
}

function DowConfirm() {
  const p = useDiagramPalette()
  const tr = useTr()
  return (
    <Frame
      title={tr('道氏 · 相互确认失败', 'Dow · failed confirmation')}
      legend={[
        { label: tr('价格创新高', 'Price HH'), color: p.price },
        {
          label: tr('联动 / 量能走低', 'Peers / vol LH'),
          color: p.accent,
          dashed: true,
        },
      ]}
    >
      {/* Price makes clear higher highs */}
      <path
        d="M32 104 L78 80 L118 92 L170 60 L212 76 L266 44 L306 60 L356 28"
        fill="none"
        stroke={p.price}
        strokeWidth="2.3"
      />
      <line
        x1="170"
        x2="356"
        y1="60"
        y2="28"
        stroke={p.up}
        strokeWidth="1.2"
        strokeDasharray="4 3"
      />
      <Dot cx={170} cy={60} fill={p.price} />
      <Dot cx={356} cy={28} fill={p.price} />

      {/* Peer / volume makes clear LOWER highs (true confirmation failure) */}
      <path
        d="M32 162 L78 136 L118 148 L170 116 L212 138 L266 126 L306 150 L356 142"
        fill="none"
        stroke={p.accent}
        strokeWidth="2.2"
        strokeDasharray="5 4"
      />
      <line
        x1="170"
        x2="356"
        y1="116"
        y2="142"
        stroke={p.down}
        strokeWidth="1.2"
        strokeDasharray="4 3"
      />
      <Dot cx={170} cy={116} fill={p.accent} />
      <Dot cx={356} cy={142} fill={p.down} />

      <Label
        x="376"
        y="184"
        text={tr('确认失败 → 先降仓位与风险', 'confirmation fails → cut risk')}
        fill={p.muted}
        anchor="end"
        size={11}
      />
    </Frame>
  )
}

/* ─── Volume-price ─── */

function VpQuadrants() {
  const p = useDiagramPalette()
  const tr = useTr()
  const cells: {
    x: number
    y: number
    title: string
    sub: string
    tone: 'up' | 'down' | 'warn' | 'mute'
  }[] = [
    {
      x: 24,
      y: 26,
      title: tr('↑ 价涨 · ↑ 量增', '↑P · ↑V'),
      sub: tr('需求占优，趋势健康', 'demand backed'),
      tone: 'up',
    },
    {
      x: 208,
      y: 26,
      title: tr('↑ 价涨 · ↓ 量缩', '↑P · ↓V'),
      sub: tr('燃料偏薄，防假突破', 'thin fuel / caution'),
      tone: 'warn',
    },
    {
      x: 24,
      y: 106,
      title: tr('↓ 价跌 · ↑ 量增', '↓P · ↑V'),
      sub: tr('供给释放，破位抛压', 'supply out'),
      tone: 'down',
    },
    {
      x: 208,
      y: 106,
      title: tr('↓ 价跌 · ↓ 量缩', '↓P · ↓V'),
      sub: tr('健康回踩或阴跌无盘', 'quiet pullback?'),
      tone: 'mute',
    },
  ]
  const fill = (t: (typeof cells)[0]['tone']) =>
    t === 'up'
      ? p.up
      : t === 'down'
        ? p.down
        : t === 'warn'
          ? p.accent2
          : p.muted
  return (
    <Frame title={tr('量价 · 四个象限', 'Volume-price · four reads')}>
      {cells.map((c) => (
        <g key={c.title}>
          <rect
            x={c.x}
            y={c.y}
            width="168"
            height="66"
            rx="8"
            fill={fill(c.tone)}
            opacity="0.1"
            stroke={fill(c.tone)}
            strokeWidth="1"
          />
          <Label
            x={c.x + 12}
            y={c.y + 26}
            text={c.title}
            fill={fill(c.tone)}
            size={12}
          />
          <Label
            x={c.x + 12}
            y={c.y + 48}
            text={c.sub}
            fill={p.muted}
            size={11}
          />
        </g>
      ))}
    </Frame>
  )
}

function VpBreakout() {
  const p = useDiagramPalette()
  const tr = useTr()
  // Bar 6 = expansion breakout bar, bars 7-8 = quiet retest bars, bars 9-11 = resume
  const vols = [14, 16, 13, 18, 16, 14, 52, 13, 11, 28, 34, 26]
  return (
    <Frame
      title={tr(
        '量价 · 有效突破与缩量回踩',
        'Volume-price · valid break & retest',
      )}
      legend={[
        {
          label: tr('阻力转支撑', 'Resistance'),
          color: p.accent,
          dashed: true,
        },
        { label: tr('放量突破', 'Expansion'), color: p.up },
        { label: tr('缩量回踩', 'Quiet retest'), color: p.muted },
      ]}
    >
      {/* Resistance line */}
      <line
        x1="24"
        x2="376"
        y1="88"
        y2="88"
        stroke={p.accent}
        strokeWidth="1.3"
        strokeDasharray="4 3"
      />
      {/* Price: ranges under 88, breaks up to 54, pulls back cleanly to retest 88, then resumes to 32 */}
      <path
        d="M28 112 L72 96 L112 108 L154 92 L188 100 L214 54 L242 74 L264 88 L308 56 L368 32"
        fill="none"
        stroke={p.price}
        strokeWidth="2.3"
      />
      <Dot cx={214} cy={54} fill={p.up} />
      <Dot cx={264} cy={88} fill={p.up} />

      <line
        x1="20"
        x2="380"
        y1="126"
        y2="126"
        stroke={p.grid}
        strokeWidth="1.2"
      />
      {vols.map((h, i) => (
        <rect
          key={i}
          x={34 + i * 28}
          y={186 - h}
          width="16"
          height={h}
          rx="1.5"
          fill={i === 6 ? p.up : i === 7 || i === 8 ? p.muted : p.accent}
          opacity={i === 6 ? 0.9 : i === 7 || i === 8 ? 0.45 : 0.55}
        />
      ))}
      <Label
        x="272"
        y="102"
        text={tr('缩量回踩守住', 'quiet retest holds')}
        fill={p.up}
        size={11}
      />
    </Frame>
  )
}

function VpDivergence() {
  const p = useDiagramPalette()
  const tr = useTr()
  return (
    <Frame
      title={tr('量价 · 背离警示', 'Volume-price · divergence warn')}
      legend={[
        { label: tr('价格 HH', 'Price HH'), color: p.price },
        {
          label: tr('量能 / OBV LH', 'OBV / vol LH'),
          color: p.accent,
          dashed: true,
        },
      ]}
    >
      <path
        d="M32 96 L84 68 L128 80 L186 46 L240 66 L316 30 L368 62"
        fill="none"
        stroke={p.price}
        strokeWidth="2.3"
      />
      <line
        x1="186"
        x2="316"
        y1="46"
        y2="30"
        stroke={p.up}
        strokeWidth="1.2"
        strokeDasharray="3 3"
      />
      <Dot cx={186} cy={46} fill={p.price} />
      <Dot cx={316} cy={30} fill={p.price} />

      <line
        x1="20"
        x2="380"
        y1="108"
        y2="108"
        stroke={p.grid}
        strokeWidth="1.2"
      />

      <path
        d="M32 172 L84 152 L128 160 L186 126 L240 154 L316 144 L368 176"
        fill="none"
        stroke={p.accent}
        strokeWidth="2.1"
        strokeDasharray="5 4"
      />
      <line
        x1="186"
        x2="316"
        y1="126"
        y2="144"
        stroke={p.down}
        strokeWidth="1.2"
        strokeDasharray="3 3"
      />
      <Dot cx={186} cy={126} fill={p.accent} />
      <Dot cx={316} cy={144} fill={p.down} />
      <Label
        x="376"
        y="98"
        text={tr('警示：先减仓，等结构破位', 'warn · size down first')}
        fill={p.muted}
        anchor="end"
        size={11}
      />
    </Frame>
  )
}

/* ─── Elliott ─── */

function ElliottImpulse() {
  const p = useDiagramPalette()
  const tr = useTr()
  const pts = [
    { x: 34, y: 170, n: '0' },
    { x: 92, y: 112, n: '1' },
    { x: 132, y: 144, n: '2' },
    { x: 232, y: 42, n: '3' },
    { x: 278, y: 86, n: '4' },
    { x: 360, y: 24, n: '5' },
  ]
  const d = pts
    .map((pt, i) => `${i === 0 ? 'M' : 'L'}${pt.x} ${pt.y}`)
    .join(' ')
  return (
    <Frame
      title={tr('波浪 · 推动浪 1–5', 'Elliott · impulse 1–5')}
      legend={[
        { label: tr('2 不破 0', '2 > 0'), color: p.muted },
        { label: tr('3 浪常最长', '3 longest'), color: p.up },
        { label: tr('4 不进 1 顶', '4 > 1 high'), color: p.down, dashed: true },
      ]}
    >
      <path d={d} fill="none" stroke={p.price} strokeWidth="2.3" />
      <line
        x1="92"
        x2="310"
        y1="112"
        y2="112"
        stroke={p.down}
        strokeWidth="1.1"
        strokeDasharray="3 3"
        opacity="0.65"
      />
      {pts.map((pt) => (
        <g key={pt.n}>
          <Dot cx={pt.x} cy={pt.y} fill={pt.n === '3' ? p.up : p.accent} />
          <Label
            x={pt.x + 7}
            y={
              pt.n === '2' || pt.n === '4' || pt.n === '0'
                ? pt.y + 14
                : pt.y - 6
            }
            text={pt.n}
            fill={pt.n === '3' ? p.up : p.accent}
            size={12}
          />
        </g>
      ))}
      <Label
        x="218"
        y="128"
        text={tr('浪 4 不跌破浪 1 高点', 'wave 4 stays above wave 1')}
        fill={p.muted}
        size={11}
      />
    </Frame>
  )
}

function ElliottCorrection() {
  const p = useDiagramPalette()
  const tr = useTr()
  return (
    <Frame
      title={tr('波浪 · 调整浪 A–B–C', 'Elliott · A–B–C corrections')}
      legend={[
        { label: tr('锯齿（陡调）', 'Zigzag'), color: p.price },
        { label: tr('平台（横调）', 'Flat'), color: p.accent2 },
      ]}
    >
      <path
        d="M36 44 L86 122 L120 88 L178 166"
        fill="none"
        stroke={p.price}
        strokeWidth="2.2"
      />
      <Label x="36" y="32" text={tr('锯齿型', 'Zigzag')} fill={p.price} />
      <Label x="80" y="138" text="A" fill={p.accent} />
      <Label x="116" y="80" text="B" fill={p.accent} />
      <Label x="174" y="182" text="C" fill={p.accent} />

      <path
        d="M222 64 L264 134 L314 68 L364 140"
        fill="none"
        stroke={p.accent2}
        strokeWidth="2.2"
      />
      <Label x="222" y="52" text={tr('平台型', 'Flat')} fill={p.accent2} />
      <Label x="258" y="150" text="A" fill={p.accent2} />
      <Label x="310" y="58" text="B" fill={p.accent2} />
      <Label x="358" y="156" text="C" fill={p.accent2} />
    </Frame>
  )
}

function ElliottFib() {
  const p = useDiagramPalette()
  const tr = useTr()
  // Wave 1 runs from y=222 (100% retrace / start) up to y=106 (0% retrace / Wave 1 top); range = 116px.
  // True Fib retracements: 38.2% = 150, 50% = 164, 61.8% = 178 (14px apart — zero label overlap).
  // Wave 3 extends to 1.618 (y=30); Wave 4 retraces shallowly to y=78 — strictly ABOVE Wave 1 top (y=106).
  const levels: { y: number; r: string; hot?: boolean; ext?: boolean }[] = [
    { y: 30, r: '1.618', ext: true },
    { y: 106, r: '0% (1顶)' },
    { y: 150, r: '38.2%' },
    { y: 164, r: '50%', hot: true },
    { y: 178, r: '61.8%', hot: true },
    { y: 222, r: '100%' },
  ]
  return (
    <Frame
      title={tr('波浪 · 斐波那契区间', 'Elliott · Fibonacci zones')}
      legend={[
        { label: tr('2 浪 50–61.8% 回撤', 'W2 50–61.8%'), color: p.accent },
        {
          label: tr('3 浪 1.618 延伸', 'W3 1.618 ext'),
          color: p.up,
          dashed: true,
        },
      ]}
      tall
    >
      {/* Highlighted Wave 2 retracement band (50%–61.8%) */}
      <rect
        x="24"
        y="164"
        width="302"
        height="14"
        fill={p.accent}
        opacity="0.16"
      />
      {levels.map((lv) => (
        <g key={lv.r}>
          <line
            x1="24"
            x2="326"
            y1={lv.y}
            y2={lv.y}
            stroke={lv.hot ? p.accent : lv.ext ? p.up : p.grid}
            strokeWidth={lv.hot || lv.ext ? 1.3 : 1}
            strokeDasharray={lv.hot ? undefined : '3 3'}
            opacity={lv.ext ? 0.75 : 1}
          />
          <Label
            x="382"
            y={lv.y + 3.5}
            text={lv.r === '0% (1顶)' ? tr('0% (1顶)', '0% (W1)') : lv.r}
            fill={lv.hot ? p.accent : lv.ext ? p.up : p.muted}
            anchor="end"
            size={10}
          />
        </g>
      ))}
      <path
        d="M36 222 L104 106 L154 172 L240 30 L280 78 L320 42"
        fill="none"
        stroke={p.price}
        strokeWidth="2.3"
      />
      <Dot cx={104} cy={106} fill={p.muted} />
      <Dot cx={154} cy={172} fill={p.accent} />
      <Dot cx={240} cy={30} fill={p.up} />
      <Dot cx={280} cy={78} fill={p.up} />
      <Label x="104" y="96" text="1" fill={p.muted} anchor="middle" size={11} />
      <Label
        x="154"
        y="196"
        text={tr('2 (回撤带)', 'W2 zone')}
        fill={p.accent}
        anchor="middle"
        size={10.5}
      />
      <Label x="240" y="21" text="3" fill={p.up} anchor="middle" size={11} />
      <Label
        x="280"
        y="96"
        text={tr('4 (不破1顶)', 'W4 > W1')}
        fill={p.up}
        anchor="middle"
        size={10}
      />
    </Frame>
  )
}

/* ─── Wyckoff ─── */

function WyckoffCycle() {
  const p = useDiagramPalette()
  const tr = useTr()
  return (
    <Frame
      title={tr('威科夫 · 完整四相周期', 'Wyckoff · full cycle')}
      legend={[
        { label: tr('1 吸筹', '1 Accum.'), color: p.accent },
        { label: tr('2 拉升', '2 Markup'), color: p.up },
        { label: tr('3 派发', '3 Distrib.'), color: p.down },
        { label: tr('4 下跌', '4 Markdown'), color: p.accent2 },
      ]}
      height={292}
    >
      <rect
        x="52"
        y="168"
        width="88"
        height="54"
        fill={p.accent}
        opacity="0.1"
      />
      <rect x="248" y="42" width="88" height="50" fill={p.down} opacity="0.1" />
      <line
        x1="52"
        x2="140"
        y1="168"
        y2="168"
        stroke={p.muted}
        strokeWidth="1"
        strokeDasharray="3 3"
      />
      <line
        x1="52"
        x2="140"
        y1="222"
        y2="222"
        stroke={p.muted}
        strokeWidth="1"
        strokeDasharray="3 3"
      />
      <line
        x1="248"
        x2="336"
        y1="42"
        y2="42"
        stroke={p.muted}
        strokeWidth="1"
        strokeDasharray="3 3"
      />
      <line
        x1="248"
        x2="336"
        y1="92"
        y2="92"
        stroke={p.muted}
        strokeWidth="1"
        strokeDasharray="3 3"
      />
      <path
        d="M22 86
           L40 134
           L55 194
           L70 178
           L85 208
           L100 184
           L115 234
           L130 188
           L145 152
           L175 112
           L200 78
           L225 54
           L250 64
           L265 36
           L280 68
           L295 48
           L310 78
           L325 90
           L350 144
           L370 194
           L384 226"
        fill="none"
        stroke={p.price}
        strokeWidth="2.3"
      />
      <Dot cx={55} cy={194} fill={p.muted} />
      <Dot cx={115} cy={234} fill={p.up} />
      <Dot cx={145} cy={152} fill={p.accent} />
      <Dot cx={265} cy={36} fill={p.down} />
      <Dot cx={325} cy={90} fill={p.accent2} />

      <Label x="44" y="186" text="SC" fill={p.muted} size={10.5} anchor="end" />
      <Label
        x="115"
        y="252"
        text={tr('弹簧 Spring', 'Spring')}
        fill={p.up}
        size={10.5}
        anchor="middle"
      />
      <Label x="152" y="148" text="SOS" fill={p.accent} size={10.5} />
      <Label
        x="265"
        y="26"
        text={tr('上冲 UT', 'UT')}
        fill={p.down}
        size={10.5}
        anchor="middle"
      />
      <Label x="334" y="88" text="SOW" fill={p.accent2} size={10.5} />
      <Label
        x="24"
        y="280"
        text={tr(
          '区间建立「因」→ 趋势兑现「果」→ 进入下一轮循环',
          'Cause (range) → Effect (trend) → next cause',
        )}
        fill={p.muted}
        size={11}
      />
    </Frame>
  )
}

function WyckoffAccum() {
  const p = useDiagramPalette()
  const tr = useTr()
  return (
    <Frame
      title={tr('威科夫 · 吸筹区间', 'Wyckoff · accumulation')}
      legend={[
        { label: 'SC', color: p.muted },
        { label: tr('弹簧', 'Spring'), color: p.up },
        { label: tr('放量离开 SOS', 'SOS / markup'), color: p.accent },
      ]}
      tall
    >
      <rect
        x="88"
        y="76"
        width="220"
        height="90"
        fill={p.accent}
        opacity="0.08"
      />
      <line
        x1="88"
        x2="308"
        y1="76"
        y2="76"
        stroke={p.muted}
        strokeWidth="1"
        strokeDasharray="4 3"
      />
      <line
        x1="88"
        x2="308"
        y1="166"
        y2="166"
        stroke={p.muted}
        strokeWidth="1"
        strokeDasharray="4 3"
      />
      <path
        d="M24 44 L64 112 L94 164 L126 108 L156 160 L186 116 L216 184 L250 108 L278 122 L318 66 L356 40 L378 32"
        fill="none"
        stroke={p.price}
        strokeWidth="2.3"
      />
      <Dot cx={94} cy={164} fill={p.muted} />
      <Dot cx={216} cy={184} fill={p.up} />
      <Dot cx={318} cy={66} fill={p.accent} />
      <Label
        x="94"
        y="182"
        text="SC"
        fill={p.muted}
        anchor="middle"
        size={11}
      />
      <Label
        x="216"
        y="202"
        text={tr('弹簧 Spring', 'Spring')}
        fill={p.up}
        anchor="middle"
        size={11}
      />
      <Label
        x="98"
        y="94"
        text={tr('吸筹之因（区间）', 'cause (range)')}
        fill={p.muted}
        size={11}
      />
      <Label
        x="324"
        y="84"
        text={tr('SOS 拉升', 'SOS / markup')}
        fill={p.accent}
        size={11}
      />
      <Label
        x="24"
        y="224"
        text={tr(
          '突破回踩确认前，区间只是「假设」',
          'Hypothesis until break + retest confirm',
        )}
        fill={p.muted}
        size={11}
      />
    </Frame>
  )
}

function WyckoffDistrib() {
  const p = useDiagramPalette()
  const tr = useTr()
  return (
    <Frame
      title={tr('威科夫 · 派发区间', 'Wyckoff · distribution')}
      legend={[
        { label: tr('上冲回落 UT', 'UT'), color: p.down },
        { label: tr('跌破派发', 'Markdown'), color: p.accent },
      ]}
    >
      <rect
        x="98"
        y="46"
        width="202"
        height="76"
        fill={p.down}
        opacity="0.08"
      />
      <line
        x1="98"
        x2="300"
        y1="46"
        y2="46"
        stroke={p.muted}
        strokeWidth="1"
        strokeDasharray="4 3"
      />
      <line
        x1="98"
        x2="300"
        y1="122"
        y2="122"
        stroke={p.muted}
        strokeWidth="1"
        strokeDasharray="4 3"
      />
      <path
        d="M24 156 L68 102 L104 72 L138 92 L174 56 L208 86 L244 30 L278 90 L308 112 L348 162 L374 178"
        fill="none"
        stroke={p.price}
        strokeWidth="2.3"
      />
      <Dot cx={244} cy={30} fill={p.down} />
      <Dot cx={308} cy={112} fill={p.accent} />
      <Label
        x="252"
        y="28"
        text={tr('上冲假突破 UT', 'upthrust')}
        fill={p.down}
        size={11}
      />
      <Label
        x="314"
        y="112"
        text={tr('跌破区间', 'SOW')}
        fill={p.accent}
        size={11}
      />
    </Frame>
  )
}

function WyckoffSpring() {
  const p = useDiagramPalette()
  const tr = useTr()
  // Align each volume bar center directly under the price inflection points above:
  // x=236 is the Spring shakeout low (tall red bar), x=276 is the reclaim move (green bar).
  const vols = [
    { x: 36, h: 12, tone: 'mute' },
    { x: 76, h: 14, tone: 'mute' },
    { x: 116, h: 11, tone: 'mute' },
    { x: 156, h: 13, tone: 'mute' },
    { x: 196, h: 15, tone: 'mute' },
    { x: 236, h: 36, tone: 'down' },
    { x: 276, h: 26, tone: 'up' },
    { x: 316, h: 18, tone: 'up' },
    { x: 356, h: 24, tone: 'up' },
  ] as const
  return (
    <Frame
      title={tr('威科夫 · 弹簧细节', 'Wyckoff · spring detail')}
      legend={[
        { label: tr('下沿支撑', 'Support'), color: p.accent, dashed: true },
        { label: tr('扫损放量', 'Shakeout'), color: p.down },
        { label: tr('收回承接', 'Reclaim'), color: p.up },
      ]}
    >
      <line
        x1="24"
        x2="376"
        y1="104"
        y2="104"
        stroke={p.accent}
        strokeWidth="1.3"
        strokeDasharray="4 3"
      />
      <path
        d="M36 74 L76 86 L116 70 L156 90 L196 80 L236 134 L276 82 L316 58 L364 42"
        fill="none"
        stroke={p.price}
        strokeWidth="2.3"
      />
      <Dot cx={236} cy={134} fill={p.down} />
      <Dot cx={276} cy={82} fill={p.up} />
      <line
        x1="20"
        x2="380"
        y1="146"
        y2="146"
        stroke={p.grid}
        strokeWidth="1.2"
      />
      {vols.map((v) => (
        <rect
          key={v.x}
          x={v.x - 9}
          y={188 - v.h}
          width="18"
          height={v.h}
          rx="1.5"
          fill={v.tone === 'down' ? p.down : v.tone === 'up' ? p.up : p.muted}
          opacity={v.tone === 'mute' ? 0.55 : 0.8}
        />
      ))}
      <Label
        x="248"
        y="134"
        text={tr('弹簧扫损', 'shakeout')}
        fill={p.down}
        size={10.5}
      />
      <Label
        x="286"
        y="88"
        text={tr('收回承接', 'reclaim')}
        fill={p.up}
        size={10.5}
      />
    </Frame>
  )
}

/* ─── Structure ─── */

function StructureTrend() {
  const p = useDiagramPalette()
  const tr = useTr()
  return (
    <Frame
      title={tr('市场结构 · HH / HL', 'Structure · HH / HL')}
      legend={[
        {
          label: tr('上升结构（回踩 HL 偏多）', 'Bullish sequence'),
          color: p.up,
        },
      ]}
    >
      <path
        d="M32 166 L82 108 L118 134 L174 74 L214 106 L274 48 L314 80 L372 34"
        fill="none"
        stroke={p.price}
        strokeWidth="2.3"
      />
      {[
        { x: 82, y: 108, t: 'HH' },
        { x: 118, y: 134, t: 'HL' },
        { x: 174, y: 74, t: 'HH' },
        { x: 214, y: 106, t: 'HL' },
        { x: 274, y: 48, t: 'HH' },
        { x: 314, y: 80, t: 'HL' },
      ].map((pt) => (
        <g key={`${pt.t}-${pt.x}`}>
          <Dot cx={pt.x} cy={pt.y} fill={p.up} />
          <Label
            x={pt.x + 6}
            y={pt.y + (pt.t === 'HL' ? 16 : -8)}
            text={pt.t}
            fill={p.up}
            size={11}
          />
        </g>
      ))}
    </Frame>
  )
}

function StructureChoch() {
  const p = useDiagramPalette()
  const tr = useTr()
  return (
    <Frame
      title={tr('市场结构 · BoS / ChoCH', 'Structure · BoS / ChoCH')}
      legend={[
        { label: tr('顺势延续 BoS', 'BoS'), color: p.up },
        { label: tr('破位预警 ChoCH', 'ChoCH'), color: p.down },
      ]}
    >
      <path
        d="M32 146 L78 102 L110 124 L164 68 L200 102 L250 50 L286 122 L336 92 L376 124"
        fill="none"
        stroke={p.price}
        strokeWidth="2.3"
      />
      <Dot cx={164} cy={68} fill={p.up} />
      <Dot cx={250} cy={50} fill={p.up} />
      <Dot cx={286} cy={122} fill={p.down} />
      <line
        x1="200"
        x2="310"
        y1="102"
        y2="102"
        stroke={p.down}
        strokeWidth="1.3"
        strokeDasharray="4 3"
      />
      <Label
        x="256"
        y="42"
        text={tr('最后 HH', 'last HH')}
        fill={p.muted}
        size={11}
      />
      <Label
        x="286"
        y="148"
        text={tr('实体破 HL (ChoCH)', 'breaks HL')}
        fill={p.down}
        anchor="middle"
        size={11}
      />
    </Frame>
  )
}

function StructureValue() {
  const p = useDiagramPalette()
  const tr = useTr()
  return (
    <Frame
      title={tr('市场结构 · 溢价 / 折价区', 'Structure · premium / discount')}
      legend={[
        { label: tr('溢价区', 'Premium'), color: p.down },
        { label: tr('均衡 EQ', 'EQ'), color: p.muted, dashed: true },
        { label: tr('折价区', 'Discount'), color: p.up },
      ]}
    >
      <path
        d="M44 166 L116 42 L198 144 L280 54 L362 132"
        fill="none"
        stroke={p.price}
        strokeWidth="2"
        opacity="0.3"
      />
      <rect
        x="116"
        y="42"
        width="164"
        height="62"
        fill={p.down}
        opacity="0.1"
      />
      <rect x="116" y="104" width="164" height="62" fill={p.up} opacity="0.1" />
      <line
        x1="116"
        x2="280"
        y1="104"
        y2="104"
        stroke={p.muted}
        strokeWidth="1.4"
        strokeDasharray="4 3"
      />
      <path
        d="M116 42 L198 144 L280 54"
        fill="none"
        stroke={p.price}
        strokeWidth="2.3"
      />
      <Dot cx={198} cy={144} fill={p.up} />
      <Label
        x="206"
        y="158"
        text={tr('顺势折价买区', 'discount buy zone')}
        fill={p.up}
        size={11}
      />
    </Frame>
  )
}

/* ─── Candlesticks ─── */

type Candle = {
  x: number
  o: number
  c: number
  h: number
  l: number
  up: boolean
}

function drawCandle(c: Candle, up: string, down: string) {
  const top = Math.min(c.o, c.c)
  const body = Math.max(Math.abs(c.c - c.o), 2.5)
  const color = c.up ? up : down
  return (
    <g key={c.x}>
      <line
        x1={c.x + 9}
        x2={c.x + 9}
        y1={c.h}
        y2={c.l}
        stroke={color}
        strokeWidth="1.6"
      />
      <rect
        x={c.x}
        y={top}
        width="18"
        height={body}
        rx="1.5"
        fill={color}
        opacity="0.9"
      />
    </g>
  )
}

function CandleReversal() {
  const p = useDiagramPalette()
  const tr = useTr()
  // Three cleanly separated panels:
  // 1) Hammer at support (x: 24..132)
  // 2) Bullish Engulfing at support (x: 146..254)
  // 3) Shooting Star at resistance (x: 268..376)
  const hammer: Candle[] = [
    { x: 42, o: 76, c: 110, h: 68, l: 118, up: false },
    { x: 74, o: 112, c: 96, h: 90, l: 156, up: true },
  ]
  const engulfing: Candle[] = [
    { x: 168, o: 108, c: 134, h: 102, l: 142, up: false },
    { x: 198, o: 138, c: 86, h: 78, l: 146, up: true },
  ]
  const shooting: Candle[] = [
    { x: 292, o: 126, c: 88, h: 80, l: 134, up: true },
    { x: 324, o: 84, c: 100, h: 38, l: 108, up: false },
  ]
  return (
    <Frame
      title={tr('K 线 · 反转形态家族', 'Candles · reversal family')}
      legend={[
        { label: tr('支撑位看涨', 'Bull at support'), color: p.up },
        { label: tr('阻力位看跌', 'Bear at resistance'), color: p.down },
      ]}
    >
      {/* Panel dividers */}
      <line
        x1="138"
        x2="138"
        y1="16"
        y2="186"
        stroke={p.grid}
        strokeWidth="1.1"
        strokeDasharray="3 3"
      />
      <line
        x1="262"
        x2="262"
        y1="16"
        y2="186"
        stroke={p.grid}
        strokeWidth="1.1"
        strokeDasharray="3 3"
      />

      {/* Panel 1: Hammer on support */}
      <line
        x1="26"
        x2="128"
        y1="142"
        y2="142"
        stroke={p.up}
        strokeWidth="1.3"
        strokeDasharray="4 3"
      />
      {hammer.map((c) => drawCandle(c, p.up, p.down))}
      <Label
        x="78"
        y="26"
        text={tr('锤子线', 'Hammer')}
        fill={p.up}
        anchor="middle"
        size={11}
      />
      <Label
        x="78"
        y="176"
        text={tr('长下影刺支撑', 'long lower wick')}
        fill={p.muted}
        anchor="middle"
        size={10}
      />

      {/* Panel 2: Bullish Engulfing on support */}
      <line
        x1="150"
        x2="250"
        y1="142"
        y2="142"
        stroke={p.up}
        strokeWidth="1.3"
        strokeDasharray="4 3"
      />
      {engulfing.map((c) => drawCandle(c, p.up, p.down))}
      <Label
        x="200"
        y="26"
        text={tr('看涨吞没', 'Engulfing')}
        fill={p.up}
        anchor="middle"
        size={11}
      />
      <Label
        x="200"
        y="176"
        text={tr('阳实体全包前阴', 'body engulfs prior')}
        fill={p.muted}
        anchor="middle"
        size={10}
      />

      {/* Panel 3: Shooting Star at resistance */}
      <line
        x1="274"
        x2="374"
        y1="52"
        y2="52"
        stroke={p.down}
        strokeWidth="1.3"
        strokeDasharray="4 3"
      />
      {shooting.map((c) => drawCandle(c, p.up, p.down))}
      <Label
        x="324"
        y="26"
        text={tr('射击之星', 'Shooting star')}
        fill={p.down}
        anchor="middle"
        size={11}
      />
      <Label
        x="324"
        y="176"
        text={tr('长上影碰阻力', 'rejects resistance')}
        fill={p.muted}
        anchor="middle"
        size={10}
      />
    </Frame>
  )
}

function CandleContinuation() {
  const p = useDiagramPalette()
  const tr = useTr()
  // Textbook Rising Three / Inside-Bar continuation:
  // Mother bullish candle (x=76, y=64..148), 3 tight red pause bars strictly
  // contained in the upper half of the mother bar (above midpoint y=106),
  // followed by breakout green candle closing above mother high (y=64).
  const candles: Candle[] = [
    { x: 36, o: 162, c: 138, h: 132, l: 168, up: true },
    { x: 76, o: 146, c: 66, h: 60, l: 152, up: true },
    { x: 122, o: 72, c: 84, h: 66, l: 90, up: false },
    { x: 158, o: 82, c: 94, h: 76, l: 100, up: false },
    { x: 194, o: 92, c: 102, h: 86, l: 108, up: false },
    { x: 240, o: 100, c: 48, h: 42, l: 106, up: true },
    { x: 288, o: 52, c: 30, h: 24, l: 58, up: true },
  ]
  return (
    <Frame
      title={tr(
        'K 线 · 延续形态（孕线 / 上升三法）',
        'Candles · continuation (inside / rising three)',
      )}
      legend={[
        { label: tr('母柱 / 突破', 'Mother / break'), color: p.up },
        { label: tr('缩幅停顿', 'Tight pause'), color: p.down },
      ]}
    >
      {/* Mother candle high/low range & 50% midpoint guide */}
      <rect
        x="76"
        y="66"
        width="156"
        height="80"
        fill={p.accent}
        opacity="0.07"
      />
      <line
        x1="76"
        x2="262"
        y1="66"
        y2="66"
        stroke={p.up}
        strokeWidth="1.1"
        strokeDasharray="4 3"
        opacity="0.7"
      />
      <line
        x1="76"
        x2="232"
        y1="106"
        y2="106"
        stroke={p.muted}
        strokeWidth="1"
        strokeDasharray="2 3"
        opacity="0.65"
      />
      {candles.map((c) => drawCandle(c, p.up, p.down))}
      <Label
        x="170"
        y="134"
        text={tr('停顿不破母柱中轴', 'pause holds above 50%')}
        fill={p.muted}
        anchor="middle"
        size={10.5}
      />
      <Label
        x="340"
        y="64"
        text={tr('突破再启', 'breakout')}
        fill={p.up}
        anchor="middle"
        size={10.5}
      />
    </Frame>
  )
}

function CandleLocation() {
  const p = useDiagramPalette()
  const tr = useTr()
  const left: Candle[] = [
    { x: 84, o: 104, c: 128, h: 98, l: 136, up: false },
    { x: 110, o: 132, c: 86, h: 78, l: 140, up: true },
  ]
  const right: Candle[] = [
    { x: 252, o: 78, c: 102, h: 72, l: 110, up: false },
    { x: 278, o: 106, c: 60, h: 52, l: 114, up: true },
  ]
  return (
    <Frame
      title={tr(
        'K 线 · 位置决定价值',
        'Candles · same pattern, different place',
      )}
      legend={[
        { label: tr('支撑位 → 有效', 'At support → valid'), color: p.up },
        { label: tr('半空 → 忽略', 'Empty air → ignore'), color: p.down },
      ]}
    >
      {/* Split divider between the two scenarios */}
      <line
        x1="200"
        x2="200"
        y1="16"
        y2="186"
        stroke={p.grid}
        strokeWidth="1.2"
        strokeDasharray="3 3"
      />

      {/* Left scenario: engulfing right on an established support zone */}
      <Label
        x="105"
        y="24"
        text={tr('✓ 踩支撑 · 有效', '✓ At support · valid')}
        fill={p.up}
        anchor="middle"
        size={11}
      />
      <rect
        x="24"
        y="134"
        width="162"
        height="22"
        rx="3"
        fill={p.up}
        opacity="0.14"
      />
      <line
        x1="24"
        x2="186"
        y1="134"
        y2="134"
        stroke={p.up}
        strokeWidth="1.4"
        strokeDasharray="4 3"
      />
      <path
        d="M26 78 L54 134 L76 102"
        fill="none"
        stroke={p.muted}
        strokeWidth="1.8"
      />
      <Dot cx={54} cy={134} fill={p.up} />
      {left.map((c) => drawCandle(c, p.up, p.down))}
      <path
        d="M136 86 L158 64 L182 48"
        fill="none"
        stroke={p.up}
        strokeWidth="2"
        strokeDasharray="4 3"
      />
      <Dot cx={182} cy={48} fill={p.up} />
      <Label
        x="105"
        y="176"
        text={tr('前低支撑区触发反弹', 'support zone + rebound')}
        fill={p.up}
        anchor="middle"
        size={11}
      />

      {/* Right scenario: identical engulfing floating in mid-air */}
      <Label
        x="296"
        y="24"
        text={tr('✕ 悬半空 · 忽略', '✕ Mid-air · ignore')}
        fill={p.down}
        anchor="middle"
        size={11}
      />
      <line
        x1="214"
        x2="376"
        y1="158"
        y2="158"
        stroke={p.muted}
        strokeWidth="1"
        strokeDasharray="3 4"
        opacity="0.55"
      />
      <path
        d="M216 56 L244 76"
        fill="none"
        stroke={p.muted}
        strokeWidth="1.8"
      />
      {right.map((c) => drawCandle(c, p.up, p.down))}
      <path
        d="M304 62 L336 96 L372 126"
        fill="none"
        stroke={p.down}
        strokeWidth="2"
        strokeDasharray="4 3"
      />
      <Dot cx={372} cy={126} fill={p.down} />
      {/* Vertical gap indicator showing empty space below the pattern */}
      <line
        x1="287"
        x2="287"
        y1="119"
        y2="153"
        stroke={p.down}
        strokeWidth="1.2"
        strokeDasharray="2 3"
        opacity="0.7"
      />
      <line
        x1="283"
        x2="291"
        y1="119"
        y2="119"
        stroke={p.down}
        strokeWidth="1.2"
        opacity="0.7"
      />
      <line
        x1="283"
        x2="291"
        y1="153"
        y2="153"
        stroke={p.down}
        strokeWidth="1.2"
        opacity="0.7"
      />
      <Label
        x="297"
        y="140"
        text={tr('无支撑', 'no level')}
        fill={p.down}
        size={10}
      />
      <Label
        x="296"
        y="176"
        text={tr('悬空吞没易失效回落', 'mid-air engulfing fails')}
        fill={p.down}
        anchor="middle"
        size={11}
      />
    </Frame>
  )
}

/* ─── Order Flow & Liquidity ─── */

function OrderflowLiquidity() {
  const p = useDiagramPalette()
  const tr = useTr()
  return (
    <Frame
      title={tr('流动性 · 止损池与扫荡收回', 'Liquidity · stop pool & sweep')}
      legend={[
        { label: tr('等低点', 'Equal lows'), color: p.accent, dashed: true },
        { label: tr('扫损', 'Sweep'), color: p.down },
        { label: tr('收回启动', 'Reclaim'), color: p.up },
      ]}
    >
      <rect
        x="44"
        y="130"
        width="220"
        height="34"
        fill={p.down}
        opacity="0.1"
      />
      <line
        x1="36"
        x2="316"
        y1="130"
        y2="130"
        stroke={p.accent}
        strokeWidth="1.4"
        strokeDasharray="4 3"
      />
      <path
        d="M32 66 L82 130 L124 86 L166 130 L204 96 L234 158 L268 106 L320 74 L372 42"
        fill="none"
        stroke={p.price}
        strokeWidth="2.3"
      />
      <Dot cx={82} cy={130} fill={p.accent} />
      <Dot cx={166} cy={130} fill={p.accent} />
      <Dot cx={234} cy={158} fill={p.down} />
      <Dot cx={268} cy={106} fill={p.up} />
      <Label
        x="52"
        y="151"
        text={tr('止损单 / 强平密集池', 'resting stops / liquidity')}
        fill={p.muted}
        size={11}
      />
      <Label
        x="278"
        y="108"
        text={tr('收回', 'reclaim')}
        fill={p.up}
        size={11}
      />
    </Frame>
  )
}

function OrderflowAbsorption() {
  const p = useDiagramPalette()
  const tr = useTr()
  const bars = [
    { x: 48, h: 14, up: true },
    { x: 82, h: 18, up: true },
    { x: 116, h: 24, up: true },
    { x: 150, h: 38, up: true },
    { x: 184, h: 42, up: true },
    { x: 218, h: 36, up: true },
    { x: 258, h: 28, up: false },
    { x: 298, h: 34, up: false },
    { x: 338, h: 24, up: false },
  ]
  return (
    <Frame
      title={tr('订单流 · 被动限价吸收', 'Order flow · passive absorption')}
      legend={[
        { label: tr('限价卖墙', 'Limit ask wall'), color: p.down },
        { label: tr('主动买冲击', 'Taker buys'), color: p.up },
      ]}
    >
      {/* Upper price + passive ask wall (y: 22..118) */}
      <rect
        x="126"
        y="22"
        width="126"
        height="22"
        rx="3"
        fill={p.down}
        opacity="0.14"
      />
      <line
        x1="126"
        x2="252"
        y1="44"
        y2="44"
        stroke={p.down}
        strokeWidth="1.5"
      />
      <path
        d="M32 100 L84 82 L146 52 L166 66 L192 50 L214 66 L232 52 L270 86 L318 104 L368 114"
        fill="none"
        stroke={p.price}
        strokeWidth="2.3"
      />
      <Dot cx={192} cy={50} fill={p.down} />
      <Label
        x="189"
        y="37"
        text={tr('被动卖墙吸收', 'passive ask wall')}
        fill={p.down}
        anchor="middle"
        size={10.5}
      />

      {/* Clean pane separator between price and taker delta */}
      <line
        x1="20"
        x2="380"
        y1="124"
        y2="124"
        stroke={p.grid}
        strokeWidth="1.4"
      />

      {/* Lower taker delta bars strictly within y: 138..184 */}
      {bars.map((b) => (
        <rect
          key={b.x}
          x={b.x}
          y={184 - b.h}
          width="16"
          height={b.h}
          rx="1.5"
          fill={b.up ? p.up : p.down}
          opacity="0.72"
        />
      ))}
      <Label
        x="24"
        y="140"
        text={tr('主动买猛攻但推不动', 'heavy taker buys stalled')}
        fill={p.muted}
        size={11}
      />
    </Frame>
  )
}

function OrderflowImbalance() {
  const p = useDiagramPalette()
  const tr = useTr()
  const candles: Candle[] = [
    { x: 44, o: 150, c: 136, h: 128, l: 158, up: true },
    { x: 86, o: 136, c: 70, h: 64, l: 140, up: true },
    { x: 128, o: 70, c: 52, h: 44, l: 82, up: true },
    { x: 184, o: 54, c: 78, h: 48, l: 88, up: false },
    { x: 224, o: 78, c: 106, h: 72, l: 116, up: false },
    { x: 270, o: 108, c: 74, h: 66, l: 114, up: true },
    { x: 314, o: 74, c: 46, h: 38, l: 80, up: true },
  ]
  return (
    <Frame
      title={tr(
        '订单流 · 失衡区（FVG）回测',
        'Order flow · imbalance (FVG) retest',
      )}
      legend={[
        {
          label: tr('失衡真空带', 'Imbalance / FVG'),
          color: p.accent,
          dashed: true,
        },
        { label: tr('回测再启', 'Retest & resume'), color: p.up },
      ]}
    >
      <rect
        x="62"
        y="82"
        width="298"
        height="46"
        fill={p.accent}
        opacity="0.11"
      />
      <line
        x1="62"
        x2="360"
        y1="82"
        y2="82"
        stroke={p.accent}
        strokeWidth="1.1"
        strokeDasharray="4 3"
      />
      <line
        x1="62"
        x2="360"
        y1="128"
        y2="128"
        stroke={p.accent}
        strokeWidth="1.1"
        strokeDasharray="4 3"
      />
      {candles.map((c) => drawCandle(c, p.up, p.down))}
      <Label
        x="164"
        y="112"
        text="FVG / LVN"
        fill={p.accent}
        anchor="middle"
        size={11}
      />
    </Frame>
  )
}

function OrderflowCascade() {
  const p = useDiagramPalette()
  const tr = useTr()
  const liqBars = [6, 8, 12, 24, 42, 48, 22, 10, 8]
  return (
    <Frame
      title={tr(
        '订单流 · 强平瀑布与耗尽反抽',
        'Order flow · liquidation cascade & exhaustion',
      )}
      legend={[
        { label: tr('价格', 'Price'), color: p.price },
        {
          label: tr('持仓量 OI', 'Open interest'),
          color: p.accent,
          dashed: true,
        },
        { label: tr('强平脉冲', 'Liquidations'), color: p.down },
      ]}
    >
      {/* Price cascades vertically, then snaps back once liquidations dry up */}
      <path
        d="M28 42 L74 48 L112 58 L148 92 L182 114 L212 104 L256 76 L312 64 L368 56"
        fill="none"
        stroke={p.price}
        strokeWidth="2.3"
      />
      {/* Open interest drops sharply as positions get flushed */}
      <path
        d="M28 54 L74 52 L112 56 L148 76 L182 106 L224 110 L292 108 L368 104"
        fill="none"
        stroke={p.accent}
        strokeWidth="1.9"
        strokeDasharray="4 3"
      />
      <Dot cx={182} cy={114} fill={p.down} />
      <Dot cx={256} cy={76} fill={p.up} />
      <Label
        x="136"
        y="114"
        text={tr('强平高潮 / OI 骤降', 'cascade · OI flush')}
        fill={p.down}
        anchor="end"
        size={10.5}
      />
      <Label
        x="262"
        y="50"
        text={tr('清算停后收回', 'reclaim after flush')}
        fill={p.up}
        anchor="middle"
        size={10.5}
      />

      {/* Pane separator */}
      <line
        x1="20"
        x2="380"
        y1="126"
        y2="126"
        stroke={p.grid}
        strokeWidth="1.4"
      />

      {/* Liquidation bars */}
      {liqBars.map((h, i) => (
        <rect
          key={i}
          x={40 + i * 36}
          y={186 - h}
          width="18"
          height={h}
          rx="1.5"
          fill={i === 4 || i === 5 ? p.down : p.muted}
          opacity={i === 4 || i === 5 ? 0.85 : 0.45}
        />
      ))}
      <Label
        x="24"
        y="142"
        text={tr('强平量骤增 → 迅速衰减', 'liq spike → dries up')}
        fill={p.muted}
        size={11}
      />
    </Frame>
  )
}

const DIAGRAMS: Record<TheoryDiagramId, () => ReactNode> = {
  'dow-degrees': DowDegrees,
  'dow-phases': DowPhases,
  'dow-confirm': DowConfirm,
  'vp-quadrants': VpQuadrants,
  'vp-breakout': VpBreakout,
  'vp-divergence': VpDivergence,
  'elliott-impulse': ElliottImpulse,
  'elliott-correction': ElliottCorrection,
  'elliott-fib': ElliottFib,
  'wyckoff-cycle': WyckoffCycle,
  'wyckoff-accum': WyckoffAccum,
  'wyckoff-distrib': WyckoffDistrib,
  'wyckoff-spring': WyckoffSpring,
  'structure-trend': StructureTrend,
  'structure-choch': StructureChoch,
  'structure-value': StructureValue,
  'candle-reversal': CandleReversal,
  'candle-continuation': CandleContinuation,
  'candle-location': CandleLocation,
  'orderflow-liquidity': OrderflowLiquidity,
  'orderflow-absorption': OrderflowAbsorption,
  'orderflow-imbalance': OrderflowImbalance,
  'orderflow-cascade': OrderflowCascade,
}

export default function TheoryDiagram({ id }: { id: TheoryDiagramId }) {
  const Diagram = DIAGRAMS[id]
  return <Diagram />
}
