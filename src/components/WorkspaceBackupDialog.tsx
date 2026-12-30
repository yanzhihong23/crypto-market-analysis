import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogContent,
  DialogTitle,
  Divider,
  IconButton,
  Stack,
  Typography,
} from '@mui/material'
import CloseIcon from '@mui/icons-material/Close'
import ContentCopyRoundedIcon from '@mui/icons-material/ContentCopyRounded'
import ContentPasteRoundedIcon from '@mui/icons-material/ContentPasteRounded'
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

  const readId = useRef(0)

  const previewBackup = async (
    read: () => Promise<string>,
    failure: string,
  ) => {
    const id = ++readId.current
    setNotice(null)
    setPendingBackup(null)
    try {
      const result = parseWorkspaceBackup(await read())
      if (id !== readId.current) return
      if (result.ok) {
        setPendingBackup(result.backup)
      } else {
        setNotice({ severity: 'error', text: t.backup.invalidFile })
      }
    } catch {
      if (id === readId.current) setNotice({ severity: 'error', text: failure })
    }
  }

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (file) void previewBackup(() => file.text(), t.backup.invalidFile)
  }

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
      onPaste={(event) => {
        event.preventDefault()
        const text = event.clipboardData.getData('text/plain')
        void previewBackup(async () => text, t.backup.pasteFailed)
      }}
      fullWidth
      maxWidth="xs"
      slotProps={{
        paper: {
          sx: (theme) => ({
            border: `1px solid ${theme.vars.palette.surface.border}`,
            m: { xs: 1.5, sm: 4 },
            width: { xs: 'calc(100% - 24px)', sm: '100%' },
            backgroundImage: 'none',
          }),
        },
      }}
    >
      <DialogTitle
        sx={{
          px: { xs: 2, sm: 3 },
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

      <DialogContent sx={{ px: { xs: 2, sm: 3 }, pb: 3 }}>
        <Stack sx={{ gap: 2.5 }}>
          <Stack sx={{ gap: 1.25 }}>
            <Typography variant="subtitle2">{t.backup.currentTitle}</Typography>
            <BackupMetrics
              counts={[instCount, groupCount, priceRuleCount, overrideCount]}
            />
            <Box sx={actions}>
              <Button
                variant="contained"
                startIcon={<DownloadRoundedIcon />}
                onClick={handleDownload}
              >
                {t.backup.exportFile}
              </Button>
              <Button
                variant="outlined"
                startIcon={<ContentCopyRoundedIcon />}
                onClick={handleCopy}
              >
                {t.backup.copyJson}
              </Button>
            </Box>
          </Stack>
          <Divider />
          <Stack sx={{ gap: 1.25 }} aria-live="polite">
            <Box>
              <Typography variant="subtitle2">
                {pendingBackup ? t.backup.previewTitle : t.backup.restoreTitle}
              </Typography>
              <Typography
                sx={{
                  mt: 0.5,
                  fontSize: 13,
                  color: pendingBackup ? 'warning.main' : 'text.secondary',
                }}
              >
                {pendingBackup ? t.backup.warning : t.backup.restoreHint}
              </Typography>
            </Box>
            {pendingBackup ? (
              <>
                <BackupMetrics
                  counts={[
                    pendingBackup.watchlist.instIds.length,
                    pendingBackup.watchlist.groups.length,
                    pendingBackup.alerts.priceRules.length,
                    Object.keys(pendingBackup.alerts.symbolAlertModes).length,
                  ]}
                />
                <Box sx={actions}>
                  <Button
                    variant="outlined"
                    onClick={() => setPendingBackup(null)}
                  >
                    {t.common.cancel}
                  </Button>
                  <Button variant="contained" onClick={handleConfirmImport}>
                    {t.backup.confirmImport}
                  </Button>
                </Box>
              </>
            ) : (
              <Box sx={actions}>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".json,application/json"
                  hidden
                  onChange={handleFileChange}
                />
                <Button
                  variant="outlined"
                  startIcon={<UploadFileOutlinedIcon />}
                  onClick={() => fileInputRef.current?.click()}
                >
                  {t.backup.importFile}
                </Button>
                <Button
                  variant="outlined"
                  startIcon={<ContentPasteRoundedIcon />}
                  onClick={() =>
                    void previewBackup(
                      () => navigator.clipboard.readText(),
                      t.backup.pasteFailed,
                    )
                  }
                >
                  {t.backup.pasteJson}
                </Button>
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
    </Dialog>
  )
}

const actions = {
  display: 'grid',
  gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
  gap: 1.25,
  '& .MuiButton-root': {
    px: 1,
    minHeight: 40,
    fontSize: 13,
    borderRadius: '10px',
  },
}

function BackupMetrics({
  counts,
}: {
  counts: [number, number, number, number]
}) {
  const t = useMessages()
  return (
    <Box
      component="dl"
      sx={(theme) => ({
        display: 'grid',
        gridTemplateColumns: 'repeat(4, 1fr)',
        m: 0,
        py: 1.5,
        borderRadius: '10px',
        bgcolor: theme.vars.palette.surface.subtle,
        textAlign: 'center',
      })}
    >
      {t.backup.metrics.map((label, index) => (
        <Stack
          key={label}
          sx={{
            flexDirection: 'column-reverse',
            gap: 0.25,
            borderLeft: index ? 1 : 0,
            borderColor: 'divider',
          }}
        >
          <Typography
            component="dt"
            sx={{ fontSize: 12, color: 'text.secondary' }}
          >
            {label}
          </Typography>
          <Typography
            component="dd"
            sx={{ ...numericFont, fontWeight: 600, fontSize: 18 }}
          >
            {counts[index]}
          </Typography>
        </Stack>
      ))}
    </Box>
  )
}
