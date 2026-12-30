import { SvgIcon } from '@mui/material'

const paths = {
  compact:
    'M5 4h14a1 1 0 0 1 1 1v4H4V5a1 1 0 0 1 1-1ZM4 15h16v4a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1Z',
  volume: 'M4 19v-5m5 5V8m5 11v-8m5 8V4',
  radar: 'M21 12a9 9 0 1 1-9-9m5 9a5 5 0 1 1-5-5m0 5 8-8',
  backup: 'M3 10a9 9 0 1 1 2 8m-2-8V4m0 6h6m3-3v5l3 2',
  group: 'M4 4h5v5H4zM15 4h5v5h-5zM4 15h5v5H4zM14 17.5h7M17.5 14v7',
}

export default function MarketToolbarIcon({
  name,
}: {
  name: keyof typeof paths
}) {
  return (
    <SvgIcon
      sx={{
        fontSize: name === 'volume' || name === 'compact' ? 16 : 18,
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: name === 'volume' ? 2.6 : 1.8,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
      }}
    >
      <path d={paths[name]} />
    </SvgIcon>
  )
}
