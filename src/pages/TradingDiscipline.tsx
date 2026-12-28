import {
  Alert,
  Box,
  Button,
  Checkbox,
  Chip,
  Divider,
  FormControlLabel,
  MenuItem,
  Paper,
  Stack,
  TextField,
  Typography,
} from '@mui/material'
import CalculateOutlinedIcon from '@mui/icons-material/CalculateOutlined'
import ChecklistRoundedIcon from '@mui/icons-material/ChecklistRounded'
import { useCallback, useMemo, useState } from 'react'

import { useLocale } from '../i18n'
import { CopySection, GuideLinks } from '../components/guide/GuideTools'
import GuideLayout, {
  GuideBullets,
  GuideRelatedCard,
  GuideSimpleTable,
  GuideStatCard,
} from '../components/guide/GuideLayout'
import {
  GUIDE_SCROLL_MARGIN,
  scrollToGuideId,
} from '../components/guide/shared'
import { numericFont } from '../fonts'
import {
  useDisciplineContent,
  type Block,
  type DisciplineContent,
  type Section,
} from '../i18n/discipline'
import { getOkxTickerSnapshot } from '../store/okxRealtimeTicker'
import { useWatchlistStore } from '../store/useWatchlistStore'
import { calculatePositionSize } from '../utils/positionSizer'

const SIZER_DEFAULTS_KEY = 'discipline-sizer-defaults'

interface SizerDefaults {
  equity: string
  risk: string
}

function readSizerDefaults(): SizerDefaults {
  try {
    const raw = window.localStorage.getItem(SIZER_DEFAULTS_KEY)
    if (!raw) return { equity: '', risk: '1' }
    const parsed = JSON.parse(raw) as Partial<SizerDefaults>
    return {
      equity: typeof parsed.equity === 'string' ? parsed.equity : '',
      risk: typeof parsed.risk === 'string' && parsed.risk ? parsed.risk : '1',
    }
  } catch {
    return { equity: '', risk: '1' }
  }
}

function writeSizerDefaults(defaults: SizerDefaults) {
  try {
    window.localStorage.setItem(SIZER_DEFAULTS_KEY, JSON.stringify(defaults))
  } catch {
    // Ignore storage quota/privacy-mode errors.
  }
}

function usePersistedChecklist(key: string) {
  const [state, setState] = useState<Record<string, boolean>>(() => {
    try {
      const raw = window.localStorage.getItem(key)
      return raw ? (JSON.parse(raw) as Record<string, boolean>) : {}
    } catch {
      return {}
    }
  })

  const setChecked = useCallback(
    (
      next:
        | Record<string, boolean>
        | ((prev: Record<string, boolean>) => Record<string, boolean>),
    ) => {
      setState((prev) => {
        const value = typeof next === 'function' ? next(prev) : next
        try {
          window.localStorage.setItem(key, JSON.stringify(value))
        } catch {
          // Ignore storage quota/privacy-mode errors.
        }
        return value
      })
    },
    [key],
  )

  return [state, setChecked] as const
}

function Card({
  title,
  trailing,
  children,
}: {
  title: string
  trailing?: string
  children: React.ReactNode
}) {
  return (
    // No `height: 100%` here. A grid item already stretches to its row, so it
    // bought nothing — and WebKit resolved it against a higher ancestor on iPad.
    <Paper variant="outlined" sx={{ p: 2, borderColor: 'surface.border' }}>
      <Stack
        direction="row"
        sx={{
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 1,
          mb: 1.25,
        }}
      >
        <Typography sx={{ fontWeight: 600 }}>{title}</Typography>
        {trailing ? (
          <Chip
            size="small"
            label={trailing}
            sx={{ bgcolor: 'surface.subtle', flexShrink: 0 }}
          />
        ) : null}
      </Stack>
      {children}
    </Paper>
  )
}

function CardGrid({
  columns,
  children,
}: {
  columns: 2 | 3
  children: React.ReactNode
}) {
  return (
    <Box
      sx={{
        display: 'grid',
        gap: 1.5,
        gridTemplateColumns:
          columns === 2
            ? { xs: '1fr', sm: 'repeat(2, 1fr)' }
            : { xs: '1fr', md: 'repeat(3, 1fr)' },
      }}
    >
      {children}
    </Box>
  )
}

