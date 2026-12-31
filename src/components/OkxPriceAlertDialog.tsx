import {
  Box,
  Button,
  ButtonBase,
  Dialog,
  DialogContent,
  DialogActions,
  DialogTitle,
  Divider,
  IconButton,
  Stack,
  TextField,
  Typography,
} from '@mui/material'
import EditOutlined from '@mui/icons-material/EditOutlined'
import TrendingUpRounded from '@mui/icons-material/TrendingUpRounded'
import TrendingDownRounded from '@mui/icons-material/TrendingDownRounded'
import CloseIcon from '@mui/icons-material/Close'
import { type FormEvent, useMemo, useRef, useState } from 'react'

import { useDialogViewport } from '../hooks/useDialogViewport'
import useOkxTicker from '../hooks/useOkxTicker'
import {
  type PriceAlertDirection,
  type PriceAlertRule,
  useAlertStore,
} from '../store/useAlertStore'
import { useOkxMarketStore } from '../store/useOkxMarketStore'
import { formatNumber } from '../utils'
import {
  buildQuickPriceLevels,
  type QuickPriceLevel,
} from '../utils/detailChartHelpers'
import { numericFont } from '../fonts'
import { useMessages } from '../i18n'

import { usePriceRuleRemoval } from './usePriceRuleRemoval'
import SymbolAvatar from './SymbolAvatar'

const QUICK_OFFSETS = [-5, -2, 2, 5] as const

/** Keeps percentage-offset presets at the live price's own decimal precision. */
function roundToPrecision(value: number, reference: string) {
  const decimals = reference.includes('.') ? reference.split('.')[1].length : 0
  return value.toFixed(Math.min(decimals, 8))
}

