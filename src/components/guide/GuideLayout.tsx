import {
  Box,
  Button,
  ButtonBase,
  Chip,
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
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link as RouterLink, useLocation } from 'react-router'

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
      sx={{ p: 2, bgcolor: 'surface.subtle', borderColor: 'surface.border' }}
    >
      <Typography variant="h6" sx={{ fontWeight: 600, lineHeight: 1.3 }}>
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
}: {
  items: string[]
  plain?: boolean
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
}: {
  items: { label: string; text: string }[]
  labelJoin: string
}) {
  return (
    <Stack sx={{ gap: 1 }}>
      {items.map((item) => (
        <Typography key={item.label} variant="body2" color="text.secondary">
          <Box component="span" sx={{ color: 'text.primary', fontWeight: 500 }}>
            {item.label}
            {labelJoin}
          </Box>
          {item.text}
        </Typography>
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

function TableOfContents({
  label,
  entries,
  activeId,
}: {
  label: string
  entries: GuideTocEntry[]
  activeId: string
}) {
  return (
    <Paper
      component="nav"
      aria-label={label}
      variant="outlined"
      sx={{
        p: 1.5,
        borderColor: 'surface.border',
        bgcolor: 'background.paper',
      }}
    >
      <Typography
        variant="caption"
        color="text.secondary"
        sx={{ pl: 1.75, pr: 1.25, mb: 0.75, display: 'block', fontWeight: 600 }}
      >
        {label}
      </Typography>
      <Stack sx={{ gap: 0.25 }}>
        {entries.map((item) => {
          const active = item.id === activeId
          return (
            <ButtonBase
              key={item.id}
              onClick={() => scrollToGuideId(item.id)}
              aria-current={active ? 'true' : undefined}
              sx={{
                position: 'relative',
                display: 'block',
                width: '100%',
                textAlign: 'left',
                pl: 1.75,
                pr: 1.25,
                py: 0.75,
                // Explicit px rather than shorthand `1`, because the theme's
                // 16px base radius would turn a single-line item into a full
                // pill and bend any left border into a curved crescent.
                borderRadius: '8px',
                color: active ? 'primary.main' : 'text.secondary',
                bgcolor: active ? 'surface.subtle' : 'transparent',
                fontWeight: active ? 600 : 400,
                fontSize: 13,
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
          )
        })}
      </Stack>
    </Paper>
  )
}

function MobileToc({
  label,
  entries,
  activeId,
}: {
  label: string
  entries: GuideTocEntry[]
  activeId: string
}) {
  const scrollerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const container = scrollerRef.current
    if (!container) return
    const activeChip = container.querySelector<HTMLElement>(
      `[data-toc-id="${CSS.escape(activeId)}"]`,
    )
    if (!activeChip) return
    const targetLeft =
      activeChip.offsetLeft -
      container.clientWidth / 2 +
      activeChip.clientWidth / 2
    container.scrollTo({
      left: Math.max(0, targetLeft),
      behavior: 'smooth',
    })
  }, [activeId])

  return (
    <Box
      component="nav"
      aria-label={label}
      sx={{
        display: { xs: 'block', md: 'none' },
        position: 'sticky',
        top: 'calc(64px + env(safe-area-inset-top, 0px))',
        zIndex: 2,
        mx: -2,
        px: 2,
        py: 1,
        bgcolor: 'background.default',
        borderBottom: '1px solid',
        borderColor: 'surface.border',
      }}
    >
      <Stack
        ref={scrollerRef}
        direction="row"
        sx={{ gap: 1, overflowX: 'auto', pb: 0.5, scrollbarWidth: 'thin' }}
      >
        {entries.map((item) => (
          <Chip
            key={item.id}
            data-toc-id={item.id}
            size="small"
            label={item.label}
            onClick={() => scrollToGuideId(item.id)}
            color={item.id === activeId ? 'primary' : 'default'}
            variant={item.id === activeId ? 'filled' : 'outlined'}
            aria-current={item.id === activeId ? 'true' : undefined}
            sx={{ flexShrink: 0 }}
          />
        ))}
      </Stack>
    </Box>
  )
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
  const [activeId, setActiveId] = useState(entries[0]?.id ?? '')
  const theme = useTheme()
  const mdUp = useMediaQuery(theme.breakpoints.up('md'))
  const entryIdsKey = entries.map((e) => e.id).join('|')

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
      target.scrollIntoView({ behavior: 'smooth', block: 'start' })
      if (entries.some((e) => e.id === decoded)) {
        setActiveId(decoded)
      }
    })
    return () => cancelAnimationFrame(frame)
  }, [location.hash, entryIdsKey, entries])

  useEffect(() => {
    const ids = entries.map((e) => e.id)
    if (!ids.length) return
    let frame = 0

    const readHeaderClearance = () => {
      const headerBottom =
        document.querySelector('header')?.getBoundingClientRect().bottom ?? 64
      return mdUp ? headerBottom + 24 : headerBottom + 48 + 12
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
      if (window.scrollY + window.innerHeight >= doc.scrollHeight - 2) {
        current = ids[ids.length - 1]
      }
      setActiveId(current)
    }

    const onScroll = () => {
      if (frame) return
      frame = requestAnimationFrame(sync)
    }

    sync()
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll)
    return () => {
      if (frame) cancelAnimationFrame(frame)
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
    }
  }, [entryIdsKey, entries, mdUp])

  return (
    <Box sx={{ maxWidth: 1180, mx: 'auto' }}>
      <MobileToc label={tocLabel} entries={entries} activeId={activeId} />

      <Box
        sx={{
          display: 'grid',
          gap: 3,
          gridTemplateColumns: { xs: '1fr', md: '200px minmax(0, 1fr)' },
          alignItems: 'start',
          mt: { xs: 1.5, md: 0 },
        }}
      >
        <Box
          sx={{
            display: { xs: 'none', md: 'block' },
            position: 'sticky',
            top: GUIDE_STICKY_TOP_MD,
            maxHeight: 'calc(100dvh - 104px - env(safe-area-inset-top, 0px))',
            overflowY: 'auto',
          }}
        >
          <TableOfContents
            label={tocLabel}
            entries={entries}
            activeId={activeId}
          />
        </Box>

        <Stack sx={{ gap: 3, minWidth: 0 }}>{children}</Stack>
      </Box>
    </Box>
  )
}