/**
 * The list is for working through, not reading, so the ticks are kept: you can
 * start it, go back to the chart, and pick up where you were. Clearing is
 * manual — a checklist that empties itself is one you stop trusting.
 */
function Checklist({
  items,
  content,
}: {
  items: ({ id: string } & { label: string; text: string })[]
  content: DisciplineContent
}) {
  const [plan, setPlan] = useState(() => {
    try {
      return localStorage.getItem('discipline-plan') ?? ''
    } catch {
      return ''
    }
  })
  function changePlan(value: string) {
    setPlan(value)
    try {
      localStorage.setItem('discipline-plan', value)
    } catch {
      /* Storage may be unavailable. */
    }
  }
  const [checked, setChecked] = usePersistedChecklist('discipline-checklist')
  const done = items.filter((item) => checked[item.id]).length

  return (
    <Paper variant="outlined" sx={{ p: 2, borderColor: 'surface.border' }}>
      <Stack
        direction="row"
        sx={{ alignItems: 'center', justifyContent: 'space-between', mb: 1 }}
      >
        <Typography variant="body2" color="text.secondary">
          {content.checklist.progress(done, items.length)}
        </Typography>
        <Button
          size="small"
          onClick={() => {
            changePlan('')
            setChecked({})
          }}
          disabled={done === 0 && !plan}
        >
          {content.checklist.reset}
        </Button>
      </Stack>

      <TextField
        fullWidth
        size="small"
        sx={{ mb: 1 }}
        label={content.checklist.plan}
        value={plan}
        onChange={(e) => changePlan(e.target.value)}
      />
      <Stack sx={{ gap: 0.5 }}>
        {items.map((item) => (
          <FormControlLabel
            key={item.id}
            control={
              <Checkbox
                size="small"
                checked={checked[item.id] ?? false}
                onChange={(e) =>
                  setChecked((prev) => ({
                    ...prev,
                    [item.id]: e.target.checked,
                  }))
                }
              />
            }
            sx={{ alignItems: 'flex-start', ml: 0, gap: 1 }}
            label={
              <Typography
                variant="body2"
                color="text.secondary"
                sx={{ py: 0.75 }}
              >
                <Box
                  component="span"
                  sx={{
                    color: 'text.primary',
                    fontWeight: 500,
                    textDecoration: checked[item.id] ? 'line-through' : 'none',
                  }}
                >
                  {item.label}
                  {content.labelJoin}
                </Box>
                {item.text}
              </Typography>
            }
          />
        ))}
      </Stack>
    </Paper>
  )
}

function Figure({
  label,
  value,
  color,
}: {
  label: string
  value: string
  color?: string
}) {
  return (
    <Box>
      <Typography variant="caption" color="text.secondary">
        {label}
      </Typography>
      <Typography
        sx={{
          fontWeight: 600,
          color: color ?? 'text.primary',
          ...numericFont,
        }}
      >
        {value}
      </Typography>
    </Box>
  )
}

