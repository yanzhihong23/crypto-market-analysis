import { createLocaleResourceHook } from '../useLocaleResource'

import type { TheoriesContent } from './types'

export type {
  TheoriesContent,
  Theory,
  TheoryDiagramId,
  TheorySection,
} from './types'

export const useTheoriesContent = createLocaleResourceHook<TheoriesContent>({
  en: () => import('./en').then((m) => m.theoriesEn),
  zh: () => import('./zh').then((m) => m.theoriesZh),
})
