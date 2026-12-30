import { Stack, Typography } from '@mui/material'
import { memo, useMemo } from 'react'

import SymbolAvatar from './SymbolAvatar'

function OkxLogoSymbol({ instId }: { instId: string }) {
  const symbol = useMemo(() => instId.split('-')[0], [instId])

  return (
    <Stack
      component="span"
      direction="row"
      sx={{
        alignItems: 'center',
        gap: 0.75,
        minWidth: 0,
        zIndex: 2,
      }}
    >
      <SymbolAvatar instId={instId} />
      <Typography
        component="span"
        noWrap
        sx={{
          fontSize: 17,
          fontWeight: 600,
          letterSpacing: 0.2,
        }}
      >
        {symbol}
      </Typography>
    </Stack>
  )
}

export default memo(OkxLogoSymbol)
