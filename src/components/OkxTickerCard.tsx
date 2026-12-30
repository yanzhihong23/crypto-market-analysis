import {
  Box,
  Button,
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
} from '@mui/material'
import {
  memo,
  useMemo,
  useCallback,
  useState,
  type MouseEvent,
  type TouchEvent,
} from 'react'
import AddAlertOutlinedIcon from '@mui/icons-material/AddAlertOutlined'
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
import {
  cardActionBarSx,
  compactCardActionBarSx,
  removeButtonSx,
} from './cardActionBarSx'

/**
 * Its own component so that it renders when the pin changes and not otherwise.
 * Inline on the card it was rebuilt on every ticker message — three tooltips,
 * three buttons and a popper each, for chrome that is hidden until a cursor
 * arrives and says nothing about the price. It was the single largest share of
 * the board's render work.
 */
const CardActions = memo(function CardActions({
  instId,
  pinned,
  hasPriceAlerts,
  alertMode,
  compact = false,
  onOpenDetail,
  onOpenPriceAlert,
  onTogglePin,
  onRemove,
}: {
  instId: string
  pinned: boolean
  hasPriceAlerts: boolean
  alertMode: SymbolAlertMode
  compact?: boolean
  onOpenDetail: () => void
  onOpenPriceAlert: () => void
  onTogglePin: () => void
  onRemove: () => void
}) {
  const t = useMessages()
  const groups = useWatchlistStore((state) => state.groups)
  const assignedGroup = useWatchlistStore((state) => state.symbolGroup[instId])
  const setSymbolGroup = useWatchlistStore((state) => state.setSymbolGroup)
  const setSymbolAlertMode = useAlertStore((state) => state.setSymbolAlertMode)
  const [groupMenuAnchor, setGroupMenuAnchor] = useState<HTMLElement | null>(
    null,
  )
  const [alertMenuAnchor, setAlertMenuAnchor] = useState<HTMLElement | null>(
    null,
  )

  const currentGroupId = groupIdOf(
    instId,
    groups,
    assignedGroup ? { [instId]: assignedGroup } : {},
  )

  // The action bar sits on top of the card, so clicks and pointer-downs here
  // must not trigger the card's double-click pin or start a drag gesture.
  const stopPropagation = useCallback((event: MouseEvent | TouchEvent) => {
    event.stopPropagation()
  }, [])

  return (
    <Stack
      direction="row"
      className={compact ? 'actionBar' : 'actionBar chartActions'}
      sx={compact ? compactCardActionBarSx : cardActionBarSx}
      onMouseDown={stopPropagation}
      onTouchStart={stopPropagation}
      onDoubleClick={stopPropagation}
    >
      <Tooltip title={t.card.openCharts} arrow>
        <IconButton
          size="small"
          data-leading=""
          data-action="chart"
          aria-label={t.card.openCharts}
          onClick={onOpenDetail}
          sx={{ color: 'text.secondary' }}
        >
          <QueryStatsIcon />
        </IconButton>
      </Tooltip>
      <Tooltip title={t.priceAlert.action} arrow>
        <IconButton
          size="small"
          data-leading=""
          data-action="alert"
          aria-label={t.priceAlert.action}
          onClick={onOpenPriceAlert}
          sx={{ color: hasPriceAlerts ? 'signal.main' : 'text.secondary' }}
        >
          {hasPriceAlerts ? (
            <NotificationsActiveOutlinedIcon />
          ) : (
            <AddAlertOutlinedIcon />
          )}
        </IconButton>
      </Tooltip>
      <Tooltip title={t.card.alertMode} arrow>
        <IconButton
          size="small"
          data-action="alert"
          aria-label={t.card.alertMode}
          onClick={(event) => {
            event.stopPropagation()
            setAlertMenuAnchor(event.currentTarget)
          }}
          sx={{
            color:
              alertMode === 'muted'
                ? 'text.disabled'
                : alertMode === 'high-only'
                  ? 'signal.main'
                  : 'text.secondary',
          }}
        >
          {alertMode === 'muted' ? (
            <NotificationsOffOutlinedIcon />
          ) : (
            <NotificationsNoneOutlinedIcon />
          )}
        </IconButton>
      </Tooltip>
      <Menu
        anchorEl={alertMenuAnchor}
        open={Boolean(alertMenuAnchor)}
        onClose={() => setAlertMenuAnchor(null)}
        onClick={stopPropagation}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        transformOrigin={{ vertical: 'top', horizontal: 'right' }}
        slotProps={{
          paper: {
            sx: (theme) => ({
              minWidth: 168,
              borderRadius: '12px',
              border: `1px solid ${theme.vars.palette.surface.border}`,
              backgroundImage: 'none',
              boxShadow: theme.vars.palette.surface.shadow,
            }),
          },
        }}
      >
        {(
          [
            { mode: 'default', label: t.card.alertModeDefault },
            { mode: 'high-only', label: t.card.alertModeHighOnly },
            { mode: 'muted', label: t.card.alertModeMuted },
          ] as const
        ).map((option) => {
          const selected = option.mode === alertMode
          return (
            <MenuItem
              key={option.mode}
              dense
              selected={selected}
              onClick={() => {
                setSymbolAlertMode(instId, option.mode)
                setAlertMenuAnchor(null)
              }}
              sx={{
                justifyContent: 'space-between',
                gap: 1.5,
                fontWeight: selected ? 600 : 400,
              }}
            >
              {option.label}
              {selected && (
                <CheckRoundedIcon
                  sx={{ fontSize: 16, color: 'primary.main' }}
                />
              )}
            </MenuItem>
          )
        })}
      </Menu>
      {/* The pin is reachable by double-clicking the card, which nothing on the
          card announces; this is where that gesture is discoverable. */}
      <Tooltip title={pinned ? t.card.unpin : t.card.pin} arrow>
        <IconButton
          size="small"
          data-leading=""
          aria-label={pinned ? t.card.unpinAria : t.card.pinAria}
          onClick={onTogglePin}
          sx={{ color: pinned ? 'primary.main' : 'text.secondary' }}
        >
          {pinned ? <StarIcon /> : <StarBorderIcon />}
        </IconButton>
      </Tooltip>
      {groups.length > 0 && (
        <>
          <Tooltip title={t.card.moveToGroup} arrow>
            <IconButton
              size="small"
              aria-label={t.card.moveToGroup}
              onClick={(event) => {
                event.stopPropagation()
                setGroupMenuAnchor(event.currentTarget)
              }}
              sx={{ color: 'text.secondary' }}
            >
              <DriveFileMoveOutlinedIcon />
            </IconButton>
          </Tooltip>
          <Menu
            anchorEl={groupMenuAnchor}
            open={Boolean(groupMenuAnchor)}
            onClose={() => setGroupMenuAnchor(null)}
            onClick={stopPropagation}
            anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
            transformOrigin={{ vertical: 'top', horizontal: 'right' }}
            slotProps={{
              paper: {
                sx: (theme) => ({
                  minWidth: 156,
                  borderRadius: '12px',
                  border: `1px solid ${theme.vars.palette.surface.border}`,
                  backgroundImage: 'none',
                  boxShadow: theme.vars.palette.surface.shadow,
                }),
              },
            }}
          >
            {[
              { id: DEFAULT_GROUP_ID, name: t.groups.defaultName },
              ...groups,
            ].map((group) => {
              const selected = group.id === currentGroupId
              return (
                <MenuItem
                  key={group.id}
                  dense
                  selected={selected}
                  onClick={() => {
                    setSymbolGroup(instId, group.id)
                    setGroupMenuAnchor(null)
                  }}
                  sx={{
                    justifyContent: 'space-between',
                    gap: 1.5,
                    fontWeight: selected ? 600 : 400,
                  }}
                >
                  {group.name}
                  {selected && (
                    <CheckRoundedIcon
                      sx={{ fontSize: 16, color: 'primary.main' }}
                    />
                  )}
                </MenuItem>
              )
            })}
          </Menu>
        </>
      )}
      <Tooltip title={t.card.remove} arrow>
        <IconButton
          size="small"
          aria-label={t.card.removeAria}
          onClick={onRemove}
          data-action="remove"
          sx={removeButtonSx}
        >
          <BookmarkRemoveIcon />
        </IconButton>
      </Tooltip>
    </Stack>
  )
})

