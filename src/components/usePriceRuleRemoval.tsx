import { Button, Snackbar } from '@mui/material'
import { useState } from 'react'

import { useMessages } from '../i18n'
import { useAlertStore, type PriceAlertRule } from '../store/useAlertStore'

// Only explicit deletes are undoable. A target firing is still one-shot.
export function usePriceRuleRemoval() {
  const t = useMessages()
  const [deleted, setDeleted] = useState<PriceAlertRule[]>([])
  const remove = (id: string) => {
    const store = useAlertStore.getState()
    const rule = store.priceRules.find((r) => r.id === id)
    if (!rule) return
    store.removePriceRule(id)
    setDeleted((prev) => [...prev, rule])
  }
  const undo = () => {
    useAlertStore.setState((state) => ({
      priceRules: [
        ...deleted.filter(
          (r) => !state.priceRules.some((existing) => existing.id === r.id),
        ),
        ...state.priceRules,
      ],
    }))
    setDeleted([])
  }
  const latest = deleted[deleted.length - 1]
  const feedback = latest && (
    <Snackbar
      key={latest.id}
      open
      autoHideDuration={6000}
      onClose={(_, reason) => {
        if (reason !== 'clickaway') setDeleted([])
      }}
      message={
        t.priceAlert.deleted +
        ' · ' +
        (deleted.length > 1 ? deleted.length : latest.instId.split('-')[0])
      }
      action={
        <Button size="small" color="inherit" onClick={undo}>
          {t.priceAlert.undo}
        </Button>
      }
      sx={{ '& .MuiSnackbarContent-root': { minWidth: 0, flexWrap: 'nowrap' } }}
    />
  )
  return { remove, feedback }
}
