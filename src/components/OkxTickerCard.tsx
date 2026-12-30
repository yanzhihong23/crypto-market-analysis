import {
  Box,
  Button,
  ButtonBase,
  Divider,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  IconButton,
  Menu,
  MenuItem,
  Stack,
  Tooltip,
  Typography,
  useMediaQuery,
} from '@mui/material'
import {
  memo,
  useMemo,
  useCallback,
  useState,
  type SyntheticEvent,
} from 'react'
import MoreHorizRoundedIcon from '@mui/icons-material/MoreHorizRounded'
import ChevronLeftRoundedIcon from '@mui/icons-material/ChevronLeftRounded'
import ChevronRightRoundedIcon from '@mui/icons-material/ChevronRightRounded'
import TuneRoundedIcon from '@mui/icons-material/TuneRounded'
import BookmarkRemoveIcon from '@mui/icons-material/BookmarkRemoveOutlined'
import CheckRoundedIcon from '@mui/icons-material/CheckRounded'
import DriveFileMoveOutlinedIcon from '@mui/icons-material/DriveFileMoveOutlined'
import NotificationsActiveOutlinedIcon from '@mui/icons-material/NotificationsActiveOutlined'
import NotificationsNoneOutlinedIcon from '@mui/icons-material/NotificationsNoneOutlined'
import NotificationsOffOutlinedIcon from '@mui/icons-material/NotificationsOffOutlined'
import QueryStatsIcon from '@mui/icons-material/QueryStats'
import StarIcon from '@mui/icons-material/Star'
import StarBorderIcon from '@mui/icons-material/StarBorder'

import useOkxSignals from '../hooks/useOkxSignals'
import { useOkxMarketStore } from '../store/useOkxMarketStore'
import {
  DEFAULT_GROUP_ID,
  groupIdOf,
  useWatchlistStore,
} from '../store/useWatchlistStore'
import {
  useAlertStore,
  usePriceRulesForInstId,
  useSymbolAlertMode,
} from '../store/useAlertStore'
import type { SymbolAlertMode } from '../utils/alertEngine'
import { openOkxDetail, openOkxPriceAlert } from '../store/useOkxDetailStore'
import { removeOkxTicker } from '../store/okxRealtimeTicker'
import { indexInstIdOf } from '../store/okxRealtimeSeries'
import { okxTickerActions } from '../okx/okxTickerActions'
import { formatNumber } from '../utils'
import { numericFont } from '../fonts'
import { useMessages } from '../i18n'

import { ObservationBadge } from './ObservationPanel'
import OkxKlineChart from './OkxKlineChart'
import TickerContainer from './TickerContainer'
import LastPrice from './LastPrice'
import PriceRange from './PriceRange'
import OkxMarketMetrics from './OkxMarketMetrics'
import OkxLogoSymbol from './OkxLogoSymbol'
import OkxTickerCardSkeleton from './OkxTickerCardSkeleton'
import SignalPulse from './SignalPulse'
import { finePointerQuery } from './useCardSwipe'

