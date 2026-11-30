import { useEffect, useState } from 'react'

import type { Locale } from './locale'

import { useLocale } from './index'

/**
 * Creates a hook that dynamically loads per-locale prose chunks on demand,
 * keeping each language's long-form documentation in its own split chunk while
 * caching loaded locales in memory so toggling language back is instant.
 */
export function createLocaleResourceHook<T>(
  loaders: Record<Locale, () => Promise<T>>,
) {
  const cache = new Map<Locale, T>()

  return function useLocaleResource(): T | null {
    const locale = useLocale()
    const [content, setContent] = useState<T | null>(
      () => cache.get(locale) ?? null,
    )

    useEffect(() => {
      const hit = cache.get(locale)
      if (hit) {
        setContent(hit)
        return
      }

      let cancelled = false
      void loaders[locale]().then((loaded) => {
        cache.set(locale, loaded)
        if (!cancelled) setContent(loaded)
      })
      return () => {
        cancelled = true
      }
    }, [locale])

    return cache.get(locale) ?? content
  }
}
