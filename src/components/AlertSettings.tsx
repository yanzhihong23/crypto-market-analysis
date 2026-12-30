import { ButtonBase, Divider, Stack, Switch, Typography } from '@mui/material'
import VolumeUpRoundedIcon from '@mui/icons-material/VolumeUpRounded'
import { type ReactNode, useCallback, useState } from 'react'

import { useAlertStore } from '../store/useAlertStore'
import {
  beep,
  notificationPermission,
  requestNotificationPermission,
} from '../utils/alarm'
import { useMessages } from '../i18n'

function ChannelSwitch({
  label,
  checked,
  disabled,
  action,
  onChange,
}: {
  label: string
  checked: boolean
  disabled?: boolean
  action?: ReactNode
  onChange: (checked: boolean) => void
}) {
  return (
    <Stack
      direction="row"
      sx={{
        alignItems: 'center',
        justifyContent: 'space-between',
        minHeight: 44,
        gap: 1,
      }}
    >
      <Stack
        direction="row"
        sx={{ alignItems: 'center', gap: 0.5, flexWrap: 'wrap' }}
      >
        <Typography sx={{ fontSize: 14 }}>{label}</Typography>
        {action}
      </Stack>
      <Switch
        size="small"
        slotProps={{ input: { 'aria-label': label } }}
        checked={checked}
        disabled={disabled}
        onChange={(_, next) => onChange(next)}
      />
    </Stack>
  )
}

export default function AlertSettings() {
  const notificationsEnabled = useAlertStore(
    (state) => state.notificationsEnabled,
  )
  const setNotificationsEnabled = useAlertStore(
    (state) => state.setNotificationsEnabled,
  )
  const tapeEnabled = useAlertStore((state) => state.tapeEnabled)
  const setTapeEnabled = useAlertStore((state) => state.setTapeEnabled)
  const soundEnabled = useAlertStore((state) => state.soundEnabled)
  const setSoundEnabled = useAlertStore((state) => state.setSoundEnabled)
  const quietWhenPresent = useAlertStore((state) => state.quietWhenPresent)
  const setQuietWhenPresent = useAlertStore(
    (state) => state.setQuietWhenPresent,
  )
  const highPriorityOnly = useAlertStore((state) => state.highPriorityOnly)
  const setHighPriorityOnly = useAlertStore(
    (state) => state.setHighPriorityOnly,
  )
  const t = useMessages()
  const [permission, setPermission] = useState(notificationPermission)

  const toggleNotifications = useCallback(
    async (enabled: boolean) => {
      if (!enabled) {
        setNotificationsEnabled(false)
        return
      }
      const result = await requestNotificationPermission()
      setPermission(notificationPermission)
      setNotificationsEnabled(result === 'granted')
    },
    [setNotificationsEnabled],
  )

  const toggleSound = useCallback(
    (enabled: boolean) => {
      setSoundEnabled(enabled)
      if (enabled) beep()
    },
    [setSoundEnabled],
  )

  const denied = permission === 'denied'
  const unsupported = permission === 'unsupported'

  return (
    <Stack sx={{ gap: 1, px: 2.5, py: 2 }}>
      <Typography variant="subtitle2" color="text.secondary">
        {t.alerts.channels}
      </Typography>
      <ChannelSwitch
        label={t.alerts.tape}
        checked={tapeEnabled}
        onChange={setTapeEnabled}
      />

      <Stack sx={{ gap: 0.5 }}>
        <ChannelSwitch
          label={t.alerts.desktopNotifications}
          checked={notificationsEnabled}
          disabled={denied || unsupported}
          onChange={(checked) => void toggleNotifications(checked)}
        />
        {(denied || unsupported) && (
          <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>
            {denied ? t.alerts.blocked : t.alerts.unsupported}
          </Typography>
        )}

        <ChannelSwitch
          label={t.alerts.sound}
          checked={soundEnabled}
          action={
            soundEnabled ? (
              <Stack
                direction="row"
                sx={{ alignItems: 'center', gap: 0.5, ml: 0.5 }}
              >
                <ButtonBase
                  onClick={() => beep('signal')}
                  sx={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 0.25,
                    px: 0.75,
                    py: 0.875,
                    borderRadius: '6px',
                    fontSize: 12,
                    color: 'text.secondary',
                    backgroundColor: 'surface.subtle',
                    '&:hover': { color: 'text.primary' },
                  }}
                >
                  <VolumeUpRoundedIcon sx={{ fontSize: 13 }} />
                  {t.alerts.testSignalSound}
                </ButtonBase>
                <ButtonBase
                  onClick={() => beep('price')}
                  sx={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 0.25,
                    px: 0.75,
                    py: 0.875,
                    borderRadius: '6px',
                    fontSize: 12,
                    color: 'signal.main',
                    backgroundColor: 'signal.surface',
                    '&:hover': { opacity: 0.85 },
                  }}
                >
                  <VolumeUpRoundedIcon sx={{ fontSize: 13 }} />
                  {t.alerts.testPriceSound}
                </ButtonBase>
              </Stack>
            ) : undefined
          }
          onChange={toggleSound}
        />
      </Stack>
      <Divider sx={{ my: 1 }} />
      <Typography variant="subtitle2" color="text.secondary">
        {t.alerts.filters}
      </Typography>
      <ChannelSwitch
        label={t.alerts.onlyWhenAway}
        checked={quietWhenPresent}
        onChange={setQuietWhenPresent}
      />
      {quietWhenPresent && (
        <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>
          {t.alerts.awayMeans}
        </Typography>
      )}

      <ChannelSwitch
        label={t.alerts.highPriorityOnly}
        checked={highPriorityOnly}
        onChange={setHighPriorityOnly}
      />
      {highPriorityOnly && (
        <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>
          {t.alerts.highPriorityOnlyHint}
        </Typography>
      )}
    </Stack>
  )
}
