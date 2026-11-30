import type { Locale } from '../i18n/locale'

const pad2 = (n: number) => (n < 10 ? `0${n}` : String(n))

/**
 * Lightweight local-time formatter replacing `date-fns/format` for the handful
 * of fixed clock/axis patterns used across the app (`HH:mm:ss`, `HH:mm`,
 * `MM-dd`, `dd HH:mm`, `MM-dd HH:mm`).
 */
export function formatDateTime(input: Date | number, pattern: string): string {
  const date = input instanceof Date ? input : new Date(input)
  if (Number.isNaN(date.getTime())) return ''

  return pattern.replace(/yyyy|MM|dd|HH|mm|ss/g, (token) => {
    switch (token) {
      case 'yyyy':
        return String(date.getFullYear())
      case 'MM':
        return pad2(date.getMonth() + 1)
      case 'dd':
        return pad2(date.getDate())
      case 'HH':
        return pad2(date.getHours())
      case 'mm':
        return pad2(date.getMinutes())
      case 'ss':
        return pad2(date.getSeconds())
      default:
        return token
    }
  })
}

const RELATIVE_FORMATTERS: Record<Locale, Intl.RelativeTimeFormat> = {
  en: new Intl.RelativeTimeFormat('en', { numeric: 'always' }),
  zh: new Intl.RelativeTimeFormat('zh-CN', { numeric: 'always' }),
}

const MINUTE_SEC = 60
const HOUR_SEC = 3600
const DAY_SEC = 86_400
const MONTH_SEC = DAY_SEC * 30
const YEAR_SEC = DAY_SEC * 365

/**
 * Strict relative timestamp ("2 minutes ago" / "2分钟前") backed by native
 * `Intl.RelativeTimeFormat`, removing `date-fns` and its locale bundles from
 * the initial entry chunk.
 */
export function formatRelativeTime(
  timestamp: number,
  locale: Locale,
  now = Date.now(),
): string {
  const formatter = RELATIVE_FORMATTERS[locale]
  const diffSec = Math.round((timestamp - now) / 1000)
  const abs = Math.abs(diffSec)
  const sign = diffSec < 0 ? -1 : 1

  if (abs < MINUTE_SEC) {
    return formatter.format(diffSec, 'second')
  }
  if (abs < HOUR_SEC) {
    return formatter.format(sign * Math.round(abs / MINUTE_SEC), 'minute')
  }
  if (abs < DAY_SEC) {
    return formatter.format(sign * Math.round(abs / HOUR_SEC), 'hour')
  }
  if (abs < MONTH_SEC) {
    return formatter.format(sign * Math.round(abs / DAY_SEC), 'day')
  }
  if (abs < YEAR_SEC) {
    return formatter.format(sign * Math.round(abs / MONTH_SEC), 'month')
  }
  return formatter.format(sign * Math.round(abs / YEAR_SEC), 'year')
}
