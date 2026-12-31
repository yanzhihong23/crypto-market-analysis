import { useLayoutEffect, useRef } from 'react'

// Mobile keyboards can shrink only the visual viewport, leaving 100dvh unchanged.
export function useDialogViewport(open: boolean) {
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const viewport = window.visualViewport
    const el = ref.current
    if (!open || !viewport || !el) return
    const sync = () => {
      if (viewport.scale !== 1) return
      el.style.height = viewport.height + 'px'
      el.style.top = viewport.offsetTop + 'px'
    }
    sync()
    viewport.addEventListener('resize', sync)
    viewport.addEventListener('scroll', sync)
    return () => {
      viewport.removeEventListener('resize', sync)
      viewport.removeEventListener('scroll', sync)
    }
  }, [open])
  return ref
}
