import type { SvgIconProps } from '@mui/material/SvgIcon'
import AlarmOnOutlined from '@mui/icons-material/AlarmOnOutlined'
import AlarmOutlined from '@mui/icons-material/AlarmOutlined'
import VolumeOffOutlined from '@mui/icons-material/VolumeOffOutlined'
import VolumeDownOutlined from '@mui/icons-material/VolumeDownOutlined'
import VolumeUpOutlined from '@mui/icons-material/VolumeUpOutlined'

import type { SymbolAlertMode } from '../utils/alertEngine'

const modeIcons = {
  default: VolumeUpOutlined,
  'high-only': VolumeDownOutlined,
  muted: VolumeOffOutlined,
} satisfies Record<SymbolAlertMode, typeof VolumeUpOutlined>

export function AlertModeIcon({
  mode,
  ...props
}: SvgIconProps & { mode: SymbolAlertMode }) {
  const Icon = modeIcons[mode]
  return <Icon {...props} />
}

export function PriceAlertIcon({
  active = false,
  ...props
}: SvgIconProps & { active?: boolean }) {
  const Icon = active ? AlarmOnOutlined : AlarmOutlined
  return <Icon {...props} />
}
