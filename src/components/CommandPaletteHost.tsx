import { Suspense, useEffect } from 'react'

import {
  closeCommandPalette,
  closeMarketRadar,
  closeWorkspaceBackup,
  openCommandPalette,
  useOkxDetailStore,
} from '../store/useOkxDetailStore'
import { lazyPage } from '../utils/lazyPage'

const CommandPalette = lazyPage(() => import('./CommandPalette'))
const OkxMarketRadarDialog = lazyPage(() => import('./OkxMarketRadarDialog'))
const WorkspaceBackupDialog = lazyPage(() => import('./WorkspaceBackupDialog'))

/**
 * Global keyboard shortcut listener (`Cmd/Ctrl+K` and `/`) plus lazy dialog
 * hosts for the Command Palette, Market Radar, and Workspace Backup so all
 * three remain accessible from any route without bloating the initial bundle.
 */
export default function CommandPaletteHost() {
  const commandOpen = useOkxDetailStore((state) => state.commandOpen)
  const radarOpen = useOkxDetailStore((state) => state.radarOpen)
  const backupOpen = useOkxDetailStore((state) => state.backupOpen)

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return
      if (event.isComposing || event.keyCode === 229) return
      const key = event.key.toLowerCase()

      // Cmd+K / Ctrl+K toggles the palette from anywhere.
      if ((event.metaKey || event.ctrlKey) && !event.altKey && key === 'k') {
        event.preventDefault()
        const isOpen = useOkxDetailStore.getState().commandOpen
        if (isOpen) closeCommandPalette()
        else openCommandPalette()
        return
      }

      // Bare `/` opens quick search when not typing in an input or modal.
      if (
        event.key === '/' &&
        !event.metaKey &&
        !event.ctrlKey &&
        !event.altKey &&
        !event.shiftKey
      ) {
        const target = event.target as HTMLElement | null
        if (
          target &&
          (target.tagName === 'INPUT' ||
            target.tagName === 'TEXTAREA' ||
            target.tagName === 'SELECT' ||
            target.isContentEditable)
        ) {
          return
        }
        const state = useOkxDetailStore.getState()
        if (
          state.instId !== null ||
          state.priceAlertInstId !== null ||
          state.radarOpen ||
          state.backupOpen ||
          state.commandOpen
        ) {
          return
        }
        event.preventDefault()
        openCommandPalette()
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [])

  return (
    <>
      {commandOpen && (
        <Suspense fallback={null}>
          <CommandPalette open onClose={closeCommandPalette} />
        </Suspense>
      )}
      {radarOpen && (
        <Suspense fallback={null}>
          <OkxMarketRadarDialog open onClose={closeMarketRadar} />
        </Suspense>
      )}
      {backupOpen && (
        <Suspense fallback={null}>
          <WorkspaceBackupDialog open onClose={closeWorkspaceBackup} />
        </Suspense>
      )}
    </>
  )
}
