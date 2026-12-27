import { Skeleton, Stack } from '@mui/material'
import { memo } from 'react'

import TickerContainer from './TickerContainer'

const chipSx = { borderRadius: 11 } as const

function BinanceTickerCardSkeleton() {
  return (
    <TickerContainer pending>
      <Stack direction="row" sx={{ alignItems: 'center', gap: 1 }}>
        <Skeleton variant="circular" width={24} height={24} />
        <Skeleton variant="text" width={64} sx={{ fontSize: 17 }} />
        <Skeleton variant="text" width={58} sx={{ fontSize: 20, ml: 'auto' }} />
      </Stack>

      <Stack
        direction="row"
        sx={{ alignItems: 'baseline', justifyContent: 'space-between', gap: 1 }}
      >
        <Skeleton
          variant="text"
          width="58%"
          sx={{ fontSize: 34, lineHeight: 1.15 }}
        />
      </Stack>

      <Stack sx={{ gap: 0.75 }}>
        <Stack
          direction="row"
          sx={{ alignItems: 'baseline', justifyContent: 'space-between' }}
        >
          <Skeleton variant="text" width={48} sx={{ fontSize: 12 }} />
          <Skeleton variant="text" width={48} sx={{ fontSize: 12 }} />
        </Stack>
        <Skeleton variant="rounded" height={3} />
      </Stack>

      <Stack
        direction="row"
        sx={{ alignItems: 'center', justifyContent: 'space-between' }}
      >
        <Stack direction="row" sx={{ alignItems: 'center', gap: 0.75 }}>
          <Skeleton variant="rounded" width={54} height={22} sx={chipSx} />
          <Skeleton variant="rounded" width={44} height={22} sx={chipSx} />
        </Stack>
        <Skeleton variant="text" width={44} sx={{ fontSize: 13 }} />
      </Stack>
    </TickerContainer>
  )
}

export default memo(BinanceTickerCardSkeleton)
