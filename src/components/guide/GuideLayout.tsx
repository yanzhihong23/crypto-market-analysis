import {
  Box,
  Button,
  ButtonBase,
  Drawer,
  IconButton,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
  useMediaQuery,
  useTheme,
} from '@mui/material'
import CloseRounded from '@mui/icons-material/CloseRounded'
import ExpandMoreRounded from '@mui/icons-material/ExpandMoreRounded'
import FormatListBulletedRounded from '@mui/icons-material/FormatListBulletedRounded'
import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react'
import { Link as RouterLink, useLocation } from 'react-router'

import { useMessages } from '../../i18n'
import { MONO_STACK } from '../../fonts'

import { CopySection } from './GuideTools'
import {
  GUIDE_STICKY_TOP_MD,
  scrollToGuideId,
  type GuideTocEntry,
} from './shared'

export function GuideStatCard({
  value,
  label,
}: {
  value: string
  label: string
}) {
  return (
    <Paper
      variant="outlined"
      sx={{ p: 1.25, bgcolor: 'surface.subtle', borderColor: 'surface.border' }}
    >
      <Typography variant="subtitle1" sx={{ fontWeight: 600, lineHeight: 1.3 }}>
        {value}
      </Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
        {label}
      </Typography>
    </Paper>
  )
}

