import PushPinRounded from '@mui/icons-material/PushPinRounded'
import PushPinOutlined from '@mui/icons-material/PushPinOutlined'

export default function TickerPinIcon({
  pinned,
  size,
}: {
  pinned: boolean
  size?: number
}) {
  const Icon = pinned ? PushPinRounded : PushPinOutlined
  return (
    <Icon
      sx={{
        transform: 'rotate(35deg)',
        flexShrink: 0,
        fontSize: size,
        color: pinned ? 'primary.main' : 'inherit',
      }}
    />
  )
}
