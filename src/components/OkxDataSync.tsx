import { memo, useEffect } from 'react'

import { useObservationMonitor } from '../hooks/useObservationMonitor'
import useOkxInstrumentsUpdater from '../hooks/useOkxInstrumentsUpdater'
import useOkxKlinesUpdater from '../hooks/useOkxKlinesUpdater'
import useOkxRatioUpdater from '../hooks/useOkxRatioUpdater'
import useOkxTakerFlowUpdater from '../hooks/useOkxTakerFlowUpdater'
import useOkxDivergenceUpdater from '../hooks/useOkxDivergenceUpdater'
import useOkxFundingBaselineUpdater from '../hooks/useOkxFundingBaselineUpdater'
import useOkxMomentumBaselineUpdater from '../hooks/useOkxMomentumBaselineUpdater'
import useOkxDailyStatsUpdater from '../hooks/useOkxDailyStatsUpdater'
import useOkxOpenInterestUpdater from '../hooks/useOkxOpenInterestUpdater'
import useOkxAlerts from '../hooks/useOkxAlerts'
import useOkxJournalBackfill from '../hooks/useOkxJournalBackfill'
import useOkxPriceAlerts from '../hooks/useOkxPriceAlerts'
import { useOkxTickers } from '../hooks/useOkxTickers'
import { okxTickerActions } from '../okx/okxTickerActions'
import { settleWithConcurrency } from '../utils/settleWithConcurrency'

/** Cap concurrent REST fills for one newly added symbol. */
const ADD_REST_CONCURRENCY = 3

const OkxInstrumentsRunner = memo(function OkxInstrumentsRunner() {
  useOkxInstrumentsUpdater()
  return null
})

const OkxKlinesRunner = memo(function OkxKlinesRunner() {
  useOkxKlinesUpdater()
  return null
})

const OkxAlertsRunner = memo(function OkxAlertsRunner() {
  useOkxAlerts()
  return null
})

const OkxJournalBackfillRunner = memo(function OkxJournalBackfillRunner() {
  useOkxJournalBackfill()
  return null
})

const OkxPriceAlertsRunner = memo(function OkxPriceAlertsRunner() {
  useOkxPriceAlerts()
  return null
})

/**
 * Holds the live websocket and the seven add-on-demand pollers that backfill a
 * newly watched contract. Kept separate from klines/alerts/backfill so
 * watchlist or session changes only re-run the runners that depend on them.
 */
const OkxFeedAndPollersRunner = memo(function OkxFeedAndPollersRunner() {
  const { add, remove } = useOkxTickers()
  const { updateRatioByInstId } = useOkxRatioUpdater()
  const { updateTakerFlowByInstId } = useOkxTakerFlowUpdater()
  const { updateDivergenceByInstId } = useOkxDivergenceUpdater()
  const { updateFundingBaselineByInstId } = useOkxFundingBaselineUpdater()
  const { updateMomentumBaselineByInstId } = useOkxMomentumBaselineUpdater()
  const { updateDailyStatsByInstId } = useOkxDailyStatsUpdater()
  const { updateOpenInterestOpenByInstId } = useOkxOpenInterestUpdater()

  useEffect(() => {
    okxTickerActions.add = async (instId: string) => {
      await add(instId)
      void settleWithConcurrency(
        [
          () => updateRatioByInstId(instId),
          () => updateTakerFlowByInstId(instId),
          () => updateDivergenceByInstId(instId),
          () => updateFundingBaselineByInstId(instId),
          () => updateMomentumBaselineByInstId(instId),
          () => updateDailyStatsByInstId(instId),
          () => updateOpenInterestOpenByInstId(instId),
        ],
        ADD_REST_CONCURRENCY,
      )
    }
    okxTickerActions.remove = remove
    return () => {
      okxTickerActions.add = async () => {}
      okxTickerActions.remove = async () => {}
    }
  }, [
    add,
    remove,
    updateRatioByInstId,
    updateTakerFlowByInstId,
    updateDivergenceByInstId,
    updateFundingBaselineByInstId,
    updateMomentumBaselineByInstId,
    updateDailyStatsByInstId,
    updateOpenInterestOpenByInstId,
  ])

  return null
})

export default function OkxDataSync() {
  useObservationMonitor()
  return (
    <>
      <OkxInstrumentsRunner />
      <OkxKlinesRunner />
      <OkxFeedAndPollersRunner />
      <OkxAlertsRunner />
      <OkxJournalBackfillRunner />
      <OkxPriceAlertsRunner />
    </>
  )
}
