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
    <Dialog
      open={open}
      onClose={onClose}
      fullWidth
      maxWidth="xs"
      slotProps={{
        paper: {
          sx: (theme) => ({
            border: `1px solid ${theme.vars.palette.surface.border}`,
            backgroundImage: 'none',
          }),
        },
      }}
    >
      <DialogTitle sx={{ fontSize: 16, fontWeight: 600, px: 3, pt: 2.5 }}>
        {t.addTicker.action}
      </DialogTitle>
      <DialogContent sx={{ px: 3, pb: 0 }}>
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
                sx={(theme) => ({
                  // Same radius and focus treatment as the selects elsewhere,
                  // instead of the default outlined field's squarer corner.
                  '& .MuiOutlinedInput-root': { borderRadius: '12px' },
                  '& .MuiOutlinedInput-notchedOutline': {
                    borderColor: theme.vars.palette.divider,
                  },
                  '& .Mui-focused .MuiOutlinedInput-notchedOutline': {
                    borderWidth: '1px',
                    borderColor: theme.vars.palette.text.primary,
                  },
                })}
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
            slotProps={{
              paper: {
                sx: (theme) => ({
                  mt: 0.5,
                  borderRadius: '12px',
                  border: `1px solid ${theme.vars.palette.surface.border}`,
                  backgroundImage: 'none',
                  boxShadow: theme.vars.palette.surface.shadow,
                }),
              },
              // Thirty rows is taller than most viewports; scroll them instead
              // of letting the list run off the bottom of the screen.
              listbox: { sx: { py: 0.5, maxHeight: 264 } },
            }}
          />

          {groups.length > 0 && (
            <Stack sx={{ gap: 0.75 }}>
              <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>
                {t.addTicker.group}
              </Typography>
              <Select
                size="small"
                value={groupId}
                onChange={(event) => setGroupId(event.target.value)}
                sx={{ fontSize: 14, fontWeight: 500 }}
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
      <DialogActions sx={{ px: 3, pb: 2.5, pt: 2.5, gap: 1 }}>
        <Button size="small" onClick={onClose} sx={{ color: 'text.secondary' }}>
          {t.common.cancel}
        </Button>
        <Button
          size="small"
          variant="contained"
          disabled={!newInstId}
          onClick={add}
          sx={(theme) => ({
            px: 2.5,
            // The theme's disabled contained style is a fixed pale blue that
            // glares against the dark background.
            '&:disabled': {
              color: theme.vars.palette.text.secondary,
              background: theme.vars.palette.surface.subtle,
            },
          })}
        >
          {t.common.add}
        </Button>
      </DialogActions>
    </Dialog>
  )
}
