import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  IconButton,
  Stack,
  Typography,
} from '@mui/material'
import CloseIcon from '@mui/icons-material/Close'
import ContentCopyRoundedIcon from '@mui/icons-material/ContentCopyRounded'
import DownloadRoundedIcon from '@mui/icons-material/DownloadRounded'
import UploadFileOutlinedIcon from '@mui/icons-material/UploadFileOutlined'
import { type ChangeEvent, useCallback, useRef, useState } from 'react'

import { numericFont } from '../fonts'
import { useMessages } from '../i18n'
import { useAlertStore } from '../store/useAlertStore'
import { useWatchlistStore } from '../store/useWatchlistStore'
import { formatDateTime } from '../utils/dateFormat'
import {
  applyWorkspaceBackup,
  buildWorkspaceBackup,
  parseWorkspaceBackup,
  type WorkspaceBackup,
} from '../utils/workspaceBackup'

export default function WorkspaceBackupDialog({
  open,
  onClose,
}: {
  open: boolean
  onClose: () => void
}) {
  const t = useMessages()
  const fileInputRef = useRef<HTMLInputElement>(null)
  const instCount = useWatchlistStore((state) => state.instIds.length)
  const groupCount = useWatchlistStore((state) => state.groups.length)
  const priceRuleCount = useAlertStore((state) => state.priceRules.length)
  const overrideCount = useAlertStore(
    (state) => Object.keys(state.symbolAlertModes).length,
  )

  const [pendingBackup, setPendingBackup] = useState<WorkspaceBackup | null>(
    null,
  )
  const [notice, setNotice] = useState<{
    severity: 'success' | 'error'
    text: string
  } | null>(null)

  const handleClose = useCallback(() => {
    setPendingBackup(null)
    setNotice(null)
    onClose()
  }, [onClose])

  const handleDownload = useCallback(() => {
    const backup = buildWorkspaceBackup()
    const content = JSON.stringify(backup, null, 2)
    const blob = new Blob([content], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `vigil-workspace-${formatDateTime(backup.exportedAt, 'MM-dd')}.json`
    link.click()
    URL.revokeObjectURL(url)
    setNotice({ severity: 'success', text: t.backup.exported })
  }, [t.backup])

  const handleCopy = useCallback(async () => {
    try {
      const content = JSON.stringify(buildWorkspaceBackup(), null, 2)
      await navigator.clipboard.writeText(content)
      setNotice({ severity: 'success', text: t.backup.copied })
    } catch {
      setNotice({ severity: 'error', text: t.backup.copyFailed })
    }
  }, [t.backup])

  const handleFileChange = useCallback(
    async (event: ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0]
      event.target.value = ''
      if (!file) return

      const result = parseWorkspaceBackup(await file.text())
      if (!result.ok) {
        setPendingBackup(null)
        setNotice({ severity: 'error', text: t.backup.invalidFile })
        return
      }
      setNotice(null)
      setPendingBackup(result.backup)
    },
    [t.backup],
  )

  const handleConfirmImport = useCallback(() => {
    if (!pendingBackup) return
    applyWorkspaceBackup(pendingBackup)
    setNotice({
      severity: 'success',
      text: t.backup.imported(pendingBackup.watchlist.instIds.length),
    })
    setPendingBackup(null)
  }, [pendingBackup, t.backup])

  return (
    <Dialog
      open={open}
      onClose={handleClose}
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
      <DialogTitle
        sx={{
          px: 3,
          pt: 2.5,
          pb: 1.5,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 1,
        }}
      >
        <Typography sx={{ fontSize: 16, fontWeight: 600 }}>
          {t.backup.title}
        </Typography>
        <IconButton
          size="small"
          aria-label={t.common.close}
          onClick={handleClose}
          sx={{ color: 'text.secondary' }}
        >
          <CloseIcon sx={{ fontSize: 18 }} />
        </IconButton>
      </DialogTitle>

      <DialogContent sx={{ px: 3, pb: 1, pt: 0.5 }}>
        <Stack sx={{ gap: 2 }}>
          <Typography sx={{ fontSize: 13, color: 'text.secondary' }}>
            {t.backup.subtitle}
          </Typography>

          <Box
            sx={(theme) => ({
              p: 1.5,
              borderRadius: '10px',
              backgroundColor: theme.vars.palette.surface.subtle,
            })}
          >
            <Typography sx={{ fontSize: 12, color: 'text.secondary', mb: 0.5 }}>
              {t.backup.currentTitle}
            </Typography>
            <Typography sx={{ fontSize: 13, fontWeight: 500, ...numericFont }}>
              {t.backup.summary(
                instCount,
                groupCount,
                priceRuleCount,
                overrideCount,
              )}
            </Typography>
          </Box>

          <Stack direction="row" sx={{ gap: 1 }}>
            <Button
              size="small"
              variant="contained"
              fullWidth
              startIcon={<DownloadRoundedIcon sx={{ fontSize: 17 }} />}
              onClick={handleDownload}
            >
              {t.backup.exportFile}
            </Button>
            <Button
              size="small"
              variant="outlined"
              startIcon={<ContentCopyRoundedIcon sx={{ fontSize: 16 }} />}
              onClick={() => void handleCopy()}
              sx={{ flexShrink: 0 }}
            >
              {t.backup.copyJson}
            </Button>
          </Stack>

          <Divider />

          <Stack sx={{ gap: 1 }}>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              hidden
              onChange={(event) => void handleFileChange(event)}
            />
            <Button
              size="small"
              variant="outlined"
              fullWidth
              startIcon={<UploadFileOutlinedIcon sx={{ fontSize: 17 }} />}
              onClick={() => fileInputRef.current?.click()}
            >
              {t.backup.importFile}
            </Button>

            {pendingBackup && (
              <Box
                sx={(theme) => ({
                  p: 1.5,
                  borderRadius: '10px',
                  border: `1px solid ${theme.vars.palette.signal.main}`,
                  backgroundColor: theme.vars.palette.signal.surface,
                })}
              >
                <Typography
                  sx={{ fontSize: 12, fontWeight: 600, color: 'signal.main' }}
                >
                  {t.backup.previewTitle}
                </Typography>
                <Typography
                  sx={{
                    fontSize: 12,
                    color: 'text.primary',
                    mt: 0.5,
                    ...numericFont,
                  }}
                >
                  {t.backup.summary(
                    pendingBackup.watchlist.instIds.length,
                    pendingBackup.watchlist.groups.length,
                    pendingBackup.alerts.priceRules.length,
                    Object.keys(pendingBackup.alerts.symbolAlertModes).length,
                  )}
                </Typography>
                <Stack direction="row" sx={{ gap: 1, mt: 1.25 }}>
                  <Button
                    size="small"
                    variant="contained"
                    onClick={handleConfirmImport}
                  >
                    {t.backup.confirmImport}
                  </Button>
                  <Button
                    size="small"
                    onClick={() => setPendingBackup(null)}
                    sx={{ color: 'text.secondary' }}
                  >
                    {t.common.cancel}
                  </Button>
                </Stack>
              </Box>
            )}
          </Stack>

          {notice && (
            <Alert
              severity={notice.severity}
              variant="outlined"
              onClose={() => setNotice(null)}
            >
              {notice.text}
            </Alert>
          )}
        </Stack>
      </DialogContent>

      <DialogActions sx={{ px: 3, pb: 2, pt: 1 }}>
        <Button
          size="small"
          onClick={handleClose}
          sx={{ color: 'text.secondary' }}
        >
          {t.common.close}
        </Button>
      </DialogActions>
    </Dialog>
  )
}
