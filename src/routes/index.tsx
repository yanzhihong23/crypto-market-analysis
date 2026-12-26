import { Suspense } from 'react'
import {
  BrowserRouter as Router,
  Routes,
  Route,
  Navigate,
  useLocation,
  useNavigate,
} from 'react-router'
import { Box } from '@mui/material'

import TopBar from '../components/TopBar'
import AlertTape from '../components/AlertTape'
import CommandPaletteHost from '../components/CommandPaletteHost'
import OkxDataSync from '../components/OkxDataSync'
import RouteErrorBoundary from '../components/RouteErrorBoundary'
import { useMessages } from '../i18n'
import { lazyPage } from '../utils/lazyPage'

const BinancePerpetualMarket = lazyPage(
  () => import('../pages/BinancePerpetualMarket'),
)
const OkxPerpetual = lazyPage(() => import('../pages/OkxPerpetual'))
const SignalStats = lazyPage(() => import('../pages/SignalStats'))
const TechnicalIndicators = lazyPage(
  () => import('../pages/TechnicalIndicators'),
)
const TechnicalTheories = lazyPage(() => import('../pages/TechnicalTheories'))
const TradingDiscipline = lazyPage(() => import('../pages/TradingDiscipline'))

function RouteViewport() {
  const t = useMessages()
  const location = useLocation()
  const navigate = useNavigate()

  return (
    <RouteErrorBoundary
      resetKey={location.pathname}
      loadingFallback={<div>{t.common.loading}</div>}
      errorTitle={t.common.errorTitle}
      errorDescription={t.common.errorDescription}
      retryLabel={t.common.retry}
      backHomeLabel={t.common.backHome}
      onBackHome={location.pathname === '/' ? undefined : () => navigate('/')}
    >
      <Suspense fallback={<div>{t.common.loading}</div>}>
        <Routes>
          <Route path="/" element={<OkxPerpetual />} />
          <Route path="/binance" element={<BinancePerpetualMarket />} />
          <Route path="/signals" element={<SignalStats />} />
          <Route path="/theories" element={<TechnicalTheories />} />
          <Route path="/indicators" element={<TechnicalIndicators />} />
          <Route path="/discipline" element={<TradingDiscipline />} />
          <Route path="*" element={<Navigate to="/" />} />
        </Routes>
      </Suspense>
    </RouteErrorBoundary>
  )
}

export default function Pages() {
  return (
    <Router>
      {/* Kept resident at the router shell outside the page error boundary so
          OKX prices, signals, alerts and target price rules keep running even
          while visiting other pages or recovering from a route error. */}
      <OkxDataSync />
      <CommandPaletteHost />
      <TopBar />
      {/* 16px on a phone, matching the app bar, so the logo and the content
          below it start on the same line. */}
      <Box
        sx={{
          flex: 1,
          padding: { xs: 2, md: 3 },
          mt: 'calc(64px + env(safe-area-inset-top, 0px))',
          // The alert tape is fixed over the bottom of the viewport, so the
          // last row of cards has to stop above it. The strip publishes its
          // own height and takes the property back down to zero when it is
          // not there, which is what keeps this from being dead space on a
          // board where nothing has fired.
          pb: {
            xs: 'calc(var(--vigil-tape-height, 0px) + env(safe-area-inset-bottom, 0px) + 16px)',
            md: 'calc(var(--vigil-tape-height, 0px) + 24px)',
          },
        }}
      >
        <RouteViewport />
      </Box>
      <AlertTape />
    </Router>
  )
}