export default function OkxPriceAlertDialog({
  instId,
  initialRule,
  open,
  onClose,
}: {
  instId: string
  initialRule?: PriceAlertRule
  open: boolean
  onClose: () => void
}) {
  const t = useMessages()
  const ticker = useOkxTicker(instId)
  const dailyStats = useOkxMarketStore((state) => state.dailyStats[instId])
  const allRules = useAlertStore((state) => state.priceRules)
  const addPriceRule = useAlertStore((state) => state.addPriceRule)
  const { remove, feedback } = usePriceRuleRemoval()
  const viewportRef = useDialogViewport(open)
  const updatePriceRule = useAlertStore((s) => s.updatePriceRule)
  const [editing, setEditing] = useState(initialRule?.id)
  const [showNote, setShowNote] = useState(!!initialRule?.note)
  const expired = !!editing && !allRules.some((r) => r.id === editing)

  const rules = useMemo(
    () => allRules.filter((rule) => rule.instId === instId),
    [allRules, instId],
  )

  const targetInput = useRef<HTMLInputElement>(null)
  const [priceInput, setPriceInput] = useState(
    initialRule ? String(initialRule.price) : '',
  )
  const [direction, setDirection] = useState<PriceAlertDirection>(
    initialRule?.direction ?? 'above',
  )
  const [directionManual, setDirectionManual] = useState(!!initialRule)
  const [customNote, setCustomNote] = useState<string | null>(
    initialRule?.note ?? null,
  )
  const [presetNote, setPresetNote] = useState('')
  const note = customNote ?? presetNote

  const startEdit = (rule?: PriceAlertRule) => {
    setEditing(rule?.id)
    setPriceInput(rule ? String(rule.price) : '')
    setDirection(rule?.direction ?? 'above')
    setDirectionManual(!!rule)
    setShowNote(!!rule?.note)
    setCustomNote(rule?.note ?? null)
    setPresetNote('')
    if (rule)
      requestAnimationFrame(() => {
        targetInput.current?.focus()
        targetInput.current?.select()
      })
  }

  const livePrice = Number(ticker.last)
  const hasLivePrice =
    ticker.last !== '' && Number.isFinite(livePrice) && livePrice > 0
  const parsedPrice = Number(priceInput)
  const validPrice =
    priceInput.trim() !== '' && Number.isFinite(parsedPrice) && parsedPrice > 0

  const symbol = instId.split('-')[0]

  const directionOptions = [
    { value: 'above', label: t.priceAlert.above, Icon: TrendingUpRounded },
    { value: 'below', label: t.priceAlert.below, Icon: TrendingDownRounded },
  ] as const

  const handlePriceChange = (raw: string) => {
    setPresetNote('')
    setPriceInput(raw)
    if (directionManual || !hasLivePrice) return
    const num = Number(raw)
    if (Number.isFinite(num) && num > 0) {
      setDirection(num >= livePrice ? 'above' : 'below')
    }
  }

  const handlePreset = (offsetPercent: number) => {
    if (!hasLivePrice) return
    setPresetNote('')
    const next = livePrice * (1 + offsetPercent / 100)
    setPriceInput(roundToPrecision(next, ticker.last))
    setDirection(offsetPercent > 0 ? 'above' : 'below')
    setDirectionManual(false)
  }

  const quickLevels = useMemo(
    () =>
      buildQuickPriceLevels({
        daily: dailyStats,
        high24h: Number(ticker.high24h),
        low24h: Number(ticker.low24h),
        labels: {
          high24h: t.priceAlert.levelHigh24h,
          low24h: t.priceAlert.levelLow24h,
          high7d: t.priceAlert.levelHigh7d,
          low7d: t.priceAlert.levelLow7d,
          high30d: t.priceAlert.levelHigh30d,
          low30d: t.priceAlert.levelLow30d,
        },
      }),
    [dailyStats, ticker.high24h, ticker.low24h, t.priceAlert],
  )

  const handleQuickLevel = (level: QuickPriceLevel) => {
    setPriceInput(String(level.price))
    setPresetNote(level.note)
    if (hasLivePrice) {
      setDirection(level.price >= livePrice ? 'above' : 'below')
      setDirectionManual(false)
    }
  }

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    if (!validPrice || expired) return
    const values = { price: parsedPrice, direction, note }
    if (editing) {
      updatePriceRule(editing, values)
      if (initialRule) {
        onClose()
        return
      }
    } else addPriceRule({ instId, ...values })
    startEdit()
    targetInput.current?.focus()
  }

  const distanceText = (target: number) => {
    if (!hasLivePrice) return null
    const pct = ((target - livePrice) / livePrice) * 100
    return `${pct > 0 ? '+' : ''}${pct.toFixed(1)}%`
  }

  return (
    <Dialog
      slotProps={{
        container: {
          ref: viewportRef,
          sx: { position: 'relative', height: '100dvh' },
        },
        paper: { sx: { maxHeight: 'calc(100% - 24px)' } },
      }}
      open={open}
      onClose={onClose}
      fullWidth
      maxWidth="xs"
    >
      <Box
        component="form"
        onSubmit={handleSubmit}
        sx={{ display: 'flex', flexDirection: 'column', minHeight: 0 }}
      >
        <DialogTitle
          sx={{
            px: { xs: 2, sm: 3 },
            pt: 2.5,
            pb: 1.5,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 1.5,
          }}
        >
          <Stack direction="row" sx={{ alignItems: 'center', gap: 1.25 }}>
            <SymbolAvatar instId={instId} size={32} />
            <Stack>
              <Typography
                sx={{ fontSize: 16, fontWeight: 600, lineHeight: 1.2 }}
              >
                {t.priceAlert.title(symbol)}
              </Typography>
              {hasLivePrice && (
                <Typography
                  sx={{
                    fontSize: 12,
                    color: 'text.secondary',
                    ...numericFont,
                  }}
                >
                  {t.priceAlert.currentPrice(ticker.last)}
                </Typography>
              )}
            </Stack>
          </Stack>
          <IconButton
            size="small"
            aria-label={t.common.close}
            onClick={onClose}
            sx={{ color: 'text.secondary' }}
          >
            <CloseIcon sx={{ fontSize: 18 }} />
          </IconButton>
        </DialogTitle>

        <DialogContent sx={{ pb: 1, pt: 0.5, overscrollBehavior: 'contain' }}>
          <Stack
            sx={{
              gap: 1.75,
            }}
          >
            <Box
              role="group"
              aria-label={t.priceAlert.direction}
              sx={{
                display: 'flex',
                p: 0.5,
                gap: 0.5,
                bgcolor: 'surface.subtle',
                borderRadius: '12px',
              }}
            >
              {directionOptions.map(({ value, label, Icon }) => {
                const active = direction === value
                const color = value === 'above' ? 'market.up' : 'market.down'
                return (
                  <ButtonBase
                    key={value}
                    aria-pressed={active}
                    onClick={() => {
                      setDirection(value)
                      setDirectionManual(true)
                    }}
                    sx={{
                      flex: 1,
                      gap: 0.75,
                      minHeight: 36,
                      borderRadius: '9px',
                      fontSize: 14,
                      fontWeight: 600,
                      color: active ? color : 'text.secondary',
                      bgcolor: active ? 'background.paper' : 'transparent',
                      '&:hover': { color },
                      '&.Mui-focusVisible': {
                        outline: '2px solid currentColor',
                      },
                    }}
                  >
                    <Icon sx={{ fontSize: 19 }} />
                    {label}
                  </ButtonBase>
                )
              })}
            </Box>
            <Stack sx={{ gap: 1 }}>
              <Stack
                direction="row"
                sx={{ alignItems: 'center', justifyContent: 'space-between' }}
              >
                <Typography
                  component="label"
                  htmlFor="alert-target"
                  variant="subtitle2"
                >
                  {t.priceAlert.targetLabel}
                </Typography>
                {validPrice && hasLivePrice && (
                  <Typography
                    sx={{
                      ...numericFont,
                      fontSize: 13,
                      color:
                        parsedPrice >= livePrice ? 'market.up' : 'market.down',
                    }}
                  >
                    {distanceText(parsedPrice)}
                  </Typography>
                )}
              </Stack>
              <TextField
                id="alert-target"
                inputRef={targetInput}
                autoFocus
                fullWidth
                size="small"
                value={priceInput}
                onChange={(event) => handlePriceChange(event.target.value)}
                placeholder={
                  hasLivePrice ? ticker.last : t.priceAlert.targetPlaceholder
                }
                error={!!priceInput && !validPrice}
                helperText={
                  priceInput && !validPrice ? t.priceAlert.invalidPrice : null
                }
                slotProps={{ htmlInput: { inputMode: 'decimal' } }}
                sx={{
                  '& input': { ...numericFont, fontSize: 20, fontWeight: 500 },
                }}
              />
              {hasLivePrice && (
                <Box
                  sx={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(4,1fr)',
                    gap: 1,
                  }}
                >
                  {QUICK_OFFSETS.map((offset) => (
                    <ButtonBase
                      key={offset}
                      onClick={() => handlePreset(offset)}
                      sx={{
                        ...presetStyle,
                        ...numericFont,
                        color: offset > 0 ? 'market.up' : 'market.down',
                        fontSize: 13,
                      }}
                    >
                      {offset > 0 ? '+' : ''}
                      {offset}%
                    </ButtonBase>
                  ))}
                </Box>
              )}
              {quickLevels.length > 0 && (
                <Box
                  sx={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(2,minmax(0,1fr))',
                    gap: 1,
                  }}
                >
                  {quickLevels.map((level) => (
                    <ButtonBase
                      key={level.key}
                      onClick={() => handleQuickLevel(level)}
                      sx={{
                        ...presetStyle,
                        px: 1.25,
                        gap: 0.5,
                        justifyContent: 'space-between',
                        flexWrap: 'wrap',
                        py: 0.75,
                        color:
                          validPrice && parsedPrice === level.price
                            ? 'primary.main'
                            : 'text.primary',
                      }}
                    >
                      <Typography
                        component="span"
                        sx={{ fontSize: 12, color: 'text.secondary' }}
                      >
                        {level.label}
                      </Typography>
                      <Typography
                        component="span"
                        sx={{
                          ...numericFont,
                          fontSize: 12,
                          overflowWrap: 'anywhere',
                        }}
                      >
                        {level.price}
                      </Typography>
                    </ButtonBase>
                  ))}
                </Box>
              )}
            </Stack>
            {showNote || note ? (
              <TextField
                fullWidth
                size="small"
                value={note}
                onFocus={() => setShowNote(true)}
                onChange={(event) => setCustomNote(event.target.value)}
                placeholder={t.priceAlert.notePlaceholder}
                slotProps={{
                  htmlInput: {
                    maxLength: 40,
                    'aria-label': t.priceAlert.notePlaceholder,
                  },
                }}
              />
            ) : (
              <Button
                sx={{ alignSelf: 'flex-start', color: 'text.secondary' }}
                size="small"
                onClick={() => setShowNote(true)}
              >
                + {t.priceAlert.addNote}
              </Button>
            )}
            {!initialRule && rules.length > 0 && (
              <>
                <Divider />
                <Stack sx={{ gap: 0.75 }}>
                  <Typography
                    sx={{
                      fontSize: 12,
                      fontWeight: 600,
                      color: 'text.secondary',
                    }}
                  >
                    {t.priceAlert.activeCount(rules.length)}
                  </Typography>
                  {rules.map((rule) => {
                    const dist = distanceText(rule.price)
                    return (
                      <Stack
                        key={rule.id}
                        direction="row"
                        sx={(theme) => ({
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 1,
                          px: 1.25,
                          py: 0.75,
                          borderRadius: '10px',
                          backgroundColor: theme.vars.palette.surface.subtle,
                        })}
                      >
                        <Box sx={{ minWidth: 0 }}>
                          <Stack
                            direction="row"
                            sx={{ alignItems: 'baseline', gap: 1 }}
                          >
                            <Typography
                              sx={{
                                fontSize: 13,
                                fontWeight: 600,
                                color: 'signal.main',
                                ...numericFont,
                              }}
                            >
                              {t.priceAlert.ruleShort(
                                rule.direction === 'above',
                                formatNumber(rule.price, 8),
                              )}
                            </Typography>
                            {dist && (
                              <Typography
                                sx={{
                                  fontSize: 11,
                                  color: 'text.secondary',
                                  ...numericFont,
                                }}
                              >
                                {dist}
                              </Typography>
                            )}
                          </Stack>
                          {rule.note && (
                            <Typography
                              noWrap
                              sx={{ fontSize: 11, color: 'text.secondary' }}
                            >
                              {rule.note}
                            </Typography>
                          )}
                        </Box>
                        <Stack direction="row">
                          <IconButton
                            aria-label={t.priceAlert.edit}
                            onClick={() => startEdit(rule)}
                          >
                            <EditOutlined sx={{ fontSize: 18 }} />
                          </IconButton>
                          <IconButton
                            aria-label={t.priceAlert.delete}
                            onClick={() => {
                              remove(rule.id)
                              if (editing === rule.id) startEdit()
                            }}
                            sx={{ color: 'text.secondary', p: 0.5 }}
                          >
                            <CloseIcon sx={{ fontSize: 18 }} />
                          </IconButton>
                        </Stack>
                      </Stack>
                    )
                  })}
                </Stack>
              </>
            )}
          </Stack>
        </DialogContent>
        {expired && (
          <Typography
            role="alert"
            sx={{ px: 2, fontSize: 13, color: 'error.main' }}
          >
            {t.priceAlert.expired}
          </Typography>
        )}
        <DialogActions
          sx={{ borderTop: 1, borderColor: 'divider', flexShrink: 0, py: 1.5 }}
        >
          {editing && (
            <Button
              variant="outlined"
              onClick={() => (initialRule ? onClose() : startEdit())}
            >
              {t.common.cancel}
            </Button>
          )}
          <Button
            type="submit"
            variant="contained"
            disabled={!validPrice || expired}
          >
            {editing ? t.priceAlert.save : t.priceAlert.add}
          </Button>
        </DialogActions>
      </Box>
      {feedback && (
        <Box
          sx={{
            '& .MuiSnackbar-root': {
              position: 'absolute',
              bottom: 76,
              left: 8,
              right: 8,
              transform: 'none',
              justifyContent: 'center',
            },
          }}
        >
          {feedback}
        </Box>
      )}
    </Dialog>
  )
}

const presetStyle = {
  minHeight: 34,
  borderRadius: '8px',
  fontWeight: 500,
  bgcolor: 'surface.subtle',
  '&:hover': { bgcolor: 'action.hover' },
  '&.Mui-focusVisible': { outline: '2px solid currentColor' },
}
