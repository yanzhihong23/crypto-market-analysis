import { ThemeProvider, CssBaseline } from '@mui/material'
import { useColorScheme } from '@mui/material/styles'
import { useEffect } from 'react'

import Pages from './routes'
import theme from './theme'
import { useLocale } from './i18n'
import { htmlLang } from './i18n/locale'
import { syncThemeColorMeta } from './utils/mobilePwa'

function ThemeColorSync() {
  const { mode, systemMode } = useColorScheme()
  const resolved = mode === 'system' ? systemMode : mode

  useEffect(() => {
    if (resolved === 'light' || resolved === 'dark') {
      syncThemeColorMeta(resolved)
    }
  }, [resolved])

  return null
}

function App() {
  const locale = useLocale()

  // Not copy, so it cannot come out of the dictionary: this is the attribute a
  // screen reader picks a voice from and the browser hyphenates by, and the
  // document it belongs to is outside React's tree.
  useEffect(() => {
    document.documentElement.lang = htmlLang(locale)
  }, [locale])

  return (
    <ThemeProvider theme={theme} defaultMode="system">
      <CssBaseline />
      <ThemeColorSync />
      <Pages />
    </ThemeProvider>
  )
}

export default App