// Keep menu state and the swipe rail out of the live price render path.
const CardActions = memo(function CardActions({
  instId,
  pinned,
  priceAlertTooltip,
  alertMode,
  onOpenDetail,
  onOpenPriceAlert,
  onTogglePin,
  onRemove,
}: {
  instId: string
  pinned: boolean
  priceAlertTooltip: string
  alertMode: SymbolAlertMode
  onOpenDetail: () => void
  onOpenPriceAlert: () => void
  onTogglePin: () => void
  onRemove: () => void
}) {
  const t = useMessages()
  const desktop = useMediaQuery(finePointerQuery, { noSsr: true })
  const groups = useWatchlistStore((state) => state.groups)
  const assignedGroup = useWatchlistStore((state) => state.symbolGroup[instId])
  const setSymbolGroup = useWatchlistStore((state) => state.setSymbolGroup)
  const setSymbolAlertMode = useAlertStore((state) => state.setSymbolAlertMode)
  const [menu, setMenu] = useState<{
    anchor: HTMLElement
    page: 'main' | 'mode' | 'group'
  } | null>(null)
  const currentGroupId = groupIdOf(
    instId,
    groups,
    assignedGroup ? { [instId]: assignedGroup } : {},
  )
  const stop = (event: SyntheticEvent) => event.stopPropagation()
  const close = () => setMenu(null)
  const modes = [
    { mode: 'default', label: t.card.alertModeDefault },
    { mode: 'high-only', label: t.card.alertModeHighOnly },
    { mode: 'muted', label: t.card.alertModeMuted },
  ] as const
  const pinIcon = pinned ? <StarIcon /> : <StarBorderIcon />
  const bell = priceAlertTooltip ? (
    <NotificationsActiveOutlinedIcon />
  ) : (
    <NotificationsNoneOutlinedIcon />
  )
  const modeIcon =
    alertMode === 'muted' ? (
      <NotificationsOffOutlinedIcon />
    ) : (
      <TuneRoundedIcon />
    )
  const guard = { onMouseDown: stop, onTouchStart: stop, onDoubleClick: stop }
  return (
    <>
      {priceAlertTooltip && (
        <Tooltip title={priceAlertTooltip} arrow>
          <NotificationsActiveOutlinedIcon
            sx={{ fontSize: 14, color: 'signal.main' }}
          />
        </Tooltip>
      )}
      {desktop ? (
        <Tooltip title={t.card.more} arrow>
          <IconButton
            {...guard}
            aria-label={t.card.more}
            aria-haspopup="menu"
            aria-expanded={!!menu}
            onClick={(event) =>
              setMenu({ anchor: event.currentTarget, page: 'main' })
            }
            sx={{
              width: 28,
              height: 28,
              p: 0,
              borderRadius: '8px',
              color: 'text.secondary',
              opacity: menu ? 1 : 0,
              transition: 'opacity 120ms ease, background-color 120ms ease',
              '.tickerSwipe:hover &, .tickerSwipe:focus-within &': {
                opacity: 1,
              },
              '&:hover': { color: 'text.primary', bgcolor: 'surface.raised' },
              '&.Mui-focusVisible': { outline: '1px solid currentColor' },
            }}
          >
            <MoreHorizRoundedIcon sx={{ fontSize: 18 }} />
          </IconButton>
        </Tooltip>
      ) : (
        <Stack
          direction="row"
          className="actionBar"
          {...guard}
          sx={{ position: 'absolute', display: 'none', zIndex: 3 }}
        >
          <IconButton
            data-leading=""
            data-action="chart"
            aria-label={t.card.openCharts}
            onClick={onOpenDetail}
          >
            <QueryStatsIcon />
          </IconButton>
          <IconButton
            data-leading=""
            data-action="alert"
            aria-label={t.priceAlert.action}
            onClick={onOpenPriceAlert}
          >
            {bell}
          </IconButton>
          <IconButton
            data-action="alert"
            aria-label={t.card.alertMode}
            onClick={(event) => {
              stop(event)
              setMenu({ anchor: event.currentTarget, page: 'mode' })
            }}
          >
            {modeIcon}
          </IconButton>
          <IconButton
            data-leading=""
            aria-label={pinned ? t.card.unpinAria : t.card.pinAria}
            onClick={onTogglePin}
          >
            {pinIcon}
          </IconButton>
          {groups.length > 0 && (
            <IconButton
              aria-label={t.card.moveToGroup}
              onClick={(event) => {
                stop(event)
                setMenu({ anchor: event.currentTarget, page: 'group' })
              }}
            >
              <DriveFileMoveOutlinedIcon />
            </IconButton>
          )}
          <IconButton
            data-action="remove"
            aria-label={t.card.removeAria}
            onClick={onRemove}
          >
            <BookmarkRemoveIcon />
          </IconButton>
        </Stack>
      )}
      {menu && (
        <Menu
          open
          variant="menu"
          anchorEl={menu.anchor}
          onClose={close}
          onClick={stop}
          {...guard}
          anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
          transformOrigin={{ vertical: 'top', horizontal: 'right' }}
          slotProps={{
            backdrop: { sx: { backdropFilter: 'none' } },
            paper: {
              sx: (theme) => ({
                mt: 0.5,
                minWidth: 188,
                maxWidth: 'min(300px, 90vw)',
                borderRadius: '12px',
                border: `1px solid ${theme.vars.palette.surface.border}`,
                backgroundImage: 'none',
                boxShadow: theme.vars.palette.surface.shadow,
                '& .MuiMenuItem-root': {
                  gap: 1.25,
                  fontSize: 14,
                  minHeight: 38,
                  '@media (pointer: coarse)': { minHeight: 46 },
                },
                '& .MuiSvgIcon-root': { fontSize: 18 },
              }),
            },
          }}
        >
          {menu.page === 'main'
            ? [
                <MenuItem
                  key="price"
                  onClick={() => {
                    close()
                    onOpenPriceAlert()
                  }}
                >
                  {bell}
                  {t.priceAlert.action}
                </MenuItem>,
                <MenuItem
                  key="pin"
                  onClick={() => {
                    close()
                    onTogglePin()
                  }}
                >
                  {pinIcon}
                  {pinned ? t.card.unpin : t.card.pin}
                </MenuItem>,
                <MenuItem
                  key="mode"
                  onClick={() => setMenu({ ...menu, page: 'mode' })}
                >
                  {modeIcon}
                  {t.card.alertMode}
                  <ChevronRightRoundedIcon sx={{ ml: 'auto' }} />
                </MenuItem>,
                groups.length > 0 && (
                  <MenuItem
                    key="group"
                    onClick={() => setMenu({ ...menu, page: 'group' })}
                  >
                    <DriveFileMoveOutlinedIcon />
                    {t.card.moveToGroup}
                    <ChevronRightRoundedIcon sx={{ ml: 'auto' }} />
                  </MenuItem>
                ),
                <Divider key="divider" />,
                <MenuItem
                  key="remove"
                  sx={{ color: 'error.main' }}
                  onClick={() => {
                    close()
                    onRemove()
                  }}
                >
                  <BookmarkRemoveIcon />
                  {t.card.remove}
                </MenuItem>,
              ]
            : [
                desktop && (
                  <MenuItem
                    key="back"
                    onClick={() => setMenu({ ...menu, page: 'main' })}
                    sx={{ color: 'text.secondary' }}
                  >
                    <ChevronLeftRoundedIcon />
                    {menu.page === 'mode'
                      ? t.card.alertMode
                      : t.card.moveToGroup}
                  </MenuItem>
                ),
                desktop && <Divider key="divider" />,
                ...(menu.page === 'mode'
                  ? modes.map(({ mode, label }) => (
                      <MenuItem
                        key={mode}
                        selected={mode === alertMode}
                        onClick={() => {
                          setSymbolAlertMode(instId, mode)
                          close()
                        }}
                      >
                        {label}
                        {mode === alertMode && (
                          <CheckRoundedIcon sx={{ ml: 'auto' }} />
                        )}
                      </MenuItem>
                    ))
                  : [
                      { id: DEFAULT_GROUP_ID, name: t.groups.defaultName },
                      ...groups,
                    ].map((group) => (
                      <MenuItem
                        key={group.id}
                        selected={group.id === currentGroupId}
                        onClick={() => {
                          setSymbolGroup(instId, group.id)
                          close()
                        }}
                      >
                        <Typography noWrap sx={{ fontSize: 14 }}>
                          {group.name}
                        </Typography>
                        {group.id === currentGroupId && (
                          <CheckRoundedIcon sx={{ ml: 'auto' }} />
                        )}
                      </MenuItem>
                    ))),
              ]}
        </Menu>
      )}
    </>
  )
})

