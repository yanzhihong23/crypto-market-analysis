import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { SortBy } from '../src/types/okx'
import {
  DEFAULT_GROUP_ID,
  adjacentInstIds,
  buildWatchlistSections,
  sortWatchlistInstIds,
} from '../src/utils/watchlistOrder'

describe('watchlistOrder', () => {
  it('orders flat watchlist by sort metric with pinned symbols held first', () => {
    const instIds = ['BTC-USDT-SWAP', 'ETH-USDT-SWAP', 'SOL-USDT-SWAP']
    const scores: Record<string, number> = {
      'BTC-USDT-SWAP': 10,
      'ETH-USDT-SWAP': 30,
      'SOL-USDT-SWAP': 20,
    }

    assert.deepEqual(
      sortWatchlistInstIds(
        instIds,
        ['BTC-USDT-SWAP'],
        SortBy.VOLUME,
        (id) => scores[id] ?? 0,
      ),
      ['BTC-USDT-SWAP', 'ETH-USDT-SWAP', 'SOL-USDT-SWAP'],
    )

    assert.deepEqual(
      sortWatchlistInstIds(instIds, [], SortBy.LOSERS, (id) => scores[id] ?? 0),
      ['BTC-USDT-SWAP', 'SOL-USDT-SWAP', 'ETH-USDT-SWAP'],
    )

    assert.deepEqual(
      sortWatchlistInstIds(instIds, ['SOL-USDT-SWAP'], SortBy.DEFAULT, () => 0),
      ['SOL-USDT-SWAP', 'BTC-USDT-SWAP', 'ETH-USDT-SWAP'],
    )
  })

  it('builds grouped sections in configured groupOrder and omits empty sections', () => {
    const sections = buildWatchlistSections({
      instIds: [
        'BTC-USDT-SWAP',
        'ETH-USDT-SWAP',
        'XAU-USDT-SWAP',
        'XAG-USDT-SWAP',
      ],
      pinnedInstIds: ['XAG-USDT-SWAP'],
      sortBy: SortBy.VOLUME,
      groups: [
        { id: 'metals', name: 'Metals' },
        { id: 'empty', name: 'Empty' },
      ],
      groupOrder: ['metals', 'empty', DEFAULT_GROUP_ID],
      symbolGroup: {
        'XAU-USDT-SWAP': 'metals',
        'XAG-USDT-SWAP': 'metals',
      },
      scoreOf: (id) =>
        ({
          'BTC-USDT-SWAP': 100,
          'ETH-USDT-SWAP': 200,
          'XAU-USDT-SWAP': 50,
          'XAG-USDT-SWAP': 10,
        })[id] ?? 0,
    })

    assert.deepEqual(sections, [
      {
        id: 'metals',
        name: 'Metals',
        instIds: ['XAG-USDT-SWAP', 'XAU-USDT-SWAP'],
      },
      {
        id: DEFAULT_GROUP_ID,
        name: undefined,
        instIds: ['ETH-USDT-SWAP', 'BTC-USDT-SWAP'],
      },
    ])
  })

  it('resolves cyclic adjacent instruments and handles edge cases', () => {
    const ids = ['BTC-USDT-SWAP', 'ETH-USDT-SWAP', 'SOL-USDT-SWAP']

    assert.deepEqual(adjacentInstIds(ids, 'BTC-USDT-SWAP'), {
      prev: 'SOL-USDT-SWAP',
      next: 'ETH-USDT-SWAP',
    })
    assert.deepEqual(adjacentInstIds(ids, 'SOL-USDT-SWAP'), {
      prev: 'ETH-USDT-SWAP',
      next: 'BTC-USDT-SWAP',
    })
    assert.deepEqual(adjacentInstIds(ids, 'XAU-USDT-SWAP'), {
      prev: null,
      next: null,
    })
    assert.deepEqual(adjacentInstIds(['BTC-USDT-SWAP'], 'BTC-USDT-SWAP'), {
      prev: null,
      next: null,
    })
  })
})
