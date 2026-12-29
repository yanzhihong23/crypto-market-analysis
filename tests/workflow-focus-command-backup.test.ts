import { describe, it } from 'node:test'
import assert from 'node:assert/strict'

import {
  clearOkxSignalActivities,
  getOkxSignalActivity,
  getOkxSignalScore,
  updateOkxSignalActivities,
} from '../src/store/okxSignalActivity'
import { useAlertStore } from '../src/store/useAlertStore'
import { useLocaleStore } from '../src/store/useLocaleStore'
import { useWatchlistStore } from '../src/store/useWatchlistStore'
import { OpenTime, SortBy } from '../src/types/okx'
import {
  resolveSymbolAlertPolicy,
  scoreSignalActivity,
} from '../src/utils/alertEngine'
import { filterAndRankCommands } from '../src/utils/commandSearch'
import { isMobileDevice } from '../src/utils/mobilePwa'
import {
  applyWorkspaceBackup,
  buildWorkspaceBackup,
  parseWorkspaceBackup,
} from '../src/utils/workspaceBackup'

describe('per-symbol alert overrides and signal activity scoring', () => {
  it('resolves default, high-only, and muted policies against global highPriorityOnly', () => {
    assert.deepEqual(resolveSymbolAlertPolicy('muted', 'high', false), {
      recordAlert: false,
      notifyUser: false,
    })
    assert.deepEqual(resolveSymbolAlertPolicy('high-only', 'standard', false), {
      recordAlert: true,
      notifyUser: false,
    })
    assert.deepEqual(resolveSymbolAlertPolicy('high-only', 'high', false), {
      recordAlert: true,
      notifyUser: true,
    })
    assert.deepEqual(resolveSymbolAlertPolicy('default', 'standard', true), {
      recordAlert: true,
      notifyUser: false,
    })
    assert.deepEqual(resolveSymbolAlertPolicy(undefined, 'standard', false), {
      recordAlert: true,
      notifyUser: true,
    })
  })

  it('ranks high-tier rings ahead of standard rings and single signals, and prunes unwatched symbols', () => {
    clearOkxSignalActivities()
    const singleScore = scoreSignalActivity([{ deviation: 3.4 }], null)
    const stdRingScore = scoreSignalActivity(
      [{ deviation: 3.2 }, { deviation: 3.5 }],
      { tier: 'standard' },
    )
    const highRingScore = scoreSignalActivity(
      [{ deviation: 3.1 }, { deviation: null }],
      { tier: 'high' },
    )
    assert.ok(highRingScore > stdRingScore)
    assert.ok(stdRingScore > singleScore)
    assert.ok(singleScore > 0)

    updateOkxSignalActivities(
      new Map([
        [
          'BTC-USDT-SWAP',
          { score: highRingScore, flagged: true, high: true, count: 2 },
        ],
        [
          'SOL-USDT-SWAP',
          { score: singleScore, flagged: false, high: false, count: 1 },
        ],
      ]),
      new Set(['BTC-USDT-SWAP']),
    )

    assert.equal(getOkxSignalScore('BTC-USDT-SWAP'), highRingScore)
    assert.equal(getOkxSignalActivity('SOL-USDT-SWAP'), undefined)
    clearOkxSignalActivities()
  })
})

describe('command palette search ranking', () => {
  it('prioritizes exact > prefix > substring > keyword matches', () => {
    const items = [
      { id: 'kw', label: 'Market Radar', keywords: 'sol scanner' },
      { id: 'sub', label: 'WSOL', keywords: 'WSOL-USDT-SWAP' },
      { id: 'pre', label: 'SOLANA', keywords: 'SOLANA-USDT-SWAP' },
      { id: 'exact', label: 'SOL', keywords: 'SOL-USDT-SWAP' },
      { id: 'miss', label: 'BTC', keywords: 'BTC-USDT-SWAP' },
    ]
    const ranked = filterAndRankCommands(items, 'sol')
    assert.deepEqual(
      ranked.map((i) => i.id),
      ['exact', 'pre', 'sub', 'kw'],
    )
  })
})

