import {
  Autocomplete,
  Box,
  ButtonBase,
  Drawer,
  IconButton,
  InputAdornment,
  Stack,
  Tab,
  Tabs,
  TextField,
  Typography,
} from '@mui/material'
import ArrowBackRounded from '@mui/icons-material/ArrowBackRounded'
import CloseRounded from '@mui/icons-material/CloseRounded'
import EditOutlined from '@mui/icons-material/EditOutlined'
import DeleteOutlineRounded from '@mui/icons-material/DeleteOutlineRounded'
import NotificationsNoneRounded from '@mui/icons-material/NotificationsNoneRounded'
import SearchRounded from '@mui/icons-material/SearchRounded'
import SettingsOutlined from '@mui/icons-material/SettingsOutlined'
import { Suspense, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router'

import { useMessages } from '../i18n'
import { numericFont } from '../fonts'
import { useAlertStore, type PriceAlertRule } from '../store/useAlertStore'
import { openOkxDetail } from '../store/useOkxDetailStore'
import { useWatchlistStore } from '../store/useWatchlistStore'
import { formatNumber } from '../utils'
import { lazyPage } from '../utils/lazyPage'

import { usePriceRuleRemoval } from './usePriceRuleRemoval'
import AlertHistory from './AlertHistory'
import AlertSettings from './AlertSettings'
import SymbolAvatar from './SymbolAvatar'

const PriceDialog = lazyPage(() => import('./OkxPriceAlertDialog'))

export default function AlertCenterDrawer({
  open,
  onClose,
  onExited,
}: {
  open: boolean
  onClose: () => void
  onExited: () => void
}) {
  const t = useMessages()
  const alerts = useAlertStore((s) => s.alerts)
  const rules = useAlertStore((s) => s.priceRules)
  const [query, setQuery] = useState('')
  const ticker = query.trim().toUpperCase()
  const panel = useRef<HTMLDivElement>(null)
  const matches = ({ instId }: { instId: string }) =>
    (ticker.includes('-') ? instId : instId.split('-')[0])
      .toUpperCase()
      .includes(ticker)
  const visibleAlerts = ticker ? alerts.filter(matches) : alerts
  const updateQuery = (value: string) => {
    setQuery(value)
    if (panel.current) panel.current.scrollTop = 0
  }
  const [tab, setTab] = useState(0)
  const [settings, setSettings] = useState(false)
  const navigate = useNavigate()
  const location = useLocation()
  const openDetail = (instId: string) => {
    onClose()
    openOkxDetail(instId)
    if (location.pathname !== '/') void navigate('/')
  }
  return (
    <Drawer
      open={open}
      anchor="right"
      onClose={onClose}
      slotProps={{
        transition: { appear: true, onExited },
        backdrop: {
          sx: { backdropFilter: 'none', bgcolor: 'rgba(5,10,22,.24)' },
        },
        paper: {
          'aria-labelledby': 'alerts-title',
          sx: {
            width: { xs: '100%', sm: 424 },
            maxWidth: '100%',
            backgroundImage: 'none',
            borderLeft: 1,
            borderColor: 'divider',
            pt: 'env(safe-area-inset-top)',
            pb: 'env(safe-area-inset-bottom)',
            '& .MuiIconButton-root': { color: 'text.secondary' },
            '& .MuiButtonBase-root.Mui-focusVisible': {
              outline: '2px solid',
              outlineColor: 'primary.main',
              outlineOffset: -2,
            },
          },
        },
      }}
    >
      <Stack
        direction="row"
        sx={{ px: 2, py: 1.5, gap: 0.5, alignItems: 'center' }}
      >
        {settings ? (
          <IconButton
            aria-label={t.alerts.back}
            onClick={() => setSettings(false)}
          >
            <ArrowBackRounded />
          </IconButton>
        ) : (
          <NotificationsNoneRounded sx={{ mx: 0.75, color: 'primary.main' }} />
        )}
        <Typography
          id="alerts-title"
          component="h2"
          sx={{ flex: 1, fontSize: 18, fontWeight: 600 }}
        >
          {settings ? t.alerts.settings : t.alerts.title}
        </Typography>
        {!settings && (
          <IconButton
            aria-label={t.alerts.settings}
            onClick={() => setSettings(true)}
          >
            <SettingsOutlined sx={{ fontSize: 21 }} />
          </IconButton>
        )}
        <IconButton aria-label={t.common.close} onClick={onClose}>
          <CloseRounded />
        </IconButton>
      </Stack>
      {settings ? (
        <Box sx={{ overflowY: 'auto', borderTop: 1, borderColor: 'divider' }}>
          <AlertSettings />
        </Box>
      ) : (
        <>
          <Tabs
            aria-label={t.alerts.title}
            variant="fullWidth"
            value={tab}
            onChange={(_, value: number) => setTab(value)}
            sx={{ borderBottom: 1, borderColor: 'divider', flexShrink: 0 }}
          >
            {[t.alerts.history, t.priceAlert.action].map((label, index) => (
              <Tab
                key={label}
                id={'alerts-tab-' + index}
                aria-controls="alerts-panel"
                label={
                  <Stack
                    component="span"
                    direction="row"
                    sx={{ alignItems: 'center', gap: 1 }}
                  >
                    {label}
                    <Box
                      component="span"
                      sx={{
                        ...numericFont,
                        fontSize: 12,
                        px: 0.875,
                        py: 0.25,
                        bgcolor: 'surface.subtle',
                        borderRadius: 2,
                      }}
                    >
                      {index === 0 ? visibleAlerts.length : rules.length}
                    </Box>
                  </Stack>
                }
              />
            ))}
          </Tabs>
          {tab === 0 && (alerts.length > 0 || query) && (
            <Box sx={{ px: 2.5, pt: 2 }}>
              <TextField
                fullWidth
                size="small"
                type="text"
                value={query}
                onChange={(e) => updateQuery(e.target.value)}
                placeholder={t.alerts.filterTicker}
                onKeyDown={(e) => {
                  if (
                    e.key === 'Escape' &&
                    query &&
                    !e.nativeEvent.isComposing
                  ) {
                    e.stopPropagation()
                    updateQuery('')
                  }
                }}
                slotProps={{
                  htmlInput: {
                    'aria-label': t.alerts.filterTicker,
                    autoComplete: 'off',
                    spellCheck: false,
                    autoCapitalize: 'characters',
                  },
                  input: {
                    startAdornment: (
                      <InputAdornment position="start">
                        <SearchRounded
                          sx={{ fontSize: 19, color: 'text.secondary' }}
                        />
                      </InputAdornment>
                    ),
                    endAdornment: query ? (
                      <InputAdornment position="end">
                        <IconButton
                          edge="end"
                          size="small"
                          aria-label={t.alerts.clearTicker}
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => updateQuery('')}
                        >
                          <CloseRounded fontSize="small" />
                        </IconButton>
                      </InputAdornment>
                    ) : null,
                  },
                }}
              />
            </Box>
          )}
          <Box
            ref={panel}
            key={tab}
            role="tabpanel"
            id="alerts-panel"
            aria-labelledby={'alerts-tab-' + tab}
            sx={{
              overflowY: 'auto',
              overscrollBehavior: 'contain',
              px: 2.5,
              py: 2,
            }}
          >
            {tab === 0 ? (
              <AlertHistory
                alerts={visibleAlerts}
                filtered={!!ticker}
                openDetail={openDetail}
              />
            ) : (
              <PriceRules rules={rules} openDetail={openDetail} />
            )}
          </Box>
        </>
      )}
    </Drawer>
  )
}

