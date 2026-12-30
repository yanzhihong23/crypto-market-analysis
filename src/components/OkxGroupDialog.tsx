import {
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  TextField,
} from '@mui/material'
import { type FormEvent, useEffect, useState } from 'react'

import { useMessages } from '../i18n'

/**
 * Shared dialog for creating or renaming a watchlist group. Submitting an empty
 * or whitespace-only name is blocked so a section header never renders blank.
 */
export default function OkxGroupDialog({
  open,
  title,
  initialName = '',
  submitLabel,
  onClose,
  onSubmit,
}: {
  open: boolean
  title: string
  initialName?: string
  submitLabel: string
  onClose: () => void
  onSubmit: (name: string) => void
}) {
  const t = useMessages()
  const [name, setName] = useState(initialName)

  useEffect(() => {
    if (open) setName(initialName)
  }, [open, initialName])

  const trimmed = name.trim()

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    if (!trimmed) return
    onSubmit(trimmed)
    onClose()
  }

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="xs">
      <form onSubmit={handleSubmit}>
        <DialogTitle>{title}</DialogTitle>
        <DialogContent sx={{ pb: 0 }}>
          <TextField
            autoFocus
            fullWidth
            size="small"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder={t.groups.namePlaceholder}
            slotProps={{
              htmlInput: {
                maxLength: 24,
                'aria-label': t.groups.nameLabel,
              },
            }}
          />
        </DialogContent>
        <DialogActions>
          <Button
            variant="outlined"

            onClick={onClose}
          >
            {t.common.cancel}
          </Button>
          <Button
            type="submit"

            variant="contained"
            disabled={!trimmed}
          >
            {submitLabel}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  )
}
