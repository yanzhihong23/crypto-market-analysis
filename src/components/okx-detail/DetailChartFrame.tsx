import { Box, Dialog, IconButton, Stack, Typography } from '@mui/material'
import FullscreenRounded from '@mui/icons-material/FullscreenRounded'
import CloseRounded from '@mui/icons-material/CloseRounded'
import { useState, type ReactNode } from 'react'

import { useMessages } from '../../i18n'

export default function DetailChartFrame({
  title,
  note,
  action,
  height,
  children,
  empty,
}: {
  title: string
  note?: string
  action?: ReactNode
  height: number
  children: ReactNode
  empty?: ReactNode
}) {
  const t = useMessages()
  const [expanded, setExpanded] = useState(false)
  return (
    <Box sx={{ contain: 'layout style' }}>
      <Stack
        direction="row"
        sx={{ gap: 1, alignItems: 'center', mb: 0.75, flexWrap: 'wrap' }}
      >
        <Box sx={{ flex: '1 1 140px' }}>
          <Typography
            component="span"
            sx={{ fontSize: 13, fontWeight: 600, mr: 1 }}
          >
            {title}
          </Typography>
          {note && (
            <Typography
              component="span"
              sx={{ fontSize: 12, color: 'text.secondary' }}
            >
              {note}
            </Typography>
          )}
        </Box>
        {action}
        {!empty && (
          <IconButton
            aria-label={t.detail.enlarge(title)}
            title={t.detail.enlarge(title)}
            onClick={() => setExpanded(true)}
            sx={{
              color: 'text.secondary',
              width: { xs: 40, sm: 32 },
              height: { xs: 40, sm: 32 },
            }}
          >
            <FullscreenRounded fontSize="small" />
          </IconButton>
        )}
      </Stack>
      {empty || <Box sx={{ height }}>{!expanded && children}</Box>}
      {expanded && (
        <Dialog
          open
          fullScreen
          onClose={() => setExpanded(false)}
          slotProps={{
            paper: {
              'aria-label': title,
              sx: {
                height: '100dvh',
                pt: 'env(safe-area-inset-top)',
                pb: 'max(12px,env(safe-area-inset-bottom))',
                pl: 'max(12px,env(safe-area-inset-left))',
                pr: 'max(12px,env(safe-area-inset-right))',
                backgroundImage: 'none',
              },
            },
          }}
        >
          <Stack
            direction="row"
            sx={{ gap: 1, alignItems: 'center', minHeight: 48 }}
          >
            <Typography sx={{ fontWeight: 600 }}>{title}</Typography>
            <IconButton
              aria-label={t.common.close}
              sx={{ ml: 'auto', width: 44, height: 44 }}
              onClick={() => setExpanded(false)}
            >
              <CloseRounded />
            </IconButton>
          </Stack>
          <Box sx={{ flex: 1, minHeight: 0 }}>{empty || children}</Box>
        </Dialog>
      )}
    </Box>
  )
}
