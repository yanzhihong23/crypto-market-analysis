import { it } from 'node:test'
import assert from 'node:assert/strict'

import { backfillJournalOutcomes } from '../src/hooks/useOkxJournalBackfill'
import {
  getAllJournalSamples,
  putJournalSamples,
} from '../src/store/signalJournalDb'
import { useAlertStore } from '../src/store/useAlertStore'
import type { SignalSample } from '../src/utils/signalAnalytics'
import { trackQuotes, observeQuote } from '../src/store/observedQuotes'

it('pages across a 20h interruption, resumes committed buckets and aligns bell and journal', async () => {
  const start = Date.parse('2026-12-16T00:02:30Z')
  const now = start + 25 * 3600000
  const samples = [0, 6, 20].map(
    (n) =>
      ({
        id: String(n),
        instId: 'ETH-USDT-SWAP',
        at: start + n * 3600000,
        direction: 'up',
        triggerPrice: 100,
        source: 'live',
        analyticsVersion: 2,
      }) as SignalSample,
  )
  await putJournalSamples(samples)
  for (const s of samples)
    useAlertStore.getState().push({ ...s, headline: '', reasons: [] })
  trackQuotes('0', samples[0].instId, start)
  observeQuote(samples[0].instId, 103, start + 299900)
  const before = globalThis.fetch
  let fail = true,
    calls = 0
  try {
    globalThis.fetch = async (url) => {
      const u = new URL(String(url))
      assert.ok(u.pathname.endsWith('history-candles'))
      assert.equal(u.searchParams.get('bar'), '1m')
      const cursor = Number(u.searchParams.get('after'))
      calls++
      if (fail && cursor < start + 12 * 3600000)
        return new Response(JSON.stringify({ code: '0', data: [] }))
      const data = Array.from({ length: 100 }, (_, i) => [
        String((Math.ceil(cursor / 60000) - 1 - i) * 60000),
        '100',
        '102',
        '98',
        '101',
        '1',
        '1',
        '1',
        '1',
      ])
      return new Response(JSON.stringify({ code: '0', data }))
    }
    assert.equal(await backfillJournalOutcomes(now), 1)
    fail = false
    assert.equal(await backfillJournalOutcomes(now), 2)
    assert.ok(calls >= 10)
    const final = calls
    assert.equal(await backfillJournalOutcomes(now), 0)
    assert.equal(calls, final)
    const rows = await getAllJournalSamples()
    assert.ok(rows.every((s) => s.outcomes?.h4?.ret === 1))
    assert.equal(rows.find((s) => s.id === '0')?.outcomes?.m5?.ret, 3)
    assert.equal(
      useAlertStore.getState().alerts.find((a) => a.id === '0')?.outcomes?.m5,
      3,
    )
  } finally {
    globalThis.fetch = before
  }
})
