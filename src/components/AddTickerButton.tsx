import { ButtonBase } from '@mui/material'
import AddIcon from '@mui/icons-material/Add'
import { Suspense, useCallback, useState } from 'react'

import { DEFAULT_GROUP_ID } from '../store/useWatchlistStore'
import { lazyPage } from '../utils/lazyPage'
import { useMessages } from '../i18n'

const AddTickerDialog = lazyPage(() => import('./AddTickerDialog'))

/**
 * Adding is the only watchlist action that has nowhere else to live: removing
 * a ticker is done on the card itself, so the paired remove button sat here
 * duplicating it behind an extra dialog.
 *
 * `cell` is the slot that trails the board, sized like a card. `standalone` is
 * for the empty state, where there is no grid for it to trail and the button
 * carries the whole call to action.
 */
export default function AddTickerButton({
  variant = 'cell',
  compact = false,
  defaultGroupId = DEFAULT_GROUP_ID,
}: {
  variant?: 'cell' | 'standalone'
  compact?: boolean
  defaultGroupId?: string
}) {
  const t = useMessages()
  const [open, setOpen] = useState(false)
  const handleClose = useCallback(() => setOpen(false), [])

  return (
    <>
      <ButtonBase
        aria-label={t.addTicker.action}
        onClick={() => setOpen(true)}
        sx={(theme) => ({
          flexDirection: compact ? 'row' : 'column',
          gap: 1,
          width: '100%',
          // Matches a card in the cell, and stays a button in the empty state,
          // where there is no row of cards to take its height from.
          height: variant === 'cell' ? '100%' : 'auto',
          minHeight: variant === 'cell' ? (compact ? 84 : 160) : 0,
          px: compact ? 2 : 2.5,
          py: variant === 'cell' ? (compact ? 1.5 : 2.5) : 1.5,
          maxWidth: variant === 'cell' ? 'none' : 200,
          borderRadius: '16px',
          fontSize: 14,
          fontWeight: 600,
          // Dashed and unfilled: the slot reads as the space a card would take
          // rather than as another card, and the prices keep the saturation.
          color: theme.vars.palette.text.secondary,
          border: `1px dashed ${theme.vars.palette.surface.border}`,
          transition: 'color 0.2s ease-out, border-color 0.2s ease-out',
          '&:hover': {
            color: theme.vars.palette.text.primary,
            borderColor: theme.vars.palette.surface.marker,
          },
        })}
      >
        <AddIcon sx={{ fontSize: 20 }} />
        {t.addTicker.action}
      </ButtonBase>

      {open && (
        <Suspense fallback={null}>
          <AddTickerDialog
            open
            defaultGroupId={defaultGroupId}
            onClose={handleClose}
          />
        </Suspense>
      )}
    </>
  )
}
