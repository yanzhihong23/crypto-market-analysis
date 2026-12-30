import {
  Box,
  Button,
  ButtonBase,
  Dialog,
  DialogContent,
  DialogTitle,
  Divider,
  IconButton,
  Stack,
  TextField,
  Typography,
} from '@mui/material'
import TrendingUpRounded from '@mui/icons-material/TrendingUpRounded'
import TrendingDownRounded from '@mui/icons-material/TrendingDownRounded'
import CloseIcon from '@mui/icons-material/Close'
import { type FormEvent, useEffect, useMemo, useRef, useState } from 'react'

import useOkxTicker from '../hooks/useOkxTicker'
import { type PriceAlertDirection, useAlertStore } from '../store/useAlertStore'
import { useOkxMarketStore } from '../store/useOkxMarketStore'
import { formatNumber } from '../utils'
import {
  buildQuickPriceLevels,
  type QuickPriceLevel,
} from '../utils/detailChartHelpers'
import { numericFont } from '../fonts'
import { useMessages } from '../i18n'

import SymbolAvatar from './SymbolAvatar'

const QUICK_OFFSETS = [-5, -2, 2, 5] as const

/** Keeps percentage-offset presets at the live price's own decimal precision. */
function roundToPrecision(value: number, reference: string) {
  const decimals = reference.includes('.') ? reference.split('.')[1].length : 0
  return value.toFixed(Math.min(decimals, 8))
}

export default function OkxPriceAlertDialog({
  instId,
  open,
  onClose,
}: {
  instId: string
  open: boolean
  onClose: () => void
}) {
  const t = useMessages()
  const ticker = useOkxTicker(instId)
  const dailyStats = useOkxMarketStore((state) => state.dailyStats[instId])
  const allRules = useAlertStore((state) => state.priceRules)
  const addPriceRule = useAlertStore((state) => state.addPriceRule)
  const removePriceRule = useAlertStore((state) => state.removePriceRule)

  const rules = useMemo(
    () => allRules.filter((rule) => rule.instId === instId),
    [allRules, instId],
  )

  const targetInput = useRef<HTMLInputElement>(null)
  const [priceInput, setPriceInput] = useState('')
  const [direction, setDirection] = useState<PriceAlertDirection>('above')
  const [directionManual, setDirectionManual] = useState(false)
  const [customNote, setCustomNote] = useState<string | null>(null)
  const [presetNote, setPresetNote] = useState('')
  const note = customNote ?? presetNote

  useEffect(() => {
    if (open) {
      setPriceInput('')
      setDirection('above')
      setDirectionManual(false)
      setCustomNote(null)
      setPresetNote('')
    }
  }, [open, instId])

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
    if (!validPrice) return
    addPriceRule({
      instId,
      price: parsedPrice,
      direction,
      note,
    })
    targetInput.current?.focus()
    setPriceInput('')
    setCustomNote(null)
    setPresetNote('')
    setDirectionManual(false)
  }

  const distanceText = (target: number) => {
    if (!hasLivePrice) return null
    const pct = ((target - livePrice) / livePrice) * 100
    return `${pct > 0 ? '+' : ''}${pct.toFixed(1)}%`
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      fullWidth
      maxWidth="xs"
      slotProps={{
        paper: {
          sx: (theme) => ({
            border: `1px solid ${theme.vars.palette.surface.border}`,
            m: { xs: 1.5, sm: 4 },
            width: { xs: 'calc(100% - 24px)', sm: '100%' },
            backgroundImage: 'none',
          }),
        },
      }}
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

        <DialogContent sx={{ px: { xs: 2, sm: 3 }, pb: 3, pt: 0.5 }}>
          <Stack
            sx={{
              gap: 1.75,
              '& .MuiOutlinedInput-root': { borderRadius: '10px' },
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
            <TextField
              fullWidth
              size="small"
              value={note}
              onChange={(event) => setCustomNote(event.target.value)}
              placeholder={t.priceAlert.notePlaceholder}
              slotProps={{
                htmlInput: {
                  maxLength: 40,
                  'aria-label': t.priceAlert.notePlaceholder,
                },
              }}
            />
            <Button
              type="submit"
              variant="contained"
              fullWidth
              disabled={!validPrice}
              sx={{
                minHeight: 44,
                borderRadius: '10px',
                '&.Mui-disabled': {
                  color: 'text.secondary',
                  bgcolor: 'surface.subtle',
                },
              }}
            >
              {t.priceAlert.add}
            </Button>
            {rules.length > 0 && (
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
                        <IconButton
                          size="small"
                          aria-label={t.priceAlert.delete}
                          onClick={() => removePriceRule(rule.id)}
                          sx={{ color: 'text.secondary', p: 0.5 }}
                        >
                          <CloseIcon sx={{ fontSize: 15 }} />
                        </IconButton>
                      </Stack>
                    )
                  })}
                </Stack>
              </>
            )}
          </Stack>
        </DialogContent>
      </Box>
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