const COMPACT_CARD_SX = { px: 2, py: 1.5, gap: 1 } as const
const STRONG_MOVE_PERCENT = 5
const cardHeaderSx = {
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: 1,
  zIndex: 2,
} as const
const cardIdentitySx = { alignItems: 'center', gap: 0.75, minWidth: 0 } as const
const pinIconSx = { fontSize: 14, color: 'primary.main' } as const
const alertIconSx = {
  fontSize: 14,
  color: 'signal.main',
  flexShrink: 0,
} as const
const changeColSx = { alignItems: 'end', flexShrink: 0 } as const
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
  const hasPriceAlerts = priceRules.length > 0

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

  // Opening the detail is deliberately a button rather than a click on the
  // card: the card already answers a double-click by pinning, and a single
  // click that opened a dialog would fire on the way to every one of those.
  const handleOpenDetail = useCallback(() => openOkxDetail(instId), [instId])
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
          <OkxLogoSymbol instId={instId} />
          {pinned && <StarIcon sx={pinIconSx} />}
          {hasPriceAlerts && (
            <Tooltip title={priceAlertTooltip} arrow>
              <NotificationsActiveOutlinedIcon sx={alertIconSx} />
            </Tooltip>
          )}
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

      {compact ? (
        <CardActions
          instId={instId}
          compact
          pinned={pinned}
          hasPriceAlerts={hasPriceAlerts}
          alertMode={alertMode}
          onOpenDetail={handleOpenDetail}
          onOpenPriceAlert={handleOpenPriceAlert}
          onTogglePin={handleTogglePin}
          onRemove={requestRemoval}
        />
      ) : (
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

          {/* The action bar is positioned against the chart, so the chart owns
              the containing block rather than the card. */}
          <Box sx={chartSlotSx}>
            <OkxKlineChart instId={instId} />

            <SignalPulse signals={signals} />
            <ObservationBadge instId={instId} occupied={signals.length > 0} />

            <CardActions
              instId={instId}
              pinned={pinned}
              hasPriceAlerts={hasPriceAlerts}
              alertMode={alertMode}
              onOpenDetail={handleOpenDetail}
              onOpenPriceAlert={handleOpenPriceAlert}
              onTogglePin={handleTogglePin}
              onRemove={requestRemoval}
            />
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