const COMPACT_CARD_SX = { px: 2, py: 1.5, gap: 1 } as const
const STRONG_MOVE_PERCENT = 5
const cardHeaderSx = {
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: 0.75,
} as const
const cardIdentitySx = {
  alignItems: 'center',
  gap: 0.5,
  minWidth: 0,
} as const
const pinIconSx = { fontSize: 14, color: 'primary.main' } as const
const changeColSx = { alignItems: 'end', flexShrink: 0, ml: 'auto' } as const
const chartSlotSx = { position: 'relative' } as const
const PERCENT_SX = {
  defaultUp: {
    fontSize: 20,
    fontWeight: 600,
    color: 'market.up',
    ...numericFont,
  },
  defaultDown: {
    fontSize: 20,
    fontWeight: 600,
    color: 'market.down',
    ...numericFont,
  },
  compactUp: {
    fontSize: 18,
    fontWeight: 600,
    lineHeight: 1.2,
    color: 'market.up',
    ...numericFont,
  },
  compactDown: {
    fontSize: 18,
    fontWeight: 600,
    lineHeight: 1.2,
    color: 'market.down',
    ...numericFont,
  },
} as const
const DIFF_SX = {
  up: {
    fontSize: 12,
    color: 'market.up',
    lineHeight: 1.2,
    ...numericFont,
  },
  down: {
    fontSize: 12,
    color: 'market.down',
    lineHeight: 1.2,
    ...numericFont,
  },
} as const

