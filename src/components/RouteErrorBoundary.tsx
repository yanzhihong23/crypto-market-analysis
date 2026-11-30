import { Button, Paper, Stack, Typography } from '@mui/material'
import { Component, type ReactNode } from 'react'

import { isChunkLoadError, reloadOnceForStaleChunk } from '../utils/staleChunk'

interface RouteErrorBoundaryProps {
  children: ReactNode
  /** Resets error state automatically when the user navigates to another route. */
  resetKey?: string
  loadingFallback?: ReactNode
  errorTitle: string
  errorDescription: string
  retryLabel: string
  backHomeLabel: string
  onBackHome?: () => void
}

interface RouteErrorBoundaryState {
  error: Error | null
  reloadingChunk: boolean
}

/**
 * Isolates page-level render failures from the resident shell (`OkxDataSync`,
 * `TopBar`, `AlertTape`). Chunk-load errors reload once automatically; ordinary
 * runtime errors log cleanly and offer Retry / Back-to-board actions.
 */
export default class RouteErrorBoundary extends Component<
  RouteErrorBoundaryProps,
  RouteErrorBoundaryState
> {
  state: RouteErrorBoundaryState = { error: null, reloadingChunk: false }

  static getDerivedStateFromError(error: Error): RouteErrorBoundaryState {
    return { error, reloadingChunk: isChunkLoadError(error) }
  }

  componentDidCatch(error: Error) {
    if (isChunkLoadError(error) && reloadOnceForStaleChunk()) return
    console.error('Route render error:', error)
    if (this.state.reloadingChunk) {
      this.setState({ reloadingChunk: false })
    }
  }

  componentDidUpdate(prevProps: RouteErrorBoundaryProps) {
    if (this.state.error && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ error: null, reloadingChunk: false })
    }
  }

  handleRetry = () => {
    this.setState({ error: null, reloadingChunk: false })
  }

  handleBackHome = () => {
    this.setState({ error: null, reloadingChunk: false })
    this.props.onBackHome?.()
  }

  render() {
    if (this.state.error) {
      if (this.state.reloadingChunk) {
        return this.props.loadingFallback ?? null
      }
      return (
        <Paper
          sx={{
            maxWidth: 480,
            mx: 'auto',
            mt: 6,
            p: 3,
            borderRadius: '14px',
            border: '1px solid',
            borderColor: 'surface.border',
            backgroundColor: 'background.paper',
            backgroundImage: 'none',
            boxShadow: 'none',
          }}
        >
          <Stack sx={{ gap: 1.5 }}>
            <Typography sx={{ fontSize: 16, fontWeight: 600 }}>
              {this.props.errorTitle}
            </Typography>
            <Typography sx={{ fontSize: 13, color: 'text.secondary' }}>
              {this.props.errorDescription}
            </Typography>
            {this.state.error.message && (
              <Typography
                component="pre"
                sx={{
                  m: 0,
                  p: 1.25,
                  borderRadius: '8px',
                  backgroundColor: 'surface.subtle',
                  fontSize: 12,
                  color: 'text.secondary',
                  overflowX: 'auto',
                  whiteSpace: 'pre-wrap',
                  wordBreak: 'break-word',
                }}
              >
                {this.state.error.message}
              </Typography>
            )}
            <Stack direction="row" sx={{ gap: 1, pt: 0.5 }}>
              <Button
                size="small"
                variant="contained"
                onClick={this.handleRetry}
              >
                {this.props.retryLabel}
              </Button>
              {this.props.onBackHome && (
                <Button
                  size="small"
                  variant="outlined"
                  onClick={this.handleBackHome}
                >
                  {this.props.backHomeLabel}
                </Button>
              )}
            </Stack>
          </Stack>
        </Paper>
      )
    }
    return this.props.children
  }
}
