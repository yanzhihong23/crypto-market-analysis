import { useEffect, useRef, useState, type PointerEvent } from 'react'

export const finePointerQuery = '(hover: hover) and (pointer: fine)'

type Drag = {
  id: number
  x: number
  y: number
  time: number
  origin: number
  offset: number
  limit: number
  width: number
  horizontal: boolean
  feedbackSent: boolean
}

function pulseSwipe() {
  if (navigator.vibrate) {
    navigator.vibrate(10)
    return
  }

  // Safari can provide native switch feedback through label activation.
  if (!('switch' in HTMLInputElement.prototype)) return
  const label = document.createElement('label')
  const input = document.createElement('input')
  input.type = 'checkbox'
  input.setAttribute('switch', '')
  label.hidden = true
  label.onclick = (event) => event.stopPropagation()
  label.append(input)
  document.body.append(label)
  try {
    label.click()
  } finally {
    label.remove()
  }
}

function translate(card: HTMLElement, offset: number) {
  card.style.setProperty('--swipe-travel', String(Math.abs(offset)))
  card.style.transform = offset ? `translate3d(${offset}px, 0, 0)` : ''
}

function resetDrag(card: HTMLElement) {
  card.removeAttribute('data-dragging')
}

export function useCardSwipe(
  onFullSwipeRight?: () => void,
  onFullSwipeLeft?: () => void,
) {
  const ref = useRef<HTMLDivElement>(null)
  const drag = useRef<Drag | null>(null)
  const [open, setOpen] = useState(0)

  useEffect(() => {
    if (!open) return
    const card = ref.current!
    const media = window.matchMedia(finePointerQuery)
    const close = () => {
      drag.current = null
      resetDrag(card)
      translate(card, 0)
      setOpen(0)
    }
    const outside = (event: Event) => {
      const target = event.target as Element
      // MUI menus live in a portal. Keep their anchor still until selection.
      if (!card.contains(target) && !target.closest('.MuiMenu-root')) close()
    }
    const scroll = (event: Event) => {
      if (
        event.target === document ||
        (event.target as Element).contains?.(card)
      )
        close()
    }
    media.addEventListener('change', close)
    document.addEventListener('pointerdown', outside, true)
    document.addEventListener('scroll', scroll, true)
    return () => {
      media.removeEventListener('change', close)
      document.removeEventListener('pointerdown', outside, true)
      document.removeEventListener('scroll', scroll, true)
    }
  }, [open])

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    const target = event.target as Element
    if (
      !event.isPrimary ||
      event.pointerType === 'mouse' ||
      !event.currentTarget.contains(target) ||
      (target.closest('button:not([data-card-detail]),a') &&
        !target.closest('.actionBar')) ||
      window.matchMedia(finePointerQuery).matches
    )
      return
    drag.current = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      time: event.timeStamp,
      origin: open,
      offset: open,
      limit: open,
      width: event.currentTarget.clientWidth,
      horizontal: false,
      feedbackSent: false,
    }
  }

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    const d = drag.current
    if (!d || d.id !== event.pointerId) return
    const dx = event.clientX - d.x
    const dy = event.clientY - d.y
    const card = event.currentTarget
    if (!d.horizontal) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 9) return
      // Leave vertical pans to the browser and long presses to dnd-kit.
      if (Math.abs(dx) <= Math.abs(dy) || event.timeStamp - d.time >= 300) {
        drag.current = null
        return
      }
      d.horizontal = true
      card.setPointerCapture(event.pointerId)
      card.dataset.dragging = ''
    }
    const offset = d.origin + dx
    if (!d.limit || offset * d.limit < 0) {
      card.dataset.dragging = ''
      card.dataset.side = offset > 0 ? 'left' : 'right'
      const width =
        card.querySelector<HTMLElement>('.actionBar')?.offsetWidth ?? 0
      d.limit = Math.sign(offset) * width
    }
    // A full swipe is distance-based so a quick flick only reveals actions.
    const action = d.limit > 0 ? onFullSwipeRight : onFullSwipeLeft
    const extend = action && d.limit !== 0 && d.origin * d.limit >= 0
    const max = extend ? d.width : Math.abs(d.limit)
    d.offset = Math.sign(offset) * Math.min(Math.abs(offset), max)
    const armed =
      extend &&
      Math.abs(d.offset) >= Math.max(d.width * 0.7, Math.abs(d.limit) + 40)
    card.dataset.dragging = armed ? 'full' : ''
    if (armed) {
      // Retain both distances on release so the reverse spring starts in place.
      card.style.setProperty('--swipe-distance', `${Math.abs(d.offset)}px`)
      card.style.setProperty('--swipe-rail', `${Math.abs(d.limit)}px`)
    }
    translate(card, d.offset)
    // Crossing back and forth near the threshold should feel like one gesture.
    if (armed && !d.feedbackSent) {
      d.feedbackSent = true
      pulseSwipe()
    }
  }

  function finish(event: PointerEvent<HTMLDivElement>) {
    const d = drag.current
    if (!d || d.id !== event.pointerId) return
    drag.current = null
    if (!d.horizontal) return
    const card = event.currentTarget
    const fullSwipe = card.dataset.dragging === 'full'
    const action = d.limit > 0 ? onFullSwipeRight : onFullSwipeLeft
    resetDrag(card)
    if (event.type === 'pointerup' && fullSwipe && action) {
      translate(card, 0)
      setOpen(0)
      action()
      return
    }
    const dx = event.clientX - d.x
    const flick =
      Math.abs(dx) > 24 && Math.abs(dx) / (event.timeStamp - d.time) > 0.45
    const reveal = flick
      ? dx * d.limit > 0
      : Math.abs(d.offset) > Math.abs(d.limit) * 0.4
    const next = event.type === 'pointerup' && reveal ? d.limit : 0
    translate(card, next)
    setOpen(next)
  }

  function onClick() {
    if (!open) return
    translate(ref.current!, 0)
    setOpen(0)
  }

  return {
    ref,
    onPointerDown,
    onPointerMove,
    onPointerUp: finish,
    onPointerCancel: finish,
    onClick,
    'data-open': open ? '' : undefined,
  }
}