function OkxTickerCard({ instId }: { instId: string }) {
  // Single ticker + signal pass per card (reusing `useOkxSignals`'s live ticker
  // subscription avoids registering two `tickerListeners` per card) with
  // referentially stable outputs so memoised children skip routine ticks.
  const { ticker: t, signals, flag, backdrop } = useOkxSignals(instId)
  const pinned = useWatchlistStore((state) =>
    state.pinnedInstIds.includes(instId),
  )
  const compact = useWatchlistStore((state) => state.compactCard)
  const priceRules = usePriceRulesForInstId(instId)
  const alertMode = useSymbolAlertMode(instId)
  const messages = useMessages()

  // A chip or the badge carries any single reading on its own; the card only
  // claims the ring once two of the three kinds of reading agree, which is the
  // case worth crossing the grid for.
  const flagged = flag !== null

  // The placeholder ticker carries empty strings until the first message for
  // this instrument arrives, which may never happen for a delisted symbol.
  const ready = t.last !== ''
  const up = +t.percent > 0
  const strong = Math.abs(+t.percent) >= STRONG_MOVE_PERCENT
  const isUpColor = t.color === 'market.up'
  const percentSx = compact
    ? isUpColor
      ? PERCENT_SX.compactUp
      : PERCENT_SX.compactDown
    : isUpColor
      ? PERCENT_SX.defaultUp
      : PERCENT_SX.defaultDown
  const diffSx = isUpColor ? DIFF_SX.up : DIFF_SX.down

  const priceAlertTooltip = useMemo(
    () =>
      priceRules.length
        ? priceRules
            .map((rule) =>
              [
                messages.priceAlert.ruleShort(
                  rule.direction === 'above',
                  formatNumber(rule.price, 8),
                ),
                rule.note,
              ]
                .filter(Boolean)
                .join(' · '),
            )
            .join(' / ')
        : '',
    [messages, priceRules],
  )

  const monthLabel = useMemo(
    () => backdrop.readings.map((reading) => reading.detail).join(' · '),
    [backdrop.readings],
  )

  const [confirmingRemoval, setConfirmingRemoval] = useState(false)
  const requestRemoval = useCallback(() => setConfirmingRemoval(true), [])
  const cancelRemoval = () => setConfirmingRemoval(false)
  const handleRemove = useCallback(() => {
    const indexId = indexInstIdOf(instId)
    const keepIndex = useWatchlistStore
      .getState()
      .instIds.some(
        (other) => other !== instId && indexInstIdOf(other) === indexId,
      )
    void okxTickerActions.remove(instId)
    removeOkxTicker(instId, keepIndex)
    useWatchlistStore.getState().removeInstId(instId)
    useOkxMarketStore.getState().clearInstId(instId)
    useAlertStore.getState().removePriceRulesForInstId(instId)
    useAlertStore.getState().removeSymbolAlertMode(instId)
  }, [instId])

  const handleTogglePin = useCallback(() => {
    useWatchlistStore.getState().togglePinned(instId)
  }, [instId])

  const handleOpenDetail = useCallback(() => openOkxDetail(instId), [instId])
  const handleDetailClick = useCallback(
    (event: SyntheticEvent<HTMLButtonElement>) => {
      // Tapping the card while its swipe actions are visible only closes the rail.
      if (!event.currentTarget.closest('[data-open]')) handleOpenDetail()
    },
    [handleOpenDetail],
  )
  const handleOpenPriceAlert = useCallback(
    () => openOkxPriceAlert(instId),
    [instId],
  )

  const card = !ready ? (
    <OkxTickerCardSkeleton
      symbol={instId.split('-')[0]}
      compact={compact}
      onRemove={requestRemoval}
    />
  ) : (
    <TickerContainer
      up={up}
      strong={strong}
      minWidth={compact ? 200 : 236}
      flagged={flagged}
      swipeActions
      onFullSwipeRight={handleOpenDetail}
      onFullSwipeLeft={requestRemoval}
      onDoubleClick={handleTogglePin}
      sx={compact ? COMPACT_CARD_SX : undefined}
    >
      <Stack direction="row" sx={cardHeaderSx}>
        <Stack direction="row" sx={cardIdentitySx}>
          <ButtonBase
            data-card-detail=""
            disableRipple
            aria-label={messages.alerts.openDetail(instId.split('-')[0])}
            onClick={handleDetailClick}
            title={messages.alerts.openDetail(instId.split('-')[0])}
            sx={{
              minWidth: 0,
              minHeight: 32,
              borderRadius: 1,
              '@media (hover: hover)': { '&:hover': { color: 'primary.main' } },
              '&.Mui-focusVisible': { outline: '1px solid currentColor' },
            }}
          >
            <OkxLogoSymbol instId={instId} />
          </ButtonBase>
          {pinned && <StarIcon sx={pinIconSx} />}
          {alertMode !== 'default' && (
            <Tooltip
              title={
                alertMode === 'muted'
                  ? messages.card.alertModeMuted
                  : messages.card.alertModeHighOnly
              }
              arrow
            >
              <NotificationsOffOutlinedIcon
                sx={{
                  fontSize: 13,
                  color:
                    alertMode === 'muted' ? 'text.disabled' : 'signal.main',
                  flexShrink: 0,
                }}
              />
            </Tooltip>
          )}
        </Stack>

        <CardActions
          instId={instId}
          pinned={pinned}
          priceAlertTooltip={priceAlertTooltip}
          alertMode={alertMode}
          onOpenDetail={handleOpenDetail}
          onOpenPriceAlert={handleOpenPriceAlert}
          onTogglePin={handleTogglePin}
          onRemove={requestRemoval}
        />
        {/* Both readings of the same 24h change, so they sit together. */}
        <Stack sx={changeColSx}>
          <Typography sx={percentSx}>
            {up ? '+' : ''}
            {t.percent}%
          </Typography>
          <Typography sx={diffSx}>{t.dif}</Typography>
        </Stack>
      </Stack>

      <LastPrice
        last={t.last}
        lastSz={t.lastSz}
        up={t.isUp}
        compact={compact}
      />

      {!compact && (
        <>
          <PriceRange
            low={t.low24h}
            high={t.high24h}
            last={t.last}
            open={t.open}
            up={up}
            monthPosition={backdrop.rangePosition}
            monthLabel={monthLabel}
          />

          <Box sx={chartSlotSx}>
            <OkxKlineChart instId={instId} />

            <SignalPulse signals={signals} />
            <ObservationBadge instId={instId} occupied={signals.length > 0} />
          </Box>

          <OkxMarketMetrics instId={instId} signals={signals} />
        </>
      )}
    </TickerContainer>
  )

  return (
    <>
      {card}
      {confirmingRemoval && (
        <Dialog
          open
          onClose={cancelRemoval}
          maxWidth="xs"
          onTouchStart={(event) => event.stopPropagation()}
          onMouseDown={(event) => event.stopPropagation()}
        >
          <DialogTitle sx={{ fontSize: 17, fontWeight: 600 }}>
            {messages.card.confirmRemoval(instId)}
          </DialogTitle>
          <DialogContent>
            <DialogContentText sx={{ fontSize: 14 }}>
              {messages.card.removalNote}
            </DialogContentText>
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2.5, gap: 1 }}>
            <Button autoFocus onClick={cancelRemoval} color="inherit">
              {messages.common.cancel}
            </Button>
            <Button variant="contained" color="error" onClick={handleRemove}>
              {messages.card.removeConfirmButton}
            </Button>
          </DialogActions>
        </Dialog>
      )}
    </>
  )
}

export default memo(OkxTickerCard)
