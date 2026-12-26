/**
 * Mobile-only PWA setup.
 *
 * iOS Safari honours static `apple-mobile-web-app-*` meta tags in `index.html`
 * without affecting desktop browsers. Android Chrome needs a Web App Manifest
 * for standalone home-screen installation, but a static `<link rel="manifest">`
 * also triggers desktop Chrome/Edge's address-bar install badge. Injecting the
 * manifest only on mobile devices keeps desktop browsers 100% plain web while
 * giving phones a full-screen home-screen app experience.
 */

export const THEME_COLOR_LIGHT = '#ffffff'

export const THEME_COLOR_DARK = '#141B29'

const MOBILE_UA_RE = /Android|iPhone|iPad|iPod|Mobile/i

export interface MobileDetectEnv {
  userAgent: string
  coarsePointer: boolean
  viewportWidth: number
}

/**
 * Identifies mobile / touch-first devices while excluding desktop browsers
 * (including narrow desktop windows and touchscreen laptops with a fine mouse).
 */
export function isMobileDevice(env?: MobileDetectEnv): boolean {
  if (env) {
    if (MOBILE_UA_RE.test(env.userAgent)) return true
    return env.coarsePointer && env.viewportWidth <= 900
  }
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return false
  }
  return isMobileDevice({
    userAgent: navigator.userAgent,
    coarsePointer: window.matchMedia('(pointer: coarse)').matches,
    viewportWidth: window.innerWidth,
  })
}

/** Attaches `/manifest.webmanifest` on mobile browsers only (idempotent). */
export function attachMobileManifest(): boolean {
  if (typeof document === 'undefined' || !isMobileDevice()) return false
  if (document.querySelector('link[rel="manifest"]')) return true

  const link = document.createElement('link')
  link.rel = 'manifest'
  link.href = '/manifest.webmanifest'
  document.head.appendChild(link)
  return true
}

/**
 * Keeps the mobile status-bar / browser-chrome `theme-color` aligned with
 * Vigil's active light/dark `AppBar` surface even when the user overrides the
 * OS colour scheme inside the app.
 */
export function syncThemeColorMeta(scheme: 'light' | 'dark') {
  if (typeof document === 'undefined') return
  const color = scheme === 'dark' ? THEME_COLOR_DARK : THEME_COLOR_LIGHT

  // Remove initial media-scoped tags once the runtime scheme takes over so
  // Safari/Chrome never prefer a stale media-matched tag over the user's pick.
  const existing = document.querySelectorAll('meta[name="theme-color"]')
  existing.forEach((el) => {
    if (el.hasAttribute('media')) el.remove()
  })

  let meta = document.querySelector<HTMLMetaElement>(
    'meta[name="theme-color"]:not([media])',
  )
  if (!meta) {
    meta = document.createElement('meta')
    meta.name = 'theme-color'
    document.head.appendChild(meta)
  }
  meta.content = color
}
