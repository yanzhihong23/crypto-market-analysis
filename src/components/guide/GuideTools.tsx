import {
  Box,
  Button,
  Dialog,
  IconButton,
  Link,
  Stack,
  Typography,
} from '@mui/material'
import CheckRounded from '@mui/icons-material/CheckRounded'
import LinkIcon from '@mui/icons-material/Link'
import ZoomInIcon from '@mui/icons-material/ZoomIn'
import { useState, type ReactNode } from 'react'
import { Link as RouterLink } from 'react-router'

import { useLocale } from '../../i18n'

import { scrollToGuideId } from './shared'

export function CopySection({ id }: { id: string }) {
  const zh = useLocale() === 'zh'
  const [status, setStatus] = useState('')
  const label = zh ? '复制章节链接' : 'Copy section link'
  async function copy() {
    const url = new URL(window.location.href)
    url.hash = id
    try {
      await navigator.clipboard.writeText(url.href)
      setStatus(zh ? '已复制' : 'Copied')
      setTimeout(() => setStatus(''), 1800)
    } catch {
      window.prompt(label, url.href)
    }
  }
  return (
    <>
      <IconButton size="small" aria-label={label} title={label} onClick={copy}>
        {status ? (
          <CheckRounded color="success" fontSize="small" />
        ) : (
          <LinkIcon fontSize="small" />
        )}
      </IconButton>
      <Typography
        component="span"
        role="status"
        sx={{
          position: 'absolute',
          width: '1px',
          height: '1px',
          clipPath: 'inset(50%)',
          overflow: 'hidden',
        }}
      >
        {status}
      </Typography>
    </>
  )
}

export function ZoomFigure({
  children,
  title,
}: {
  children: ReactNode
  title: string
}) {
  const [open, setOpen] = useState(false)
  const zh = useLocale() === 'zh'
  const label = (zh ? '放大图示 · ' : 'Enlarge diagram · ') + title
  return (
    <Box sx={{ minWidth: 0 }}>
      <Box
        component="div"
        role="button"
        tabIndex={0}
        aria-label={label}
        onClick={() => setOpen(true)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault()
            setOpen(true)
          }
        }}
        sx={{
          cursor: 'zoom-in',
          position: 'relative',
          '&:hover .zoom': { color: 'primary.main' },
        }}
      >
        {children}
        <ZoomInIcon
          className="zoom"
          sx={{
            position: 'absolute',
            bottom: 4,
            right: 4,
            color: 'text.secondary',
            bgcolor: 'background.paper',
            borderRadius: 1,
          }}
        />
      </Box>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        maxWidth="lg"
        fullWidth
        aria-label={label}
        sx={{ '& .MuiDialog-paper': { m: 1, width: 'calc(100% - 16px)' } }}
      >
        <Stack
          direction="row"
          sx={{
            alignItems: 'center',
            justifyContent: 'space-between',
            p: 1,
            pl: 2,
          }}
        >
          <Typography variant="subtitle2">{title}</Typography>
          <Button onClick={() => setOpen(false)}>
            {zh ? '关闭' : 'Close'}
          </Button>
        </Stack>
        <Box sx={{ overflow: 'auto' }}>
          <Box
            sx={{
              minWidth: 760,
              '& > *': { maxWidth: 'none !important', width: '100%' },
            }}
          >
            {children}
          </Box>
        </Box>
      </Dialog>
    </Box>
  )
}

export function GuideLinks({ links }: { links: string[][] }) {
  return (
    <Stack direction="row" sx={{ flexWrap: 'wrap', columnGap: 2, rowGap: 1 }}>
      {links.map(([to, label]) => (
        <Link
          key={to}
          component={RouterLink}
          to={to}
          variant="body2"
          underline="hover"
        >
          {label} ↗
        </Link>
      ))}
    </Stack>
  )
}

export function PathLinks({ ids }: { ids: [string, string][] }) {
  return (
    <Stack direction="row" sx={{ flexWrap: 'wrap', mt: 1 }}>
      {ids.map(([id, label]) => (
        <Button key={id} size="small" onClick={() => scrollToGuideId(id)}>
          {label} ↓
        </Button>
      ))}
    </Stack>
  )
}
