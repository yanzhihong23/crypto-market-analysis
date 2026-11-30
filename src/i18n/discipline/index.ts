import { createLocaleResourceHook } from '../useLocaleResource'

import type { DisciplineContent } from './types'

export type { DisciplineContent, Section, Block, Line } from './types'

export const useDisciplineContent = createLocaleResourceHook<DisciplineContent>(
  {
    en: () => import('./en').then((m) => m.disciplineEn),
    zh: () => import('./zh').then((m) => m.disciplineZh),
  },
)
