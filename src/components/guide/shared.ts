export interface GuideTocEntry {
  id: string
  label: string
  nested?: boolean
  group?: string
}

/**
 * Accounts for the fixed 64px AppBar, mobile sticky TOC bar (~48px), and iOS
 * standalone PWA safe-area top inset so anchored headings never land behind
 * fixed chrome.
 */
export const GUIDE_SCROLL_MARGIN = {
  xs: 'calc(64px + 48px + 12px + env(safe-area-inset-top, 0px))',
  md: 'calc(64px + 24px + env(safe-area-inset-top, 0px))',
} as const

export const GUIDE_STICKY_TOP_MD =
  'calc(64px + 24px + env(safe-area-inset-top, 0px))'

export function scrollToGuideId(
  id: string,
  behavior: ScrollBehavior = 'smooth',
  updateHash = true,
) {
  const el = document.getElementById(id)
  if (!el) return
  const reduceMotion = window.matchMedia(
    '(prefers-reduced-motion: reduce)',
  ).matches
  el.scrollIntoView({
    behavior: reduceMotion ? 'instant' : behavior,
    block: 'start',
  })
  if (updateHash && typeof window !== 'undefined') {
    const nextHash = `#${encodeURIComponent(id)}`
    if (window.location.hash !== nextHash) {
      window.history.replaceState(window.history.state, '', nextHash)
    }
  }
}
