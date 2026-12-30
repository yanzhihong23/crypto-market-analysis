import {
  Autocomplete,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  MenuItem,
  Select,
  Stack,
  TextField,
  Typography,
  createFilterOptions,
} from '@mui/material'
import { useEffect, useMemo, useState } from 'react'

import { useOkxMarketStore } from '../store/useOkxMarketStore'
import { DEFAULT_GROUP_ID, useWatchlistStore } from '../store/useWatchlistStore'
import { okxTickerActions } from '../okx/okxTickerActions'
import { OkxInstrument } from '../types/okx'
import { numericFont } from '../fonts'
import { useMessages } from '../i18n'

import SymbolAvatar from './SymbolAvatar'

// Every perpetual OKX lists is an option, and Autocomplete renders the whole
// filtered set into the DOM. Capping it keeps an empty query from mounting
// several hundred rows and firing that many icon requests.
const filterOptions = createFilterOptions<OkxInstrument>({
  limit: 30,
  stringify: (option) => option.instId,
})

export default function AddTickerDialog({
  open,
  defaultGroupId = DEFAULT_GROUP_ID,
  onClose,
}: {
  open: boolean
  defaultGroupId?: string
  onClose: () => void
}) {
  const instruments = useOkxMarketStore((state) => state.instruments)
  const instIds = useWatchlistStore((state) => state.instIds)
  const groups = useWatchlistStore((state) => state.groups)
  const setInstIds = useWatchlistStore((state) => state.setInstIds)
  const setSymbolGroup = useWatchlistStore((state) => state.setSymbolGroup)
  const t = useMessages()

  const [newInstId, setNewInstId] = useState<string>('')
  const [groupId, setGroupId] = useState<string>(defaultGroupId)

  useEffect(() => {
    if (open) {
      setNewInstId('')
      setGroupId(defaultGroupId)
    }
  }, [open, defaultGroupId])

  const filteredInstruments = useMemo(() => {
    const watched = new Set(instIds)
    return instruments.filter((i) => !watched.has(i.instId))
  }, [instruments, instIds])

  const add = () => {
    if (!newInstId) return
    if (groupId !== DEFAULT_GROUP_ID) {
      setSymbolGroup(newInstId, groupId)
    }
    void okxTickerActions.add(newInstId)
    setInstIds([...instIds, newInstId])
    onClose()
  }

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="xs">
      <DialogTitle>{t.addTicker.action}</DialogTitle>
      <DialogContent sx={{ pb: 0 }}>
        <Stack sx={{ gap: 2 }}>
          <Autocomplete
            autoHighlight
            size="small"
            options={filteredInstruments}
            filterOptions={filterOptions}
            getOptionLabel={(option) => option.instId}
            noOptionsText={t.addTicker.noOptions}
            clearText={t.common.clear}
            openText={t.common.open}
            closeText={t.common.close}
            onChange={(_, value) => {
              setNewInstId(value?.instId ?? '')
            }}
            renderInput={(params) => (
              <TextField
                {...params}
                autoFocus
                placeholder={t.addTicker.placeholder}
              />
            )}
            renderOption={({ key, ...props }, option) => {
              const [symbol, ...rest] = option.instId.split('-')
              return (
                <Box
                  component="li"
                  key={key}
                  {...props}
                  sx={{ gap: 1.5, px: 1.5 }}
                >
                  <SymbolAvatar instId={option.instId} size={20} />
                  <Typography
                    sx={{
                      fontSize: 14,
                      fontWeight: 600,
                    }}
                  >
                    {symbol}
                  </Typography>
                  <Typography
                    sx={[
                      {
                        fontSize: 12,
                        color: 'text.secondary',
                      },
                      ...(Array.isArray(numericFont)
                        ? numericFont
                        : [numericFont]),
                    ]}
                  >
                    {rest.join('-')}
                  </Typography>
                </Box>
              )
            }}
          />

          {groups.length > 0 && (
            <Stack sx={{ gap: 0.75 }}>
              <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>
                {t.addTicker.group}
              </Typography>
              <Select
                size="small"
                inputProps={{ 'aria-label': t.addTicker.group }}
                value={groupId}
                onChange={(event) => setGroupId(event.target.value)}
                sx={{ height: 40, fontSize: 14, fontWeight: 500 }}
              >
                <MenuItem value={DEFAULT_GROUP_ID}>
                  {t.groups.defaultName}
                </MenuItem>
                {groups.map((group) => (
                  <MenuItem key={group.id} value={group.id}>
                    {group.name}
                  </MenuItem>
                ))}
              </Select>
            </Stack>
          )}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button variant="outlined" onClick={onClose}>
          {t.common.cancel}
        </Button>
        <Button variant="contained" disabled={!newInstId} onClick={add}>
          {t.common.add}
        </Button>
      </DialogActions>
    </Dialog>
  )
}