function Sizer({ content }: { content: DisciplineContent }) {
  const zh = useLocale() === 'zh'
  const t = content.sizer
  const instIds = useWatchlistStore((state) => state.instIds)
  const [defaults, setDefaults] = useState<SizerDefaults>(readSizerDefaults)
  const [entry, setEntry] = useState('')
  const [stop, setStop] = useState('')
  const [target, setTarget] = useState('')
  const [fee, setFee] = useState('0')
  const [slippage, setSlippage] = useState('0')
  const [unavailable, setUnavailable] = useState(false)
  const [selectedSymbol, setSelectedSymbol] = useState('')

  const setEquity = useCallback((equity: string) => {
    setDefaults((prev) => {
      const next = { ...prev, equity }
      writeSizerDefaults(next)
      return next
    })
  }, [])

  const setRisk = useCallback((risk: string) => {
    setDefaults((prev) => {
      const next = { ...prev, risk }
      writeSizerDefaults(next)
      return next
    })
  }, [])

  const handlePickSymbol = useCallback((instId: string) => {
    setSelectedSymbol(instId)
    setEntry('')
    setStop('')
    setTarget('')
    setUnavailable(false)
    if (!instId) return
    const snap = getOkxTickerSnapshot(instId)
    const liveLast = snap?.last ? Number(snap.last.replace(/,/g, '')) : NaN
    if (Number.isFinite(liveLast) && liveLast > 0) {
      setEntry(String(liveLast))
    } else setUnavailable(true)
  }, [])

  const result = useMemo(
    () =>
      calculatePositionSize({
        feePercent: Number(fee),
        slippagePercent: Number(slippage),
        equity: Number(defaults.equity),
        riskPercent: Number(defaults.risk),
        entry: Number(entry),
        stop: Number(stop),
        target: target.trim() ? Number(target) : null,
      }),
    [defaults.equity, defaults.risk, entry, stop, target, fee, slippage],
  )

  const wrongTarget =
    !!result &&
    !!target &&
    (Number(target) <= 0 ||
      (result.side === 'long'
        ? Number(target) <= Number(entry)
        : Number(target) >= Number(entry)))
  const num = (value: number, digits = 2) =>
    value.toLocaleString(undefined, {
      maximumFractionDigits:
        value !== 0 && Math.abs(value) < 1
          ? Math.min(20, digits - Math.floor(Math.log10(Math.abs(value))))
          : digits,
      minimumFractionDigits: 0,
    })

  const field = (
    label: string,
    value: string,
    onChange: (v: string) => void,
  ) => (
    <TextField
      size="small"
      type="number"
      label={label}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      slotProps={{
        inputLabel: { shrink: true },
        htmlInput: { step: 'any', inputMode: 'decimal', min: 0 },
      }}
    />
  )

  return (
    <Paper
      id="sizer"
      variant="outlined"
      sx={{
        p: 2,
        borderColor: 'surface.border',
        scrollMarginTop: GUIDE_SCROLL_MARGIN,
      }}
    >
      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        sx={{
          alignItems: { xs: 'flex-start', sm: 'center' },
          justifyContent: 'space-between',
          gap: 1.25,
          mb: 1,
        }}
      >
        <Stack direction="row" sx={{ alignItems: 'center', gap: 1 }}>
          <Typography sx={{ fontWeight: 600 }}>
            {t.title} <CopySection id="sizer" />
          </Typography>
          {result && (
            <Chip
              size="small"
              label={result.side === 'long' ? t.sideLong : t.sideShort}
              sx={{
                height: 20,
                fontSize: 11,
                fontWeight: 600,
                color: result.side === 'long' ? 'market.up' : 'market.down',
                backgroundColor:
                  result.side === 'long'
                    ? 'market.upSurface'
                    : 'market.downSurface',
              }}
            />
          )}
        </Stack>

        {instIds.length > 0 && (
          <TextField
            select
            size="small"
            value={selectedSymbol}
            onChange={(e) => handlePickSymbol(e.target.value)}
            sx={{ minWidth: 214 }}
            slotProps={{
              select: { displayEmpty: true },
              input: { sx: { height: 32, fontSize: 12 } },
            }}
          >
            <MenuItem value="">
              <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>
                {t.fillFromWatchlist}
              </Typography>
            </MenuItem>
            {instIds.map((instId) => {
              const snap = getOkxTickerSnapshot(instId)
              const symbol = instId.split('-')[0]
              return (
                <MenuItem key={instId} value={instId} sx={{ fontSize: 12 }}>
                  <Stack
                    direction="row"
                    sx={{
                      width: '100%',
                      justifyContent: 'space-between',
                      gap: 1.5,
                    }}
                  >
                    <span>{symbol}</span>
                    {snap?.last && (
                      <Box
                        component="span"
                        sx={{ color: 'text.secondary', ...numericFont }}
                      >
                        {snap.last}
                      </Box>
                    )}
                  </Stack>
                </MenuItem>
              )
            })}
          </TextField>
        )}
      </Stack>

      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
        {t.intro}
      </Typography>

      <Box
        sx={{
          display: 'grid',
          gap: 1.5,
          gridTemplateColumns: {
            xs: '1fr 1fr',
            sm: 'repeat(3, 1fr)',
            md: 'repeat(5, 1fr)',
          },
        }}
      >
        {field(t.equity, defaults.equity, setEquity)}
        {field(t.risk, defaults.risk, setRisk)}
        {field(t.entry, entry, (v) => {
          setUnavailable(false)
          setEntry(v)
        })}
        {field(t.stop, stop, setStop)}
        {field(t.target, target, setTarget)}
        {field(t.fee, fee, setFee)}
        {field(t.slippage, slippage, setSlippage)}
      </Box>
      {unavailable && <Alert severity="warning">{t.unavailable}</Alert>}
      {wrongTarget && <Alert severity="error">{t.invalidTarget}</Alert>}
      {!wrongTarget &&
        result &&
        result.plannedR !== null &&
        result.plannedR <= 0 && <Alert severity="warning">{t.lowTarget}</Alert>}

      <Box
        sx={{
          mt: 2,
          p: 1.5,
          borderRadius: 1,
          bgcolor: 'surface.subtle',
          display: 'grid',
          gap: 1.5,
          gridTemplateColumns: result
            ? { xs: '1fr 1fr', sm: 'repeat(3, minmax(0,1fr))' }
            : '1fr',
        }}
      >
        {result ? (
          <>
            <Figure label={t.riskAmount} value={num(result.riskAmount)} />
            <Figure
              label={t.stopDistance}
              value={`${num(result.stopDistancePercent)}%`}
            />
            <Box sx={{ gridColumn: { xs: '1 / -1', sm: 'auto' } }}>
              <Figure label={t.size} value={num(result.size, 6)} />
            </Box>
            <Box sx={{ gridColumn: { xs: '1 / -1', sm: 'auto' } }}>
              <Figure label={t.costs} value={num(result.stopCosts)} />
            </Box>
            <Figure label={t.notional} value={num(result.notional)} />
            <Figure label={t.leverage} value={`${num(result.leverage, 2)}×`} />
          </>
        ) : (
          <Typography variant="body2" color="text.secondary">
            {entry && stop && defaults.equity && defaults.risk
              ? t.invalidInputs
              : t.incomplete}
          </Typography>
        )}
      </Box>

      {result &&
        !wrongTarget &&
        result.plannedR !== null &&
        result.plannedR > 0 && (
          <Box>
            <Stack
              direction="row"
              sx={{ justifyContent: 'space-between', mt: 1.5 }}
            >
              <Typography variant="caption">
                {zh ? '风险' : 'Risk'} · 1R
              </Typography>
              <Typography variant="caption">
                {zh ? '净收益' : 'Net reward'} · {num(result.plannedR)}R
              </Typography>
            </Stack>
            <Stack
              direction="row"
              aria-hidden
              sx={{
                mt: 0.5,
                gap: 0.5,
                height: 7,
                borderRadius: 1,
                overflow: 'hidden',
              }}
            >
              <Box sx={{ bgcolor: 'market.down', flex: 1 }} />
              <Box sx={{ bgcolor: 'market.up', flex: result.plannedR }} />
            </Stack>
          </Box>
        )}
      {result && (result.rTargets.length > 0 || result.plannedR !== null) && (
        <Stack
          direction="row"
          sx={{
            mt: 1.5,
            gap: 1.5,
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          {result.rTargets.length > 0 && (
            <Stack
              direction="row"
              sx={{ gap: 0.75, flexWrap: 'wrap', alignItems: 'center' }}
            >
              <Typography variant="caption" color="text.secondary">
                {t.rTargetsLabel}
              </Typography>
              {result.rTargets.map((level) => (
                <Chip
                  key={level.multiple}
                  size="small"
                  label={`${level.multiple}R · ${num(level.price, 6)} (+${num(level.profit)})`}
                  sx={{
                    height: 22,
                    fontSize: 11,
                    bgcolor: 'surface.subtle',
                    ...numericFont,
                  }}
                />
              ))}
            </Stack>
          )}

          {!wrongTarget &&
            result.plannedR !== null &&
            result.plannedProfit !== null && (
              <Figure
                label={t.plannedRewardLabel}
                value={`${result.plannedR > 0 ? '+' : ''}${num(result.plannedR, 2)}R (${result.plannedProfit > 0 ? '+' : ''}${num(result.plannedProfit)})`}
                color={result.plannedR > 0 ? 'market.up' : 'market.down'}
              />
            )}
        </Stack>
      )}

      <Typography
        variant="caption"
        color="text.secondary"
        sx={{ mt: 1.5, display: 'block' }}
      >
        {t.note}
      </Typography>
    </Paper>
  )
}

function BlockView({
  block,
  content,
}: {
  block: Block
  content: DisciplineContent
}) {
  const labelJoin = content.labelJoin

  switch (block.kind) {
    case 'paragraph':
      return (
        <Typography variant="body2" color="text.secondary">
          {block.text}
        </Typography>
      )

    case 'steps':
      return (
        <CardGrid columns={2}>
          {block.items.map((item, i) => (
            <Card key={item.title} title={item.title} trailing={String(i + 1)}>
              <Typography variant="body2" color="text.secondary">
                {item.body}
              </Typography>
            </Card>
          ))}
        </CardGrid>
      )

    case 'table':
      return (
        <GuideSimpleTable
          headers={block.headers}
          rows={block.rows}
          minWidthExtra={160}
          subjectMaxWidth={220}
        />
      )

    case 'subTable':
      return (
        <Paper variant="outlined" sx={{ p: 2, borderColor: 'surface.border' }}>
          <Typography sx={{ fontWeight: 600, mb: 1.25 }}>
            {block.title}
          </Typography>
          <GuideSimpleTable
            headers={block.headers}
            rows={block.rows}
            minWidthExtra={160}
            subjectMaxWidth={220}
          />
        </Paper>
      )

    case 'recipes':
      return (
        <CardGrid columns={2}>
          {block.items.map((item) => (
            <Card key={item.title} title={item.title}>
              <Stack sx={{ gap: 1 }}>
                {item.lines.map((line) => (
                  <Typography
                    key={line.label}
                    variant="body2"
                    color="text.secondary"
                  >
                    <Box
                      component="span"
                      sx={{ color: 'text.primary', fontWeight: 500 }}
                    >
                      {line.label}
                      {labelJoin}
                    </Box>
                    {line.text}
                  </Typography>
                ))}
              </Stack>
            </Card>
          ))}
        </CardGrid>
      )

    case 'rules':
      return (
        <CardGrid columns={block.items.length >= 3 ? 3 : 2}>
          {block.items.map((item) => (
            <Card key={item.title} title={item.title}>
              <GuideBullets items={item.items} plain />
            </Card>
          ))}
        </CardGrid>
      )

    case 'note':
      return (
        <Alert severity="info" variant="outlined">
          <Typography sx={{ fontWeight: 600, mb: 0.5 }}>
            {block.title}
          </Typography>
          <GuideBullets items={block.items} plain />
        </Alert>
      )

    case 'checklist':
      return <Checklist items={block.items} content={content} />

    case 'sizer':
      return <Sizer content={content} />
  }
}

function SectionView({
  section,
  content,
}: {
  section: Section
  content: DisciplineContent
}) {
  const zh = useLocale() === 'zh'
  return (
    <Stack
      id={section.id}
      component="section"
      sx={{
        gap: 1.5,
        scrollMarginTop: GUIDE_SCROLL_MARGIN,
      }}
    >
      <Typography variant="h5" component="h2" sx={{ fontWeight: 600 }}>
        {section.group && (
          <Typography
            component="span"
            sx={{ display: 'block' }}
            variant="overline"
            color="primary.main"
          >
            {section.group}
          </Typography>
        )}
        {section.title} <CopySection id={section.id} />
      </Typography>
      {section.id === 'indicators' && (
        <GuideLinks
          links={[
            ['/indicators#atr', 'ATR'],
            ['/indicators#rsi', 'RSI'],
            ['/indicators#macd', 'MACD'],
          ]}
        />
      )}
      {section.id === 'structure' && (
        <GuideLinks
          links={[
            ['/theories#structure', zh ? '市场结构' : 'Market structure'],
            ['/theories#case', zh ? '同图对照' : 'Chart study'],
          ]}
        />
      )}
      {section.blocks.map((block, i) => (
        <BlockView key={i} block={block} content={content} />
      ))}
    </Stack>
  )
}

/**
 * Chart-reading and risk rules as a readable board with in-page contents. The
 * words live in `i18n/discipline`, which the markdown under `docs/` is printed
 * from as well — the page and the file cannot drift apart because there is
 * only one copy of them.
 */
function TradingDisciplineView({ content }: { content: DisciplineContent }) {
  const entries = useMemo(
    () =>
      content.sections.flatMap((s) => [
        { id: s.id, label: s.label, group: s.group },
        ...(s.blocks.some((b) => b.kind === 'sizer')
          ? [{ id: 'sizer', label: content.sizer.title, nested: true }]
          : []),
      ]),
    [content],
  )

  return (
    <GuideLayout tocLabel={content.tocLabel} entries={entries}>
      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        sx={{
          alignItems: { xs: 'flex-start', sm: 'flex-end' },
          justifyContent: 'space-between',
          gap: 1.5,
        }}
      >
        <Stack sx={{ gap: 1 }}>
          <Typography variant="h4" component="h1" sx={{ fontWeight: 700 }}>
            {content.title}
          </Typography>
          <Typography color="text.secondary">{content.lede}</Typography>
        </Stack>

        <Stack direction="row" sx={{ gap: 1, flexShrink: 0, flexWrap: 'wrap' }}>
          <Button
            size="small"
            variant="outlined"
            startIcon={<ChecklistRoundedIcon sx={{ fontSize: 16 }} />}
            onClick={() => scrollToGuideId('pre-trade')}
          >
            {content.sizer.quickJumpChecklist}
          </Button>
          <Button
            size="small"
            variant="outlined"
            startIcon={<CalculateOutlinedIcon sx={{ fontSize: 16 }} />}
            onClick={() => scrollToGuideId('sizer')}
          >
            {content.sizer.quickJumpSizer}
          </Button>
        </Stack>
      </Stack>

      <Box
        sx={{
          display: 'grid',
          gap: 1.5,
          gridTemplateColumns: { xs: '1fr 1fr', sm: 'repeat(4, 1fr)' },
        }}
      >
        {content.stats.map((stat) => (
          <GuideStatCard
            key={stat.label}
            value={stat.value}
            label={stat.label}
          />
        ))}
      </Box>

      <Alert severity="warning" variant="outlined">
        {content.principle}
      </Alert>

      {content.sections.map((section) => (
        <Stack key={section.id} sx={{ gap: 3 }}>
          {section.group && section.id !== 'flow' ? <Divider /> : null}
          <SectionView section={section} content={content} />
        </Stack>
      ))}

      <Paper variant="outlined" sx={{ p: 2.5, borderColor: 'surface.border' }}>
        <Typography variant="subtitle2" color="text.secondary" sx={{ mb: 1 }}>
          {content.closing.label}
        </Typography>
        <Typography
          variant="h6"
          sx={{ fontWeight: 600, color: 'primary.main', mb: 1.5 }}
        >
          {content.closing.oneLiner}
        </Typography>
        <Stack direction="row" sx={{ gap: 1, flexWrap: 'wrap' }}>
          {content.closing.chips.map((label) => (
            <Chip
              key={label}
              size="small"
              label={label}
              sx={{ bgcolor: 'surface.subtle' }}
            />
          ))}
        </Stack>
      </Paper>

      {content.related ? <GuideRelatedCard related={content.related} /> : null}

      <Typography variant="caption" color="text.disabled">
        {content.closing.disclaimer}
      </Typography>
    </GuideLayout>
  )
}

export default function TradingDiscipline() {
  const content = useDisciplineContent()
  if (!content) return null
  return <TradingDisciplineView content={content} />
}