export function GuideSimpleTable({
  headers,
  rows,
  minWidthExtra = 80,
  subjectMaxWidth = 200,
}: {
  headers: string[]
  rows: string[][]
  minWidthExtra?: number
  subjectMaxWidth?: number
}) {
  const small = useMediaQuery(useTheme().breakpoints.down('sm'))
  if (small)
    return (
      <Stack sx={{ gap: 1 }}>
        {rows.map(([subject, ...cells], i) => (
          <Paper key={i} variant="outlined" sx={{ p: 1.5 }}>
            <Typography variant="subtitle2">{subject}</Typography>
            {cells.map((cell, j) => (
              <Box key={j} sx={{ mt: 1 }}>
                <Typography
                  component="div"
                  variant="caption"
                  color="primary.main"
                >
                  {headers[j + 1]}
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  {cell}
                </Typography>
              </Box>
            ))}
          </Paper>
        ))}
      </Stack>
    )
  return (
    <TableContainer
      component={Paper}
      variant="outlined"
      sx={{ borderColor: 'surface.border' }}
    >
      <Table
        size="small"
        sx={{
          minWidth:
            headers.length >= 3 ? 160 * headers.length + minWidthExtra : 0,
        }}
      >
        <TableHead>
          <TableRow>
            {headers.map((h) => (
              <TableCell
                key={h}
                sx={{ fontWeight: 600, bgcolor: 'surface.subtle' }}
              >
                {h}
              </TableCell>
            ))}
          </TableRow>
        </TableHead>
        <TableBody>
          {rows.map((row, i) => (
            <TableRow key={i}>
              {row.map((cell, j) => (
                <TableCell
                  key={j}
                  sx={{
                    color: j === 0 ? 'text.primary' : 'text.secondary',
                    fontWeight: j === 0 ? 500 : 400,
                    verticalAlign: 'top',
                    minWidth: j === 0 ? 88 : undefined,
                    maxWidth: j === 0 ? subjectMaxWidth : undefined,
                  }}
                >
                  {cell}
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </TableContainer>
  )
}

export function GuideBullets({
  items,
  plain = false,
  divided = false,
  tone = 'default',
}: {
  items: string[]
  plain?: boolean
  divided?: boolean
  tone?: 'default' | 'accent' | 'caution'
}) {
  if (plain) {
    return (
      <Stack sx={{ gap: 1 }}>
        {items.map((item) => (
          <Typography key={item} variant="body2" color="text.secondary">
            {item}
          </Typography>
        ))}
      </Stack>
    )
  }

  if (divided) {
    const isCaution = tone === 'caution'
    const badgeBg = isCaution ? 'signal.surface' : 'surface.raised'
    const badgeColor = isCaution ? 'signal.main' : 'primary.main'
    const marker = isCaution ? '!' : '✓'

    return (
      <Stack
        sx={{
          gap: 1.25,
          '& > :not(:first-of-type)': {
            pt: 1.25,
            borderTop: '1px solid',
            borderColor: 'surface.border',
          },
        }}
      >
        {items.map((item) => (
          <Box
            key={item}
            sx={{ display: 'flex', alignItems: 'flex-start', gap: 1.25 }}
          >
            <Box
              component="span"
              aria-hidden
              sx={{
                width: 20,
                height: 20,
                mt: '1.5px',
                borderRadius: '6px',
                bgcolor: badgeBg,
                color: badgeColor,
                fontSize: 11,
                fontWeight: 700,
                lineHeight: 1,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              {marker}
            </Box>
            <Typography
              variant="body2"
              color="text.secondary"
              sx={{ lineHeight: 1.65, minWidth: 0 }}
            >
              {item}
            </Typography>
          </Box>
        ))}
      </Stack>
    )
  }

  return (
    <Stack component="ul" sx={{ gap: 0.75, m: 0, pl: 2.25 }}>
      {items.map((item) => (
        <Typography
          key={item}
          component="li"
          variant="body2"
          color="text.secondary"
        >
          {item}
        </Typography>
      ))}
    </Stack>
  )
}

export function GuideSignalList({
  items,
  labelJoin,
  columns = 1,
  numbered = false,
}: {
  items: { label: string; text: string }[]
  labelJoin: string
  columns?: 1 | 2 | 3
  numbered?: boolean
}) {
  if (columns >= 2) {
    const gridColumns =
      columns === 3
        ? {
            xs: '1fr',
            sm: 'repeat(2, minmax(0, 1fr))',
            lg: 'repeat(3, minmax(0, 1fr))',
          }
        : { xs: '1fr', sm: 'repeat(2, minmax(0, 1fr))' }

    return (
      <Paper
        variant="outlined"
        sx={{ borderColor: 'surface.border', overflow: 'hidden' }}
      >
        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: gridColumns,
            gap: '1px',
            bgcolor: 'surface.border',
          }}
        >
          {items.map((item, idx) => {
            const isLast = idx === items.length - 1
            const spanSm = isLast && items.length % 2 === 1
            const spanLg =
              columns === 3 ? isLast && items.length % 3 === 1 : spanSm
            return (
              <Box
                key={item.label}
                sx={{
                  p: { xs: 1.5, sm: 1.75 },
                  bgcolor: 'background.paper',
                  gridColumn:
                    spanSm || spanLg
                      ? {
                          sm: spanSm ? '1 / -1' : 'auto',
                          lg: spanLg ? '1 / -1' : 'auto',
                        }
                      : undefined,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 0.5,
                }}
              >
                <Stack direction="row" sx={{ alignItems: 'center', gap: 1 }}>
                  <Box
                    component="span"
                    aria-hidden
                    sx={{
                      width: 3,
                      height: 12,
                      borderRadius: '2px',
                      bgcolor: 'primary.main',
                      opacity: 0.85,
                      flexShrink: 0,
                    }}
                  />
                  <Typography
                    variant="body2"
                    sx={{
                      color: 'text.primary',
                      fontWeight: 600,
                      lineHeight: 1.4,
                    }}
                  >
                    {item.label}
                  </Typography>
                </Stack>
                <Typography
                  variant="body2"
                  color="text.secondary"
                  sx={{ lineHeight: 1.6, pl: '11px' }}
                >
                  {item.text}
                </Typography>
              </Box>
            )
          })}
        </Box>
      </Paper>
    )
  }

  if (numbered) {
    return (
      <Stack
        sx={{
          gap: 1.25,
          '& > :not(:first-of-type)': {
            pt: 1.25,
            borderTop: '1px solid',
            borderColor: 'surface.border',
          },
        }}
      >
        {items.map((item, idx) => (
          <Box
            key={item.label}
            sx={{ display: 'flex', alignItems: 'flex-start', gap: 1.25 }}
          >
            <Box
              component="span"
              aria-hidden
              sx={{
                width: 20,
                height: 20,
                mt: '1.5px',
                borderRadius: '6px',
                bgcolor: 'surface.raised',
                color: 'primary.main',
                fontFamily: MONO_STACK,
                fontSize: 11,
                fontWeight: 700,
                lineHeight: 1,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              {idx + 1}
            </Box>
            <Typography
              variant="body2"
              color="text.secondary"
              sx={{ lineHeight: 1.65, minWidth: 0 }}
            >
              <Box
                component="span"
                sx={{ color: 'text.primary', fontWeight: 600 }}
              >
                {item.label}
                {labelJoin}
              </Box>
              {item.text}
            </Typography>
          </Box>
        ))}
      </Stack>
    )
  }

  return (
    <Stack
      sx={{
        gap: 1,
        '& > :not(:first-of-type)': {
          pt: 1,
          borderTop: '1px solid',
          borderColor: 'surface.border',
        },
      }}
    >
      {items.map((item) => (
        <Box
          key={item.label}
          sx={{ display: 'flex', alignItems: 'baseline', gap: 1 }}
        >
          <Box
            component="span"
            aria-hidden
            sx={{
              width: 5,
              height: 5,
              borderRadius: '50%',
              bgcolor: 'primary.main',
              opacity: 0.75,
              flexShrink: 0,
              transform: 'translateY(-1.5px)',
            }}
          />
          <Typography
            variant="body2"
            color="text.secondary"
            sx={{ lineHeight: 1.65, minWidth: 0 }}
          >
            <Box
              component="span"
              sx={{ color: 'text.primary', fontWeight: 600 }}
            >
              {item.label}
              {labelJoin}
            </Box>
            {item.text}
          </Typography>
        </Box>
      ))}
    </Stack>
  )
}

export function GuideRelatedCard({
  related,
}: {
  related: {
    label: string
    href: string
    text: string
    cta: string
  }
}) {
  return (
    <Paper
      variant="outlined"
      sx={{ p: 2.5, borderColor: 'surface.border', bgcolor: 'surface.subtle' }}
    >
      <Typography variant="subtitle2" color="text.secondary" sx={{ mb: 0.75 }}>
        {related.label}
      </Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
        {related.text}
      </Typography>
      <Button
        component={RouterLink}
        to={related.href}
        variant="contained"
        size="small"
      >
        {related.cta}
      </Button>
    </Paper>
  )
}

interface TocProps {
  label: string
  entries: GuideTocEntry[]
  activeId: string
}

function ChapterCount({ entries, activeId }: TocProps) {
  return (
    <Typography
      component="span"
      sx={{
        fontFamily: MONO_STACK,
        fontSize: 12,
        color: 'text.secondary',
        whiteSpace: 'nowrap',
      }}
    >
      {entries.findIndex((item) => item.id === activeId) + 1} / {entries.length}
    </Typography>
  )
}

function TableOfContents({
  onClose,
  ...toc
}: TocProps & { onClose?: () => void }) {
  const { label, entries, activeId } = toc
  const t = useMessages()
  const list = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const container = list.current
    const item = container?.querySelector('[aria-current="true"]')
    if (!item || !container) return
    const bounds = container.getBoundingClientRect()
    const rect = item.getBoundingClientRect()
    if (rect.top < bounds.top || rect.bottom > bounds.bottom)
      container.scrollTop += rect.top - bounds.top - bounds.height / 3
  }, [activeId])
  return (
    <Stack component="nav" aria-label={label} sx={{ minHeight: 0 }}>
      <Stack
        direction="row"
        sx={{
          alignItems: 'center',
          gap: 1,
          pl: 2,
          pr: 1,
          minHeight: onClose ? 54 : 46,
          borderBottom: 1,
          borderColor: 'divider',
        }}
      >
        <Typography
          component="span"
          sx={{ fontSize: onClose ? 16 : 14, fontWeight: 600 }}
        >
          {label}
        </Typography>
        <ChapterCount {...toc} />
        <Box sx={{ ml: 'auto' }} />
        {onClose ? (
          <IconButton
            onClick={onClose}
            aria-label={t.common.close}
            sx={{ width: 44, height: 44 }}
          >
            <CloseRounded fontSize="small" />
          </IconButton>
        ) : (
          <CopySection id={activeId} />
        )}
      </Stack>
      <Stack
        ref={list}
        sx={{
          p: 1,
          gap: 0.25,
          overflowY: 'auto',
          overscrollBehavior: 'contain',
          scrollbarWidth: 'thin',
        }}
      >
        {entries.map((item) => {
          const active = item.id === activeId
          return (
            <Fragment key={item.id}>
              {item.group && (
                <Typography
                  variant="caption"
                  sx={{
                    pl: 1.75,
                    mt: 1.25,
                    color: 'primary.main',
                    fontWeight: 600,
                  }}
                >
                  {item.group}
                </Typography>
              )}
              <ButtonBase
                onClick={() => {
                  onClose?.()
                  scrollToGuideId(item.id)
                }}
                aria-current={active ? 'true' : undefined}
                sx={{
                  position: 'relative',
                  display: 'block',
                  width: '100%',
                  textAlign: 'left',
                  pl: item.nested ? 3.5 : 1.75,
                  pr: 1.25,
                  py: 0.75,
                  // Explicit px rather than shorthand `1`, because the theme's
                  // 16px base radius would turn a single-line item into a full
                  // pill and bend any left border into a curved crescent.
                  borderRadius: '8px',
                  color: active
                    ? 'primary.main'
                    : item.nested
                      ? 'text.secondary'
                      : 'text.primary',
                  bgcolor: active ? 'surface.subtle' : 'transparent',
                  fontWeight: active ? 600 : item.nested ? 400 : 500,
                  minHeight: onClose ? 44 : 34,
                  fontSize: onClose ? 15 : 13,
                  lineHeight: 1.35,
                  transition: 'background-color 140ms ease, color 140ms ease',
                  '&::before': {
                    content: '""',
                    position: 'absolute',
                    left: 6,
                    top: '50%',
                    transform: 'translateY(-50%)',
                    width: 2.5,
                    height: active ? 14 : 0,
                    borderRadius: '999px',
                    bgcolor: 'primary.main',
                    opacity: active ? 1 : 0,
                    transition: 'height 140ms ease, opacity 140ms ease',
                  },
                  '&:hover': {
                    bgcolor: 'surface.subtle',
                    color: active ? 'primary.main' : 'text.primary',
                  },
                }}
              >
                {item.label}
              </ButtonBase>
            </Fragment>
          )
        })}
      </Stack>
    </Stack>
  )
}

function MobileToc(toc: TocProps) {
  const { label, entries, activeId } = toc
  const [open, setOpen] = useState(false)
  const active = entries.find((item) => item.id === activeId) ?? entries[0]
  return (
    <Stack
      direction="row"
      sx={{
        alignItems: 'center',
        position: 'sticky',
        top: 'calc(64px + env(safe-area-inset-top, 0px))',
        zIndex: 2,
        mx: -2,
        px: 1,
        height: 48,
        bgcolor: 'background.default',
        borderBottom: 1,
        borderColor: 'surface.border',
        '& .MuiIconButton-root': { width: 44, height: 44 },
      }}
    >
      <ButtonBase
        aria-label={label + ' · ' + active?.label}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(true)}
        sx={{
          minWidth: 0,
          flex: 1,
          height: 44,
          px: 1,
          gap: 1,
          borderRadius: '10px',
        }}
      >
        <FormatListBulletedRounded
          sx={{ fontSize: 20, color: 'primary.main' }}
        />
        <Typography noWrap sx={{ fontWeight: 600 }}>
          {active?.label}
        </Typography>
        <ExpandMoreRounded sx={{ fontSize: 18, color: 'text.secondary' }} />
        <Box sx={{ ml: 'auto' }} />
        <ChapterCount {...toc} />
      </ButtonBase>
      <CopySection id={activeId} />
      <Drawer
        anchor="bottom"
        open={open}
        onClose={() => setOpen(false)}
        slotProps={{
          paper: {
            'aria-label': label,
            sx: {
              maxHeight: '78dvh',
              width: '100%',
              maxWidth: 620,
              mx: 'auto',
              borderRadius: '18px 18px 0 0',
              backgroundImage: 'none',
              pb: 'env(safe-area-inset-bottom, 0px)',
            },
          },
        }}
      >
        <TableOfContents {...toc} onClose={() => setOpen(false)} />
      </Drawer>
    </Stack>
  )
}

function readBookmark(key: string) {
  if (!key) return null
  try {
    const mark = JSON.parse(localStorage.getItem(key) ?? 'null')
    if (
      typeof mark?.id === 'string' &&
      Number.isFinite(mark.fraction) &&
      mark.fraction >= 0 &&
      mark.fraction <= 1
    )
      return { id: mark.id as string, fraction: mark.fraction as number }
  } catch {
    /* Storage is optional. */
  }
  return null
}

function sectionHeight(entries: GuideTocEntry[], id: string, top: number) {
  const next = entries[entries.findIndex((e) => e.id === id) + 1]
  const end =
    (next && document.getElementById(next.id)?.getBoundingClientRect().top) ??
    document.documentElement.scrollHeight - window.scrollY
  return Math.max(1, end - top)
}

export default function GuideLayout({
  tocLabel,
  entries,
  children,
}: {
  tocLabel: string
  entries: GuideTocEntry[]
  children: ReactNode
}) {
  const location = useLocation()
  const t = useMessages()
  const key = ['/indicators', '/theories'].includes(location.pathname)
    ? 'guide-progress:' + location.pathname
    : ''
  const [bookmark, setBookmark] = useState(() => readBookmark(key))
  const resumeEntry =
    !location.hash && bookmark && entries.find((e) => e.id === bookmark.id)
  const resume = () => {
    if (!bookmark) return
    const target = document.getElementById(bookmark.id)
    if (!target) return
    const height = sectionHeight(
      entries,
      bookmark.id,
      target.getBoundingClientRect().top,
    )
    scrollToGuideId(bookmark.id, 'instant', false)
    window.scrollBy({ top: height * bookmark.fraction, behavior: 'instant' })
  }
  const [activeId, setActiveId] = useState(entries[0]?.id ?? '')
  const theme = useTheme()
  const mdUp = useMediaQuery(theme.breakpoints.up('md'))
  const toc = { label: tocLabel, entries, activeId }
  const progress = useRef<HTMLDivElement>(null)

  // Scroll to URL `#hash` target on initial mount or cross-page navigation
  // (e.g. jumping from Cmd+K to `/indicators#rsi` or `/discipline#sizer`).
  useEffect(() => {
    const rawHash = location.hash.replace(/^#/, '')
    if (!rawHash) return
    let decoded = rawHash
    try {
      decoded = decodeURIComponent(rawHash)
    } catch {
      // Keep raw hash if malformed percent encoding.
    }
    const frame = requestAnimationFrame(() => {
      const target = document.getElementById(decoded)
      if (!target) return
      target.scrollIntoView({ behavior: 'instant', block: 'start' })
      if (entries.some((e) => e.id === decoded)) {
        setActiveId(decoded)
      }
    })
    return () => cancelAnimationFrame(frame)
  }, [location.hash, entries])

  useEffect(() => {
    const ids = entries.map((e) => e.id)
    if (!ids.length) return
    let frame = 0

    const readHeaderClearance = () => {
      const headerBottom =
        document.querySelector('header')?.getBoundingClientRect().bottom ?? 64
      return mdUp ? headerBottom + 24 : headerBottom + 48 + 12
    }

    let dirty = false
    let timer = 0
    let pending = ''
    const flush = () => {
      window.clearTimeout(timer)
      if (!pending) return
      try {
        localStorage.setItem(key, pending)
      } catch {
        /* Storage is optional. */
      }
      pending = ''
    }
    const sync = () => {
      frame = 0
      const clearance = readHeaderClearance()
      let current = ids[0]
      for (const id of ids) {
        const el = document.getElementById(id)
        if (el && el.getBoundingClientRect().top <= clearance + 1) {
          current = id
        }
      }
      const doc = document.documentElement
      const range = doc.scrollHeight - window.innerHeight
      if (progress.current) {
        const fraction = Math.min(
          1,
          Math.max(0, window.scrollY / Math.max(1, range)),
        )
        progress.current.style.transform = `scaleX(${fraction})`
      }
      if (range > 0 && window.scrollY >= range - 2) {
        current = ids[ids.length - 1]
      }
      if (key && dirty && window.scrollY > clearance) {
        const top = document
          .getElementById(current)
          ?.getBoundingClientRect().top
        if (top !== undefined) {
          const fraction = Math.min(
            1,
            Math.max(
              0,
              (clearance - top) / sectionHeight(entries, current, top),
            ),
          )
          pending = JSON.stringify({ id: current, fraction })
          window.clearTimeout(timer)
          timer = window.setTimeout(flush, 300)
        }
      }
      dirty = false
      setActiveId(current)
    }

    const onScroll = () => {
      if (frame) return
      frame = requestAnimationFrame(sync)
    }

    sync()
    const observer = new ResizeObserver(onScroll)
    observer.observe(document.body)
    const recordScroll = () => {
      dirty = true
      onScroll()
    }
    window.addEventListener('pagehide', flush)
    window.addEventListener('scroll', recordScroll, { passive: true })
    window.addEventListener('resize', onScroll)
    return () => {
      observer.disconnect()
      if (frame) cancelAnimationFrame(frame)
      flush()
      window.removeEventListener('pagehide', flush)
      window.removeEventListener('scroll', recordScroll)
      window.removeEventListener('resize', onScroll)
    }
  }, [entries, mdUp, key])

  return (
    <Box sx={{ maxWidth: 1180, mx: 'auto' }}>
      <Box
        ref={progress}
        aria-hidden
        sx={{
          position: 'fixed',
          top: 'calc(65px + env(safe-area-inset-top, 0px))',
          left: 0,
          width: '100%',
          height: 2,
          zIndex: 3,
          pointerEvents: 'none',
          bgcolor: 'primary.main',
          transformOrigin: 'left',
          transform: 'scaleX(0)',
        }}
      />
      {!mdUp && <MobileToc {...toc} />}

      <Box
        sx={{
          display: 'grid',
          gap: 3,
          gridTemplateColumns: {
            xs: '1fr',
            md: '212px minmax(0, 1fr)',
            lg: '232px minmax(0, 1fr)',
          },
          alignItems: 'start',
          mt: { xs: 1.5, md: 0 },
        }}
      >
        {mdUp && (
          <Paper
            variant="outlined"
            sx={{
              position: 'sticky',
              top: GUIDE_STICKY_TOP_MD,
              display: 'flex',
              flexDirection: 'column',
              overflow: 'hidden',
              maxHeight: 'calc(100dvh - 104px - env(safe-area-inset-top, 0px))',
              borderColor: 'surface.border',
            }}
          >
            <TableOfContents {...toc} />
          </Paper>
        )}

        <Stack
          sx={{
            gap: 2.5,
            minWidth: 0,
            overflowWrap: 'anywhere',
            '& h2': { textWrap: 'balance' },
            '& h1': {
              fontSize: { xs: 26, sm: 32 },
              letterSpacing: '-0.025em',
              lineHeight: 1.3,
            },
            '& p.MuiTypography-body2, & li.MuiTypography-body2, & p.MuiTypography-body1':
              {
                fontSize: 15,
                lineHeight: 1.8,
                maxWidth: '72ch',
                textWrap: 'pretty',
              },
            '& .MuiTableCell-body': { lineHeight: 1.7, py: 1.25 },
          }}
        >
          {resumeEntry && (
            <Stack direction="row" sx={{ alignItems: 'center', gap: 1 }}>
              <Button variant="outlined" onClick={resume} sx={{ minWidth: 0 }}>
                <Typography component="span" variant="inherit" noWrap>
                  {t.common.resumeReading} · {resumeEntry.label}
                </Typography>
              </Button>
              <IconButton
                aria-label={t.common.close}
                onClick={() => setBookmark(null)}
              >
                <CloseRounded fontSize="small" />
              </IconButton>
            </Stack>
          )}
          {children}
        </Stack>
      </Box>
    </Box>
  )
}
