import { Badge, IconButton, Tooltip } from '@mui/material'
import NotificationsNoneIcon from '@mui/icons-material/NotificationsNone'
import { Suspense, useCallback, useState, type MouseEvent } from 'react'

import { useAlertStore } from '../store/useAlertStore'
import { useMessages } from '../i18n'
import { lazyPage } from '../utils/lazyPage'

const AlertBellPopover = lazyPage(() => import('./AlertBellPopover'))

/**
 * Lightweight resident bell button in `TopBar`.
 *
 * Subscribes only to the unseen alert count while closed; the 50-entry log,
 * outcome summary, and channel switches live in `AlertBellPopover` and mount
 * only when opened.
 */
export default function AlertBell() {
  const unseen = useAlertStore((state) => {
    let count = 0
    for (const alert of state.alerts) {
      if ((alert.risk?.failedAt ?? alert.at) > state.seenAt) count += 1
    }
    return count
  })
  const markSeen = useAlertStore((state) => state.markSeen)
  const t = useMessages()

  const [anchorEl, setAnchorEl] = useState<HTMLElement | null>(null)

  const handleOpen = useCallback(
    (event: MouseEvent<HTMLElement>) => {
      setAnchorEl(event.currentTarget)
      markSeen()
    },
    [markSeen],
  )

  const handleClose = useCallback(() => {
    setAnchorEl(null)
  }, [])

  return (
    <>
      <Tooltip title={t.alerts.title} arrow>
        <IconButton
          size="small"
          aria-label={unseen ? t.alerts.titleUnseen(unseen) : t.alerts.title}
          onClick={handleOpen}
          sx={{ color: 'text.secondary' }}
        >
          <Badge
            variant="dot"
            invisible={!unseen}
            sx={{
              '& .MuiBadge-dot': {
                backgroundColor: 'signal.main',
                minWidth: 7,
                height: 7,
              },
            }}
          >
            <NotificationsNoneIcon sx={{ fontSize: 20 }} />
          </Badge>
        </IconButton>
      </Tooltip>

      {anchorEl && (
        <Suspense fallback={null}>
          <AlertBellPopover anchorEl={anchorEl} onClose={handleClose} />
        </Suspense>
      )}
    </>
  )
}