function PriceRules({
  rules,
  openDetail,
}: {
  rules: PriceAlertRule[]
  openDetail: (id: string) => void
}) {
  const t = useMessages()
  const instIds = useWatchlistStore((s) => s.instIds)
  const { remove, feedback } = usePriceRuleRemoval()
  const [selected, setSelected] = useState<{
    instId: string
    rule?: PriceAlertRule
  } | null>(null)
  return (
    <>
      <Autocomplete
        size="small"
        options={instIds}
        value={null}
        disabled={!instIds.length}
        getOptionLabel={(id) => id.split('-')[0]}
        noOptionsText={t.addTicker.noOptions}
        onChange={(_, id) => setSelected(id ? { instId: id } : null)}
        renderInput={(params) => (
          <TextField
            {...params}
            placeholder={instIds.length ? t.alerts.choose : t.alerts.noSymbols}
            slotProps={{
              ...params.slotProps,
              htmlInput: {
                ...params.slotProps.htmlInput,
                'aria-label': t.priceAlert.add,
              },
            }}
          />
        )}
      />
      <Typography sx={{ color: 'text.secondary', fontSize: 13, my: 1.5 }}>
        {t.alerts.ruleHint}
      </Typography>
      {!rules.length && (
        <Typography
          sx={{
            textAlign: 'center',
            py: 6,
            color: 'text.secondary',
            fontSize: 14,
          }}
        >
          {t.alerts.noRules}
        </Typography>
      )}
      {rules.map((rule) => {
        const symbol = rule.instId.split('-')[0]
        return (
          <Stack
            key={rule.id}
            direction="row"
            sx={{
              alignItems: 'center',
              borderBottom: 1,
              borderColor: 'divider',
              gap: 1,
            }}
          >
            <ButtonBase
              aria-label={t.alerts.openDetail(symbol)}
              onClick={() => openDetail(rule.instId)}
              sx={{
                flex: 1,
                minWidth: 0,
                textAlign: 'left',
                justifyContent: 'start',
                gap: 1.25,
                py: 1.75,
                '&:hover': { color: 'primary.main' },
              }}
            >
              <SymbolAvatar instId={rule.instId} size={28} />
              <Box component="span" sx={{ flex: 1, minWidth: 0 }}>
                <Box
                  component="span"
                  sx={{
                    display: 'flex',
                    alignItems: 'baseline',
                    flexWrap: 'wrap',
                    gap: 1,
                    fontWeight: 600,
                    fontSize: 15,
                  }}
                >
                  {symbol}
                  <Box
                    component="span"
                    sx={{ ...numericFont, color: 'signal.main', fontSize: 14 }}
                  >
                    {t.priceAlert.ruleShort(
                      rule.direction === 'above',
                      formatNumber(rule.price, 8),
                    )}
                  </Box>
                </Box>
                {rule.note && (
                  <Typography
                    component="span"
                    sx={{
                      fontSize: 13,
                      color: 'text.secondary',
                      overflowWrap: 'anywhere',
                    }}
                  >
                    {rule.note}
                  </Typography>
                )}
              </Box>
            </ButtonBase>
            <IconButton
              aria-label={t.priceAlert.edit + ' ' + symbol}
              onClick={() => setSelected({ instId: rule.instId, rule })}
            >
              <EditOutlined fontSize="small" />
            </IconButton>
            <IconButton
              aria-label={t.priceAlert.delete + ' ' + symbol}
              onClick={() => remove(rule.id)}
            >
              <DeleteOutlineRounded fontSize="small" />
            </IconButton>
          </Stack>
        )
      })}
      {feedback}
      {selected && (
        <Suspense fallback={null}>
          <PriceDialog
            key={selected.instId}
            initialRule={selected.rule}
            open
            instId={selected.instId}
            onClose={() => setSelected(null)}
          />
        </Suspense>
      )}
    </>
  )
}
