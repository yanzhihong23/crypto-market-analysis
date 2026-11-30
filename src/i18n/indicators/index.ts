import { createLocaleResourceHook } from '../useLocaleResource'

import type { IndicatorsContent } from './types'

export type {
  Category,
  DiagramId,
  Indicator,
  IndicatorsContent,
  MisreadItem,
} from './types'

export const useIndicatorsContent = createLocaleResourceHook<IndicatorsContent>(
  {
    en: () => import('./en').then((m) => m.indicatorsEn),
    zh: () => import('./zh').then((m) => m.indicatorsZh),
  },
)
