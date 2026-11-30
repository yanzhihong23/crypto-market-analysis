import {
  Box,
  ButtonBase,
  IconButton,
  InputBase,
  Popover,
  Stack,
  Tooltip,
  Typography,
} from '@mui/material'
import CheckRoundedIcon from '@mui/icons-material/CheckRounded'
import CloseIcon from '@mui/icons-material/Close'
import ExpandMoreRoundedIcon from '@mui/icons-material/ExpandMoreRounded'
import SearchRoundedIcon from '@mui/icons-material/SearchRounded'
import StarIcon from '@mui/icons-material/Star'
import {
  Fragment,
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from 'react'

import useOkxTicker from '../hooks/useOkxTicker'
import { numericFont } from '../fonts'
import { useMessages } from '../i18n'
import type { WatchlistSection } from '../utils/watchlistOrder'

import SymbolAvatar from './SymbolAvatar'

const SEARCH_THRESHOLD = 6

const TickerPickerRow = memo(function TickerPickerRow({
  instId,
  selected,
  highlighted,
  pinned,
  onSelect,
  onHighlight,
}: {
  instId: string
  selected: boolean
  highlighted: boolean
  pinned: boolean
  onSelect: (instId: string) => void
  onHighlight: () => void
}) {
  const ticker = useOkxTicker(instId)
  const symbol = instId.split('-')[0]
  const rowRef = useRef<HTMLButtonElement | null>(null)

  useEffect(() => {
    if (highlighted) {
      rowRef.current?.scrollIntoView({ block: 'nearest' })
    }
  }, [highlighted])

  return (
    <ButtonBase
      ref={rowRef}
      role="option"
      aria-selected={selected}
      onClick={() => onSelect(instId)}
      onMouseEnter={onHighlight}
      sx={(theme) => ({
        width: '100%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 1.5,
        px: 1.5,
        py: 0.875,
        textAlign: 'left',
        backgroundColor: highlighted
          ? theme.vars.palette.surface.subtle
          : 'transparent',
        transition: 'background-color 120ms ease',
      })}
    >
      <Stack
        direction="row"
        sx={{ alignItems: 'center', gap: 1, minWidth: 0, flexShrink: 0 }}
      >
        <SymbolAvatar instId={instId} size={22} />
        <Typography
          component="span"
          noWrap
          sx={{
            fontSize: 13,
            fontWeight: selected ? 600 : 500,
            color: 'text.primary',
          }}
        >
          {symbol}
        </Typography>
        {pinned && (
          <StarIcon
            sx={{ fontSize: 12, color: 'primary.main', flexShrink: 0 }}
          />
        )}
      </Stack>

      <Stack
        direction="row"
        sx={{ alignItems: 'baseline', gap: 1, minWidth: 0, flexShrink: 0 }}
      >
        {ticker.last !== '' && (
          <>
            <Typography
              component="span"
              sx={{
                fontSize: 12,
                color: 'text.secondary',
                ...numericFont,
              }}
            >
              {ticker.last}
            </Typography>
            <Typography
              component="span"
              sx={{
                fontSize: 12,
                fontWeight: 500,
                color: ticker.color,
                minWidth: 52,
                textAlign: 'right',
                ...numericFont,
              }}
            >
              {+ticker.percent > 0 ? '+' : ''}
              {ticker.percent}%
            </Typography>
          </>
        )}
        <Box
          sx={{
            width: 16,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
          }}
        >
          {selected && (
            <CheckRoundedIcon sx={{ fontSize: 15, color: 'primary.main' }} />
          )}
        </Box>
      </Stack>
    </ButtonBase>
  )
})

/**
 * Header identity block for the detail dialog, upgraded into a watchlist
 * picker whenever there is at least one other watched contract to jump to.
 *
 * Keeps the avatar and symbol optically aligned with the content column below
 * via negative horizontal margin so the interactive surface adds zero visual
 * bulk when idle.
 */
export default function OkxTickerSwitcher({
  instId,
  sections,
  showSectionHeaders,
  pinnedSet,
  fullScreen,
  pickerOpen,
  onPickerOpenChange,
  onSelect,
}: {
  instId: string
  sections: WatchlistSection[]
  showSectionHeaders: boolean
  pinnedSet: Set<string>
  fullScreen: boolean
  pickerOpen: boolean
  onPickerOpenChange: (open: boolean) => void
  onSelect?: (nextInstId: string) => void
}) {
  const t = useMessages()
  const triggerRef = useRef<HTMLButtonElement | null>(null)
  const [query, setQuery] = useState('')
  const [activeIndex, setActiveIndex] = useState(0)

  const totalCount = useMemo(
    () => sections.reduce((sum, section) => sum + section.instIds.length, 0),
    [sections],
  )
  const canSwitch =
    Boolean(onSelect) &&
    (totalCount > 1 || (totalCount === 1 && sections[0]?.instIds[0] !== instId))

  const normalizedQuery = query.trim().toLowerCase()
  const filteredSections = useMemo(() => {
    if (!normalizedQuery) return sections
    return sections
      .map((section) => ({
        ...section,
        instIds: section.instIds.filter((id) =>
          id.toLowerCase().includes(normalizedQuery),
        ),
      }))
      .filter((section) => section.instIds.length > 0)
  }, [sections, normalizedQuery])

  const flatFiltered = useMemo(
    () => filteredSections.flatMap((section) => section.instIds),
    [filteredSections],
  )

  const indexByInstId = useMemo(() => {
    const map = new Map<string, number>()
    flatFiltered.forEach((id, index) => map.set(id, index))
    return map
  }, [flatFiltered])

  const openPicker = () => {
    if (!canSwitch) return
    setQuery('')
    const allIds = sections.flatMap((section) => section.instIds)
    const currentIndex = allIds.indexOf(instId)
    setActiveIndex(currentIndex >= 0 ? currentIndex : 0)
    onPickerOpenChange(true)
  }

  const closePicker = useCallback(() => {
    onPickerOpenChange(false)
    setQuery('')
  }, [onPickerOpenChange])

  const handleSelect = useCallback(
    (nextInstId: string) => {
      closePicker()
      if (nextInstId !== instId) {
        onSelect?.(nextInstId)
      }
    },
    [closePicker, instId, onSelect],
  )

  // Reset highlight to the first match whenever the search filter changes.
  useEffect(() => {
    if (!pickerOpen) return
    if (normalizedQuery) {
      setActiveIndex(0)
    } else {
      const idx = flatFiltered.indexOf(instId)
      setActiveIndex(idx >= 0 ? idx : 0)
    }
  }, [pickerOpen, normalizedQuery, flatFiltered, instId])

  const handleKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Escape') {
      // Stop Escape from bubbling to the parent detail Dialog so pressing Esc
      // closes only the switcher popover.
      event.stopPropagation()
      closePicker()
      return
    }
    if (!flatFiltered.length) return
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      setActiveIndex((prev) => (prev + 1) % flatFiltered.length)
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      setActiveIndex(
        (prev) => (prev - 1 + flatFiltered.length) % flatFiltered.length,
      )
    } else if (event.key === 'Enter') {
      event.preventDefault()
      event.stopPropagation()
      const target = flatFiltered[activeIndex] ?? flatFiltered[0]
      if (target) {
        // Defer closing until after the current Enter key sequence finishes,
        // so FocusTrap restoring focus to the trigger button cannot catch the
        // same Enter keypress and immediately re-open the popover.
        requestAnimationFrame(() => handleSelect(target))
      }
    }
  }

  const [symbol, ...rest] = instId.split('-')

  const identity = (
    <>
      <SymbolAvatar instId={instId} size={28} />
      {/* Never shrunk. Left free to, flexbox took the quote currency's hyphen
          as licence to break the line there and squeezed this to 39px on a
          phone, which is how a two-line header became four. */}
      <Stack sx={{ flexShrink: 0 }}>
        <Stack direction="row" sx={{ alignItems: 'center', gap: 0.25 }}>
          <Typography sx={{ fontSize: 18, fontWeight: 600, lineHeight: 1.2 }}>
            {symbol}
          </Typography>
          {canSwitch && (
            <ExpandMoreRoundedIcon
              sx={{
                fontSize: 18,
                color: 'text.secondary',
                transform: pickerOpen ? 'rotate(180deg)' : 'rotate(0deg)',
                transition: 'transform 200ms ease',
              }}
            />
          )}
        </Stack>
        <Typography
          sx={{ fontSize: 12, color: 'text.secondary', ...numericFont }}
        >
          {rest.join('-')}
        </Typography>
      </Stack>
    </>
  )

  if (!canSwitch) {
    return (
      <Stack
        direction="row"
        sx={{ alignItems: 'center', gap: { xs: 1.25, sm: 2 }, flexShrink: 0 }}
      >
        {identity}
      </Stack>
    )
  }

  return (
    <>
      <Tooltip title={pickerOpen ? '' : t.detail.switchTicker} arrow>
        <ButtonBase
          ref={triggerRef}
          aria-label={t.detail.switchTicker}
          aria-haspopup="listbox"
          aria-expanded={pickerOpen}
          onClick={pickerOpen ? closePicker : openPicker}
          sx={(theme) => ({
            display: 'inline-flex',
            alignItems: 'center',
            gap: { xs: 1, sm: 1.25 },
            px: 1,
            py: 0.5,
            ml: -1,
            my: -0.5,
            borderRadius: '10px',
            flexShrink: 0,
            textAlign: 'left',
            backgroundColor: pickerOpen
              ? theme.vars.palette.surface.subtle
              : 'transparent',
            transition: 'background-color 150ms ease',
            '&:hover': {
              backgroundColor: theme.vars.palette.surface.subtle,
            },
            '&:focus-visible': {
              outline: `2px solid ${theme.vars.palette.primary.main}`,
              outlineOffset: 1,
            },
          })}
        >
          {identity}
        </ButtonBase>
      </Tooltip>

      <Popover
        open={pickerOpen}
        anchorEl={triggerRef.current}
        onClose={closePicker}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
        transformOrigin={{ vertical: 'top', horizontal: 'left' }}
        slotProps={{
          // The app's global MuiBackdrop style adds blur(2px) for modal
          // dialogs; clear it on the popover's invisible backdrop so the
          // detail dialog stays sharp behind the ticker list.
          backdrop: {
            sx: { backdropFilter: 'none' },
          },
          paper: {
            onKeyDown: handleKeyDown,
            sx: (theme) => ({
              mt: 0.75,
              width: { xs: 'min(320px, calc(100vw - 32px))', sm: 300 },
              borderRadius: '12px',
              border: `1px solid ${theme.vars.palette.surface.border}`,
              backgroundImage: 'none',
              boxShadow: theme.vars.palette.surface.shadow,
              overflow: 'hidden',
            }),
          },
        }}
      >
        {totalCount > SEARCH_THRESHOLD && (
          <Stack
            direction="row"
            sx={(theme) => ({
              alignItems: 'center',
              gap: 0.75,
              px: 1.5,
              py: 1,
              borderBottom: `1px solid ${theme.vars.palette.surface.border}`,
            })}
          >
            <SearchRoundedIcon
              sx={{ fontSize: 16, color: 'text.secondary', flexShrink: 0 }}
            />
            <InputBase
              autoFocus={!fullScreen}
              fullWidth
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={t.detail.filterTickers}
              inputProps={{ 'aria-label': t.detail.filterTickers }}
              sx={{ fontSize: 13, lineHeight: 1.4 }}
            />
            {query && (
              <IconButton
                size="small"
                aria-label={t.common.clear}
                onClick={() => setQuery('')}
                sx={{ color: 'text.secondary', p: 0.25 }}
              >
                <CloseIcon sx={{ fontSize: 14 }} />
              </IconButton>
            )}
          </Stack>
        )}

        <Box
          role="listbox"
          aria-label={t.detail.switchTicker}
          sx={{
            maxHeight: 340,
            overflowY: 'auto',
            py: 0.5,
          }}
        >
          {filteredSections.length > 0 ? (
            filteredSections.map((section, sectionIndex) => (
              <Fragment key={section.id}>
                {showSectionHeaders && (
                  <Typography
                    sx={{
                      px: 1.5,
                      pt: sectionIndex === 0 ? 0.5 : 1,
                      pb: 0.375,
                      fontSize: 11,
                      fontWeight: 600,
                      color: 'text.secondary',
                      letterSpacing: '0.02em',
                    }}
                  >
                    {section.name ?? t.groups.defaultName}
                  </Typography>
                )}
                {section.instIds.map((rowInstId) => {
                  const rowIndex = indexByInstId.get(rowInstId) ?? -1
                  return (
                    <TickerPickerRow
                      key={rowInstId}
                      instId={rowInstId}
                      selected={rowInstId === instId}
                      highlighted={rowIndex === activeIndex}
                      pinned={pinnedSet.has(rowInstId)}
                      onSelect={handleSelect}
                      onHighlight={() => setActiveIndex(rowIndex)}
                    />
                  )
                })}
              </Fragment>
            ))
          ) : (
            <Typography
              sx={{
                fontSize: 12,
                color: 'text.secondary',
                py: 3,
                px: 2,
                textAlign: 'center',
              }}
            >
              {t.detail.noMatchingTicker}
            </Typography>
          )}
        </Box>
      </Popover>
    </>
  )
}