describe('workspace backup export, sanitization, and restore', () => {
  it('round-trips workspace state and sanitizes orphaned pins, groups, and modes', () => {
    const originalWl = useWatchlistStore.getState()
    const originalAl = useAlertStore.getState()
    const originalLocale = useLocaleStore.getState().preference

    useWatchlistStore.setState({
      instIds: ['BTC-USDT-SWAP', 'ETH-USDT-SWAP'],
      pinnedInstIds: ['BTC-USDT-SWAP'],
      referenceOverrides: {
        'ETH-USDT-SWAP': 'DOGE-USDT-SWAP',
        'BTC-USDT-SWAP': 'BTC-USDT-SWAP',
      },
      openTime: OpenTime.UTC8,
      sortBy: SortBy.FUNDING,
      klineVolume: false,
      compactCard: true,
      groups: [{ id: 'g-majors', name: 'Majors' }],
      groupOrder: ['g-majors', 'default'],
      defaultGroupCollapsed: true,
      symbolGroup: { 'BTC-USDT-SWAP': 'g-majors' },
    })
    useAlertStore.setState({
      priceRules: [
        {
          id: 'r1',
          instId: 'BTC-USDT-SWAP',
          price: 100000,
          direction: 'above',
          note: 'ATH',
          createdAt: 1_700_000_000_000,
        },
      ],
      symbolAlertModes: { 'ETH-USDT-SWAP': 'muted' },
      tapeEnabled: false,
      quietWhenPresent: false,
      highPriorityOnly: true,
    })
    useLocaleStore.getState().setPreference('en')

    const exported = buildWorkspaceBackup(1_700_000_000_000)
    const legacy = parseWorkspaceBackup(
      JSON.stringify({
        ...exported,
        watchlist: { ...exported.watchlist, referenceOverrides: undefined },
      }),
    )
    assert.ok(legacy.ok)
    assert.deepEqual(legacy.backup.watchlist.referenceOverrides, {})
    const serialized = JSON.stringify(exported)
    const parsed = parseWorkspaceBackup(serialized)
    assert.equal(parsed.ok, true)
    if (parsed.ok) {
      assert.deepEqual(parsed.backup.watchlist.instIds, [
        'BTC-USDT-SWAP',
        'ETH-USDT-SWAP',
      ])
      assert.equal(parsed.backup.watchlist.sortBy, SortBy.FUNDING)
      assert.equal(
        parsed.backup.alerts.symbolAlertModes['ETH-USDT-SWAP'],
        'muted',
      )
      assert.equal(parsed.backup.alerts.priceRules.length, 1)

      // Apply after mutating stores to different values
      useWatchlistStore.setState({ instIds: ['SOL-USDT-SWAP'], groups: [] })
      useAlertStore.setState({ priceRules: [], symbolAlertModes: {} })
      applyWorkspaceBackup(parsed.backup)
      assert.deepEqual(useWatchlistStore.getState().referenceOverrides, {
        'ETH-USDT-SWAP': 'DOGE-USDT-SWAP',
      })
      assert.deepEqual(useWatchlistStore.getState().instIds, [
        'BTC-USDT-SWAP',
        'ETH-USDT-SWAP',
      ])
      assert.equal(
        useAlertStore.getState().symbolAlertModes['ETH-USDT-SWAP'],
        'muted',
      )
    }

    // Invalid inputs are cleanly rejected
    assert.deepEqual(parseWorkspaceBackup('{not json'), {
      ok: false,
      reason: 'invalid-json',
    })
    assert.deepEqual(parseWorkspaceBackup(JSON.stringify({ app: 'other' })), {
      ok: false,
      reason: 'invalid-schema',
    })

    // Orphan pins/modes/groups are stripped during parsing
    const dirty = parseWorkspaceBackup(
      JSON.stringify({
        app: 'vigil',
        version: 1,
        exportedAt: 1,
        watchlist: {
          instIds: ['BTC-USDT-SWAP', 'btc-usdt-swap'],
          pinnedInstIds: ['BTC-USDT-SWAP', 'GHOST-USDT-SWAP'],
          groups: [{ id: 'g1', name: 'Core' }],
          symbolGroup: {
            'BTC-USDT-SWAP': 'missing-group',
            'GHOST-USDT-SWAP': 'g1',
          },
        },
        alerts: {
          symbolAlertModes: {
            'BTC-USDT-SWAP': 'high-only',
            'GHOST-USDT-SWAP': 'muted',
          },
          priceRules: [
            { instId: 'BTC-USDT-SWAP', price: -5, direction: 'above' },
            { instId: 'BTC-USDT-SWAP', price: 95000, direction: 'above' },
          ],
        },
        locale: 'zh',
      }),
    )
    assert.equal(dirty.ok, true)
    if (dirty.ok) {
      assert.deepEqual(dirty.backup.watchlist.instIds, ['BTC-USDT-SWAP'])
      assert.deepEqual(dirty.backup.watchlist.pinnedInstIds, ['BTC-USDT-SWAP'])
      assert.deepEqual(dirty.backup.watchlist.symbolGroup, {})
      assert.deepEqual(dirty.backup.alerts.symbolAlertModes, {
        'BTC-USDT-SWAP': 'high-only',
      })
      assert.equal(dirty.backup.alerts.priceRules.length, 1)
    }

    // Restore original store state
    useWatchlistStore.setState(originalWl)
    useAlertStore.setState(originalAl)
    useLocaleStore.setState({ preference: originalLocale })
  })
})

describe('mobile-only PWA detection', () => {
  it('enables manifest only on mobile/touch devices and excludes desktop browsers', () => {
    assert.equal(
      isMobileDevice({
        userAgent:
          'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36',
        coarsePointer: false,
        viewportWidth: 500,
      }),
      false,
    )
    assert.equal(
      isMobileDevice({
        userAgent:
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36',
        coarsePointer: true,
        viewportWidth: 1440,
      }),
      false,
    )
    assert.equal(
      isMobileDevice({
        userAgent:
          'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1',
        coarsePointer: true,
        viewportWidth: 390,
      }),
      true,
    )
    assert.equal(
      isMobileDevice({
        userAgent:
          'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 Chrome/131.0.0.0 Mobile Safari/537.36',
        coarsePointer: true,
        viewportWidth: 412,
      }),
      true,
    )
  })
})
