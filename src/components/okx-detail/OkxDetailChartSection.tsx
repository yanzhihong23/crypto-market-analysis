import { Typography } from '@mui/material'
import { memo, type ReactNode } from 'react'

import { useMessages } from '../../i18n'
import {
  syncByTime,
  type ChartSignalMarker,
} from '../../utils/detailChartHelpers'
import BaseAreaChart from '../BaseAreaChart'

import DetailChartFrame from './DetailChartFrame'

function OkxDetailChartSection({
  title,
  note,
  headerAction,
  data,
  failed = false,
  stroke,
  secondaryKey,
  secondaryName,
  secondaryStroke,
  referenceY,
  levelLines,
  alertLines,
  signalMarkers,
  height,
  syncId,
  volumeKey,
  valueName,
  xDataFormatter,
  xTooltipFormatter,
  yDataFormatter,
  tooltipFormatter,
  volumeFormatter,
}: {
  title: string
  note?: string
  headerAction?: ReactNode
  data: { [key: string]: number | string | undefined }[]
  failed?: boolean
  stroke?: string
  secondaryKey?: string
  secondaryName?: string
  secondaryStroke?: string
  referenceY?: number
  levelLines?: { y: number; label: string }[]
  alertLines?: { y: number; label: string }[]
  signalMarkers?: ChartSignalMarker[]
  height: number
  syncId?: string
  volumeKey?: string
  valueName?: string
  xDataFormatter: (value: number) => string
  xTooltipFormatter?: (value: number) => string
  yDataFormatter?: (value: number) => string
  tooltipFormatter?: (value: number) => string
  volumeFormatter?: (value: number) => string
}) {
  const t = useMessages()

  return (
    <DetailChartFrame
      title={title}
      note={note}
      height={height}
      action={headerAction}
      empty={
        !data.length && (
          <Typography
            sx={{
              fontSize: 13,
              color: 'text.secondary',
              py: 4,
              textAlign: 'center',
            }}
          >
            {failed ? t.detail.failed : t.detail.empty}
          </Typography>
        )
      }
    >
      <BaseAreaChart
        data={data}
        xKey="time"
        yKey="value"
        volumeKey={volumeKey}
        secondaryKey={secondaryKey}
        secondaryName={secondaryName}
        secondaryStroke={secondaryStroke}
        valueName={valueName}
        height="100%"
        stroke={stroke}
        referenceY={referenceY}
        levelLines={levelLines}
        alertLines={alertLines}
        signalMarkers={signalMarkers}
        syncId={syncId}
        syncMethod={syncByTime}
        xDataFormatter={xDataFormatter}
        xTooltipFormatter={xTooltipFormatter}
        yDataFormatter={yDataFormatter}
        tooltipFormatter={tooltipFormatter}
        volumeFormatter={volumeFormatter}
      />
    </DetailChartFrame>
  )
}

export default memo(OkxDetailChartSection)
