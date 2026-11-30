import { useSyncExternalStore } from 'react'

import {
  isDocumentVisible,
  onVisibilityChange,
} from '../store/uiFrameScheduler'

/**
 * The current minute, shared by every card that shows a countdown.
 *
 * One interval for the whole board rather than one per card, paused while the
 * tab is hidden so background tabs never wake every card's metrics row on a
 * clock nobody is reading.
 */
const POLL_MS = 15_000

const listeners = new Set<() => void>()
let timer: ReturnType<typeof setInterval> | null = null
let unsubVisibility: (() => void) | null = null

const notifyAll = () => listeners.forEach((notify) => notify())

const startTimer = () => {
  if (timer !== null || listeners.size === 0) return
  timer = setInterval(notifyAll, POLL_MS)
}

const stopTimer = () => {
  if (timer !== null) {
    clearInterval(timer)
    timer = null
  }
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  if (!unsubVisibility) {
    unsubVisibility = onVisibilityChange((visible) => {
      if (visible) {
        notifyAll()
        startTimer()
      } else {
        stopTimer()
      }
    })
  }
  if (isDocumentVisible()) startTimer()

  return () => {
    listeners.delete(listener)
    if (listeners.size === 0) {
      stopTimer()
      unsubVisibility?.()
      unsubVisibility = null
    }
  }
}

const getSnapshot = () => Math.floor(Date.now() / 60_000)

export default function useMinute() {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
}
